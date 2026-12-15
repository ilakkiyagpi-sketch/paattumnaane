import { h, toast, talaStrip, notationGrid, scoreRing, swaraPills } from './ui.js';
import * as M from './music.js';
import * as S from './store.js';
import { ac, tanpura, playSequence, click, playGuide, speakTamil, tamilVoice } from './audio.js';

// Tanpura volume slider shown on practice screens
function tanpuraSlider() {
  const r = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: set().tanpuraVol, oninput: e => { S.setSetting('tanpuraVol', +e.target.value); tanpura.setVolume(+e.target.value); } });
  return h('label', { class: 'vol' }, h('span', {}, '🔉 Tanpura'), r);
}
// Speak a line's lyrics with the phone's Tamil voice
function sayWords(syl) {
  const text = (syl || []).filter(s => s && s !== '-' && s !== '|' && s !== '||').join('');
  if (!text) { toast('This line has no lyrics (swaras only).'); return; }
  const ok = speakTamil(text);
  if (!ok) toast(tamilVoice() === null && window.speechSynthesis ? 'No Tamil voice on this phone. Install "Google Speech Services" Tamil voice (Settings → Text-to-speech) to hear the words.' : 'Speaking…');
}
import { mic, median } from './pitch.js';
import { runSession, scoreLine, mistakeText, timing } from './practice.js';
import { PitchView } from './pitchview.js';
import { ocrToNotation } from './ocrparse.js';

const D = { talas: new Map(), theory: [], curriculum: null, catalog: [], lessons: new Map() };
const app = document.getElementById('app');
let cleanup = null;

// ---------------- helpers ----------------
const set = () => S.settings();
const saHz = () => set().saHz * Math.pow(2, (set().fineCents || 0) / 1200);
const kattaiLabel = () => { const k = M.KATTAI.find(x => x.k === set().kattai); return k ? `${k.k} kattai · ${k.note}` : `${Math.round(saHz())} Hz`; };
const tala = id => D.talas.get(id) || D.talas.get('adi');
const go = hash => { location.hash = hash; };
const applyScale = () => document.documentElement.style.setProperty('--scale', String(set().textScale || 1.1));
applyScale();

function allLessons() {
  const m = new Map(D.lessons);
  for (const s of S.get().userSongs) m.set(s.id, { ...s, mine: true });
  return m;
}
function lessonLines(lesson) {
  const out = [];
  (lesson.sections || []).forEach(sec => sec.lines.forEach(l => out.push({ ...l, section: sec.name })));
  return out;
}
function lessonProgress(lesson, kalam = 1) {
  const lines = lessonLines(lesson);
  const passed = lines.filter((_, i) => S.lineBest(lesson.id, `${i}@${kalam}`) >= D.curriculum.passScore).length;
  return { passed, total: lines.length };
}
function startTanpura() {
  const r = currentRagaForTanpura;
  const noPa = r && !r.aro.includes('P') && !r.ava.includes('P');
  tanpura.start(saHz(), { vol: set().tanpuraVol, firstString: noPa ? 'M' : 'P' });
}
let currentRagaForTanpura = null;

function topbar(title, back = '#/today', extra = null) {
  return h('header', { class: 'top' },
    h('a', { class: 'back', href: back, 'aria-label': 'Back' }, '‹'),
    h('h1', {}, title), extra);
}
function card(...kids) { return h('section', { class: 'card' }, ...kids); }

function nextTheory() {
  for (const st of D.curriculum.stages) for (const it of st.items) if (it.kind === 'theory' && !S.theoryRead(it.id)) return D.theory.find(t => t.id === it.id);
  return null;
}
function nextLesson() {
  const all = allLessons();
  for (const st of D.curriculum.stages) for (const it of st.items) if (it.kind === 'lesson' && !S.isDone(it.id, 1) && all.get(it.id)) return all.get(it.id);
  return S.get().userSongs.find(s => !S.isDone(s.id, 1)) || null;
}

// ---------------- screens ----------------
function screenToday() {
  const st = S.get();
  const streak = S.streak();
  const today = S.lastDays(1)[0];
  const th = nextTheory(), ls = nextLesson();
  const wk = S.lastDays(7);
  const maxS = Math.max(600, ...wk.map(d => d.seconds));
  const mist = S.topMistakes(7);
  app.append(...[
    h('header', { class: 'hero' },
      h('div', {}, h('h1', {}, 'பாட்டும் நானே'), h('p', { class: 'muted' }, 'Your daily Carnatic practice')),
      h('a', { class: 'chip', href: '#/settings' }, '🎵 ', kattaiLabel())),
    !st.settings.setupDone && card(h('h2', {}, 'Start here'), h('p', {}, 'First, let the app find the right shruti (base pitch) for your voice. It takes 2 minutes. Put on earphones.'), h('a', { class: 'btn primary', href: '#/setup' }, 'Find my shruti')),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', {}, String(streak)), h('span', {}, 'day streak')),
      h('div', { class: 'stat' }, h('b', {}, String(Math.round(today.seconds / 60))), h('span', {}, 'min today')),
      h('div', { class: 'stat' }, h('b', {}, String(today.lines)), h('span', {}, 'lines sung'))),
    h('h2', { class: 'sec' }, "Today's plan"),
    h('a', { class: 'plan' + (today.warmup ? ' done' : ''), href: '#/warmup' }, h('span', { class: 'n' }, '1'), h('div', {}, h('b', {}, 'Shruti warm-up · ஸாதகம்'), h('small', {}, today.warmup ? `Done today · ${today.warmup}/100` : 'Hold Sa, Pa, upper Sa with the tanpura · 5 min'))),
    ls ? h('a', { class: 'plan', href: `#/lesson/${ls.id}` }, h('span', { class: 'n' }, '2'), h('div', {}, h('b', {}, ls.titleTa || ls.title), h('small', {}, `${ls.title} · ${lessonProgress(ls).passed}/${lessonProgress(ls).total} lines passed · 15 min`)))
      : h('div', { class: 'plan done' }, h('span', { class: 'n' }, '2'), h('div', {}, h('b', {}, 'All lessons passed!'), h('small', {}, 'Add a song from your book in Songs.'))),
    th ? h('a', { class: 'plan', href: `#/theory/${th.id}` }, h('span', { class: 'n' }, '3'), h('div', {}, h('b', {}, `Theory: ${th.titleTa}`), h('small', {}, `${th.title} · 5 min`)))
      : h('div', { class: 'plan done' }, h('span', { class: 'n' }, '3'), h('div', {}, h('b', {}, 'Theory complete'), h('small', {}, 'Explore Ragas and Talas in Theory'))),
    mist.length ? card(h('h3', {}, 'Watch out for (last 7 days)'), h('ul', { class: 'mist' }, mist.map(([k, n]) => h('li', {}, mistakeText(k), h('small', {}, ` ×${n}`))))) : null,
    card(h('h3', {}, 'This week'), h('div', { class: 'week' }, wk.map(d => h('div', { class: 'wd' },
      h('div', { class: 'wbar', style: { height: `${Math.max(3, 60 * d.seconds / maxS)}px` }, title: `${Math.round(d.seconds / 60)} min` }),
      h('small', {}, 'SMTWTFS'[new Date(d.day + 'T12:00').getDay()])))))
  ].filter(Boolean));
}

function screenLearn() {
  const all = allLessons();
  app.append(h('header', { class: 'top' }, h('h1', {}, 'Learn · பாடம்')));
  for (const stg of D.curriculum.stages) {
    app.append(h('h2', { class: 'sec' }, `${stg.titleTa} · ${stg.title}`));
    const list = h('div', { class: 'list' });
    for (const it of stg.items) {
      if (it.kind === 'theory') {
        const t = D.theory.find(x => x.id === it.id); if (!t) continue;
        list.append(h('a', { class: 'row', href: `#/theory/${t.id}` }, h('span', { class: 'ico' }, S.theoryRead(t.id) ? '✓' : '📖'), h('div', {}, h('b', {}, t.titleTa), h('small', {}, t.title))));
      } else {
        const l = all.get(it.id); if (!l) continue;
        const p = lessonProgress(l), done2 = S.isDone(l.id, 2);
        list.append(h('a', { class: 'row', href: `#/lesson/${l.id}` }, h('span', { class: 'ico' }, S.isDone(l.id, 1) ? (done2 ? '★' : '✓') : '🎤'),
          h('div', {}, h('b', {}, l.titleTa || l.title), h('small', {}, `${l.title} · ${p.passed}/${p.total} lines`))));
      }
    }
    if (stg.id === 's4') {
      for (const s of S.get().userSongs) { const p = lessonProgress(s); list.append(h('a', { class: 'row', href: `#/lesson/${s.id}` }, h('span', { class: 'ico' }, S.isDone(s.id, 1) ? '✓' : '🎤'), h('div', {}, h('b', {}, s.titleTa || s.title), h('small', {}, `${s.title} · ${p.passed}/${p.total} lines`)))); }
      list.append(h('a', { class: 'row add', href: '#/songs' }, h('span', { class: 'ico' }, '+'), h('div', {}, h('b', {}, 'Add a song from your book'), h('small', {}, 'Any raga, any tala'))));
    }
    app.append(list);
  }
}

