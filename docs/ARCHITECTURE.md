# MUSORA architecture

## Layers

| Layer | Location | Rule |
| --- | --- | --- |
| Music theory (pure, tested) | `src/utils/music/` | No DOM, no audio. Letter-based spelling (`transposeName`, `scaleNotes`, `buildChord`). MIDI numbers are canonical pitch (C4 = 60). |
| Audio services | `src/services/audio/` | One `audioEngine` singleton (one AudioContext via Tone.js). Never `new AudioContext()` in features. |
| Other services | `src/services/{midi,notation,pitch,storage,practice,backing-tracks}` | Framework-free classes/functions. |
| State | `src/stores/` + feature-local Zustand stores | Global: `useSettings`, `useAudio`. Feature stores live in their feature folder. |
| Persistence | `src/services/storage/db.ts` (Dexie) | Typed tables, versioned schema. Add tables by bumping `version()` — never edit an existing version's schema. |
| UI kit | `src/components/{ui,feedback,navigation,music}` | Reuse before creating new primitives. |
| Features | `src/features/<feature>/` | Pages are default exports, lazily routed in `src/app/router/routes.tsx`. |

## Audio rules

- **Two layers.** `services/audio/audioBus.ts` is Tone-free: status, activity events, the live-instrument registry, mute intent, `gainToDb`, and `loadEngine()`. The app shell (layout, navigation, global stores, practice tracker) may import **only the bus**, which keeps Tone.js (~340 KB) out of the initial bundle. Feature pages import `audioEngine` from `AudioEngine.ts` directly; the engine attaches itself to the bus when its module loads.

- `audioEngine.start()` must run from a user gesture. `installAudioUnlock()` does it on the first pointer/key event; call `useAudio.getState().ensureStarted()` again in Play handlers.
- Instruments: `useInstrument(presetId)` (hook) or `createInstrument(presetId)` → `Instrument` with `noteOn(midi, vel, time?)`, `noteOff(midi, time?)`, `playNote(midi, dur, time?, vel?)`, `playChord(midis, dur, time?, vel?, spreadSec)`, `setSustain`, `setVolume(db)`, `releaseAll()`, `dispose()`. Presets: `grand-piano` (real samples), `electric-piano`, `organ`, `synth`, `strings`, `acoustic-guitar`, `electric-guitar`, `nylon-guitar`, `bass-guitar`, `ukulele`, `lyre`, `violin` (real samples), `violin-pizz`.
- Drums: `new DrumKit()` → `trigger(voiceId, velocity, time?)`. Metronome clicks: `new ClickVoice(sound)` → `click(time, 'accent'|'beat'|'sub')`.
- **Timing**: schedule on the audio clock. Use `LookaheadScheduler` (worker-driven, schedules a window ahead with `audioEngine.now()` times). Never use `setInterval`/`setTimeout` as the musical clock. Visual sync: `audioEngine.drawAt(time, cb)` or compare `audioEngine.now()` inside `requestAnimationFrame`.
- Diatonic instruments (lyre): the user's setup lives in `useLyre` (`stores/lyreStore.ts`), string layout in `utils/music/lyre.ts`. In the sheet player pass the available pitches as the engine's `playable` option — notes outside it are played by the app, never waited for or scored.
- Violin: strings, positions and fingerings live in `utils/music/violin.ts`; `useViolinHold` turns held places into notes (one per string, sustained until released).
- Live instruments are silenced on route change by `AppLayout` (`audioEngine.stopAll()`); features must also dispose their nodes on unmount.
- Backing-track playback intentionally persists across routes (mini player).

## Practice tracking

`usePracticeActivity(kind)` on a page declares the activity. Time only accrues while real musical activity occurs (every `Instrument` note calls `audioEngine.markActivity`; features with no notes — tuner, metronome, track playback — call `practiceTracker.markActivity()` while running). Never fake practice time or accuracy.

Answering a quiz question also counts as activity (`practiceTracker.markActivity()` in the lesson player); reading does not.

## Learning path and lessons

