# MUSORA — Interactive Music Learning & Practice Studio

A guitar-first, installable, offline-friendly PWA (with piano, bass, drums, ukulele, lyre harp, violin and synth alongside) for playing virtual instruments, tuning, practising rhythm, reading sheet music with synced playback, jamming with backing tracks, learning theory and following starter courses. Everything runs locally in the browser; there is no account and no cloud sync.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + production build (dist/)
npm run preview      # serve the production build (service worker active)
npm test             # unit tests (theory, timing scoring, progress, parsers…)
```

> **Windows note:** run commands from a path with an upper-case drive letter (`D:\…`, not `d:\…`). Vitest loads two copies of itself when the drive-letter casing differs and reports `Cannot read properties of undefined (reading 'config')`.

Asset scripts (outputs are committed, re-run only to regenerate):

| Script | Output |
| --- | --- |
| `npm run fetch:samples` | `public/samples/piano/*.mp3` — Salamander Grand Piano subset (CC-BY 3.0) |
| `node scripts/fetch-guitar-samples.mjs` | `public/samples/guitar-nylon/*.mp3` — Univ. of Iowa MIS classical guitar via tonejs-instruments (CC-BY 3.0) |
| `npm run gen:tracks` | `public/audio/tracks/**` — original backing tracks + stems (see `public/audio/tracks/LICENSE.md`) |
| `npm run gen:icons` | `public/icons/*.png` — PWA icons rasterised from the logo |
| `node scripts/generate-sheet-samples.mjs` | `public/sheet/*` — sample MusicXML/MIDI scores |

## Feature overview

| Area | Route | Status |
| --- | --- | --- |
| Home | `/` | Next lesson, daily goal ring, streak, six guitar tools, practice list (once it has items) |
| Piano / keyboard | `/studio/piano` | 25/49/61/88 keys, mouse/multi-touch/computer keys (glissando, velocity by press position), octave shift, sustain (Space or latch), volume, 5 sounds, chord detection, record/playback/save |
| Guitar | `/studio/guitar` | 12–24 frets, 6 tunings, capo, note labels, chord mode with computed voicings + diagrams, strum/picking patterns at any BPM, chord sequences, scale overlay, recorder |
| Bass / Ukulele | `/studio/bass`, `/studio/ukulele` | 4/5-string bass and 4 ukulele tunings on the same fretboard engine (ukulele includes chord shapes & strumming) |
| Lyre harp | `/studio/lyre` | 7/10/16/19/21/24 strings, tuned to C or retuned to G, D, A, F, B♭, E♭; pluck, glissando, computer keys, rolled diatonic chords, damping, either string orientation, recorder. The same lyre setup drives the tuner and the sheet player |
| Violin | `/studio/violin` | Fretless fingerboard in 1st, 3rd, 5th or 7th position, bowed (real recordings, notes last while held) or plucked; finger numbers or note names for any scale, double stops, sliding, one computer-key row per string, recorder |
| Drum pads | `/studio/drums` | 12 synthesized pads (mouse/touch/keys), 4/8/16-step sequencer, swing, live recording with real micro-timing, quantize, presets, save/load |
| Synthesizer | `/studio/synth` | Polyphonic subtractive synth: waveform, unison/detune, cutoff, resonance, filter env, ADSR, octave, delay, 6 presets |
| Tuner | `/tuner` | Microphone pitch detection (McLeod/pitchy), chromatic + guitar/bass/ukulele/lyre/violin modes, presets, auto/manual string target, needle gauge, A4 calibration, sensitivity, reference tones, robust permission/device errors |
| Practice Lab | `/practice` | Metronome 30–300 BPM, 6 time signatures, 4 subdivisions, accents, count-in, 4 click sounds, tap tempo, speed trainer, practice timer; rhythm trainer with measured timing feedback and latency calibration |
| Sheet player | `/sheet` | MusicXML rendered by OpenSheetMusicDisplay behind a `SheetRenderer` interface; a separate MusicXML/MIDI → `PlaybackScore` model drives an audio-clock playback engine. Cursor + measure highlight + auto-scroll, tempo/speed 25–125 %, A–B bar loop, transpose (audio), count-in, metronome, Listen/Follow/Slow/Loop/**Wait-for-note** (real pitch check)/**Challenge** (real-time pitch + timing scoring with latency compensation), generated **sight-reading** drills (3 levels, new melody each time), left/right-hand parts, **falling-notes** view aligned to the keyboard (also linked from the Piano studio as “Play-along songs”), keyboard + TAB fretboard highlighting, a **lyre harp view** (shows how many notes have a string, finds the best tuning/transposition, and plays the notes your lyre lacks so Wait mode never gets stuck), a **violin view** (suggests string, finger and hand position for each note, offers an octave shift when notes are out of range), MusicXML import (`.musicxml`, `.xml`, compressed `.mxl`), MIDI import as a labelled piano roll. 7 MusicXML + 1 MIDI samples (public domain / original CC0) |
| Backing tracks | `/backing-tracks`, `/jam-studio` | 11 original loopable tracks (major & minor blues, lo-fi, rock, pop, jazz, funk, bossa, 3/4 folk, country, reggae) with exact BPM/key/chord metadata; 4 have real isolated stems (mixer with volume/mute/solo). Real waveform, seek, A/B loop, fades, speed 50–150 % & transpose (labelled granular mode), metronome + count-in on the track's beat grid, practice modes incl. tempo ramp and play-along chord display, favourites, history, playlists, queue, persistent mini player, explicit save-offline |
| Theory | `/theory/*` | Chord library, scale library, circle of fifths, progression generator (MIDI export), ear training |
| Learn | `/learn/*` | A winding **path** of lessons per course: units, locked and open lessons, a jump test to skip ahead, a checkpoint per unit. Lessons run full screen one step at a time with Check / Continue; missed questions return at the end, you can leave and resume, and the finish screen shows measured XP, first-try accuracy and time. **Review** brings questions back at growing intervals, mistakes first; finished lessons offer a no-hints challenge for a crown. Eight sample courses — Beginner & Intermediate Guitar (barre chords, 7th chords, pentatonic box, blues soloing), Beginner & Intermediate Piano (inversions/voice leading, left-hand patterns, ii–V–I, scale fingering), Music Theory Basics, Ukulele Starter, Bass Basics, Drum Basics — with verified interactive exercises (follow notes, listen & repeat, play the chord, timed rhythm taps), drum grooves on the kit, questions and stored results |
| Languages | Settings, first-run setup | English and Vietnamese for the whole app, including lessons. Follows the browser language until you choose one; changing it reloads the page |
| Progress / Settings | `/profile`, `/settings` | 7-day practice chart, daily quests, XP/levels/badges, practice calendar, export/import/reset data, theme, goal, calibration, storage persistence, install |

## Architecture

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the rules every feature follows. In short:

```
src/
  app/            router (lazy routes), layout (sidebar / bottom nav / mini player), providers (PWA update, errors, audio banner)
  components/     ui kit, feedback (toast, states), navigation, music (PianoKeyboard, Fretboard, ChordDiagram)
  features/       one folder per product area; pages are default exports
  services/
    audio/        AudioEngine singleton, LookaheadScheduler (worker-driven), instruments, Metronome, ClickVoice, NoteRecorder
    pitch/        PitchTracker (microphone → pitchy, gating, median + log-domain smoothing)
    notation/     SheetRenderer abstraction + MusicXML/MIDI → PlaybackScore
    backing-tracks/  player service (Web Audio), offline cache
    storage/      Dexie database (typed, versioned) + export/import
    practice/     practice-time tracker, derived progress/XP/badges
  i18n/           tr() helpers and the Vietnamese dictionary (English text is the key)
  stores/         global Zustand stores (settings, audio)
  utils/music/    pure, unit-tested theory: spelling, intervals, chords, scales, keys, tunings, fret voicing generator
  data/           courses, backing-track metadata
```

Key decisions:

- **One AudioContext** (Tone.js) owned by `audioEngine`; instruments route into one master bus with a limiter. Audio unlocks on the first user gesture. The app shell only talks to a Tone-free `audioBus`, so Tone.js loads on first use / first audio page (initial JS ≈ 154 KB gzipped).
- **Timing comes from the audio clock.** Everything rhythmic (metronome, sequencer, strumming, recorder playback, sheet playback, progressions, backing-track metronome) uses a look-ahead scheduler whose timer runs in a Web Worker so background tabs don't stall it. UI is synchronised with `Tone.Draw`/`requestAnimationFrame` reading the audio clock — never the other way round.
- **Real timbres without huge downloads:** the grand piano (2 MB), the nylon/classical guitar (2.2 MB) and the bowed violin (1.4 MB) use real recordings, precached for offline use. Steel-string/electric guitar, bass, ukulele, lyre and violin pizzicato use a Karplus–Strong physical model rendered once into buffers and played through a sampler (pitch-accurate fractional delay). Electric piano (FM), organ (additive), strings/synth (subtractive) and the drum kit are synthesized.
- **Correct theory:** notes are spelled by letter + accidental (`F# major` contains `E#`, `Eb minor` contains `Cb`). Chord fingerings are generated for any chord and tuning by a constraint search (≤ 4-fret span, playable fingering incl. barre detection).
- **Honest numbers:** practice time only accrues during real musical activity; XP and badges are derived from stored data; rhythm accuracy is measured from input timestamps mapped to the audio output clock (`getOutputTimestamp`) with optional per-device calibration.
- **Persistence:** Dexie/IndexedDB for sessions, lesson progress, review schedule, recordings, drum patterns, saved chords/progressions, practice list, ear-training & rhythm results, track favourites/history/playlists, achievements. `localStorage` holds only small UI preferences (mirrored into IndexedDB so backups include them).

## Accessibility

- Audited with axe-core on every main route in dark **and** light themes: **0 violations** (contrast, names, roles, heading order).
- Instruments are operable without a mouse: piano keys and fretboard positions are focusable buttons (Enter/Space play), computer-keyboard mappings, and screen-reader names such as “C4 (key A)” or “G3, fret 3, string 1”. Purely visual tokens (key hints, finger numbers, diagram text) are hidden from assistive tech.
- Light theme accents are darkened so coloured text meets WCAG AA (≥ 4.5:1); text on accent fills uses dedicated on-accent tokens.
- `prefers-reduced-motion` disables animations; modals trap focus and restore it on close.

## PWA & offline

- `vite-plugin-pwa` (Workbox `generateSW`) precaches the app shell, all route chunks, piano samples, sheet-music samples and icons. Fonts are cached at runtime.
- Backing-track audio is **not** precached. Use “Save offline” on a track to store it in its own Cache Storage bucket; the player reads from there first. Unsaved tracks show an unavailable state offline.
- A prompt appears when a new version is available (the running version keeps serving until you press Update); an offline banner shows when the network drops.
- The service worker claims the page on first install, so even a first-time visitor who goes offline can open pages they have not visited yet.
- Verified in a browser with the network cut: every main route, the sampled piano and guitar, saved backing tracks (play) and unsaved ones (clear message) all behave as described.
- Install from Settings → “Install” (Chromium) or the browser's “Add to Home Screen” (Safari/iOS). The service worker is only active in `npm run preview` / production builds.

## Supported browsers

Current Chrome/Edge, Firefox and Safari (desktop & mobile). Requirements: ES2022 and IndexedDB; sound needs the standard Web Audio API (`AudioContext`, Safari ≥ 14.1).

Tested in a real browser engine on **Chromium (Edge)** and **WebKit** (Safari's engine) — every route at desktop and 320 px, plus the main interactions. If Web Audio is unavailable (e.g. privacy-hardened browsers), the app degrades instead of failing: a banner explains it, instruments/metronome/sequencer/notation/theory keep their visual behaviour silently (the metronome falls back to the performance clock), and backing tracks say they need Web Audio. The tuner needs `getUserMedia` and a secure context (HTTPS or `localhost`). Install prompts are browser-specific. Very old Safari versions without `AudioContext.getOutputTimestamp` fall back to reported latency for rhythm scoring.

## Known limitations

- The nylon guitar and bowed violin are sampled; steel-string/electric guitar, bass, ukulele and lyre are physically modelled (no verifiably free-licensed multi-samples were found for them — see `public/samples/CREDITS.md`). Sampled instruments fall back to synthesis while loading or if the samples are unavailable.
- Chord fingerings are algorithmic suggestions (standard tuning shapes match the familiar open chords), not a curated chord book.
- The tuner is monophonic: pluck one string at a time.
- Lyre harp: string ranges are the common retail ones (some makers differ), only major-key tunings are offered, and there is no lyre course in the Academy yet. In the sheet player, transposing to fit a lyre changes the sound and the strings that light up, not the printed notes.
- Violin: notes snap to semitones (no quarter-tones or continuous slides), a bowed note ends after one 8-second stroke, and bowing direction is not modelled. Suggested fingerings are computed from the notes, not read from the score, and there is no violin course in the Academy yet. Cross tunings are available in the tuner only.
- Rhythm feedback accuracy depends on device input/output latency; calibrate on each device (especially Bluetooth audio).
- Time-stretch/transposition of backing tracks uses granular synthesis and has audible artefacts at extreme settings (labelled in the UI).
- No video content ships with the sample courses. The planned videos stay in the course data but are not shown in lessons. Exercise results (best, challenge best, fastest time, completions) and quiz scores are stored per lesson.
- The learning path has no leagues or friends: there are no accounts, so any leaderboard would be made up. It has no hearts either, by choice: mistakes never block practice.
- Sheet player: repeats, n-th endings and D.C./D.S./Segno/Coda/Fine navigation are expanded (the cursor follows each pass; after a D.C./D.S. repeats are not retaken and the last ending is played, per common convention). Grace notes play as quick ornaments just before the beat. Percussion staves are skipped, and transpose changes audio and Wait-mode targets but does not re-engrave the notation.
- Backing tracks are short (30–48 s) seamless loops; 7 of 11 are full-mix only and say so (no fake stem controls).
- No cloud sync or accounts by design; use Export/Import in Settings to move data between devices.

## Licenses of bundled content

- Piano samples: Salamander Grand Piano V3 by Alexander Holm, CC-BY 3.0 (via the Tone.js audio repository).
- Nylon guitar samples: University of Iowa Electronic Music Studios, *Musical Instrument Samples* (“may be … used for any projects, without restrictions”), edited by Nicholaus P. Brosowsky in *tonejs-instruments*, CC-BY 3.0. Full credits: `public/samples/CREDITS.md`.
- Backing tracks, drum grooves, exercises, lesson content and original sheet-music exercises: created for this project.
- Public-domain melodies used in lessons/sheet samples are credited in place (e.g. Beethoven's “Ode to Joy”).