// --------- Lesson player (line by line) ---------
function screenLesson(id) {
  const lesson = allLessons().get(id);
  if (!lesson) { app.append(topbar('Not found'), card(h('p', {}, 'This lesson does not exist.'))); return; }
  const raga = M.getRaga(lesson.raga) || M.getRaga('mela-15');
  currentRagaForTanpura = raga;
  const tl = tala(lesson.tala);
  const lines = lessonLines(lesson);
  const parsedLines = lines.map(l => M.parseLine(l.swaram, l.sahityam, raga));
  const allParsed = lines.length > 1 ? M.parseLine(lines.map(l => l.swaram).join('  '), lines.every(l => l.sahityam) ? lines.map(l => l.sahityam).join('  ') : '', raga) : null;
  const state = { idx: 0, kalam: 1, bpm: lesson.tempo || set().bpm, guideSing: true, showVar: false, running: null };
  const firstUnpassed = parsedLines.findIndex((_, i) => S.lineBest(id, `${i}@1`) < D.curriculum.passScore);
  if (firstUnpassed > 0) state.idx = firstUnpassed;

  app.append(topbar(lesson.titleTa || lesson.title, '#/learn'));
  const meta = h('div', { class: 'meta' },
    h('a', { class: 'chip', href: `#/raga/${raga.id}` }, 'ராகம்: ', M.ragaLabel(raga)),
    h('a', { class: 'chip', href: '#/talas' }, 'தாளம்: ', `${tl.nameTa} · ${tl.name}`),
    lesson.composer && h('span', { class: 'chip ghost' }, lesson.composer));
  app.append(h('p', { class: 'sub' }, lesson.title), meta);
  if (lesson.notes) app.append(h('details', { class: 'notes' }, h('summary', {}, 'About this lesson'), h('p', {}, lesson.notes), lesson.source && h('p', { class: 'muted' }, 'Source: ', lesson.source)));
  if (lesson.audio && (lesson.audio.classMp3 || lesson.audio.youtube?.length)) app.append(realSinger(lesson.audio));

  const pills = h('div', { class: 'pills' });
  const lineBox = h('div', { class: 'linebox' });
  const strip = talaStrip(tl);
  const canvas = h('canvas', { class: 'pv', height: 160 });
  const pv = new PitchView(canvas);
  const fb = h('div', { class: 'feedback' });
  const status = h('div', { class: 'status' }, '');
  const btnListen = h('button', { class: 'btn' }, '▶ Listen');
  const btnSing = h('button', { class: 'btn primary big' }, '🎤 Sing');
  const btnTan = h('button', { class: 'btn small' }, 'Tanpura');
  let grid = null;

  const speedSeg = h('div', { class: 'seg' }, [1, 2, 3].map(k => h('button', { class: k === 1 ? 'on' : '', onclick: e => { state.kalam = k === 3 ? 4 : k; speedSeg.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.target.classList.add('on'); renderLine(); } }, `${k}${k === 1 ? 'st' : k === 2 ? 'nd' : 'rd'}`)));
  const bpmVal = h('b', {}, String(state.bpm));
  const bpmCtl = h('div', { class: 'stepper' }, h('button', { onclick: () => { state.bpm = Math.max(30, state.bpm - 5); bpmVal.textContent = state.bpm; } }, '−'), bpmVal, h('button', { onclick: () => { state.bpm = Math.min(140, state.bpm + 5); bpmVal.textContent = state.bpm; } }, '+'));
  const guideChk = h('input', { type: 'checkbox', checked: true, onchange: e => { state.guideSing = e.target.checked; } });
  const varChk = h('input', { type: 'checkbox', onchange: e => { state.showVar = e.target.checked; renderLine(); } });

  const parsedNow = () => state.idx === -1 ? allParsed : parsedLines[state.idx];
  const lineKey = () => `${state.idx === -1 ? 'all' : state.idx}@${state.kalam}`;

  function renderPills() {
    pills.innerHTML = '';
    parsedLines.forEach((_, i) => {
      const b = S.lineBest(id, `${i}@${state.kalam}`);
      pills.append(h('button', { class: 'pill' + (i === state.idx ? ' on' : '') + (b >= D.curriculum.passScore ? ' pass' : b > 0 ? ' tried' : ''), onclick: () => { state.idx = i; renderLine(); } }, String(i + 1)));
    });
    if (allParsed) { const b = S.lineBest(id, `all@${state.kalam}`); pills.append(h('button', { class: 'pill wide' + (state.idx === -1 ? ' on' : '') + (b >= D.curriculum.passScore ? ' pass' : ''), onclick: () => { state.idx = -1; renderLine(); } }, 'Whole')); }
  }
  function renderLine() {
    renderPills();
    const p = parsedNow();
    const l = state.idx === -1 ? null : lines[state.idx];
    lineBox.innerHTML = '';
    if (l && (l.section || l.meaning)) lineBox.append(h('div', { class: 'lmeta' }, l.section ? h('span', { class: 'tag' }, isNaN(l.section) ? l.section : `Part ${l.section}`) : null, l.meaning ? h('span', {}, l.meaning) : null));
    if (p.errors.length) lineBox.append(h('div', { class: 'err' }, p.errors.join('; ')));
    grid = notationGrid(p, { showVariant: state.showVar });
    lineBox.append(grid);
    const best = S.lineBest(id, lineKey());
    status.textContent = best ? `Best: ${best}/100` : 'Not sung yet';
    pv.setup(p, timing({ nadai: lesson.nadai || 1, kalam: state.kalam, bpm: state.bpm }).akDur);
    fb.innerHTML = '';
    fb.append(h('p', { class: 'muted' }, state.idx === -1 ? 'Sing the whole piece without stopping.' : 'Press ▶ Listen first, then 🎤 Sing. Keep tala with your hand.'));
  }

  function stopRunning() { if (state.running) { state.running.stop(); state.running = null; } }
  function common(label) {
    let shown = false;
    return {
      parsed: parsedNow(), tala: tl, nadai: lesson.nadai || 1, kalam: state.kalam, bpm: state.bpm, sa: saHz(),
      clickVol: set().clickVol, latencyMs: set().latencyMs,
      onTick: ev => {
        if (ev.phase === 'count') { status.textContent = `Get ready… ${ev.count}`; grid.setCursor(-1); }
        else if (ev.phase === 'sing') { if (!shown) { status.textContent = label; shown = true; } grid.setCursor(ev.ak); strip.setBeat(ev.beat); pv.setCursor(ev.t); pv.draw(); }
        else { grid.setCursor(-1); strip.setBeat(-1); }
      }
    };
  }
  btnListen.onclick = async () => {
    if (state.running) { stopRunning(); return; }
    ac(); if (!tanpura.on) startTanpura();
    btnListen.textContent = '■ Stop'; btnSing.disabled = true;
    pv.setup(parsedNow(), timing({ nadai: lesson.nadai || 1, kalam: state.kalam, bpm: state.bpm }).akDur);
    state.running = runSession({ ...common('♪ Listen…'), guideVol: set().guideVol, record: false });
    await state.running.done;
    state.running = null; btnListen.textContent = '▶ Listen'; btnSing.disabled = false; status.textContent = 'Now you sing it.';
  };
  btnSing.onclick = async () => {
    if (state.running) { stopRunning(); return; }
    ac();
    try { await mic.start({ echoCancellation: !set().earphones }); }
    catch (e) { fb.innerHTML = ''; fb.append(h('div', { class: 'err' }, 'Microphone is blocked. Allow microphone access for this site in your browser settings, then try again.')); return; }
    if (!tanpura.on) startTanpura();
    btnSing.textContent = '■ Stop'; btnListen.disabled = true; fb.innerHTML = '';
    const p = parsedNow();
    const { akDur } = timing({ nadai: lesson.nadai || 1, kalam: state.kalam, bpm: state.bpm });
    pv.setup(p, akDur);
    const t0 = performance.now();
    state.running = runSession({ ...common('🎤 Sing now!'), guideVol: state.guideSing ? set().guideVol * 0.55 : 0, record: true, onFrame: (t, c) => pv.push(t, c) });
    const res = await state.running.done;
    state.running = null; btnSing.textContent = '🎤 Sing'; btnListen.disabled = false;
    S.addPractice((performance.now() - t0) / 1000);
    const r = scoreLine(p, res.frames, akDur, saHz(), { tol: set().tolerance });
    pv.setResult(r); grid.mark(r.notes.map(n => n.status));
    const rec = S.recordLine(id, lineKey(), r.total, r.keys);
    const pass = D.curriculum.passScore;
    if (parsedLines.every((_, i) => S.lineBest(id, `${i}@${state.kalam}`) >= pass) && !S.isDone(id, state.kalam)) { S.setDone(id, state.kalam); toast(`🎉 ${lesson.title} passed in ${state.kalam === 1 ? '1st' : state.kalam === 2 ? '2nd' : '3rd'} speed!`); }
    status.textContent = `Best: ${rec.best}/100`;
    renderPills();
    renderFeedback(r, pass);
  };
  function renderFeedback(r, pass) {
    fb.innerHTML = '';
    fb.append(h('div', { class: 'fbhead' }, scoreRing(r.total), h('div', { class: 'parts' },
      h('div', {}, h('span', {}, 'Swara & pitch'), h('meter', { min: 0, max: 100, value: r.pitch }), h('b', {}, r.pitch)),
      h('div', {}, h('span', {}, 'Tala (timing)'), h('meter', { min: 0, max: 100, value: r.timing }), h('b', {}, r.timing)),
      h('div', {}, h('span', {}, 'Voice heard'), h('meter', { min: 0, max: 100, value: r.coverage }), h('b', {}, r.coverage)))));
    fb.append(h('ul', { class: 'msgs' }, r.msgs.map(m => h('li', { class: m.kind }, m.text))));
    fb.append(h('p', { class: 'legend' }, h('i', { class: 'lg good' }), 'in tune ', h('i', { class: 'lg mid' }), 'slightly off ', h('i', { class: 'lg bad' }), 'wrong swara ', h('i', { class: 'lg miss' }), 'not heard'));
    const row = h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => btnListen.click() }, '▶ Listen again'), h('button', { class: 'btn', onclick: () => btnSing.click() }, '↻ Try again'));
    if (r.total >= pass && state.idx >= 0) {
      if (state.idx < parsedLines.length - 1) row.append(h('button', { class: 'btn primary', onclick: () => { state.idx++; renderLine(); } }, 'Next line ›'));
      else if (allParsed) row.append(h('button', { class: 'btn primary', onclick: () => { state.idx = -1; renderLine(); } }, 'Sing whole ›'));
    }
    fb.append(row);
  }
  btnTan.onclick = () => { ac(); if (tanpura.on) { tanpura.stop(); btnTan.classList.remove('on'); } else { startTanpura(); btnTan.classList.add('on'); } };

  const btnWords = h('button', { class: 'btn small', onclick: () => sayWords(parsedNow().syl) }, '🗣 Words');
  app.append(pills, card(lineBox, strip, canvas, h('div', { class: 'status-row' }, status, btnWords, btnTan),
    h('div', { class: 'controls' }, btnListen, btnSing), tanpuraSlider()),
  h('div', { class: 'opts' },
    h('label', {}, 'Speed ', speedSeg), h('label', {}, 'Tempo ', bpmCtl),
    h('label', { class: 'chk' }, guideChk, ' Guide voice while I sing'),
    h('label', { class: 'chk' }, varChk, ' Show ₁₂₃ variants')),
  fb);
  renderLine();
  const onResize = () => pv.draw(); window.addEventListener('resize', onResize);
  cleanup = () => { stopRunning(); tanpura.stop(); mic.stop(); window.removeEventListener('resize', onResize); };
}

