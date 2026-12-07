import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from './auth-context';
import type { AdminClient } from './data/client';
import type { Permissions } from './usePermissions';
import { RouteGuard } from './RouteGuard';
import { modules } from './modules';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let host: HTMLDivElement;
const reload = vi.fn();
async function render(status: Permissions['status'], granted: string[] = [], phase: AuthState['phase'] = 'ready') {
  const permissions: Permissions = { status, permissions: granted, error: status === 'error' ? 'Behörigheterna kunde inte hämtas.' : null, can: p => granted.includes(p) || granted.includes('*'), reload };
  await act(async () => root.render(<AuthContext.Provider value={{ client: {} as AdminClient, session: null, phase, error: null, retry: vi.fn() }}><RouteGuard required={['sponsor.read']} permissions={permissions}><p>Skyddat innehåll</p></RouteGuard></AuthContext.Provider>));
}
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('RouteGuard', () => {
  it.each(['loading', 'signedOut', 'mfa', 'error'] as const)('spärrar direktlänk för auth-fas %s', async phase => {
    await render('ready', ['*'], phase); expect(host.textContent).not.toContain('Skyddat innehåll');
  });
  it('visar laddning och håller skyddat innehåll borta', async () => { await render('loading'); expect(host.querySelector('[role=status]')).not.toBeNull(); expect(host.textContent).not.toContain('Skyddat innehåll'); });
  it('visar ett återförsök vid behörighetsfel', async () => { await render('error'); expect(host.querySelector('[role=alert]')).not.toBeNull(); await act(async () => host.querySelector('button')!.click()); expect(reload).toHaveBeenCalledOnce(); });
  it('nekar direktlänk utan rätt permission även med annan läsrättighet', async () => { await render('ready', ['cms.read']); expect(host.textContent).toContain('Du saknar behörighet'); expect(host.textContent).not.toContain('Skyddat innehåll'); });
  it.each([['sponsor.read'], ['*']])('släpper igenom %s och stänger igen vid återkallad permission', async permission => { await render('ready', [permission]); expect(host.textContent).toContain('Skyddat innehåll'); await render('ready', []); expect(host.textContent).not.toContain('Skyddat innehåll'); });
  it('använder samma permissions för sidomeny och routes', () => {
    const visible = modules.filter(m => m.permissions.some(p => ['sponsor.read'].includes(p)));
    expect(visible.map(m => m.id)).toEqual(['oversikt', 'sponsorer']);
  });
});
