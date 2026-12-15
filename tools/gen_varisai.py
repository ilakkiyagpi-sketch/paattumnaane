"""Generate data/lessons/sarali.json and janta.json from karnatik.com notation.

Source: https://karnatik.com/lesson1.shtml and lesson2.shtml (Mayamalavagowla, Adi tala).
Two typos on the source page are corrected: sarali 3 row 3 and sarali 4 row 2
used lowercase 's' where tara Sa ('S') is meant.
Run:  python tools/gen_varisai.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

SARALI = """
s r g m | p d | n S || S n d p | m g | r s ||

s r s r | s r | g m || s r g m | p d | n S || S n S n | S n | d p || S n d p | m g | r s ||

s r g s | r g | s r || s r g m | p d | n S || S n d S | n d | S n || S n d p | m g | r s ||

s r g m | s r | g m || s r g m | p d | n S || S n d p | S n | d p || S n d p | m g | r s ||

s r g m | p , | s r || s r g m | p d | n S || S n d p | m , | S n || S n d p | m g | r s ||

s r g m | p d | s r || s r g m | p d | n S || S n d p | m g | S n || S n d p | m g | r s ||

s r g m | p d | n , || s r g m | p d | n S || S n d p | m g | r , || S n d p | m g | r s ||

s r g m | p m | g r || s r g m | p d | n S || S n d p | m p | d n || S n d p | m g | r s ||

s r g m | p m | d p || s r g m | p d | n S || S n d p | m p | g m || S n d p | m g | r s ||

s r g m | p , | g m || p , , , | p , | , , || g m p d | n d | p m || g m p g | m g | r s ||

S , n d | n , | d p || d , p m | p , | p , || g m p d | n d | p m || g m p g | m g | r s ||

S S n d | n n | d p || d d p m | p , | p , || g m p d | n d | p m || g m p g | m g | r s ||

s r g r | g , | g m || p m p , | d p | d , || m p d p | d n | d p || m p d p | m g | r s ||

s r g m | p , | p , || d d p , | m m | p , || d n S , | S n | d p || S n d p | m g | r s ||
"""

# Janta: the ascending/descending pattern is regular; written out exactly as on karnatik.com.
JANTA = """
s s r r | g g | m m || p p d d | n n | S S || S S n n | d d | p p || m m g g | r r | s s ||

s s r r | g g | m m || r r g g | m m | p p || g g m m | p p | d d || m m p p | d d | n n || p p d d | n n | S S || S S n n | d d | p p || n n d d | p p | m m || d d p p | m m | g g || p p m m | g g | r r || m m g g | r r | s s ||

s s r r | g g | r r || s s r r | g g | m m || r r g g | m m | g g || r r g g | m m | p p || g g m m | p p | m m || g g m m | p p | d d || m m p p | d d | p p || m m p p | d d | n n || p p d d | n n | d d || p p d d | n n | S S || S S n n | d d | n n || S S n n | d d | p p || n n d d | p p | d d || n n d d | p p | m m || d d p p | m m | p p || d d p p | m m | g g || p p m m | g g | m m || p p m m | g g | r r || m m g g | r r | g g || m m g g | r r | s s ||

s s r s | s r | s r || s s r r | g g | m m || r r g r | r g | r g || r r g g | m m | p p || g g m g | g m | g m || g g m m | p p | d d || m m p m | m p | m p || m m p p | d d | n n || p p d p | p d | p d || p p d d | n n | S S || S S n S | S n | S n || S S n n | d d | p p || n n d n | n d | n d || n n d d | p p | m m || d d p d | d p | d p || d d p p | m m | g g || p p m p | p m | p m || p p m m | g g | r r || m m g m | m g | m g || m m g g | r r | s s ||

s s r r | g s | r g || s s r r | g g | m m || r r g g | m r | g m || r r g g | m m | p p || g g m m | p g | m p || g g m m | p p | d d || m m p p | d m | p d || m m p p | d d | n n || p p d d | n p | d n || p p d d | n n | S S || S S n n | d S | n d || S S n n | d d | p p || n n d d | p n | d p || n n d d | p p | m m || d d p p | m d | p m || d d p p | m m | g g || p p m m | g p | m g || p p m m | g g | r r || m m g g | r m | g r || m m g g | r r | s s ||

s s , r | r , | g g || s s r r | g g | m m || r r , g | g , | m m || r r g g | m m | p p || g g , m | m , | p p || g g m m | p p | d d || m m , p | p , | d d || m m p p | d d | n n || p p , d | d , | n n || p p d d | n n | S S || S S , n | n , | d d || S S n n | d d | p p || n n , d | d , | p p || n n d d | p p | m m || d d , p | p , | m m || d d p p | m m | g g || p p , m | m , | g g || p p m m | g g | r r || m m , g | g , | r r || m m g g | r r | s s ||

