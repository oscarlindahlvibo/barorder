import { useCallback, useRef, useState } from 'react';
import type { Row } from '../data/database.types';
import { logoAccept } from '../data/sponsorRepository';
import type { Deal, Logo, Overview, Publication, SponsorRepository, Version } from '../data/sponsorRepository';
import type { Actions } from './controls';
import { submitForm } from './controls';
import { formatTime, localDateTime, localTimeZone, optional, required, timeValue, useLoad, webUrl } from './model';

const reviewLabels = {
  draft: 'Utkast', in_review: 'Under granskning', approved: 'Godkänd', rejected: 'Avvisad', withdrawn: 'Tillbakadragen',
};
const surfaces: Record<string, string> = {
  home_hero: 'Startsida · huvudplacering', home_partners: 'Startsida · partners',
  sponsor_list: 'Sponsorlista', sponsor_page: 'Sponsorsida', footer: 'Sidfot', news_footer: 'Nyhetssidans sidfot',
};
const logoState = { draft: 'Utkast', published: 'Godkänd', archived: 'Arkiverad' };

function canApproveLogo(logo: Logo) {
  return Boolean(logo.public_path && logo.public_mime && logo.public_bytes && logo.width && logo.height
    && Math.max(logo.width, logo.height) >= 300 && logo.alt_text?.trim());
}

function Logos({ data, repo, sponsorshipId, actions }: {
  data: Publication; repo: SponsorRepository; sponsorshipId: string; actions: Actions;
}) {
  const attempt = useRef<{ id: string; file: File; alt: string } | null>(null);
  return <section className="sponsor-panel">
    <h3>Logotyper</h3>
    {actions.canEditWeb && <form className="sponsor-form" onSubmit={event => submitForm(event, actions, async form => {
      const file = form.get('logo');
      if (!(file instanceof File) || !file.size) throw new Error('Välj en logotypfil.');
      const alt = required(form, 'alt');
      const current = attempt.current ?? { id: crypto.randomUUID(), file, alt };
      attempt.current = current;
      await repo.uploadLogo(sponsorshipId, current.id, current.file, current.alt);
      attempt.current = null;
    }, 'Originalet är uppladdat. Logotypen kan godkännas när den publika bildfilen har bearbetats.', true)}>
      <fieldset disabled={actions.busy} onChange={() => { attempt.current = null; }}>
        <label>Logotypfil<input name="logo" type="file" accept={logoAccept} required /></label>
        <label>Alt-text<input name="alt" required placeholder="Till exempel företagets namn" /></label>
        <p className="sponsor-muted">SVG, PNG, JPEG eller WebP. Högst 10 MB.</p>
        <button>Ladda upp logotyp</button>
      </fieldset>
    </form>}
    {data.logos.length ? <ul className="sponsor-list">{data.logos.map(logo => {
      const ready = canApproveLogo(logo);
      return <li key={logo.id}>
        <strong>{logo.alt_text ?? 'Logotyp'}</strong>
        <small>{logoState[logo.status]} · {formatTime(logo.created_at)}</small>
        {logo.public_path && <img className="sponsor-logo-thumb" src={repo.logoUrl(logo.public_path)} alt={logo.alt_text ?? ''} />}
        {logo.status === 'draft' && !ready && <p className="sponsor-muted">{logo.public_path
          ? 'Den bearbetade logotypen behöver alt-text och en bildsida på minst 300 pixlar.'
          : 'Väntar på bearbetad PNG- eller WebP-fil från servern.'}</p>}
        {logo.status === 'draft' && actions.canEditWeb && actions.canPublish && <button type="button" disabled={actions.busy || !ready}
          onClick={() => void actions.run(() => repo.approveLogo(logo.id), 'Logotypen har godkänts.')}>Godkänn logotyp</button>}
      </li>;
    })}</ul> : <p>Inga logotyper har laddats upp.</p>}
  </section>;
}

