import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import { AuthProvider } from './AuthProvider';
import { useAdminAuth } from './auth-context';
import type { AdminClient } from './data/client';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let host: HTMLDivElement;
let emit: (event: string, session: Session | null) => void;
const unsubscribe = vi.fn();
const getSession = vi.fn();
const assurance = vi.fn();
const client = { auth: { getSession, mfa: { getAuthenticatorAssuranceLevel: assurance }, onAuthStateChange: (listener: typeof emit) => { emit = listener; return { data: { subscription: { unsubscribe } } }; } } } as unknown as AdminClient;
const session = { access_token: 'alice', user: { id: 'alice' } } as Session;
function Probe() { const auth = useAdminAuth(); return <p>{auth.phase}</p>; }
async function render() { await act(async () => root.render(<AuthProvider client={client}><Probe /></AuthProvider>)); }
beforeEach(() => {
  getSession.mockReset(); assurance.mockReset();
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('AuthProvider', () => {
  it('återställer en AAL2-session och tar bort den vid utloggning', async () => {
    getSession.mockResolvedValue({ data: { session }, error: null }); assurance.mockResolvedValue({ data: { currentLevel: 'aal2' }, error: null });
    await render(); expect(host.textContent).toBe('ready');
    await act(async () => emit('SIGNED_OUT', null)); expect(host.textContent).toBe('signedOut');
  });
  it('kräver TOTP för återställd AAL1-session', async () => {
    getSession.mockResolvedValue({ data: { session }, error: null }); assurance.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    await render(); expect(host.textContent).toBe('mfa');
  });
  it('visar fel när sessions- eller AAL-kontrollen misslyckas', async () => {
    getSession.mockRejectedValue(new Error('offline')); await render(); expect(host.textContent).toBe('error');
    assurance.mockResolvedValue({ data: null, error: new Error('offline') }); await act(async () => emit('SIGNED_IN', session));
    expect(host.textContent).toBe('error');
  });
  it('låter inte en gammal sessionsläsning återställa utloggad användare', async () => {
    let resolve!: (value: unknown) => void;
    getSession.mockReturnValue(new Promise(r => { resolve = r; })); await render(); expect(host.textContent).toBe('loading');
    await act(async () => emit('SIGNED_OUT', null));
    await act(async () => resolve({ data: { session }, error: null }));
    expect(host.textContent).toBe('signedOut'); expect(assurance).not.toHaveBeenCalled();
  });
  it('låter inte ett gammalt AAL-svar öppna en avslutad session', async () => {
    let resolve!: (value: unknown) => void;
    getSession.mockResolvedValue({ data: { session }, error: null }); assurance.mockReturnValue(new Promise(r => { resolve = r; }));
    await render(); expect(host.textContent).toBe('loading');
    await act(async () => emit('SIGNED_OUT', null));
    await act(async () => resolve({ data: { currentLevel: 'aal2' }, error: null })); expect(host.textContent).toBe('signedOut');
  });
  it('kontrollerar AAL igen även när Auth-händelsen återanvänder sessionsobjektet', async () => {
    getSession.mockResolvedValue({ data: { session }, error: null }); assurance.mockResolvedValueOnce({ data: { currentLevel: 'aal1' }, error: null });
    await render(); expect(host.textContent).toBe('mfa');
    assurance.mockResolvedValueOnce({ data: { currentLevel: 'aal2' }, error: null }); await act(async () => emit('MFA_CHALLENGE_VERIFIED', session));
    expect(host.textContent).toBe('ready');
  });
});
