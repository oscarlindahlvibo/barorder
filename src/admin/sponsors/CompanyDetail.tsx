import { useCallback } from 'react';
import type { Row } from '../data/database.types';
import type { Company, Deal, Detail, Overview, SponsorRepository } from '../data/sponsorRepository';
import type { Actions } from './controls';
import { submitForm } from './controls';
import { amountInOre, field, formatMoney, formatTime, localDateTime, localTimeZone, optional, required, timeValue, useLoad, webUrl } from './model';
import { PublicationPanel } from './PublicationPanel';

const legalBases = { legitimate_interest: 'Berättigat intresse', consent: 'Samtycke', contract: 'Avtal' } as const;
const activityNames: Record<string, string> = {
  call: 'Samtal', email_out: 'Skickat mejl', email_in: 'Mottaget mejl', meeting: 'Möte',
  sms: 'SMS', note: 'Anteckning', stage_change: 'Stadiebyte', system: 'System',
};
const agreementStates = { draft: 'Utkast', sent: 'Skickat', signed: 'Signerat', void: 'Makulerat' };
const offerStates: Record<string, string> = {
  draft: 'Utkast', pending_approval: 'Väntar på godkännande', sent: 'Skickad', viewed: 'Visad',
  accepted: 'Godkänd', declined: 'Avböjd', expired: 'Utgången', superseded: 'Ersatt',
};
const deliveryStates: Record<string, string> = {
  missing: 'Saknas', requested: 'Begärd', received: 'Mottagen', in_review: 'Under granskning',
  approved: 'Godkänd', rejected: 'Avvisad', published: 'Publicerad',
};

