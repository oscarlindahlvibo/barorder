import { useLoad } from './useLoad';
import { useCallback, useMemo, useState } from 'react';
import { useAdminAuth } from '../auth-context';
import type { Permissions } from '../usePermissions';
import { staffApi, type StaffApi } from './api';
import { People } from './People';
import { AvailabilityOverview, Planner } from './Planner';
import { MyWork } from './MyWork';
import { Ledger } from './Ledger';
import { LoadState } from './ui';
import './staff.css';
function Management({ api, tab }: { api: StaffApi; tab: string }) {
  const [version, setVersion] = useState(0);
  const loader = useCallback(async () => {
    const [members, teams, positions, skills, memberSkills, sites, shifts, assignments, blocks, availability, requirements, settings, publications] = await Promise.all([
      api.list('staff_members'), api.list('teams'), api.list('staff_positions'), api.list('skills'), api.list('staff_skills'), api.list('work_sites'), api.list('shifts'), api.list('shift_assignments'), api.list('availability_blocks'), api.list('availability_windows'), api.list('shift_skill_requirements'), api.list('schedule_settings'), api.list('schedule_publications'),
    ]);
    return { members, teams, positions, skills, memberSkills, sites, shifts, assignments, blocks, availability, requirements, settings, publications };
  }, [api]);
  const state = useLoad(loader, version), refresh = () => setVersion(v => v + 1);
  if (!state.data) return <LoadState error={state.error} retry={refresh} />;
  return <fieldset className="staff-workspace" disabled={state.loading} aria-busy={state.loading}>{tab === 'people' ? <People data={state.data} api={api} refresh={refresh} /> : tab === 'planner' ? <Planner data={state.data} api={api} refresh={refresh} /> : <AvailabilityOverview data={state.data} api={api} refresh={refresh} />}</fieldset>;
}
function Workspace({ api, permissions }: { api: StaffApi; permissions: Permissions }) {
  const manage = permissions.can('staff.manage');
  const [tab, setTab] = useState(manage ? 'people' : 'mine'), [staffId, setStaffId] = useState('');
  const tabs = [...(manage ? [{ id: 'people', title: 'Funktionärer' }, { id: 'planner', title: 'Schemaplanerare' }, { id: 'availability', title: 'Tillgänglighetsöversikt' }] : []), { id: 'mine', title: 'Mitt schema och min tillgänglighet' }, ...(permissions.can('staff.ledger.read') || permissions.can('staff.ledger.archive') || permissions.can('staff.ledger.write') || permissions.can('staff.ledger.checkin') ? [{ id: 'ledger', title: 'Personalliggare' }] : [])];
  const current = tabs.some(t => t.id === tab) ? tab : 'mine';
  return <section className="staff-module admin-card"><h1>Funktionärer & schema</h1><nav aria-label="Funktionärsmodul" className="staff-tabs">{tabs.map(t => <button key={t.id} aria-pressed={current === t.id} onClick={() => setTab(t.id)}>{t.title}</button>)}</nav>{current === 'mine' ? <MyWork api={api} staffId={staffId} setStaffId={setStaffId} /> : current === 'ledger' ? <Ledger api={api} permissions={permissions} staffId={staffId} /> : manage ? <Management api={api} tab={current} /> : null}</section>;
}
export function StaffModule({ eventId, permissions }: { eventId: string | null; permissions: Permissions }) {
  const { client, session, phase } = useAdminAuth();
  const api = useMemo(() => eventId ? staffApi(client, eventId) : null, [client, eventId]);
  if (phase !== 'ready' || !session || permissions.status !== 'ready') return <p role="status">Kontrollerar åtkomst…</p>;
  if (!api) return <p>Välj ett event för att arbeta med funktionärer.</p>;
  return <Workspace key={`${eventId}:${session.access_token}:${permissions.permissions.join(',')}`} api={api} permissions={permissions} />;
}
