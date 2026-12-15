// Music theory core: swarasthanas, ragas, notation parsing. No DOM here.

export const POS = { S: 0, R1: 1, R2: 2, R3: 3, G1: 2, G2: 3, G3: 4, M1: 5, M2: 6, P: 7, D1: 8, D2: 9, D3: 10, N1: 9, N2: 10, N3: 11 };
// Just-intonation ratios for the 12 positions (see skill references/theory.md)
export const RATIO = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 16 / 9, 15 / 8];
export const CENTS = RATIO.map(r => 1200 * Math.log2(r));

export const TA = { S: 'ஸ', R: 'ரி', G: 'க', M: 'ம', P: 'ப', D: 'த', N: 'நி' };
export const EN = { S: 'Sa', R: 'Ri', G: 'Ga', M: 'Ma', P: 'Pa', D: 'Da', N: 'Ni' };
const SUB = { 1: '₁', 2: '₂', 3: '₃' };
const LETTER_BASE = { S: 0, R: 2, G: 4, M: 5, P: 7, D: 9, N: 11 }; // rough position to judge direction
const DEFAULT_VAR = { S: 'S', R: 'R2', G: 'G3', M: 'M1', P: 'P', D: 'D2', N: 'N3' };

// Names for the nearest position when telling the learner what they actually sang.
export const POS_NAMES = ['ஸ', 'ரி₁', 'ரி₂', 'க₂', 'க₃', 'ம₁', 'ம₂', 'ப', 'த₁', 'த₂', 'நி₂', 'நி₃'];

export const KATTAI = [
  { k: '1', note: 'C', hz: 130.81 }, { k: '1½', note: 'C#', hz: 138.59 }, { k: '2', note: 'D', hz: 146.83 },
  { k: '2½', note: 'D#', hz: 155.56 }, { k: '3', note: 'E', hz: 164.81 }, { k: '4', note: 'F', hz: 174.61 },
  { k: '4½', note: 'F#', hz: 185.0 }, { k: '5', note: 'G', hz: 196.0 }, { k: '5½', note: 'G#', hz: 207.65 },
  { k: '6', note: 'A', hz: 220.0 }, { k: '6½', note: 'A#', hz: 233.08 }, { k: '7', note: 'B', hz: 246.94 }
];

export const MELA_NAMES = ['Kanakangi', 'Ratnangi', 'Ganamurthi', 'Vanaspathi', 'Manavathi', 'Tanarupi', 'Senavathi', 'Hanumatodi', 'Dhenuka', 'Natakapriya', 'Kokilapriya', 'Rupavati', 'Gayakapriya', 'Vakulabharanam', 'Mayamalavagowla', 'Chakravakam', 'Suryakantam', 'Hatakambari', 'Jhankaradhwani', 'Natabhairavi', 'Keeravani', 'Kharaharapriya', 'Gourimanohari', 'Varunapriya', 'Mararanjani', 'Charukesi', 'Sarasangi', 'Harikambhoji', 'Dheerasankarabharanam', 'Naganandini', 'Yagapriya', 'Ragavardhini', 'Gangeyabhushani', 'Vagadheeswari', 'Shulini', 'Chalanata', 'Salagam', 'Jalarnavam', 'Jhalavarali', 'Navaneetam', 'Pavani', 'Raghupriya', 'Gavambhodi', 'Bhavapriya', 'Shubhapantuvarali', 'Shadvidamargini', 'Suvarnangi', 'Divyamani', 'Dhavalambari', 'Namanarayani', 'Kamavardhini', 'Ramapriya', 'Gamanashrama', 'Vishwambari', 'Shamalangi', 'Shanmukhapriya', 'Simhendramadhyamam', 'Hemavati', 'Dharmavati', 'Neetimati', 'Kantamani', 'Rishabhapriya', 'Latangi', 'Vachaspati', 'Mechakalyani', 'Chitrambari', 'Sucharitra', 'Jyotiswarupini', 'Dhatuvardhani', 'Nasikabhushani', 'Kosalam', 'Rasikapriya'];

export function melaScale(n) {
  const i = n - 1;
  const m = i < 36 ? 'M1' : 'M2';
  const k = i % 36;
  const rg = [['R1', 'G1'], ['R1', 'G2'], ['R1', 'G3'], ['R2', 'G2'], ['R2', 'G3'], ['R3', 'G3']][Math.floor(k / 6)];
  const dn = [['D1', 'N1'], ['D1', 'N2'], ['D1', 'N3'], ['D2', 'N2'], ['D2', 'N3'], ['D3', 'N3']][k % 6];
  return ['S', rg[0], rg[1], m, 'P', dn[0], dn[1]];
}

