import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import { AuthContext, type AuthState } from './auth-context';
import type { AdminClient } from './data/client';
import { usePermissions, type Permissions } from './usePermissions';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
const session = (token: string) => ({ access_token: token, user: { id: token } }) as Session;
let root: Root;
let host: HTMLDivElement;
let current: Permissions;
let auth: AuthState;
let eventId: string | null;
const rpc = vi.fn();
const schema = vi.fn(() => ({ rpc }));
const client = { schema } as unknown as AdminClient;
function Probe() { current = usePermissions(eventId); return <p>{current.status}</p>; }
async function render() {
  await act(async () => { root.render(<AuthContext.Provider value={{ ...auth, client, retry: vi.fn() }}><Probe /></AuthContext.Provider>); });
}
beforeEach(() => {
  vi.useRealTimers(); rpc.mockReset(); schema.mockClear();
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  auth = { session: session('alice'), phase: 'ready', error: null }; eventId = 'event-a';
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });
describe('usePermissions', () => {
  it('läser RPC i core med valt event och tolkar exakta permissions', async () => {
    rpc.mockResolvedValue({ data: ['sponsor.read'], error: null }); await render();
    expect(schema).toHaveBeenCalledWith('core'); expect(rpc).toHaveBeenCalledWith('my_permissions', { p_event_id: 'event-a' });
    expect(current.can('sponsor.read')).toBe(true); expect(current.can('sponsor.write')).toBe(false); expect(current.can('sponsor')).toBe(false);
  });
  it('hanterar globalt scope, wildcard och tom behörighetslista', async () => {
    eventId = null; rpc.mockResolvedValueOnce({ data: ['*'], error: null }); await render();
    expect(rpc).toHaveBeenCalledWith('my_permissions', {}); expect(current.can('cms.publish')).toBe(true);
    rpc.mockResolvedValueOnce({ data: [], error: null }); await act(async () => current.reload());
    expect(current.status).toBe('ready'); expect(current.can('cms.publish')).toBe(false);
  });
  it('stänger åtkomst under laddning, vid fel och efter återförsök', async () => {
    const pending = deferred<{ data: string[] | null; error: object | null }>(); rpc.mockReturnValueOnce(pending.promise); await render();
    expect(current.status).toBe('loading'); expect(current.can('sponsor.read')).toBe(false);
    await act(async () => pending.resolve({ data: null, error: {} })); expect(current.status).toBe('error');
    rpc.mockResolvedValueOnce({ data: ['cms.read'], error: null }); await act(async () => current.reload());
    expect(current.can('cms.read')).toBe(true);
  });
  it('ger inget tillträde vid nätverksfel eller ogiltigt RPC-svar', async () => {
    rpc.mockRejectedValueOnce(new Error('offline')); await render(); expect(current.status).toBe('error');
    rpc.mockResolvedValueOnce({ data: [123], error: null }); await act(async () => current.reload()); expect(current.status).toBe('error');
  });
  it('ignorerar gammalt eventsvar och återkallar föregående event direkt', async () => {
    const old = deferred<{ data: string[]; error: null }>(); rpc.mockReturnValueOnce(old.promise); await render();
    eventId = 'event-b'; rpc.mockResolvedValueOnce({ data: ['cms.read'], error: null }); await render();
    await act(async () => old.resolve({ data: ['*'], error: null }));
    expect(current.can('cms.read')).toBe(true); expect(current.can('sponsor.write')).toBe(false);
    eventId = 'event-c'; rpc.mockReturnValueOnce(new Promise(() => {})); await render();
    expect(current.status).toBe('loading'); expect(current.can('cms.read')).toBe(false);
  });
  it('raderar behörigheter direkt vid utloggning, kontobyte och MFA-steg', async () => {
    rpc.mockResolvedValue({ data: ['*'], error: null }); await render(); expect(current.can('users.manage')).toBe(true);
    auth = { session: null, phase: 'signedOut', error: null }; await render(); expect(current.can('users.manage')).toBe(false);
    auth = { session: session('bob'), phase: 'mfa', error: null }; await render(); expect(current.can('users.manage')).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
    auth = { ...auth, phase: 'ready' }; rpc.mockReturnValueOnce(new Promise(() => {})); await render();
    expect(current.status).toBe('loading'); expect(current.can('users.manage')).toBe(false);
  });
  it('läser om permissions efter tokenförnyelse och när fönstret får fokus', async () => {
    rpc.mockResolvedValueOnce({ data: ['*'], error: null }); await render();
    auth = { ...auth, session: session('alice-refreshed') }; rpc.mockResolvedValueOnce({ data: [], error: null }); await render();
    expect(current.can('users.manage')).toBe(false);
    rpc.mockResolvedValueOnce({ data: ['planning.read'], error: null });
    await act(async () => window.dispatchEvent(new Event('focus'))); expect(current.can('planning.read')).toBe(true);
  });
  it('kontrollerar utgångna roller periodiskt', async () => {
    vi.useFakeTimers(); rpc.mockResolvedValueOnce({ data: ['*'], error: null }); await render();
    rpc.mockResolvedValueOnce({ data: [], error: null }); await act(async () => vi.advanceTimersByTime(60_000));
    expect(current.can('users.manage')).toBe(false);
  });
});
