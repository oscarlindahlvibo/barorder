import { useCallback, useState } from 'react';
import type { TicketRepository } from './repository';
import type { Order } from './types';
import { orderStatus, time, useResource } from './model';
import { PositionCard } from './controls';
import { useAction } from './useAction';
function Detail({ repo, id, order, canWrite }: { repo: TicketRepository; id: string; order: Order; canWrite: boolean }) {
  const load = useCallback((signal: AbortSignal) => repo.positions(id, order.id, signal), [repo, id, order.id]);
  const resource = useResource(load);
  const action = useAction();
  return <div>{action.feedback}{canWrite && <button disabled={action.busy} onClick={() => void action.run(() => repo.sync(id, 'sync_order', order.pretix_order_id), resource.reload)}>Begär ordersynk</button>}<p>{order.email || 'E-post saknas'} · {order.require_approval ? 'Kräver godkännande i Pretix' : 'Kräver inte godkännande i Pretix'}</p>
    {resource.loading && <p role="status">Hämtar biljetter…</p>}{resource.error && <p role="alert">{resource.error}<button onClick={resource.reload}>Försök igen</button></p>}
    {resource.data?.map(p => <PositionCard key={p.id} position={p} />)}{resource.data?.length === 0 && <p>Inga biljettpositioner.</p>}</div>;
}
export function OrdersView({ repo, id, canWrite }: { repo: TicketRepository; id: string; canWrite: boolean }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', mode: 'live', page: 0 });
  const [open, setOpen] = useState<string>();
  const load = useCallback((signal: AbortSignal) => repo.orders(id, filters.search, filters.status, filters.mode, filters.page, signal), [repo, id, filters]);
  const resource = useResource(load);
  return <section><h2>Ordrar</h2><form className="ticket-filters" onSubmit={event => { event.preventDefault(); setFilters({ ...filters, search, page: 0 }); setOpen(undefined); }}>
    <label>Sök order, namn eller e-post<input type="search" value={search} maxLength={160} onChange={event => setSearch(event.target.value)} /></label><button>Sök ordrar</button>
    <label>Orderstatus<select value={filters.status} onChange={event => { setFilters({ ...filters, status: event.target.value, page: 0 }); setOpen(undefined); }}><option value="">Alla statusar</option>{Object.entries(orderStatus).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
    <label>Ordertyp<select value={filters.mode} onChange={event => { setFilters({ ...filters, mode: event.target.value, page: 0 }); setOpen(undefined); }}><option value="live">Ordinarie</option><option value="test">Testordrar</option><option value="all">Alla</option></select></label>
  </form>
    {resource.loading && <p role="status">Hämtar ordrar…</p>}{resource.error && <p role="alert">{resource.error}</p>}
    <button onClick={resource.reload}>Uppdatera ordrar</button>
    {resource.data?.length === 0 && <p>Inga ordrar matchar sökningen.</p>}
    {resource.data?.slice(0, 40).map(order => <article className="ticket-panel" key={order.id}>
      <h3><button aria-expanded={open === order.id} onClick={() => setOpen(open === order.id ? undefined : order.id)}>Order {order.pretix_order_id}</button></h3>
      <p>{order.name || 'Namn saknas'} · {orderStatus[order.status_code]}{order.testmode && ' · TESTORDER'} · {order.total} {order.currency}</p><p>Ändrad: {time(order.pretix_last_modified)}</p>
      {open === order.id && <Detail repo={repo} id={id} order={order} canWrite={canWrite} />}
    </article>)}
    <nav className="ticket-filters" aria-label="Ordersidor"><button disabled={!filters.page || resource.loading} onClick={() => { setFilters({ ...filters, page: filters.page - 1 }); setOpen(undefined); }}>Föregående</button><span>Sida {filters.page + 1}</span><button disabled={!resource.data || resource.data.length <= 40} onClick={() => { setFilters({ ...filters, page: filters.page + 1 }); setOpen(undefined); }}>Nästa</button></nav>
  </section>;
}
