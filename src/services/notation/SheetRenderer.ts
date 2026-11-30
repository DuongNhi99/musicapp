/**
 * Notation renderer abstraction. Rendering is deliberately separate from
 * playback: the player feeds the renderer a musical position (quarter beats)
 * and the renderer only draws. Nothing here produces sound or timing.
 */

/** Measure rectangle in pixels, relative to the renderer's host element. */
export interface MeasureBox {
  measureIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MeasureHighlight {
  current?: number | null;
  /** inclusive measure range for an A–B loop */
  loop?: { from: number; to: number } | null;
}

export interface SheetRenderer {
  /** Parse + lay out a MusicXML string. Resolves once rendered. */
  load(musicXml: string): Promise<void>;
  /** Re-layout (e.g. after the host resized). */
  render(): void;
  readonly zoom: number;
  setZoom(zoom: number): void;
  /** Move the note cursor to the last entry at or before `beat` (quarter beats from the start). */
  setCursorToBeat(beat: number): void;
  setCursorVisible(visible: boolean): void;
  setHighlight(h: MeasureHighlight): void;
  getMeasureBox(measureIndex: number): MeasureBox | undefined;
  /** Hit-test a point relative to the host element. */
  measureAtPoint(x: number, y: number): number | null;
  /** Called after every (re-)render; returns an unsubscribe fn. */
  onRendered(cb: () => void): () => void;
  dispose(): void;
}
