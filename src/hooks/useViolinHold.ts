import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { placeKey, placeMidi, soundingPlaces, type ViolinPlace } from '@/utils/music/violin';

/** One pointer or key; it keeps its id while it slides to another place. */
export type HoldId = string;

/**
 * Turns held places into notes the way bowed strings behave: a note lasts as
 * long as it is held, each string gives one note (the highest finger), and
 * lifting that finger returns to the one below it.
 */
export function useViolinHold(onNoteOn: (midi: number) => void, onNoteOff: (midi: number) => void) {
  const held = useRef(new Map<HoldId, ViolinPlace>());
  const sounding = useRef<ReadonlySet<number>>(new Set());
  const [active, setActive] = useState<readonly ViolinPlace[]>([]);
  const cb = useRef({ onNoteOn, onNoteOff });
  cb.current = { onNoteOn, onNoteOff };

  const update = useCallback(() => {
    const places = soundingPlaces(held.current.values());
    const next = new Set(places.map(placeMidi));
    const prev = sounding.current;
    sounding.current = next;
    prev.forEach((n) => next.has(n) || cb.current.onNoteOff(n));
    next.forEach((n) => prev.has(n) || cb.current.onNoteOn(n));
    setActive(places);
  }, []);

  const press = useCallback(
    (id: HoldId, place: ViolinPlace) => {
      held.current.set(id, place);
      update();
    },
    [update],
  );
  const release = useCallback(
    (id: HoldId) => {
      if (held.current.delete(id)) update();
    },
    [update],
  );
  const releaseAll = useCallback(() => {
    if (!held.current.size) return;
    held.current.clear();
    update();
  }, [update]);

  // a bowed note never dies away by itself: let go when the key-up would be lost
  useEffect(() => {
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      releaseAll();
    };
  }, [releaseAll]);

  const activeKeys = useMemo(() => new Set(active.map((p) => placeKey(p.string, p.offset))), [active]);
  return { press, release, releaseAll, active, activeKeys };
}
