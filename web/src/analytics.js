// Cookieless, first-party analytics for the founders' dashboard.
// No cookies, no IP addresses, no personal data. Sends only on the live domain (and locally for testing).
const ON = /(^|\.)anotherdimension\.tech$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);

let sid = '';
try {
  sid = sessionStorage.getItem('adt-sid') || '';
  if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('adt-sid', sid); }
} catch { sid = Math.random().toString(36).slice(2); }

const q = new URLSearchParams(location.search);
const base = {
  sid,
  path: location.pathname,
  lang: navigator.language,
  utm_source: q.get('utm_source') || undefined,
  utm_medium: q.get('utm_medium') || undefined,
  utm_campaign: q.get('utm_campaign') || undefined,
};
const seen = new Set();

export function track(type, value, extra = {}) {
  if (!ON) return;
  const body = JSON.stringify({ ...base, ...extra, type, value });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/collect', new Blob([body], { type: 'application/json' })))) {
      fetch('/api/collect', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
    }
  } catch { /* analytics must never break the site */ }
}

/** Once per session per chapter. */
export function trackChapter(name) {
  if (seen.has(name)) return;
  seen.add(name);
  track('chapter', name);
}

export function trackView() { track('view', null, { ref: document.referrer || undefined }); }