- `/learn` shows one course as a path (`features/academy/PathPage.tsx`). Which lessons are open is decided only by `path/buildPath.ts`: the lesson before it is done, it was already started, or a jump test reached it. Locks guide the learner on the path; a direct link to a lesson still opens it.
- Lessons, reviews, checkpoints and jump tests all run in `player/SessionPlayer.tsx` as a queue of steps. The queue logic is pure and lives in `session.ts`. Routes with `handle: { fullScreen: true }` hide the app navigation.
- Course files stay lists of blocks. `buildLessonSteps` groups them into screens, so a new course needs no UI code. Every lesson needs a quiz: reviews, checkpoints and jump tests draw on it. Group lessons with `units`.
- Results are measured: accuracy counts first attempts only, XP on the finish screen is the stored total now minus the total at the start, and a passed jump test opens lessons without marking them as done.
- `questionStats` holds the review schedule (`review.ts`). Its keys contain block and question positions, so reordering a lesson's quiz resets those questions.
- No hearts or lives: a mistake never stops or costs the learner anything. Accuracy is rewarded instead (answers in a row, perfect-lesson XP, which any replay can still earn).
- No leaderboards or friends: without accounts they would be fake data (see Honesty rules).

## Responsive layout (phones first)

- Write the phone layout first, then add `sm:`/`lg:`. Check 360 px (and 320 px) wide: nothing may scroll sideways except rows made for it, and the main action should be visible without scrolling.
- Sizes are tokens in `styles/index.css`. Text (`text-3xs` to `text-sm`) grows on narrow screens; controls (`h-tap-xs` to `h-tap-lg`, `text-field`) grow on touch screens. Use them instead of fixed sizes such as `h-8` or `text-[10px]`. `text-field` is 16 px on touch, which stops iOS from zooming into inputs.
- Variants: `short:` is a phone held sideways, `desk:` a mouse, so probably a keyboard (hooks `useIsShort`, `useHasKeyboard`). Show keyboard hints only with `desk:` or `<Kbd>`.
- Rows that scroll sideways use `scroll-row` with `useScrollRow(selected)`: the selected item stays in view and the edge fades where there is more.
- `cn` only joins classes; it does not resolve conflicts. Override with a variant (`max-sm:`), not with a second plain class.
- Fixed bars use `pt-safe`/`pb-safe`. Anything placed above them uses `--topbar`, `--bottomnav` and `--mini` (the mini player's height).

## Keyboard shortcuts

Use `useGlobalKeys({ onDown, onUp })` — it ignores typing in inputs, modifier combos, key repeat and open modals.

## Languages (English, Vietnamese)

- The English text is the key: `tr('Start tuner')`, `tr('{count} lessons', { count })`. Use `trn(one, other, n)` for plurals and `trx(key, { name: <b/> })` when a sentence contains elements. Never build a sentence from pieces: word order differs.
- Wrap every text a person can see or hear from a screen reader, including `aria-label`, `title` and `placeholder`. Then add the Vietnamese to `src/i18n/vi/ui.ts` (lessons: `courses.ts`, tracks: `tracks.ts`). `i18n.test.ts` fails when an entry is missing or its placeholders differ. It cannot see text that was never wrapped.
- When one English word needs two translations, add a context after `##`: `tr('Note##callout')`. English shows only the part before it.
- Values that are stored or compared (skill level, chord category, difficulty…) stay English in data. Translate them where they are shown: `tr(value)`, or `nameOf(id)` for instrument and activity ids.
- Course and track files are written in plain English; `localize()` translates their text properties when they load.
- `main.tsx` loads the dictionary before it imports the app, so `tr()` works in module-level constants. That is why changing the language reloads the page.
- Note letters and chord symbols are the same in both languages. File-parser details, console messages and track names inside exported MIDI stay English.
- To add a language: extend `Language`, `LANGUAGES`, `isLanguage`, `loadLanguage`, `locale` and `trn` in `src/i18n/index.ts`, then add its dictionary folder and test.

## Honesty rules

No fake data, fake waveform, fake stems, fake scores, fake sync. Placeholders must be visibly labelled. Sample content is tagged with `<SampleTag/>`.
