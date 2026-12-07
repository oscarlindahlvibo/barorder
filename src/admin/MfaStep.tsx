import { useEffect, useState, type FormEvent } from 'react';
import { useAdminAuth } from './auth-context';
export function MfaStep() {
  const { client, retry } = useAdminAuth();
  const [factors, setFactors] = useState<{ id: string; label: string }[] | null>(null);
  const [selected, setSelected] = useState('');
  const [enrollment, setEnrollment] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void client.auth.mfa.listFactors().then(({ data, error }) => {
      if (!live) return;
      if (error) { setError('Verifieringsmetoderna kunde inte hämtas.'); return; }
      const verified = data.totp.filter(f => f.status === 'verified').map(f => ({ id: f.id, label: f.friendly_name ?? 'Autentiseringsapp' }));
      setFactors(verified); setSelected(verified[0]?.id ?? ''); setError('');
    }).catch(() => { if (live) setError('Verifieringsmetoderna kunde inte hämtas.'); });
    return () => { live = false; };
  }, [client, attempt]);
  async function enroll() {
    setBusy(true); setError('');
    try {
      // Rensa endast övergivna, overifierade TOTP-faktorer innan ett nytt försök.
      const existing = await client.auth.mfa.listFactors();
      if (existing.error) throw existing.error;
      for (const factor of existing.data.all.filter(f => f.factor_type === 'totp' && f.status === 'unverified')) {
        const result = await client.auth.mfa.unenroll({ factorId: factor.id });
        if (result.error) throw result.error;
      }
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Åseda administration' });
      if (error) throw error;
      setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch { setError('Tvåstegsverifieringen kunde inte aktiveras. Försök igen.'); }
    finally { setBusy(false); }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const code = String(new FormData(event.currentTarget).get('code')).trim();
    try {
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId: enrollment?.id ?? selected, code });
      if (error) throw error;
      setEnrollment(null); retry();
    } catch { setError('Koden kunde inte verifieras. Ange en ny kod och försök igen.'); }
    finally { setBusy(false); }
  }
  return <section className="admin-card admin-form"><h1>Tvåstegsverifiering</h1>
    {!factors && !error && <p role="status">Hämtar verifieringsmetoder…</p>}
    {factors?.length === 0 && !enrollment && <><p>Koppla en autentiseringsapp för att skydda administrationen.</p><button onClick={() => void enroll()} disabled={busy}>Aktivera autentiseringsapp</button></>}
    {enrollment && <><p>Skanna koden med din autentiseringsapp och skriv sedan in den sexsiffriga koden.</p><img alt="QR-kod för autentiseringsapp" width="220" height="220" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qr)}`} /><details><summary>Kan du inte skanna?</summary><code>{enrollment.secret}</code></details></>}
    {(enrollment || !!factors?.length) && <form className="admin-form" onSubmit={verify}>
      {!enrollment && factors && factors.length > 1 && <label>Autentiseringsapp<select value={selected} onChange={e => setSelected(e.target.value)}>{factors.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>}
      <label>Engångskod<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={busy} /></label>
      <button disabled={busy}>{busy ? 'Verifierar…' : 'Verifiera'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}{!factors && error && <button onClick={() => setAttempt(v => v + 1)}>Försök igen</button>}
    <p>Kontakta en administratör om du har förlorat din autentiseringsapp.</p>
  </section>;
}
