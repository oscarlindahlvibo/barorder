import type { AdminClient } from '../data/client';
import { moduleClient } from './types';
import type { Order } from './types';
import { searchFilter } from './model';
export async function result<T>(request: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const response = await request;
  if (response.error || response.data === null) throw new Error('Åtgärden misslyckades. Kontrollera anslutning och behörighet.');
  return response.data;
}
/** Paginerar även när PostgREST använder en lägre maxgräns än klienten. */
export async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, signal: AbortSignal) {
  const rows: T[] = [];
  while (!signal.aborted) {
    const page = await result(read(rows.length, rows.length + 499));
    if (!page.length) return rows;
    rows.push(...page);
  }
  throw new DOMException('Avbruten', 'AbortError');
}
const orderColumns = 'id,pretix_event_id,pretix_order_id,status_code,testmode,total,currency,name,email,require_approval,pretix_last_modified,deleted_in_pretix_at,anonymized_at';
const positionColumns = 'id,order_id,pretix_position_id,positionid,item_id,attendee_name,canceled,missing_in_pretix,blocked,checked_in,last_checkin_type,checkins_synced_at,valid_from,valid_until';
export function ticketRepository(client: AdminClient, eventId: string) {
  const db = moduleClient(client).schema('ticketing');
  return {
    events: (signal: AbortSignal) => allRows((from, to) => db.from('pretix_events').select('id,event_id,label,mode,testmode,sync_enabled,last_catalog_sync_at,last_quota_sync_at').eq('event_id', eventId).order('id').range(from, to).abortSignal(signal), signal),
    overview: async (id: string, signal: AbortSignal) => {
      const [products, quotas, stats, health] = await Promise.all([
        allRows((from, to) => db.from('pretix_items').select('pretix_item_id,name,default_price,currency,active,role').eq('pretix_event_id', id).order('pretix_item_id').range(from, to).abortSignal(signal), signal),
        allRows((from, to) => db.from('pretix_quotas').select('pretix_quota_id,name,size,closed,item_ids,variation_ids,available_number,paid_orders,pending_orders,availability_synced_at').eq('pretix_event_id', id).order('pretix_quota_id').range(from, to).abortSignal(signal), signal),
        allRows((from, to) => db.from('checkin_stats_current').select('pretix_list_id,checkin_count,position_count,inside_count,captured_at').eq('pretix_event_id', id).order('pretix_list_id').range(from, to).abortSignal(signal), signal),
        result(db.rpc('get_integration_health', { p_event: id }).abortSignal(signal)),
      ]);
      return { products, quotas, stats, health: health[0] };
    },
    orders: async (id: string, search: string, status: string, mode: string, page: number, signal: AbortSignal) => {
      let query = db.from('pretix_orders').select(orderColumns).eq('pretix_event_id', id).is('deleted_in_pretix_at', null);
      if (search.trim()) query = query.or(searchFilter(search.trim()));
      if (status && ['n', 'p', 'e', 'c'].includes(status)) query = query.eq('status_code', status as Order['status_code']);
      if (mode !== 'all') query = query.eq('testmode', mode === 'test');
      // Extra rad visar nästa sida utan att påstå ett ofullständigt totalantal.
      return result(query.order('pretix_last_modified', { ascending: false }).order('id').range(page * 40, page * 40 + 40).abortSignal(signal));
    },
    positions: (id: string, order: string, signal: AbortSignal) => allRows((from, to) => db.from('pretix_order_positions').select(positionColumns).eq('pretix_event_id', id).eq('order_id', order).order('pretix_position_id').range(from, to).abortSignal(signal), signal),
    lookup: async (id: string, input: string, signal: AbortSignal) => {
      const code = input.trim().toUpperCase();
      if (!/^[A-Z0-9]{1,32}$/.test(code)) throw new Error('Ange ett ordernummer eller numeriskt biljett-ID.');
      const orders = await result(db.from('pretix_orders').select(orderColumns).eq('pretix_event_id', id).eq('pretix_order_id', code).is('deleted_in_pretix_at', null).abortSignal(signal));
      let positions = /^\d+$/.test(code) && Number.isSafeInteger(Number(code))
        ? await result(db.from('pretix_order_positions').select(positionColumns).eq('pretix_event_id', id).eq('pretix_position_id', Number(code)).abortSignal(signal)) : [];
      if (orders.length) positions = await allRows((from, to) => db.from('pretix_order_positions').select(positionColumns).eq('pretix_event_id', id).in('order_id', orders.map(o => o.id)).order('pretix_position_id').range(from, to).abortSignal(signal), signal);
      const missing = positions.filter(p => !orders.some(o => o.id === p.order_id)).map(p => p.order_id);
      const extra: Order[] = missing.length ? await result(db.from('pretix_orders').select(orderColumns).eq('pretix_event_id', id).in('id', missing).is('deleted_in_pretix_at', null).abortSignal(signal)) : [];
      return { orders: [...orders, ...extra], positions };
    },
    sync: (id: string, kind: 'sync_catalog' | 'sync_order' | 'backfill_orders' | 'reconcile', code?: string) => result(db.rpc('integration_request_sync', { p_event: id, p_kind: kind, ...(code ? { p_code: code } : {}) })),
    requeue: (id: string) => {
      if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) throw new Error('Ange ett giltigt jobb-ID (UUID).');
      return result(db.rpc('integration_requeue_dead', { p_id: id }));
    },
  };
}
export type TicketRepository = ReturnType<typeof ticketRepository>;
