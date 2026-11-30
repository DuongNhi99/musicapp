import { describe, expect, it } from 'vitest';
import { parseMusicXml, MusicXmlError } from './musicxml';
import { TempoMap, beatPosition, measureIndexAt, soundingAt } from './timeline';
import { parseXmlFallback } from './xml';

const wrap = (parts: string, partList = '<score-part id="P1"><part-name>Piano</part-name></score-part>') =>
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>Test &amp; Title</work-title></work>
<identification><creator type="composer">Tester</creator></identification>
<part-list>${partList}</part-list>${parts}</score-partwise>`;

const n = (step: string, oct: number, dur: number, extra = '') => `<note>${extra.includes('<chord/>') ? '<chord/>' : ''}<pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration>${extra.replace('<chord/>', '')}</note>`;
const rest = (dur: number, extra = '') => `<note><rest/><duration>${dur}</duration>${extra}</note>`;

describe('parseMusicXml', () => {
  it('reads metadata, divisions, durations, rests and measures', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1">
        <measure number="1"><attributes><divisions>2</divisions><key><fifths>-1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
          ${n('C', 4, 2)}${rest(2)}${n('E', 4, 1)}${n('F', 4, 1)}</measure>
        <measure number="2">${n('G', 4, 6)}</measure>
      </part>`),
    );
    expect(s.title).toBe('Test & Title');
    expect(s.composer).toBe('Tester');
    expect(s.measures.map((m) => [m.startBeat, m.lengthBeats])).toEqual([[0, 3], [3, 3]]);
    expect(s.measures[0].timeSig).toEqual([3, 4]);
    expect(s.measures[1].fifths).toBe(-1);
    expect(s.notes.map((x) => [x.midi, x.startBeat, x.durationBeats])).toEqual([
      [60, 0, 1],
      [64, 2, 0.5],
      [65, 2.5, 0.5],
      [67, 3, 3],
    ]);
    expect(s.totalBeats).toBe(6);
    expect(s.tempos).toEqual([{ beat: 0, bpm: 120 }]);
  });

  it('handles chords, alter, backup/forward, staves and voices', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1"><measure number="1">
        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
          <clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
        ${n('C', 5, 2, '<voice>1</voice><staff>1</staff>')}
        ${n('E', 5, 2, '<chord/><voice>1</voice><staff>1</staff>')}
        <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>2</duration><voice>1</voice><staff>1</staff></note>
        <backup><duration>4</duration></backup>
        <forward><duration>1</duration></forward>
        ${n('C', 3, 3, '<voice>5</voice><staff>2</staff>')}
      </measure></part>`),
    );
    expect(s.parts[0].isGrandStaff).toBe(true);
    expect(s.parts[0].staves.map((x) => x.clef)).toEqual(['G', 'F']);
    expect(s.notes.map((x) => [x.midi, x.startBeat, x.staff, x.voice])).toEqual([
      [72, 0, 1, '1'],
      [76, 0, 1, '1'],
      [48, 1, 2, '5'],
      [66, 2, 1, '1'],
    ]);
  });

  it('merges ties across barlines into one sounding note', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1">
        <measure number="1"><attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>
          ${n('D', 4, 4)}${n('G', 4, 4, '<tie type="start"/>')}</measure>
        <measure number="2">${n('G', 4, 2, '<tie type="stop"/><tie type="start"/>')}${n('G', 4, 2, '<tie type="stop"/>')}${n('A', 4, 4)}</measure>
      </part>`),
    );
    expect(s.notes.map((x) => [x.midi, x.startBeat, x.durationBeats, x.measureIndex])).toEqual([
      [62, 0, 1, 0],
      [67, 1, 2, 0],
      [69, 3, 1, 1],
    ]);
  });

  it('detects a pickup measure and reads tempo from <sound> and metronome marks', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1">
        <measure number="0" implicit="yes"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
          <direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>40</per-minute></metronome></direction-type></direction>
          ${n('G', 4, 1)}</measure>
        <measure number="1">${n('C', 5, 2)}<direction><direction-type><words>faster</words></direction-type><sound tempo="120"/></direction>${n('C', 5, 2)}</measure>
      </part>`),
    );
    expect(s.measures.map((m) => [m.number, m.startBeat, m.lengthBeats])).toEqual([['0', 0, 1], ['1', 1, 4]]);
    expect(s.tempos).toEqual([{ beat: 0, bpm: 80 }, { beat: 3, bpm: 120 }]);
  });

  it('reads chord symbols, dynamics, transpose and TAB (folding duplicate TAB staff notes)', () => {
    const tabNote = (step: string, oct: number, str: number, fret: number, staff: number) =>
      `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>2</duration><voice>1</voice><staff>${staff}</staff><notations><technical><string>${str}</string><fret>${fret}</fret></technical></notations></note>`;
    const s = parseMusicXml(
      wrap(
        `<part id="G"><measure number="1">
          <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
            <clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef><clef number="2"><sign>TAB</sign><line>5</line></clef>
            <staff-details number="2"><staff-lines>6</staff-lines>
              <staff-tuning line="1"><tuning-step>E</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>
              <staff-tuning line="6"><tuning-step>E</tuning-step><tuning-octave>4</tuning-octave></staff-tuning></staff-details></attributes>
          <harmony><root><root-step>B</root-step><root-alter>-1</root-alter></root><kind>major-seventh</kind><bass><bass-step>D</bass-step></bass></harmony>
          <direction><direction-type><dynamics><ff/></dynamics></direction-type></direction>
          <note><pitch><step>A</step><octave>2</octave></pitch><duration>2</duration><voice>1</voice><staff>1</staff></note>
          <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><staff>1</staff></note>
          <backup><duration>4</duration></backup>
          ${tabNote('A', 2, 5, 0, 2)}${tabNote('C', 4, 2, 1, 2)}
        </measure></part>
        <part id="Cl"><measure number="1"><attributes><divisions>1</divisions><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>${n('D', 5, 4)}</measure></part>`,
        '<score-part id="G"><part-name>Guitar</part-name></score-part><score-part id="Cl"><part-name>Clarinet in Bb</part-name><midi-instrument id="x"><midi-program>72</midi-program></midi-instrument></score-part>',
      ),
    );
    expect(s.parts.map((p) => p.name)).toEqual(['Guitar', 'Clarinet in Bb']);
    expect(s.parts[1].program).toBe(71);
    expect(s.parts[0].staves[1]).toMatchObject({ isTab: true, tuning: [40, 64] });
    expect(s.hasTab).toBe(true);
    const guitar = s.notes.filter((x) => x.part === 0);
    // TAB staff duplicates folded into the notation staff notes
    expect(guitar.map((x) => [x.midi, x.staff, x.tab])).toEqual([
      [45, 1, { string: 5, fret: 0 }],
      [60, 1, { string: 2, fret: 1 }],
    ]);
    expect(guitar[0].velocity).toBeGreaterThan(0.85);
    // Bb clarinet: written D5 sounds C5
    expect(s.notes.find((x) => x.part === 1)?.midi).toBe(72);
    expect(s.chords).toEqual([{ beat: 0, measureIndex: 0, text: 'B♭maj7/D' }]);
  });

  it('plays grace notes, expands repeats and reports friendly errors', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>
        <note><grace/><pitch><step>B</step><octave>4</octave></pitch><voice>1</voice></note>${n('C', 5, 4)}
        <barline location="right"><repeat direction="backward"/></barline></measure></part>`),
    );
    // grace B4 + C5, played twice because of the end repeat
    expect(s.notes.map((x) => x.midi)).toEqual([71, 72, 71, 72]);
    expect(s.measures.map((m) => m.writtenIndex)).toEqual([0, 0]);
    expect(s.totalBeats).toBe(8);
    expect(() => parseMusicXml('<score-timewise/>')).toThrow(MusicXmlError);
    expect(() => parseMusicXml('<html><body/></html>')).toThrow(/not a MusicXML/);
    expect(() => parseMusicXml('<score-partwise><part>')).toThrow(MusicXmlError);
  });
});