let RAGAS = new Map();
let ALIASES = {};

export function initRagas(json) {
  RAGAS = new Map();
  ALIASES = json.aliases || {};
  for (let n = 1; n <= 72; n++) {
    const sc = melaScale(n);
    RAGAS.set(`mela-${n}`, {
      id: `mela-${n}`, name: MELA_NAMES[n - 1], nameTa: json.melaTamil?.[n] || '', mela: n, isMela: true,
      aro: [...sc, "S'"], ava: ["S'", ...sc.slice().reverse()]
    });
  }
  for (const r of json.janya) RAGAS.set(r.id, { ...r, isMela: false });
}

export function getRaga(id) {
  if (!id) return RAGAS.get('mela-15');
  const key = String(id).toLowerCase().replace(/[\s_-]/g, '');
  if (RAGAS.has(id)) return RAGAS.get(id);
  if (ALIASES[key]) return RAGAS.get(ALIASES[key]);
  for (const r of RAGAS.values()) if (r.name.toLowerCase().replace(/[\s_-]/g, '') === key) return r;
  return null;
}
export function allRagas() { return [...RAGAS.values()]; }
export function ragaLabel(r) { return r ? (r.nameTa ? `${r.nameTa} · ${r.name}` : r.name) : '—'; }

// Split "R1" / "S'" into letter, variant, octave
export function splitSwara(s) {
  const oct = s.endsWith("'") ? 1 : s.startsWith('.') ? -1 : 0;
  const core = s.replace(/['.]/g, '');
  return { letter: core[0], variant: core.length > 1 ? core : (core === 'S' || core === 'P' ? core : null), oct };
}

function ragaMaps(raga) {
  const aro = {}, ava = {}, parent = {};
  for (const s of raga.aro) { const { letter, variant } = splitSwara(s); if (variant && !aro[letter]) aro[letter] = variant; }
  for (const s of raga.ava) { const { letter, variant } = splitSwara(s); if (variant && !ava[letter]) ava[letter] = variant; }
  if (raga.mela) for (const v of melaScale(raga.mela)) parent[v[0]] = v;
  return { aro, ava, parent };
}

// Long-vowel forms (ஸா, ரீ …) mean swara + one karvai, as in Tamil notation books.
const TAMIL_IN = [['ஸா', 's,'], ['சா', 's,'], ['ரீ', 'r,'], ['கா', 'g,'], ['மா', 'm,'], ['பா', 'p,'], ['தா', 'd,'], ['நீ', 'n,'], ['நி', 'n'], ['ரி', 'r'], ['ஸ', 's'], ['ச', 's'], ['க', 'g'], ['ம', 'm'], ['ப', 'p'], ['த', 'd']];

// One raw text token -> list of akshara items
function scanToken(tok, lowerMode) {
  const out = [];
  let t = tok;
  for (const [ta, en] of TAMIL_IN) if (t.includes(ta)) t = t.split(ta).join(en);
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === ',') { out.push({ kind: 'karvai' }); i++; continue; }
    if (c === ';') { out.push({ kind: 'karvai' }, { kind: 'karvai' }); i++; continue; }
    if (c === '-' || c === '_') { i++; continue; }
    let lowOct = false;
    if (c === '.') { lowOct = true; i++; }
    const L = t[i];
    if (!L || !/[srgmpdnSRGMPDN]/.test(L)) return { error: `"${tok}" is not a swara` };
    i++;
    let oct = lowOct ? -1 : 0;
    if (lowerMode && L === L.toUpperCase()) oct = 1;
    let variant = null, gamaka = false;
    while (i < t.length && /[123'*.~]/.test(t[i])) {
      const m = t[i];
      if (/[123]/.test(m)) variant = L.toUpperCase() + m;
      else if (m === "'" || m === '*') oct = 1;
      else if (m === '.') oct = -1;
      else if (m === '~') gamaka = true;
      i++;
    }
    out.push({ kind: 'note', letter: L.toUpperCase(), variant, oct, gamaka });
  }
  return { items: out };
}

/**
 * Parse a swaram line (and optional sahityam) into aksharas and note events.
 * Returns { aks, events, syl, bars, errors }
 */
export function parseLine(swaram, sahityam, raga) {
  const errors = [];
  const lowerMode = /[srgmpdn]/.test(swaram);
  const aks = [];
  const bars = []; // akshara index after which a bar comes: {at, type}
  for (const tok of swaram.trim().split(/\s+/).filter(Boolean)) {
    if (tok === '|' || tok === '||') { if (aks.length) bars.push({ at: aks.length - 1, type: tok.length }); continue; }
    let t = tok, trail = null;
    if (/\|+$/.test(t) && t.length > 1) { trail = t.match(/\|+$/)[0].length; t = t.replace(/\|+$/, ''); }
    const r = scanToken(t, lowerMode);
    if (r.error) { errors.push(r.error); continue; }
    aks.push(...r.items);
    if (trail && aks.length) bars.push({ at: aks.length - 1, type: trail });
  }
  // leading karvais (; ,) are a rest before the first swara (songs often start after the beat)

  // Resolve swarasthana variants using direction of movement
  const maps = raga ? ragaMaps(raga) : { aro: {}, ava: {}, parent: {} };
  const notes = aks.filter(a => a.kind === 'note');
  const approx = n => LETTER_BASE[n.letter] + 12 * n.oct;
  notes.forEach((n, i) => {
    if (!n.variant) {
      if (n.letter === 'S' || n.letter === 'P') n.variant = n.letter;
      else {
        const next = notes[i + 1], prev = notes[i - 1];
        let rising;
        if (next && approx(next) !== approx(n)) rising = approx(next) > approx(n);
        else if (prev && approx(prev) !== approx(n)) rising = approx(prev) < approx(n);
        else rising = true;
        const pick = rising ? (maps.aro[n.letter] || maps.ava[n.letter]) : (maps.ava[n.letter] || maps.aro[n.letter]);
        n.variant = pick || maps.parent[n.letter] || DEFAULT_VAR[n.letter];
      }
    }
    n.pos = POS[n.variant];
    n.cents = CENTS[n.pos] + 1200 * n.oct;
  });

  // Events = note + following karvais
  const events = [];
  aks.forEach((a, i) => {
    if (a.kind === 'note') events.push({ ...a, start: i, len: 1 });
    else if (events.length) events[events.length - 1].len++;
  });

  let syl = null;
  if (sahityam && sahityam.trim()) {
    syl = sahityam.trim().split(/\s+/).filter(s => s !== '|' && s !== '||').map(s => s.replace(/\|+$/, ''));
    if (syl.length !== aks.length) errors.push(`Sahityam has ${syl.length} syllables but swaram has ${aks.length} aksharas`);
  }
  return { aks, events, syl, bars, errors };
}

export function swaraText(n, showVariant = false) {
  if (n.kind !== 'note') return ',';
  const base = TA[n.letter];
  const v = showVariant && n.variant && n.variant.length > 1 ? SUB[n.variant[1]] : '';
  return base + v;
}
export function variantLabel(v) { return TA[v[0]] + (v.length > 1 ? SUB[v[1]] : ''); }
export function swaraLabelFull(s) { const { letter, variant, oct } = splitSwara(s); return { text: TA[letter] + (variant && variant.length > 1 ? SUB[variant[1]] : ''), oct }; }

export function centsToHz(c, sa) { return sa * Math.pow(2, c / 1200); }
export function hzToCents(hz, sa) { return 1200 * Math.log2(hz / sa); }

// Nearest swarasthana name to a cents value (any octave)
export function nearestName(c) {
  const oct = Math.floor(c / 1200);
  let m = c - oct * 1200, best = 0, bd = 1e9;
  for (let i = 0; i < 12; i++) { const d = Math.abs(m - CENTS[i]); if (d < bd) { bd = d; best = i; } }
  if (Math.abs(m - 1200) < bd) { best = 0; }
  return POS_NAMES[best];
}

// Scale of a raga as playable tokens (for "listen to the scale")
export function scaleTokens(raga, which = 'aro') {
  return raga[which].map(s => {
    const { letter, variant, oct } = splitSwara(s);
    return (oct === -1 ? '.' : '') + letter.toLowerCase() + (variant && variant.length > 1 ? variant[1] : '') + (oct === 1 ? "'" : '');
  }).join(' ');
}
