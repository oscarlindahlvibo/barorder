import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import EntryRouter from './admin/EntryRouter.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EntryRouter />
  </StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Appen fungerar även utan service worker.
    });
  });
}
