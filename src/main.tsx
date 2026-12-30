import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover seamlessly when a new production deploy replaces old hashed JS chunks
// while a user still has an older tab open.
function reloadOnceForStaleChunk() {
  const KEY = 'ouonex_chunk_reload_at';
  const now = Date.now();
  const last = Number(sessionStorage.getItem(KEY) || '0');
  if (now - last > 15_000) {
    sessionStorage.setItem(KEY, String(now));
    window.location.reload();
  }
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnceForStaleChunk();
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String(event.reason?.message || event.reason || '');
  if (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed')
  ) {
    reloadOnceForStaleChunk();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
