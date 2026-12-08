import { useLoad } from './useLoad';
import { useCallback, useRef, useState } from 'react';
import type { StaffApi } from './api';
import { Editor, LoadState } from './ui';
import { showTime } from './time';
import type { Permissions } from '../usePermissions';
export function Ledger({ api, permissions, staffId }: { api: StaffApi; permissions: Permissions; staffId: string }) {
  const read = permissions.can('staff.ledger.read') || permissions.can('staff.ledger.archive');
  const operate = permissions.can('staff.ledger.write');
  const checkin = permissions.can('staff.ledger.checkin');
  const manage = permissions.can('staff.manage');
  const [version, setVersion] = useState(0), [from, setFrom] = useState(''), [to, setTo] = useState('');
  // Ett misslyckat nätanrop kan redan ha nått servern. Samma försök återanvänder id:t.
  const pending = useRef<{ key: string; id: string } | null>(null);
  const load = useCallback(async () => {
    const [events, archives, members, sites] = await Promise.all([read ? api.list('attendance_events') : [], read ? api.list('ledger_archives') : [], manage ? api.list('staff_members') : [], manage ? api.list('work_sites') : []]);
    return { events, archives, members, sites };
  }, [api, read, manage]);
  const state = useLoad(load, version), refresh = () => setVersion(v => v + 1);
  if (!read && !operate && !checkin) return <p>Du saknar behörighet till personalliggaren.</p>;
  if (!state.data) return <LoadState error={state.error} retry={refresh} />;
  const { events, archives, members, sites } = state.data;
  const visible = events.filter(e => (!from || e.occurred_at >= new Date(`${from}T00:00:00Z`).toISOString()) && (!to || e.occurred_at < new Date(Date.parse(`${to}T00:00:00Z`) + 86400000).toISOString())).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  const latest = new Map<string, typeof events[number]>();
  for (const e of [...events].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))) latest.set(e.staff_id, e);
  return <fieldset className="staff-workspace staff-stack" disabled={state.loading} aria-busy={state.loading}><h2>Personalliggare</h2><p>Stämplingar får serverns tid och kan inte ändras eller tas bort. Ett giltigt gallringsdatum och en arbetsplats med personalliggare krävs.</p>{archives.length > 0 && <p role="status">Personalliggaren är arkiverad. Nya stämplingar är spärrade.</p>}
    {(operate || checkin) && <Editor title={operate ? 'Registrera in- eller utstämpling' : 'Stämpla in eller ut'} submit="Registrera stämpling" disabled={archives.length > 0} fields={[
      ...(operate ? [{ name: 'staff_id', label: 'Funktionär', required: true, ...(members.length ? { options: members.map(m => ({ id: m.id, name: m.full_name })) } : { hint: 'Ange funktionärens profil-id från bemanningsansvarig.' }) }] : []),
      { name: 'site_id', label: 'Arbetsplats', required: true, ...(sites.length ? { options: sites.filter(s => s.requires_ledger) } : { hint: 'Ange arbetsplats-id från bemanningsansvarig.' }) },
      { name: 'kind', label: 'Stämpling', required: true, options: [{ id: 'in', name: 'In' }, { id: 'out', name: 'Ut' }] },
    ]} onSave={async v => {
      const person = operate ? v.staff_id : staffId;
      if (!person) throw new Error('Verifiera din profil under Mitt schema först.');
      const key = `${person}:${v.site_id}:${v.kind}`;
      if (!pending.current || pending.current.key !== key) pending.current = { key, id: crypto.randomUUID() };
      await api.attendance(pending.current.id, person, v.site_id, v.kind as 'in' | 'out'); pending.current = null; refresh();
    }} />}
    {read && <><h3>Närvaro</h3><p>{[...latest.values()].filter(e => e.kind === 'in').length} synliga öppna instämplingar</p><ul>{[...latest.values()].filter(e => e.kind === 'in').map(e => <li key={e.id}>{e.staff_name} · {e.site_name} · {showTime(e.occurred_at)}</li>)}</ul><h3>Rapport</h3><div className="staff-toolbar"><label>Från datum (UTC)<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>Till datum (UTC, inkluderat)<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label><button onClick={refresh}>Läs om rapport</button><button onClick={() => window.print()}>Skriv ut rapport</button></div><div className="staff-scroll"><table className="staff-table"><caption>{visible.length} synliga stämplingar · tider i Europe/Stockholm</caption><thead><tr><th>Namn</th><th>Arbetsplats</th><th>Adress</th><th>In / ut</th><th>Tid</th></tr></thead><tbody>{visible.map(e => <tr key={e.id}><td>{e.staff_name}</td><td>{e.site_name}</td><td>{e.site_address}</td><td>{e.kind === 'in' ? 'In' : 'Ut'}</td><td>{showTime(e.occurred_at)}</td></tr>)}</tbody></table></div>{!visible.length && <p>Inga synliga stämplingar för urvalet. Arkiverade uppgifter kräver arkivbehörighet.</p>}</>}
  </fieldset>;
}
