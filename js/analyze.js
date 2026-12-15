// Listen to a recording (on the phone, nothing is uploaded) and estimate:
// Sa (tonic), the swaras used, the most likely ragas, the melody as swaras, and the tempo.
// This is an estimate: gamakas, accompaniment and noise make exact transcription impossible,
// so the result is meant as a starting point to check by ear.
import { CENTS, POS, allRagas } from './music.js';

const tick = () => new Promise(r => setTimeout(r, 0));

/** Decode an audio file to mono samples at ~11 kHz. */
export async function decodeFile(file, ctx, maxSec = 240) {
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const sr = buf.sampleRate, n = Math.min(buf.length, Math.floor(sr * maxSec));
  const chans = [...Array(buf.numberOfChannels)].map((_, c) => buf.getChannelData(c));
  const f = Math.max(1, Math.round(sr / 11025)), sr2 = sr / f;
  const out = new Float32Array(Math.floor(n / f));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < f; k++) for (const ch of chans) s += ch[i * f + k];
    out[i] = s / (f * chans.length);
  }
  return { data: out, sr: sr2, seconds: n / sr, fullSeconds: buf.duration };
}

function yinFrame(x, off, W, minTau, maxTau, d) {
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) { const v = x[off + j] - x[off + j + tau]; s += v * v; }
    d[tau] = s;
  }
  let run = 0; d[0] = 1;
  for (let tau = 1; tau <= maxTau; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
  for (let tau = minTau; tau < maxTau; tau++) {
    if (d[tau] < 0.15) {
      while (tau + 1 < maxTau && d[tau + 1] < d[tau]) tau++;
      const a = d[tau - 1], b = d[tau], c = d[tau + 1];
      const p = tau + (a - c) / (2 * (a - 2 * b + c) || 1);
      return { tau: p, conf: 1 - b };
    }
  }
  return null;
}

/** Pitch track: returns {hz: Float32Array (0 = none), rms, hop (s)} */
export async function track(data, sr, onProgress) {
  const W = 640, hop = 256, minTau = Math.floor(sr / 1000), maxTau = Math.ceil(sr / 70);
  const frames = Math.max(0, Math.floor((data.length - W - maxTau) / hop));
  const hz = new Float32Array(frames), rms = new Float32Array(frames), d = new Float32Array(maxTau + 2);
  for (let i = 0; i < frames; i++) {
    const off = i * hop;
    let e = 0; for (let j = 0; j < W; j++) e += data[off + j] * data[off + j];
    rms[i] = Math.sqrt(e / W);
    if (rms[i] > 0.004) { const r = yinFrame(data, off, W, minTau, maxTau, d); if (r && r.conf > 0.8) hz[i] = sr / r.tau; }
    if (i % 300 === 0) { onProgress && onProgress(i / frames); await tick(); }
  }
  // ignore quiet frames (relative to the loud parts)
  const sorted = [...rms].sort((a, b) => a - b), loud = sorted[Math.floor(sorted.length * 0.9)] || 0;
  for (let i = 0; i < frames; i++) if (rms[i] < loud * 0.12) hz[i] = 0;
  return { hz, rms, hop: hop / sr };
}

const smooth = (h, r) => h.map((_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += h[(i + k + h.length) % h.length] * Math.exp(-(k * k) / (r * r)); return s; });

