import type { ReactNode } from 'react';
import { useAdminAuth } from './auth-context';
import type { Permissions } from './usePermissions';
export function RouteGuard({ permissions, required, children }: { permissions: Permissions; required: readonly string[]; children: ReactNode }) {
  const { phase } = useAdminAuth();
  if (phase !== 'ready') return <p role="status">Logga in och verifiera din session för att fortsätta.</p>;
  if (permissions.status === 'loading') return <p role="status">Hämtar behörigheter…</p>;
  if (permissions.status === 'error') return <div role="alert"><p>{permissions.error}</p><button onClick={permissions.reload}>Försök igen</button></div>;
  if (!required.some(permissions.can)) return <p role="alert">Du saknar behörighet till den här modulen.</p>;
  return <>{children}</>;
}
