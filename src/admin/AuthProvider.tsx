import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthContext, type AuthState } from './auth-context';
import type { AdminClient } from './data/client';

export function AuthProvider({ client, children }: { client: AdminClient; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authRevision, setAuthRevision] = useState(0);
  const [initial, setInitial] = useState(true);
  const [version, setVersion] = useState(0);
  const [check, setCheck] = useState<{ token: string; phase: AuthState['phase']; error: string | null } | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const retry = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    let live = true;
    let receivedEvent = false;
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      receivedEvent = true;
      setSession(next); setInitial(false); setSessionError(null);
      setCheck(null); setAuthRevision(v => v + 1);
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!live || receivedEvent) return;
      setSession(data.session); setInitial(false);
      setSessionError(error ? 'Sessionen kunde inte återställas.' : null);
    }).catch(() => { if (live) { setInitial(false); setSessionError('Sessionen kunde inte återställas.'); } });
    return () => { live = false; data.subscription.unsubscribe(); };
  }, [client, version]);
  useEffect(() => {
    if (!session) return;
    let live = true;
    void client.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data, error }) => {
      const failed = !!error || !data?.currentLevel;
      if (live) setCheck({ token: session.access_token, phase: failed ? 'error' : data?.currentLevel === 'aal2' ? 'ready' : 'mfa', error: failed ? 'Säkerhetsnivån kunde inte kontrolleras.' : null });
    }).catch(() => { if (live) setCheck({ token: session.access_token, phase: 'error', error: 'Säkerhetsnivån kunde inte kontrolleras.' }); });
    return () => { live = false; };
  }, [client, session, version, authRevision]);
  const current = check?.token === session?.access_token ? check : null;
  const phase = sessionError ? 'error' : initial ? 'loading' : !session ? 'signedOut' : current?.phase ?? 'loading';
  return <AuthContext.Provider value={{ client, session, phase, error: sessionError ?? current?.error ?? null, retry }}>{children}</AuthContext.Provider>;
}
