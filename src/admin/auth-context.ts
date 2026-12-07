import { createContext, useContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { AdminClient } from './data/client';
export type AuthState = {
  session: Session | null; phase: 'loading' | 'signedOut' | 'mfa' | 'ready' | 'error'; error: string | null;
};
export const AuthContext = createContext<(AuthState & { client: AdminClient; retry: () => void }) | null>(null);
export function useAdminAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider saknas.');
  return value;
}
