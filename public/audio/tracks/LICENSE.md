# MUSORA demo backing tracks — license

All audio files in this folder (`public/audio/tracks/**`) are **original works**
created for MUSORA. They were composed and synthesised from scratch by
[`scripts/generate-backing-tracks.mjs`](../../../scripts/generate-backing-tracks.mjs):

- every chord progression, bass line, drum pattern and comping figure is written
  in that script;
- every sound is synthesised in plain JavaScript (sine/noise drum models,
  additive bass and piano, FM electric piano, tonewheel-style organ,
  Karplus–Strong plucked strings, distorted-saw power chords, detuned-saw pads,
  a Freeverb-style reverb);
- **no samples, loops, recordings or third-party audio** of any kind are used;
- MP3 encoding uses the LGPL `lamejs` encoder (the encoder's license does not
  apply to the audio it produces).

## License

**CC0 1.0 Universal (public-domain dedication).**
To the extent possible under law, the MUSORA authors have waived all copyright
and related or neighbouring rights to these audio files. You may copy, modify,
distribute and perform them, even for commercial purposes, without asking
permission. <https://creativecommons.org/publicdomain/zero/1.0/>

## Tracks

| id | title | genre | key | BPM | time | bars | audio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `front-porch-shuffle` | Front Porch Shuffle | Blues (12-bar shuffle) | A major | 90 | 4/4 | 12 | mix + 3 stems (drums, bass, organ) |
| `rainy-window-lofi` | Rainy Window | Lo-fi | C major | 80 | 4/4 | 16 | mix + 3 stems (drums + vinyl texture, bass, electric piano) |
| `highway-lights-rock` | Highway Lights | Rock | E major (mixolydian) | 120 | 4/4 | 16 | mix + 3 stems (drums, bass, rhythm guitar) |
| `sunday-drive-pop` | Sunday Drive | Pop (I–V–vi–IV) | G major | 100 | 4/4 | 16 | full mix only |
| `blue-room-jazz` | Blue Room ii–V–I | Jazz swing | B♭ major | 130 | 4/4 | 16 | full mix only |
| `pocket-change-funk` | Pocket Change | Funk | E minor (dorian) | 100 | 4/4 | 16 | full mix only |
| `low-tide-bossa` | Low Tide | Latin / bossa nova | D minor | 130 | 4/4 | 16 | full mix only |
| `meadow-waltz-acoustic` | Meadow Waltz | Folk waltz | D major | 96 | 3/4 | 16 | full mix only |

Metadata (tempo, key, time signature, chord timeline, downbeat, stem list) is
emitted by the same script into `src/data/backing-tracks/tracks.generated.ts`,
so it is exact by construction.

## Technical notes

- Mono, 44.1 kHz, constant 96 kbps MP3 (mix and stems).
- Each track is a seamless loop: the render tail (reverb, ringing notes) is
  folded back onto bar 1.
- Stems and mix of a track have identical length and alignment; the mix equals
  the sum of the stems before encoding.
- MP3 encoder delay (~1105 samples) is measured and compensated by the app at
  load time using the per-file `onsetSec` stored in the metadata.

To regenerate: `npm run gen:tracks` (≈ 2 minutes, no network needed).