type PreviewFields = Pick<Version, 'display_name' | 'tagline' | 'description' | 'website' | 'logo_version_id' | 'dark_logo_version_id'>;
function Preview({ fields, packageId, tierName, data, overview, repo }: {
  fields: PreviewFields; packageId: string | null; tierName: string | null; data: Publication; overview: Overview; repo: SponsorRepository;
}) {
  const [surface, setSurface] = useState('');
  const [dark, setDark] = useState(false);
  const pkg = overview.packages.find(item => item.id === packageId);
  const tier = tierName ?? data.tiers.find(item => item.id === pkg?.tier_id)?.name;
  const placements = data.placements.filter(item => item.package_id === packageId);
  const placement = placements.find(item => item.surface === surface) ?? placements[0];
  const logo = (dark ? data.logos.find(item => item.id === fields.dark_logo_version_id && item.public_path) : undefined)
    ?? data.logos.find(item => item.id === fields.logo_version_id);
  const url = webUrl(fields.website);
  return <section className="sponsor-panel">
    <h3>Förhandsvisning på hemsidan</h3>
    {placements.length > 0 ? <label>Placering<select value={placement?.surface} onChange={event => setSurface(event.target.value)}>
      {placements.map(item => <option value={item.surface} key={item.id}>{surfaces[item.surface] ?? item.surface}</option>)}
    </select></label> : <p>Paketet har ingen webbplacering. Här visas en generell förhandsvisning.</p>}
    <label className="sponsor-check"><input type="checkbox" checked={dark} onChange={event => setDark(event.target.checked)} /> Mörk bakgrund</label>
    <div className={dark ? 'sponsor-preview is-dark' : 'sponsor-preview'}>
      {tier && <small>{tier}</small>}
      {logo?.public_path ? <img data-size={placement?.logo_size ?? 'm'} src={repo.logoUrl(logo.public_path)} alt={logo.alt_text ?? ''} />
        : <p className="sponsor-preview-placeholder">Logotyp saknas i förhandsvisningen</p>}
      {(placement?.show_name ?? true) && <h4>{fields.display_name || 'Sponsorns namn'}</h4>}
      {(placement?.show_description ?? true) && <>
        {fields.tagline && <p>{fields.tagline}</p>}{fields.description && <p>{fields.description}</p>}
      </>}
      {(placement?.show_link ?? true) && url && <a href={url} target="_blank" rel="noreferrer">Besök sponsorns webbplats</a>}
    </div>
  </section>;
}

function Draft({ version, deal, data, overview, repo, actions }: {
  version: Version; deal: Deal; data: Publication; overview: Overview; repo: SponsorRepository; actions: Actions;
}) {
  const [fields, setFields] = useState<PreviewFields>(version);
  const logoOptions = data.logos.filter(logo => logo.status !== 'archived' || [version.logo_version_id, version.dark_logo_version_id].includes(logo.id));
  const options = logoOptions.map(logo => <option key={logo.id} value={logo.id}>{logo.alt_text ?? 'Logotyp'} · {logoState[logo.status]} · {formatTime(logo.created_at)}</option>);
  return <div className="sponsor-detail-grid">
    <section className="sponsor-panel">
      <h3>Redigera webbutkast</h3>
      <form className="sponsor-form" onSubmit={event => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const sending = submitter?.getAttribute('value') === 'review';
        submitForm(event, actions, async form => {
          const website = optional(form, 'website');
          if (website && !webUrl(website)) throw new Error('Ange en webbadress som börjar med https:// eller http://.');
          const primary = optional(form, 'logoVersion');
          const dark = optional(form, 'darkLogoVersion');
          if (dark && dark === primary) throw new Error('Välj olika logotyper för ljus och mörk bakgrund.');
          await repo.saveVersion(version, {
            display_name: required(form, 'name'), description: String(form.get('description') ?? '').trim(),
            tagline: optional(form, 'tagline'), website, logo_version_id: primary, dark_logo_version_id: dark,
            package_id: deal.package_id, ...(sending ? { review_state: 'in_review' } : {}),
          });
        }, sending ? 'Webbversionen har skickats till granskning.' : 'Webbutkastet har sparats.');
      }}>
        <fieldset disabled={actions.busy}>
          <label>Visningsnamn<input name="name" value={fields.display_name} required
            onChange={event => setFields({ ...fields, display_name: event.target.value })} /></label>
          <label>Korttext<input name="tagline" maxLength={90} value={fields.tagline ?? ''}
            onChange={event => setFields({ ...fields, tagline: event.target.value })} /></label>
          <label>Beskrivning<textarea name="description" rows={4} maxLength={6000} value={fields.description}
            onChange={event => setFields({ ...fields, description: event.target.value })} /></label>
          <label>Webbplats<input name="website" type="url" value={fields.website ?? ''}
            onChange={event => setFields({ ...fields, website: event.target.value })} /></label>
          <label>Logotyp<select name="logoVersion" value={fields.logo_version_id ?? ''}
            onChange={event => setFields({ ...fields, logo_version_id: event.target.value || null })}>
            <option value="">Välj logotyp</option>{options}
          </select></label>
          <label>Logotyp för mörk bakgrund<select name="darkLogoVersion" value={fields.dark_logo_version_id ?? ''}
            onChange={event => setFields({ ...fields, dark_logo_version_id: event.target.value || null })}>
            <option value="">Använd ordinarie logotyp</option>{options}
          </select></label>
          <div className="sponsor-row"><button>Spara utkast</button>
            <button type="submit" className="sponsor-primary" value="review">Skicka till granskning</button></div>
        </fieldset>
      </form>
    </section>
    <Preview {...{ fields, data, overview, repo }} packageId={deal.package_id} tierName={null} />
  </div>;
}

