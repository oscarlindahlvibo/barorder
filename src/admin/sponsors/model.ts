import { useEffect, useState } from 'react';
import type { Deal, Overview, Task } from '../data/sponsorRepository';

export const stockholm = 'Europe/Stockholm';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: stockholm, dateStyle: 'short' });
const timeFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: stockholm, dateStyle: 'medium', timeStyle: 'short' });
const moneyFormat = new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK' });
export const formatTime = (value: string) => timeFormat.format(new Date(value));
export const formatMoney = (ore: number) => moneyFormat.format(ore / 100);
export const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function localDateTime(value: string | null = new Date().toISOString()) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
export const optional = (form: FormData, name: string) => field(form, name) || null;
export function required(form: FormData, name: string) {
  const value = field(form, name);
  if (!value) throw new Error('Fyll i de obligatoriska fälten.');
  return value;
}
export function timeValue(form: FormData, name: string) {
  const value = optional(form, name);
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || localDateTime(parsed.toISOString()) !== value.slice(0, 16)) {
    throw new Error('Datumet eller klockslaget är ogiltigt i din tidszon.');
  }
  return parsed.toISOString();
}
export function amountInOre(form: FormData, name: string) {
  const value = field(form, name);
  if (!value) return 0;
  if (!/^\d{1,12}([.,]\d{1,2})?$/.test(value)) throw new Error('Ange ett belopp i kronor med högst två decimaler.');
  const [whole, decimals = ''] = value.split(/[.,]/);
  return Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
}
export function webUrl(value: string | null | undefined) {
  try {
    const url = new URL(value ?? '');
    if (['http:', 'https:'].includes(url.protocol)) return url.href;
  } catch { /* En ofullständig URL visas utan länk. */ }
  return undefined;
}

export type Reminder = { id: string; deal: Deal; title: string; due: string; overdue: boolean; task?: Task };
export function todayReminders(data: Overview, now: Date): Reminder[] {
  const deals = new Map(data.deals.map(deal => [deal.id, deal]));
  const today = dayFormat.format(now);
  const items: Reminder[] = [];
  function add(id: string, deal: Deal, title: string, due: string, task?: Task) {
    const date = new Date(due);
    if (dayFormat.format(date) <= today) items.push({ id, deal, title, due, overdue: date < now, task });
  }
  for (const task of data.tasks) {
    const deal = deals.get(task.deal_id);
    if (task.done_at || !deal) continue;
    const due = task.snoozed_until && Date.parse(task.snoozed_until) > Date.parse(task.due_at)
      ? task.snoozed_until : task.due_at;
    add(task.id, deal, task.title, due, task);
  }
  for (const deal of data.deals) {
    if (deal.next_step && deal.next_step_due && ['lead', 'contacted', 'dialogue', 'offer_sent', 'negotiation'].includes(deal.stage)) {
      add(`next-${deal.id}`, deal, deal.next_step, deal.next_step_due);
    }
    if (deal.stage === 'on_hold' && deal.resume_on) {
      // Datum utan klockslag blir försenade först nästa kalenderdag.
      if (deal.resume_on <= today) {
        items.push({ id: `resume-${deal.id}`, deal, title: 'Återuppta vilande affär',
          due: deal.resume_on, overdue: deal.resume_on < today });
      }
    }
  }
  return items.sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
}

export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, revision: number) {
  const [state, setState] = useState<{ data?: T; loading: boolean; error?: string }>({ loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState(current => ({ ...current, loading: true, error: undefined }));
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data, loading: false });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ loading: false, error: error instanceof Error ? error.message : 'Uppgifterna kunde inte hämtas.' });
    });
    return () => controller.abort();
  }, [load, revision]);
  return state;
}
