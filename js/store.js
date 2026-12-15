// Everything is stored on this device (localStorage). Export/import gives a JSON backup.
const KEY = 'paattumnaane.v1';

const DEFAULTS = {
  settings: {
    setupDone: false, saHz: 196.0, kattai: '5', fineCents: 0,
    tanpuraVol: 0.45, guideVol: 0.5, clickVol: 0.5,
    earphones: true, latencyMs: 0, bpm: 60, tolerance: 35, textScale: 1.1
  },
  progress: {},       // lessonId -> { lines: { 'i@k': {best, attempts, last} }, done: {1:bool,2:bool} }
  theoryRead: {},     // theoryId -> date
  log: {},            // 'YYYY-MM-DD' -> { seconds, warmup, lines }
  mistakes: {},       // 'YYYY-MM-DD' -> { key: count }
  userSongs: []
};

let state = load();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return structuredClone(DEFAULTS);
    return { ...structuredClone(DEFAULTS), ...raw, settings: { ...DEFAULTS.settings, ...(raw.settings || {}) } };
  } catch (_) { return structuredClone(DEFAULTS); }
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} }
export function get() { return state; }
export const settings = () => state.settings;
export function setSetting(k, v) { state.settings[k] = v; save(); }

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayLog() { return (state.log[today()] ||= { seconds: 0, warmup: 0, lines: 0 }); }

export function addPractice(seconds) { dayLog().seconds += seconds; save(); }
export function recordWarmup(score) { const l = dayLog(); l.warmup = Math.max(l.warmup, score); save(); }

export function recordLine(lessonId, lineKey, score, mistakes = []) {
  const p = (state.progress[lessonId] ||= { lines: {}, done: {} });
  const r = (p.lines[lineKey] ||= { best: 0, attempts: 0, last: 0 });
  r.attempts++; r.last = score; r.best = Math.max(r.best, score);
  dayLog().lines++;
  const m = (state.mistakes[today()] ||= {});
  for (const k of mistakes) m[k] = (m[k] || 0) + 1;
  save();
  return r;
}
export function lineBest(lessonId, lineKey) { return state.progress[lessonId]?.lines[lineKey]?.best || 0; }
export function setDone(lessonId, kalam) { const p = (state.progress[lessonId] ||= { lines: {}, done: {} }); p.done[kalam] = true; save(); }
export function isDone(lessonId, kalam = 1) { return !!state.progress[lessonId]?.done?.[kalam]; }

export function markTheory(id) { state.theoryRead[id] = today(); save(); }
export function theoryRead(id) { return !!state.theoryRead[id]; }

export function streak() {
  // consecutive practice days ending today (today may still be empty)
  let n = 0; const d = new Date();
  for (let i = 0; i < 3650; i++) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const l = state.log[k];
    const active = l && (l.seconds > 60 || l.lines > 0);
    if (active) n++; else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export function lastDays(n = 7) {
  const out = []; const d = new Date();
  for (let i = 0; i < n; i++) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.unshift({ day: k, ...(state.log[k] || { seconds: 0, warmup: 0, lines: 0 }) });
    d.setDate(d.getDate() - 1);
  }
  return out;
}
export function topMistakes(days = 7) {
  const agg = {};
  for (const { day } of lastDays(days)) for (const [k, v] of Object.entries(state.mistakes[day] || {})) agg[k] = (agg[k] || 0) + v;
  return Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 3);
}

export function saveUserSong(song) {
  const i = state.userSongs.findIndex(s => s.id === song.id);
  if (i >= 0) state.userSongs[i] = song; else state.userSongs.push(song);
  save();
}
export function deleteUserSong(id) { state.userSongs = state.userSongs.filter(s => s.id !== id); save(); }

export function exportJSON() { return JSON.stringify(state, null, 1); }
export function importJSON(text) { const d = JSON.parse(text); if (!d.settings) throw new Error('Not a Paattum Naane backup'); state = { ...structuredClone(DEFAULTS), ...d }; save(); }
export function resetAll() { state = structuredClone(DEFAULTS); save(); }