function Review({ version, repo, revision, actions, requiresOther }: {
  version: Version; repo: SponsorRepository; revision: number; actions: Actions; requiresOther: boolean;
}) {
  const load = useCallback((signal: AbortSignal) => repo.readiness(version.id, signal), [repo, version.id]);
  const { data: blockers, error, loading } = useLoad(load, revision);
  return <section className="sponsor-panel">
    <h3>Granskning och publicering</h3>
    {loading && <p role="status">Kontrollerar publiceringskraven…</p>}
    {error && <p role="alert">{error}</p>}
    {!!blockers?.length && <ul className="sponsor-blockers">{blockers.map(blocker => <li key={blocker.code}>{blocker.message}</li>)}</ul>}
    {requiresOther && <p>En annan granskare måste godkänna versionen.</p>}
    {actions.canPublish && !requiresOther && <form className="sponsor-form" onSubmit={event => submitForm(event, actions, async form => {
      const time = timeValue(form, 'goLive');
      if (!time) throw new Error('Ange datum och klockslag för publicering.');
      await repo.approveVersion(version.id, time);
    }, 'Webbversionen har godkänts.')}>
      <fieldset disabled={actions.busy || loading || Boolean(error) || !blockers || blockers.length > 0}>
        <label>Publicera från ({localTimeZone})<input name="goLive" type="datetime-local" required defaultValue={localDateTime()} /></label>
        <button className="sponsor-primary">Godkänn webbversion</button>
      </fieldset>
    </form>}
    {actions.canPublish && actions.canEditWeb && <details>
      <summary>Avvisa webbversion</summary>
      <form className="sponsor-form" onSubmit={event => submitForm(event, actions,
        form => repo.rejectVersion(version.id, required(form, 'comment')), 'Webbversionen har avvisats.')}>
        <fieldset disabled={actions.busy}><label>Granskningskommentar<textarea rows={2} name="comment" required /></label><button>Avvisa version</button></fieldset>
      </form>
    </details>}
  </section>;
}

export function PublicationPanel({ sponsorship, deal, overview, repo, revision, actor, actions }: {
  sponsorship: Row<'sponsor', 'sponsorships'>; deal: Deal; overview: Overview;
  repo: SponsorRepository; revision: number; actor: string; actions: Actions;
}) {
  const load = useCallback((signal: AbortSignal) => repo.publication(sponsorship.id, signal), [repo, sponsorship.id]);
  const { data, error, loading } = useLoad(load, revision);
  const [selected, setSelected] = useState<string>();
  const scopedActions = { ...actions, busy: actions.busy || loading };
  const version = data?.versions.find(item => item.id === selected) ?? data?.versions[0];
  const openVersion = data?.versions.find(item => ['draft', 'in_review'].includes(item.review_state));
  return <section className="sponsor-publication">
    <h2>Webbpublicering</h2>
    {sponsorship.hidden_at && <p role="status">Sponsorskapet är dolt på hemsidan.</p>}
    {sponsorship.unpublish_at && <p>Avpublicering: {formatTime(sponsorship.unpublish_at)}</p>}
    {loading && <p role="status">Hämtar webbversioner…</p>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      <div className="sponsor-detail-grid">
        <Logos data={data} repo={repo} sponsorshipId={sponsorship.id} actions={scopedActions} />
        <section className="sponsor-panel">
          <h3>Webbversioner</h3>
          {version ? <>
            <label>Version<select value={version.id} onChange={event => setSelected(event.target.value)}>
              {data.versions.map(item => <option key={item.id} value={item.id}>Version {item.version_no} · {reviewLabels[item.review_state]}</option>)}
            </select></label>
            {version.go_live_at && <p>Publicera från {formatTime(version.go_live_at)}</p>}
            {version.review_comment && <p>Granskningskommentar: {version.review_comment}</p>}
            {!openVersion && actions.canEditWeb && ['approved', 'rejected', 'withdrawn'].includes(version.review_state) && <button
              type="button" disabled={scopedActions.busy} onClick={() => void actions.run(async () => {
                await repo.copyVersion(version);
                setSelected(undefined);
              }, 'Ett nytt webbutkast har skapats.')}>Kopiera till nytt utkast</button>}
          </> : <p>Inga webbversioner finns för sponsorskapet.</p>}
        </section>
      </div>
      {version && (version.review_state === 'draft' && actions.canEditWeb
        ? <Draft key={version.updated_at + version.id} {...{ version, deal, data, overview, repo }} actions={scopedActions} />
        : <div className="sponsor-detail-grid">
          <Preview fields={version} packageId={version.package_id} tierName={version.tier_name} {...{ data, overview, repo }} />
          {version.review_state === 'in_review' && <Review key={version.id} version={version} repo={repo} revision={revision}
            actions={scopedActions} requiresOther={data.fourEyes && (version.created_by === actor || version.submitted_by === actor)} />}
        </div>)}
    </>}
  </section>;
}
