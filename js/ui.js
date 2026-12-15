// Tiny DOM helpers and shared widgets (notation grid, tala strip).
import { swaraText } from './music.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

export const TALA_ICON = { clap: '👏', wave: '👋', rest: '·', f1: '1', f2: '2', f3: '3', f4: '4', f5: '5', f6: '6' };
export const TALA_WORD = { clap: 'clap', wave: 'wave', rest: '', f1: 'little', f2: 'ring', f3: 'middle', f4: 'index', f5: 'thumb', f6: 'little' };

export function talaStrip(tala) {
  const cells = tala.beats.map((b, i) => h('div', { class: 'beat' + (tala.bars.includes(i) ? ' bar' : '') },
    h('div', { class: 'bi' }, TALA_ICON[b]), h('div', { class: 'bw' }, TALA_WORD[b])));
  const el = h('div', { class: 'tala-strip', 'aria-label': `${tala.name} tala` }, cells);
  el.setBeat = n => cells.forEach((c, i) => c.classList.toggle('on', i === n));
  return el;
}

// Notation grid: rows = avartanams; each akshara cell has swara on top, sahityam below.
export function notationGrid(parsed, { showVariant = false } = {}) {
  const rows = [];
  let row = [];
  const barAt = new Map(parsed.bars.map(b => [b.at, b.type]));
  const cells = [];
  parsed.aks.forEach((a, i) => {
    const oct = a.kind === 'note' ? a.oct : 0;
    const cell = h('div', { class: 'ak' + (a.kind === 'karvai' ? ' karvai' : '') + (a.gamaka ? ' gam' : '') },
      h('div', { class: 'sw' + (oct > 0 ? ' tara' : oct < 0 ? ' mandra' : '') }, swaraText(a, showVariant)),
      parsed.syl ? h('div', { class: 'sy' }, parsed.syl[i] === '-' ? '–' : parsed.syl[i]) : null);
    cells.push(cell);
    row.push(cell);
    const b = barAt.get(i);
    if (b === 1) row.push(h('div', { class: 'bar1' }));
    if (b === 2 || i === parsed.aks.length - 1) { rows.push(h('div', { class: 'avr' }, row, h('div', { class: 'bar2' }))); row = []; }
  });
  const el = h('div', { class: 'grid' + (parsed.syl ? ' has-syl' : '') }, rows);
  el.setCursor = n => cells.forEach((c, i) => c.classList.toggle('cur', i === n));
  el.mark = statuses => {
    cells.forEach(c => c.removeAttribute('data-st'));
    parsed.events.forEach((e, i) => { for (let k = 0; k < e.len; k++) cells[e.start + k]?.setAttribute('data-st', statuses[i]); });
  };
  return el;
}

export function scoreRing(score) {
  const cls = score >= 75 ? 'pass' : score >= 50 ? 'mid' : 'low';
  return h('div', { class: `ring ${cls}` }, h('b', {}, String(score)), h('small', {}, '/100'));
}

export function swaraPills(list) {
  // list of {text, oct}
  return h('span', { class: 'scale' }, list.map(s => h('span', { class: 'sp' + (s.oct > 0 ? ' tara' : s.oct < 0 ? ' mandra' : '') }, s.text)));
}
