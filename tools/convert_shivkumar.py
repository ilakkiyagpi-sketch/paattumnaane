"""Convert shivkumar.org class-note PDFs into app songs (version 2).

Source convention (Shivkumar Kalyanaraman's notes): lowercase swara = 1 unit, UPPERCASE = 2 units,
';' = 2 units, ',' = 1 unit, '-' / '–' only join letters. '|' separates angas, '||' ends an avartanam.
The tala is read from the "Talam:" line. Units per beat are found from the rows themselves
(e.g. Adi = 4 per beat, "2 kalai" Adi = 8 per written beat, chapu/rupakam = 2 per beat).

Every unit becomes one akshara slot in the app (nadai = units per beat, max 4). "2 kalai" rows,
which hold 8 units per written beat, become two Adi cycles in the app so no note is lost.
Rows written slightly longer or shorter than the tala are fitted proportionally, keeping note order.
Octaves are not visible in the PDF text: each swara takes the octave nearest the previous one
(within mandra Pa .. tara Pa). Words: transliterated words are placed on the note under/before them;
when the Tamil line of the section has the same number of syllables, Tamil syllables are used.

python tools/convert_shivkumar.py <pdf> <out.json> --id ID --raga RAGA --title T --title-ta T --source S [--tamil "line / line"]
"""
import argparse, json, re, statistics
import pypdf

UNITS = {';': 2, ',': 1}
SW = 'srgmpdn'
BASE = {'s': 0, 'r': 2, 'g': 4, 'm': 5, 'p': 7, 'd': 9, 'n': 11}
SWLINE = re.compile(r'^[\s;,srgmpdnSRGMPDN\-–|()]+$')
# app tala id, beats per avartanam, bar positions (beats)
TALAS = {'adi': (8, [4, 6]), 'misrachapu': (7, [3, 5]), 'khandachapu': (5, [2]), 'rupaka': (6, [2])}
TA_SIGN = 'ாிீுூெேைொோௌ்ௗ'


def text_of(pdf):
    return '\n'.join(p.extract_text(extraction_mode='layout') for p in pypdf.PdfReader(pdf).pages)


def tala_of(text):
    m = re.search(r'Talam?\s*:\s*([^\n]*)', text)
    t = (m.group(1) if m else 'Adi').lower()
    kalai = 2 if re.search(r'2\s*kalai', t) else 1
    if 'misra' in t or 'mishra' in t: return 'misrachapu', kalai
    if 'khanda' in t or 'kanda' in t: return 'khandachapu', kalai
    if 'rupa' in t: return 'rupaka', kalai
    return 'adi', kalai


def items(line):
    """swara line -> list of [sym, units, column]"""
    out = []
    for i, c in enumerate(line):
        if c in UNITS: out.append([c, UNITS[c], i])
        elif c.lower() in SW: out.append([c, 2 if c.isupper() else 1, i])
    return out


def is_sw(l):
    return l.strip() and SWLINE.match(l) and re.search(r'[;,srgmpdnSRGMPDN]', l)


def parse_rows(text):
    lines = text.split('\n')
    rows, section, meaning = [], None, None
    i = 0
    while i < len(lines):
        l = lines[i]
        s = l.strip()
        if s.startswith('Sahityam:'): section = s.split(':', 1)[1].strip().rstrip('*').strip(); meaning = None
        elif s.startswith('Meaning:') and section and meaning is None: meaning = s.split(':', 1)[1].strip()
        elif is_sw(l) and '|' in l:
            body = l
            # a long row may wrap: a short swara line that follows belongs to it
            j = i + 1
            sah = ''
            text_line = lambda q: q < len(lines) and lines[q].strip() and not is_sw(lines[q]) and not lines[q].strip().startswith(('Sahityam', 'Meaning'))
            wrap = lambda q: q < len(lines) and is_sw(lines[q]) and len(re.sub(r'[\s|]', '', lines[q])) <= 3
            for _ in range(3):  # wrapped tail before or after the words line
                if wrap(j):
                    body = body.rstrip().rstrip('|').rstrip() + ' ' + lines[j].strip(); j += 1
                elif text_line(j) and not sah:
                    sah = lines[j]; j += 1
                elif text_line(j) and len(lines[j].strip()) < 25 and sah:
                    j += 1  # wrapped tail of the words
                else:
                    break
            if body.strip().replace('|', '').strip():
                rows.append({'sw': body, 'sah': sah, 'section': section, 'meaning': meaning})
            i = j
            continue
        i += 1
    return rows


def groups_of(row):
    """split a row into avartanam groups (by '||'); each group keeps item columns."""
    line = row['sw']
    out, cur = [], []
    k = 0
    while k < len(line):
        if line.startswith('||', k):
            if cur: out.append(cur); cur = []
            k += 2; continue
        c = line[k]
        if c in UNITS: cur.append([c, UNITS[c], k])
        elif c.lower() in SW: cur.append([c, 2 if c.isupper() else 1, k])
        k += 1
    if cur: out.append(cur)
    return out


