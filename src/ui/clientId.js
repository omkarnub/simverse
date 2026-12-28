// Random per-browser id so the worker can rate limit students who share one Wi-Fi IP.
let cached = '';
export function getClientId() {
  if (cached) return cached;
  try { cached = window.localStorage.getItem('simverse_client_id') || ''; } catch { /* private mode */ }
  if (!cached) {
    cached = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    try { window.localStorage.setItem('simverse_client_id', cached); } catch { /* ignore */ }
  }
  return cached;
}
