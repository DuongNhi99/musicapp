import type { OpenSheetMusicDisplay, Cursor, CursorType, IOSMDOptions } from 'opensheetmusicdisplay';
import type { MeasureBox, MeasureHighlight, SheetRenderer } from './SheetRenderer';

/** OSMD lays out in "units"; 1 unit = 10 px at zoom 1. */
const UNIT_PX = 10;
const EPS = 1e-6;

/**
 * OpenSheetMusicDisplay (1.9.x) implementation of SheetRenderer.
 * - Loads lazily (OSMD is a large dependency, only fetched for MusicXML).
 * - Re-renders on host width changes (ResizeObserver, debounced).
 * - Draws its own measure highlight / loop overlay from OSMD's measure geometry.
 */
export class OsmdRenderer implements SheetRenderer {
  private osmd?: OpenSheetMusicDisplay;
  private overlay: HTMLDivElement;
  private currentEl: HTMLDivElement;
  private loopEl: HTMLDivElement;
  private boxes: MeasureBox[] = [];
  private listeners = new Set<() => void>();
  private ro?: ResizeObserver;
  private lastWidth = 0;
  private resizeTimer?: number;
  private _zoom: number;
  private highlight: MeasureHighlight = {};
  private cursorVisible = true;
  private disposed = false;
  /** beat of the cursor's current entry and of the next one (for cheap no-op checks) */
  private curTs = -1;
  private nextTs = -1;
  private lastTarget = 0;

  constructor(
    private readonly host: HTMLElement,
    opts: { zoom?: number } = {},
  ) {
    this._zoom = opts.zoom ?? 1;
    host.style.position = 'relative';
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1;';
    this.loopEl = document.createElement('div');
    this.currentEl = document.createElement('div');
    this.overlay.append(this.loopEl, this.currentEl);
  }

  get zoom() {
    return this._zoom;
  }

  async load(musicXml: string): Promise<void> {
    const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay');
    if (this.disposed) return;
    if (!this.osmd) {
      const options: IOSMDOptions = {
        autoResize: false,
        backend: 'svg',
        drawTitle: true,
        drawSubtitle: true,
        drawComposer: true,
        drawCredits: false,
        drawPartNames: true,
        followCursor: false,
        autoGenerateMultipleRestMeasuresFromRestMeasures: false,
        pageBackgroundColor: '#FFFFFF',
        cursorsOptions: [{ type: 0 as CursorType, color: '#f59e0b', alpha: 0.45, follow: false }],
      };
      this.osmd = new OpenSheetMusicDisplay(this.host, options);
      this.osmd.setLogLevel('error');
    }
    await this.osmd.load(musicXml);
    if (this.disposed) return;
    this.osmd.Zoom = this._zoom;
    this.render();
    this.observeResize();
  }

  render(): void {
    const osmd = this.osmd;
    if (!osmd || this.disposed) return;
    osmd.render();
    // OSMD rebuilds its DOM on render: re-attach our overlay on top.
    this.host.appendChild(this.overlay);
    this.computeBoxes();
    const cursor = this.cursor;
    if (cursor) {
      cursor.show();
      this.curTs = -1;
      this.nextTs = -1;
      this.moveCursor(this.lastTarget, true);
      this.fixCursorSize(cursor);
      if (!this.cursorVisible) cursor.hide();
    }
    // the cursor is a decorative <img>: give it an empty alt so screen readers skip it
    this.host.querySelectorAll<HTMLImageElement>('img[id^="cursorImg"]').forEach((img) => {
      img.alt = '';
      img.setAttribute('aria-hidden', 'true');
    });
    this.paintHighlight();
    this.listeners.forEach((l) => l());
  }

  setZoom(zoom: number): void {
    this._zoom = Math.max(0.4, Math.min(2, zoom));
    if (!this.osmd) return;
    this.osmd.Zoom = this._zoom;
    this.render();
  }

  setCursorToBeat(beat: number): void {
    this.lastTarget = beat;
    this.moveCursor(beat, false);
  }

  setCursorVisible(visible: boolean): void {
    this.cursorVisible = visible;
    const c = this.cursor;
    if (!c) return;
    if (visible) {
      c.show();
      this.curTs = -1;
      this.moveCursor(this.lastTarget, true);
      this.fixCursorSize(c);
    } else c.hide();
  }

  setHighlight(h: MeasureHighlight): void {
    if (h.current === this.highlight.current && h.loop?.from === this.highlight.loop?.from && h.loop?.to === this.highlight.loop?.to) return;
    this.highlight = { current: h.current, loop: h.loop ? { ...h.loop } : null };
    this.paintHighlight();
  }

  getMeasureBox(measureIndex: number): MeasureBox | undefined {
    return this.boxes[measureIndex];
  }

