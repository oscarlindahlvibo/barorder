import { useState } from 'react';
import type { StaffApi } from './api';
import type { PeopleData } from './People';
import { Editor, type Field, type Values } from './ui';
import { integer, optional } from './formValues';
function Catalog<T extends { id: string; name: string }>({ title, rows, fields, save }: { title: string; rows: T[]; fields: (row?: T) => Field[]; save: (values: Values, id?: string) => Promise<void> }) {
  const [id, setId] = useState('');
  const row = rows.find(r => r.id === id);
  return <section className="staff-panel"><h3>{title}</h3><label>Välj post att redigera<select value={id} onChange={e => setId(e.target.value)}><option value="">Skapa ny</option>{rows.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>{row && <p>Id: <code>{row.id}</code></p>}<Editor key={row?.id ?? 'new'} title={row ? `Redigera ${row.name}` : `Ny post: ${title}`} fields={fields(row)} onSave={v => save(v, row?.id)} /></section>;
}
export function Catalogs({ data, api, refresh }: { data: PeopleData; api: StaffApi; refresh: () => void }) {
  return <><h2>Lag, positioner, platser och kompetenser</h2><div className="staff-grid">
    <Catalog title="Lag" rows={data.teams} fields={r => [{ name: 'name', label: 'Lagnamn', required: true, value: r?.name }, { name: 'code', label: 'Unik lagkod', required: true, value: r?.code }]} save={async (v, id) => { await api.save('teams', { name: v.name, code: v.code }, id); refresh(); }} />
    <Catalog title="Positioner" rows={data.positions} fields={r => [{ name: 'name', label: 'Position', required: true, value: r?.name }, { name: 'team_id', label: 'Lag', options: data.teams, required: true, value: r?.team_id }, { name: 'min_age', label: 'Minimiålder', type: 'number', min: 0, value: r?.min_age ?? 15, required: true }]} save={async (v, id) => { await api.save('staff_positions', { name: v.name, team_id: v.team_id, min_age: integer(v.min_age) }, id); refresh(); }} />
    <Catalog title="Kompetenser" rows={data.skills} fields={r => [{ name: 'name', label: 'Namn', required: true, value: r?.name }, { name: 'code', label: 'Unik kompetenskod', required: true, value: r?.code }, { name: 'self_declared_counts', label: 'Egen uppgift räcker för kravet', type: 'checkbox', value: r?.self_declared_counts }]} save={async (v, id) => { await api.save('skills', { name: v.name, code: v.code, self_declared_counts: v.self_declared_counts === 'on' }, id); refresh(); }} />
    <Catalog title="Arbetsplatser" rows={data.sites} fields={r => [{ name: 'name', label: 'Namn', required: true, value: r?.name }, { name: 'address', label: 'Adress', value: r?.address }, { name: 'requires_ledger', label: 'Personalliggare krävs', type: 'checkbox', value: r?.requires_ledger }]} save={async (v, id) => { await api.save('work_sites', { name: v.name, address: optional(v.address), requires_ledger: v.requires_ledger === 'on' }, id); refresh(); }} />
  </div></>;
}
