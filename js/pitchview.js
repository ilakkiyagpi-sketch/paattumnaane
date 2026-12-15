// Canvas "piano roll": target swaras as bars, the learner's voice as a line.
import { swaraText } from './music.js';

const COLORS = { good: '#2e9e5b', sharp: '#d99a1e', flat: '#d99a1e', wrong: '#d2453b', missed: '#9aa0a6' };

export class PitchView {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.frames = []; this.result = null; this.cursor = -1;
  }
  setup(parsed, akDur) {
    this.parsed = parsed; this.akDur = akDur; this.total = parsed.aks.length * akDur;
    const cs = parsed.events.map(e => e.cents);
    this.lo = Math.min(...cs) - 250; this.hi = Math.max(...cs) + 250;
    this.frames = []; this.result = null; this.cursor = -1;
    this.draw();
  }
  push(t, c) { this.frames.push({ t, c }); }
  setCursor(t) { this.cursor = t; }
  setResult(r) { this.result = r; this.draw(); }
  css(name, fb) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb; }
  draw() {
    const cv = this.cv, dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!this.parsed) return;
    const padL = 30;
    const X = t => padL + (t / this.total) * (w - padL - 6);
    const Y = c => h - 8 - ((c - this.lo) / (this.hi - this.lo)) * (h - 16);
    const fg = this.css('--muted', '#888'), line = this.css('--line', '#ddd'), accent = this.css('--accent', '#b3541e');
    // swara guide lines
    const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    g.font = `${Math.round(12 * scale)}px "Noto Sans Tamil", "Nirmala UI", system-ui, sans-serif`; g.textBaseline = 'middle';
    const seen = new Set();
    for (const e of this.parsed.events) {
      if (seen.has(e.cents)) continue; seen.add(e.cents);
      const y = Y(e.cents);
      g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(padL, y); g.lineTo(w, y); g.stroke();
      g.fillStyle = fg; g.fillText(swaraText(e), 4, y);
      if (e.oct) { g.fillStyle = accent; g.beginPath(); g.arc(22, y + (e.oct > 0 ? -6 : 6), 2, 0, 7); g.fill(); }
    }
    // akshara grid
    g.strokeStyle = line;
    this.parsed.bars.forEach(b => { const x = X((b.at + 1) * this.akDur); g.lineWidth = b.type === 2 ? 2 : 1; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - 4); g.stroke(); });
    // target bars
    this.parsed.events.forEach((e, i) => {
      const st = this.result ? this.result.notes[i].status : null;
      g.fillStyle = st ? COLORS[st] : accent;
      g.globalAlpha = st ? 0.55 : 0.28;
      const x0 = X(e.start * this.akDur), x1 = X((e.start + e.len) * this.akDur);
      const y = Y(e.cents);
      g.fillRect(x0 + 1, y - 5, Math.max(2, x1 - x0 - 2), 10);
    });
    g.globalAlpha = 1;
    // voice
    g.strokeStyle = this.css('--voice', '#1f5fbf'); g.lineWidth = 2.2; g.lineJoin = 'round';
    let prev = null;
    g.beginPath();
    for (const f of this.frames) {
      if (f.c == null || f.t < 0 || f.t > this.total) { prev = null; continue; }
      // fold octave errors visually close to the targets
      let c = f.c; while (c > this.hi + 300) c -= 1200; while (c < this.lo - 300) c += 1200;
      const x = X(f.t), y = Y(c);
      if (prev && f.t - prev.t < 0.09 && Math.abs(c - prev.c) < 400) g.lineTo(x, y); else g.moveTo(x, y);
      prev = { t: f.t, c };
    }
    g.stroke();
    if (this.cursor >= 0 && this.cursor <= this.total) {
      g.strokeStyle = accent; g.lineWidth = 1.5; const x = X(this.cursor);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
  }
}
