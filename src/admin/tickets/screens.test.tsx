import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TicketScreen } from './TicketScreen';
import { TruckScreen } from '../trucks/TruckScreen';
import { CheckinView } from './CheckinView';
import { AuthContext } from '../auth-context';
import type { AdminClient } from '../data/client';
import type { Session } from '@supabase/supabase-js';
import type { Permissions } from '../usePermissions';
import type { Truck } from '../trucks/types';
import type { Order, Position } from './types';
import { safeUrl } from '../trucks/model';
const mock = vi.hoisted(() => ({
  tickets: { events: vi.fn(), overview: vi.fn(), orders: vi.fn(), positions: vi.fn(), lookup: vi.fn(), sync: vi.fn(), requeue: vi.fn() },
  trucks: { list: vi.fn(), detail: vi.fn(), moderate: vi.fn() },
}));
vi.mock('./repository', () => ({ ticketRepository: () => mock.tickets }));
vi.mock('../trucks/repository', () => ({ truckRepository: () => mock.trucks }));
const event = { id: 'pretix', event_id: 'core', label: 'Åseda', mode: 'live', testmode: false, sync_enabled: true };
const truck = {
  id: 'truck', event_id: 'core', owner_id: 'owner', position_id: null, source: 'manual', status: 'pending_approval',
  company: 'Åkeriet', brand: 'Volvo', model: 'FH', reg_number: 'HEMLIG123', description: 'En fin lastbil',
  public_registration: false, public_consent: true, ticket_eligible: false, anonymized_at: null,
  updated_at: '2026-12-08T10:00:00Z', website: 'javascript:alert(1)',
} as Truck;
const order = { id: 'order', pretix_order_id: 'ABC12', status_code: 'p', testmode: false, require_approval: false, pretix_last_modified: '2026-12-08T09:00:00Z', name: 'Anna', email: 'anna@example.test' } as Order;
const position = { id: 'position', order_id: 'order', pretix_position_id: 123, positionid: 1, item_id: 1, checked_in: true, checkins_synced_at: '2026-12-08T09:00:00Z' } as Position;
let root: Root; let host: HTMLDivElement;
const permissions = (keys: string[]): Permissions => ({ status: 'ready', permissions: keys, can: key => keys.includes('*') || keys.includes(key), reload: vi.fn(), error: null });
async function render(element: React.ReactNode, userId = 'moderator') {
  await act(async () => root.render(<AuthContext.Provider value={{ client: {} as AdminClient, session: { user: { id: userId } } as Session, phase: 'ready', error: null, retry: vi.fn() }}>{element}</AuthContext.Provider>));
}
function button(label: string) { return [...host.querySelectorAll('button')].find(b => b.textContent === label)!; }
async function click(label: string) { expect(button(label), label).toBeDefined(); await act(async () => button(label).click()); }
async function value(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, next: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, next);
    element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function submit(form: HTMLFormElement) { await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); }
