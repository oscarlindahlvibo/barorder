import type { AdminClient } from './client';
import type { Database, DealStage, Row } from './database.types';

type Insert<T extends keyof Database['sponsor']['Tables']> = Database['sponsor']['Tables'][T]['Insert'];
type Update<T extends keyof Database['sponsor']['Tables']> = Database['sponsor']['Tables'][T]['Update'];
type VersionUpdate = Database['cms']['Tables']['sponsor_versions']['Update'];
export type Deal = Row<'sponsor', 'sponsor_deals'>;
export type Company = Row<'sponsor', 'sponsor_companies'>;
export type Task = Row<'sponsor', 'sponsor_tasks'>;
export type Logo = Row<'sponsor', 'sponsor_logo_versions'>;
export type Version = Row<'cms', 'sponsor_versions'>;
type Result<T> = { data: T | null; error: { code?: string; message: string } | null };

async function read<T>(request: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await request;
  if (error) {
    if (error.code === '23505') throw new Error('En motsvarande post finns redan. Läs in uppgifterna igen.');
    if (['23514', '42501'].includes(error.code ?? '') && /^[A-ZÅÄÖ]/.test(error.message)) {
      throw new Error(error.message);
    }
    throw new Error('Åtgärden kunde inte genomföras. Kontrollera anslutning och behörighet.');
  }
  return data as T;
}

async function changed(request: PromiseLike<Result<{ id: string } | null>>) {
  const row = await read(request);
  if (!row) throw new Error('Posten har ändrats eller är inte längre tillgänglig. Läs in uppgifterna igen.');
  return row;
}

