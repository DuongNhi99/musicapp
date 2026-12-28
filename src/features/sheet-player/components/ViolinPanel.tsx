import { memo, useMemo, useRef, type ReactNode } from 'react';
import { MoveVertical } from 'lucide-react';
import { ViolinFingerboard } from '@/components/music/ViolinFingerboard';
import type { KeyTone } from '@/components/music/PianoKeyboard';
import { Button } from '@/components/ui/Button';
import { Badge, Kbd } from '@/components/ui/display';
import { useViolinHold } from '@/hooks/useViolinHold';
import { midiToName } from '@/utils/music/notes';
import { onViolin, placeKey, placeMidi, placeNotes, placesInPosition, VIOLIN_POSITIONS } from '@/utils/music/violin';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

interface ViolinPanelProps {
  /** notes sounding or waited for */
  highlights: ReadonlyMap<number, KeyTone>;
  /** notes the user holds, from the fingerboard or the computer keys */
  pressed: ReadonlySet<number>;
  /** notes of the current Wait prompt already played */
  hits: readonly number[];
  baseMidi: number;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  /** notes of the user's part (or the whole piece) in the violin's range */
  playable: number;
  total: number;
  /** the user plays a part (Wait / Challenge / muted track) */
  hasUserPart: boolean;
  /** semitones (whole octaves) that would bring more notes into range; 0 = none */
  octaveShift: number;
  onShift: (semitones: number) => void;
  /** instrument switch */
  surfaceSwitch: ReactNode;
}

export const ViolinPanel = memo(function ViolinPanel({ highlights, pressed, hits, baseMidi, onNoteOn, onNoteOff, playable, total, hasUserPart, octaveShift, onShift, surfaceSwitch }: ViolinPanelProps) {
  const { press, release, active, activeKeys } = useViolinHold((m) => onNoteOn(m, 0.8), onNoteOff);

  // Suggested fingering for what is left to play here; the hand stays where it was during rests.
  const lastPosition = useRef(VIOLIN_POSITIONS[0]);
  const { position, marks, left } = useMemo(() => {
    const todo = [...highlights.keys()].filter((m) => onViolin(m) && !hits.includes(m));
    if (!todo.length) return { position: lastPosition.current, marks: undefined, left: 0 };
    // your own notes decide the fingering; the accompaniment is shown only when it is all there is
    const mine = todo.filter((m) => highlights.get(m) === 'green');
    const h = placeNotes(mine.length ? mine : todo);
    return { position: h.position, marks: new Map(h.places.map((p) => [placeKey(p.string, p.offset), highlights.get(placeMidi(p))!])), left: h.left.length };
  }, [highlights, hits]);
  lastPosition.current = position;

  /** notes held with the computer keys light up at their first place under the hand */
  const lit = useMemo(() => {
    const own = new Set(active.map(placeMidi));
    const s = new Set(activeKeys);
    pressed.forEach((m) => {
      const p = own.has(m) ? undefined : placesInPosition(m, position)[0];
      if (p) s.add(placeKey(p.string, p.offset));
    });
    return s;
  }, [active, activeKeys, pressed, position]);

  return (
    <section className="card p-3 sm:p-4" aria-label={tr('Violin')}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <Badge tone={position.id === '1' ? 'neutral' : 'amber'}>{tr('{label} position', { label: position.label })}</Badge>
        <span className="hidden items-center gap-1 desk:flex">
          {trx('Keys {A}–{K} from {note} · {Z}/{X} octave', { A: <Kbd>A</Kbd>, K: <Kbd>K</Kbd>, note: <span className="font-mono">{midiToName(baseMidi)}</span>, Z: <Kbd>Z</Kbd>, X: <Kbd>X</Kbd> })}
        </span>
        {surfaceSwitch}
      </div>
      <ViolinFingerboard position={position} marks={marks} active={lit} onPress={press} onRelease={release} rowHeight={42} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p role="status">
          {playable === total ? (
            tr('All {total} notes are in the violin’s range.', { total })
          ) : (
            <>
              {trx('{playable} notes are in the violin’s range.', { playable: <span className="font-semibold text-fg">
                {tr('{playable} of {total}', { playable, total })}
              </span> })}{hasUserPart && tr(' The app plays the others for you.')}
            </>
          )}
          {left > 0 && tr(' These notes don’t all fit under one hand — play them one after another.')}
        </p>
        {octaveShift !== 0 && (
          <Button size="sm" icon={<MoveVertical className="h-3.5 w-3.5" />} onClick={() => onShift(octaveShift)} title={tr("Same key, more notes within the violin's range")}>
            {octaveShift === 12 ? tr('Move up an octave') : octaveShift === -12 ? tr('Move down an octave') : octaveShift > 0 ? tr('Move up two octaves') : tr('Move down two octaves')}
          </Button>
        )}
      </div>
    </section>
  );
});
