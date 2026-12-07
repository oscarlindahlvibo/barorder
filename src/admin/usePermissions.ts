import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from './auth-context';

export type Permissions = { status: 'loading' | 'ready' | 'error'; permissions: string[]; error: string | null; can: (permission: string) => boolean; reload: () => void };
export function usePermissions(eventId: string | null): Permissions {
  const { client, session, phase } = useAdminAuth();
  const key = phase === 'ready' && session ? `${session.access_token}:${eventId ?? 'global'}` : null;
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ key: string; status: 'ready' | 'error'; permissions: string[] } | null>(null);
  const reload = useCallback(() => { setState(null); setVersion(v => v + 1); }, []);
  useEffect(() => {
    setState(null);
    if (!key) return;
    let live = true;
    let sequence = 0;
    const load = async () => {
      const request = ++sequence;
      try {
        const { data, error } = await client.schema('core').rpc('my_permissions', eventId ? { p_event_id: eventId } : {});
        if (error || !Array.isArray(data) || !data.every(p => typeof p === 'string')) throw new Error();
        if (live && request === sequence) setState({ key, status: 'ready', permissions: data });
      } catch { if (live && request === sequence) setState({ key, status: 'error', permissions: [] }); }
    };
    void load();
    // Rolländringar/utgångstider ska slå igenom även när samma session är öppen.
    const interval = window.setInterval(() => { setState(null); void load(); }, 60_000);
    const onFocus = () => { setState(null); void load(); };
    window.addEventListener('focus', onFocus);
    return () => { live = false; window.clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, [client, key, eventId, version]);
  const current = key && state?.key === key ? state : null;
  const permissions = current?.status === 'ready' ? current.permissions : [];
  return { status: current?.status ?? 'loading', permissions, error: current?.status === 'error' ? 'Behörigheterna kunde inte hämtas.' : null, can: p => permissions.includes('*') || permissions.includes(p), reload };
}