beforeEach(() => {
  vi.resetAllMocks();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  mock.tickets.events.mockResolvedValue([event]);
  mock.tickets.overview.mockResolvedValue({ products: [], quotas: [], stats: [], health: { sync_enabled: true, dead_jobs: 2, last_reconcile_ok: null } });
  mock.tickets.orders.mockResolvedValue([order]); mock.tickets.positions.mockResolvedValue([position]);
  mock.tickets.lookup.mockResolvedValue({ orders: [order], positions: [position] });
  mock.trucks.list.mockResolvedValue([truck]); mock.trucks.detail.mockResolvedValue({ images: [], consents: [{ id: 'consent', scope: 'public_profile', granted: true, at: '2026-12-08T09:00:00Z', source: 'account', text_version: 'v1' }] });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('Biljett- och truckvyer', () => {
  it('hämtar inga moduldata när läsrätt saknas eller laddas', async () => {
    await render(<TicketScreen eventId="core" permissions={permissions([])} />);
    await render(<TruckScreen eventId="core" permissions={permissions(['ticketing.read'])} />);
    expect(mock.tickets.events).not.toHaveBeenCalled(); expect(mock.trucks.list).not.toHaveBeenCalled();
  });
  it('ger läsare statistik och ärlig information om saknad inkorg utan skrivknappar', async () => {
    await render(<TicketScreen eventId="core" permissions={permissions(['ticketing.read'])} />);
    expect(host.textContent).toContain('Misslyckade jobb2');
    expect(host.textContent).toContain('inte admin läsåtkomst');
    expect(button('Synka produkter')).toBeUndefined(); expect(button('Kör om misslyckat jobb')).toBeUndefined();
  });
  it('köar synk och hindrar dubbla klick medan RPC pågår', async () => {
    let resolve!: () => void; mock.tickets.sync.mockReturnValue(new Promise<void>(r => { resolve = r; }));
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />);
    await click('Synka produkter'); await click('Synka produkter');
    expect(mock.tickets.sync).toHaveBeenCalledTimes(1); expect(mock.tickets.sync).toHaveBeenCalledWith('pretix', 'sync_catalog');
    await act(async () => resolve()); expect(host.textContent).toContain('Åtgärden har tagits emot');
  });
  it('visar misslyckad mutation utan falskt lyckat resultat', async () => {
    mock.tickets.sync.mockRejectedValue(new Error('DB error'));
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />); await click('Synka produkter');
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Åtgärden misslyckades');
    expect(host.textContent).not.toContain('Åtgärden har tagits emot');
  });
  it('skickar känt jobb-ID till den behörighetskontrollerade omkörningen', async () => {
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />);
    const id = '00000000-0000-0000-0000-000000000001'; await value(host.querySelector('input')!, id);
    await submit(host.querySelector('form')!); expect(mock.tickets.requeue).toHaveBeenCalledWith(id);
  });
  it('söker ordrar med filter och öppnar positioner samt begär ordersynk', async () => {
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />); await click('Ordrar');
    await value(host.querySelector('input[type=search]')!, 'Anna'); await submit(host.querySelector('form')!);
    expect(mock.tickets.orders).toHaveBeenLastCalledWith('pretix', 'Anna', '', 'live', 0, expect.any(AbortSignal));
    await value(host.querySelector('form select')!, 'p');
    expect(mock.tickets.orders).toHaveBeenLastCalledWith('pretix', 'Anna', 'p', 'live', 0, expect.any(AbortSignal));
    await click('Order ABC12'); expect(host.textContent).toContain('Biljett 123'); await click('Begär ordersynk');
    expect(mock.tickets.sync).toHaveBeenCalledWith('pretix', 'sync_order', 'ABC12');
  });
  it('tar emot textskanner och visar synkstatus utan möjlighet till lokal incheckning', async () => {
    await render(<CheckinView repo={mock.tickets} id="pretix" />);
    await value(host.querySelector('input')!, 'ABC12'); await submit(host.querySelector('form')!);
    expect(mock.tickets.lookup).toHaveBeenCalledWith('pretix', 'ABC12', expect.any(AbortSignal));
    expect(host.textContent).toContain('Incheckad enligt senaste synk'); expect(host.textContent).toContain('Registrera in- och utpassage i pretixSCAN');
    expect(button('Checka in')).toBeUndefined();
  });
  it('avvisar QR-hemlighet utan att slå upp eller återge den', async () => {
    await render(<CheckinView repo={mock.tickets} id="pretix" />);
    await value(host.querySelector('input')!, 'https://secret.example/abc'); await submit(host.querySelector('form')!);
    expect(mock.tickets.lookup).not.toHaveBeenCalled(); expect(host.querySelector('[role=alert]')?.textContent).toContain('pretixSCAN');
    expect(host.textContent).not.toContain('secret.example');
  });
  it('visar fel och kan läsa in ett misslyckat eventanrop igen', async () => {
    mock.tickets.events.mockRejectedValueOnce(new Error());
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />);
    expect(host.querySelector('[role=alert]')).not.toBeNull(); await click('Försök igen'); expect(host.textContent).toContain('Live-event');
  });
  it('ignorerar sena svar från föregående event', async () => {
    let resolve!: (events: typeof event[]) => void;
    mock.tickets.events.mockReturnValueOnce(new Promise(r => { resolve = r; })).mockResolvedValue([{ ...event, id: 'new', label: 'Nytt event' }]);
    await render(<TicketScreen eventId="old" permissions={permissions(['*'])} />);
    await render(<TicketScreen eventId="new" permissions={permissions(['*'])} />);
    await act(async () => resolve([{ ...event, label: 'Gammalt event' }]));
    expect(host.textContent).toContain('Nytt event'); expect(host.textContent).not.toContain('Gammalt event');
  });
  it('byter Pretix-event och hämtar inte föregående events arbetsvy', async () => {
    mock.tickets.events.mockResolvedValue([event, { ...event, id: 'test', label: 'Prov', mode: 'test' }]);
    await render(<TicketScreen eventId="core" permissions={permissions(['*'])} />);
    await value(host.querySelector('select')!, 'test');
    expect(mock.tickets.overview).toHaveBeenLastCalledWith('test', expect.any(AbortSignal)); expect(host.textContent).toContain('TESTEVENT');
  });
  it('filtrerar truckprofiler och visar korrekt antal väntande', async () => {
    mock.trucks.list.mockResolvedValue([truck, { ...truck, id: 'two', company: 'Annat åkeri', status: 'approved' }]);
    await render(<TruckScreen eventId="core" permissions={permissions(['truck.moderate'])} />);
    expect(host.textContent).toContain('Väntar på granskning1'); expect(button('Annat åkeri')).toBeUndefined();
    await value(host.querySelector('select')!, ''); await value(host.querySelector('input')!, 'Annat');
    expect(button('Annat åkeri')).toBeDefined(); expect(button('Åkeriet')).toBeUndefined();
  });
  it('spärrar egenmoderering och visar samtyckeshistorik samt publik förhandsvisning', async () => {
    await render(<TruckScreen eventId="core" permissions={permissions(['truck.moderate'])} />, 'owner'); await click('Åkeriet');
    expect(host.textContent).toContain('Du äger profilen'); expect(button('Godkänn och publicera')).toBeUndefined();
    expect(host.textContent).toContain('Samtyckeshistorik (1)');
    const preview = host.querySelector('[aria-label="Förhandsvisning av publik profil"]')!;
    expect(preview.textContent).toContain('Volvo FH'); expect(preview.textContent).not.toContain('HEMLIG123'); expect(preview.querySelector('a')).toBeNull();
  });
  it('kräver anledning vid avslag och skickar den till modererings-RPC', async () => {
    await render(<TruckScreen eventId="core" permissions={permissions(['truck.moderate'])} />); await click('Åkeriet');
    expect(button('Avslå profil').disabled).toBe(true);
    await value(host.querySelector('textarea')!, 'Bilden tillhör ett annat fordon'); await click('Avslå profil');
    expect(mock.trucks.moderate).toHaveBeenCalledWith(truck, 'moderator', 'rejected', 'Bilden tillhör ett annat fordon');
  });
  it('godkänner endast från vänteläge och spärrar saknat samtycke', async () => {
    mock.trucks.list.mockResolvedValue([{ ...truck, public_consent: false }]);
    await render(<TruckScreen eventId="core" permissions={permissions(['*'])} />); await click('Åkeriet');
    expect(button('Godkänn och publicera').disabled).toBe(true); expect(mock.trucks.moderate).not.toHaveBeenCalled();
  });
  it('tillåter HTTPS-länkar utan inbäddade användaruppgifter', () => {
    expect(safeUrl('https://example.test/a')).toBe('https://example.test/a');
    expect(safeUrl('https://user:pass@example.test')).toBeUndefined(); expect(safeUrl('data:text/html,test')).toBeUndefined(); expect(safeUrl('javascript:alert(1)')).toBeUndefined();
  });
});
