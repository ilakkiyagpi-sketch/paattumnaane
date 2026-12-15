// Runs a listen / sing session for one line and scores the singing.
// Scoring rules are documented in .claude/skills/carnatic-vocal/references/scoring.md
import { ac, playGuide, click, outputLatency } from './audio.js';
import { mic, median } from './pitch.js';
import { hzToCents, nearestName, swaraText, variantLabel } from './music.js';

export function timing({ nadai = 1, kalam = 1, bpm = 60 }) {
  const beatDur = 60 / bpm;
  const akPerBeat = nadai * kalam;
  return { beatDur, akPerBeat, akDur: beatDur / akPerBeat };
}

/**
 * opts: { parsed, tala, nadai, kalam, bpm, sa, guideVol, clickVol, record, latencyMs, onTick, onFrame }
 * returns { done: Promise<{frames, akDur}>, stop() }
 */
export function runSession(opts) {
  const c = ac();
  const { parsed, tala, sa } = opts;
  const { beatDur, akPerBeat, akDur } = timing(opts);
  const L = tala.beats.length;
  const countBeats = Math.min(4, L);
  const t0 = c.currentTime + 0.25 + countBeats * beatDur;
  const nAks = parsed.aks.length;
  const lineBeats = Math.ceil(nAks / akPerBeat);
  const outLat = outputLatency();

  for (let i = 0; i < countBeats; i++) click(t0 - (countBeats - i) * beatDur, 'clap', opts.clickVol, true);
  for (let i = 0; i < lineBeats; i++) click(t0 + i * beatDur, tala.beats[i % L], opts.clickVol);
  let guide = null;
  if (opts.guideVol > 0) guide = playGuide(parsed.events, t0, akDur, sa, opts.guideVol, parsed.syl);

  const frames = [];
  let off = null;
  const shift = outLat + (opts.latencyMs || 0) / 1000;
  if (opts.record) {
    off = mic.on(f => {
      const rel = f.t - t0 - shift;
      if (rel < -0.6) return;
      frames.push({ t: rel, hz: f.hz });
      opts.onFrame && opts.onFrame(rel, f.hz ? hzToCents(f.hz, sa) : null);
    });
  }
  const end = t0 + nAks * akDur + 0.35;
  let raf = 0, stopped = false, resolveFn;
  const done = new Promise(res => { resolveFn = res; });
  const loop = () => {
    if (stopped) return;
    const now = c.currentTime - outLat;
    const rel = now - t0;
    if (rel < 0) opts.onTick && opts.onTick({ phase: 'count', count: Math.ceil(-rel / beatDur), ak: -1, beat: -1, t: rel });
    else opts.onTick && opts.onTick({ phase: 'sing', ak: Math.min(nAks - 1, Math.floor(rel / akDur)), beat: Math.floor(rel / beatDur) % L, t: rel });
    if (c.currentTime >= end) { finish(); return; }
    raf = requestAnimationFrame(loop);
  };
  const finish = () => {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf);
    off && off();
    opts.onTick && opts.onTick({ phase: 'done', ak: -1, beat: -1 });
    resolveFn({ frames, akDur, total: nAks * akDur });
  };
  raf = requestAnimationFrame(loop);
  return { done, akDur, total: nAks * akDur, stop() { guide && guide.stop(); finish(); } };
}

const KEY_TEXT = {
  quiet: 'Singing too softly for the microphone',
  late: 'Coming in late on new notes (dragging)',
  early: 'Coming in early on new notes (rushing)',
  'drift-sharp': 'Whole line above your shruti',
  'drift-flat': 'Whole line below your shruti',
  wobble: 'Long notes not steady',
  octave: 'Singing in a different octave'
};
export function mistakeText(k) {
  if (KEY_TEXT[k]) return KEY_TEXT[k];
  const [kind, v] = k.split(':');
  const name = v ? variantLabel(v) : '';
  if (kind === 'flat') return `${name} sung flat (too low)`;
  if (kind === 'sharp') return `${name} sung sharp (too high)`;
  if (kind === 'wrong') return `${name} sung as a different swara`;
  if (kind === 'missed') return `${name} not sung`;
  return k;
}

