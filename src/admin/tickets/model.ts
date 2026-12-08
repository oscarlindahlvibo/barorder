import { useEffect, useState } from 'react';
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ load: typeof load; version: number; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ load, version, data });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ load, version, error: 'Uppgifterna kunde inte hämtas. Kontrollera anslutning och behörighet och försök igen.' });
    });
    return () => controller.abort();
  }, [load, version]);
  const current = state?.load === load && state.version === version ? state : undefined;
  return { data: current?.data, error: current?.error, loading: !current, reload: () => setVersion(v => v + 1) };
}
export function time(value: string | null) {
  return value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }) : 'Saknas';
}
export function fresh(value: string | null, seconds = 120, now = Date.now()) {
  return !!value && Number.isFinite(Date.parse(value)) && now - Date.parse(value) <= seconds * 1000 && Date.parse(value) <= now + 30_000;
}
export const orderStatus = { n: 'Obetald', p: 'Betald', e: 'Utgången', c: 'Avbokad' };
export function searchFilter(value: string) {
  // PostgREST citerad sträng: kommatecken/parenteser är söktext, aldrig filteruttryck.
  const literal = `"%${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[%_*]/g, '')}%"`;
  return ['pretix_order_id', 'name', 'email'].map(key => `${key}.ilike.${literal}`).join(',');
}
