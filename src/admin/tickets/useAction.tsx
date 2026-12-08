import { useEffect, useRef, useState } from 'react';
export function useAction() {
  const lock = useRef(false);
  const alive = useRef(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function run(action: () => Promise<unknown>, done: () => void) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setFeedback(undefined);
    try {
      await action();
      if (alive.current) { setFeedback({ error: false, text: 'Åtgärden har tagits emot. Läs in igen för att se aktuellt resultat.' }); done(); }
    } catch { if (alive.current) setFeedback({ error: true, text: 'Åtgärden misslyckades. Kontrollera behörighet, underlag och anslutning och försök igen.' }); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  return { busy, run, feedback: feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p> };
}
