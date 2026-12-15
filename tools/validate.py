"""Check every lesson/song in data/ against the notation rules.

- swaram and sahityam token counts match
- every avartanam (between '||') has tala beats x nadai aksharas
- raga and tala ids exist
Run:  python tools/validate.py      (exit code 1 on problems)
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TAMIL = [("ஸா", "s,"), ("சா", "s,"), ("ரீ", "r,"), ("கா", "g,"), ("மா", "m,"), ("பா", "p,"), ("தா", "d,"), ("நீ", "n,"),
         ("நி", "n"), ("ரி", "r"), ("ஸ", "s"), ("ச", "s"), ("க", "g"), ("ம", "m"), ("ப", "p"), ("த", "d")]


def count_aks(token):
    for ta, en in TAMIL:
        token = token.replace(ta, en)
    n = 0
    i = 0
    while i < len(token):
        c = token[i]
        if c == ",":
            n += 1
        elif c == ";":
            n += 2
        elif c in "-_":
            pass
        elif c == ".":
            pass
        elif c.lower() in "srgmpdn":
            n += 1
            while i + 1 < len(token) and token[i + 1] in "123'*.~":
                i += 1
        else:
            raise ValueError(f"bad token {token!r}")
        i += 1
    return n


def check_line(swaram, sahityam, per_avartanam):
    problems = []
    total, current, avs = 0, 0, []
    for tok in swaram.split():
        bars = len(re.search(r"\|*$", tok).group(0))
        core = tok.rstrip("|")
        if core:
            try:
                k = count_aks(core)
            except ValueError as e:
                problems.append(str(e))
                k = 0
            total += k
            current += k
        if bars == 2:
            avs.append(current)
            current = 0
    if current:
        avs.append(current)
    for a in avs:
        if a != per_avartanam:
            problems.append(f"avartanam of {a} aksharas (expected {per_avartanam})")
    if sahityam:
        syl = [t.rstrip("|") for t in sahityam.split() if t.strip("|")]
        if len(syl) != total:
            problems.append(f"{len(syl)} syllables vs {total} aksharas")
    return problems


def main():
    ragas = json.loads((ROOT / "data/ragas.json").read_text(encoding="utf-8"))
    raga_ids = {r["id"] for r in ragas["janya"]} | {f"mela-{n}" for n in range(1, 73)} | set(ragas["aliases"])
    talas = {t["id"]: t for t in json.loads((ROOT / "data/talas.json").read_text(encoding="utf-8"))["talas"]}
    items = []
    for f in (ROOT / "data/lessons").glob("*.json"):
        items += json.loads(f.read_text(encoding="utf-8"))["items"]
    idx = json.loads((ROOT / "data/songs/index.json").read_text(encoding="utf-8"))
    for sid in idx["songs"]:
        items.append(json.loads((ROOT / f"data/songs/{sid}.json").read_text(encoding="utf-8")))
    bad = 0
    for it in items:
        if it["raga"] not in raga_ids:
            print(f"{it['id']}: unknown raga {it['raga']}")
            bad += 1
        tala = talas.get(it["tala"])
        if not tala:
            print(f"{it['id']}: unknown tala {it['tala']}")
            bad += 1
            continue
        per = len(tala["beats"]) * it.get("nadai", 1)
        n = 0
        for sec in it["sections"]:
            for line in sec["lines"]:
                n += 1
                for p in check_line(line["swaram"], line.get("sahityam"), per):
                    print(f"{it['id']} line {n}: {p}")
                    bad += 1
    print(f"checked {len(items)} items, {bad} problem(s)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
