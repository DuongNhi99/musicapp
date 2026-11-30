import { describe, expect, it } from 'vitest';
import { performanceOrder, type MeasureFlow } from './repeats';
import { parseMusicXml } from './musicxml';

const order = (flow: MeasureFlow[]) => performanceOrder(flow).map((s) => s.measure);

describe('performanceOrder', () => {
  it('plays straight when there are no repeats', () => {
    expect(order([{}, {}, {}])).toEqual([0, 1, 2]);
  });
  it('repeats a section between |: and :|', () => {
    expect(order([{}, { repeatForward: true }, { repeatBackward: 2 }, {}])).toEqual([0, 1, 2, 1, 2, 3]);
  });
  it('repeats from the start when there is no forward repeat', () => {
    expect(order([{}, { repeatBackward: 2 }, {}])).toEqual([0, 1, 0, 1, 2]);
  });
  it('honours times="3"', () => {
    expect(order([{ repeatForward: true }, { repeatBackward: 3 }])).toEqual([0, 1, 0, 1, 0, 1]);
  });
  it('handles first and second endings', () => {
    // | 0 | 1 |[1. 2 :|[2. 3 | 4 |
    const flow: MeasureFlow[] = [{}, {}, { ending: [1], repeatBackward: 2 }, { ending: [2] }, {}];
    const steps = performanceOrder(flow);
    expect(steps.map((s) => s.measure)).toEqual([0, 1, 2, 0, 1, 3, 4]);
    expect(steps.map((s) => s.pass)).toEqual([1, 1, 1, 2, 2, 2, 1]);
  });
  it('handles two consecutive repeated sections', () => {
    const flow: MeasureFlow[] = [{ repeatForward: true }, { repeatBackward: 2 }, { repeatForward: true }, { repeatBackward: 2 }];
    expect(order(flow)).toEqual([0, 1, 0, 1, 2, 3, 2, 3]);
  });
  it('treats a later :| without |: as repeating from after the previous section', () => {
    const flow: MeasureFlow[] = [{ repeatBackward: 2 }, {}, { repeatBackward: 2 }];
    expect(order(flow)).toEqual([0, 0, 1, 2, 1, 2]);
  });
});

const note = (step: string, oct: number, dur: number, extra = '') => `<note>${extra}<pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration><voice>1</voice><type>quarter</type></note>`;
const bar = (n: number, body: string, left = '', right = '') =>
  `<measure number="${n}">${left}${n === 1 ? '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction>' : ''}${body}${right}</measure>`;

const XML = `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
${bar(1, note('C', 4, 1) + note('D', 4, 1))}
${bar(2, note('E', 4, 1) + note('F', 4, 1), '<barline location="left"><ending number="1" type="start"/></barline>', '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>')}
${bar(3, `<note><grace slash="yes"/><pitch><step>F</step><octave>4</octave></pitch><voice>1</voice><type>eighth</type></note>` + note('G', 4, 2), '<barline location="left"><ending number="2" type="start"/></barline>', '<barline location="right"><ending number="2" type="discontinue"/></barline>')}
</part></score-partwise>`;

describe('MusicXML repeats & grace notes', () => {
  const score = parseMusicXml(XML);
  it('unrolls first/second endings into performance order', () => {
    expect(score.measures.map((m) => m.writtenIndex)).toEqual([0, 1, 0, 2]);
    expect(score.measures.map((m) => m.pass)).toEqual([1, 1, 2, 2]);
    expect(score.measures.map((m) => m.startBeat)).toEqual([0, 2, 4, 6]);
    expect(score.totalBeats).toBe(8);
  });
  it('duplicates notes for each pass', () => {
    const pitches = score.notes.map((n) => n.midi);
    // C D E F | C D (graceF) G
    expect(pitches).toEqual([60, 62, 64, 65, 60, 62, 65, 67]);
  });
  it('plays a slashed grace note just before its principal note', () => {
    const grace = score.notes.find((n) => n.midi === 65 && n.durationBeats < 0.1)!;
    const principal = score.notes.find((n) => n.midi === 67)!;
    expect(principal.startBeat).toBe(6);
    expect(grace.startBeat).toBeCloseTo(6 - 0.0625, 6);
    expect(grace.durationBeats).toBeLessThan(0.07);
  });
  it('keeps the tempo map valid after unrolling', () => {
    expect(score.tempos[0]).toEqual({ beat: 0, bpm: 120 });
  });
});
