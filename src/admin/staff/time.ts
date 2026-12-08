import type { Period } from './types';
function bounds(p: Period): [number, number] {
  const start = Date.parse(p.starts_at), end = Date.parse(p.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error('Ange ett giltigt tidsintervall med sluttid efter starttid.');
  return [start, end];
}
export function overlaps(a: Period, b: Period): boolean {
  const [as, ae] = bounds(a), [bs, be] = bounds(b);
  return as < be && bs < ae;
}
export function restMinutes(a: Period, b: Period): number {
  const [as, ae] = bounds(a), [bs, be] = bounds(b);
  return Math.max(0, Math.max(as - be, bs - ae)) / 60000;
}
export function hasEnoughRest(a: Period, b: Period, minimum: number): boolean {
  if (!Number.isFinite(minimum) || minimum < 0) throw new Error('Vilotiden måste vara minst noll minuter.');
  return !overlaps(a, b) && restMinutes(a, b) >= minimum;
}
export function durationMinutes(p: Period): number { const [s, e] = bounds(p); return (e - s) / 60000; }
export function covers(period: Period, windows: Period[]): boolean {
  const [start, end] = bounds(period);
  let cursor = start;
  for (const [s, e] of windows.map(bounds).sort((a, b) => a[0] - b[0])) {
    if (s > cursor) break;
    cursor = Math.max(cursor, e);
    if (cursor >= end) return true;
  }
  return false;
}
export function stockholmDate(value: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
export function showTime(value: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}
// Datuminmatning med uttrycklig offset undviker datorns lokala tidszon och tvetydig vintertid.
export function parseInstant(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value.slice(0, 10) || Number(value.slice(11, 13)) > 23) throw new Error('Ange tid med tidszon, exempelvis 2027-06-18T18:00+02:00.');
  return new Date(value).toISOString();
}
export function weekDates(anchor: string, offset = 0): string[] {
  const d = new Date(`${anchor}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7 + offset * 7);
  return Array.from({ length: 7 }, (_, i) => { const day = new Date(d); day.setUTCDate(day.getUTCDate() + i); return day.toISOString().slice(0, 10); });
}
export function touchesDay(p: Period, day: string): boolean {
  bounds(p);
  return stockholmDate(p.starts_at) <= day && stockholmDate(new Date(Date.parse(p.ends_at) - 1).toISOString()) >= day;
}
