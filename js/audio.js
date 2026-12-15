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
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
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

// ---------- Guide voice (vowel-like 'aa') ----------
// events: [{cents, start, len, gamaka}] in aksharas; plays from time t0 with akshara duration akDur.
export function playGuide(events, t0, akDur, sa, vol = 0.5) {
  const c = ac();
  const osc = c.createOscillator(); osc.type = 'sawtooth';
  const sum = c.createGain(); sum.gain.value = 1;
  const formants = [[800, 6, 1.0], [1150, 8, 0.55], [2900, 10, 0.18]];
  for (const [f, q, gn] of formants) {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const g = c.createGain(); g.gain.value = gn;
    osc.connect(bp); bp.connect(g); g.connect(sum);
  }
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  const lg = c.createGain(); lg.gain.value = 0.35; osc.connect(lp); lp.connect(lg); lg.connect(sum);
  const env = c.createGain(); env.gain.value = 0;
  sum.connect(env); env.connect(out());
  // vibrato / kampita
  const lfo = c.createOscillator(); lfo.frequency.value = 5.5;
  const lfoG = c.createGain(); lfoG.gain.value = 0; lfo.connect(lfoG); lfoG.connect(osc.detune);

  const peak = vol * 1.6;
  let prevEnd = null, prevCents = null;
  if (!events.length) return { stop() {}, end: t0 };
  osc.frequency.setValueAtTime(centsToHz(events[0].cents, sa), t0);
  for (const e of events) {
    const ts = t0 + e.start * akDur, te = ts + e.len * akDur;
    const f = centsToHz(e.cents, sa);
    if (prevEnd !== null && Math.abs(prevEnd - ts) < 1e-3) {
      // glide into the new note (short, like a voice)
      osc.frequency.setTargetAtTime(f, ts - 0.01, 0.018);
      if (prevCents === e.cents) { // re-articulate a repeated note
        env.gain.setTargetAtTime(peak * 0.25, ts - 0.05, 0.012);
        env.gain.setTargetAtTime(peak, ts, 0.02);
      }
    } else {
      osc.frequency.setValueAtTime(f, ts);
      env.gain.setTargetAtTime(peak, ts, 0.03);
    }
    lfoG.gain.setValueAtTime(e.gamaka ? 45 : 8, ts);
    prevEnd = te; prevCents = e.cents;
  }
  const end = t0 + (events[events.length - 1].start + events[events.length - 1].len) * akDur;
  env.gain.setTargetAtTime(0, end - 0.04, 0.03);
  osc.start(t0); lfo.start(t0); osc.stop(end + 0.4); lfo.stop(end + 0.4);
  return { stop() { try { env.gain.cancelScheduledValues(0); env.gain.setTargetAtTime(0, ac().currentTime, 0.02); osc.stop(ac().currentTime + 0.1); lfo.stop(ac().currentTime + 0.1); } catch (_) {} }, end };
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
export function playSequence(events, sa, akDur = 0.45, vol = 0.5) {
  const t0 = ac().currentTime + 0.1;
  return playGuide(events, t0, akDur, sa, vol);
}
