import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from './auth-context';
import type { AdminClient } from './data/client';
import { MfaStep } from './MfaStep';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let host: HTMLDivElement;
const listFactors = vi.fn();
const unenroll = vi.fn();
const enroll = vi.fn();
const challengeAndVerify = vi.fn();
const retry = vi.fn();
const client = { auth: { mfa: { listFactors, unenroll, enroll, challengeAndVerify } } } as unknown as AdminClient;
async function render() {
  await act(async () => root.render(<AuthContext.Provider value={{ client, phase: 'mfa', session: null, error: null, retry }}><MfaStep /></AuthContext.Provider>));
}
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
it('rensar endast övergiven TOTP från all-listan när aktivering startas och verifierar den nya faktorn', async () => {
  // SDK:s totp-lista innehåller enbart verifierade faktorer. Övergivna finns i all.
  listFactors.mockResolvedValue({ data: { totp: [], all: [
    { id: 'old', factor_type: 'totp', status: 'unverified' },
    { id: 'phone', factor_type: 'phone', status: 'unverified' },
  ] }, error: null });
  unenroll.mockResolvedValue({ error: null }); enroll.mockResolvedValue({ data: { id: 'new', totp: { qr_code: '<svg/>', secret: 'test-only' } }, error: null });
  challengeAndVerify.mockResolvedValue({ error: null });
  await render(); expect(enroll).not.toHaveBeenCalled();
  await act(async () => host.querySelector('button')!.click());
  expect(unenroll).toHaveBeenCalledOnce(); expect(unenroll).toHaveBeenCalledWith({ factorId: 'old' });
  expect(host.querySelector('img')?.getAttribute('src')).toContain('data:image/svg+xml');
  host.querySelector('input')!.value = '012345';
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: 'new', code: '012345' }); expect(retry).toHaveBeenCalledOnce();
});
it('använder verifierad faktor och visar fel vid ogiltig kod', async () => {
  listFactors.mockResolvedValue({ data: { totp: [{ id: 'verified', status: 'verified' }], all: [] }, error: null });
  challengeAndVerify.mockResolvedValue({ error: new Error('invalid') });
  await render(); expect(enroll).not.toHaveBeenCalled(); expect(unenroll).not.toHaveBeenCalled();
  host.querySelector('input')!.value = '123456';
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: 'verified', code: '123456' });
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Koden kunde inte verifieras'); expect(retry).not.toHaveBeenCalled();
});
