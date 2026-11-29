import { useEffect, useRef, useState } from 'react';
import { ENQUIRY_TYPES, EMAILS, LEGAL_NAME } from './content.js';
import { track } from './analytics.js';

// Cloudflare Turnstile is used only when a site key is configured at build time.
const TURNSTILE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

function useTurnstile(ref, active) {
  const [token, setToken] = useState('');
  useEffect(() => {
    if (!TURNSTILE_KEY || !active || !ref.current) return undefined;
    let id;
    const render = () => {
      id = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_KEY, theme: 'dark', callback: setToken, 'expired-callback': () => setToken(''),
      });
    };
    if (window.turnstile) render();
    else {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = render;
      document.head.appendChild(s);
    }
    return () => { if (id !== undefined && window.turnstile) window.turnstile.remove(id); };
  }, [ref, active]);
  return token;
}

function Field({ label, required, children, wide }) {
  return (
    <label className={`field ${wide ? 'wide' : ''}`}>
      <span>{label}{required && <i aria-hidden="true"> *</i>}</span>
      {children}
    </label>
  );
}

export default function AccessForm() {
  const [tab, setTab] = useState('guestlist');
  const [enquiry, setEnquiry] = useState(ENQUIRY_TYPES[0]);
  const [status, setStatus] = useState({ state: 'idle', msg: '' });
  const tsRef = useRef(null);
  const token = useTurnstile(tsRef, status.state !== 'done');

  useEffect(() => {
    const on = (e) => { setTab('business'); setEnquiry(e.detail); };
    window.addEventListener('adt:enquiry', on);
    return () => window.removeEventListener('adt:enquiry', on);
  }, []);

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    data.kind = tab;
    data.turnstile = token;
    setStatus({ state: 'sending', msg: '' });
    try {
      const res = await fetch('/api/inquiry', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) throw new Error(body.error || 'Something went wrong.');
      form.reset();
      track('form', tab === 'guestlist' ? 'guestlist' : data.enquiry || 'business');
      setStatus({ state: 'done', msg: tab === 'guestlist'
        ? 'Received. If it’s a fit, you’ll hear from us personally before the first date is announced.'
        : 'Received. One of the founders will reply within two working days.' });
    } catch (err) {
      setStatus({ state: 'error', msg: `${err.message} You can also write to ${EMAILS.nonidh}.` });
    }
  }

  if (status.state === 'done') {
    return (
      <div className="form-done rv" role="status">
        <p>{status.msg}</p>
        <button type="button" className="btn btn-ghost" onClick={() => setStatus({ state: 'idle', msg: '' })}>
          Send another
        </button>
      </div>
    );
  }

  return (
    <form className="access-form" onSubmit={submit} noValidate={false}>
      <div className="tabs" role="tablist" aria-label="Request type">
        {[['guestlist', 'Guestlist'], ['business', 'Business enquiry']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      <div className="fields">
        <Field label="Full name" required><input name="name" autoComplete="name" required maxLength={120} /></Field>
        <Field label="Email" required><input name="email" type="email" autoComplete="email" required maxLength={160} /></Field>
        <Field label={tab === 'guestlist' ? 'Mobile (WhatsApp)' : 'Phone'} required={tab === 'guestlist'}>
          <input name="phone" type="tel" autoComplete="tel" required={tab === 'guestlist'} maxLength={20} />
        </Field>
        <Field label="City" required={tab === 'guestlist'}>
          <input name="city" autoComplete="address-level2" required={tab === 'guestlist'} maxLength={80} />
        </Field>

        {tab === 'guestlist' ? (
          <>
            <Field label="Instagram"><input name="instagram" placeholder="@handle" maxLength={60} /></Field>
            <Field label="Year of birth" required>
              <input name="birthYear" inputMode="numeric" pattern="(19|20)[0-9]{2}" required maxLength={4} placeholder="YYYY" />
            </Field>
            <Field label="Who introduced you?" wide><input name="referral" maxLength={120} /></Field>
          </>
        ) : (
          <>
            <Field label="Company"><input name="company" autoComplete="organization" maxLength={120} /></Field>
            <Field label="Enquiry" required>
              <select name="enquiry" value={enquiry} onChange={(e) => setEnquiry(e.target.value)} required>
                {ENQUIRY_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Event date (if known)"><input name="eventDate" type="date" /></Field>
            <Field label="Guests / scale"><input name="scale" maxLength={60} placeholder="e.g. 400 guests, 20×10 ft LED" /></Field>
            <Field label="Tell us more" required wide><textarea name="message" rows={4} required maxLength={2000} /></Field>
          </>
        )}

        {/* Honeypot: real people never see or fill this. */}
        <input name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      </div>

      <label className="consent">
        <input type="checkbox" name="consent" value="yes" required />
        <span>
          I agree that {LEGAL_NAME} may store these details to respond to this request, as described in the{' '}
          <a href="/privacy">privacy notice</a>. I can ask for them to be deleted at any time.
          {tab === 'guestlist' && ' Entry to any event serving alcohol is subject to the legal drinking age of that state.'}
        </span>
      </label>

      <div ref={tsRef} className="turnstile" />

      <div className="form-actions">
        <button className="btn btn-solid" disabled={status.state === 'sending'}>
          {status.state === 'sending' ? 'Sending…' : tab === 'guestlist' ? 'Request an invitation' : 'Send enquiry'}
        </button>
        {status.state === 'error' && <p className="form-error" role="alert">{status.msg}</p>}
      </div>
    </form>
  );
}
