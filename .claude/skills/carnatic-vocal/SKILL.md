---
name: carnatic-vocal
description: Knowledge base and working rules for the Paattum Naane Carnatic vocal learning app. Use when adding or fixing songs, varisai, ragas, talas, theory lessons or curriculum data in this repo, when transcribing a song from a book (swara notation + Tamil sahityam) into the app's notation format, when explaining Carnatic theory to the learner, or when changing how the app scores pitch, shruti and tala.
---

# Carnatic vocal (Paattum Naane)

The learner is an **absolute beginner**, learning **South Indian Carnatic vocal music on their own**, mostly on a **phone**, wants **swaras shown in Tamil**, and wants to sing as many **Tamil compositions** as possible. The app must stay **fully offline and free** (no API keys, no servers, no CDN at runtime). The one exception: the book-photo reader (OCR) downloads Tesseract.js once from cdn.jsdelivr.net on first use and is cached for offline use afterwards.

## What lives where

| Path | What |
|---|---|
| `data/ragas.json` | Janya + key melakarta ragas (arohanam / avarohanam with swarasthana variants, Tamil name). The app also generates all 72 melakartas in `js/music.js`. |
| `data/talas.json` | Talas with beat-by-beat hand actions (clap / finger / wave). |
| `data/lessons/*.json` | Abhyasa ganam: sarali varisai, janta varisai. |
| `data/songs/*.json` | Songs with full notation (taught line by line). |
| `data/catalog.json` | Tamil repertoire list (title, composer, raga, tala) **without** notation — the learner adds notation from their own books. |
| `data/theory.json` | Theory lessons with quiz questions. |
| `data/curriculum.json` | Order of the daily path. |
| `references/` (next to this file) | Theory, notation format, curriculum, sources, scoring rules. |

Read the reference that matches the task:

- Adding / transcribing a song or exercise → `references/notation-format.md` (mandatory: the parser is strict).
- Ragas, swarasthanas, talas, gamakas, terminology → `references/theory.md`.
- What to teach next, daily routine, beginner pacing → `references/curriculum.md`.
- Where the material came from, copyright status of composers → `references/sources.md`.
- Changing pitch / shruti / tala feedback → `references/scoring.md`.

## Non-negotiable rules

1. **Never invent a tune.** A raga + lyrics do not determine a melody. Only add a song's notation when it comes from a real source (the learner's book, a published notation, a cited website). If the learner asks for a song with no notation, add it to `catalog.json` and ask them for the notation (a photo of the book page is enough for a Claude session to transcribe it).
2. **Copyright.** The repo is public. Lyrics + notation of composers who died more than 60 years before the current year are public domain in India (Tyagaraja, Dikshitar, Shyama Sastri, Purandara Dasa, Arunachala Kavirayar, Gopalakrishna Bharathi, Oothukkadu Venkata Kavi, Muthu Thandavar, Marimutha Pillai, Bharathiyar (nationalised), Thevaram, Thiruppugazh, Divya Prabandham…). For later composers (Papanasam Sivan d.1973, Rajaji d.1972, Periyasami Thooran, Ambujam Krishna, etc.) keep notation in the learner's **local** "My songs" (browser storage / exported JSON), **not** in the repo. `catalog.json` may list them (title/raga/tala only). Never bundle commercial recordings.
3. **Notation is checked.** Every song/lesson line must parse: swara token count must equal sahityam token count, and each avartanam must equal the tala's akshara count × the song's nadai. Run `python tools/validate.py` after editing data.
4. **Tamil first.** Swaras display as ஸ ரி க ம ப த நி. Keep `titleTa` / Tamil sahityam in Tamil script; keep the English transliteration in `title`.
5. **Mark uncertainty.** If a source disagrees (e.g. Malahari avarohanam G2 vs G3), pick the standard textbook reading, and write the disagreement in the item's `notes` field so the learner can check against their book.
6. **Beginner tone.** Feedback and theory text must be short, plain, kind and specific ("ga was a little flat — lift it slightly"), never jargon without explanation.
