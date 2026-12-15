# Notation format used by the app

One **token = one akshara** (the smallest time unit). Tokens are separated by spaces.

## Swaram line

| Token | Meaning |
|---|---|
| `s r g m p d n` | Madhya (middle) sthayi swaras |
| `S` (capital, when the line also uses lowercase letters) | Tara (upper) Sa — karnatik.com style |
| `s'` `r'` `g'` … | Tara sthayi (apostrophe or `*` after the letter) |
| `.n` or `n.` | Mandra (lower) sthayi (dot before or after) |
| `,` | Karvai — hold the previous swara one more akshara |
| `;` | Two karvais |
| `r1` `g3` `m2` … | Explicit swarasthana (overrides the raga's default) |
| `~` after a swara (`g~`) | Sing with kampita gamaka (oscillation); scoring is more tolerant |
| `\|` `\|\|` | Tala division / end of avartanam — display only, not counted |
| `-` | Ignored (karnatik.com uses it only to show phrasing) |

Tamil letters are accepted as input too: `ஸ`/`ச`, `ரி`, `க`, `ம`, `ப`, `த`, `நி`, with the same `'`, `.`, `,` marks.

Variants (R1/R2…) normally come from the raga: the app looks the letter up in the arohanam when the melody is rising and in the avarohanam when it is falling (this handles Bhairavi D2/D1 etc.).

## Sahityam line

Same number of tokens as the swaram line (bars ignored). Each token is the syllable sung on that akshara; `-` means "continue the previous syllable / vowel".

```
swaram:   m p | d S S r' ||
sahityam: ஸ்ரீ - | க ண நா த ||
```

## Song / lesson JSON

```json
{
  "id": "sri-gananatha",
  "type": "geetham",            // varisai | geetham | swarajathi | varnam | kriti | song
  "title": "Sri Gananatha",
  "titleTa": "ஸ்ரீ கணநாத",
  "composer": "Purandara Dasa",
  "language": "Sanskrit",
  "raga": "malahari",          // id in data/ragas.json or "mela-15" style
  "tala": "rupaka",            // id in data/talas.json
  "nadai": 1,                  // aksharas per beat in 1st speed
  "tempo": 60,                 // suggested beats per minute
  "source": "dhanyasy.org — Ganamrudha Bodhini geetham 1",
  "notes": "Any disagreement between sources goes here.",
  "sections": [
    { "name": "Pallavi", "lines": [
      { "swaram": "m p | d S S r' ||  r' S | d p m p ||",
        "sahityam": "ஸ்ரீ - | க ண நா த ||  ஸின் து | - ர வர் ண ||",
        "meaning": "O Ganesha, lord of the ganas, red like sindhur" }
    ]}
  ]
}
```

A **line** is the unit taught at once (normally 1–2 avartanams). Keep lines short for a beginner.

## Reading a book photo in the app (js/ocr.js + js/ocrparse.js)

- OCR: Tesseract.js 5.1.1 (Tamil + English), loaded from cdn.jsdelivr.net on first use and cached by `sw.js` (`pn-ocr` cache) and Tesseract's IndexedDB, so later use is offline. The photo never leaves the phone.
- `ocrToNotation()` turns OCR text into the editor format: a row that is ≥ 80 % swara syllables is a swaram row; the next non-swara row is its sahityam.
  - Long forms ஸா/ரீ… → swara + `,`; consonant + pulli (ஸ் ம் ப்…) → tara swara (OCR reads the tara dot as a pulli); `]`, `।`, `!` → `|`; zero-width joiners are stripped.
  - Lyrics are split into singing syllables (a dead consonant joins the syllable before: கண்ணா → கண் ணா). If the syllable count equals the number of swaras, `-` is placed under each karvai automatically; if it equals the akshara count, the book's own `-` marks are kept; otherwise the syllables are left unaligned and the editor preview flags the mismatch.
  - Headings பல்லவி / அனுபல்லவி / சரணம் become `# Pallavi` etc.; raga and tala names in the text pre-select the raga/tala fields.
- OCR is never perfect: the learner must compare each line with the photo. Improvements belong in `ocrparse.js` (pure functions, testable in the browser console).

## Transcribing from a book (photo or typed)

1. Note raga, tala, composer, and how many swaras are written per beat (nadai).
2. Convert each swara to a token; dots above → `'`, dots below → `.`; a semicolon in Indian books = two karvais.
3. Long notes in books are often written `ஸா` / `ரீ` (long vowel) = swara + one karvai (`s ,`).
4. Split the sahityam into syllables under the swaras; use `-` where a syllable is stretched.
5. Run `python tools/validate.py`. Fix count mismatches before committing.