async function all<T>(query: {
  range(from: number, to: number): PromiseLike<Result<T[]>>;
  abortSignal(signal: AbortSignal): unknown;
}, signal: AbortSignal): Promise<T[]> {
  query.abortSignal(signal);
  const rows: T[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const page = await read(query.range(offset, offset + pageSize - 1));
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

const logoExtensions: Record<string, string> = {
  'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
};
export const logoAccept = Object.keys(logoExtensions).join(',');

export function sponsorRepository(client: AdminClient, eventId: string) {
  const sponsor = client.schema('sponsor');
  const cms = client.schema('cms');

  async function moveDeal(deal: Deal, stage: DealStage, fields: Pick<Update<'sponsor_deals'>,
    'lost_reason' | 'resume_on' | 'next_step' | 'next_step_due' | 'manual_evidence_path'>) {
    await changed(sponsor.from('sponsor_deals').update({ ...fields, stage }).eq('event_id', eventId)
      .eq('id', deal.id).eq('stage', deal.stage).eq('updated_at', deal.updated_at).select('id').maybeSingle());
  }

  return {
    async overview(signal: AbortSignal) {
      const [companies, deals, packages, tasks, stages] = await Promise.all([
        all(sponsor.from('sponsor_companies').select('*').eq('event_id', eventId).order('id'), signal),
        all(sponsor.from('sponsor_deals').select('*').eq('event_id', eventId).order('id'), signal),
        all(sponsor.from('packages').select('*').eq('event_id', eventId).order('rank').order('id'), signal),
        all(sponsor.from('sponsor_tasks').select('*').eq('event_id', eventId).is('done_at', null).order('id'), signal),
        all(sponsor.from('stage_config').select('*').eq('is_renewal', false).order('sort_order').order('stage'), signal),
      ]);
      return { companies, deals, packages, tasks, stages };
    },

    async detail(companyId: string, dealId: string | null, signal: AbortSignal) {
      const contactsRequest = all(sponsor.from('sponsor_contacts').select('*').eq('event_id', eventId)
        .eq('company_id', companyId).order('name').order('id'), signal);
      const [contacts, activities, tasks, agreements, offers, deliveries, types, sponsorships] = await Promise.all([
        contactsRequest,
        dealId ? all(sponsor.from('sponsor_activities').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('occurred_at', { ascending: false }).order('id'), signal) : [],
        dealId ? all(sponsor.from('sponsor_tasks').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('due_at').order('id'), signal) : [],
        dealId ? all(sponsor.from('agreements').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('id'), signal) : [],
        dealId ? all(sponsor.from('offers').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('version', { ascending: false }), signal) : [],
        dealId ? all(sponsor.from('deal_deliverables').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('due_on').order('id'), signal) : [],
        dealId ? all(sponsor.from('deliverable_types').select('*').order('key'), signal) : [],
        dealId ? all(sponsor.from('sponsorships').select('*').eq('event_id', eventId).eq('deal_id', dealId).order('id'), signal) : [],
      ]);
      return {
        contacts, activities, tasks, offers, deliveries, types,
        agreement: agreements.find(row => row.deal_id === dealId),
        sponsorship: sponsorships.find(row => row.deal_id === dealId),
      };
    },

    async publication(sponsorshipId: string, signal: AbortSignal) {
      const [versions, logos, placements, tiers, settings] = await Promise.all([
        all(cms.from('sponsor_versions').select<'*', Version>('*').eq('event_id', eventId).eq('sponsorship_id', sponsorshipId).order('version_no', { ascending: false }), signal),
        all(sponsor.from('sponsor_logo_versions').select('*').eq('event_id', eventId).eq('sponsorship_id', sponsorshipId).order('created_at', { ascending: false }).order('id'), signal),
        all(sponsor.from('package_placements').select('*').eq('event_id', eventId).order('sort_weight').order('id'), signal),
        all(sponsor.from('tiers').select('*').eq('event_id', eventId).order('rank').order('id'), signal),
        all(sponsor.from('sponsor_settings').select('*').eq('event_id', eventId).order('id'), signal),
      ]);
      return { versions, logos, placements, tiers, fourEyes: settings[0]?.require_four_eyes ?? false };
    },

    async readiness(versionId: string, signal: AbortSignal) {
      return read(sponsor.rpc('sponsorship_readiness', { p_version: versionId }).abortSignal(signal));
    },

    async createCompany(fields: Pick<Insert<'sponsor_companies'>, 'name' | 'website' | 'org_number'>) {
      const base = fields.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '') || 'sponsor';
      const slug = `${base}-${crypto.randomUUID().slice(0, 8)}`;
      return changed(sponsor.from('sponsor_companies').insert({ ...fields, event_id: eventId, slug }).select('id').single());
    },

    async createDeal(companyId: string, ownerId: string) {
      return changed(sponsor.from('sponsor_deals').insert({ event_id: eventId, company_id: companyId, owner_id: ownerId }).select('id').single());
    },

    async saveDeal(deal: Deal, fields: Pick<Update<'sponsor_deals'>,
      'package_id' | 'owner_id' | 'contact_id' | 'qualification' | 'next_step' | 'next_step_due' | 'cash_ore' | 'in_kind_ore'>) {
      await changed(sponsor.from('sponsor_deals').update(fields).eq('event_id', eventId).eq('id', deal.id)
        .eq('updated_at', deal.updated_at).select('id').maybeSingle());
    },

    moveDeal,
    async markWon(deal: Deal, manualEvidence: string | null) {
      if (deal.stage !== 'avtal_klart') {
        await moveDeal(deal, 'avtal_klart', { manual_evidence_path: manualEvidence });
      }
      // Stadiebytet kör onboarding atomärt i triggern. RPC:n returnerar samma sponsorskap vid omförsök.
      const id = await read(sponsor.rpc('on_deal_won', { deal_id: deal.id }));
      if (!id) throw new Error('Affären är inte registrerad som avtal klar. Läs in uppgifterna igen.');
    },

    async saveContact(fields: Pick<Insert<'sponsor_contacts'>, 'company_id' | 'name' | 'email' | 'phone' | 'legal_basis' | 'do_not_contact'>, id?: string) {
      if (id) {
        const { company_id, ...changes } = fields;
        await changed(sponsor.from('sponsor_contacts').update(changes).eq('event_id', eventId).eq('company_id', company_id)
          .eq('id', id).is('anonymized_at', null).select('id').maybeSingle());
      } else {
        await read(sponsor.from('sponsor_contacts').insert({ ...fields, event_id: eventId }));
      }
    },

    async logActivity(fields: Pick<Insert<'sponsor_activities'>, 'deal_id' | 'kind' | 'summary'>) {
      await read(sponsor.from('sponsor_activities').insert({ ...fields, event_id: eventId }));
    },

    async addTask(fields: Pick<Insert<'sponsor_tasks'>, 'deal_id' | 'title' | 'due_at' | 'owner_id'>) {
      await read(sponsor.from('sponsor_tasks').insert({ ...fields, event_id: eventId, kind: 'followup' }));
    },

    async completeTask(id: string) {
      await changed(sponsor.from('sponsor_tasks').update({ done_at: new Date().toISOString() })
        .eq('id', id).eq('event_id', eventId).is('done_at', null).select('id').maybeSingle());
    },

    async registerOffer(fields: Pick<Insert<'offers'>, 'deal_id' | 'version' | 'snapshot' | 'total_ex_vat_ore' | 'vat_ore' | 'sent_at'>) {
      await read(sponsor.from('offers').insert({ ...fields, event_id: eventId, status: 'sent' }));
    },

    async saveDelivery(delivery: Row<'sponsor', 'deal_deliverables'>, status: string, actor: string, rejection: string | null) {
      const now = new Date().toISOString();
      const approved = status === 'approved' || status === 'published';
      const received = ['received', 'in_review', 'approved', 'published'].includes(status);
      await changed(sponsor.from('deal_deliverables').update({
        status, reject_reason: rejection,
        received_at: delivery.received_at ?? (received ? now : null),
        approved_at: approved ? delivery.approved_at ?? now : null,
        approved_by: approved ? delivery.approved_by ?? actor : null,
      }).eq('event_id', eventId).eq('id', delivery.id).eq('status', delivery.status).select('id').maybeSingle());
    },

    async uploadLogo(sponsorshipId: string, id: string, file: File, altText: string) {
      const extension = logoExtensions[file.type];
      if (!extension || file.size < 1 || file.size > 10 * 1024 * 1024) {
        throw new Error('Välj en SVG-, PNG-, JPEG- eller WebP-fil på högst 10 MB.');
      }
      const path = `events/${eventId}/sponsors/${sponsorshipId}/${id}.${extension}`;
      const bucket = client.storage.from('sponsor-originals');
      const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        // Samma fil-ID behålls när registreringen måste göras om efter ett avbrott.
        if (error.name !== 'StorageApiError' || !('statusCode' in error) || !['409', 'Duplicate'].includes(String(error.statusCode))) {
          throw new Error('Originalet kunde inte laddas upp. Försök igen.');
        }
      }
      const { error: insertError } = await sponsor.from('sponsor_logo_versions').insert({
        id, event_id: eventId, sponsorship_id: sponsorshipId, original_path: path,
        original_mime: file.type, original_bytes: file.size, alt_text: altText,
      });
      if (!insertError) return;
      if (insertError.code === '23505') {
        const existing = await read(sponsor.from('sponsor_logo_versions').select('id').eq('id', id)
          .eq('event_id', eventId).eq('sponsorship_id', sponsorshipId).eq('original_path', path)
          .eq('alt_text', altText).maybeSingle());
        if (existing) return;
      }
      throw new Error('Originalet är uppladdat men kunde inte registreras. Försök igen med samma fil och alt-text.');
    },

    logoUrl(path: string) {
      return client.storage.from('sponsor-public').getPublicUrl(path).data.publicUrl;
    },

    async approveLogo(id: string) {
      await changed(sponsor.from('sponsor_logo_versions').update({ status: 'published' })
        .eq('event_id', eventId).eq('id', id).eq('status', 'draft').select('id').maybeSingle());
    },

    async saveVersion(version: Version, fields: Pick<VersionUpdate,
      'display_name' | 'description' | 'tagline' | 'website' | 'logo_version_id' | 'dark_logo_version_id' | 'package_id' | 'review_state'>) {
      await changed(cms.from('sponsor_versions').update(fields).eq('event_id', eventId)
        .eq('id', version.id).eq('review_state', 'draft').eq('updated_at', version.updated_at).select('id').maybeSingle());
    },

    async copyVersion(version: Version) {
      await read(sponsor.rpc('rollback_to_version', { p_sponsorship: version.sponsorship_id, p_version_no: version.version_no }));
    },

    async approveVersion(id: string, goLiveAt: string) {
      await read(sponsor.rpc('approve_version', { p_version: id, p_go_live: goLiveAt }));
    },

    async rejectVersion(id: string, comment: string) {
      await changed(cms.from('sponsor_versions').update({ review_state: 'rejected', review_comment: comment })
        .eq('event_id', eventId).eq('id', id).eq('review_state', 'in_review').select('id').maybeSingle());
    },
  };
}

export type SponsorRepository = ReturnType<typeof sponsorRepository>;
export type Overview = Awaited<ReturnType<SponsorRepository['overview']>>;
export type Detail = Awaited<ReturnType<SponsorRepository['detail']>>;
export type Publication = Awaited<ReturnType<SponsorRepository['publication']>>;
