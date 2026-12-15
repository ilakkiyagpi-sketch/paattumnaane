// All sound is synthesised in the browser: tanpura, guide voice, tala clicks. No recordings needed.
import { centsToHz } from './music.js';

let ctx = null, master = null;
export function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function out() { ac(); return master; }
export function outputLatency() { const c = ac(); return (c.outputLatency || 0) + (c.baseLatency || 0); }

// ---------- Tanpura ----------
let tanpuraWave = null;
function getTanpuraWave() {
  if (tanpuraWave) return tanpuraWave;
  const N = 40, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    // rich spectrum with a 'jawari' bump around harmonics 6-14
    im[n] = (1 / Math.pow(n, 0.9)) * (1 + 1.4 * Math.exp(-Math.pow((n - 10) / 4, 2)));
  }
  tanpuraWave = ac().createPeriodicWave(re, im);
  return tanpuraWave;
}

export class Tanpura {
  constructor() { this.on = false; this.timer = null; this.vol = 0.5; }
  start(sa, { firstString = 'P', vol = 0.5 } = {}) {
    this.stop();
    const c = ac();
    this.sa = sa; this.vol = vol; this.on = true;
    this.bus = c.createGain(); this.bus.gain.value = vol; this.bus.connect(out());
    const first = firstString === 'M' ? sa * 2 / 3 : firstString === 'N' ? sa * 15 / 16 : sa * 3 / 4;
    this.pattern = [[first, 0.6], [sa, 0.6], [sa, 0.6], [sa / 2, 1.2]];
    this.next = c.currentTime + 0.05; this.i = 0;
    const tick = () => {
      while (this.next < c.currentTime + 1.0) {
        const [f, gap] = this.pattern[this.i % 4];
        this.pluck(f, this.next);
        this.next += gap; this.i++;
      }
    };
    tick();
    this.timer = setInterval(tick, 250);
  }
  pluck(f, t) {
    const c = ac();
    const g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(900, t + 2.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); // soft: the tanpura is a background drone
    g.gain.exponentialRampToValueAtTime(0.0008, t + 4.0);
    for (const det of [-3, 3]) {
      const o = c.createOscillator();
      o.setPeriodicWave(getTanpuraWave());
      o.frequency.value = f; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + 4.1);
    }
    lp.connect(g); g.connect(this.bus);
  }
  setVolume(v) { this.vol = v; if (this.bus) this.bus.gain.value = v; }
  stop() {
    clearInterval(this.timer); this.timer = null; this.on = false;
    if (this.bus) { const b = this.bus; b.gain.setTargetAtTime(0, ac().currentTime, 0.3); setTimeout(() => b.disconnect(), 1500); this.bus = null; }
  }
}
export const tanpura = new Tanpura();

// ---------- Guide voice ----------
// A synthetic singing voice. When lyrics are given it shapes each note into the vowel of its
// Tamil syllable (கா → "aa", தி → "i", ரு → "u" …) and adds the consonant at the start,
// so it sings along the words rather than only "aa".
// Five formants per vowel: [frequency Hz, bandwidth Hz, level] (a neutral adult voice)
const VOWELS = {
  a: [[750, 90, 1], [1200, 110, 0.5], [2550, 160, 0.22], [3400, 250, 0.12], [4200, 300, 0.06]],
  i: [[300, 60, 1], [2200, 120, 0.32], [2950, 170, 0.2], [3500, 250, 0.1], [4200, 300, 0.05]],
  u: [[330, 60, 1], [800, 90, 0.38], [2400, 160, 0.1], [3300, 250, 0.06], [4100, 300, 0.03]],
  e: [[450, 70, 1], [1900, 120, 0.4], [2600, 170, 0.22], [3400, 250, 0.1], [4200, 300, 0.05]],
  o: [[470, 70, 1], [850, 90, 0.45], [2500, 160, 0.12], [3300, 250, 0.07], [4100, 300, 0.04]],
};
const SIGN_V = { 'ா': 'a', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'i', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'u' };
const IND_V = { 'அ': 'a', 'ஆ': 'a', 'இ': 'i', 'ஈ': 'i', 'உ': 'u', 'ஊ': 'u', 'எ': 'e', 'ஏ': 'e', 'ஐ': 'i', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'u' };
const NASAL = 'மநனணஙஞ', NOISY = 'கசடதபறஸஷஜஹ';
/** Tamil (or latin) syllable -> { v: vowel key, c: 'nasal'|'noise'|'soft'|null } */
export function syllableSound(s) {
  if (!s || s === '-' || s === ',') return null;
  const ch = s[0];
  if (IND_V[ch]) return { v: IND_V[ch], c: null };
  if (ch >= 'க' && ch <= 'ஹ') {
    const sign = s[1] && SIGN_V[s[1]];
    return { v: sign || 'a', c: NASAL.includes(ch) ? 'nasal' : NOISY.includes(ch) ? 'noise' : 'soft' };
  }
  const m = s.toLowerCase().match(/[aeiou]/);
  return { v: m ? m[0] : 'a', c: /^[aeiou]/i.test(s) ? null : /^[mn]/i.test(s) ? 'nasal' : /^[kcgtdpbsjh]/i.test(s) ? 'noise' : 'soft' };
}
let glottalWave = null, roomIR = null;
// Smooth glottal-pulse tone (harmonics fall ~10 dB/octave): softer and more voice-like than a sawtooth
function glottal(c) {
  if (glottalWave) return glottalWave;
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) im[n] = Math.pow(n, -1.7) * (n === 1 ? 0.8 : 1);
  return (glottalWave = c.createPeriodicWave(re, im, { disableNormalization: false }));
}
// A small room, so the voice does not sound dry and robotic
function room(c) {
  if (roomIR) return roomIR;
  const len = Math.floor(c.sampleRate * 1.3), buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  return (roomIR = buf);
}
function noiseSource(c, secs) {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
}

