import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth-context';
import type { AdminClient } from '../data/client';
import type { Company, Deal, Detail, Overview, Publication, SponsorRepository, Version } from '../data/sponsorRepository';
import { sponsorRepository } from '../data/sponsorRepository';
import { modules } from '../modules';
import { ModuleScreen } from '../ModuleScreen';
import { todayReminders } from './model';

vi.mock('../data/sponsorRepository', async importOriginal => ({
  ...await importOriginal<typeof import('../data/sponsorRepository')>(),
  sponsorRepository: vi.fn(),
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const time = '2026-12-08T08:30:00Z';
const company = { id: 'a', name: 'Åseda Åkeri', org_number: '559000-0001' } as Company;
const other = { id: 'b', name: 'Växjö Däck' } as Company;
const a = { id: 'deal-a', company_id: 'a', created_at: time, updated_at: time, stage: 'lead', cash_ore: 120000, in_kind_ore: 0 } as Deal;
const b = { ...a, id: 'deal-b', company_id: 'b', stage: 'contacted' } as Deal;
const task = { id: 'task-a', deal_id: 'deal-a', title: 'Ring tillbaka', due_at: time } as Overview['tasks'][number];
const overview: Overview = {
  companies: [company, other], deals: [a, b], packages: [], tasks: [task],
  stages: [
    { stage: 'lead', label: 'Lead', is_renewal: false, probability: 5, stale_after_days: 14, sort_order: 10 },
    { stage: 'contacted', label: 'Kontaktad', is_renewal: false, probability: 10, stale_after_days: 10, sort_order: 20 },
    { stage: 'avtal_klart', label: 'Avtal klart', is_renewal: false, probability: 100, stale_after_days: null, sort_order: 60 },
  ],
};
const version = {
  id: 'v1', review_state: 'in_review', version_no: 1, display_name: 'Åseda Åkeri',
  website: 'https://example.test', logo_version_id: 'logo-id', package_id: 'gold',
} as Version;
const defaultDetail: Detail = {
  contacts: [], activities: [], tasks: [task], deliveries: [], offers: [], types: [],
  agreement: undefined, sponsorship: undefined,
};
const publication: Publication = {
  versions: [version], fourEyes: false, tiers: [],
  logos: [{
    id: 'logo-id', alt_text: 'Åseda Åkeri', status: 'draft', public_path: 'logo.png', public_bytes: 1234,
    public_mime: 'image/png', width: 400, height: 300, created_at: time,
  } as Publication['logos'][number]],
  placements: [{
    id: 'placement', package_id: 'gold', surface: 'home_partners', logo_size: 'l',
    show_name: true, show_description: false, show_link: true,
  } as Publication['placements'][number]],
};

let host: HTMLDivElement;
let root: Root;
const repo = {
  overview: vi.fn<SponsorRepository['overview']>(),
  detail: vi.fn<SponsorRepository['detail']>(),
  publication: vi.fn<SponsorRepository['publication']>(),
  readiness: vi.fn<SponsorRepository['readiness']>(),
  moveDeal: vi.fn<SponsorRepository['moveDeal']>(),
  markWon: vi.fn<SponsorRepository['markWon']>(),
  completeTask: vi.fn<SponsorRepository['completeTask']>(),
  logoUrl: vi.fn<SponsorRepository['logoUrl']>(),
  approveLogo: vi.fn<SponsorRepository['approveLogo']>(),
  approveVersion: vi.fn<SponsorRepository['approveVersion']>(),
  uploadLogo: vi.fn<SponsorRepository['uploadLogo']>(),
  saveVersion: vi.fn<SponsorRepository['saveVersion']>(),
};
const client = {} as AdminClient;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  repo.overview.mockResolvedValue(overview);
  repo.detail.mockResolvedValue(defaultDetail);
  repo.publication.mockResolvedValue(publication);
  repo.readiness.mockResolvedValue([]);
  repo.logoUrl.mockReturnValue('http://localhost:54321/storage/logo.png');
  vi.mocked(sponsorRepository).mockReturnValue(repo as unknown as SponsorRepository);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(granted: string[] = ['sponsor.read', 'sponsor.write']) {
  const permissions = { status: 'ready' as const, permissions: granted, can: (key: string) => granted.includes(key), error: null, reload: vi.fn() };
  const module = modules.find(item => item.id === 'sponsorer')!;
  await act(async () => root.render(<AuthContext.Provider value={{ client, phase: 'ready', error: null, retry: vi.fn(), session: null }}>
    <ModuleScreen module={module} eventId="event" permissions={permissions} />
  </AuthContext.Provider>));
}
const buttons = (label: string, scope: ParentNode = host) => [...scope.querySelectorAll('button')].filter(item => item.textContent === label);
async function click(label: string, scope?: ParentNode) {
  const button = buttons(label, scope)[0];
  expect(button, label).toBeDefined();
  await act(async () => button.click());
}
async function setValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
function reviewData() {
  repo.overview.mockResolvedValue({ ...overview, deals: [{ ...a, stage: 'avtal_klart' }, b] });
  repo.detail.mockResolvedValue({ ...defaultDetail, sponsorship: { id: 's1' } as NonNullable<Detail['sponsorship']> });
}

describe('Sponsorer i adminskalet', () => {
  it('filtrerar företag på söktext och stadium', async () => {
    await render();
    await click('Företag');
    expect(buttons(other.name)).toHaveLength(1);
    await setValue(host.querySelector('input[type=search]')!, '559000');
    expect(buttons(company.name)).toHaveLength(1);
    expect(buttons(other.name)).toHaveLength(0);
    await setValue(host.querySelector('select')!, 'contacted');
    expect(host.textContent).toContain('Inga företag matchar filtren.');
  });

  it('flyttar via kortets knapp och skickar nästa steg med förfallotid', async () => {
    await render();
    const card = host.querySelector('[data-sponsor-stage=lead] article')!;
    await setValue(card.querySelector('select')!, 'contacted');
    await click('Flytta', card);
    await setValue(host.querySelector('input[name=nextStep]')!, 'Skicka underlag');
    await setValue(host.querySelector('input[name=nextDue]')!, '2026-12-08T14:00');
    await click('Bekräfta flytt');
    expect(repo.moveDeal).toHaveBeenCalledWith(a, 'contacted', {
      next_step: 'Skicka underlag', next_step_due: new Date('2026-12-08T14:00').toISOString(),
      lost_reason: null, resume_on: null,
    });
  });

  it('fångar pekardrag från handtaget och väljer kolumnen där kortet släpps', async () => {
    await render();
    const grip = host.querySelector<HTMLElement>('[data-sponsor-stage=lead] .sponsor-grip')!;
    Object.defineProperty(grip, 'setPointerCapture', { value: vi.fn() });
    const target = host.querySelector('[data-sponsor-stage=contacted]')!;
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', { value: () => target, configurable: true });
    const pointer = (kind: string, x: number) => {
      const event = new MouseEvent(kind, { button: 0, clientX: x, clientY: 40, bubbles: true });
      Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true }, pointerType: { value: 'touch' } });
      grip.dispatchEvent(event);
    };
    try {
      await act(async () => { pointer('pointerdown', 10); pointer('pointermove', 100); });
      expect(target.classList.contains('is-target')).toBe(true);
      await act(async () => pointer('pointerup', 100));
      expect(host.querySelector('.sponsor-transition h2')?.textContent).toContain('Kontaktad');
    } finally {
      if (original) Object.defineProperty(document, 'elementFromPoint', original);
      else Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('öppnar företagsdetaljen och markerar avtalet klart med manuell referens', async () => {
    await render();
    await click(company.name);
    expect(host.textContent).toContain('Kontaktlogg');
    expect(host.textContent).toContain('Leveranser');
    await click('Markera avtal klart');
    const transition = host.querySelector('.sponsor-transition')!;
    await setValue(transition.querySelector('input')!, 'Arkiv/AV-2027');
    await click('Markera avtal klart', transition);
    expect(repo.markWon).toHaveBeenCalledWith(a, 'Arkiv/AV-2027');
  });

  it('visar och klarmarkerar försenade uppföljningar i Idag', async () => {
    repo.overview.mockResolvedValue({ ...overview, tasks: [{ ...task, due_at: '2000-01-01T10:00:00Z' }] });
    await render();
    await click('Idag');
    expect(host.querySelector('.sponsor-today section')?.textContent).toContain('Ring tillbaka');
    await click('Klarmarkera');
    expect(repo.completeTask).toHaveBeenCalledWith('task-a');
  });

  it('döljer skrivåtgärder och visar förhandsvisningen för läsbehörighet', async () => {
    reviewData();
    await render(['sponsor.read']);
    expect(host.querySelector('.sponsor-grip')).toBeNull();
    expect(buttons('Flytta')).toHaveLength(0);
    await click(company.name);
    expect(host.textContent).toContain('Förhandsvisning på hemsidan');
    expect(host.querySelector('.sponsor-preview img')?.getAttribute('data-size')).toBe('l');
    expect(host.textContent).not.toContain('Lägg till kontakt');
    expect(buttons('Godkänn logotyp')).toHaveLength(0);
    expect(buttons('Ladda upp logotyp')).toHaveLength(0);
    expect(buttons('Godkänn webbversion')).toHaveLength(0);
  });

  it('låter en publicerare med skrivrätt godkänna logotypen och schemalägga en färdig version', async () => {
    reviewData();
    await render(['sponsor.read', 'sponsor.write', 'sponsor.publish']);
    await click(company.name);
    await click('Godkänn logotyp');
    expect(repo.approveLogo).toHaveBeenCalledWith('logo-id');
    await setValue(host.querySelector('input[name=goLive]')!, '2027-01-03T09:30');
    await click('Godkänn webbversion');
    expect(repo.approveVersion).toHaveBeenCalledWith('v1', new Date('2027-01-03T09:30').toISOString());
  });

  it('laddar upp original och kan skicka ett webbutkast till granskning med separat CMS-skrivbehörighet', async () => {
    reviewData();
    repo.publication.mockResolvedValue({ ...publication, versions: [{ ...version, review_state: 'draft' }] });
    await render(['sponsor.read', 'cms.write']);
    await click(company.name);
    const file = new File(['bild'], 'logo.png', { type: 'image/png' });
    const logos = host.querySelector('input[type=file]')!.closest('form')!;
    await setValue(logos.querySelector('input[name=alt]')!, 'Testlogotyp');
    const originalGet = FormData.prototype.get;
    const get = vi.spyOn(FormData.prototype, 'get').mockImplementation(function (this: FormData, name) {
      return name === 'logo' ? file : originalGet.call(this, name);
    });
    try {
      await act(async () => logos.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
      expect(repo.uploadLogo).toHaveBeenCalledWith('s1', expect.any(String), file, 'Testlogotyp');
    } finally { get.mockRestore(); }
    const display = host.querySelector<HTMLInputElement>('input[name=name]')!;
    await setValue(display, 'Nytt visningsnamn');
    expect(host.querySelector('.sponsor-preview h4')?.textContent).toBe('Nytt visningsnamn');
    await click('Skicka till granskning');
    expect(repo.saveVersion).toHaveBeenCalledWith(expect.objectContaining({ id: 'v1' }),
      expect.objectContaining({ display_name: 'Nytt visningsnamn', review_state: 'in_review' }));
    expect(buttons('Godkänn logotyp')).toHaveLength(0);
    expect(host.textContent).not.toContain('Redigera affär');
  });

  it('visar blockerande publiceringskrav och inaktiverar godkännandet', async () => {
    reviewData();
    repo.readiness.mockResolvedValue([{ code: 'delivery_pending', message: 'Obligatorisk leverans saknas' }]);
    await render(['sponsor.read', 'sponsor.write', 'sponsor.publish']);
    await click(company.name);
    expect(host.textContent).toContain('Obligatorisk leverans saknas');
    expect(buttons('Godkänn webbversion')[0].closest('fieldset')?.disabled).toBe(true);
    expect(repo.approveVersion).not.toHaveBeenCalled();
  });

  it('räknar efter svensk kalenderdag och respekterar parkerade respektive färdiga uppgifter', () => {
    const scoped = { ...overview, tasks: [
      task,
      { ...task, id: 'today', due_at: '2026-12-08T23:30:00Z' },
      { ...task, id: 'snoozed', snoozed_until: '2026-12-10T00:00:00Z' },
      { ...task, id: 'done', done_at: time },
    ] };
    expect(todayReminders(scoped, new Date('2026-12-08T23:05:00Z')).map(item => [item.id, item.overdue]))
      .toEqual([['task-a', true], ['today', false]]);
  });
});
