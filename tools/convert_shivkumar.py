"""Convert shivkumar.org notation PDFs (Adi tala, 8 beats per row, 4 units per beat) into app songs.

Source convention: lowercase swara = 1 unit, UPPERCASE = 2 units, ';' = 2, ',' = 1, '-'/'–' = joiner.
A beat is 4 units. When letters in a beat add up to more than 4, the source means a fast cluster
(e.g. "gpmm R"): the app has 4 slots per beat, so such clusters are simplified to every other note.
Octave marks are lost in the PDF text, so the octave of each swara is the one closest to the previous
swara (melodies move mostly by step). Words: the transliterated syllables under each beat are counted,
and the Tamil lyrics (Project Madurai) are placed on the notes of that beat in order.

python tools/convert_shivkumar.py <pdf> <out.json> --id ID --raga RAGA --title-ta "..." [--tamil-file lines.txt]
"""
import argparse, json, re, sys
import pypdf

UNITS = {';': 2, ',': 1}
SW = 'srgmpdn'
BASE = {'s': 0, 'r': 2, 'g': 4, 'm': 5, 'p': 7, 'd': 9, 'n': 11}
HEADER = re.compile(r'^\s*1\s+2\s+3\s+4\s+5\s+6\s+7\s+8\s*$')
SWLINE = re.compile(r'^[\s;,srgmpdnSRGMPDN\-–|()]+$')


def text_of(pdf):
    r = pypdf.PdfReader(pdf)
    return '\n'.join(p.extract_text(extraction_mode='layout') for p in r.pages)


def items_of(chunk):
    """chunk like 'gpmm' or 'R,-' -> list of (sym, units, cluster_id)"""
    out = []
    for c in chunk:
        if c in '-–()': continue
        if c in UNITS: out.append([c, UNITS[c]])
        elif c.lower() in SW: out.append([c, 2 if c.isupper() else 1])
    return out


def beat_slots(beat_text):
    """-> 4 slots: swara letter (note start) or ',' (hold). Notes are placed in proportion to their
    written length, so beats written with more or fewer than 4 units still keep their order."""
    items = [it for ch in beat_text.split() for it in items_of(ch)]
    if not items: return None, 0
    total = sum(u for _, u in items)
    slots = [','] * 4
    pos = 0.0
    for sym, u in items:
        k = int(round(pos * 4 / total))
        if sym not in UNITS and k < 4 and slots[k] == ',':
            slots[k] = sym.lower()
        pos += u
    return slots, total


def syl_count(word):
    w = re.sub(r'\(.*?\)', '', word).lower()
    w = re.sub(r'[^a-z]', '', w)
    return len(re.findall(r'aa|ee|ii|oo|uu|ai|au|ou|[aeiou]', w))


def parse(text):
    lines = text.split('\n')
    rows, section, meaning = [], None, None
    i = 0
    while i < len(lines):
        l = lines[i]
        if l.strip().startswith('Sahityam:'):
            section = l.split(':', 1)[1].strip()
        if l.strip().startswith('Meaning:') and section:
            meaning = l.split(':', 1)[1].strip()
        if HEADER.match(l):
            cols = [m.start() for m in re.finditer(r'\d', l)]
            j = i + 1
            while j < len(lines):
                s = lines[j]
                if HEADER.match(s) or s.strip().startswith(('Sahityam:', '====')): break
                if s.strip() and SWLINE.match(s) and '|' in s:
                    sah = lines[j + 1] if j + 1 < len(lines) and lines[j + 1].strip() and not SWLINE.match(lines[j + 1]) and not HEADER.match(lines[j + 1]) else ''
                    rows.append({'sw': s, 'sah': sah, 'cols': cols, 'section': section, 'meaning': meaning})
                    j += 2 if sah else 1
                    continue
                j += 1
            i = j
            continue
        i += 1
    return rows


