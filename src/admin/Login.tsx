import { useState, type FormEvent } from 'react';
import { useAdminAuth } from './auth-context';
export function Login() {
  const { client } = useAdminAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const fields = new FormData(event.currentTarget);
    try {
      const { error } = await client.auth.signInWithPassword({ email: String(fields.get('email')).trim(), password: String(fields.get('password')) });
      if (error) setError('Inloggningen misslyckades. Kontrollera e-post och lösenord.');
    } catch { setError('Kunde inte ansluta. Försök igen.'); }
    finally { setBusy(false); }
  }
  return <form className="admin-card admin-form" onSubmit={submit}>
    <h1>Logga in i administrationen</h1><p>Använd ditt tilldelade konto. Tvåstegsverifiering krävs.</p>
    <label>E-post<input name="email" type="email" autoComplete="username" required disabled={busy} /></label>
    <label>Lösenord<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
    {error && <p role="alert">{error}</p>}<button disabled={busy}>{busy ? 'Loggar in…' : 'Logga in'}</button>
    <a href="#/">Till personalappen</a>
  </form>;
}