// --------- Shruti warm-up (akara sadhakam) ---------
function screenWarmup() {
  currentRagaForTanpura = M.getRaga('mela-15');
  const targets = [{ name: 'ஸ', en: 'Sa', c: 0 }, { name: 'ப', en: 'Pa', c: M.CENTS[7] }, { name: 'ஸ̇', en: 'upper Sa', c: 1200 }, { name: 'ப', en: 'Pa', c: M.CENTS[7] }, { name: 'ஸ', en: 'Sa', c: 0 }];
  app.append(topbar('Shruti warm-up · ஸாதகம்', '#/today'));
  app.append(card(h('p', {}, 'Sing "aa" and hold each swara steady for 6 seconds after the guide plays it. Watch the needle: keep it in the green middle.'),
    h('p', { class: 'muted' }, `Your shruti: ${kattaiLabel()}. Earphones recommended.`)));
  const big = h('div', { class: 'tuner-note' }, '—');
  const needle = h('div', { class: 'needle' });
  const centsTxt = h('div', { class: 'muted center' }, 'Start to see your pitch');
  const steady = h('meter', { min: 0, max: 100, value: 0, class: 'wide' });
  const step = h('div', { class: 'center step' }, '');
  const btn = h('button', { class: 'btn primary big' }, '▶ Start warm-up');
  const res = h('div', {});
  app.append(card(step, big, h('div', { class: 'tuner' }, h('div', { class: 'zone' }), needle), centsTxt, h('div', { class: 'center' }, h('small', {}, 'Steadiness '), steady), h('div', { class: 'controls' }, btn), tanpuraSlider()), res);
  let target = null, collecting = null, off = null, running = false, recent = [];
  const live = f => {
    if (!f.hz) { needle.style.opacity = 0.3; return; }
    needle.style.opacity = 1;
    const c = M.hzToCents(f.hz, saHz());
    recent.push(c); if (recent.length > 24) recent.shift();
    let ref = target ? target.c : Math.round(c / 100) * 100;
    let d = c - ref; d -= Math.round(d / 1200) * 1200;
    if (!target) { big.textContent = M.nearestName(c); }
    centsTxt.textContent = target ? `${d > 0 ? '+' : ''}${Math.round(d)} cents ${Math.abs(d) <= 20 ? '✓ in shruti' : d > 0 ? '(too high)' : '(too low)'}` : `${Math.round(f.hz)} Hz`;
    needle.style.left = `${50 + Math.max(-50, Math.min(50, d))}%`;
    needle.classList.toggle('ok', Math.abs(d) <= 20);
    const sd = Math.sqrt(recent.reduce((s, x) => s + (x - median(recent)) ** 2, 0) / recent.length);
    steady.value = Math.max(0, 100 - sd * 2);
    if (collecting) collecting.push(d);
  };
  btn.onclick = async () => {
    if (running) return;
    ac();
    try { await mic.start({ echoCancellation: !set().earphones }); } catch (e) { res.innerHTML = ''; res.append(card(h('div', { class: 'err' }, 'Microphone is blocked. Allow it in your browser settings.'))); return; }
    off = mic.on(live);
    running = true; btn.disabled = true; startTanpura();
    const scores = [];
    for (const t of targets) {
      target = null; big.textContent = t.name; step.textContent = `Listen: ${t.en}`;
      playGuide([{ cents: t.c, start: 0, len: 1, gamaka: false }], ac().currentTime + 0.05, 1.8, saHz(), set().guideVol);
      await wait(2100);
      target = t; collecting = []; recent = []; step.textContent = `Now sing ${t.en} — hold it`;
      await wait(6000);
      const ds = collecting; collecting = null;
      const voiced = ds.length / (6000 / 25);
      const within = ds.filter(d => Math.abs(d) <= 25).length / Math.max(1, ds.length);
      scores.push(Math.round(100 * Math.min(1, voiced * 1.25) * within));
    }
    target = null; running = false; btn.disabled = false; btn.textContent = '↻ Again'; step.textContent = 'Done';
    tanpura.stop();
    const total = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    S.recordWarmup(total); S.addPractice(targets.length * 8.5);
    res.innerHTML = '';
    res.append(card(h('div', { class: 'fbhead' }, scoreRing(total), h('ul', { class: 'msgs' }, targets.map((t, i) => h('li', { class: scores[i] >= 70 ? 'good' : scores[i] >= 40 ? 'mid' : 'bad' }, `${t.en}: ${scores[i]}`)))),
      h('p', {}, total >= 70 ? 'Lovely steady voice. Go on to today\'s lesson.' : 'Keep practising: take a deep breath, start softly, and match the tanpura exactly before getting louder.'),
      h('a', { class: 'btn primary', href: '#/today' }, 'Back to Today')));
  };
  cleanup = () => { off && off(); tanpura.stop(); mic.stop(); };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// --------- First-time setup: find shruti ---------
function screenSetup() {
  app.append(topbar('Find my shruti', '#/today'));
  const out = h('div', {});
  const st = { comfy: null, low: null, high: null };
  const steps = [
    ['comfy', '1. Comfortable note', 'Sing "aa" at an easy, natural pitch — like humming a lullaby — for 4 seconds.'],
    ['low', '2. Lowest note', 'Slide down and sing your lowest note that still sounds clear (not croaky), for 4 seconds.'],
    ['high', '3. Highest note', 'Sing your highest comfortable note — no strain, no shouting — for 4 seconds.']
  ];
  app.append(card(h('p', {}, 'Put on earphones and sit in a quiet place. Press each button, then sing.'), h('p', { class: 'muted' }, 'Everything stays on your phone — nothing is uploaded.')));
  for (const [k, title, desc] of steps) {
    const resEl = h('span', { class: 'muted' }, '');
    const b = h('button', { class: 'btn' }, '🎤 Record');
    b.onclick = async () => {
      ac();
      try { await mic.start({ echoCancellation: false }); } catch (e) { resEl.textContent = 'Microphone blocked — allow it in browser settings.'; return; }
      const hz = []; const off = mic.on(f => { if (f.hz) hz.push(f.hz); });
      for (let i = 4; i > 0; i--) { b.textContent = `Singing… ${i}`; await wait(1000); }
      off(); b.textContent = '🎤 Again';
      if (hz.length < 20) { resEl.textContent = 'I could not hear you. Sing a bit louder.'; return; }
      const sorted = hz.sort((a, b) => a - b);
      st[k] = k === 'low' ? sorted[Math.floor(sorted.length * 0.2)] : k === 'high' ? sorted[Math.floor(sorted.length * 0.8)] : median(sorted);
      resEl.textContent = `✓ ${Math.round(st[k])} Hz`;
      suggest();
    };
    app.append(card(h('h3', {}, title), h('p', {}, desc), h('div', { class: 'actions' }, b, resEl)));
  }
  app.append(out);
  function suggest() {
    const guesses = [];
    if (st.comfy) guesses.push(st.comfy / 1.25);       // comfortable ≈ Ga of your Sa
    if (st.low) guesses.push(st.low / 0.75 * 1.03);    // lowest ≈ just below mandra Pa
    if (st.high) guesses.push(st.high / 2.1);          // highest ≈ a little above tara Sa
    if (!guesses.length) return;
    const g = Math.exp(guesses.reduce((s, x) => s + Math.log(x), 0) / guesses.length);
    let best = M.KATTAI[0], bd = 1e9, mult = 1;
    for (const k of M.KATTAI) for (const m of [0.5, 1, 2]) { const d = Math.abs(Math.log2(k.hz * m / g)); if (d < bd) { bd = d; best = k; mult = m; } }
    out.innerHTML = '';
    out.append(card(h('h3', {}, 'Your suggested shruti'), h('p', { class: 'big-k' }, `${best.k} kattai (${best.note})`),
      h('p', { class: 'muted' }, 'Listen to the tanpura: Sa should feel comfortable, neither low and growly nor high and tight.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => { ac(); tanpura.start(best.hz * mult, { vol: set().tanpuraVol }); } }, '▶ Tanpura'),
        h('button', { class: 'btn', onclick: () => tanpura.stop() }, '■'),
        h('button', { class: 'btn primary', onclick: () => { tanpura.stop(); S.setSetting('kattai', best.k); S.setSetting('saHz', best.hz * mult); S.setSetting('fineCents', 0); S.setSetting('setupDone', true); toast('Shruti saved'); go('#/today'); } }, 'Use this shruti')),
      h('p', { class: 'muted' }, 'You can change it any time in Settings.')));
  }
  cleanup = () => { tanpura.stop(); mic.stop(); };
}

// --------- Songs ---------
function screenSongs() {
  app.append(h('header', { class: 'top' }, h('h1', {}, 'Songs · பாடல்கள்')));
  app.append(h('a', { class: 'btn primary block', href: '#/song-edit/new' }, '📷 Add a song from my book'));
  app.append(h('p', { class: 'muted' }, 'Take a photo of the notation page (or type it), check the raga and tala, and the app will teach it to you line by line.'));
  const mine = S.get().userSongs;
  app.append(h('h2', { class: 'sec' }, 'Ready to learn'));
  const list = h('div', { class: 'list' });
  for (const l of [...D.lessons.values()].filter(l => l.type !== 'varisai')) list.append(songRow(l));
  for (const l of mine) list.append(songRow(l, true));
  app.append(list);
  app.append(h('a', { class: 'btn block', href: '#/analyze' }, '🎧 Find raga & swaras from a recording'));
  app.append(h('h2', { class: 'sec' }, 'More Tamil songs'), h('p', { class: 'muted' }, '🎤 = ready to learn · 📖 = lyrics, add the tune from your book · + = add from your book.'));
  const fams = {};
  D.catalog.forEach((s, i) => (fams[s.family] ||= []).push([s, i]));
  for (const [fam, arr] of Object.entries(fams)) {
    app.append(h('h3', { class: 'fam' }, fam));
    const l2 = h('div', { class: 'list' });
    for (const [s, i] of arr) {
      const r = M.getRaga(s.raga);
      l2.append(h('a', { class: 'row', href: s.lesson ? `#/lesson/${s.lesson}` : `#/song/${i}` }, h('span', { class: 'ico' }, s.lesson ? '🎤' : s.lyrics ? '📖' : '+'), h('div', {}, h('b', {}, s.titleTa), h('small', {}, `${s.title} · ${s.composer} · ${s.raga === 'ragamalika' ? 'Ragamalika' : M.ragaLabel(r)} · ${tala(s.tala).name}${s.lyrics ? ' · lyrics' : ''}`))));
    }
    app.append(l2);
  }
}

// --------- Find raga, Sa and swaras from a recording ---------
function screenAnalyze() {
  app.append(topbar('Find raga & swaras · ராகம் அறிய', '#/songs'));
  app.append(card(h('p', {}, 'Choose a song recording (mp3, m4a, wav… from your phone). The app listens to it on your phone and estimates its Sa (shruti), the raga, the swaras of the melody and the speed.'),
    h('p', { class: 'muted' }, 'Works best with a clear solo voice or a slow class recording. With violin, mridangam or film orchestra the result is rougher. Gamakas are written as their main swara. Always check by ear. Tala cannot be heard reliably by a computer, so the app only suggests it.')));
  const inp = h('input', { type: 'file', accept: 'audio/*,video/mp4', style: { display: 'none' } });
  const btn = h('button', { class: 'btn primary block' }, '🎧 Choose a recording');
  const prog = h('progress', { max: 1, value: 0, style: { display: 'none', width: '100%' } });
  const st = h('p', { class: 'ocr-status' }, '');
  const res = h('div', {});
  btn.onclick = () => inp.click();
  app.append(card(btn, inp, st, prog), res);
  let stopPlay = null;
  inp.onchange = async () => {
    const file = inp.files[0]; inp.value = ''; if (!file) return;
    res.innerHTML = ''; btn.disabled = true; prog.style.display = ''; prog.value = 0;
    try {
      const A = await import('./analyze.js');
      st.textContent = 'Opening the recording…';
      const dec = await A.decodeFile(file, ac());
      st.textContent = `Listening to ${Math.round(dec.seconds)} seconds${dec.fullSeconds > dec.seconds + 1 ? ` (first 4 minutes of ${Math.round(dec.fullSeconds / 60)})` : ''}…`;
      const tr = await A.track(dec.data, dec.sr, v => { prog.value = v; });
      const an = A.analyse(tr);
      prog.style.display = 'none';
      if (!an) { st.textContent = 'I could not hear a clear melody in this recording.'; return; }
      st.textContent = `✓ ${file.name}`;
      show(A, an, file.name);
    } catch (e) { prog.style.display = 'none'; st.textContent = 'Could not read this file: ' + (e.message || e); }
    finally { btn.disabled = false; }
  };
  function show(A, an, name) {
    res.innerHTML = '';
    let ci = 0, ri = 0;
    const saSel = h('select', {}, an.cands.slice(0, 5).map((c, i) => { const hz = 55 * Math.pow(2, c.tonicCents / 1200); const k = nearestKattai(hz); return h('option', { value: i }, `${i === 0 ? 'Most likely: ' : ''}${Math.round(hz)} Hz · ${k.k} kattai (${k.note})`); }));
    const body = h('div', {});
    saSel.onchange = () => { ci = +saSel.value; ri = 0; render(); };
    res.append(card(h('h3', {}, 'ஸ · Sa (shruti) of the recording'), saSel, h('p', { class: 'muted' }, 'If the raga below looks wrong, try the next Sa: the loudest steady note is not always Sa.')), body);
    function render() {
      body.innerHTML = '';
      const c = an.cands[ci];
      const r = c.ranked[ri].raga;
      const notes = A.notesFor(an, c.tonicCents, r);
      const tp = A.tempo(an, notes);
      const lines = A.toNotation(notes, tp.bpm, r);
      // raga choices
      const top = c.ranked.slice(0, 6);
      const best = top[0].score;
      body.append(card(h('h3', {}, 'ராகம் · Raga (best matches)'),
        h('div', { class: 'list' }, top.map((x, i) => h('button', { class: 'row' + (i === ri ? ' on' : ''), onclick: () => { ri = i; render(); } },
          h('span', { class: 'ico' }, i === ri ? '●' : '○'), h('div', {}, h('b', {}, M.ragaLabel(x.raga)), h('small', {}, `${x.raga.isMela ? `Melakarta ${x.raga.mela}` : `Janya of mela ${x.raga.mela}`} · match ${Math.max(0, Math.round(100 * x.fit))}%${i ? '' : ' · most likely'}`))))),
        h('p', { class: 'muted' }, 'Ragas with the same swaras (e.g. Mohanam and Bhupalam-like scales) can only be told apart by their phrases and gamakas — trust your ears and your book.')));
      // swara usage
      const used = c.prof.map((v, k) => [v, k]).filter(([v]) => v > 0.02);
      body.append(card(h('h3', {}, 'Swaras heard'), h('div', { class: 'usage' }, used.map(([v, k]) => h('div', {}, h('b', {}, M.POS_NAMES[k]), h('meter', { min: 0, max: 0.3, value: v }))))));
      // tempo + tala suggestion
      const cyc = tp.cycle[0];
      const talaGuess = { 8: 'Adi (8 beats)', 7: 'Misra chapu (7)', 6: 'Rupaka (3 beats, counted 6)', 5: 'Khanda chapu (5)', 3: 'Rupaka / Tisra (3)' }[cyc.beats];
      body.append(card(h('h3', {}, 'தாளம் · Speed and tala'), h('p', {}, `Speed ≈ ${tp.bpm} beats per minute. Possible tala: ${talaGuess} — low confidence, check by clapping along.`)));
      // notation
      const pre2 = h('pre', { class: 'raw' }, lines.join('\n'));
      const grids = h('div', {});
      lines.slice(0, 3).forEach(l => grids.append(notationGrid(M.parseLine(l, '', r))));
      const play = h('button', { class: 'btn' }, '▶ Play detected swaras');
      play.onclick = () => {
        if (stopPlay) { stopPlay.stop(); stopPlay = null; play.textContent = '▶ Play detected swaras'; return; }
        const ev = M.parseLine(lines.slice(0, 4).join('  '), '', r).events;
        stopPlay = playSequence(ev, saHz(), 60 / tp.bpm / 2, set().guideVol); play.textContent = '■ Stop';
        setTimeout(() => { stopPlay = null; play.textContent = '▶ Play detected swaras'; }, 1000 * (60 / tp.bpm / 2) * 64 + 500);
      };
      const make = h('button', { class: 'btn primary' }, '➕ Make a lesson from this');
      make.onclick = () => {
        sessionStorage.setItem('pn.prefill', JSON.stringify({ text: lines.join('\n\n'), raga: r.id, tala: 'adi', nadai: 2, tempo: tp.bpm, title: name.replace(/\.[^.]+$/, ''), source: `Detected from recording: ${name}` }));
        go('#/song-edit/new?prefill=1');
      };
      body.append(card(h('h3', {}, 'ஸ்வரம் · Swaras of the melody'), h('p', { class: 'muted' }, `${lines.length} lines (2 swaras per beat, Adi). First lines:`), grids,
        h('div', { class: 'actions' }, play, make),
        h('p', { class: 'muted' }, 'Played in your own shruti. "Make a lesson" opens the song editor with these swaras: correct them by ear, add the lyrics under them, then practise line by line.'),
        h('details', { class: 'notes' }, h('summary', {}, 'All swaras (text)'), pre2)));
    }
    render();
  }
  cleanup = () => { if (stopPlay) stopPlay.stop(); };
}
function nearestKattai(hz) {
  while (hz > 260) hz /= 2; while (hz < 123) hz *= 2;
  return M.KATTAI.reduce((b, k) => Math.abs(Math.log2(k.hz / hz)) < Math.abs(Math.log2(b.hz / hz)) ? k : b);
}

// Real human recordings (need internet): a teacher's class recording and concert versions
function realSinger(a) {
  const box = h('details', { class: 'notes singer', open: true }, h('summary', {}, '🎧 Hear a real singer'));
  if (a.classMp3) box.append(h('p', { class: 'muted' }, 'A teacher sings this song slowly, line by line. Listen to a line here, then sing it below with the app.'),
    h('audio', { controls: true, preload: 'none', src: a.classMp3 }));
  if (a.youtube?.length) box.append(h('p', { class: 'muted' }, 'Concert versions on YouTube:'), h('div', { class: 'actions' }, a.youtube.map((u, k) => h('a', { class: 'btn small', href: u, target: '_blank', rel: 'noopener' }, `▶ Version ${k + 1}`))));
  box.append(h('p', { class: 'muted' }, 'Needs internet. Singers may sing in a different shruti from yours; the app always guides you in your own shruti.'));
  return box;
}

// Lyrics with a 🗣 button per line (phone's Tamil voice)
function lyricsView(s) {
  return h('div', { class: 'lyrics' }, s.lyrics.map(sec => h('div', { class: 'stanza' },
    h('span', { class: 'tag' }, sec.name),
    sec.lines.map(line => h('p', {}, h('button', { class: 'say', title: 'Hear the words', onclick: () => speakLine(line) }, '🗣'), h('span', {}, line))))));
}
function speakLine(line) {
  const ok = speakTamil(line.replace(/[-–!?;.,'"]+/g, ' '));
  if (!ok) toast('No Tamil voice found on this phone. Android: Settings → Text-to-speech → install Tamil (Google). Then try again.');
}

// --------- One catalog song: lyrics + how to learn it ---------
function screenSongInfo(i) {
  const s = D.catalog[+i];
  if (!s) { app.append(topbar('Not found', '#/songs')); return; }
  const r = M.getRaga(s.raga);
  app.append(topbar(s.titleTa, '#/songs'));
  app.append(h('p', { class: 'sub' }, `${s.title} · ${s.composer}`), h('div', { class: 'meta' },
    r ? h('a', { class: 'chip', href: `#/raga/${r.id}` }, 'ராகம்: ', M.ragaLabel(r)) : h('span', { class: 'chip' }, 'ராகமாலிகை · Ragamalika'),
    h('span', { class: 'chip' }, 'தாளம்: ', `${tala(s.tala).nameTa} · ${tala(s.tala).name}`)));
  if (s.notes) app.append(card(h('p', {}, s.notes)));
  if (s.lesson) app.append(h('a', { class: 'btn primary block', href: `#/lesson/${s.lesson}` }, '🎤 Learn this song now'));
  else app.append(card(h('h3', {}, '🎤 To sing it with the guide voice'),
    h('p', {}, 'The guide voice needs the tune (swaras). Take a photo of this song\'s notation page in your book: the app reads it, puts these words under the swaras, and then teaches you line by line, singing the words with you.'),
    h('a', { class: 'btn primary block', href: `#/song-edit/new?c=${i}` }, '📷 Add the tune from my book')));
  if (s.lyrics) {
    app.append(h('h2', { class: 'sec' }, 'பாடல் வரிகள் · Lyrics'), h('p', { class: 'muted' }, 'Tap 🗣 to hear a line spoken in Tamil. Read the words aloud slowly first — knowing the words makes singing much easier.'));
    app.append(card(lyricsView(s), h('p', { class: 'muted' }, 'Text: ', s.lyricsSource, ' (public domain).')));
  } else if (s.pd === false) {
    app.append(card(h('p', { class: 'muted' }, 'The words of this song are still under copyright, so they are not included. Use the words in your own book.')));
  } else {
    app.append(card(h('p', { class: 'muted' }, 'Lyrics not added yet — use the words in your book.')));
  }
}
function songRow(l, mine = false) {
  const p = lessonProgress(l); const r = M.getRaga(l.raga);
  return h('div', { class: 'row' }, h('a', { class: 'grow', href: `#/lesson/${l.id}` }, h('span', { class: 'ico' }, S.isDone(l.id, 1) ? '✓' : '🎤'), h('div', {}, h('b', {}, l.titleTa || l.title), h('small', {}, `${M.ragaLabel(r)} · ${tala(l.tala).name} · ${p.passed}/${p.total} lines`))),
    mine ? h('a', { class: 'btn small', href: `#/song-edit/${l.id}` }, 'Edit') : null);
}

function serializeSong(song) {
  const out = [];
  for (const sec of song.sections) {
    if (sec.name) out.push(`# ${sec.name}`);
    for (const l of sec.lines) { out.push(l.swaram); if (l.sahityam) out.push(l.sahityam); if (l.meaning) out.push(`> ${l.meaning}`); out.push(''); }
  }
  return out.join('\n').trim();
}
function parseSongText(text) {
  const sections = []; let cur = null;
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
  for (const blk of blocks) {
    const rows = blk.split('\n').map(s => s.trim()).filter(Boolean);
    const line = {};
    for (const r of rows) {
      if (r.startsWith('#')) { cur = { name: r.replace(/^#+\s*/, ''), lines: [] }; sections.push(cur); continue; }
      if (r.startsWith('>')) { line.meaning = r.slice(1).trim(); continue; }
      if (!line.swaram) line.swaram = r; else if (!line.sahityam) line.sahityam = r;
    }
    if (line.swaram) { if (!cur) { cur = { name: '', lines: [] }; sections.push(cur); } cur.lines.push(line); }
  }
  return sections;
}

function screenSongEdit(id, query) {
  const existing = id !== 'new' ? S.get().userSongs.find(s => s.id === id) : null;
  const cat = query.get('c') != null ? D.catalog[+query.get('c')] : null;
  let pre = null;
  if (query.get('prefill')) { try { pre = JSON.parse(sessionStorage.getItem('pn.prefill') || 'null'); } catch (_) {} }
  const song = existing ? structuredClone(existing) : pre ? {
    id: `my-${Date.now()}`, type: 'song', title: pre.title || '', titleTa: '', composer: '', raga: pre.raga, tala: pre.tala || 'adi', nadai: pre.nadai || 2, tempo: pre.tempo || 60,
    language: 'Tamil', source: pre.source || 'Detected from a recording', notes: 'Swaras detected automatically from a recording: check them by ear and correct them.', sections: []
  } : {
    id: `my-${Date.now()}`, type: 'song', title: cat?.title || '', titleTa: cat?.titleTa || '', composer: cat?.composer || '',
    raga: cat && cat.raga !== 'ragamalika' ? (M.getRaga(cat.raga)?.id || 'mela-15') : 'mela-15', tala: cat?.tala || 'adi', nadai: 1, tempo: 60, language: 'Tamil', source: '', notes: cat?.notes || '', sections: []
  };
  app.append(topbar(existing ? 'Edit song' : 'Add a song', '#/songs'));
  const ragaOpts = M.allRagas().sort((a, b) => a.name.localeCompare(b.name));
  const f = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const titleTa = h('input', { value: song.titleTa, placeholder: 'பாடலின் பெயர்' });
  const title = h('input', { value: song.title, placeholder: 'Title in English letters' });
  const composer = h('input', { value: song.composer, placeholder: 'e.g. Gopalakrishna Bharathi' });
  const ragaSel = h('select', {}, ragaOpts.map(r => h('option', { value: r.id, selected: r.id === song.raga }, `${r.name}${r.nameTa ? ' · ' + r.nameTa : ''}${r.isMela ? ` (mela ${r.mela})` : ''}`)));
  const talaSel = h('select', {}, [...D.talas.values()].map(t => h('option', { value: t.id, selected: t.id === song.tala }, `${t.name} · ${t.nameTa} (${t.beats.length})`)));
  const nadaiSel = h('select', {}, [[1, '1 swara per beat'], [2, '2 swaras per beat'], [3, '3 per beat (tisra)'], [4, '4 per beat']].map(([v, t]) => h('option', { value: v, selected: v === song.nadai }, t)));
  const source = h('input', { value: song.source, placeholder: 'Book name and page' });
  const ta = h('textarea', { rows: 14, spellcheck: 'false', placeholder: '# Pallavi\ns r g m | p , | g m ||\nஸ ரி க ம | பா - | க ம ||\n> meaning (optional)\n\n(blank line before the next line)' });
  ta.value = existing ? serializeSong(song) : pre ? pre.text : '';
  const preview = h('div', {});
  const ragaInfo = h('p', { class: 'muted' });
  const help = h('details', { class: 'notes' }, h('summary', {}, 'How to type notation'), h('div', { html: `
    <p>Each <b>line</b> is a block: swaras on the first row, lyrics on the second, optional meaning starting with <code>&gt;</code>. Leave a blank row between lines. Start a part with <code># Pallavi</code>.</p>
    <ul><li>Swaras: <code>s r g m p d n</code> or Tamil <code>ஸ ரி க ம ப த நி</code></li>
    <li>Upper octave (dot above): <code>s'</code> — or a capital <code>S</code> when the rest is lowercase</li>
    <li>Lower octave (dot below): <code>.n</code></li>
    <li>Karvai (hold): <code>,</code> &nbsp; two: <code>;</code> &nbsp; long form <code>ஸா</code> = <code>s ,</code></li>
    <li>Tala bars: <code>|</code> and <code>||</code></li>
    <li>Lyrics: one syllable under each swara or comma; <code>-</code> = the syllable continues</li>
    <li>The raga decides Ri₁/Ri₂ etc. To force one, write <code>r2</code>. Gamaka: <code>g~</code></li></ul>` }));
  const updateRaga = () => { const r = M.getRaga(ragaSel.value); ragaInfo.innerHTML = ''; ragaInfo.append('Arohanam: ', swaraPills(r.aro.map(M.swaraLabelFull)), h('br'), 'Avarohanam: ', swaraPills(r.ava.map(M.swaraLabelFull))); };
  ragaSel.onchange = () => { updateRaga(); doPreview(); };
  function doPreview() {
    preview.innerHTML = '';
    const secs = parseSongText(ta.value);
    const r = M.getRaga(ragaSel.value), t = tala(talaSel.value), per = t.beats.length * (+nadaiSel.value);
    let n = 0, errs = 0;
    for (const sec of secs) for (const l of sec.lines) {
      n++;
      const p = M.parseLine(l.swaram, l.sahityam, r);
      const warn = [...p.errors];
      let last = -1; for (const b of p.bars.filter(b => b.type === 2)) { const len = b.at - last; if (len !== per) warn.push(`an avartanam has ${len} aksharas; ${t.name} tala needs ${per}`); last = b.at; }
      if (warn.length) errs++;
      preview.append(h('div', { class: 'pline' }, h('small', {}, `Line ${n}${sec.name ? ' · ' + sec.name : ''}`), warn.length ? h('div', { class: 'err' }, warn.join('; ')) : null, notationGrid(p)));
    }
    if (!n) preview.append(h('p', { class: 'muted' }, 'Preview appears here as you type.'));
    return { secs, errs, n };
  }
  ta.oninput = doPreview; talaSel.onchange = doPreview; nadaiSel.onchange = doPreview;
  const saveBtn = h('button', { class: 'btn primary' }, 'Save song');
  saveBtn.onclick = () => {
    const { secs, n } = doPreview();
    if (!title.value.trim() && !titleTa.value.trim()) { toast('Give the song a name'); return; }
    if (!n) { toast('Add at least one line of notation'); return; }
    Object.assign(song, { title: title.value.trim() || titleTa.value.trim(), titleTa: titleTa.value.trim(), composer: composer.value.trim(), raga: ragaSel.value, tala: talaSel.value, nadai: +nadaiSel.value, source: source.value.trim(), sections: secs });
    S.saveUserSong(song); toast('Saved'); go(`#/lesson/${song.id}`);
  };
  const actions = h('div', { class: 'actions' }, saveBtn,
    existing && h('button', { class: 'btn', onclick: () => { navigator.clipboard?.writeText(JSON.stringify(song, null, 1)); toast('Song JSON copied'); } }, 'Copy JSON'),
    existing && h('button', { class: 'btn danger', onclick: () => { if (confirm('Delete this song from your phone?')) { S.deleteUserSong(song.id); go('#/songs'); } } }, 'Delete'));
  // ---- read a book page photo ----
  const photoIn = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  const photoBtn = h('button', { class: 'btn primary', onclick: () => photoIn.click() }, '📷 Take photo / choose image');
  const photoBox = h('div', {});
  photoIn.onchange = async () => {
    const file = photoIn.files[0]; photoIn.value = '';
    if (!file) return;
    photoBox.innerHTML = '';
    const img = h('img', { class: 'ocr-img', src: URL.createObjectURL(file), alt: 'Book page' });
    const bar = h('progress', { max: 1, value: 0 });
    const st = h('p', { class: 'ocr-status' }, 'Getting ready…');
    photoBox.append(img, st, bar);
    photoBtn.disabled = true;
    try {
      const { readImage } = await import('./ocr.js');
      const text = await readImage(file, p => { st.textContent = p.label; bar.value = p.value; });
      bar.remove();
      const r = ocrToNotation(text, M.allRagas());
      if (r.lines) {
        ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + r.notation;
        if (r.raga && !existing) { ragaSel.value = r.raga; updateRaga(); }
        if (r.tala && !existing) talaSel.value = r.tala;
        if (r.title && !titleTa.value.trim()) titleTa.value = r.title;
        doPreview();
        st.textContent = `✓ Found ${r.lines} line${r.lines > 1 ? 's' : ''} of swaras${r.raga ? ` · raga: ${M.getRaga(r.raga).name}` : ''}${r.tala ? ` · tala: ${tala(r.tala).name}` : ''}. They are added below. Please compare each line with the photo and correct it — the reader can miss upper-octave dots, commas and some letters. Lines with problems show in red in the preview.`;
      } else {
        st.textContent = 'I could not find swara rows in this photo. Try again with the page flat, in good light, filling the screen — or type the swaras below. The text I could read is shown underneath.';
      }
      photoBox.append(h('details', { class: 'notes' }, h('summary', {}, 'Text read from the photo'), h('pre', { class: 'raw' }, text || '(nothing)')));
    } catch (e) {
      bar.remove(); st.textContent = e.message || 'Could not read the photo.';
    } finally { photoBtn.disabled = false; }
  };
  const photoCard = card(h('h3', {}, '📷 From a book photo'),
    h('p', { class: 'muted' }, 'Photograph one notation page (printed, flat, good light). The app reads the swaras and Tamil lyrics on your phone and fills in the notation for you to check. The first time, it downloads the text reader (about 15 MB) — after that it works offline.'),
    photoBtn, photoIn, photoBox);

  if (cat && cat.lyrics) app.append(h('details', { class: 'notes' }, h('summary', {}, '📖 Lyrics of this song (to check the words)'), lyricsView(cat)));
  app.append(photoCard, card(f('Name (Tamil)', titleTa), f('Name (English letters)', title), f('Composer', composer), f('Raga', ragaSel), ragaInfo, f('Tala', talaSel), f('Swaras per beat', nadaiSel), f('Source (book, page)', source)),
    card(h('h3', {}, 'Notation'), help, ta), card(h('h3', {}, 'Preview'), preview), actions);
  updateRaga(); doPreview();
}

// --------- Theory ---------
function screenTheory() {
  app.append(h('header', { class: 'top' }, h('h1', {}, 'Theory · இசை இலக்கணம்')));
  app.append(h('div', { class: 'tiles' },
    h('a', { class: 'tile', href: '#/ragas' }, h('b', {}, 'ராகங்கள்'), h('small', {}, 'Ragas — hear any scale')),
    h('a', { class: 'tile', href: '#/talas' }, h('b', {}, 'தாளங்கள்'), h('small', {}, 'Talas — practise the hand actions'))));
  app.append(h('h2', { class: 'sec' }, 'Lessons'));
  app.append(h('div', { class: 'list' }, D.theory.map(t => h('a', { class: 'row', href: `#/theory/${t.id}` }, h('span', { class: 'ico' }, S.theoryRead(t.id) ? '✓' : '📖'), h('div', {}, h('b', {}, t.titleTa), h('small', {}, t.title))))));
}
function tryButton(tr) {
  if (!tr) return null;
  const b = h('button', { class: 'btn' }, '▶ Hear it');
  b.onclick = () => {
    ac();
    if (tr.play === 'tanpura') { if (tanpura.on) { tanpura.stop(); b.textContent = '▶ Hear it'; } else { tanpura.start(saHz(), { vol: set().tanpuraVol }); b.textContent = '■ Stop'; } return; }
    if (tr.play === 'tala') { playTala(tala(tr.tala), 2, 70); return; }
    const r = M.getRaga(tr.raga || 'mela-15');
    const notes = tr.play === 'aro' ? `${M.scaleTokens(r, 'aro')}  ${M.scaleTokens(r, 'ava')}` : tr.notes;
    playSequence(M.parseLine(notes, '', r).events, saHz(), 0.5, set().guideVol);
  };
  return b;
}
function screenTheoryLesson(id) {
  const t = D.theory.find(x => x.id === id);
  if (!t) return;
  app.append(topbar(t.titleTa, '#/theory'), h('p', { class: 'sub' }, t.title));
  app.append(card(h('div', { class: 'prose', html: t.body }), tryButton(t.try)));
  if (t.quiz) {
    const qc = card(h('h3', {}, 'Quick check'));
    t.quiz.forEach(q => {
      const fbq = h('p', {});
      qc.append(h('p', {}, h('b', {}, q.q)), h('div', { class: 'quiz' }, q.options.map((o, i) => h('button', { class: 'btn', onclick: e => {
        const ok = i === q.answer; e.target.classList.add(ok ? 'right' : 'wrong'); fbq.textContent = ok ? '✓ Correct!' : `Not quite — the answer is: ${q.options[q.answer]}`;
        if (ok) S.markTheory(t.id);
      } }, o))), fbq);
    });
    app.append(qc);
  }
  const idx = D.theory.indexOf(t);
  app.append(h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { S.markTheory(t.id); toast('Marked as read'); } }, '✓ Mark read'),
    D.theory[idx + 1] && h('a', { class: 'btn primary', href: `#/theory/${D.theory[idx + 1].id}` }, 'Next ›')));
  cleanup = () => tanpura.stop();
}
function screenRagas() {
  app.append(topbar('Ragas · ராகங்கள்', '#/theory'));
  const q = h('input', { type: 'search', placeholder: 'Search raga (e.g. Mohanam, 65)' });
  const list = h('div', { class: 'list' });
  const rs = M.allRagas();
  const draw = () => {
    list.innerHTML = '';
    const s = q.value.trim().toLowerCase();
    rs.filter(r => !s || r.name.toLowerCase().includes(s) || (r.nameTa || '').includes(s) || String(r.mela) === s)
      .sort((a, b) => (a.isMela - b.isMela) || (a.isMela ? a.mela - b.mela : a.name.localeCompare(b.name)))
      .forEach(r => list.append(h('a', { class: 'row', href: `#/raga/${r.id}` }, h('span', { class: 'ico' }, r.isMela ? String(r.mela) : '♪'), h('div', {}, h('b', {}, r.nameTa || r.name), h('small', {}, `${r.name}${r.isMela ? ' · melakarta' : ` · janya of ${M.MELA_NAMES[r.mela - 1]}`}`)))));
  };
  q.oninput = draw; app.append(q, list); draw();
}
function screenRaga(id) {
  const r = M.getRaga(id); if (!r) return;
  currentRagaForTanpura = r;
  app.append(topbar(r.nameTa || r.name, '#/ragas'), h('p', { class: 'sub' }, `${r.name} · ${r.isMela ? `Melakarta ${r.mela}` : `Janya of ${M.MELA_NAMES[r.mela - 1]} (${r.mela})`}`));
  const play = which => () => { ac(); const toks = which === 'both' ? `${M.scaleTokens(r, 'aro')}  ${M.scaleTokens(r, 'ava')}` : M.scaleTokens(r, which); playSequence(M.parseLine(toks, '', r).events, saHz(), 0.55, set().guideVol); };
  app.append(card(h('p', {}, h('b', {}, 'Arohanam '), swaraPills(r.aro.map(M.swaraLabelFull))), h('p', {}, h('b', {}, 'Avarohanam '), swaraPills(r.ava.map(M.swaraLabelFull))),
    r.notes && h('p', { class: 'muted' }, r.notes),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: play('both') }, '▶ Play scale'), h('button', { class: 'btn', onclick: () => { ac(); tanpura.on ? tanpura.stop() : startTanpura(); } }, 'Tanpura'))));
  const songs = [...allLessons().values()].filter(l => M.getRaga(l.raga)?.id === r.id);
  const cat = D.catalog.filter(c => M.getRaga(c.raga)?.id === r.id);
  if (songs.length || cat.length) app.append(card(h('h3', {}, 'Songs in this raga'), h('ul', {}, songs.map(s => h('li', {}, h('a', { href: `#/lesson/${s.id}` }, s.titleTa || s.title))), cat.map(c => h('li', {}, `${c.titleTa} — ${c.composer}`)))));
  app.append(h('a', { class: 'btn block', href: '#/song-edit/new' }, '+ Add a song in this raga from my book'));
  cleanup = () => tanpura.stop();
}
let talaTimer = null;
function playTala(t, cycles = 2, bpm = 70, onBeat) {
  const c = ac(), bd = 60 / bpm, t0 = c.currentTime + 0.15;
  const n = t.beats.length * cycles;
  for (let i = 0; i < n; i++) click(t0 + i * bd, t.beats[i % t.beats.length], set().clickVol);
  clearInterval(talaTimer);
  talaTimer = setInterval(() => { const i = Math.floor((c.currentTime - t0) / bd); if (i >= n) { clearInterval(talaTimer); onBeat && onBeat(-1); return; } if (i >= 0) onBeat && onBeat(i % t.beats.length); }, 30);
}
function screenTalas() {
  app.append(topbar('Talas · தாளங்கள்', '#/theory'));
  app.append(card(h('p', {}, 'Press play and do the actions with your right hand on your thigh: 👏 clap, numbers = touch little / ring / middle finger, 👋 = turn the palm up (wave).')));
  for (const t of D.talas.values()) {
    const strip = talaStrip(t);
    app.append(card(h('h3', {}, `${t.nameTa} · ${t.name}`), h('p', { class: 'muted' }, `${t.beats.length} beats · ${t.angas}`), strip,
      h('button', { class: 'btn', onclick: () => playTala(t, 3, 66, b => strip.setBeat(b)) }, '▶ Play 3 cycles')));
  }
  cleanup = () => clearInterval(talaTimer);
}

// --------- Settings ---------
function screenSettings() {
  app.append(h('header', { class: 'top' }, h('h1', {}, 'Settings')));
  const st = set();
  const kSel = h('select', {}, M.KATTAI.map(k => h('option', { value: k.k, selected: k.k === st.kattai }, `${k.k} kattai (${k.note})`)));
  const octSel = h('select', {}, [['0.5', 'Lower (men)'], ['1', 'Middle (women / children)']].map(([v, t]) => h('option', { value: v, selected: (st.saHz < 125 ? '0.5' : '1') === v }, t)));
  const applyK = () => { const k = M.KATTAI.find(x => x.k === kSel.value); S.setSetting('kattai', k.k); S.setSetting('saHz', k.hz * (+octSel.value)); S.setSetting('setupDone', true); if (tanpura.on) tanpura.start(saHz(), { vol: set().tanpuraVol }); };
  kSel.onchange = applyK; octSel.onchange = applyK;
  const fine = h('input', { type: 'range', min: -50, max: 50, step: 5, value: st.fineCents });
  const fineV = h('b', {}, `${st.fineCents} cents`);
  fine.oninput = () => { S.setSetting('fineCents', +fine.value); fineV.textContent = `${fine.value} cents`; if (tanpura.on) tanpura.start(saHz(), { vol: set().tanpuraVol }); };
  const slider = (key, label, min, max, step) => { const v = h('b', {}, String(st[key])); const r = h('input', { type: 'range', min, max, step, value: st[key], oninput: e => { S.setSetting(key, +e.target.value); v.textContent = e.target.value; if (key === 'tanpuraVol') tanpura.setVolume(+e.target.value); } }); return h('label', { class: 'field' }, h('span', {}, label, ' ', v), r); };
  const ear = h('input', { type: 'checkbox', checked: st.earphones, onchange: e => S.setSetting('earphones', e.target.checked) });
  const tolSel = h('select', { onchange: e => S.setSetting('tolerance', +e.target.value) }, [[50, 'Gentle (±50 cents) — first weeks'], [35, 'Normal (±35 cents)'], [25, 'Strict (±25 cents)']].map(([v, t]) => h('option', { value: v, selected: st.tolerance === v }, t)));
  const fileIn = h('input', { type: 'file', accept: 'application/json', style: { display: 'none' }, onchange: async e => { try { S.importJSON(await e.target.files[0].text()); toast('Backup restored'); go('#/today'); } catch (err) { toast('Could not read that file'); } } });
  const sizes = [[0.95, 'Small'], [1.1, 'Normal'], [1.25, 'Large'], [1.4, 'Extra large']];
  const sizeRow = h('div', { class: 'textsize' }, sizes.map(([v, t]) => h('button', {
    class: Math.abs((st.textScale || 1.1) - v) < 0.01 ? 'on' : '',
    style: { fontSize: `${v}rem` },
    onclick: e => { S.setSetting('textScale', v); applyScale(); sizeRow.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); }
  }, `அ ${t}`)));
  app.append(
    card(h('h3', {}, 'Text size · எழுத்து அளவு'), sizeRow, h('p', { class: 'muted' }, 'Changes the size of all letters, swaras and lyrics.')),
    card(h('h3', {}, 'Shruti (your Sa)'), h('label', { class: 'field' }, h('span', {}, 'Kattai'), kSel), h('label', { class: 'field' }, h('span', {}, 'Octave'), octSel),
      h('label', { class: 'field' }, h('span', {}, 'Fine tune ', fineV), fine),
      h('p', { class: 'muted' }, `Sa = ${saHz().toFixed(1)} Hz`),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { ac(); tanpura.on ? tanpura.stop() : tanpura.start(saHz(), { vol: set().tanpuraVol }); } }, '▶ Tanpura on/off'), h('a', { class: 'btn', href: '#/setup' }, 'Find my shruti again'))),
    card(h('h3', {}, 'Sound'), slider('tanpuraVol', 'Tanpura volume', 0, 1, 0.05), slider('guideVol', 'Guide voice volume', 0, 1, 0.05), slider('clickVol', 'Tala click volume', 0, 1, 0.05)),
    card(h('h3', {}, 'Checking my singing'), h('label', { class: 'chk' }, ear, ' I use earphones (recommended)'), h('label', { class: 'field' }, h('span', {}, 'How strict'), tolSel),
      slider('latencyMs', 'Timing correction (ms) — raise if the app always says "late" even when you are on time', -200, 300, 10)),
    card(h('h3', {}, 'Backup'), h('p', { class: 'muted' }, 'Your progress and songs live only on this phone. Save a backup file now and then.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' })), download: `paattumnaane-backup-${S.today()}.json` }); a.click(); } }, '⬇ Save backup'),
        h('button', { class: 'btn', onclick: () => fileIn.click() }, '⬆ Restore backup'), fileIn),
      h('button', { class: 'btn danger', onclick: () => { if (confirm('Erase ALL progress and songs on this phone? This cannot be undone.')) { S.resetAll(); go('#/today'); } } }, 'Erase everything')),
    h('p', { class: 'muted center' }, 'Paattum Naane · works offline · nothing leaves your phone'));
  cleanup = () => tanpura.stop();
}

