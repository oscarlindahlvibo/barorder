import { lazy, Suspense, useEffect, useState } from 'react';
const AdminApp = lazy(() => import('./AdminApp'));
const LegacyApp = lazy(() => import('../App'));
export default function EntryRouter() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const admin = /^#\/admin(?:\/|$)/.test(hash);
  return <Suspense fallback={<p role="status" className="p-6 text-white">Laddar appen…</p>}>{admin ? <AdminApp /> : <LegacyApp />}</Suspense>;
}