function ContactForm({ contact, companyId, repo, actions }: {
  contact?: Row<'sponsor', 'sponsor_contacts'>; companyId: string; repo: SponsorRepository; actions: Actions;
}) {
  return <form className="sponsor-form" onSubmit={event => submitForm(event, actions, async form => {
    const basis = field(form, 'legalBasis');
    if (basis !== 'legitimate_interest' && basis !== 'consent' && basis !== 'contract') {
      throw new Error('Välj en rättslig grund.');
    }
    await repo.saveContact({
      company_id: companyId, name: required(form, 'name'), email: optional(form, 'email'),
      phone: optional(form, 'phone'), legal_basis: basis, do_not_contact: form.has('blocked'),
    }, contact?.id);
  }, 'Kontaktuppgifterna har sparats.', !contact)}>
    <fieldset disabled={actions.busy}>
      <label>Namn<input name="name" required defaultValue={contact?.name} /></label>
      <label>E-post<input name="email" type="email" defaultValue={contact?.email ?? ''} /></label>
      <label>Telefon<input name="phone" type="tel" defaultValue={contact?.phone ?? ''} /></label>
      <label>Rättslig grund<select name="legalBasis" required defaultValue={contact?.legal_basis ?? ''}>
        <option value="">Välj rättslig grund</option>
        {Object.entries(legalBases).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select></label>
      <label className="sponsor-check"><input name="blocked" type="checkbox" defaultChecked={contact?.do_not_contact} /> Kontakta inte</label>
      <button>Spara kontakt</button>
    </fieldset>
  </form>;
}

function DealCard({ deal, contacts, overview, repo, actions, actor, markWon }: {
  deal: Deal; contacts: Detail['contacts']; overview: Overview; repo: SponsorRepository; actions: Actions;
  actor: string; markWon: () => void;
}) {
  const pkg = overview.packages.find(item => item.id === deal.package_id);
  return <section className="sponsor-panel">
    <h3>Affär och paket</h3>
    <dl className="sponsor-facts">
      <div><dt>Stadium</dt><dd>{overview.stages.find(item => item.stage === deal.stage)?.label}</dd></div>
      <div><dt>Ansvarig</dt><dd>{deal.owner_id ? deal.owner_id === actor ? 'Du' : 'Annan användare' : 'Ingen utsedd'}</dd></div>
      <div><dt>Paket</dt><dd>{pkg?.name ?? 'Inget valt'}</dd></div>
      <div><dt>Kontantvärde</dt><dd>{formatMoney(deal.cash_ore)}</dd></div>
      <div><dt>Värde i varor och tjänster</dt><dd>{formatMoney(deal.in_kind_ore)}</dd></div>
    </dl>
    {pkg?.description && <p>{pkg.description}</p>}
    {deal.next_step && <p>Nästa steg: {deal.next_step}{deal.next_step_due && <> · {formatTime(deal.next_step_due)}</>}</p>}
    {deal.qualification && <p>Kvalificering: {deal.qualification}</p>}
    {deal.needs_attention === 'deal_reverted' && <p role="status">Avtalet har hävts. Granska webbpubliceringen.</p>}
    {actions.canWrite && <>
      {deal.stage !== 'avtal_klart' && <button className="sponsor-primary" type="button" disabled={actions.busy} onClick={markWon}>Markera avtal klart</button>}
      <details>
        <summary>Redigera affär</summary>
        <form className="sponsor-form" key={deal.updated_at} onSubmit={event => submitForm(event, actions, async form => {
          const next = optional(form, 'nextStep');
          const due = timeValue(form, 'nextDue');
          if (Boolean(next) !== Boolean(due)) throw new Error('Ange både nästa steg och dess förfallotid.');
          await repo.saveDeal(deal, {
            contact_id: optional(form, 'contact'), package_id: optional(form, 'package'),
            qualification: optional(form, 'qualification'), next_step: next, next_step_due: due,
            cash_ore: amountInOre(form, 'cash'), in_kind_ore: amountInOre(form, 'inKind'),
            owner_id: form.has('own') ? actor : deal.owner_id,
          });
        })}>
          <fieldset disabled={actions.busy}>
            <label>Paket<select name="package" defaultValue={deal.package_id ?? ''}>
              <option value="">Inget paket valt</option>
              {overview.packages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <label>Kontaktperson<select name="contact" defaultValue={deal.contact_id ?? ''}>
              <option value="">Ingen kontakt vald</option>
              {contacts.filter(contact => !contact.anonymized_at || contact.id === deal.contact_id).map(contact =>
                <option key={contact.id} value={contact.id}>{contact.name}</option>)}
            </select></label>
            {deal.owner_id !== actor && <label className="sponsor-check"><input name="own" type="checkbox" /> Ta ansvar för affären</label>}
            <label>Kvalificering<textarea name="qualification" defaultValue={deal.qualification ?? ''} rows={2} /></label>
            <label>Nästa steg<input name="nextStep" defaultValue={deal.next_step ?? ''} /></label>
            <label>Förfaller ({localTimeZone})<input name="nextDue" type="datetime-local" defaultValue={localDateTime(deal.next_step_due)} /></label>
            <label>Kontantvärde (kr)<input name="cash" inputMode="decimal" defaultValue={deal.cash_ore / 100} /></label>
            <label>Värde i varor och tjänster (kr)<input name="inKind" inputMode="decimal" defaultValue={deal.in_kind_ore / 100} /></label>
            <button>Spara affär</button>
          </fieldset>
        </form>
      </details>
    </>}
  </section>;
}

function AgreementCard({ data, deal, repo, actions }: { data: Detail; deal: Deal; repo: SponsorRepository; actions: Actions }) {
  const { agreement, offers } = data;
  return <section className="sponsor-panel">
    <h3>Avtal och offerter</h3>
    {agreement ? <p>{agreementStates[agreement.status]}{agreement.signed_at && <> · {formatTime(agreement.signed_at)}</>}</p> : <p>Inget avtal registrerat.</p>}
    {agreement?.notes && <p>{agreement.notes}</p>}
    {agreement?.signed_file_path && <p>Signerat avtal: {agreement.signed_file_path}</p>}
    {deal.manual_evidence_path && <p>Manuellt avtalsbevis: {deal.manual_evidence_path}</p>}
    {offers.length > 0 && <ul className="sponsor-list">{offers.map(offer => <li key={offer.id}>
      <strong>Offert {offer.version}</strong> · {offerStates[offer.status]} · {formatMoney(offer.total_ex_vat_ore)} exkl. moms
      {offer.sent_at && <small>{formatTime(offer.sent_at)}</small>}
    </li>)}</ul>}
    {actions.canWrite && deal.stage !== 'avtal_klart' && <details>
      <summary>Registrera skickad offert</summary>
      <form className="sponsor-form" onSubmit={event => submitForm(event, actions, async form => {
        await repo.registerOffer({
          deal_id: deal.id, version: (offers[0]?.version ?? 0) + 1,
          snapshot: { reference: required(form, 'reference'), package_id: deal.package_id },
          total_ex_vat_ore: amountInOre(form, 'total'), vat_ore: amountInOre(form, 'vat'),
          sent_at: timeValue(form, 'sent'),
        });
      }, 'Den skickade offerten har registrerats.', true)}>
        <fieldset disabled={actions.busy}>
          <label>Referens till offerten<input name="reference" required /></label>
          <label>Belopp exkl. moms (kr)<input name="total" inputMode="decimal" required /></label>
          <label>Moms (kr)<input name="vat" inputMode="decimal" required /></label>
          <label>Skickad ({localTimeZone})<input name="sent" type="datetime-local" defaultValue={localDateTime()} required /></label>
          <button>Registrera offert</button>
        </fieldset>
      </form>
    </details>}
  </section>;
}

function ActivityCard({ data, deal, repo, actions }: { data: Detail; deal: Deal; repo: SponsorRepository; actions: Actions }) {
  return <section className="sponsor-panel">
    <h3>Kontaktlogg</h3>
    {data.activities.length ? <ul className="sponsor-list">{data.activities.map(item => <li key={item.id}>
      <strong>{activityNames[item.kind] ?? item.kind}</strong><small>{formatTime(item.occurred_at)}</small><p>{item.summary}</p>
    </li>)}</ul> : <p>Ingen kontaktaktivitet ännu.</p>}
    {actions.canWrite && <details>
      <summary>Logga aktivitet</summary>
      <form className="sponsor-form" onSubmit={event => submitForm(event, actions, form => repo.logActivity({
        deal_id: deal.id, kind: field(form, 'kind'), summary: required(form, 'summary'),
      }), 'Aktiviteten har lagts till.', true)}>
        <fieldset disabled={actions.busy}>
          <label>Typ<select name="kind">{Object.entries(activityNames).slice(0, 6).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</select></label>
          <label>Vad hände?<textarea name="summary" rows={3} required /></label>
          <button>Spara i kontaktloggen</button>
        </fieldset>
      </form>
    </details>}
  </section>;
}

function TaskCard({ data, deal, repo, actions }: { data: Detail; deal: Deal; repo: SponsorRepository; actions: Actions }) {
  return <section className="sponsor-panel">
    <h3>Uppföljningar</h3>
    {data.tasks.length ? <ul className="sponsor-list">{data.tasks.map(task => <li key={task.id}>
      <strong>{task.title}</strong><small>Förfaller {formatTime(task.due_at)}</small>
      {task.snoozed_until && !task.done_at && <small>Parkerad till {formatTime(task.snoozed_until)}</small>}
      {task.done_at ? <small>Klar {formatTime(task.done_at)}</small> : actions.canWrite && <button type="button" disabled={actions.busy}
        onClick={() => void actions.run(() => repo.completeTask(task.id), 'Uppföljningen är klar.')}>Klarmarkera</button>}
    </li>)}</ul> : <p>Inga uppföljningar ännu.</p>}
    {actions.canWrite && <details>
      <summary>Ny uppföljning</summary>
      <form className="sponsor-form" onSubmit={event => submitForm(event, actions, async form => {
        const due = timeValue(form, 'due');
        if (!due) throw new Error('Ange när uppföljningen förfaller.');
        await repo.addTask({ deal_id: deal.id, owner_id: deal.owner_id, title: required(form, 'title'), due_at: due });
      }, 'Uppföljningen har lagts till.', true)}>
        <fieldset disabled={actions.busy}>
          <label>Vad ska följas upp?<input name="title" required /></label>
          <label>Förfaller ({localTimeZone})<input name="due" type="datetime-local" required /></label>
          <button>Spara uppföljning</button>
        </fieldset>
      </form>
    </details>}
  </section>;
}

function DeliveriesCard({ data, repo, actions, actor }: { data: Detail; repo: SponsorRepository; actions: Actions; actor: string }) {
  return <section className="sponsor-panel">
    <h3>Leveranser</h3>
    {data.deliveries.length ? <ul className="sponsor-list">{data.deliveries.map(delivery => <li key={delivery.id}>
      <strong>{data.types.find(type => type.key === delivery.type_key)?.name ?? delivery.type_key}</strong>
      <small>{deliveryStates[delivery.status]}{delivery.due_on && <> · Förfaller {delivery.due_on}</>}
        {delivery.required_for_publish && ' · Krävs för publicering'}</small>
      {delivery.text_value && <p>{delivery.text_value}</p>}
      {delivery.reject_reason && <p>{delivery.reject_reason}</p>}
      {actions.canWrite && <details>
        <summary>Ändra leveransstatus</summary>
        <form className="sponsor-form" key={delivery.status} onSubmit={event => submitForm(event, actions, async form => {
          const status = field(form, 'status');
          await repo.saveDelivery(delivery, status, actor, status === 'rejected' ? required(form, 'reason') : null);
        })}>
          <fieldset disabled={actions.busy}>
            <label>Status<select name="status" defaultValue={delivery.status}>
              {Object.entries(deliveryStates).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select></label>
            <label>Orsak vid avvisning<input name="reason" defaultValue={delivery.reject_reason ?? ''} /></label>
            <button>Spara leverans</button>
          </fieldset>
        </form>
      </details>}
    </li>)}</ul> : <p>Inga leveranser har lagts till för affären.</p>}
  </section>;
}

export function CompanyDetail({ company, overview, selectedDeal, selectDeal, repo, revision, actor, actions, back, markWon }: {
  company: Company; overview: Overview; selectedDeal?: string; selectDeal: (id: string) => void; repo: SponsorRepository;
  revision: number; actor: string; actions: Actions; back: () => void; markWon: (deal: Deal) => void;
}) {
  const deals = overview.deals.filter(item => item.company_id === company.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const openDeal = deals.find(item => item.stage !== 'lost' && item.stage !== 'avtal_klart');
  const deal = deals.find(item => item.id === selectedDeal) ?? openDeal ?? deals[0];
  const website = webUrl(company.website);
  return <section>
    <button className="sponsor-link" type="button" onClick={back}>← Tillbaka</button>
    <h2 className="sponsor-company-name">{company.name}</h2>
    <div className="sponsor-row">
      {company.org_number && <span>{company.org_number}</span>}
      {website && <a href={website} target="_blank" rel="noreferrer">Företagets webbplats</a>}
    </div>
    {company.internal_note && <p>{company.internal_note}</p>}
    <div className="sponsor-filters">
      {deal && <label>Affär<select value={deal.id} onChange={event => selectDeal(event.target.value)}>
        {deals.map(item => <option key={item.id} value={item.id}>
          {overview.stages.find(stage => stage.stage === item.stage)?.label} · {formatTime(item.created_at)}
        </option>)}
      </select></label>}
      {actions.canWrite && !openDeal && !deals.some(item => item.stage === 'avtal_klart') && <button type="button" disabled={actions.busy} onClick={() => {
        void actions.run(async () => selectDeal((await repo.createDeal(company.id, actor)).id), 'Affären har skapats.');
      }}>Skapa affär</button>}
    </div>
    <CompanyRecords key={deal?.id ?? 'contacts'} {...{ company, deal, overview, repo, revision, actor, actions, markWon }} />
  </section>;
}

function CompanyRecords({ company, deal, overview, repo, revision, actor, actions, markWon }: {
  company: Company; deal?: Deal; overview: Overview; repo: SponsorRepository; revision: number; actor: string;
  actions: Actions; markWon: (deal: Deal) => void;
}) {
  const dealId = deal?.id ?? null;
  const load = useCallback((signal: AbortSignal) => repo.detail(company.id, dealId, signal), [repo, company.id, dealId]);
  const { data, error, loading } = useLoad(load, revision);
  if (!data) return error ? <p role="alert">{error}</p> : <p role="status">Hämtar företagsuppgifter…</p>;
  const scopedActions = { ...actions, busy: actions.busy || loading };
  return <>
    <div className="sponsor-detail-grid">
      <section className="sponsor-panel">
        <h3>Kontakter</h3>
        {data.contacts.length ? <ul className="sponsor-list">{data.contacts.map(contact => <li key={contact.id}>
          <strong>{contact.anonymized_at ? 'Anonymiserad kontakt' : contact.name}</strong>
          {contact.email && <small>{contact.email}</small>}{contact.phone && <small>{contact.phone}</small>}
          {contact.do_not_contact && <small>Kontakta inte</small>}
          {!contact.anonymized_at && <small>{legalBases[contact.legal_basis]}</small>}
          {actions.canWrite && !contact.anonymized_at && <details>
            <summary>Redigera kontakt</summary><ContactForm key={contact.updated_at} contact={contact} companyId={company.id} repo={repo} actions={scopedActions} />
          </details>}
        </li>)}</ul> : <p>Inga kontakter ännu.</p>}
        {actions.canWrite && <details><summary>Lägg till kontakt</summary>
          <ContactForm companyId={company.id} repo={repo} actions={scopedActions} />
        </details>}
      </section>
      {deal && <>
        <DealCard {...{ deal, overview, repo, actor }} contacts={data.contacts} actions={scopedActions} markWon={() => markWon(deal)} />
        <ActivityCard {...{ data, deal, repo }} actions={scopedActions} />
        <TaskCard {...{ data, deal, repo }} actions={scopedActions} />
        <AgreementCard {...{ data, deal, repo }} actions={scopedActions} />
        <DeliveriesCard {...{ data, repo, actor }} actions={scopedActions} />
      </>}
    </div>
    {deal && data.sponsorship && <PublicationPanel key={data.sponsorship.id} sponsorship={data.sponsorship}
      {...{ deal, overview, repo, revision, actor }} actions={scopedActions} />}
  </>;
}
