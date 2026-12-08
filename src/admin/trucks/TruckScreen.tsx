import { useCallback, useMemo, useState } from 'react';
import { useAdminAuth } from '../auth-context';
import type { Permissions } from '../usePermissions';
import { time, useResource } from '../tickets/model';
import { useAction } from '../tickets/useAction';
import { truckRepository } from './repository';
import type { Truck } from './types';
import { safeUrl } from './model';
import '../tickets/tickets.css';
const statuses = { incomplete: 'Ofullständig', pending_approval: 'Väntar på granskning', approved: 'Godkänd', rejected: 'Avslagen', hidden: 'Dold' };
const scopes = { public_profile: 'Publik profil', public_registration: 'Publikt registreringsnummer', photo_use: 'Bildanvändning' };
function TruckDetail({ truck, repo, userId, reload }: { truck: Truck; repo: ReturnType<typeof truckRepository>; userId: string; reload: () => void }) {
  const load = useCallback((signal: AbortSignal) => repo.detail(truck.id, signal), [repo, truck.id]);
  const resource = useResource(load);
  const action = useAction();
  const [reason, setReason] = useState('');
  const own = truck.owner_id === userId;
  const ready = truck.public_consent && !truck.anonymized_at && (truck.source === 'manual' || truck.ticket_eligible);
  return <section className="ticket-panel"><h2>{truck.company || [truck.brand, truck.model].filter(Boolean).join(' ') || 'Truckprofil'}</h2><p>{statuses[truck.status]} · Uppdaterad: {time(truck.updated_at)}</p>
    <p>Publicering: {truck.is_public ? 'Markerad som publik; pub-vyn kontrollerar även aktuell biljett och eventstatus.' : 'Inte publik'}</p>
    <h3>Samtycke</h3><p>Publik profil: {truck.public_consent ? 'Ja' : 'Nej'} · Publikt registreringsnummer: {truck.public_registration ? 'Ja' : 'Nej'}</p>
    <p>Samtyckesversion: {truck.consent_text_version || 'Saknas'} · Lämnat: {time(truck.consent_at)} · Återkallat: {time(truck.consent_withdrawn_at)}</p>
    <p>Samtycke lämnas eller återkallas av ägaren. Moderering ändrar inte samtycket.</p>
    {resource.loading && <p role="status">Hämtar profilunderlag…</p>}{resource.error && <p role="alert">{resource.error}<button onClick={resource.reload}>Försök igen</button></p>}
    {resource.data && <><details><summary>Samtyckeshistorik ({resource.data.consents.length})</summary>{resource.data.consents.length ? <ul>{resource.data.consents.map(c => <li key={c.id}>{scopes[c.scope]}: {c.granted ? 'Lämnat' : 'Återkallat'} · {time(c.at)} · Version {c.text_version || 'saknas'} · Källa {c.source === 'account' ? 'Ägarkonto' : c.source === 'pretix_answer' ? 'Pretix-svar' : 'Anonymisering'}</li>)}</ul> : <p>Ingen historik tillgänglig.</p>}</details>
      <article className="ticket-panel truck-preview" aria-label="Förhandsvisning av publik profil"><h3>Förhandsvisning av publik profil</h3><p>Visar profilens publika fält. Publicering kräver även godkännande, samtycke, synligt event och giltigt biljettunderlag.</p>
        {safeUrl(resource.data.images[0]?.public_url ?? null) && <img src={safeUrl(resource.data.images[0]?.public_url ?? null)} alt={`Truck från ${truck.company || truck.brand || 'utställare'}`} loading="lazy" referrerPolicy="no-referrer" />}
        <h4>{[truck.brand, truck.model, truck.year_model].filter(Boolean).join(' ') || 'Fordonsuppgifter saknas'}</h4>
        <p>{[truck.company, truck.driver_name, truck.city, truck.country].filter(Boolean).join(' · ')}</p><p>{truck.description}</p>
        <p>{[truck.engine_type, truck.engine_power, truck.body_type, truck.category, truck.competition_class].filter(Boolean).join(' · ')}</p>
        <p>{[truck.truck_number && `Truck ${truck.truck_number}`, truck.area].filter(Boolean).join(' · ')}</p>
        {truck.public_registration && <p>Registreringsnummer: {truck.reg_number}</p>}
        {(['website', 'instagram', 'facebook'] as const).map(key => safeUrl(truck[key]) && <p key={key}><a href={safeUrl(truck[key])} target="_blank" rel="noopener noreferrer">{key === 'website' ? 'Webbplats' : key === 'instagram' ? 'Instagram' : 'Facebook'}</a></p>)}{truck.photographer && <p>Foto: {truck.photographer}</p>}
      </article></>}
    <h3>Moderering</h3>{action.feedback}{truck.moderation_note && <p>Senaste anledning: {truck.moderation_note}</p>}
    {own ? <p>Du äger profilen och får inte moderera den.</p> : <form onSubmit={e => e.preventDefault()}><fieldset disabled={action.busy || !userId}><legend>Granska profil</legend><label>Anledning (krävs vid avslag och döljning)<textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} /></label>
      <p>Servern kontrollerar även köparens verifierade e-post och att profilen är komplett. Godkännande publicerar profilen när alla villkor uppfylls.</p>
      <div className="ticket-filters"><button type="button" disabled={truck.status !== 'pending_approval' || !ready || !resource.data} onClick={() => void action.run(() => repo.moderate(truck, userId, 'approved', reason), reload)}>Godkänn och publicera</button><button type="button" disabled={truck.status !== 'pending_approval' || !reason.trim()} onClick={() => void action.run(() => repo.moderate(truck, userId, 'rejected', reason), reload)}>Avslå profil</button><button type="button" disabled={truck.status === 'hidden' || !reason.trim()} onClick={() => void action.run(() => repo.moderate(truck, userId, 'hidden', reason), reload)}>Dölj profil</button></div>
      {!ready && <p>Samtycke eller giltigt biljettunderlag saknas, eller profilen är anonymiserad. Godkännande är spärrat.</p>}
    </fieldset></form>}
  </section>;
}
function TruckWorkspace({ eventId, permissions }: { eventId: string; permissions: Permissions }) {
  const { client, session } = useAdminAuth();
  const repo = useMemo(() => truckRepository(client, eventId), [client, eventId]);
  const load = useCallback((signal: AbortSignal) => repo.list(signal), [repo]);
  const resource = useResource(load);
  const [status, setStatus] = useState('pending_approval');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  if (permissions.status !== 'ready' || !permissions.can('truck.moderate')) return <p>Du saknar behörighet att moderera truckprofiler.</p>;
  const truck = resource.data?.find(t => t.id === selected);
  const query = search.trim().toLocaleLowerCase('sv-SE');
  const visible = resource.data?.filter(t => (!status || t.status === status) && (!query || [t.company, t.brand, t.model, t.reg_number, t.truck_number, t.driver_name].some(value => value?.toLocaleLowerCase('sv-SE').includes(query)))) ?? [];
  return <section className="tickets"><h1>Truckprofiler</h1><button onClick={resource.reload}>Läs in profiler igen</button>{resource.loading && <p role="status">Hämtar truckprofiler…</p>}{resource.error && <p role="alert">{resource.error}</p>}
    {resource.data && <div className="ticket-metrics">{(['pending_approval', 'approved', 'rejected'] as const).map(s => <article className="ticket-panel" key={s}><h2>{statuses[s]}</h2><strong>{resource.data?.filter(t => t.status === s).length}</strong></article>)}</div>}
    <div className="ticket-filters"><label>Sök truckprofil<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label><label>Profilstatus<select value={status} onChange={e => setStatus(e.target.value)}><option value="">Alla statusar</option>{Object.entries(statuses).map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label></div>
    {resource.data && !visible.length && <p>Inga profiler matchar filtren.</p>}
    {visible.map(t => <article className="ticket-panel" key={t.id}><button aria-expanded={selected === t.id} onClick={() => setSelected(selected === t.id ? '' : t.id)}>{t.company || [t.brand, t.model].filter(Boolean).join(' ') || 'Truckprofil'}{t.truck_number ? ` · ${t.truck_number}` : ''}</button><p>{statuses[t.status]} · Publikt samtycke: {t.public_consent ? 'Ja' : 'Nej'}</p></article>)}
    {truck && <TruckDetail key={`${truck.id}:${truck.updated_at}`} truck={truck} repo={repo} userId={session?.user.id ?? ''} reload={resource.reload} />}
  </section>;
}

export function TruckScreen(props: { eventId: string; permissions: Permissions }) {
  if (props.permissions.status !== 'ready' || !props.permissions.can('truck.moderate')) return <p>Du saknar behörighet att moderera truckprofiler.</p>;
  return <TruckWorkspace key={props.eventId} {...props} />;
}
