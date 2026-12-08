import { useLoad } from './useLoad';
import { useCallback, useState } from 'react';
import type { StaffApi } from './api';
import { levels } from './types';
import type { Level } from './types';
import { Action, Editor, LoadState } from './ui';
import { durationMinutes, parseInstant, showTime, stockholmDate, touchesDay, weekDates } from './time';
export function MyWork({ api, staffId, setStaffId }: { api: StaffApi; staffId: string; setStaffId: (id: string) => void }) {
  const [version, setVersion] = useState(0), [offset, setOffset] = useState(0), [anchor, setAnchor] = useState(stockholmDate(new Date().toISOString()));
  const load = useCallback(async () => { const [schedule, blocks, windows] = await Promise.all([api.mySchedule(), api.list('availability_blocks'), api.list('availability_windows')]); return { schedule, blocks, windows }; }, [api]);
  const state = useLoad(load, version);
  const refresh = () => setVersion(v => v + 1);
  const days = weekDates(anchor, offset);
  const data = state.data;
  return <div className="staff-stack"><h2>Mitt schema</h2><p>Här visas bara dina pass i den senaste publicerade versionen. Bekräftelser gäller just den versionen.</p>{!data ? <LoadState error={state.error} retry={refresh} /> : <fieldset className="staff-workspace" disabled={state.loading} aria-busy={state.loading}>
    <div className="staff-toolbar"><label>Vecka kring datum<input type="date" value={anchor} onChange={e => { if (e.target.value) { setAnchor(e.target.value); setOffset(0); } }} /></label><button onClick={() => setOffset(v => v - 1)}>Föregående vecka</button><button onClick={() => setOffset(v => v + 1)}>Nästa vecka</button><button onClick={refresh}>Läs om schema</button></div>
    {!data.schedule.length && <p>Inga publicerade pass är synliga för ditt konto i det här eventet.</p>}
    <div className="staff-week">{days.map(day => <section key={day} className="staff-panel"><h3>{day}</h3>{data.schedule.filter(s => touchesDay(s, day)).map(s => <article key={s.assignment_id}><h4>{s.position_name} · {s.role === 'reserve' ? 'Reserv' : 'Ordinarie'}</h4><p>{showTime(s.starts_at)}–{showTime(s.ends_at)}<br />{s.team_name} · {s.site_name}<br />{s.site_address}</p>{s.confirmed_at ? <p>Bekräftat {showTime(s.confirmed_at)}</p> : <Action action={async () => { await api.confirm(s.version, s.assignment_id); refresh(); }}>Bekräfta pass</Action>}</article>)}{!data.schedule.some(s => touchesDay(s, day)) && <p>Inga pass</p>}</section>)}</div>
    <h2>Min tillgänglighet</h2><p>Ditt svar sparas direkt. Sena ändringar markeras av databasen. Ett ändrat svar tar inte bort ett publicerat pass – kontakta bemanningsansvarig vid förhinder.</p>
    {!staffId ? <Editor title="Koppla din funktionärsprofil" submit="Verifiera profil" fields={[{ name: 'staff_id', label: 'Ditt profil-id', required: true, hint: 'Be bemanningsansvarig om id:t för din profil. Kontokopplingen kontrolleras i databasen.' }]} onSave={async v => { if (!await api.owns(v.staff_id.trim())) throw new Error('Profilen hör inte till ditt konto i valt event. Kontakta bemanningsansvarig.'); setStaffId(v.staff_id.trim()); }} /> : <><p>Din verifierade profil: <code>{staffId}</code> <button onClick={() => setStaffId('')}>Byt profil</button></p>
      {data.blocks.length === 0 && <p>Inga tidsblock har lagts upp ännu.</p>}
      {data.blocks.filter(b => touchesDay(b, days[0]) || stockholmDate(b.starts_at) <= days[6] && stockholmDate(b.ends_at) >= days[0]).map(b => { const answer = data.windows.find(w => w.staff_id === staffId && w.block_id === b.id); return <section className="staff-panel" key={b.id}><h3>{b.label}</h3><p>{showTime(b.starts_at)}–{showTime(b.ends_at)}<br />Svar: {answer ? levels[answer.level] : 'Obesvarat'}{answer?.late && ' · Sent svar'}</p><div className="staff-choices">{Object.entries(levels).map(([level, label]) => <Action key={level} action={async () => { await api.availability(staffId, b.id, level as Level); refresh(); }}>{label}</Action>)}</div></section>; })}
      <Editor title="Ange ett fritt intervall" fields={[{ name: 'starts_at', label: 'Starttid med tidszon', required: true, hint: 'Exempel: 2027-06-18T18:00+02:00' }, { name: 'ends_at', label: 'Sluttid med tidszon', required: true }, { name: 'level', label: 'Tillgänglighet', required: true, options: Object.entries(levels).map(([id, name]) => ({ id, name })) }]} onSave={async v => { const p = { starts_at: parseInstant(v.starts_at), ends_at: parseInstant(v.ends_at) }; durationMinutes(p); await api.save('availability_windows', { ...p, staff_id: staffId, block_id: null, level: v.level as Level }); refresh(); }} />
      <ul>{data.windows.filter(w => w.staff_id === staffId && !w.block_id).map(w => <li key={w.id}>{showTime(w.starts_at!)}–{showTime(w.ends_at!)} · {levels[w.level]} <Action action={async () => { await api.remove('availability_windows', w.id); refresh(); }}>Ta bort intervallet</Action></li>)}</ul>
    </>}
  </fieldset>}</div>;
}
