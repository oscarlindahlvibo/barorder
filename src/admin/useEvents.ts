import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from './auth-context';
import { repository } from './data/repository';
import type { Row } from './data/database.types';
export function useEvents() {
  const { client, session } = useAdminAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ token: string; events: Row<'core', 'events'>[]; error: string | null } | null>(null);
  const reload = useCallback(() => { setResult(null); setAttempt(v => v + 1); }, []);
  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    void repository(client, 'core').list('events', { signal: controller.signal, limit: 101 }).then(events => {
      if (!controller.signal.aborted) setResult({ token: session.access_token, events: events.sort((a, b) => b.year - a.year), error: null });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ token: session.access_token, events: [], error: 'Eventen kunde inte hämtas.' });
    });
    return () => controller.abort();
  }, [client, session, attempt]);
  const current = result?.token === session?.access_token ? result : null;
  return { events: current?.events ?? [], loading: !current, error: current?.error ?? null, reload };
}
