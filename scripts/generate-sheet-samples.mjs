// Generates the bundled Sheet Player samples in public/sheet/:
//   - uncompressed MusicXML (partwise 4.0) for original and public-domain pieces
//   - one Standard MIDI File, written with @tonejs/midi
// The music is authored below as compact note lists so durations, ties and
// TAB positions stay consistent. Run: node scripts/generate-sheet-samples.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import midiPkg from '@tonejs/midi';

const { Midi } = midiPkg;
const OUT = new URL('../public/sheet/', import.meta.url);
const DIV = 4; // divisions per quarter

const DURS = {
  w: { d: 16, type: 'whole', dots: 0 },
  'h.': { d: 12, type: 'half', dots: 1 },
  h: { d: 8, type: 'half', dots: 0 },
  'q.': { d: 6, type: 'quarter', dots: 1 },
  q: { d: 4, type: 'quarter', dots: 0 },
  '8.': { d: 3, type: 'eighth', dots: 1 },
  8: { d: 2, type: 'eighth', dots: 0 },
  16: { d: 1, type: '16th', dots: 0 },
};
const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KIND = { '': 'major', m: 'minor', 7: 'dominant', maj7: 'major-seventh', m7: 'minor-seventh', sus4: 'suspended-fourth', dim: 'diminished' };
const DYN_TAGS = new Set(['pp', 'p', 'mp', 'mf', 'f', 'ff']);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function parsePitch(p) {
  const m = /^([A-G])(#|b)?(\d)(?:@(\d)\/(\d+))?$/.exec(p);
  if (!m) throw new Error(`bad pitch ${p}`);
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octave = Number(m[3]);
  return {
    step: m[1],
    alter,
    octave,
    midi: (octave + 1) * 12 + STEP_PC[m[1]] + alter,
    tab: m[4] ? { string: Number(m[4]), fret: Number(m[5]) } : undefined,
  };
}

function parseHarmony(label) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(label);
  const kind = KIND[m[3]];
  if (!kind) throw new Error(`unknown chord kind ${label}`);
  const alter = m[2] === '#' ? '<root-alter>1</root-alter>' : m[2] === 'b' ? '<root-alter>-1</root-alter>' : '';
  return `<harmony print-frame="no"><root><root-step>${m[1]}</root-step>${alter}</root><kind>${kind}</kind></harmony>`;
}

/**
 * Render one staff's tokens of one measure. Returns { xml, dur, events }.
 * Tokens: `[Chord]` harmony · `!mf` dynamics · `T=100` tempo ·
 * `p1+p2:dur` notes/chord (`r:dur` rest, `~` suffix = tie to next).
 */
function renderStaff(tokens, staff, voice, ties, opts = {}) {
  let xml = '';
  let pos = 0;
  const events = [];
  for (const tok of tokens.split(/\s+/).filter(Boolean)) {
    if (tok.startsWith('[')) {
      xml += parseHarmony(tok.slice(1, -1));
      continue;
    }
    if (tok.startsWith('!')) {
      const d = tok.slice(1);
      if (!DYN_TAGS.has(d)) throw new Error(`bad dynamic ${d}`);
      xml += `<direction placement="below"><direction-type><dynamics><${d}/></dynamics></direction-type><staff>${staff}</staff></direction>`;
      continue;
    }
    if (tok.startsWith('T=')) {
      const bpm = Number(tok.slice(2));
      xml += `<direction placement="above"><direction-type><metronome parentheses="no"><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><staff>${staff}</staff><sound tempo="${bpm}"/></direction>`;
      continue;
    }
    const tieStart = tok.endsWith('~');
    const [pitchPart, durKey] = (tieStart ? tok.slice(0, -1) : tok).split(':');
    const dur = DURS[durKey];
    if (!dur) throw new Error(`bad duration in ${tok}`);
    const pitches = pitchPart === 'r' ? [null] : pitchPart.split('+').map(parsePitch);
    pitches.forEach((p, i) => {
      let body = i > 0 ? '<chord/>' : '';
      let notations = '';
      if (!p) {
        body += opts.measureRest ? '<rest measure="yes"/>' : '<rest/>';
      } else {
        body += `<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>`;
      }
      body += `<duration>${dur.d}</duration>`;
      const key = p ? `${staff}:${p.midi}` : '';
      const tieStop = p && ties.has(key);
      const tieTypes = [];
      if (tieStop) tieTypes.push('stop');
      if (p && tieStart) tieTypes.push('start');
      tieTypes.forEach((t) => (body += `<tie type="${t}"/>`));
      if (p) {
        if (tieStart) ties.add(key);
        else ties.delete(key);
      }
      body += `<voice>${voice}</voice><type>${dur.type}</type>${'<dot/>'.repeat(dur.dots)}`;
      if (opts.tab) body += '<stem>none</stem>';
      body += `<staff>${staff}</staff>`;
      const inner = [];
      tieTypes.forEach((t) => inner.push(`<tied type="${t}"/>`));
      if (p?.tab && opts.tab) inner.push(`<technical><string>${p.tab.string}</string><fret>${p.tab.fret}</fret></technical>`);
      if (inner.length) notations = `<notations>${inner.join('')}</notations>`;
      xml += `<note>${body}${notations}</note>`;
      if (p) events.push({ midi: p.midi, start: pos, dur: dur.d });
    });
    pos += dur.d;
  }
  return { xml, dur: pos, events };
}

