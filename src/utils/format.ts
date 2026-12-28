import { tr } from '@/i18n';

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return tr('{h}h {m}m', { h, m });
  if (m) return tr('{m}m', { m });
  return tr('{s}s', { s });
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  if (min < 1) return tr('just now');
  if (min < 60) return tr('{min} min ago', { min });
  const h = Math.round(min / 60);
  if (h < 24) return tr('{h} h ago', { h });
  const d = Math.round(h / 24);
  return d === 1 ? tr('yesterday') : tr('{d} days ago', { d });
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Lower-case and strip accents, so "vong quang" finds "Vòng quãng năm". */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}
