// Turn OCR text of a notation page into the app's notation format (no DOM here, testable).
// Typical Tamil notation book layout:  a swara row, then the lyrics row under it, repeated.

const PULLI = '்';
// OCR output contains zero-width joiners (e.g. after a pulli): remove them first.
const clean = s => s.replace(/[​-‍﻿]/g, '');
// Tamil swara syllables, longest first. Long vowel (ஸா, ரீ…) = swara + karvai.
const SYL = [['ஸா', 's ,'], ['சா', 's ,'], ['ரீ', 'r ,'], ['கா', 'g ,'], ['மா', 'm ,'], ['பா', 'p ,'], ['தா', 'd ,'], ['நீ', 'n ,'],
  ['நி', 'n'], ['ரி', 'r'], ['ஸ', 's'], ['ச', 's'], ['க', 'g'], ['ம', 'm'], ['ப', 'p'], ['த', 'd']];
// A dot above a swara (tara sthayi) is usually read by OCR as a pulli: ஸ் ம் ப் …
const TARA = { 'ஸ': "s'", 'ச': "s'", 'க': "g'", 'ம': "m'", 'ப': "p'", 'த': "d'" };

/** Try to read a line as swaras. Returns token list (strings) or null if it looks like lyrics. */
export function swaraTokens(line) {
  const toks = [];
  let unknown = 0, known = 0, i = 0;
  const s = clean(line).replace(/[।॥\][!]/g, '|').replace(/[–—_]/g, '-');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c) || c === '-') { i++; continue; }
    if (c === '|' || c === '/' || c === 'I' && /[\s|]/.test(s[i + 1] || ' ') && /[\s|]/.test(s[i - 1] || ' ')) {
      let n = 0; while (i < s.length && /[|/I]/.test(s[i])) { n++; i++; while (s[i] === ' ' && /[|/]/.test(s[i + 1] || '')) i++; }
      toks.push(n >= 2 ? '||' : '|'); continue;
    }
    if (c === ',' || c === ';') { toks.push(c); known++; i++; continue; }
    if (/[srgmpdnSRGMPDN]/.test(c)) {
      let t = c; i++;
      while (i < s.length && /[123'*.~]/.test(s[i])) t += s[i++];
      toks.push(t); known++; continue;
    }
    // Tamil: consonant + pulli = tara swara
    if (TARA[c] && s[i + 1] === PULLI) { toks.push(TARA[c]); known++; i += 2; continue; }
    let hit = null;
    for (const [ta, en] of SYL) if (s.startsWith(ta, i)) { hit = [ta, en]; break; }
    if (hit) {
      // a vowel sign right after (e.g. கி, மு) means this is a lyric syllable, not a swara
      const next = s[i + hit[0].length] || '';
      if (/[ா-ௌ]/.test(next)) { unknown += 2; i += hit[0].length + 1; continue; }
      toks.push(...hit[1].split(' ')); known++; i += hit[0].length;
      while (i < s.length && /['*.~]/.test(s[i])) { toks[toks.length - 1] += s[i] === '.' && toks[toks.length - 1].length === 1 ? '' : s[i]; i++; }
      continue;
    }
    if (/[.:'"`]/.test(c)) { i++; continue; } // stray dots and specks
    unknown++; i++;
  }
  if (known < 2 || unknown > known * 0.2) return null;
  return toks;
}

const isCons = c => c >= 'க' && c <= 'ஹ';
const isVowel = c => c >= 'அ' && c <= 'ஔ';
const isSign = c => (c >= 'ா' && c <= '்') || c === 'ௗ' || c === 'ஃ';

/** Split Tamil text into singing syllables: கண்ணா → கண் ணா, சின்னஞ்சிறு → சின் னஞ் சி று */
export function syllables(text) {
  const out = [];
  // '-' (held syllable) is its own token; bars are dropped
  for (const word of clean(text).replace(/[–—_]/g, '-').replace(/-/g, ' - ').split(/\s+/).filter(Boolean)) {
    if (word === '-') { out.push('-'); continue; }
    const units = [];
    for (const ch of word) {
      if (isCons(ch) || isVowel(ch)) units.push(ch);
      else if (isSign(ch) && units.length) units[units.length - 1] += ch;
      else if (/[A-Za-z0-9]/.test(ch)) { if (units.length && /[A-Za-z0-9]$/.test(units[units.length - 1])) units[units.length - 1] += ch; else units.push(ch); }
      // punctuation is dropped
    }
    // a dead consonant (ends in pulli) joins the syllable before it
    const merged = [];
    for (const u of units) {
      if (u.endsWith(PULLI) && merged.length) merged[merged.length - 1] += u;
      else merged.push(u);
    }
    out.push(...merged);
  }
  return out;
}

const SECTION_WORDS = [['அனுபல்லவி', 'Anupallavi'], ['பல்லவி', 'Pallavi'], ['சரணம்', 'Charanam'], ['சரணங்கள்', 'Charanam'],
  ['சிட்டஸ்வரம்', 'Chittaswaram'], ['anupallavi', 'Anupallavi'], ['pallavi', 'Pallavi'], ['charanam', 'Charanam']];
const TALA_WORDS = [['மிஸ்ர', 'misrachapu'], ['மிச்ர', 'misrachapu'], ['கண்ட', 'khandachapu'], ['ரூபக', 'rupaka'], ['ஆதி', 'adi'], ['ஆது', 'adi'], ['ஆத', 'adi'],
  ['misra', 'misrachapu'], ['khanda', 'khandachapu'], ['rupaka', 'rupaka'], ['adi', 'adi']];

/**
 * text: OCR output. ragas: list of {id, name, nameTa}.
 * Returns { notation, lines, unused[], raga, tala, title }
 */
export function ocrToNotation(text, ragas = []) {
  const rows = clean(text).replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);
  const blocks = [], unused = [];
  let raga = null, tala = null, title = null, lines = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const toks = swaraTokens(row);
    if (toks) {
      const next = rows[i + 1];
      let sah = '';
      if (next && !swaraTokens(next) && !isHeading(next)) {
        sah = alignLyrics(toks, syllables(next));
        i++;
      }
      blocks.push(toks.join(' ') + (sah ? '\n' + sah : ''));
      lines++;
      continue;
    }
    const sec = isHeading(row);
    if (sec) { blocks.push(`# ${sec}`); continue; }
    const low = row.toLowerCase();
    if (!raga && /ராகம்|raga|ragam/i.test(row)) raga = findRaga(row, ragas);
    if (!tala && /தாளம்|tala|talam/i.test(row)) for (const [w, id] of TALA_WORDS) if (low.includes(w)) { tala = id; break; }
    if (!title && !lines && row.length > 3 && !/ராகம்|தாளம்|raga|tala/i.test(row)) title = row.replace(/[|.:]+/g, '').trim();
    unused.push(row);
  }
  if (!raga) raga = findRaga(text, ragas);
  // put section headings on their own block, other blocks separated by a blank line
  const notation = blocks.reduce((s, b) => s + (b.startsWith('#') ? `\n${b}\n` : `${b}\n\n`), '').replace(/\n{3,}/g, '\n\n').trim();
  return { notation, lines, unused, raga, tala, title };
}

function isHeading(row) {
  const r = row.replace(/[:.\-–]/g, ' ').trim().toLowerCase();
  if (r.split(/\s+/).length > 3) return null;
  for (const [w, name] of SECTION_WORDS) if (r.startsWith(w.toLowerCase())) return name;
  return null;
}

function findRaga(text, ragas) {
  const t = text.toLowerCase().replace(/\s+/g, '');
  let best = null;
  for (const r of ragas) {
    for (const n of [r.nameTa, r.name]) {
      if (!n) continue;
      const k = n.toLowerCase().replace(/\s+/g, '').replace(/\(.*\)/, '');
      if (k.length >= 3 && t.includes(k) && (!best || k.length > best.len)) best = { id: r.id, len: k.length };
    }
  }
  return best ? best.id : null;
}

/** Put one syllable under each swara and '-' under each karvai, keeping the bars. */
export function alignLyrics(toks, syl) {
  const notes = toks.filter(t => t !== '|' && t !== '||' && t !== ',' && t !== ';').length;
  const aks = toks.reduce((n, t) => n + (t === ';' ? 2 : t === '|' || t === '||' ? 0 : 1), 0);
  let k = 0; const out = [];
  if (syl.length === aks) { // the book already wrote '-' under the karvais
    for (const t of toks) {
      if (t === '|' || t === '||') out.push(t);
      else if (t === ';') out.push(syl[k++], syl[k++]);
      else out.push(syl[k++]);
    }
    return out.join(' ');
  }
  if (syl.length !== notes) return syl.join(' '); // the editor will show the mismatch to fix
  for (const t of toks) {
    if (t === '|' || t === '||') out.push(t);
    else if (t === ',') out.push('-');
    else if (t === ';') out.push('-', '-');
    else out.push(syl[k++]);
  }
  return out.join(' ');
}
