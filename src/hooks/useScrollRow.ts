import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * For a horizontally scrolling row (class `scroll-row`): keeps the selected
 * item in view and marks the edges that hide more, so the row fades there.
 * The selected item is found by aria-current, aria-checked or aria-pressed.
 */
export function useScrollRow<T extends HTMLElement = HTMLDivElement>(selected?: unknown) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const row = ref.current;
    const item = row?.querySelector<HTMLElement>('[aria-current="page"], [aria-current="step"], [aria-checked="true"], [aria-pressed="true"]');
    if (!row || !item) return;
    const r = row.getBoundingClientRect();
    const i = item.getBoundingClientRect();
    // only the row scrolls, never the page
    row.scrollLeft += i.left + i.width / 2 - (r.left + r.width / 2);
  }, [selected]);

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const update = () => {
      row.toggleAttribute('data-more-left', row.scrollLeft > 4);
      row.toggleAttribute('data-more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(row);
    [...row.children].forEach((c) => ro.observe(c));
    return () => {
      row.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [selected]);

  return ref;
}
