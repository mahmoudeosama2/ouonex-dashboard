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

function reportWebCrash(exceptionType: string, message: string, stack?: string) {
  try {
    const base = (import.meta.env.VITE_API_BASE_URL || 'https://api.ouonex.com/api/v1').replace(/\/$/, '');
    fetch(`${base}/telemetry/crashes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        app_id: 'dashboard',
        platform: 'web',
        severity: 'error',
        exception_type: exceptionType.slice(0, 160),
        message: message.slice(0, 3500),
        stack_trace: stack ? stack.slice(0, 12000) : undefined,
        screen: window.location.pathname + window.location.hash,
        os_version: navigator.userAgent.slice(0, 60),
      }),
    }).catch(() => {});
  } catch {
    // Never throw from crash reporter
  }
}

window.addEventListener('error', (event) => {
  if (!event.message) return;
  reportWebCrash(event.error?.name || 'WindowError', event.message, event.error?.stack);
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String(event.reason?.message || event.reason || '');
  if (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed')
  ) {
    reloadOnceForStaleChunk();
    return;
  }
  if (msg) {
    reportWebCrash(event.reason?.name || 'UnhandledRejection', msg, event.reason?.stack);
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