def beats_by_column(line, cols):
    """Assign characters of a row to 8 beats using the header digit columns."""
    edges = [0] + [(cols[k] + cols[k + 1]) // 2 + 1 for k in range(7)] + [10 ** 6]
    # header digits sit roughly at the start of each beat: use the start positions instead
    starts = [c - 2 for c in cols]
    beats = [''] * 8
    for m in re.finditer(r'\S+', line):
        x = m.start()
        k = max([b for b in range(8) if x >= starts[b]] or [0])
        beats[k] += ' ' + m.group()
    return beats


def split_beats(seg, n):
    for pat in (r'\s{3,}', r'\s{2,}'):
        g = [x for x in re.split(pat, seg.strip()) if x.strip()]
        if len(g) == n: return g
    # fall back: greedy by written units
    chunks = seg.split(); beats, cur, acc = [], [], 0
    for c in chunks:
        cur.append(c); acc += sum(u for _, u in items_of(c))
        if acc >= 4 and len(beats) < n - 1: beats.append(' '.join(cur)); cur, acc = [], 0
    if cur: beats.append(' '.join(cur))
    return beats if len(beats) == n else None


def convert_row(row):
    segs = [x for x in re.split(r'\|+', row['sw']) if x.strip()]
    plan = {3: (4, 2, 2), 2: (4, 4)}.get(len(segs))
    if not plan: return None, f'{len(segs)} bar segments'
    groups = []
    for seg, n in zip(segs, plan):
        g = split_beats(seg, n)
        if not g: return None, f'could not find {n} beats in "{seg.strip()}"'
        groups += g
    beats = []
    for g in groups:
        slots, t = beat_slots(g)
        if slots is None: return None, f'empty beat'
        beats.append(slots)
    # words per beat: same bar segments on the lyric row, by column of the swara beats
    starts, x = [], 0
    line = row['sw']
    for g in groups:
        k = line.find(g.strip().split()[0], x); starts.append(k); x = k + len(g.strip())
    words = [''] * 8
    for m in re.finditer(r'\S+', row['sah'] or ''):
        k = max([b for b in range(8) if m.start() >= starts[b] - 2] or [0])
        words[k] += ' ' + m.group()
    counts = [sum(syl_count(w) for w in b.split()) for b in words]
    latin = [b.split() for b in words]
    return {'beats': beats, 'counts': counts, 'latin': latin}, None


def octave_chain(beats, prev, first_oct=0):
    out, pitches = [], []
    for b in beats:
        tb = []
        for sym in b:
            if sym == ',': tb.append(','); continue
            c = BASE[sym]
            if prev is None: o = first_oct
            else:
                ok = [o for o in (-1, 0, 1) if -5 <= c + 12 * o <= 19]  # mandra Pa .. tara Pa
                o = min(ok or [0], key=lambda o: abs(c + 12 * o - prev))
            prev = c + 12 * o; pitches.append(prev)
            tb.append(sym + ("'" if o == 1 else '.' if o == -1 else ''))
        out.append(tb)
    return out, prev, pitches


STATE = {'prev': None}


def octave_tokens(beats):
    """Octave of each swara = nearest to the previous swara (carried across rows). For the very
    first note, pick the octave that keeps the opening phrase in the middle register."""
    if STATE['prev'] is None:
        best = None
        for fo in (0, -1, 1):
            out, last, ps = octave_chain(beats, None, fo)
            if not ps: continue
            med = sorted(ps)[len(ps) // 2]
            score = abs(med - 5) + (0 if all(-5 <= x <= 19 for x in ps) else 100)
            if best is None or score < best[0]: best = (score, out, last)
        if best is None: return [list(b) for b in beats]
        STATE['prev'] = best[2]
        return best[1]
    out, STATE['prev'], _ = octave_chain(beats, STATE['prev'])
    return out


TA_SIGN = 'ாிீுூெேைொோௌ்ௗ'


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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf'); ap.add_argument('out')
    ap.add_argument('--id', required=True); ap.add_argument('--raga', required=True)
    ap.add_argument('--title', required=True); ap.add_argument('--title-ta', required=True)
    ap.add_argument('--composer', default='Andal (Thiruppavai)')
    ap.add_argument('--source', required=True)
    ap.add_argument('--tamil', default='', help='Tamil lyrics, lines separated by /')
    ap.add_argument('--tempo', type=int, default=50)
    a = ap.parse_args()
    rows = parse(text_of(a.pdf))
    tamil_lines = [l.strip() for l in a.tamil.split('/') if l.strip()]
    tamil_all = [tamil_syllables(l) for l in tamil_lines]
    sections, problems, used_tamil = [], [], 0
    for n, row in enumerate(rows):
        conv, err = convert_row(row)
        if err: problems.append(f'row {n + 1}: {err}: {row["sw"].strip()}'); continue
        toks = octave_tokens(conv['beats'])
        # note onsets per beat
        onsets = [[k for k, t in enumerate(b) if t != ','] for b in toks]
        # the Tamil line for this section: the lyric line whose syllable count matches the
        # section's transliteration, searching from the expected position onwards
        total = sum(conv['counts'])
        ta = None
        if row['section'] and tamil_all:
            want = sum(syl_count(w) for w in row['section'].split())
            sec_no = len({r['section'] for r in rows[:n + 1] if r['section']}) - 1
            order = list(range(sec_no, len(tamil_all))) + list(range(0, min(sec_no, len(tamil_all))))
            cand = [q for q in order if len(tamil_all[q]) == want]
            if cand and total <= want: ta = tamil_all[cand[0]]
        sah = []
        k = 0
        latin_words = [w for b in conv['latin'] for w in b]
        for bi, b in enumerate(toks):
            cnt = conv['counts'][bi]
            cell = ['-'] * 4
            if cnt:
                if ta: sy = ta[k:k + cnt]; k += cnt
                else: sy = [re.sub(r'[()]', '', w) for w in conv['latin'][bi]]; cnt = len(sy)
                on = onsets[bi] or [0]
                for q, s in enumerate(sy):
                    pos = on[min(q, len(on) - 1)]
                    cell[pos] = s if cell[pos] == '-' else cell[pos] + s
            sah.append(cell)
        if ta: used_tamil += 1
        sw_str = ' '.join(' '.join(b) + (' |' if bi in (3, 5) else '') for bi, b in enumerate(toks)) + ' ||'
        sah_str = ' '.join(' '.join(c) + (' |' if bi in (3, 5) else '') for bi, c in enumerate(sah)) + ' ||'
        if not any(t != '-' for c in sah for t in c): sah_str = ''
        sec = row['section'] or 'Song'
        if not sections or sections[-1]['name'] != sec:
            sections.append({'name': sec, 'lines': []})
        line = {'swaram': sw_str}
        if sah_str: line['sahityam'] = sah_str
        if row['meaning'] and not sections[-1]['lines']: line['meaning'] = row['meaning']
        sections[-1]['lines'].append(line)
    # section names: number them for the app; keep transliteration as meaning prefix
    for k, s in enumerate(sections):
        s['lines'][0]['meaning'] = (s['name'] + (' — ' + s['lines'][0]['meaning'] if s['lines'][0].get('meaning') else ''))
        s['name'] = str(k + 1)
    song = {'id': a.id, 'type': 'song', 'title': a.title, 'titleTa': a.title_ta, 'composer': a.composer, 'language': 'Tamil',
            'raga': a.raga, 'tala': 'adi', 'nadai': 4, 'tempo': a.tempo,
            'source': a.source,
            'notes': 'Notation converted from Shivkumar Kalyanaraman\'s free class notes (shivkumar.org). Fast ornament clusters are simplified to their main notes and the octave of each swara is inferred from the melody, so listen to the class audio or a singer for the finer details.',
            'sections': sections}
    if problems or not sections:
        print(f'{a.id}: NOT written ({len(problems)} rows could not be converted)')
        for p in problems: print('  ', p)
        return
    json.dump(song, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{a.id}: {sum(len(s["lines"]) for s in sections)} lines, tamil words on {used_tamil}, problems {len(problems)}')
    for p in problems: print('  ', p)


if __name__ == '__main__':
    main()
