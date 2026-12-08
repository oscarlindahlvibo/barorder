import { useEffect, useRef, useState } from 'react';
type Detector = { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;
export function CameraInput({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const Constructor = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  useEffect(() => {
    if (!active || !Constructor) return;
    const videoElement = video.current;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => stream?.getTracks().forEach(track => track.stop());
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) { stop(); return; }
        const element = videoElement;
        if (!element) { stop(); return; }
        element.srcObject = stream;
        await element.play();
        const detector = new Constructor({ formats: ['qr_code', 'code_128'] });
        async function scan() {
          try {
            if (stopped) return;
            const codes = await detector.detect(element!);
            if (stopped) return;
            if (codes[0]?.rawValue) { onCode(codes[0].rawValue); setActive(false); stop(); }
            else timer = setTimeout(() => void scan(), 350);
          } catch { if (!stopped) { setError('Koden kunde inte läsas. Använd textinmatningen.'); setActive(false); stop(); } }
        }
        if (!stopped) await scan();
      } catch { stop(); if (!stopped) { setError('Kameran kunde inte startas. Kontrollera kameratillstånd eller använd textinmatningen.'); setActive(false); } }
    })();
    return () => { stopped = true; clearTimeout(timer); stop(); if (videoElement) videoElement.srcObject = null; };
  }, [active, Constructor, onCode]);
  if (!Constructor) return <p>Kameraläsning stöds inte i denna webbläsare. Ange nummer eller använd en skanner som skriver text.</p>;
  return <div><button type="button" onClick={() => { setError(''); setActive(v => !v); }}>{active ? 'Stäng kamera' : 'Läs kod med kamera'}</button>
    {active && <video ref={video} muted playsInline aria-label="Kamera för kodläsning" />}{error && <p role="alert">{error}</p>}</div>;
}
