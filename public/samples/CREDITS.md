# Instrument sample credits

## Piano — `piano/`
Salamander Grand Piano V3 by Alexander Holm, licensed **CC-BY 3.0**
(https://creativecommons.org/licenses/by/3.0/), via the Tone.js audio repository
(https://github.com/Tonejs/audio). Subset: one sample every minor third, A0–C8.

## Nylon (classical) guitar — `guitar-nylon/`
Recorded by the **University of Iowa Electronic Music Studios**, *Musical Instrument
Samples* (guitar: Raimundo 118, 2011) — https://theremin.music.uiowa.edu/MISguitar.html —
whose recordings "may be downloaded and used for any projects, without restrictions".
Edited (trimmed, normalised, pitch-corrected) by **Nicholaus P. Brosowsky** in
*tonejs-instruments* (https://github.com/nbrosowsky/tonejs-instruments), samples licensed
**CC-BY 3.0**. Subset: one sample every minor third, E2–D5. Fetched by
`scripts/fetch-guitar-samples.mjs`.

## Violin — `violin/`
The violin of *tonejs-instruments* by **Nicholaus P. Brosowsky**
(https://github.com/nbrosowsky/tonejs-instruments), samples licensed **CC-BY 3.0**. Its source
list gives "VSO2", i.e. *VSCO 2 Community Edition* by **Versilian Studios**
(https://versilian-studios.com/vsco-community/), released under **CC0**. Changes made here: 14 of
15 notes, trimmed to 8 s with fades, tuned to nominal pitch, levelled and re-encoded, by
`scripts/fetch-violin-samples.mjs`.

## Everything else
Steel-string/electric guitar, bass, ukulele, lyre harp and violin pizzicato are synthesized (Karplus–Strong physical
model); drums, organ, electric piano, strings and synth are synthesized in the browser.
No other third-party audio is bundled.