// ---------------- router ----------------
const NAV = [['#/today', '🏠', 'Today'], ['#/learn', '🎓', 'Learn'], ['#/songs', '🎶', 'Songs'], ['#/theory', '📖', 'Theory'], ['#/settings', '⚙️', 'Settings']];
function nav(active) {
  return h('nav', { class: 'tabs' }, NAV.map(([href, ic, label]) => h('a', { href, class: active.startsWith(href) ? 'on' : '' }, h('span', {}, ic), h('small', {}, label))));
}
function route() {
  if (cleanup) { try { cleanup(); } catch (_) {} cleanup = null; }
  app.innerHTML = '';
  const [path, qs] = (location.hash || '#/today').split('?');
  const query = new URLSearchParams(qs || '');
  const parts = path.replace(/^#\//, '').split('/');
  const tab = { lesson: '#/learn', warmup: '#/today', setup: '#/today', 'song-edit': '#/songs', song: '#/songs', analyze: '#/songs', ragas: '#/theory', raga: '#/theory', talas: '#/theory' }[parts[0]] || `#/${parts[0]}`;
  try {
    switch (parts[0]) {
      case 'learn': screenLearn(); break;
      case 'lesson': screenLesson(decodeURIComponent(parts[1])); break;
      case 'warmup': screenWarmup(); break;
      case 'setup': screenSetup(); break;
      case 'songs': screenSongs(); break;
      case 'song-edit': screenSongEdit(parts[1] || 'new', query); break;
      case 'song': screenSongInfo(parts[1]); break;
      case 'analyze': screenAnalyze(); break;
      case 'theory': parts[1] ? screenTheoryLesson(parts[1]) : screenTheory(); break;
      case 'ragas': screenRagas(); break;
      case 'raga': screenRaga(decodeURIComponent(parts[1])); break;
      case 'talas': screenTalas(); break;
      case 'settings': screenSettings(); break;
      default: screenToday();
    }
  } catch (e) { console.error(e); app.append(card(h('div', { class: 'err' }, 'Something went wrong: ' + e.message))); }
  document.querySelector('nav.tabs')?.remove();
  document.body.append(nav(tab));
  window.scrollTo(0, 0);
}

async function boot() {
  const get = p => fetch(p).then(r => { if (!r.ok) throw new Error(p); return r.json(); });
  const [ragas, talas, theory, curriculum, catalog, sarali, janta, songIdx] = await Promise.all([
    get('data/ragas.json'), get('data/talas.json'), get('data/theory.json'), get('data/curriculum.json'), get('data/catalog.json'),
    get('data/lessons/sarali.json'), get('data/lessons/janta.json'), get('data/songs/index.json')]);
  M.initRagas(ragas);
  talas.talas.forEach(t => D.talas.set(t.id, t));
  D.theory = theory.lessons; D.curriculum = curriculum; D.catalog = catalog.songs;
  [...sarali.items, ...janta.items].forEach(l => D.lessons.set(l.id, l));
  const songs = await Promise.all(songIdx.songs.map(id => get(`data/songs/${id}.json`)));
  songs.forEach(s => D.lessons.set(s.id, s));
  window.addEventListener('hashchange', route);
  route();
}
boot().catch(e => { app.innerHTML = ''; app.append(h('div', { class: 'card err' }, 'Could not load the app data: ' + e.message)); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
