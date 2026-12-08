import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdminAuth } from '../auth-context';
import type { Permissions } from '../usePermissions';
import { ticketRepository } from './repository';
import type { TicketRepository } from './repository';
import type { PretixEvent } from './types';
import { fresh, time, useResource } from './model';
import { useAction } from './useAction';
import { OrdersView } from './OrdersView';
import { CheckinView } from './CheckinView';
import './tickets.css';
function Overview({ repo, event, canWrite }: { repo: TicketRepository; event: PretixEvent; canWrite: boolean }) {
  const load = useCallback((signal: AbortSignal) => repo.overview(event.id, signal), [repo, event.id]);
  const resource = useResource(load);
  const action = useAction();
  const [jobId, setJobId] = useState('');
  // Uppdaterar även åldersmarkeringarna när vyn ligger öppen vid grinden.
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(timer); }, []);
  const data = resource.data;
  const health = data?.health;
  const enabled = health?.sync_enabled ?? event.sync_enabled;
  return <section><h2>Biljettöversikt</h2><button onClick={resource.reload}>Läs in översikten igen</button>
    {resource.loading && <p role="status">Hämtar biljettöversikt…</p>}{resource.error && <p role="alert">{resource.error}</p>}{action.feedback}
    {data && <>
      <div className="ticket-metrics"><article className="ticket-panel"><h3>Produkter</h3><strong>{data.products.length}</strong></article><article className="ticket-panel"><h3>Kvoter</h3><strong>{data.quotas.length}</strong></article><article className="ticket-panel"><h3>Misslyckade jobb</h3><strong>{health?.dead_jobs ?? 'Okänt'}</strong></article></div>
      <h3>Produkter</h3>{!data.products.length && <p>Inga produkter synkade.</p>}
      <div className="ticket-metrics">{data.products.map(product => <article className="ticket-panel" key={product.pretix_item_id}><h4>{product.name}</h4><p>{product.default_price} {product.currency} · {product.active ? 'Aktiv' : 'Inaktiv'}</p><p>Produkt-ID: {product.pretix_item_id}</p><p>Kvoter: {data.quotas.filter(q => q.item_ids.includes(product.pretix_item_id)).map(q => q.name).join(', ') || 'Ingen direkt produktkvot; kontrollera variationskvoter nedan.'}</p></article>)}</div>
      <h3>Sålda och kvar per kvot</h3><p>Kvoter kan delas mellan produkter och variationer. Antalen ska inte summeras. Sålda avser Pretix räknare för betalda positioner.</p>
      {!data.quotas.length && <p>Inga kvoter synkade.</p>}
      <div className="ticket-metrics">{data.quotas.map(quota => <article className="ticket-panel" key={quota.pretix_quota_id}><h4>{quota.name}</h4><p>Sålda: {quota.paid_orders ?? 'Okänt'} · Reserverade: {quota.pending_orders ?? 'Okänt'}</p><p>Kvar: {fresh(quota.availability_synced_at, 120, now) ? quota.available_number ?? 'Okänt' : 'Okänt (inaktuell synk)'} · Kapacitet: {quota.size ?? 'Obegränsad'}{quota.closed && ' · STÄNGD'}</p><p>Produkter: {quota.item_ids.join(', ') || 'Inga'} · Variationer: {quota.variation_ids.join(', ') || 'Inga'}</p><p>Mätt: {time(quota.availability_synced_at)}</p></article>)}</div>
      <h3>Incheckning per lista</h3><p>Listorna kan innehålla samma biljetter och summeras därför inte. Testordrar ingår inte i live-statistiken.</p>
      {!data.stats.length && <p>Ingen incheckningsstatistik tillgänglig.</p>}
      <div className="ticket-metrics">{data.stats.map(stat => <article key={stat.pretix_list_id} className="ticket-panel"><h4>Lista {stat.pretix_list_id}</h4><p>Incheckade: {stat.checkin_count} av {stat.position_count} · Inne: {stat.inside_count ?? 'Okänt'}</p><p>{time(stat.captured_at)}{!fresh(stat.captured_at, 90, now) && ' · Inaktuellt underlag'}</p></article>)}</div>
    </>}
    <h3>Synkstatus</h3>
    {!health ? <p>Hälsounderlag saknas.</p> : <dl className="ticket-panel"><dt>Synk</dt><dd>{enabled ? 'Aktiverad' : 'Avstängd'}</dd><dt>Senaste orderpollning</dt><dd>{time(health.last_poll_at)}</dd><dt>Senaste webhook</dt><dd>{time(health.last_webhook_at)}</dd><dt>Senaste kvotsynk</dt><dd>{time(health.last_quota_sync_at)}</dd><dt>Äldsta väntande jobb</dt><dd>{time(health.oldest_pending_at)}</dd><dt>Senaste avstämning</dt><dd>{time(health.last_reconcile_at)} · {health.last_reconcile_ok === null ? 'Okänt' : health.last_reconcile_ok ? 'Utan avvikelse' : 'Avvikelse'}</dd><dt>Senaste autentiseringsfel</dt><dd>{time(health.last_auth_error_at)}</dd></dl>}
    {canWrite && <fieldset disabled={action.busy || !enabled}><legend>Begär synk</legend><div className="ticket-filters"><button onClick={() => void action.run(() => repo.sync(event.id, 'sync_catalog'), resource.reload)}>Synka produkter</button><button onClick={() => void action.run(() => repo.sync(event.id, 'backfill_orders'), resource.reload)}>Synka alla ordrar</button><button onClick={() => void action.run(() => repo.sync(event.id, 'reconcile'), resource.reload)}>Begär avstämning</button></div></fieldset>}
    <h3>Webhook-inkorg och felkö</h3><p>Antalet misslyckade jobb visas ovan. Den valda migrationen ger inte admin läsåtkomst till webhook-inkorgen eller felraderna. Detaljer och felmeddelanden kan därför inte visas här.</p>
    {canWrite && <form onSubmit={e => { e.preventDefault(); void action.run(() => repo.requeue(jobId.trim()), resource.reload); }}><fieldset disabled={action.busy || !enabled}><legend>Kör om ett känt misslyckat jobb</legend><label>Jobb-ID från driftansvarig<input value={jobId} onChange={e => setJobId(e.target.value)} required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" /></label><p>Servern kontrollerar jobbets event, status och din behörighet. Endast avslutade misslyckade jobb kan köas om.</p><button>Kör om misslyckat jobb</button></fieldset></form>}
  </section>;
}
function EventWorkspace({ repo, event, permissions }: { repo: TicketRepository; event: PretixEvent; permissions: Permissions }) {
  const [view, setView] = useState('overview');
  return <><p>{event.mode === 'test' || event.testmode ? 'TESTEVENT – håll testdata åtskilda från live.' : 'Live-event'} · {event.label}</p>
    <nav className="ticket-filters" aria-label="Biljettvyer">{[['overview', 'Översikt och synk'], ['orders', 'Ordrar'], ['checkin', 'Incheckningsunderlag']].map(([key, title]) => <button key={key} aria-current={view === key ? 'page' : undefined} onClick={() => setView(key)}>{title}</button>)}</nav>
    {view === 'overview' ? <Overview repo={repo} event={event} canWrite={permissions.can('ticketing.write')} /> : view === 'orders' ? <OrdersView repo={repo} id={event.id} canWrite={permissions.can('ticketing.write') && event.sync_enabled} /> : <CheckinView repo={repo} id={event.id} />}
  </>;
}
function TicketWorkspace({ eventId, permissions }: { eventId: string; permissions: Permissions }) {
  const { client } = useAdminAuth();
  const repo = useMemo(() => ticketRepository(client, eventId), [client, eventId]);
  const load = useCallback((signal: AbortSignal) => repo.events(signal), [repo]);
  const resource = useResource(load);
  const [selected, setSelected] = useState('');
  const event = resource.data?.find(e => e.id === selected) ?? resource.data?.find(e => e.mode === 'live' && !e.testmode) ?? resource.data?.[0];
  if (permissions.status !== 'ready' || !permissions.can('ticketing.read')) return <p>Du saknar behörighet att läsa biljetter.</p>;
  return <section className="tickets"><h1>Biljetter</h1>{resource.loading && <p role="status">Hämtar Pretix-event…</p>}{resource.error && <p role="alert">{resource.error}<button onClick={resource.reload}>Försök igen</button></p>}
    {resource.data?.length === 0 && <p>Inget Pretix-event är kopplat till valt event.</p>}
    {event && <><label>Pretix-event<select value={event.id} onChange={e => setSelected(e.target.value)}>{resource.data?.map(e => <option value={e.id} key={e.id}>{e.label} ({e.mode === 'test' || e.testmode ? 'test' : 'live'})</option>)}</select></label><EventWorkspace key={event.id} repo={repo} event={event} permissions={permissions} /></>}
  </section>;
}

export function TicketScreen(props: { eventId: string; permissions: Permissions }) {
  if (props.permissions.status !== 'ready' || !props.permissions.can('ticketing.read')) return <p>Du saknar behörighet att läsa biljetter.</p>;
  return <TicketWorkspace key={props.eventId} {...props} />;
}
