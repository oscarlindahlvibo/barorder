import { useEffect, useState } from 'react';
import { adminClient } from './data/client';
import { AuthProvider } from './AuthProvider';
import { useAdminAuth } from './auth-context';
import { Login } from './Login';
import { MfaStep } from './MfaStep';
import { usePermissions } from './usePermissions';
import { useEvents } from './useEvents';
import { RouteGuard } from './RouteGuard';
import { modules } from './modules';
import { ModuleScreen } from './ModuleScreen';
import './admin.css';

function Workspace() {
  const { session, client } = useAdminAuth();
  const events = useEvents();
  const [selected, setSelected] = useState<string | null>(null);
  const eventId = events.events.some(e => e.id === selected) ? selected : events.events.find(e => e.is_current)?.id ?? events.events[0]?.id ?? null;
  const permissions = usePermissions(eventId);
  const [hash, setHash] = useState(window.location.hash);
  const [menu, setMenu] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  useEffect(() => {
    const change = () => { setHash(window.location.hash); setMenu(false); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const routeId = hash.replace(/^#\/admin\/?/, '').split('/')[0] || 'oversikt';
  const module = modules.find(m => m.id === routeId);
  async function logout() {
    try { const { error } = await client.auth.signOut({ scope: 'local' }); if (error) throw error; }
    catch { setLogoutError('Utloggningen misslyckades. Försök igen.'); }
  }
  return <div className="admin-layout">
    <header className="admin-header"><a href="#/admin">Åseda · Administration</a><button aria-controls="admin-nav" aria-expanded={menu} onClick={() => setMenu(v => !v)}>Meny</button><button onClick={() => void logout()}>Logga ut</button></header>
    <aside className={menu ? 'admin-sidebar is-open' : 'admin-sidebar'}><nav id="admin-nav" aria-label="Administration">{modules.filter(m => permissions.status === 'ready' && m.permissions.some(permissions.can)).map(m => <a key={m.id} href={`#/admin/${m.id}`} aria-current={module?.id === m.id ? 'page' : undefined}>{m.title}</a>)}</nav><a href="#/">Till personalappen</a></aside>
    <main id="admin-main" tabIndex={-1} className="admin-main"><div className="admin-toolbar"><p className="admin-account">{session?.user.email}</p><label>Event<select value={eventId ?? ''} disabled={events.loading || !!events.error} onChange={e => setSelected(e.target.value)}><option value="" disabled>Välj event</option>{events.events.map(e => <option key={e.id} value={e.id}>{e.name} ({e.year})</option>)}</select></label></div>
      {logoutError && <p role="alert">{logoutError}</p>}
      {events.loading ? <p role="status">Hämtar event…</p> : events.error ? <div role="alert"><p>{events.error}</p><button onClick={events.reload}>Försök igen</button></div> : <>
        {events.events.length === 0 && <p role="status">Inga event är synliga för ditt konto ännu. Kontakta en administratör.</p>}
        {permissions.status === 'ready' && permissions.permissions.length === 0 && <p role="status">Du har inga behörigheter för det valda eventet.</p>}
        {module ? <RouteGuard permissions={permissions} required={module.permissions}><ModuleScreen key={`${module.id}:${eventId}`} module={module} eventId={eventId} permissions={permissions} /></RouteGuard> : <section className="admin-card"><h1>Sidan finns inte</h1><a href="#/admin">Till översikten</a></section>}
      </>}
    </main>
  </div>;
}
function AuthenticatedShell() {
  const { phase, error, retry, client } = useAdminAuth();
  const [logoutError, setLogoutError] = useState('');
  if (phase === 'signedOut') return <Login />;
  if (phase === 'ready') return <Workspace />;
  return <div className="admin-auth"><a href="#/">Till personalappen</a>
    {phase === 'loading' && <p role="status">Återställer session…</p>}
    {phase === 'error' && <div role="alert"><p>{error}</p><button onClick={retry}>Försök igen</button></div>}
    {phase === 'mfa' && <MfaStep />}
    <button onClick={() => { void client.auth.signOut({ scope: 'local' }).then(({ error }) => { if (error) setLogoutError('Utloggningen misslyckades.'); }).catch(() => setLogoutError('Utloggningen misslyckades.')); }}>Logga ut</button>
    {logoutError && <p role="alert">{logoutError}</p>}
  </div>;
}
export default function AdminApp() {
  return <div className="admin-root"><a className="admin-skip" href="#admin-main" onClick={e => { e.preventDefault(); document.getElementById('admin-main')?.focus(); }}>Hoppa till innehållet</a>{adminClient ? <AuthProvider client={adminClient}><AuthenticatedShell /></AuthProvider> : <section className="admin-card"><h1>Administration är inte konfigurerad</h1><p>Supabase-anslutningen saknas. Kontakta den som ansvarar för appen.</p><a href="#/">Till personalappen</a></section>}</div>;
}
