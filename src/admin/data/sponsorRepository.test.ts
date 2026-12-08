import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import type { Database } from './database.types';
import type { Deal } from './sponsorRepository';
import { sponsorRepository } from './sponsorRepository';

const origin = 'http://localhost:54321';
const eventId = 'event-id';
const deal = { id: 'deal-id', stage: 'negotiation', updated_at: '2026-12-08T10:00:00+00:00' } as Deal;
const request = vi.fn<typeof fetch>();
const client = createClient<Database>(origin, 'fiktiv-lokal-nyckel', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: request },
});
function setup(...responses: Response[]) {
  request.mockReset();
  for (const response of responses) request.mockResolvedValueOnce(response);
  request.mockImplementation(async () => { throw new Error('Oväntat API-anrop'); });
  return { request, repo: sponsorRepository(client, eventId) };
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

describe('Sponsormodulens datalager', () => {
  it('byter stadium inom valt event och anropar sedan onboarding-RPC:n', async () => {
    const { request, repo } = setup(json({ id: deal.id }), json('sponsorship-id'));
    await repo.markWon(deal, 'Avtal/2027.pdf');
    const [[update, change], [rpc, call]] = request.mock.calls;
    const url = new URL(String(update));
    expect(url.pathname).toBe('/rest/v1/sponsor_deals');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      event_id: 'eq.event-id', id: 'eq.deal-id', stage: 'eq.negotiation', updated_at: `eq.${deal.updated_at}`,
    });
    expect(new Headers(change?.headers).get('Content-Profile')).toBe('sponsor');
    expect(JSON.parse(String(change?.body))).toEqual({ stage: 'avtal_klart', manual_evidence_path: 'Avtal/2027.pdf' });
    expect(String(rpc)).toBe(origin + '/rest/v1/rpc/on_deal_won');
    expect(JSON.parse(String(call?.body))).toEqual({ deal_id: 'deal-id' });
  });

  it('kör bara RPC vid omförsök efter genomfört stadiebyte', async () => {
    const { request, repo } = setup(json('sponsorship-id'));
    await repo.markWon({ ...deal, stage: 'avtal_klart' }, null);
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0][0])).toContain('/rpc/on_deal_won');
  });

  it('kör inte onboarding när databasen stoppar stadiebytet', async () => {
    const { request, repo } = setup(json({ code: '23514', message: 'Registrera godkänd offert, signerat avtal eller manuellt bevis' }, 400));
    await expect(repo.markWon(deal, null)).rejects.toThrow('Registrera godkänd offert');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('laddar upp originalet via privata Storage-API:t och registrerar logotypversionen', async () => {
    const { request, repo } = setup(json({ Key: 'logo' }), new Response(null, { status: 201 }));
    const file = new File(['bild'], 'test.png', { type: 'image/png' });
    const path = 'events/event-id/sponsors/sponsorship-id/logo-id.png';
    await repo.uploadLogo('sponsorship-id', 'logo-id', file, 'Logotyp för testföretaget');
    const [[upload, options], [insert, row]] = request.mock.calls;
    expect(String(upload)).toBe(origin + '/storage/v1/object/sponsor-originals/' + path);
    expect(options?.method).toBe('POST');
    expect(new Headers(options?.headers).get('x-upsert')).toBe('false');
    expect(String(insert)).toBe(origin + '/rest/v1/sponsor_logo_versions');
    expect(JSON.parse(String(row?.body))).toEqual({
      id: 'logo-id', event_id: eventId, sponsorship_id: 'sponsorship-id', original_path: path,
      original_mime: 'image/png', original_bytes: file.size, alt_text: 'Logotyp för testföretaget',
    });
  });

  it('registrerar aldrig metadata för en fil som Storage avvisar', async () => {
    const { request, repo } = setup(json({ statusCode: '403', message: 'Denied' }, 403));
    await expect(repo.uploadLogo('sponsorship-id', 'logo-id', new File(['bild'], 'test.png', { type: 'image/png' }), 'Alt'))
      .rejects.toThrow('Originalet kunde inte laddas upp');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('kan registrera samma original efter avbrott mellan Storage och databasen', async () => {
    const { request, repo } = setup(
      json({ Key: 'logo' }), json({ code: '42501', message: 'Denied' }, 403),
      json({ statusCode: '409', message: 'Duplicate' }, 400), new Response(null, { status: 201 }),
    );
    const file = new File(['bild'], 'test.png', { type: 'image/png' });
    await expect(repo.uploadLogo('sponsorship-id', 'logo-id', file, 'Alt')).rejects.toThrow('kunde inte registreras');
    await repo.uploadLogo('sponsorship-id', 'logo-id', file, 'Alt');
    expect(request.mock.calls[0][0]).toBe(request.mock.calls[2][0]);
  });

  it('anropar godkännande med version och schemalagd UTC-tid', async () => {
    const { request, repo } = setup(new Response(null, { status: 204 }));
    const goLiveAt = '2027-01-03T08:30:00.000Z';
    await repo.approveVersion('version-id', goLiveAt);
    const [[url, options]] = request.mock.calls;
    expect(String(url)).toBe(origin + '/rest/v1/rpc/approve_version');
    expect(JSON.parse(String(options?.body))).toEqual({ p_version: 'version-id', p_go_live: goLiveAt });
  });
});