/** Positions (0-11) a raga uses */
export function ragaPositions(r) {
  return new Set([...r.aro, ...r.ava].map(t => POS[t.replace(/['.]/g, '')]).filter(p => p !== undefined));
}

/** Full analysis of a pitch track */
export function analyse({ hz, rms, hop }) {
  // stable frames only (steady notes show the swarasthanas best)
  const cents = Array.from(hz, f => f > 0 ? 1200 * Math.log2(f / 55) : NaN);
  const stable = cents.map((c, i) => !isNaN(c) && Math.abs(c - cents[i - 1]) < 25 && Math.abs(c - cents[i + 1]) < 25);
  const H = new Array(120).fill(0);
  cents.forEach((c, i) => { if (stable[i]) H[Math.round(((c % 1200) + 1200) % 1200 / 10) % 120]++; });
  const Hs = smooth(H, 2), tot = Hs.reduce((a, b) => a + b, 0) || 1;
  const hAt = c => Hs[Math.round((((c % 1200) + 1200) % 1200) / 10) % 120] / tot;
  // tonic candidates = histogram peaks
  const peaks = Hs.map((v, i) => [v, i]).filter(([v, i]) => v >= Hs[(i + 119) % 120] && v >= Hs[(i + 1) % 120] && v > 0)
    .sort((a, b) => b[0] - a[0]).slice(0, 7).map(([, i]) => i * 10);
  const ragas = allRagas().map(r => ({ r, pos: ragaPositions(r) }));
  const voicedCents = cents.filter((c, i) => stable[i]);
  const medianC = voicedCents.length ? [...voicedCents].sort((a, b) => a - b)[voicedCents.length >> 1] : 0;
  const cands = peaks.map(tc => {
    const prof = profileAt(tc, hAt);
    const ranked = rankRagas(prof, ragas);
    // Sa and Pa are steady and strong in Carnatic music; songs also sit mostly between Sa and upper Sa
    const sa = hAt(tc), pa = hAt(tc + CENTS[7]);
    const rel = ((medianC - tc) % 1200 + 1200) % 1200;
    const score = ranked[0].score + 1.2 * sa + 0.8 * pa + (rel < 900 ? 0.05 : 0);
    // put Sa in the octave just below the middle of the melody (songs live mostly between Sa and upper Sa)
    const k = Math.floor((medianC - tc + 200) / 1200);
    return { tonicCents: tc + 1200 * k, prof, ranked, score };
  }).sort((a, b) => b.score - a.score);
  if (!cands.length) return null;
  return { cands, cents, stable, hop, rms };
}

function profileAt(tc, hAt) {
  const p = CENTS.map(c => hAt(tc + c) + hAt(tc + c - 10) * 0.5 + hAt(tc + c + 10) * 0.5);
  const s = p.reduce((a, b) => a + b, 0) || 1;
  return p.map(v => v / s);
}

function rankRagas(prof, ragas) {
  return ragas.map(({ r, pos }) => {
    let inS = 0, outS = 0, missing = 0;
    prof.forEach((v, k) => { if (pos.has(k)) { inS += v; if (v < 0.015) missing++; } else outS += v; });
    return { raga: r, score: inS - 2 * outS - 0.04 * missing, fit: inS };
  }).sort((a, b) => b.score - a.score || (a.raga.isMela ? -1 : 1));
}

/** Choose tonic (cents above 55 Hz) -> notes [{pos, oct, start, dur}] using the raga's swaras */
export function notesFor(an, tonicCents, raga) {
  const allowed = raga ? [...ragaPositions(raga)] : [...Array(12).keys()];
  const { cents, hop } = an;
  // median filter
  const med = cents.map((_, i) => { const w = cents.slice(Math.max(0, i - 2), i + 3).filter(x => !isNaN(x)); return w.length >= 3 ? w.sort((a, b) => a - b)[w.length >> 1] : NaN; });
  const lab = med.map(c => {
    if (isNaN(c)) return null;
    const rel = c - tonicCents; const oct = Math.floor(rel / 1200); const inOct = rel - 1200 * oct;
    let best = null;
    for (const p of allowed) for (const o of [0, 1]) { const d = Math.abs(inOct - (CENTS[p] + 1200 * o)); if (!best || d < best.d) best = { p, o, d }; }
    if (best.d > 70) return null;
    const po = best.p === 0 && best.o === 1 ? { p: 0, o: oct + 1 } : { p: best.p, o: oct + best.o };
    return po;
  });
  const notes = [];
  let cur = null;
  lab.forEach((l, i) => {
    const same = cur && l && l.p === cur.pos && l.o === cur.oct;
    if (same) { cur.end = i; return; }
    if (cur) notes.push(cur);
    cur = l ? { pos: l.p, oct: l.o, startF: i, end: i } : null;
  });
  if (cur) notes.push(cur);
  // drop very short notes (gamaka movement), merge repeats separated by tiny gaps
  const minF = Math.round(0.09 / hop);
  const kept = [];
  for (const n of notes) {
    if (n.end - n.startF + 1 < minF) continue;
    const last = kept[kept.length - 1];
    if (last && last.pos === n.pos && last.oct === n.oct && (n.startF - last.end) * hop < 0.12) { last.end = n.end; continue; }
    kept.push(n);
  }
  return kept.map(n => ({ pos: n.pos, oct: n.oct, start: n.startF * hop, dur: (n.end - n.startF + 1) * hop }));
}

/** Beat period from note onsets + loudness changes. Returns {bpm, cycle: {beats, strength}[]} */
export function tempo(an, notes) {
  const { rms, hop } = an;
  const N = rms.length, on = new Float32Array(N);
  for (let i = 1; i < N; i++) on[i] = Math.max(0, rms[i] - rms[i - 1]);
  const mx = Math.max(...on) || 1;
  for (const n of notes) { const i = Math.round(n.start / hop); if (i < N) on[i] += mx * 0.5; }
  const ac = lag => { let s = 0; for (let i = lag; i < N; i++) s += on[i] * on[i - lag]; return s / (N - lag); };
  let best = null;
  for (let bpm = 40; bpm <= 160; bpm += 1) {
    const lag = Math.round(60 / bpm / hop);
    const v = ac(lag) + 0.5 * ac(2 * lag);
    if (!best || v > best.v) best = { bpm, v, lag };
  }
  let bpm = best.bpm;
  while (bpm > 100) bpm /= 2;
  while (bpm < 45) bpm *= 2;
  const lag = Math.round(60 / bpm / hop);
  const cycle = [8, 7, 6, 5, 3].map(b => ({ beats: b, strength: ac(lag * b) })).sort((a, b) => b.strength - a.strength);
  return { bpm: Math.round(bpm), cycle };
}

const LETTER = ['s', 'r', 'r', 'g', 'g', 'm', 'm', 'p', 'd', 'd', 'n', 'n'];
/** Name a position the way the raga names it (pos 3 = G2 in Kharaharapriya, R3 in others…) */
function letterFor(pos, raga) {
  if (raga) for (const t of [...raga.aro, ...raga.ava]) { const b = t.replace(/['.]/g, ''); if (POS[b] === pos) return b[0].toLowerCase(); }
  return LETTER[pos];
}

/** notes -> app notation lines (nadai 2: two aksharas per beat; Adi = 16 aksharas per line) */
export function toNotation(notes, bpm, raga, perLine = 16) {
  if (!notes.length) return [];
  const ak = 60 / bpm / 2;
  const toks = [];
  let t = notes[0].start;
  for (const n of notes) {
    const gap = Math.round((n.start - t) / ak);
    if (gap > 0 && toks.length) for (let k = 0; k < Math.min(gap, 4); k++) toks.push(',');
    const len = Math.max(1, Math.round(n.dur / ak));
    toks.push(letterFor(n.pos, raga) + (n.oct > 0 ? "'".repeat(n.oct) : n.oct < 0 ? '.'.repeat(-n.oct) : ''));
    for (let k = 1; k < len; k++) toks.push(',');
    t = n.start + len * ak;
  }
  const lines = [];
  for (let i = 0; i < toks.length; i += perLine) {
    const row = toks.slice(i, i + perLine);
    while (row.length < perLine) row.push(',');
    // bars for Adi: | after 4 beats, | after 6, || at the end
    const q = perLine / 8;
    lines.push(row.map((x, k) => x + (k === q * 4 - 1 || k === q * 6 - 1 ? ' |' : '')).join(' ') + ' ||');
  }
  return lines;
}