function std(a) { if (a.length < 2) return 0; const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / a.length); }
const clamp01 = x => Math.max(0, Math.min(1, x));

export function scoreLine(parsed, frames, akDur, sa, { tol = 35 } = {}) {
  const evs = parsed.events;
  const notes = [];
  const lags = [];
  let octaveCount = 0;
  evs.forEach((e, idx) => {
    const ts = e.start * akDur, te = (e.start + e.len) * akDur, dur = te - ts;
    const skip = Math.min(0.12, dur * 0.3);
    const fr = frames.filter(f => f.t >= ts + skip && f.t < te);
    const voiced = fr.filter(f => f.hz);
    const cov = fr.length ? voiced.length / fr.length : 0;
    const t = e.gamaka ? Math.max(60, tol) : tol;
    let dev = NaN, inTune = 0, wob = 0, oct = 0;
    if (voiced.length) {
      const diffs = voiced.map(f => hzToCents(f.hz, sa) - e.cents);
      oct = Math.round(median(diffs) / 1200) * 1200;
      const d2 = diffs.map(d => d - oct);
      dev = median(d2);
      inTune = d2.filter(d => Math.abs(d) <= t).length / d2.length;
      wob = std(d2);
      if (oct !== 0) octaveCount++;
    }
    let status;
    if (cov < 0.3) status = 'missed';
    else if (Math.abs(dev) <= t) status = 'good';
    else if (Math.abs(dev) <= t + 45) status = dev > 0 ? 'sharp' : 'flat';
    else status = 'wrong';
    const devScore = isNaN(dev) ? 0 : clamp01(1 - (Math.abs(dev) - t * 0.5) / (t * 3));
    const score = status === 'missed' ? 0 : 100 * Math.sqrt(cov) * (0.6 * inTune + 0.4 * devScore);
    const sung = isNaN(dev) ? null : nearestName(e.cents + dev);
    // onset timing for a change of note
    const prev = evs[idx - 1];
    if (prev && prev.cents !== e.cents && status !== 'missed') {
      const win = frames.filter(f => f.t >= ts - Math.min(0.35, akDur * 0.6) && f.t < te);
      for (let i = 0; i + 2 < win.length; i++) {
        const ok = k => win[k].hz && Math.abs(hzToCents(win[k].hz, sa) - oct - e.cents) <= 50;
        if (ok(i) && ok(i + 1) && ok(i + 2)) { lags.push(win[i].t - ts); break; }
      }
    }
    notes.push({ e, status, dev, cov, inTune, wob, score, sung });
  });

  const wsum = evs.reduce((s, e) => s + e.len, 0) || 1;
  const pitch = notes.reduce((s, n) => s + n.score * n.e.len, 0) / wsum;
  const coverage = notes.reduce((s, n) => s + n.cov * n.e.len, 0) / wsum;
  const medLag = lags.length >= 2 ? median(lags) : 0;
  const timingScore = lags.length >= 2 ? 100 * clamp01(1 - Math.max(0, Math.abs(medLag) - 0.06) / (akDur * 0.6)) : 100 * coverage;
  const near = notes.filter(n => n.status === 'good' || n.status === 'sharp' || n.status === 'flat').map(n => n.dev);
  const drift = near.length >= 3 ? median(near) : 0;
  const longs = notes.filter(n => n.e.len >= 2 && n.cov > 0.5 && !n.e.gamaka).map(n => n.wob);
  const wobble = longs.length ? median(longs) : 0;
  let total = 0.6 * pitch + 0.2 * timingScore + 0.2 * coverage * 100;
  // A wrong swara is a real mistake for a beginner: each one costs 10 points.
  const nWrong = notes.filter(n => n.status === 'wrong').length;
  total -= 10 * nWrong;
  if (nWrong) total = Math.min(total, 74); // pass only when every swara is the right one
  // You cannot pass a line with poor tala, however good the notes are.
  const talaCap = lags.length >= 2 && timingScore < 60;
  if (talaCap) total = Math.min(total, 70);
  total = Math.max(0, Math.round(total));

  // ---- feedback in plain words ----
  const msgs = []; const keys = [];
  const where = n => parsed.syl ? `"${parsed.syl[n.e.start]}"` : `note ${evs.indexOf(n.e) + 1}`;
  if (coverage < 0.5) {
    msgs.push({ kind: 'warn', text: 'I could hardly hear you. Sing a little louder and keep the phone 20–30 cm from your mouth. If this keeps happening, check the microphone permission.' });
    keys.push('quiet');
  }
  if (octaveCount > evs.length * 0.6) {
    msgs.push({ kind: 'warn', text: 'You sang in a different octave from the guide. That is OK for listening, but for practice choose a shruti that suits your voice (Settings → Find my shruti).' });
    keys.push('octave');
  }
  const wrong = notes.filter(n => n.status === 'wrong');
  for (const n of wrong.slice(0, 3)) {
    msgs.push({ kind: 'bad', text: `At ${where(n)} the swara should be ${swaraText(n.e, true)}, but you sang closer to ${n.sung}. Listen to that spot again.` });
  }
  wrong.forEach(n => keys.push(`wrong:${n.e.variant}`));
  const bySw = {};
  for (const n of notes.filter(n => n.status === 'sharp' || n.status === 'flat')) {
    const k = `${n.status}:${n.e.variant}`;
    (bySw[k] ||= []).push(n.dev);
  }
  for (const [k, ds] of Object.entries(bySw)) {
    const [kind, v] = k.split(':');
    const m = Math.round(median(ds));
    msgs.push({ kind: 'mid', text: `Your ${variantLabel(v)} is a little ${kind === 'sharp' ? 'high (sharp)' : 'low (flat)'} — about ${Math.abs(m)} cents${ds.length > 1 ? `, ${ds.length} times` : ''}. ${kind === 'sharp' ? 'Relax and bring it down slightly.' : 'Lift it slightly.'}` });
    keys.push(k);
  }
  if (Math.abs(drift) > 20 && !keys.includes('octave')) {
    msgs.push({ kind: 'mid', text: `Shruti: overall you were ${Math.round(Math.abs(drift))} cents ${drift > 0 ? 'above' : 'below'} your Sa. Before the next try, hum Sa with the tanpura for a few seconds.` });
    keys.push(drift > 0 ? 'drift-sharp' : 'drift-flat');
  }
  if (talaCap || (lags.length >= 2 && Math.abs(medLag) > Math.max(0.09, akDur * 0.25))) {
    msgs.push({ kind: 'mid', text: medLag > 0
      ? `Tala: you reached new swaras about ${Math.round(medLag * 1000)} ms late. Move to the next swara exactly on the click — keep the tala with your hand.`
      : `Tala: you moved to new swaras about ${Math.round(-medLag * 1000)} ms early (rushing). Wait for the click, hold each swara its full length.` });
    keys.push(medLag > 0 ? 'late' : 'early');
  }
  if (wobble > 30) {
    msgs.push({ kind: 'mid', text: 'Long notes are wavering. Take a breath before the line and hold the long swaras steady, like the tanpura.' });
    keys.push('wobble');
  }
  const missed = notes.filter(n => n.status === 'missed');
  if (missed.length && coverage >= 0.5) {
    msgs.push({ kind: 'mid', text: `${missed.length} swara${missed.length > 1 ? 's were' : ' was'} not heard (${missed.slice(0, 4).map(n => swaraText(n.e, true)).join(', ')}). Keep the sound going through the whole line.` });
    missed.forEach(n => keys.push(`missed:${n.e.variant}`));
  }
  if (!msgs.length) msgs.push({ kind: 'good', text: 'Beautiful — every swara was in place and on time.' });
  else if (total >= 75) msgs.unshift({ kind: 'good', text: 'Good! You passed this line. The notes below will make it even better.' });

  return { total, pitch: Math.round(pitch), timing: Math.round(timingScore), coverage: Math.round(coverage * 100), drift, medLag, wobble, notes, msgs, keys };
}
