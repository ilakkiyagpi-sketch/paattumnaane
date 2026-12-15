# How the app judges singing (js/practice.js)

All pitch is converted to **cents relative to the learner's Sa** (1200·log2(f / Sa)).

1. **Pitch detection** — YIN on 2048-sample windows every ~25 ms, 70–1100 Hz, with a loudness gate so silence and the tanpura bleed are ignored.
2. **Per note** (one notation event = a swara plus its karvais):
   - skip the first part of the note (transition, max 120 ms),
   - *coverage* = share of frames with a detected pitch; < 30 % → "not sung",
   - *deviation* = median(sung − target) after folding whole-octave errors (reported separately as "octave"),
   - tolerance ±35 cents (±60 for `~` gamaka notes),
   - outcome: good / slightly sharp / slightly flat / wrong swara (reports the nearest swarasthana actually sung).
3. **Tala** — for every note change, the time the voice first settles (≥ 3 frames within ±50 cents) vs the scheduled akshara start, corrected for audio latency. Median lag > ¼ akshara → "rushing" or "dragging".
4. **Shruti** — median deviation of all near-correct notes; |drift| > 20 cents → "your whole line is sharp/flat: listen to the tanpura Sa again". Pitch wobble (standard deviation on long notes) > 30 cents → "steady the long notes".
5. **Line score** = 60 % pitch + 20 % tala + 20 % coverage. Pass ≥ 75.

Known limits: gamaka shapes are only judged loosely; pronunciation of the sahityam is not checked (offline speech recognition for sung Tamil is not reliable).