s , s r | , r | g g || s s r r | g g | m m || r , r g | , g | m m || r r g g | m m | p p || g , g m | , m | p p || g g m m | p p | d d || m , m p | , p | d d || m m p p | d d | n n || p , p d | , d | n n || p p d d | n n | S S || S , S n | , n | d d || S S n n | d d | p p || n , n d | , d | p p || n n d d | p p | m m || d , d p | , p | m m || d d p p | m m | g g || p , p m | , m | g g || p p m m | g g | r r || m , m g | , g | r r || m m g g | r r | s s ||

s s s r | r r | g g || s s r r | g g | m m || r r r g | g g | m m || r r g g | m m | p p || g g g m | m m | p p || g g m m | p p | d d || m m m p | p p | d d || m m p p | d d | n n || p p p d | d d | n n || p p d d | n n | S S || S S S n | n n | d d || S S n n | d d | p p || n n n d | d d | p p || n n d d | p p | m m || d d d p | p p | m m || d d p p | m m | g g || p p p m | m m | g g || p p m m | g g | r r || m m m g | g g | r r || m m g g | r r | s s ||

s , r g | , s | r g || s s r r | g g | m m || r , g m | , r | g m || r r g g | m m | p p || g , m p | , g | m p || g g m m | p p | d d || m , p d | , m | p d || m m p p | d d | n n || p , d n | , p | d n || p p d d | n n | S S || S , n d | , S | n d || S S n n | d d | p p || n , d p | , n | d p || n n d d | p p | m m || d , p m | , d | p m || d d p p | m m | g g || p , m g | , p | m g || p p m m | g g | r r || m , g r | , m | g r || m m g g | r r | s s ||

s r , g | , s | r g || s s r r | g g | m m || r g , m | , r | g m || r r g g | m m | p p || g m , p | , g | m p || g g m m | p p | d d || m p , d | , m | p d || m m p p | d d | n n || p d , n | , p | d n || p p d d | n n | S S || S n , d | , S | n d || S S n n | d d | p p || n d , p | , n | d p || n n d d | p p | m m || d p , m | , d | p m || d d p p | m m | g g || p m , g | , p | m g || p p m m | g g | r r || m g , r | , m | g r || m m g g | r r | s s ||

s , r , | g s | r g || s s r r | g g | m m || r , g , | m r | g m || r r g g | m m | p p || g , m , | p g | m p || g g m m | p p | d d || m , p , | d m | p d || m m p p | d d | n n || p , d , | n p | d n || p p d d | n n | S S || S , n , | d S | n d || S S n n | d d | p p || n , d , | p n | d p || n n d d | p p | m m || d , p , | m d | p m || d d p p | m m | g g || p , m , | g p | m g || p p m m | g g | r r || m , g , | r m | g r || m m g g | r r | s s ||

s s m m | g g | r r || s s r r | g g | m m || r r p p | m m | g g || r r g g | m m | p p || g g d d | p p | m m || g g m m | p p | d d || m m n n | d d | p p || m m p p | d d | n n || p p S S | n n | d d || p p d d | n n | S S || S S p p | d d | n n || S S n n | d d | p p || n n m m | p p | d d || n n d d | p p | m m || d d g g | m m | p p || d d p p | m m | g g || p p r r | g g | m m || p p m m | g g | r r || m m s s | r r | g g || m m g g | r r | s s ||
"""


def split_rows(block):
    """Each exercise is separated by a blank line; rows end with '||'."""
    exercises = []
    for chunk in block.strip().split("\n\n"):
        text = " ".join(chunk.split())
        rows = [r.strip() + " ||" for r in text.split("||") if r.strip()]
        exercises.append(rows)
    return exercises


def build(kind, title, title_ta, block, source):
    items = []
    for i, rows in enumerate(split_rows(block), start=1):
        # Two avartanams per taught line keeps lines short but musical.
        lines = []
        for j in range(0, len(rows), 2):
            lines.append({"swaram": "  ".join(rows[j:j + 2])})
        items.append({
            "id": f"{kind}-{i}",
            "type": "varisai",
            "title": f"{title} {i}",
            "titleTa": f"{title_ta} {i}",
            "raga": "mela-15",
            "tala": "adi",
            "nadai": 1,
            "tempo": 60,
            "source": source,
            "sections": [{"name": "", "lines": lines}],
        })
    return items


def main():
    out = ROOT / "data" / "lessons"
    out.mkdir(parents=True, exist_ok=True)
    sarali = build("sarali", "Sarali Varisai", "ஸரளி வரிசை", SARALI,
                   "karnatik.com lesson 1 (corrected tara Sa typos in 3 and 4)")
    janta = build("janta", "Janta Varisai", "ஜண்டை வரிசை", JANTA, "karnatik.com lesson 2")
    assert len(sarali) == 14, len(sarali)
    assert len(janta) == 12, len(janta)
    (out / "sarali.json").write_text(json.dumps({"items": sarali}, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "janta.json").write_text(json.dumps({"items": janta}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", len(sarali), "sarali and", len(janta), "janta exercises")


if __name__ == "__main__":
    main()
