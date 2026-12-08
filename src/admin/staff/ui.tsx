import { useState, type FormEvent, type ReactNode } from 'react';
import { errorText } from './errors';
export type Field = { name: string; label: string; type?: 'text' | 'email' | 'date' | 'number' | 'checkbox'; required?: boolean; value?: string | number | boolean | null; min?: number; options?: { id: string; name: string }[]; hint?: string };
export type Values = Record<string, string>;
export function Editor({ title, fields, submit = 'Spara', onSave, disabled = false }: { title: string; fields: Field[]; submit?: string; onSave: (v: Values) => Promise<void>; disabled?: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries()) as Values;
    setBusy(true); setError(''); setMessage('');
    try { await onSave(values); setMessage('Sparat.'); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <form className="staff-editor" onSubmit={e => void save(e)}><h3>{title}</h3><fieldset disabled={disabled || busy}>{fields.map(f => <label key={f.name}>{f.label}{f.options ? <select name={f.name} required={f.required} defaultValue={String(f.value ?? '')}><option value="">Välj…</option>{f.options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select> : <input name={f.name} type={f.type ?? 'text'} required={f.required} min={f.min} step={f.type === 'number' ? 1 : undefined} defaultValue={f.type === 'checkbox' ? undefined : String(f.value ?? '')} defaultChecked={f.type === 'checkbox' ? !!f.value : undefined} />}{f.hint && <small>{f.hint}</small>}</label>)}<button type="submit">{busy ? 'Sparar…' : submit}</button></fieldset>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}</form>;
}
export function LoadState({ error, retry }: { error?: string; retry: () => void }) { return error ? <div role="alert"><p>{error}</p><button onClick={retry}>Försök igen</button></div> : <p role="status">Hämtar uppgifter…</p>; }
export function Action({ children, action }: { children: ReactNode; action: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <><button disabled={busy} onClick={() => { setBusy(true); setError(''); void action().catch(e => setError(errorText(e))).finally(() => setBusy(false)); }}>{busy ? 'Arbetar…' : children}</button>{error && <p role="alert">{error}</p>}</>;
}
