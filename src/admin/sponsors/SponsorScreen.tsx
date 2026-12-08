import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAdminAuth } from '../auth-context';
import type { DealStage } from '../data/database.types';
import { sponsorRepository } from '../data/sponsorRepository';
import type { Company, Deal, Overview } from '../data/sponsorRepository';
import type { Permissions } from '../usePermissions';
import { CompanyDetail } from './CompanyDetail';
import { Pipeline } from './Pipeline';
import { submitForm } from './controls';
import type { Actions } from './controls';
import { formatTime, localDateTime, localTimeZone, optional, required, timeValue, todayReminders, useLoad, webUrl } from './model';
import './sponsors.css';

const views = [['pipeline', 'Pipeline'], ['companies', 'Företag'], ['today', 'Idag']] as const;
const lostReasons = [
  ['price', 'Pris'], ['no_budget', 'Saknar budget'], ['timing', 'Fel tidpunkt'],
  ['chose_other_event', 'Valde annat event'], ['no_response', 'Uteblivet svar'], ['not_a_fit', 'Passar inte'],
  ['internal_policy', 'Intern policy'], ['other', 'Annat'],
];

type CompanyFilters = { search: string; stage: string; packageId: string };
function Companies({ data, actions, create, open, filters, setFilters }: {
  data: Overview; actions: Actions; create: (form: FormData) => Promise<void>; open: (id: string) => void;
  filters: CompanyFilters; setFilters: (filters: CompanyFilters) => void;
}) {
  const { search, stage, packageId } = filters;
  const dealsByCompany = new Map<string, Deal[]>();
  for (const deal of data.deals) {
    const group = dealsByCompany.get(deal.company_id) ?? [];
    group.push(deal);
    dealsByCompany.set(deal.company_id, group);
  }
  const query = search.trim().toLocaleLowerCase('sv-SE');
  const visible = data.companies.filter(company => {
    const deals = dealsByCompany.get(company.id) ?? [];
    return [company.name, company.org_number, company.website].some(value => value?.toLocaleLowerCase('sv-SE').includes(query))
      && (stage === 'none' ? deals.length === 0 && !packageId
        : (!stage && !packageId) || deals.some(deal => (!stage || deal.stage === stage) && (!packageId || deal.package_id === packageId)));
  }).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  const stageLabels = new Map(data.stages.map(item => [item.stage, item.label]));
  return <section>
    <div className="sponsor-filters">
      <label>Sök företag<input type="search" value={search} onChange={event => setFilters({ ...filters, search: event.target.value })} placeholder="Namn, organisationsnummer eller webbplats" /></label>
      <label>Stadium<select value={stage} onChange={event => setFilters({ ...filters, stage: event.target.value })}>
        <option value="">Alla stadier</option><option value="none">Utan affär</option>
        {data.stages.map(item => <option key={item.stage} value={item.stage}>{item.label}</option>)}
      </select></label>
      <label>Paket<select value={packageId} onChange={event => setFilters({ ...filters, packageId: event.target.value })}>
        <option value="">Alla paket</option>
        {data.packages.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
    </div>
    {actions.canWrite && <details className="sponsor-panel">
      <summary>Lägg till företag</summary>
      <form className="sponsor-form" onSubmit={event => submitForm(event, actions, create, 'Företaget har lagts till.', true)}>
        <fieldset disabled={actions.busy}>
          <label>Företagsnamn<input name="name" required /></label>
          <label>Organisationsnummer<input name="org" /></label>
          <label>Webbplats<input name="website" type="url" placeholder="https://" /></label>
          <button>Spara företag</button>
        </fieldset>
      </form>
    </details>}
    {visible.length ? <ul className="sponsor-list">{visible.map(company => {
      const companyDeals = dealsByCompany.get(company.id) ?? [];
      return <li key={company.id} className="sponsor-panel sponsor-row">
        <button type="button" className="sponsor-link" onClick={() => open(company.id)}>{company.name}</button>
        {company.org_number && <span>{company.org_number}</span>}
        <span className="sponsor-muted">{companyDeals.length
          ? [...new Set(companyDeals.map(deal => stageLabels.get(deal.stage)))].join(', ') : 'Utan affär'}</span>
      </li>;
    })}</ul> : <p>{data.companies.length ? 'Inga företag matchar filtren.' : 'Inga företag finns för eventet ännu.'}</p>}
  </section>;
}

function Today({ data, actions, open, complete }: {
  data: Overview; actions: Actions; open: (id: string, dealId: string) => void; complete: (id: string) => Promise<void>;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const reminders = todayReminders(data, now);
  const names = new Map(data.companies.map(company => [company.id, company.name]));
  return <div className="sponsor-today">
    {[true, false].map(overdue => <section className="sponsor-panel" key={String(overdue)}>
      <h2>{overdue ? 'Försenade uppföljningar' : 'Förfaller idag'}</h2>
      <ul className="sponsor-list">{reminders.filter(item => item.overdue === overdue).map(item => <li className="sponsor-reminder" key={item.id}>
        <strong>{item.title}</strong>
        <span className={overdue ? 'sponsor-overdue' : 'sponsor-muted'}>{item.due.length === 10 ? item.due : formatTime(item.due)}</span>
        <div className="sponsor-row">
          <button className="sponsor-link" onClick={() => open(item.deal.company_id, item.deal.id)}>{names.get(item.deal.company_id) ?? 'Visa affär'}</button>
          {actions.canWrite && item.task && <button type="button" disabled={actions.busy} onClick={() => {
            const taskId = item.task?.id;
            if (taskId) void actions.run(() => complete(taskId), 'Uppföljningen är klar.');
          }}>Klarmarkera</button>}
        </div>
      </li>)}</ul>
      {!reminders.some(item => item.overdue === overdue) && <p>{overdue ? 'Inga försenade uppföljningar.' : 'Inget mer förfaller idag.'}</p>}
    </section>)}
  </div>;
}

function MovePanel({ deal, target, label, company, busy, cancel, submit, actions, open }: {
  deal: Deal; target: DealStage; label: string; company?: Company; busy: boolean; cancel: () => void;
  submit: (form: FormData) => Promise<void>; actions: Actions; open: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const won = target === 'avtal_klart';
  const nextRequired = ['contacted', 'dialogue', 'offer_sent', 'negotiation'].includes(target);
  return <section className="sponsor-panel sponsor-transition" aria-labelledby="sponsor-move-heading">
    <h2 id="sponsor-move-heading" tabIndex={-1} ref={heading}>{company?.name ?? 'Affär'} – {label}</h2>
    {won && <p>Ange en referens till det manuella beviset om det saknas godkänd offert eller signerat avtal.</p>}
    <form className="sponsor-form" onSubmit={event => submitForm(event, actions, submit, won ? 'Avtalet är klart. Sponsorskap och leveranser har lästs in.' : 'Affären har flyttats.')}>
      <fieldset disabled={busy}>
        {nextRequired && <><label>Nästa steg<input name="nextStep" required defaultValue={deal.next_step ?? ''} /></label>
          <label>Förfaller ({localTimeZone})<input name="nextDue" type="datetime-local" required defaultValue={localDateTime(deal.next_step_due)} /></label></>}
        {won && <label>Referens till avtalsbevis<input name="evidence" defaultValue={deal.manual_evidence_path ?? ''} placeholder="Till exempel dokumentets sökväg" /></label>}
        {target === 'lost' && <label>Orsak<select name="reason" required defaultValue={deal.lost_reason ?? ''}>
          <option value="">Välj orsak</option>{lostReasons.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>}
        {target === 'on_hold' && <label>Återuppta den<input type="date" name="resumeOn" required defaultValue={deal.resume_on ?? ''} /></label>}
        <div className="sponsor-row"><button className="sponsor-primary">{won ? 'Markera avtal klart' : 'Bekräfta flytt'}</button>
          <button type="button" onClick={cancel}>Avbryt</button><button type="button" onClick={open}>Öppna affären</button></div>
      </fieldset>
    </form>
  </section>;
}

export function SponsorScreen({ eventId, permissions }: { eventId: string; permissions: Permissions }) {
  const { client, session } = useAdminAuth();
  const repo = useMemo(() => sponsorRepository(client, eventId), [client, eventId]);
  const [view, setView] = useState<typeof views[number][0]>('pipeline');
  const [filters, setFilters] = useState<CompanyFilters>({ search: '', stage: '', packageId: '' });
  const [selected, setSelected] = useState<{ companyId: string; dealId?: string } | null>(null);
  const [move, setMove] = useState<{ deal: Deal; stage: DealStage } | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const data = useLoad(repo.overview, revision);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  const canWrite = permissions.can('sponsor.write');
  const actions: Actions = {
    busy: busy || data.loading, canWrite,
    canEditWeb: canWrite || permissions.can('cms.write'), canPublish: permissions.can('sponsor.publish'), refresh,
    async run(work, success = 'Ändringen har sparats.') {
      if (inFlight.current || data.loading) return false;
      inFlight.current = true;
      setBusy(true);
      setFeedback(null);
      try {
        await work();
        refresh();
        setFeedback({ text: success, error: false });
        return true;
      } catch (error) {
        setFeedback({ text: error instanceof Error ? error.message : 'Ändringen kunde inte sparas.', error: true });
        return false;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
  };
  function open(companyId: string, dealId?: string) {
    setSelected({ companyId, dealId });
    setMove(null);
    setFeedback(null);
  }
  const company = data.data?.companies.find(item => item.id === selected?.companyId);
  const companies = data.data?.companies ?? [];
  const dealForMove = data.data?.deals.find(item => item.id === move?.deal.id);
  return <section className="sponsors">
    <div className="sponsor-heading"><h1>Sponsorer</h1>
      <button type="button" disabled={actions.busy} onClick={refresh}>Läs in igen</button>
    </div>
    <nav className="sponsor-tabs" aria-label="Sponsorer">
      {views.map(([key, label]) => <button key={key} type="button" aria-current={!selected && key === view ? 'page' : undefined}
        onClick={() => { setView(key); setSelected(null); setMove(null); setFeedback(null); }}>{label}</button>)}
    </nav>
    <div className="sponsor-feedback">
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
      {data.loading && <p role="status">Hämtar sponsoruppgifter…</p>}
      {data.error && <p role="alert">{data.error}</p>}
    </div>
    {move && dealForMove && canWrite && <MovePanel key={`${dealForMove.id}:${move.stage}`}
      deal={dealForMove} target={move.stage} label={data.data?.stages.find(item => item.stage === move.stage)?.label ?? 'Nytt stadium'}
      company={companies.find(item => item.id === dealForMove.company_id)} busy={actions.busy}
      cancel={() => { setMove(null); setFeedback(null); }} open={() => open(dealForMove.company_id, dealForMove.id)}
      actions={actions} submit={async form => {
        if (move.stage === 'avtal_klart') {
          try { await repo.markWon(dealForMove, optional(form, 'evidence')); }
          catch (error) { refresh(); throw error; }
          setSelected({ companyId: dealForMove.company_id, dealId: dealForMove.id });
        } else {
          const values = {
            ...(form.has('nextStep') ? { next_step: required(form, 'nextStep'), next_step_due: timeValue(form, 'nextDue') } : {}),
            lost_reason: move.stage === 'lost' ? required(form, 'reason') : null,
            resume_on: move.stage === 'on_hold' ? required(form, 'resumeOn') : null,
          };
          await repo.moveDeal(dealForMove, move.stage, values);
        }
        setMove(null);
      }}
    />}
    {data.data && (selected ? company
      ? <CompanyDetail key={company.id} company={company} overview={data.data} selectedDeal={selected.dealId}
        selectDeal={dealId => setSelected({ companyId: company.id, dealId })} repo={repo} revision={revision}
        actor={session?.user.id ?? ''} actions={actions} back={() => { setSelected(null); setMove(null); }}
        markWon={deal => { setFeedback(null); setMove({ deal, stage: 'avtal_klart' }); }} />
      : <p>Företaget är inte längre tillgängligt för det här eventet.</p>
      : view === 'companies' ? <Companies data={data.data} actions={actions} open={open} filters={filters} setFilters={setFilters} create={async form => {
        const website = optional(form, 'website');
        if (website && !webUrl(website)) throw new Error('Ange en webbadress som börjar med https:// eller http://.');
        const added = await repo.createCompany({ name: required(form, 'name'), org_number: optional(form, 'org'), website });
        setSelected({ companyId: added.id });
      }} />
      : view === 'today' ? <Today data={data.data} actions={actions} open={open} complete={repo.completeTask} />
      : <Pipeline data={data.data} busy={actions.busy} writable={canWrite} open={open}
        move={(deal, stage) => { setFeedback(null); setMove({ deal, stage }); }} />)}
  </section>;
}