/**
 * Build a partwise MusicXML document.
 * piece.parts: [{ id, name, program, staves: [{ clef, octaveChange?, tab?, tuning? }], measures: [[staff1Tokens, staff2Tokens?], ...] }]
 */
function buildMusicXml(piece) {
  const { title, composer, rights, fifths, time, parts } = piece;
  const measureLen = (time[0] * 4 * DIV) / time[1];
  let partList = '';
  let body = '';
  for (const part of parts) {
    partList += `<score-part id="${part.id}"><part-name>${esc(part.name)}</part-name><score-instrument id="${part.id}-I1"><instrument-name>${esc(part.name)}</instrument-name></score-instrument><midi-instrument id="${part.id}-I1"><midi-channel>1</midi-channel><midi-program>${part.program}</midi-program></midi-instrument></score-part>`;
    body += `<part id="${part.id}">`;
    const ties = new Set();
    part.measures.forEach((staffTokens, mi) => {
      body += `<measure number="${mi + 1}">`;
      // optional repeat section: piece.repeat = { from, to } (0-based measure indices)
      if (piece.repeat && mi === piece.repeat.from && mi > 0) body += `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>`;
      if (mi === 0) {
        body += `<attributes><divisions>${DIV}</divisions><key><fifths>${fifths}</fifths></key><time><beats>${time[0]}</beats><beat-type>${time[1]}</beat-type></time>`;
        if (part.staves.length > 1) body += `<staves>${part.staves.length}</staves>`;
        part.staves.forEach((s, si) => {
          const n = part.staves.length > 1 ? ` number="${si + 1}"` : '';
          if (s.tab) body += `<clef${n}><sign>TAB</sign><line>5</line></clef>`;
          else body += `<clef${n}><sign>${s.clef === 'F' ? 'F' : 'G'}</sign><line>${s.clef === 'F' ? 4 : 2}</line>${s.octaveChange ? `<clef-octave-change>${s.octaveChange}</clef-octave-change>` : ''}</clef>`;
        });
        part.staves.forEach((s, si) => {
          if (!s.tab) return;
          const n = part.staves.length > 1 ? ` number="${si + 1}"` : '';
          body += `<staff-details${n}><staff-lines>${s.tuning.length}</staff-lines>`;
          s.tuning.forEach((t, ti) => {
            const p = parsePitch(t);
            body += `<staff-tuning line="${ti + 1}"><tuning-step>${p.step}</tuning-step>${p.alter ? `<tuning-alter>${p.alter}</tuning-alter>` : ''}<tuning-octave>${p.octave}</tuning-octave></staff-tuning>`;
          });
          body += `</staff-details>`;
        });
        body += `</attributes>`;
      }
      staffTokens.forEach((tokens, si) => {
        const r = renderStaff(tokens, si + 1, String(si * 4 + 1), ties, { tab: part.staves[si].tab });
        if (r.dur !== measureLen) throw new Error(`${title}: part ${part.id} measure ${mi + 1} staff ${si + 1} has ${r.dur}/${measureLen} divisions`);
        body += r.xml;
        if (si < staffTokens.length - 1) body += `<backup><duration>${r.dur}</duration></backup>`;
      });
      const repeatEnd = piece.repeat && mi === piece.repeat.to;
      if (repeatEnd) body += `<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>`;
      else if (mi === part.measures.length - 1) body += `<barline location="right"><bar-style>light-heavy</bar-style></barline>`;
      body += `</measure>`;
    });
    body += `</part>`;
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${esc(title)}</work-title></work>
<identification><creator type="composer">${esc(composer)}</creator><rights>${esc(rights)}</rights><encoding><software>MUSORA sample generator</software></encoding></identification>
<part-list>${partList}</part-list>
${body.replace(/<measure /g, '\n<measure ')}
</score-partwise>
`;
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

const PIANO = [{ clef: 'G' }, { clef: 'F' }];

// 1. Ode to Joy — Ludwig van Beethoven (1824), public domain. Simple grand-staff arrangement, G major.
const odeToJoy = {
  file: 'ode-to-joy.musicxml',
  title: 'Ode to Joy',
  composer: 'Ludwig van Beethoven (arr. MUSORA)',
  rights: 'Melody public domain. Arrangement CC0 / public domain.',
  fifths: 1,
  time: [4, 4],
  parts: [
    {
      id: 'P1',
      name: 'Piano',
      program: 1,
      staves: PIANO,
      measures: [
        ['T=100 !mf [G] B4:q B4:q C5:q D5:q', 'G2+D3:w'],
        ['[D] D5:q C5:q B4:q A4:q', 'D3:h F#2:h'],
        ['[G] G4:q G4:q A4:q B4:q', 'G2:h B2:h'],
        ['[D] B4:q. A4:8 A4:h', 'D3:h D2:h'],
        ['!p [G] B4:q B4:q C5:q D5:q', 'G2+D3:w'],
        ['[D] D5:q C5:q B4:q A4:q', 'D3:h F#2:h'],
        ['[G] G4:q G4:q [Em] A4:q B4:q', 'G2:h E2:h'],
        ['[D] A4:q. G4:8 [G] G4:h', 'D2+A2:q r:q G2+D3:h'],
      ],
    },
  ],
};

// 2. Original treble-clef exercise in C major (ties, rests, dotted rhythms, eighths).
const cMajorSteps = {
  file: 'c-major-steps.musicxml',
  title: 'Stepping Stones in C',
  composer: 'MUSORA (original)',
  rights: 'Original work, CC0 / public domain.',
  fifths: 0,
  time: [4, 4],
  parts: [
    {
      id: 'P1',
      name: 'Treble',
      program: 1,
      staves: [{ clef: 'G' }],
      measures: [
        ['T=90 !mp [C] C4:q D4:q E4:q F4:q'],
        ['[G] G4:h E4:q r:q'],
        ['[F] F4:8 G4:8 A4:8 F4:8 [C] E4:h'],
        ['[G] D4:q. E4:8 D4:h~'],
        ['D4:q r:q [C] E4:q G4:q'],
        ['!mf [Am] A4:q C5:q [F] A4:q F4:q'],
        ['[G] G4:8 F4:8 E4:8 D4:8 [G7] F4:q D4:q'],
        ['[C] C4:w'],
      ],
    },
  ],
};

// Scarborough Fair — traditional English ballad, public domain. Lyre harp arrangement in D dorian:
// only notes of a 16-string lyre in standard C tuning (G3–A5, no accidentals).
const scarboroughFair = {
  file: 'scarborough-fair.musicxml',
  title: 'Scarborough Fair',
  composer: 'Traditional English (arr. MUSORA)',
  rights: 'Melody public domain. Arrangement CC0 / public domain.',
  fifths: 0,
  time: [3, 4],
  parts: [
    {
      id: 'P1',
      name: 'Lyre harp',
      program: 47, // MusicXML programs are 1-based: orchestral harp
      staves: [{ clef: 'G' }],
      measures: [
        ['T=96 !mp [Dm] A3+D4:h D4:q'],
        ['D4+A4:q A4:q A4:q'],
        ['[C] G3+E4:q. F4:8 E4:q'],
        ['[Dm] A3+D4:h.'],
        ['r:q A4:q C5:q'],
        ['[Dm] F4+D5:h C5:q'],
        ['[Am] C4+A4:q B4:q [G] G4:q'],
        ['[Dm] D4+F4+A4:h.'],
        ['r:h D5:q'],
        ['!mf [Dm] F4+D5:h D5:q'],
        ['[F] F4+C5:h A4:q'],
        ['[C] C4+G4:q F4:q E4:q'],
        ['[C] G3+C4:h.'],
        ['!mp [Dm] A3+D4:h A4:q'],
        ['[G] B3+G4:h F4:q'],
        ['[C] G3+E4:q D4:q C4:q'],
        ['[Dm] A3+D4:h.'],
      ],
    },
  ],
};

// Twinkle, Twinkle, Little Star ("Ah ! vous dirai-je, maman", c. 1761), public domain. Violin, A major:
// the A and E strings in 1st position.
const twinkleViolin = {
  file: 'twinkle-violin.musicxml',
  title: 'Twinkle, Twinkle, Little Star',
  composer: 'Traditional French (arr. MUSORA)',
  rights: 'Melody public domain. Arrangement CC0 / public domain.',
  fifths: 3,
  time: [4, 4],
  parts: [
    {
      id: 'P1',
      name: 'Violin',
      program: 41, // MusicXML programs are 1-based: violin
      staves: [{ clef: 'G' }],
      measures: [
        ['T=92 !mf [A] A4:q A4:q E5:q E5:q'],
        ['[D] F#5:q F#5:q [A] E5:h'],
        ['[D] D5:q D5:q [A] C#5:q C#5:q'],
        ['[E7] B4:q B4:q [A] A4:h'],
        ['!p [A] E5:q E5:q [D] D5:q D5:q'],
        ['[A] C#5:q C#5:q [E7] B4:h'],
        ['[A] E5:q E5:q [D] D5:q D5:q'],
        ['[A] C#5:q C#5:q [E7] B4:h'],
        ['!mf [A] A4:q A4:q E5:q E5:q'],
        ['[D] F#5:q F#5:q [A] E5:h'],
        ['[D] D5:q D5:q [A] C#5:q C#5:q'],
        ['[E7] B4:q B4:q [A] A4:h'],
      ],
    },
  ],
};

// 3. Minuet in G (BWV Anh. 114), Christian Petzold, public domain — opening 8 bars.
const minuetInG = {
  file: 'minuet-in-g.musicxml',
  title: 'Minuet in G (opening)',
  composer: 'Christian Petzold (formerly attr. J. S. Bach)',
  rights: 'Public domain. Engraving CC0.',
  fifths: 1,
  time: [3, 4],
  // the minuet's first section is repeated in the original
  repeat: { from: 0, to: 7 },
  parts: [
    {
      id: 'P1',
      name: 'Piano',
      program: 1,
      staves: PIANO,
      measures: [
        ['T=104 !mf [G] D5:q G4:8 A4:8 B4:8 C5:8', 'G3+B3+D4:h A3:q'],
        ['D5:q G4:q G4:q', 'B3:h.'],
        ['[C] E5:q C5:8 D5:8 E5:8 F#5:8', 'C4:h.'],
        ['[G] G5:q G4:q G4:q', 'B3:h.'],
        ['[Am] C5:q D5:8 C5:8 B4:8 A4:8', 'A3:h.'],
        ['[G] B4:q C5:8 B4:8 A4:8 G4:8', 'G3:h.'],
        ['[D] F#4:q G4:8 A4:8 B4:8 G4:8', 'D4:q B3:q G3:q'],
        ['[D7] A4:h.', 'D4:q D3:q C4:q'],
      ],
    },
  ],
};

// 4. Original bass-clef exercise in F major.
const bassWalk = {
  file: 'bass-clef-walk.musicxml',
  title: 'Low Road Walk',
  composer: 'MUSORA (original)',
  rights: 'Original work, CC0 / public domain.',
  fifths: -1,
  time: [4, 4],
  parts: [
    {
      id: 'P1',
      name: 'Bass clef',
      program: 33,
      staves: [{ clef: 'F' }],
      measures: [
        ['T=80 !mf [F] F2:q A2:q C3:q A2:q'],
        ['[Bb] Bb2:h D3:q r:q'],
        ['[C] C3:q. E2:8 G2:q C3:q'],
        ['[F] F2:h r:h'],
        ['[Dm] D3:q C3:q Bb2:q A2:q'],
        ['[Bb] Bb2:8 C3:8 D3:8 Bb2:8 [C7] C3:h'],
        ['[F] A2:q F2:q [C] G2:q E2:q'],
        ['[F] F2:w'],
      ],
    },
  ],
};

// 5. Original guitar arpeggio etude with standard notation + TAB.
const G = (s) => s; // readability marker for guitar tokens
const guitarEtude = {
  file: 'guitar-arpeggio-etude.musicxml',
  title: 'Arpeggio Etude in A minor',
  composer: 'MUSORA (original)',
  rights: 'Original work, CC0 / public domain.',
  fifths: 0,
  time: [4, 4],
  parts: [
    {
      id: 'P1',
      name: 'Guitar',
      program: 25,
      staves: [
        { clef: 'G', octaveChange: -1 },
        { tab: true, tuning: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      ],
      measures: [
        G('T=72 !mp [Am] A2@5/0:8 E3@4/2:8 A3@3/2:8 C4@2/1:8 E4@1/0:8 C4@2/1:8 A3@3/2:8 E3@4/2:8'),
        G('[C] C3@5/3:8 E3@4/2:8 G3@3/0:8 C4@2/1:8 E4@1/0:8 C4@2/1:8 G3@3/0:8 E3@4/2:8'),
        G('[G] G2@6/3:8 B2@5/2:8 D3@4/0:8 G3@3/0:8 B3@2/0:8 G3@3/0:8 D3@4/0:8 B2@5/2:8'),
        G('[Am] A2@5/0+E3@4/2+A3@3/2+C4@2/1+E4@1/0:w'),
      ].map((tokens) => [tokens, tokens.replace(/T=\d+ |!\w+ |\[\w+\] /g, '')]),
    },
  ],
};

// 6. MIDI: original 2-track chorale (melody + accompaniment), shown as a piano roll.
function buildMidi() {
  const midi = new Midi();
  midi.name = 'Evening Chorale';
  midi.header.setTempo(84);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4], measures: 0 });
  midi.header.keySignatures.push({ ticks: 0, key: 'C', scale: 'major' });
  midi.header.update();
  const ppq = midi.header.ppq;
  const q = (beats) => Math.round(beats * ppq);
  const melody = midi.addTrack();
  melody.name = 'Melody';
  melody.instrument.number = 0;
  const accomp = midi.addTrack();
  accomp.name = 'Accompaniment';
  accomp.instrument.number = 0;
  accomp.channel = 1;
  // [midi, startBeat, beats]
  const mel = [
    [67, 0, 1], [69, 1, 1], [67, 2, 1], [64, 3, 1],
    [65, 4, 2], [64, 6, 1], [62, 7, 1],
    [64, 8, 1], [67, 9, 1], [72, 10, 1.5], [71, 11.5, 0.5],
    [69, 12, 3], [67, 15, 1],
    [65, 16, 1], [64, 17, 1], [62, 18, 1], [65, 19, 1],
    [64, 20, 2], [62, 22, 2],
    [60, 24, 1], [62, 25, 1], [64, 26, 1], [62, 27, 1],
    [60, 28, 4],
  ];
  const chords = [
    [[48, 55, 64], 0], [[53, 57, 60], 4], [[48, 55, 64], 8], [[53, 57, 65], 12],
    [[50, 57, 62], 16], [[55, 59, 62], 20], [[53, 57, 60], 24], [[48, 55, 60], 28],
  ];
  mel.forEach(([n, s, d]) => melody.addNote({ midi: n, ticks: q(s), durationTicks: q(d) - 4, velocity: 0.75 }));
  chords.forEach(([notes, s]) => notes.forEach((n) => accomp.addNote({ midi: n, ticks: q(s), durationTicks: q(4) - 8, velocity: 0.5 })));
  return midi.toArray();
}

await mkdir(OUT, { recursive: true });
for (const piece of [odeToJoy, cMajorSteps, scarboroughFair, twinkleViolin, minuetInG, bassWalk, guitarEtude]) {
  await writeFile(new URL(piece.file, OUT), buildMusicXml(piece), 'utf8');
  console.log('wrote', piece.file);
}
await writeFile(new URL('evening-chorale.mid', OUT), buildMidi());
console.log('wrote evening-chorale.mid');
