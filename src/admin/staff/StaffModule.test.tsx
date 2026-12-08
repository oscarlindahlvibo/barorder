import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth-context';
import type { AdminClient } from '../data/client';
import type { Permissions } from '../usePermissions';
import { StaffModule } from './StaffModule';
import { staffApi, type StaffApi } from './api';
import { weekDates, stockholmDate } from './time';
vi.mock('./api', () => ({ staffApi: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
const client = {} as AdminClient;
function makeApi() {
  return { list: vi.fn().mockResolvedValue([]), mySchedule: vi.fn().mockResolvedValue([]), confirm: vi.fn().mockResolvedValue(undefined), owns: vi.fn().mockResolvedValue(false), availability: vi.fn().mockResolvedValue(undefined), attendance: vi.fn().mockResolvedValue(undefined) };
}
let api: ReturnType<typeof makeApi>;
async function render(grants: string[], eventId = 'event-a', phase: AuthState['phase'] = 'ready', token = 'token-a') {
  const permissions: Permissions = { status: 'ready', permissions: grants, can: p => grants.includes(p) || grants.includes('*'), error: null, reload: vi.fn() };
  const session = { access_token: token, user: { id: 'user-a' } } as Session;
  await act(async () => root.render(<AuthContext.Provider value={{ client, session, phase, retry: vi.fn(), error: null }}><StaffModule eventId={eventId} permissions={permissions} /></AuthContext.Provider>));
}
async function click(text: string) { const button = [...host.querySelectorAll('button')].find(b => b.textContent === text); expect(button).toBeDefined(); await act(async () => button!.click()); }
function schedule(name = 'Publicerat pass') { const date = weekDates(stockholmDate(new Date().toISOString()))[0]; return { event_id: 'event-a', version: 3, assignment_id: 'assignment-a', shift_id: 'shift-a', role: 'primary', starts_at: `${date}T10:00:00Z`, ends_at: `${date}T14:00:00Z`, team_name: 'Bar', position_name: name, site_id: 'site-a', site_name: 'Stora baren', site_address: 'Torget', confirmed_at: null }; }
beforeEach(() => { api = makeApi(); vi.mocked(staffApi).mockReturnValue(api as unknown as StaffApi); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
describe('Funktionärsvyer', () => {
  it('gör inga dataanrop före verifierad session eller utan event', async () => { await render(['*'], 'event-a', 'mfa'); expect(api.list).not.toHaveBeenCalled(); await render(['*'], ''); expect(api.list).not.toHaveBeenCalled(); });
  it('visar publicerade egna pass, men inga administrativa funktioner för funktionär', async () => { api.mySchedule.mockResolvedValue([schedule()]); await render(['staff.schedule.read']); expect(host.textContent).toContain('Publicerat pass'); expect(host.textContent).not.toContain('Schemaplanerare'); expect(host.textContent).not.toContain('Personalliggare'); expect(api.list).not.toHaveBeenCalledWith('staff_members'); expect(api.list).not.toHaveBeenCalledWith('shift_assignments'); });
  it('bekräftar just publicerad version och läser om schemat', async () => { api.mySchedule.mockResolvedValue([schedule()]); await render(['staff.schedule.read']); await click('Bekräfta pass'); expect(api.confirm).toHaveBeenCalledWith(3, 'assignment-a'); expect(api.mySchedule).toHaveBeenCalledTimes(2); });
  it('visar RPC-fel utan att låtsas att passet är bekräftat', async () => { api.mySchedule.mockResolvedValue([schedule()]); api.confirm.mockRejectedValue({ code: '42501' }); await render(['staff.schedule.read']); await click('Bekräfta pass'); expect(host.querySelector('[role=alert]')?.textContent).toContain('nekades'); expect(api.mySchedule).toHaveBeenCalledTimes(1); });
  it('skiljer hämtfel från tomt schema och erbjuder återförsök', async () => { api.mySchedule.mockRejectedValueOnce(new TypeError('offline')); await render(['staff.schedule.read']); expect(host.textContent).toContain('Kontrollera anslutning'); expect(host.textContent).not.toContain('Inga publicerade pass'); await click('Försök igen'); expect(host.textContent).toContain('Inga publicerade pass'); });
  it('ignorerar sena svar från föregående event', async () => { let finish!: (value: unknown) => void; api.mySchedule.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce([schedule('Nya eventet')]); await render(['staff.schedule.read']); await render(['staff.schedule.read'], 'event-b'); await act(async () => finish([schedule('Gamla eventet')])); expect(host.textContent).toContain('Nya eventet'); expect(host.textContent).not.toContain('Gamla eventet'); });
  it('personalliggare är skrivskyddad för läsbehörighet', async () => { await render(['staff.ledger.read']); await click('Personalliggare'); expect(api.list).toHaveBeenCalledWith('attendance_events'); expect(host.textContent).toContain('Rapport'); expect(host.textContent).not.toContain('Registrera stämpling'); expect(api.list).not.toHaveBeenCalledWith('staff_members'); expect(api.attendance).not.toHaveBeenCalled(); });
  it('återkallad behörighet tar bort personalliggaren och dess data', async () => { await render(['staff.ledger.read']); await click('Personalliggare'); await render(['staff.schedule.read']); expect(host.textContent).not.toContain('Rapport'); expect(host.textContent).not.toContain('Personalliggare'); });
  it('verifierar profil-id innan snabbvalen för tillgänglighet öppnas', async () => { await render(['staff.schedule.read']); const form = host.querySelector('form')!; (form.querySelector('[name=staff_id]') as HTMLInputElement).value = 'annan-person'; await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); expect(api.owns).toHaveBeenCalledWith('annan-person'); expect(host.textContent).toContain('Profilen hör inte till ditt konto'); expect(api.availability).not.toHaveBeenCalled(); });
});
