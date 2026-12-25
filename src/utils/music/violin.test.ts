import { describe, expect, it } from 'vitest';
import { nameToMidi } from './notes';
import { fingering, fitToViolin, placeMidi, placeNotes, placesInPosition, positionOffsets, soundingPlaces, VIOLIN_HIGH, VIOLIN_LOW, VIOLIN_OPEN, VIOLIN_POSITIONS } from './violin';

const [first, third, fifth, seventh] = VIOLIN_POSITIONS;
const m = nameToMidi;
const placed = (...names: string[]) => placeNotes(names.map(m));

describe('violin', () => {
  it('is tuned in fifths from G3', () => {
    expect(VIOLIN_OPEN).toEqual([55, 62, 69, 76]);
  });

  it('knows the first-position fingers of a D major scale', () => {
    const fingers = ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5'].map((n) => {
      const [p] = placesInPosition(m(n), first);
      return `${p.string}${fingering(p.offset, first)!.label}`;
    });
    expect(fingers).toEqual(['10', '11', '1H2', '13', '20', '21', '2H2', '23']);
  });

  it('puts the 1st finger on the right note in the higher positions', () => {
    // on the D string: G in 3rd position, B in 5th, the octave D in 7th
    expect([third, fifth, seventh].map((p) => VIOLIN_OPEN[1] + p.first)).toEqual([m('G4'), m('B4'), m('D5')]);
    expect(fingering(third.first + 5, third)?.label).toBe('4');
    expect(fingering(7, first)?.label).toBe('4');
    expect(fingering(1, third)).toBeNull();
  });

  it('labels every offset it shows', () => {
    for (const p of VIOLIN_POSITIONS) for (const o of positionOffsets(p)) expect(fingering(o, p), `${p.label} +${o}`).not.toBeNull();
  });

  it('finds a place for every note from G3 to the top, shifting only when needed', () => {
    for (let n = VIOLIN_LOW; n <= VIOLIN_HIGH; n++) {
      const h = placeNotes([n]);
      expect(h.places.map(placeMidi), String(n)).toEqual([n]);
    }
    expect(placed('C6').position.id).toBe('1');
    expect(placed('D6').position.id).toBe('3');
    expect(placed('A3').places).toEqual([{ string: 0, offset: 2 }]);
    // open string rather than the 4th finger
    expect(placed('E5').places).toEqual([{ string: 3, offset: 0 }]);
  });

  it('puts double stops on two strings', () => {
    // both notes lie on the D string, so the lower one moves to the G string
    expect(placed('D4', 'F#4')).toMatchObject({ left: [], places: [{ string: 0, offset: 7 }, { string: 1, offset: 4 }] });
    expect(placed('G3', 'D4', 'B4', 'G5').left).toEqual([]);
  });

  it('reports notes that cannot sound together or are out of range', () => {
    expect(placed('G3', 'A3')).toMatchObject({ left: [expect.any(Number)] });
    expect(placed('C3').left).toEqual([m('C3')]);
    expect(placed('C4', 'D4', 'E4', 'F4', 'G4', 'A4').places.length).toBeLessThanOrEqual(4);
    expect(placeNotes([]).places).toEqual([]);
  });

  it('fits a piece by octaves and leaves a playable one alone', () => {
    expect(fitToViolin([m('A4'), m('C6')])).toEqual({ transpose: 0, playable: 2 });
    expect(fitToViolin([m('E3'), m('B3')])).toEqual({ transpose: 12, playable: 2 });
    // a transposition the user chose keeps its key
    expect(fitToViolin([m('E3'), m('B3')], 2)).toEqual({ transpose: 2, playable: 1 });
    expect(fitToViolin([m('E3'), m('B3')], -2)).toEqual({ transpose: 10, playable: 2 });
  });

  it('sounds the highest finger on each string', () => {
    expect(soundingPlaces([{ string: 1, offset: 0 }, { string: 1, offset: 4 }, { string: 2, offset: 0 }])).toEqual([
      { string: 1, offset: 4 },
      { string: 2, offset: 0 },
    ]);
  });
});
