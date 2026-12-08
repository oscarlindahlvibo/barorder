import { describe, expect, it, vi } from 'vitest';
import type { AdminClient } from '../data/client';
import { allRows, ticketRepository } from './repository';
import { fresh, searchFilter } from './model';
import { truckRepository } from '../trucks/repository';
import type { Truck } from '../trucks/types';
function clientMock() {
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), single: vi.fn().mockReturnThis(),
    then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  const from = vi.fn(() => query);
  const rpc = vi.fn(() => query);
  const schema = vi.fn(() => ({ from, rpc }));
  return { client: { schema } as unknown as AdminClient, schema, from, rpc, query };
}
describe('Eventbundna biljett- och truckkontrakt', () => {
  it('filtrerar Pretix-kopplingar på core-event och väljer inga tokenkolumner', async () => {
    const m = clientMock();
    await ticketRepository(m.client, 'core-event').events(new AbortController().signal);
    expect(m.schema).toHaveBeenCalledWith('ticketing');
    expect(m.query.eq).toHaveBeenCalledWith('event_id', 'core-event');
    expect(m.query.select.mock.calls[0][0]).not.toMatch(/token|\*/);
  });
  it('söker och filtrerar ordrar på servern, inklusive eventscope och testläge', async () => {
    const m = clientMock(); const signal = new AbortController().signal;
    await ticketRepository(m.client, 'event').orders('pretix', 'AB12', 'p', 'live', 2, signal);
    expect(m.query.eq.mock.calls).toEqual([['pretix_event_id', 'pretix'], ['status_code', 'p'], ['testmode', false]]);
    expect(m.query.is).toHaveBeenCalledWith('deleted_in_pretix_at', null);
    expect(m.query.range).toHaveBeenCalledWith(80, 120);
    expect(m.query.or).toHaveBeenCalledWith(searchFilter('AB12'));
    expect(m.query.abortSignal).toHaveBeenCalledWith(signal);
  });
  it('citerar filtertecken och tar bort wildcard från söktext', () => {
    expect(searchFilter('a,b)"\\%_*')).toBe('pretix_order_id.ilike."%a,b)\\"\\\\%",name.ilike."%a,b)\\"\\\\%",email.ilike."%a,b)\\"\\\\%"');
  });
  it('paginerar även om servern kapar svar före den begärda sidstorleken', async () => {
    const read = vi.fn().mockResolvedValueOnce({ data: [1, 2], error: null }).mockResolvedValueOnce({ data: [3], error: null }).mockResolvedValueOnce({ data: [], error: null });
    expect(await allRows(read, new AbortController().signal)).toEqual([1, 2, 3]);
    expect(read.mock.calls).toEqual([[0, 499], [2, 501], [3, 502]]);
  });
  it('slutar vid avbrott och släpper inte igenom databasfel', async () => {
    const controller = new AbortController(); controller.abort(); const read = vi.fn();
    await expect(allRows(read, controller.signal)).rejects.toThrow('Avbruten'); expect(read).not.toHaveBeenCalled();
    await expect(allRows(vi.fn().mockResolvedValue({ data: [], error: { message: 'privat' } }), new AbortController().signal)).rejects.toThrow('Åtgärden misslyckades');
  });
  it('gör enbart auktoriserbara RPC-anrop för synk och omkörning', async () => {
    const m = clientMock(); const repo = ticketRepository(m.client, 'event');
    await repo.sync('pretix', 'sync_order', 'ABC12');
    expect(m.rpc).toHaveBeenCalledWith('integration_request_sync', { p_event: 'pretix', p_kind: 'sync_order', p_code: 'ABC12' });
    const id = '00000000-0000-0000-0000-000000000001'; await repo.requeue(id);
    expect(m.rpc).toHaveBeenCalledWith('integration_requeue_dead', { p_id: id });
    expect(() => repo.requeue('fel')).toThrow('UUID');
  });
  it('avvisar QR-hemligheter utan databasuppslag', async () => {
    const m = clientMock();
    await expect(ticketRepository(m.client, 'event').lookup('pretix', 'https://qr.example/secret', new AbortController().signal)).rejects.toThrow('ordernummer');
    expect(m.from).not.toHaveBeenCalled();
  });
  it('skyddar mot egenmoderering, annat event och avslag utan anledning', async () => {
    const m = clientMock(); const repo = truckRepository(m.client, 'event');
    const truck = { id: 'truck', event_id: 'event', owner_id: 'owner', status: 'pending_approval' } as Truck;
    await expect(repo.moderate(truck, 'owner', 'approved', '')).rejects.toThrow();
    await expect(repo.moderate({ ...truck, event_id: 'other' }, 'moderator', 'approved', '')).rejects.toThrow();
    await expect(repo.moderate(truck, 'moderator', 'rejected', '  ')).rejects.toThrow('Anledning');
    expect(m.rpc).not.toHaveBeenCalled();
    await repo.moderate(truck, 'moderator', 'rejected', ' Fel underlag ');
    expect(m.rpc).toHaveBeenCalledWith('moderate_truck', { p_id: 'truck', p_status: 'rejected', p_reason: 'Fel underlag' });
  });
  it('visar aldrig gammalt, saknat eller framtida kvotunderlag som aktuellt', () => {
    const now = Date.parse('2026-12-08T10:00:00Z');
    expect(fresh(null, 120, now)).toBe(false); expect(fresh('invalid', 120, now)).toBe(false);
    expect(fresh('2026-12-08T09:57:59Z', 120, now)).toBe(false);
    expect(fresh('2026-12-08T10:05:00Z', 120, now)).toBe(false);
    expect(fresh('2026-12-08T09:59:00Z', 120, now)).toBe(true);
  });
});
