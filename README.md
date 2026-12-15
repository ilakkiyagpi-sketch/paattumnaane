# paattumnaane · பாட்டும் நானே

Music self-learning: a free, offline app for learning **Carnatic vocal music** on your own, step by step, from the very beginning.

**Open the app:** https://ilakkiyagpi-sketch.github.io/paattumnaane/

On your phone, open the link in Chrome, then use **⋮ → Add to Home screen**. After the first visit it works without internet. Use earphones while practising.

## What it does

- **Finds your shruti**: you sing three notes and it suggests your kattai (base Sa). A tanpura drone plays at that pitch.
- **Teaches line by line**: ▶ Listen to the guide voice, then 🎤 Sing. The app hears you through the microphone and shows:
  - **swara/pitch**: which swaras were in tune, slightly sharp or flat, or a wrong swara (and which swara you actually sang)
  - **shruti**: whether your whole line drifted above or below your Sa
  - **tala**: whether you came in late (dragging) or early (rushing) on new swaras
  - a pitch graph of your voice over the target swaras
- **Daily plan**: warm-up (hold Sa, Pa, upper Sa) → next lesson → a theory card with a quiz. It also tracks your streak and most frequent mistakes.
- **Curriculum**: Sarali Varisai 1–14 → Janta Varisai 1–12 (Mayamalavagowla, Adi tala) → geetham *Sri Gananatha* (Malahari, Rupaka) → Tamil songs.
- **Your own books**: in *Songs → Add a song from my book*, **take a photo of the notation page**. The app reads the Tamil swaras and lyrics on the phone (OCR) and fills in the notation, raga and tala for you to check and correct. You can also type the notation. Any raga works (all 72 melakartas plus about 40 janya ragas), and the app teaches the song the same way. The photo reader downloads about 15 MB the first time; after that it works offline.
- **Songs ready to learn**: 28 of the 30 Thiruppavai pasurams (all except 6 and 22) in Adi, Rupakam, Misra Chapu and Khanda Chapu tala, Alaipayuthe, Thaye Yashoda and Yaro ivar yaro, converted from Shivkumar Kalyanaraman's free class notes (shivkumar.org; fast ornaments simplified, octaves inferred), each with a link to the teacher's class recording and concert versions. Lyrics for the Thiruppavai are in Tamil (Project Madurai).
- **Find raga & swaras from a recording**: Songs → 🎧. The phone listens to a song file and estimates its Sa, the raga, the swaras of the melody and the speed, then can turn it into a lesson. It is an estimate, best with a clear solo voice.
- **Text size**: Settings → Text size (Small / Normal / Large / Extra large).
- **Theory**: 13 short lessons, a raga explorer where you can hear any scale, and talas with hand actions.
- Swaras are shown in Tamil (ஸ ரி க ம ப த நி). Upper and lower octave notes are marked with a coloured dot.

Everything runs on the phone, with no account and no uploads. Your progress and songs are stored in the browser; use **Settings → Save backup** now and then.

## Limits

- The app cannot replace a teacher. Gamakas are judged only loosely, and pronunciation of the lyrics is not checked.
- Songs need **real notation** from a book or teacher. A raga name alone does not give the tune.

## For developers / Claude sessions

- Plain HTML + JavaScript, with no build step and no dependencies. Run locally: `python -m http.server 8765`, then open http://localhost:8765
- `.claude/skills/carnatic-vocal/` is the **skill file**: the Carnatic knowledge base, notation format, curriculum, sources and scoring rules. Read it before changing data.
- `data/`: ragas, talas, lessons, songs, theory, curriculum, Tamil song catalogue.
- `python tools/validate.py`: checks every song and lesson (token counts, avartanam lengths, raga/tala ids).
- `python tools/gen_varisai.py`: regenerates the varisai lessons.

Sources and copyright notes: `.claude/skills/carnatic-vocal/references/sources.md`.