def syl_count(word):
    w = re.sub(r'\(.*?\)', '', word).lower()
    w = re.sub(r'[^a-z]', '', w)
    return len(re.findall(r'aa|ee|ii|oo|uu|ai|au|ou|[aeiou]', w))


def tamil_syllables(text):
    out = []
    for word in re.sub(r'[^஀-௿\s]', ' ', text).split():
        units = []
        for ch in word:
            if ch in TA_SIGN and units: units[-1] += ch
            else: units.append(ch)
        merged = []
        for u in units:
            if u.endswith('்') and merged: merged[-1] += u
            else: merged.append(u)
        out += merged
    return out


class Octaves:
    def __init__(self): self.prev = None

    def chain(self, syms, prev, first):
        out, ps = [], []
        for c0 in syms:
            c = BASE[c0]
            if prev is None: o = first
            else:
                ok = [o for o in (-1, 0, 1) if -5 <= c + 12 * o <= 19]
                o = min(ok or [0], key=lambda o: abs(c + 12 * o - prev))
            prev = c + 12 * o; ps.append(prev); out.append(o)
        return out, prev, ps

    def assign(self, syms):
        if not syms: return []
        if self.prev is None:
            best = None
            for fo in (0, -1, 1):
                o, last, ps = self.chain(syms, None, fo)
                med = sorted(ps)[len(ps) // 2]
                sc = abs(med - 5) + (0 if all(-5 <= x <= 19 for x in ps) else 100)
                if best is None or sc < best[0]: best = (sc, o, last)
            self.prev = best[2]; return best[1]
        o, self.prev, _ = self.chain(syms, self.prev, 0)
        return o


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf'); ap.add_argument('out')
    ap.add_argument('--id', required=True); ap.add_argument('--raga', required=True)
    ap.add_argument('--title', required=True); ap.add_argument('--title-ta', required=True)
    ap.add_argument('--composer', default='Andal (Thiruppavai)')
    ap.add_argument('--source', required=True)
    ap.add_argument('--tamil', default='')
    ap.add_argument('--tempo', type=int, default=0)
    a = ap.parse_args()
    text = text_of(a.pdf)
    tala, kalai = tala_of(text)
    B, bars = TALAS[tala]
    rows = parse_rows(text)
    # units per written beat = typical avartanam length / beats
    lens = [sum(it[1] for it in g) for r in rows for g in groups_of(r)]
    if not lens: print(f'{a.id}: NOT written (no notation rows found)'); return
    typical = statistics.mode(lens)
    # units per written beat: from the tala line when it says so, else measured
    u = 8 if (tala == 'adi' and kalai == 2) else 2 if tala != 'adi' else round(typical / B)
    if u not in (1, 2, 3, 4, 8):
        print(f'{a.id}: NOT written (unusual rhythm: {typical} units per {B}-beat cycle)'); return
    res = 2 if u <= 2 else 1               # slots per unit: half-unit slots so fast notes fit
    nadai = min(u * res, 4)
    split = (u * res) // nadai             # 2 for "2 kalai" (8 units per written beat)
    per_av = B * nadai                     # aksharas per app avartanam
    tamil_all = [tamil_syllables(l) for l in a.tamil.split('/') if l.strip()]
    sec_names = []
    for r in rows:
        if r['section'] and r['section'] not in sec_names: sec_names.append(r['section'])
    octv = Octaves()
    sections, problems, used_ta, fitted = [], [], 0, 0
    for n, row in enumerate(rows):
        groups = groups_of(row)
        if not groups: continue
        # one app line holds about 32 aksharas
        slots_all, onsets = [], []   # onsets: (slot index, column)
        for g in groups:
            g = [list(it) for it in g]
            want = B * u
            T = sum(it[1] for it in g)
            if T > want:
                # fast clusters (lowercase letters written together, e.g. "snsn") are sung at double speed
                cl, cur = [], [0]
                for q in range(1, len(g)):
                    if g[q][2] == g[q - 1][2] + 1 and g[q][0] in SW and g[q - 1][0] in SW: cur.append(q)
                    else: cl.append(cur); cur = [q]
                cl.append(cur)
                for c in sorted([c for c in cl if len(c) >= 2], key=len, reverse=True):
                    if sum(it[1] for it in g) <= want: break
                    for q in c: g[q][1] = 0.5
                T = sum(it[1] for it in g)
            if T != want: fitted += 1
            if abs(T - want) > want * 0.35: problems.append(f'row {n + 1}: {T} units for a {want}-unit cycle'); break
            base = len(slots_all)
            nslots = want * res
            sl = [','] * nslots
            pos = 0
            for sym, un, col in g:
                k = int(round(pos * nslots / T))
                if sym not in UNITS and k < nslots and sl[k] == ',':
                    sl[k] = sym.lower(); onsets.append((base + k, col))
                pos += un
            slots_all += sl
        else:
            pass
        if problems and problems[-1].startswith(f'row {n + 1}:'): continue
        # octaves
        note_idx = [k for k, s in enumerate(slots_all) if s != ',']
        octs = octv.assign([slots_all[k] for k in note_idx])
        toks = list(slots_all)
        for k, o in zip(note_idx, octs):
            toks[k] = toks[k] + ("'" if o == 1 else '.' if o == -1 else '')
        # words
        words = [(m.start(), m.group()) for m in re.finditer(r'\S+', row['sah'] or '')]
        words = [(x, w) for x, w in words if re.search(r'[A-Za-z]', w)]
        sah = ['-'] * len(toks)
        if words and onsets:
            counts = [syl_count(w) for _, w in words]
            ta = None
            if row['section'] and tamil_all:
                want_n = sum(syl_count(w) for w in row['section'].split())
                sec_no = sec_names.index(row['section']) if row['section'] in sec_names else 0
                order = list(range(sec_no, len(tamil_all))) + list(range(0, min(sec_no, len(tamil_all))))
                cand = [q for q in order if len(tamil_all[q]) == want_n]
                if cand and sum(counts) <= want_n: ta = tamil_all[cand[0]]
            if ta: used_ta += 1
            ti = 0; free = 0
            oc = [c for _, c in onsets]
            for (x, w), cnt in zip(words, counts):
                sy = ta[ti:ti + cnt] if ta else [re.sub(r'[()*]', '', w)]
                ti += cnt
                if not sy or not sy[0]: continue
                # the note under (or just before) this word
                start = max([q for q, c in enumerate(oc) if c <= x + 2] or [0])
                start = max(start, free)
                for s in sy:
                    q = min(start, len(onsets) - 1)
                    k = onsets[q][0]
                    sah[k] = s if sah[k] == '-' else sah[k] + s
                    start += 1
                free = start
        # build app lines: cut into avartanams, ~32 aksharas per line
        avs = [toks[i:i + per_av] for i in range(0, len(toks), per_av)]
        savs = [sah[i:i + per_av] for i in range(0, len(sah), per_av)]
        per_line = max(1, 32 // per_av)
        sec = row['section'] or 'Song'
        if not sections or sections[-1]['name'] != sec: sections.append({'name': sec, 'lines': []})
        for i in range(0, len(avs), per_line):
            sw_parts, sa_parts = [], []
            for av, sv in zip(avs[i:i + per_line], savs[i:i + per_line]):
                def fmt(seq):
                    out = []
                    for k, t in enumerate(seq):
                        out.append(t)
                        if (k + 1) % nadai == 0 and (k + 1) // nadai in bars: out.append('|')
                    return ' '.join(out) + ' ||'
                sw_parts.append(fmt(av)); sa_parts.append(fmt(sv))
            line = {'swaram': '  '.join(sw_parts)}
            if any(t not in '-|' for p in sa_parts for t in p.split()): line['sahityam'] = '  '.join(sa_parts)
            if row['meaning'] and not sections[-1]['lines']: line['meaning'] = row['meaning']
            sections[-1]['lines'].append(line)
    # a few irregular repeat rows (sangatis) may be skipped when their section has other rows
    bad_secs = [r['section'] for r in rows if any(p.startswith(f"row {rows.index(r) + 1}:") for p in problems)]
    skipped = 0
    if problems and len(problems) <= 2 and all(any(x['name'] == (b or 'Song') and x['lines'] for x in sections) for b in bad_secs):
        skipped, problems = len(problems), []
    if problems or not sections:
        print(f'{a.id}: NOT written ({len(problems)} rows could not be converted)')
        for p in problems: print('  ', p)
        return
    for k, s in enumerate(sections):
        first = s['lines'][0]
        first['meaning'] = s['name'] + (' — ' + first['meaning'] if first.get('meaning') else '')
        s['name'] = str(k + 1)
    note = ('Notation converted from Shivkumar Kalyanaraman\'s free class notes (shivkumar.org). '
            'The octave of each swara is inferred from the melody and a few unevenly written beats were fitted to the tala, '
            'so listen to the class recording for the finer details.')
    if skipped: note += f' {skipped} irregular repeat (sangati) row{"s" if skipped > 1 else ""} could not be fitted and {"were" if skipped > 1 else "was"} left out.'
    if split == 2: note += ' This song is in 2-kalai Adi: each written row is shown as two Adi cycles here.'
    song = {'id': a.id, 'type': 'song', 'title': a.title, 'titleTa': a.title_ta, 'composer': a.composer, 'language': 'Tamil',
            'raga': a.raga, 'tala': tala, 'nadai': nadai, 'tempo': a.tempo or (60 if nadai <= 2 else 50),
            'source': a.source, 'notes': note, 'sections': sections}
    json.dump(song, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    lines = sum(len(s['lines']) for s in sections)
    print(f'{a.id}: {lines} lines, tala {tala} {"2-kalai " if split == 2 else ""}nadai {nadai}, tamil rows {used_ta}/{len(rows)}, fitted cycles {fitted}, skipped rows {skipped}')


if __name__ == '__main__':
    main()
