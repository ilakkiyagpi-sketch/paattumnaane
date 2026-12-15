# Sources

Collected December 2026. Lyrics/notation of public-domain composers may be stored in the repo; see SKILL.md rule 2.

## Notation and lessons
- karnatik.com — Beginner lessons: Sarali varisai (lesson1.shtml, 14 exercises), Janta varisai (lesson2.shtml, 12 exercises), raga and song database. https://karnatik.com/beginner.shtml
- NIOS Carnatic Music course 243 (Govt. of India open school), Book 1 — abhyasa ganam, theory. https://www.nios.ac.in/media/documents/Carnatic_Music_243/Carnatic%20Music%20Book1%20(Complete).pdf
- dhanyasy.org — Sri Gananatha (Malahari, Rupaka) notation from *Ganamrudha Bodhini* geetham 1. https://dhanyasy.org/go/2010/03/12/sree-gananatha-malahari-rupakam
- Shivkumar Kalyanaraman's Krithi archive (shivkumar.org) — notations of many kritis incl. Papanasam Sivan (check copyright before storing in repo).
- IIT Madras "A Karnatic Music Primer" (P. Sriram) — theory primer. https://ae.iitm.ac.in/~sriram/karpri.html
- Ganamrudha Bodhini / Ganamrutha Varna Malika (A. S. Panchapakesa Iyer) — standard beginner books.

## Lyrics (Tamil)
- Project Madurai — Thevaram, Thiruppugazh, Divya Prabandham, Bharathiyar texts (public domain).
- Tamil Virtual Academy (tamilvu.org) — Thirumurai, Prabandham.
- Hindupedia — Papanasam Sivan krithis with translation (lyrics; copyright until ~2033).

## Research behind scoring
- Serra et al., "Assessing the tuning of sung Indian classical music", ISMIR 2011 — Carnatic intonation tends towards just intonation.
- Plaja-Roglans et al., TISMIR 2023 — Carnatic vocal melody extraction; Saraga dataset (CC BY-NC-SA, research only — not bundled).
- de Cheveigné & Kawahara, "YIN, a fundamental frequency estimator for speech and music", JASA 2002 — the pitch algorithm used in `js/pitch.js`.

## Not used
- Commercial recordings (YouTube, Spotify) — copyrighted; the app synthesises its own guide voice and tanpura instead.


## Song notation used in the app (added 2026-12-15)
- shivkumar.org/music — free class notes by Shivkumar Kalyanaraman (Thiruppavai 1–30, Alaipayudhe, Thaye Yashoda, Yaro Ivar Yaro, many more) with class MP3s. Converted with `tools/convert_shivkumar.py` (Adi, 4 units per beat; lowercase 1, UPPERCASE 2; fast clusters simplified; octave inferred). The tala comes from the "Talam:" line (Adi, 2-kalai Adi, Rupakam, Misra Chapu, Khanda Chapu); chapu/rupakam rows are 2 units per beat and use half-unit slots so fast clusters keep every note. A song is included only if at most 2 irregular repeat (sangati) rows fail to fit, and those skips are stated in the song's notes. Thiruppavai 6 (different layout) and 22 (PDF missing on the site; its HTML loses columns) are not converted. #15 has no class MP3.
- Project Madurai (pmuni0005_02) — Tamil text of the Thiruppavai, used for the Tamil sahityam.