// events: [{cents, start, len, gamaka}] in aksharas; plays from time t0 with akshara duration akDur.
// syl (optional): one lyric syllable per akshara, '-' = keep singing the previous syllable.
export function playGuide(events, t0, akDur, sa, vol = 0.5, syl = null) {
  const c = ac();
  if (!events.length) return { stop() {}, end: t0 };
  const nodes = [];
  const osc = c.createOscillator(); osc.setPeriodicWave(glottal(c)); nodes.push(osc);
  // breath noise, follows the voice loudness
  const br = noiseSource(c, 1); nodes.push(br);
  const brF = c.createBiquadFilter(); brF.type = 'bandpass'; brF.frequency.value = 2500; brF.Q.value = 0.7;
  const brG = c.createGain(); brG.gain.value = 0.045; br.connect(brF); brF.connect(brG);
  // formant filter bank (vocal tract)
  const tract = c.createGain(); osc.connect(tract); brG.connect(tract);
  const sum = c.createGain(); sum.gain.value = 1;
  const bank = VOWELS.a.map(([f, bw, g]) => {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = f / bw;
    const gn = c.createGain(); gn.gain.value = g * Math.sqrt(f / bw) * 0.6;
    tract.connect(bp); bp.connect(gn); gn.connect(sum); return { bp, gn };
  });
  const body = c.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 900; // chest warmth
  const bodyG = c.createGain(); bodyG.gain.value = 0.25; osc.connect(body); body.connect(bodyG); bodyG.connect(sum);
  const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5000;
  const env = c.createGain(); env.gain.value = 0;
  sum.connect(tone); tone.connect(env);
  const dry = c.createGain(); dry.gain.value = 0.85; env.connect(dry); dry.connect(out());
  const verb = c.createConvolver(); verb.buffer = room(c); const wet = c.createGain(); wet.gain.value = 0.22;
  env.connect(verb); verb.connect(wet); wet.connect(out());
  // vibrato (kampita) + slow natural drift
  const vib = c.createOscillator(); vib.frequency.value = 5.3; const vibG = c.createGain(); vibG.gain.value = 0;
  vib.connect(vibG); vibG.connect(osc.detune); nodes.push(vib);
  const drift = c.createOscillator(); drift.frequency.value = 0.37; const driftG = c.createGain(); driftG.gain.value = 4;
  drift.connect(driftG); driftG.connect(osc.detune); nodes.push(drift);

  const peak = vol * 1.5;
  const words = syl && syl.some(s => s && s !== '-' && s !== '|');
  let prevEnd = null, prevCents = null, vowel = 'a';
  const setVowel = (v, t, tau) => VOWELS[v].forEach(([f, bw, g], k) => {
    bank[k].bp.frequency.setTargetAtTime(f, t, tau); bank[k].bp.Q.setTargetAtTime(f / bw, t, tau);
    bank[k].gn.gain.setTargetAtTime(g * Math.sqrt(f / bw) * 0.6, t, tau);
  });
  for (const e of events) {
    const ts = t0 + e.start * akDur, dur = e.len * akDur, te = ts + dur;
    const f = centsToHz(e.cents, sa);
    const snd = words ? syllableSound(syl[e.start]) : null;
    const legato = prevEnd !== null && Math.abs(prevEnd - ts) < 1e-3;
    if (snd) {
      if (snd.c && legato) { // consonant: the voice closes briefly, then opens into the new vowel
        const dip = snd.c === 'nasal' ? 0.4 : snd.c === 'soft' ? 0.3 : 0.12;
        env.gain.setTargetAtTime(peak * dip, ts - 0.06, 0.015);
        env.gain.setTargetAtTime(peak, ts + 0.005, 0.035);
        if (snd.c === 'nasal') tone.frequency.setTargetAtTime(1200, ts - 0.06, 0.01), tone.frequency.setTargetAtTime(5000, ts + 0.01, 0.03);
        if (snd.c === 'noise') { brG.gain.setTargetAtTime(0.35, ts - 0.05, 0.005); brG.gain.setTargetAtTime(0.045, ts, 0.02); }
      }
      if (snd.v !== vowel || !legato) { setVowel(snd.v, ts - 0.03, 0.03); vowel = snd.v; }
    }
    if (legato) {
      // slide into the new note like a singer (portamento), slower for gamaka notes
      osc.frequency.setTargetAtTime(f, ts - 0.035, e.gamaka ? 0.05 : 0.03);
      if (!snd && prevCents === e.cents && !(words && syl[e.start] === '-')) {
        env.gain.setTargetAtTime(peak * 0.45, ts - 0.05, 0.015); env.gain.setTargetAtTime(peak, ts, 0.03);
      }
    } else {
      // phrase start: begin slightly below and scoop up, soft attack
      osc.frequency.setValueAtTime(f * Math.pow(2, -40 / 1200), ts);
      osc.frequency.setTargetAtTime(f, ts + 0.01, 0.04);
      env.gain.setValueAtTime(0.0001, ts);
      env.gain.setTargetAtTime(peak, ts, 0.06);
      if (prevEnd !== null && ts - prevEnd > 0.05) env.gain.setTargetAtTime(0.0001, prevEnd - 0.02, 0.05);
    }
    // vibrato only on held notes, growing after the note settles; wide for gamaka
    vibG.gain.cancelScheduledValues(ts);
    vibG.gain.setTargetAtTime(e.gamaka ? 35 : 0, ts, 0.05);
    if (!e.gamaka && dur > 0.6) vibG.gain.setTargetAtTime(16, ts + Math.min(0.35, dur * 0.4), 0.15);
    prevEnd = te; prevCents = e.cents;
  }
  const end = t0 + (events[events.length - 1].start + events[events.length - 1].len) * akDur;
  env.gain.setTargetAtTime(0, end - 0.06, 0.06);
  for (const n of nodes) { n.start(t0); n.stop(end + 0.6); }
  return {
    stop() { try { const now = ac().currentTime; env.gain.cancelScheduledValues(0); env.gain.setTargetAtTime(0, now, 0.03); for (const n of nodes) n.stop(now + 0.15); } catch (_) {} },
    end
  };
}

// ---------- Tala clicks ----------
export function click(t, action, vol = 0.5, countIn = false) {
  if (action === 'rest' && !countIn) return;
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  const f = countIn ? 1800 : action === 'clap' ? 1400 : action === 'wave' ? 650 : 950;
  const v = (action === 'clap' ? 1 : 0.6) * vol;
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g); g.connect(out()); o.start(t); o.stop(t + 0.09);
}

// Play a simple swara sequence (theory "try it" buttons)
export function playSequence(events, sa, akDur = 0.45, vol = 0.5, syl = null) {
  const t0 = ac().currentTime + 0.1;
  return playGuide(events, t0, akDur, sa, vol, syl);
}

// ---------- Speak the words (phone's own Tamil text-to-speech, if installed) ----------
export function tamilVoice() {
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return vs.find(v => /^ta/i.test(v.lang)) || null;
}
export function speakTamil(text, rate = 0.7) {
  if (!window.speechSynthesis) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ta-IN'; u.rate = rate;
  const v = tamilVoice(); if (v) u.voice = v;
  speechSynthesis.speak(u);
  return !!v;
}
if (window.speechSynthesis) speechSynthesis.getVoices(); // starts loading the voice list