  measureAtPoint(x: number, y: number): number | null {
    for (const b of this.boxes) {
      if (b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return b.measureIndex;
    }
    return null;
  }

  onRendered(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ro?.disconnect();
    window.clearTimeout(this.resizeTimer);
    try {
      this.cursor?.Dispose();
    } catch {
      /* ignore */
    }
    try {
      this.osmd?.clear();
    } catch {
      /* ignore */
    }
    this.overlay.remove();
    this.listeners.clear();
    this.osmd = undefined;
    this.host.innerHTML = '';
  }

  /* ---------------- internals ---------------- */

  private get cursor(): Cursor | undefined {
    try {
      return this.osmd?.cursor ?? undefined;
    } catch {
      return undefined;
    }
  }

  private observeResize() {
    if (this.ro || typeof ResizeObserver === 'undefined') return;
    this.lastWidth = this.host.clientWidth;
    this.ro = new ResizeObserver(() => {
      const w = this.host.clientWidth;
      if (Math.abs(w - this.lastWidth) < 8) return;
      this.lastWidth = w;
      window.clearTimeout(this.resizeTimer);
      // debounce layout work (UI only — not musical timing)
      this.resizeTimer = window.setTimeout(() => this.render(), 180);
    });
    this.ro.observe(this.host);
  }

  /** Walk the OSMD iterator to the last voice entry at or before `beat`. */
  private moveCursor(beat: number, force: boolean) {
    const cursor = this.cursor;
    if (!cursor?.iterator) return;
    if (!force && this.curTs >= 0 && beat + EPS >= this.curTs && (this.nextTs < 0 || beat + EPS < this.nextTs)) return;
    if (force || cursor.iterator.currentTimeStamp.RealValue * 4 > beat + EPS || cursor.iterator.EndReached) {
      cursor.reset(); // replaces cursor.iterator
    }
    const it = cursor.iterator;
    const ts = () => it.currentTimeStamp.RealValue * 4;
    let guard = 0;
    let moved = false;
    let prev = ts();
    let next = -1;
    while (!it.EndReached && ts() <= beat + EPS && guard++ < 20000) {
      prev = ts();
      it.moveToNext();
      moved = true;
      const now = ts();
      if (now < prev - EPS) break; // repeat jump: notation repeats are not expanded in playback
    }
    if (moved) {
      next = it.EndReached ? -1 : ts();
      it.moveToPrevious();
    } else {
      next = ts() > beat + EPS ? ts() : -1;
    }
    this.curTs = moved ? ts() : Math.min(ts(), beat);
    this.nextTs = next;
    if (this.cursorVisible) {
      try {
        cursor.update();
        this.fixCursorSize(cursor);
      } catch {
        /* cursor update can fail on exotic layouts; highlight still works */
      }
    }
  }

  /**
   * OSMD sizes its cursor <img> through the height/width attributes, but CSS
   * resets such as Tailwind preflight (`img { height: auto }`) override them
   * and squash the cursor to its 1px source image. Pin the size inline.
   */
  private fixCursorSize(cursor: Cursor) {
    const el = cursor.cursorElement;
    if (!el) return;
    // the IDL getters return the *rendered* size; OSMD writes the wanted size into the attributes
    const h = Number(el.getAttribute('height'));
    const w = Number(el.getAttribute('width'));
    if (h > 0) el.style.height = `${h}px`;
    if (w > 0) el.style.width = `${w}px`;
    el.style.maxWidth = 'none';
    el.style.pointerEvents = 'none';
  }

  private computeBoxes() {
    const osmd = this.osmd;
    this.boxes = [];
    if (!osmd) return;
    const svg = this.host.querySelector('svg');
    const hostRect = this.host.getBoundingClientRect();
    const svgRect = svg?.getBoundingClientRect();
    const ox = svgRect ? svgRect.left - hostRect.left : 0;
    const oy = svgRect ? svgRect.top - hostRect.top : 0;
    const k = UNIT_PX * this._zoom;
    const list = osmd.GraphicSheet?.MeasureList ?? [];
    list.forEach((staves, mi) => {
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const gm of staves ?? []) {
        const ps = gm?.PositionAndShape;
        if (!ps) continue;
        const ax = ps.AbsolutePosition.x;
        const ay = ps.AbsolutePosition.y;
        x0 = Math.min(x0, ax + Math.min(0, ps.BorderLeft));
        x1 = Math.max(x1, ax + Math.max(ps.Size.width, ps.BorderRight));
        y0 = Math.min(y0, ay - 1);
        y1 = Math.max(y1, ay + 5);
      }
      if (!Number.isFinite(x0)) return;
      this.boxes[mi] = { measureIndex: mi, x: ox + x0 * k, y: oy + y0 * k, width: (x1 - x0) * k, height: (y1 - y0) * k };
    });
  }

  private paintHighlight() {
    const place = (el: HTMLDivElement, b: MeasureBox | undefined, css: string) => {
      if (!b) {
        el.style.display = 'none';
        return;
      }
      el.style.cssText = `position:absolute;display:block;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;border-radius:6px;${css}`;
    };
    const cur = this.highlight.current;
    place(this.currentEl, cur !== null && cur !== undefined ? this.boxes[cur] : undefined, 'background:rgba(245,158,11,0.13);box-shadow:inset 0 0 0 2px rgba(245,158,11,0.55);');
    // loop: one element per system row would be nicer; a union per row keeps it simple
    this.loopEl.innerHTML = '';
    this.loopEl.style.cssText = 'position:absolute;inset:0;';
    const loop = this.highlight.loop;
    if (loop) {
      for (let i = loop.from; i <= loop.to; i++) {
        const b = this.boxes[i];
        if (!b) continue;
        const d = document.createElement('div');
        d.style.cssText = `position:absolute;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;background:rgba(56,189,248,0.10);border-top:3px solid rgba(2,132,199,0.7);`;
        this.loopEl.appendChild(d);
      }
    }
  }
}