describe('timeline helpers', () => {
  it('converts beats ↔ seconds across tempo changes', () => {
    const tm = new TempoMap([{ beat: 0, bpm: 60 }, { beat: 4, bpm: 120 }]);
    expect(tm.beatToSec(4)).toBe(4);
    expect(tm.beatToSec(6)).toBe(5);
    expect(tm.secToBeat(5)).toBe(6);
    expect(tm.secToBeat(2)).toBe(2);
  });

  it('locates measures, beats and sounding notes', () => {
    const s = parseMusicXml(
      wrap(`<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>6</beats><beat-type>8</beat-type></time></attributes>${n('C', 4, 3)}</measure>
        <measure number="2">${n('D', 4, 1)}${n('E', 4, 2)}</measure></part>`),
    );
    expect(measureIndexAt(s.measures, 0)).toBe(0);
    expect(measureIndexAt(s.measures, 3)).toBe(1);
    expect(measureIndexAt(s.measures, 99)).toBe(1);
    const p = beatPosition(s, 4.6);
    expect(p).toMatchObject({ measureIndex: 1, beat: 2, beatsInMeasure: 2 }); // 6/8 clicks in dotted quarters
    expect(soundingAt(s.notes, 4.5).map((x) => x.midi)).toEqual([64]);
  });
});

describe('fallback XML parser', () => {
  it('parses attributes, entities, CDATA and self-closing tags', () => {
    const el = parseXmlFallback(`<?xml version="1.0"?><!-- c --><a x='1' y="&lt;2&gt;"><b/><c><![CDATA[<raw>]]></c><d>&#65;&amp;&#x42;</d></a>`);
    expect(el.tagName).toBe('a');
    expect(el.getAttribute('y')).toBe('<2>');
    expect(el.children).toHaveLength(3);
    expect(el.children[1].textContent).toBe('<raw>');
    expect(el.children[2].textContent).toBe('A&B');
    expect(() => parseXmlFallback('<a><b></a>')).toThrow();
  });
});
