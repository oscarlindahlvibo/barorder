import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraInput } from './CameraInput';
let root: Root; let host: HTMLDivElement;
const onCode = vi.fn();
const stop = vi.fn();
const detect = vi.fn();
const getUserMedia = vi.fn();
let oldMedia: PropertyDescriptor | undefined;
let oldDetector: PropertyDescriptor | undefined;
beforeEach(() => {
  vi.resetAllMocks();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  oldMedia = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices'); oldDetector = Object.getOwnPropertyDescriptor(window, 'BarcodeDetector');
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  Object.defineProperty(window, 'BarcodeDetector', { configurable: true, value: class { detect = detect; } });
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks();
  if (oldMedia) Object.defineProperty(navigator, 'mediaDevices', oldMedia); else Reflect.deleteProperty(navigator, 'mediaDevices');
  if (oldDetector) Object.defineProperty(window, 'BarcodeDetector', oldDetector); else Reflect.deleteProperty(window, 'BarcodeDetector');
});
async function render() { await act(async () => root.render(<CameraInput onCode={onCode} />)); }
async function start() { await act(async () => host.querySelector('button')!.click()); }
describe('Kameraläsning utan extra beroenden', () => {
  it('begär kamera först på användarens klick och stänger efter avläst kod', async () => {
    detect.mockResolvedValue([{ rawValue: 'ABC12' }]);
    await render(); expect(getUserMedia).not.toHaveBeenCalled(); await start();
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: 'environment' }, audio: false });
    expect(onCode).toHaveBeenCalledWith('ABC12'); expect(stop).toHaveBeenCalled(); expect(host.querySelector('video')).toBeNull();
  });
  it('stänger en ström som anländer efter att komponenten avmonterats', async () => {
    let resolve!: (value: unknown) => void; getUserMedia.mockReturnValue(new Promise(r => { resolve = r; }));
    await render(); await start(); await act(async () => root.render(null));
    await act(async () => resolve({ getTracks: () => [{ stop }] }));
    expect(stop).toHaveBeenCalled(); expect(onCode).not.toHaveBeenCalled();
  });
  it('visar reservinmatning vid nekat kameratillstånd', async () => {
    getUserMedia.mockRejectedValue(new Error('Permission denied'));
    await render(); await start(); expect(host.querySelector('[role=alert]')?.textContent).toContain('textinmatningen');
  });
  it('visar textalternativ när BarcodeDetector saknas', async () => {
    Reflect.deleteProperty(window, 'BarcodeDetector'); await render();
    expect(host.textContent).toContain('skanner som skriver text'); expect(host.querySelector('button')).toBeNull();
  });
});
