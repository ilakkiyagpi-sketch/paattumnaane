// Microphone + YIN pitch detection (de Cheveigné & Kawahara 2002). Runs fully on-device.
import { ac } from './audio.js';

export function yin(buf, sr, threshold = 0.15, minF = 70, maxF = 1100) {
  const maxTau = Math.min(Math.floor(sr / minF), Math.floor(buf.length / 2));
  const minTau = Math.max(2, Math.floor(sr / maxF));
  const W = buf.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  // cumulative mean normalised difference
  d[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxTau; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (d[t] < threshold) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; }
  }
  if (tau < 0) return null;
  // parabolic interpolation
  let better = tau;
  if (tau > 1 && tau < maxTau) {
    const a = d[tau - 1], b = d[tau], c = d[tau + 1];
    const den = a + c - 2 * b;
    if (den) better = tau + (a - c) / (2 * den);
  }
  return { hz: sr / better, conf: 1 - d[tau] };
}

export class Mic {
  constructor() { this.stream = null; this.timer = null; this.listeners = new Set(); this.gate = 0.008; }

  async start({ echoCancellation = true } = {}) {
    if (this.stream) return;
    const ctx = ac();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
    });
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser();
    this.an.fftSize = 2048;
    this.src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    const lat = (ctx.baseLatency || 0) + 0.02; // approximate input latency
    this.timer = setInterval(() => {
      this.an.getFloatTimeDomainData(this.buf);
      let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(s / this.buf.length);
      // window centre is ~half a buffer in the past
      const t = ctx.currentTime - lat - (this.buf.length / 2) / ctx.sampleRate;
      let hz = null;
      if (rms > this.gate) { const r = yin(this.buf, ctx.sampleRate); if (r && r.conf > 0.8) hz = r.hz; }
      const frame = { t, hz, rms };
      for (const fn of this.listeners) fn(frame);
    }, 25);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null; this.listeners.clear();
  }
}

export const mic = new Mic();

export function median(a) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y); const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
