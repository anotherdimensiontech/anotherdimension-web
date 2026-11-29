import { useCallback, useEffect, useMemo, useState } from 'react';

// ---------- data ----------
async function api(path, opts = {}) {
  const res = await fetch(`/api/founders${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
  return data;
}

const STATUS = {
  Completed: { cls: 'st-done', icon: '✓' },
  'In Progress': { cls: 'st-prog', icon: '◐' },
  'Not Started': { cls: 'st-todo', icon: '○' },
  Blocked: { cls: 'st-block', icon: '■' },
};
const STATUS_ORDER = ['Completed', 'In Progress', 'Blocked', 'Not Started'];
const WORKSTREAMS = ['Legal & Finance', 'Brand, MARCOM & AI', 'Tech & AV', 'Events, F&B & Artists', 'Roadmap', 'Master notes'];
const INQ = ['new', 'contacted', 'invited', 'declined', 'closed'];
const EARLY_EVENT = '2027-03-27';

const fmtDate = (d) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 864e5);
const inr = (n) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN')}`);
const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Star({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c.8 6.4 4.8 10.6 12 12-7.2 1.4-11.2 5.6-12 12-.8-6.4-4.8-10.6-12-12C7.2 10.6 11.2 6.4 12 0z" fill="currentColor" />
    </svg>
  );
}

function StatusPill({ status, overdue }) {
  if (overdue) return <span className="pill st-late"><i aria-hidden="true">!</i>Overdue</span>;
  const s = STATUS[status] || STATUS['Not Started'];
  return <span className={`pill ${s.cls}`}><i aria-hidden="true">{s.icon}</i>{status}</span>;
}

function Empty({ title, children }) {
  return (
    <div className="empty">
      <Star className="empty-star" />
      <p className="empty-title">{title}</p>
      <p>{children}</p>
    </div>
  );
}

// ---------- Overview ----------
function Tile({ label, value, sub, tone }) {
  return (
    <div className={`tile ${tone || ''}`}>
      <p className="tile-label">{label}</p>
      <p className="tile-value">{value}</p>
      {sub && <p className="tile-sub">{sub}</p>}
    </div>
  );
}

function WorkstreamBars({ byWs }) {
  const [tip, setTip] = useState(null);
  const rows = WORKSTREAMS.map((ws) => {
    const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, byWs.find((r) => r.workstream === ws && r.status === s)?.n || 0]));
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return { ws, counts, total };
  }).filter((r) => r.total);
  return (
    <div className="card">
      <div className="card-head">
        <h2>Progress by workstream</h2>
        <ul className="legend" aria-label="Legend">
          {STATUS_ORDER.map((s) => <li key={s}><span className={`sw ${STATUS[s].cls}`} />{s}</li>)}
        </ul>
      </div>
      <div className="bars" onMouseLeave={() => setTip(null)}>
        {rows.map((r) => (
          <div key={r.ws} className="bar-row">
            <p className="bar-label">{r.ws}</p>
            <div className="bar" role="img" aria-label={`${r.ws}: ${STATUS_ORDER.map((s) => `${r.counts[s]} ${s}`).join(', ')}`}>
              {STATUS_ORDER.filter((s) => r.counts[s]).map((s) => (
                <span
                  key={s}
                  className={`seg ${STATUS[s].cls}`}
                  style={{ flexGrow: r.counts[s] }}
                  onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, text: `${r.ws} · ${s}: ${r.counts[s]} of ${r.total}` })}
                />
              ))}
            </div>
            <p className="bar-val">{r.counts.Completed}/{r.total}</p>
          </div>
        ))}
      </div>
      {tip && <div className="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>{tip.text}</div>}
    </div>
  );
}

function ItemList({ title, items, today, empty, onOpen }) {
  return (
    <div className="card">
      <div className="card-head"><h2>{title}</h2><span className="count">{items.length}</span></div>
      {items.length === 0 ? <p className="muted pad">{empty}</p> : (
        <ul className="mini-list">
          {items.map((i) => {
            const d = i.target_date ? daysBetween(today, i.target_date) : null;
            return (
              <li key={i.id}>
                <button type="button" onClick={() => onOpen(i.id)}>
                  <span className="mono id">{i.id}</span>
                  <span className="mini-title">{i.title}</span>
                  <span className="mini-owner">{i.owner}</span>
                  <span className={`mini-when ${d < 0 ? 'late' : ''}`}>{d < 0 ? `${-d}d late` : d === 0 ? 'today' : `in ${d}d`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Activity({ rows }) {
  return (
    <div className="card">
      <div className="card-head"><h2>Recent activity</h2></div>
      {rows.length === 0 ? <p className="muted pad">No changes yet. Every edit by a founder or an agent is recorded here.</p> : (
        <ul className="activity">
          {rows.map((c) => (
            <li key={c.id}>
              <span className="mono when">{when(c.at)}</span>
              <span><b>{c.actor.split('@')[0]}</b> changed <span className="mono">{c.item_id || c.note}</span> {c.field}: {c.old_value ?? '—'} → <b>{c.new_value ?? '—'}</b></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Overview({ data, items, onOpen, go }) {
  if (!data) return <p className="muted">Loading…</p>;
  const t = (s) => items.filter((i) => i.status === s).length;
  const newInq = data.newInquiries.reduce((a, r) => a + r.n, 0);
  const toEvent = daysBetween(data.today, EARLY_EVENT);
  return (
    <>
      <div className="tiles">
        <Tile label="Days to the Early Event" value={toEvent} sub="Target: late March 2027" tone="hero" />
        <Tile label="Completed" value={t('Completed')} sub={`of ${items.length} items`} />
        <Tile label="In progress" value={t('In Progress')} />
        <Tile label="Not started" value={t('Not Started')} />
        <Tile label="Overdue" value={data.overdue.length} sub={data.overdue.length ? 'Needs attention' : 'All on time'} tone={data.overdue.length ? 'alert' : ''} />
        <button type="button" className="tile tile-btn" onClick={() => go('inbox')}>
          <p className="tile-label">New requests</p><p className="tile-value">{newInq}</p><p className="tile-sub">Guestlist and business</p>
        </button>
      </div>
      <div className="grid-2">
        <WorkstreamBars byWs={data.byWs} />
        <ItemList title="Overdue" items={data.overdue} today={data.today} onOpen={onOpen} empty="Nothing overdue." />
      </div>
      <div className="grid-2">
        <ItemList title="Due in the next 30 days" items={data.dueSoon} today={data.today} onOpen={onOpen} empty="Nothing due in the next 30 days." />
        <Activity rows={data.recent} />
      </div>
    </>
  );
}

// ---------- Tracker ----------
function ItemDrawer({ item, today, onClose, onSaved }) {
  const [form, setForm] = useState({ status: item.status, notes: item.notes || '', actual_cost: item.actual_cost ?? '' });
  const [msg, setMsg] = useState('');
  const overdue = item.status !== 'Completed' && item.target_date && item.target_date < today;
  async function save() {
    setMsg('Saving…');
    try {
      const r = await api(`/items/${item.id}`, { method: 'PATCH', body: form });
      onSaved(r.item);
      setMsg('Saved.');
    } catch (e) { setMsg(e.message); }
  }
  return (
    <div className="drawer-bg" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label={`${item.id} details`}>
        <button type="button" className="x" onClick={onClose} aria-label="Close">×</button>
        <p className="mono eyebrow">{item.id} · {item.workstream}</p>
        <h2>{item.title}</h2>
        <StatusPill status={item.status} overdue={overdue} />
        <p className="detail">{item.detail}</p>
        <dl className="facts">
          <div><dt>Owner</dt><dd>{item.owner || '—'}</dd></div>
          {item.support && <div><dt>Support</dt><dd>{item.support}</dd></div>}
          <div><dt>Target</dt><dd>{item.target || '—'}{item.target_date && item.target !== item.target_date ? ` (by ${fmtDate(item.target_date)})` : ''}</dd></div>
          {item.priority && <div><dt>Priority</dt><dd>{item.priority}</dd></div>}
          {item.category && <div><dt>Category</dt><dd>{item.category}</dd></div>}
          <div><dt>Agent</dt><dd className="mono">{item.agent}</dd></div>
          <div><dt>Est. cost</dt><dd>{inr(item.est_cost)}</dd></div>
          {item.remarks && <div className="wide"><dt>Remarks</dt><dd>{item.remarks}</dd></div>}
        </dl>
        <div className="edit">
          <label>Status
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {Object.keys(STATUS).map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Actual cost (₹)
            <input inputMode="numeric" value={form.actual_cost} onChange={(e) => setForm({ ...form, actual_cost: e.target.value })} />
          </label>
          <label className="wide">Notes
            <textarea rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>
        </div>
        <div className="drawer-actions">
          <button type="button" className="btn solid" onClick={save}>Save</button>
          <span className="muted">{msg}</span>
        </div>
        {item.updated_at && <p className="muted small">Last changed {when(item.updated_at)} by {item.updated_by}</p>}
      </aside>
    </div>
  );
}

function Tracker({ items, today, onOpen }) {
  const [ws, setWs] = useState('All');
  const [owner, setOwner] = useState('All');
  const [status, setStatus] = useState('All');
  const [q, setQ] = useState('');
  const owners = useMemo(() => ['All', ...new Set(items.map((i) => i.owner).filter(Boolean))], [items]);
  const rows = items.filter((i) =>
    (ws === 'All' || i.workstream === ws) &&
    (owner === 'All' || i.owner === owner) &&
    (status === 'All' || (status === 'Overdue' ? i.status !== 'Completed' && i.target_date < today : i.status === status)) &&
    (!q || `${i.id} ${i.title} ${i.detail}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="filters">
        <select value={ws} onChange={(e) => setWs(e.target.value)} aria-label="Workstream">{['All', ...WORKSTREAMS].map((w) => <option key={w}>{w}</option>)}</select>
        <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner">{owners.map((o) => <option key={o}>{o}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">{['All', 'Overdue', ...Object.keys(STATUS)].map((s) => <option key={s}>{s}</option>)}</select>
        <input type="search" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted">{rows.length} items</span>
      </div>
      <div className="card table-card">
        <table>
          <thead><tr><th>ID</th><th>Item</th><th>Owner</th><th>Status</th><th>Target</th></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id} onClick={() => onOpen(i.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(i.id)}>
                <td className="mono id">{i.id}</td>
                <td><span className="t-title">{i.title}</span><span className="t-ws">{i.workstream}</span></td>
                <td>{i.owner}</td>
                <td><StatusPill status={i.status} overdue={i.status !== 'Completed' && i.target_date && i.target_date < today} /></td>
                <td className="nowrap">{i.target || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------- Roadmap ----------
const MONTHS = [['Nov-Dec', 'Nov–Dec'], ['Jan-Feb', 'Jan–Feb'], ['Mar (Early Event)', 'March'], ['April', 'April'], ['May', 'May'], ['June', 'June']];
function Roadmap({ items, today, onOpen }) {
  const ms = items.filter((i) => i.id.startsWith('MS-'));
  // Today's position across Nov 2026 – Jun 2027 (8 months over 6 columns: 2,2,1,1,1,1).
  const colStarts = ['2026-11-01', '2027-01-01', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01'];
  let pos = null;
  for (let c = 0; c < 6; c++) {
    if (today >= colStarts[c] && today < colStarts[c + 1]) pos = (c + daysBetween(colStarts[c], today) / daysBetween(colStarts[c], colStarts[c + 1])) / 6;
  }
  return (
    <div className="card roadmap">
      <div className="card-head">
        <h2>Season 01 roadmap</h2>
        <ul className="legend">{STATUS_ORDER.slice(0, 3).concat('Not Started').filter((v, i, a) => a.indexOf(v) === i).map((s) => <li key={s}><span className={`sw ${STATUS[s].cls}`} />{s}</li>)}</ul>
      </div>
      <div className="gantt">
        <div className="g-head"><span />{MONTHS.map(([, l]) => <span key={l}>{l}</span>)}</div>
        <div className="g-body">
          {pos !== null && <div className="g-today" style={{ left: `calc(var(--g-label) + (100% - var(--g-label)) * ${pos})` }}><span>Today</span></div>}
          {ms.map((m) => {
            const cols = MONTHS.map(([k]) => (m.remarks || '').includes(k));
            const first = cols.indexOf(true), last = cols.lastIndexOf(true);
            const overdue = m.status !== 'Completed' && m.target_date && m.target_date < today;
            return (
              <button type="button" key={m.id} className="g-row" onClick={() => onOpen(m.id)}>
                <span className="g-label"><span className="mono">{m.id}</span> {m.title}</span>
                <span className="g-track">
                  {first >= 0 && (
                    <span className={`g-bar ${STATUS[m.status]?.cls || 'st-todo'} ${overdue ? 'late' : ''}`} style={{ left: `${(first / 6) * 100}%`, width: `${((last - first + 1) / 6) * 100}%` }}>
                      <span className="g-bar-text">{STATUS[m.status]?.icon} {m.owner}</span>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- Inbox ----------
function Inbox() {
  const [rows, setRows] = useState(null);
  const [kind, setKind] = useState('all');
  const [err, setErr] = useState('');
  const load = useCallback(() => api('/inquiries').then((d) => setRows(d.inquiries)).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function setStatus(id, status) {
    await api(`/inquiries/${id}`, { method: 'PATCH', body: { status } }).catch((e) => setErr(e.message));
    load();
  }
  if (!rows) return <p className="muted">{err || 'Loading…'}</p>;
  const shown = rows.filter((r) => kind === 'all' || r.kind === kind);
  return (
    <>
      <div className="filters">
        {['all', 'guestlist', 'business'].map((k) => (
          <button key={k} type="button" className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {k === 'all' ? 'All' : k === 'guestlist' ? 'Guestlist' : 'Business'} <span>{k === 'all' ? rows.length : rows.filter((r) => r.kind === k).length}</span>
          </button>
        ))}
        {err && <span className="error">{err}</span>}
      </div>
      {shown.length === 0 ? <Empty title="No requests yet">Guestlist requests and business enquiries from the website land here.</Empty> : (
        <div className="inq-list">
          {shown.map((r) => (
            <article key={r.id} className={`card inq ${r.status === 'new' ? 'is-new' : ''}`}>
              <div className="inq-head">
                <p className="mono eyebrow">{r.kind === 'guestlist' ? 'Guestlist' : r.enquiry || 'Business'} · {when(r.created_at)}</p>
                <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} aria-label="Status">
                  {INQ.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </div>
              <h3>{r.name}{r.company ? <span className="muted"> · {r.company}</span> : null}</h3>
              <p className="inq-meta">
                <a href={`mailto:${r.email}`}>{r.email}</a>
                {r.phone && <a href={`tel:${r.phone}`}>{r.phone}</a>}
                {r.city && <span>{r.city}</span>}
                {r.instagram && <span>{r.instagram}</span>}
                {r.birth_year && <span>Born {r.birth_year}</span>}
                {r.event_date && <span>Event {fmtDate(r.event_date)}</span>}
                {r.scale && <span>{r.scale}</span>}
              </p>
              {r.message && <p className="inq-msg">{r.message}</p>}
              {r.referral && <p className="muted small">Introduced by {r.referral}</p>}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Agents ----------
function AgentCard({ a, c }) {
  const total = c?.total || 0;
  return (
    <article className={`agent layer-${a.layer}`}>
      <p className="mono eyebrow">{a.layer === 'head' ? 'Head' : a.layer === 'lead' ? 'Lead agent' : 'Senior OS'}</p>
      <h3>{a.name}</h3>
      <p className="agent-mandate">{a.mandate}</p>
      <dl className="agent-facts">
        <div><dt>Approver</dt><dd>{a.human}</dd></div>
        {total > 0 && <div><dt>Owns</dt><dd>{total} items · {c.done} done{c.overdue ? <b className="late"> · {c.overdue} overdue</b> : ''}</dd></div>}
      </dl>
      <p className="agent-state"><span className="dot" />Designed · {a.model} · not running yet</p>
    </article>
  );
}

function Agents() {
  const [d, setD] = useState(null);
  useEffect(() => { api('/agents').then(setD).catch(() => setD({ agents: [], counts: [] })); }, []);
  if (!d) return <p className="muted">Loading…</p>;
  const by = (id) => d.agents.find((a) => a.id === id);
  const cnt = (id) => d.counts.find((c) => c.agent === id);
  const head = by('guruji');
  const leads = d.agents.filter((a) => a.layer === 'lead');
  const direct = d.agents.filter((a) => a.layer === 'senior' && a.reports_to === 'guruji');
  return (
    <div className="org">
      <p className="org-intro">Human-directed, AI-generated. Agents propose; a founder approves. Every agent below is designed and owns its tracker rows. They start running in Phase A on Cloudflare’s free AI tier.</p>
      {head && <div className="org-head"><AgentCard a={head} c={cnt(head.id)} /></div>}
      <div className="org-direct">{direct.map((a) => <AgentCard key={a.id} a={a} c={cnt(a.id)} />)}</div>
      <div className="org-leads">
        {leads.map((l) => (
          <div key={l.id} className="org-col">
            <AgentCard a={l} c={cnt(l.id)} />
            <div className="org-children">
              {d.agents.filter((a) => a.reports_to === l.id).map((a) => <AgentCard key={a.id} a={a} c={cnt(a.id)} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Approvals / Change log / Vault ----------
function Approvals() {
  const [rows, setRows] = useState(null);
  const load = useCallback(() => api('/approvals').then((d) => setRows(d.approvals)).catch(() => setRows([])), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <Empty title="Nothing to approve">When an agent proposes a change, it waits here for a founder’s yes or no. Nothing changes without one.</Empty>;
  return (
    <div className="card table-card">
      <table>
        <thead><tr><th>When</th><th>Agent</th><th>Proposal</th><th>Item</th><th>Decision</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="nowrap">{when(a.created_at)}</td>
              <td className="mono">{a.agent}</td>
              <td>{a.summary}</td>
              <td className="mono">{a.item_id || '—'}</td>
              <td>{a.status === 'pending' ? (
                <span className="row-actions">
                  <button type="button" className="btn solid sm" onClick={() => api(`/approvals/${a.id}`, { method: 'POST', body: { decision: 'approved' } }).then(load)}>Approve</button>
                  <button type="button" className="btn sm" onClick={() => api(`/approvals/${a.id}`, { method: 'POST', body: { decision: 'rejected' } }).then(load)}>Reject</button>
                </span>
              ) : <span className="muted">{a.status} by {a.decided_by?.split('@')[0]}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChangeLog() {
  const [rows, setRows] = useState(null);
  useEffect(() => { api('/changelog').then((d) => setRows(d.changelog)).catch(() => setRows([])); }, []);
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <Empty title="No changes yet">Every change made here, by a founder or an approved agent, is recorded with who, what and when.</Empty>;
  return (
    <div className="card table-card">
      <table>
        <thead><tr><th>When</th><th>Who</th><th>Item</th><th>Field</th><th>From</th><th>To</th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <td className="nowrap">{when(c.at)}</td><td>{c.actor.split('@')[0]}</td><td className="mono">{c.item_id || c.note}</td>
              <td>{c.field}</td><td className="muted">{c.old_value ?? '—'}</td><td>{c.new_value ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FOUNDER_LOGINS = [
  ['nonidh@anotherdimension.tech', 'Nonidh'],
  ['manpreet@anotherdimension.tech', 'Manpreet'],
  ['vaibhavmittal.catalyst13@gmail.com', 'Vaibhav'],
];

function AuthShell({ title, sub, children }) {
  return (
    <div className="auth">
      <form className="auth-card" onSubmit={(e) => e.preventDefault()}>
        <Star className="auth-star" />
        <p className="mono eyebrow">ADT OS · Founders</p>
        <h1>{title}</h1>
        <p className="muted">{sub}</p>
        {children}
      </form>
      <p className="auth-foot mono">ANOTHER DIMENSION TECH LLP</p>
    </div>
  );
}

function Login({ onDone }) {
  const [email, setEmail] = useState(FOUNDER_LOGINS[0][0]);
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true); setMsg('');
    try { const r = await api('/login', { method: 'POST', body: { email, passcode: pass } }); onDone(r.mustChange); }
    catch (e) { setMsg(e.message); setBusy(false); }
  }
  return (
    <AuthShell title="Sign in" sub="For Nonidh, Manpreet and Vaibhav only.">
      <label className="auth-field" htmlFor="who">Founder
        <select id="who" value={email} onChange={(e) => setEmail(e.target.value)}>
          {FOUNDER_LOGINS.map(([e, n]) => <option key={e} value={e}>{n} · {e}</option>)}
        </select>
      </label>
      <label className="auth-field" htmlFor="pass">Passcode
        <input id="pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} autoFocus />
      </label>
      <button type="submit" className="btn solid" disabled={busy || !pass} onClick={submit}>{busy ? 'Signing in…' : 'Sign in'}</button>
      {msg && <p className="error" role="alert">{msg}</p>}
    </AuthShell>
  );
}

function ChangePasscode({ forced, onDone }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (next !== again) { setMsg('The two new passcodes don’t match.'); return; }
    setBusy(true); setMsg('');
    try { await api('/passcode', { method: 'POST', body: { current: cur, next } }); onDone(); }
    catch (e) { setMsg(e.message); setBusy(false); }
  }
  const fields = (
    <>
      <label className="auth-field" htmlFor="cur">{forced ? 'Temporary passcode' : 'Current passcode'}
        <input id="cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
      </label>
      <label className="auth-field" htmlFor="next">New passcode (12+ characters)
        <input id="next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="auth-field" htmlFor="again">New passcode again
        <input id="again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      </label>
      <button type="submit" className="btn solid" disabled={busy || !cur || next.length < 12} onClick={submit}>{busy ? 'Saving…' : 'Save passcode'}</button>
      {msg && <p className="error" role="alert">{msg}</p>}
    </>
  );
  if (forced) return <AuthShell title="Set your passcode" sub="Your temporary passcode only works until you set your own. A password manager can generate a strong one.">{fields}</AuthShell>;
  return <div className="card pad-lg"><p className="mono eyebrow">Your passcode</p><h2 className="serif">Change passcode</h2>{fields}</div>;
}

function Vault({ me }) {
  return (
    <div className="grid-2">
      <div className="card pad-lg">
        <p className="mono eyebrow">Private vault</p>
        <h2 className="serif">KYC, legal papers and credentials</h2>
        <p className="muted">These never live in this dashboard, the website, the code or any agent prompt. They stay in the founders’ restricted Drive folder and password manager.</p>
        {me?.vault ? <a className="btn solid" href={me.vault} target="_blank" rel="noreferrer">Open the vault</a> : <p className="notice">Vault link not set yet. Add it as the VAULT_URL setting in Cloudflare.</p>}
      </div>
      <div className="card pad-lg">
        <p className="mono eyebrow">Security rules</p>
        <ul className="rules">
          <li>Rotate any password that was ever shared in WhatsApp or a link-shared Drive file.</li>
          <li>Use a shared password manager (Bitwarden or 1Password) for Gmail, Titan, BigRock, Cloudflare, Claude and ChatGPT.</li>
          <li>Turn on 2-step verification everywhere.</li>
          <li>Guestlist data is personal data under the DPDP Act: collect only what you need, and delete it on request.</li>
        </ul>
      </div>
    </div>
  );
}

// ---------- Analytics ----------
const CHAPTER_ORDER = ['Intro', 'Perspective', 'Domains', 'Dimensions', 'Worlds', 'F&B', 'Tech', 'Artists', 'Work', 'Season', 'House', 'Access'];
const SOCIAL = [['Instagram', 'Followers, reach, story views'], ['Facebook', 'Page reach, event responses'], ['YouTube', 'Views, watch time, subscribers'], ['X', 'Impressions, engagement'], ['LinkedIn', 'Followers, post impressions']];
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

function VisitorsChart({ daily, since, days }) {
  const [hover, setHover] = useState(null);
  // fill missing days with zero so the line is continuous
  const byDay = Object.fromEntries(daily.map((d) => [d.day, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const day = new Date(new Date(`${since}T00:00:00Z`).getTime() + i * 864e5).toISOString().slice(0, 10);
    return { day, visitors: byDay[day]?.visitors || 0, views: byDay[day]?.views || 0 };
  });
  const W = 760, H = 220, P = { l: 36, r: 12, t: 14, b: 26 };
  const max = Math.max(4, ...series.map((s) => s.visitors));
  const top = Math.ceil(max / 4) * 4;
  const x = (i) => P.l + (i / Math.max(1, series.length - 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - v / top) * (H - P.t - P.b);
  const line = series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.visitors).toFixed(1)}`).join(' ');
  const area = `${line} L${x(series.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const ticks = [0, top / 4, top / 2, (3 * top) / 4, top];
  const step = Math.max(1, Math.ceil(series.length / 6));
  return (
    <div className="chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visitors per day"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (series.length - 1));
          setHover(Math.max(0, Math.min(series.length - 1, i)));
        }}>
        <defs><linearGradient id="va" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#338ced" stopOpacity="0.35" /><stop offset="1" stopColor="#338ced" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="grid" /><text x={P.l - 8} y={y(t) + 4} className="tick" textAnchor="end">{t}</text></g>)}
        {series.map((s, i) => (i % step === 0 || i === series.length - 1) && <text key={s.day} x={x(i)} y={H - 6} className="tick" textAnchor={i === series.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{s.day.slice(5)}</text>)}
        <path d={area} fill="url(#va)" />
        <path d={line} className="line" />
        {hover !== null && <g><line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} className="cross" /><circle cx={x(hover)} cy={y(series[hover].visitors)} r="4.5" className="dot" /></g>}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{fmtDate(series[hover].day)}</b><span>{series[hover].visitors} visitors</span><span>{series[hover].views} page views</span>
        </div>
      )}
    </div>
  );
}

function RankList({ title, rows, total, empty = 'No data yet.' }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="card">
      <div className="card-head"><h2>{title}</h2></div>
      {rows.length === 0 ? <p className="muted pad">{empty}</p> : (
        <ul className="rank">
          {rows.map((r) => (
            <li key={r.name}>
              <span className="rank-bar" style={{ width: `${(r.n / max) * 100}%` }} />
              <span className="rank-name">{r.name}</span>
              <span className="rank-n">{r.n}{total ? <em> · {pct(r.n, total)}</em> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Analytics() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { setD(null); api(`/analytics?days=${days}`).then(setD).catch((e) => setErr(e.message)); }, [days]);
  if (!d) return <p className="muted">{err || 'Loading…'}</p>;
  const t = d.totals || {};
  const sessions = t.sessions || 0;
  const funnel = CHAPTER_ORDER.map((c) => ({ name: c, n: d.funnel.find((f) => f.chapter === c)?.sessions || 0 }));
  const top = Math.max(1, funnel[0].n, sessions);
  return (
    <>
      <div className="filters">
        {[7, 30, 90].map((n) => <button key={n} type="button" className={`chip ${days === n ? 'on' : ''}`} onClick={() => setDays(n)}>Last {n} days</button>)}
        <span className="live"><span className="live-dot" />{d.live} on the site now</span>
      </div>
      <div className="tiles">
        <Tile label="Visitors" value={t.visitors || 0} sub={`${t.views || 0} page views`} tone="hero" />
        <Tile label="Sessions" value={sessions} />
        <Tile label="Entered the site" value={t.entered || 0} sub={pct(t.entered || 0, sessions) + ' of sessions'} />
        <Tile label="Chose sound" value={t.withSound || 0} sub={pct(t.withSound || 0, t.entered || 0) + ' of entries'} />
        <Tile label="Reached Access" value={funnel[funnel.length - 1].n} sub={pct(funnel[funnel.length - 1].n, sessions) + ' of sessions'} />
        <Tile label="Form requests" value={t.forms || 0} sub={pct(t.forms || 0, sessions) + ' conversion'} />
      </div>
      <div className="card chart-card">
        <div className="card-head"><h2>Visitors per day</h2><span className="count">{d.since} → today</span></div>
        <VisitorsChart daily={d.daily} since={d.since} days={d.days} />
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-head"><h2>How far people scroll</h2><span className="count">sessions reaching each chapter</span></div>
          <ul className="funnel">
            {funnel.map((f) => (
              <li key={f.name}>
                <span className="f-name">{f.name}</span>
                <span className="f-track"><span className="f-bar" style={{ width: `${(f.n / top) * 100}%` }} /></span>
                <span className="f-n">{f.n} <em>{pct(f.n, top)}</em></span>
              </li>
            ))}
          </ul>
        </div>
        <RankList title="Where visitors come from" rows={d.refs} total={sessions} empty="No visits yet. Share the link to start." />
      </div>
      <div className="grid-3">
        <RankList title="Countries" rows={d.countries} total={sessions} />
        <RankList title="Devices" rows={d.devices} total={sessions} />
        <RankList title="Browsers" rows={d.browsers} total={sessions} />
      </div>
      <div className="grid-2">
        <RankList title="Campaign links (UTM)" rows={d.utm} empty="Add ?utm_source=instagram&utm_campaign=early-event to links you share to see them here." />
        <div className="card">
          <div className="card-head"><h2>Social media</h2><span className="count">coming next</span></div>
          <ul className="social-list">
            {SOCIAL.map(([n, what]) => <li key={n}><b>{n}</b><span className="muted">{what}</span><span className="pill st-todo"><i aria-hidden="true">○</i>Not connected</span></li>)}
          </ul>
        </div>
      </div>
      <p className="muted small">Cookieless and privacy-first: no cookies, no IP addresses, no personal data. Visitors are counted with a one-way code that changes every day.</p>
    </>
  );
}

// ---------- Shell ----------
const VIEWS = [
  ['overview', 'Overview'], ['analytics', 'Analytics'], ['tracker', 'Tracker'], ['roadmap', 'Roadmap'], ['inbox', 'Inbox'],
  ['agents', 'Agents'], ['approvals', 'Approvals'], ['changelog', 'Change log'], ['vault', 'Vault'],
];

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const alertSaved = () => { const el = document.querySelector('.card .serif'); if (el) el.textContent = 'Passcode saved'; };

export default function Dashboard() {
  const [view, setView] = useState(() => (location.hash.slice(1) && VIEWS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'overview'));
  const [me, setMe] = useState(null);
  const [overview, setOverview] = useState(null);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');

  const [auth, setAuth] = useState('checking'); // checking | out | change | in

  const load = useCallback(() => Promise.all([api('/overview'), api('/items')])
    .then(([o, i]) => { setOverview(o); setItems(i.items); })
    .catch((e) => setErr(e.message)), []);

  const check = useCallback(() => api('/me')
    .then((m) => { setMe(m); setAuth(m.mustChange ? 'change' : 'in'); if (!m.mustChange) load(); })
    .catch((e) => { if (e.status === 401) setAuth('out'); else { setErr(e.message); setAuth('out'); } }), [load]);

  useEffect(() => { check(); }, [check]);
  const signOut = () => api('/logout', { method: 'POST' }).finally(() => { setMe(null); setAuth('out'); });
  useEffect(() => { history.replaceState(null, '', `#${view}`); window.scrollTo(0, 0); }, [view]);

  const today = overview?.today || new Date().toISOString().slice(0, 10);
  const openItem = items.find((i) => i.id === open);
  const title = VIEWS.find(([k]) => k === view)[1];

  if (auth === 'checking') return <div className="auth"><p className="muted">Loading…</p></div>;
  if (auth === 'out') return <Login onDone={(must) => (must ? setAuth('change') : check())} />;
  if (auth === 'change') return <ChangePasscode forced onDone={check} />;

  return (
    <div className="shell">
      <aside className="side">
        <a className="side-brand" href="/" title="Back to the website">
          <Star className="side-star" />
          <span><b>ADT OS</b><small>Guruji · Founders</small></span>
        </a>
        <nav aria-label="Dashboard">
          {VIEWS.map(([k, l]) => (
            <button key={k} type="button" className={view === k ? 'on' : ''} onClick={() => setView(k)}>
              {l}
              {k === 'inbox' && overview && overview.newInquiries.reduce((a, r) => a + r.n, 0) > 0 && <span className="badge">{overview.newInquiries.reduce((a, r) => a + r.n, 0)}</span>}
              {k === 'approvals' && overview?.pendingApprovals > 0 && <span className="badge">{overview.pendingApprovals}</span>}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <p className="mono">{me?.email}</p>
          <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        <header className="top">
          <div>
            <p className="mono eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <h1>{view === 'overview' ? `${greeting()}${me?.name ? `, ${me.name}` : ''}.` : title}</h1>
          </div>
          <p className="legal">ANOTHER DIMENSION TECH LLP</p>
        </header>
        {err && <p className="error">{err}</p>}
        {view === 'overview' && <Overview data={overview} items={items} onOpen={setOpen} go={setView} />}
        {view === 'analytics' && <Analytics />}
        {view === 'tracker' && <Tracker items={items} today={today} onOpen={setOpen} />}
        {view === 'roadmap' && <Roadmap items={items} today={today} onOpen={setOpen} />}
        {view === 'inbox' && <Inbox />}
        {view === 'agents' && <Agents />}
        {view === 'approvals' && <Approvals />}
        {view === 'changelog' && <ChangeLog />}
        {view === 'vault' && <><Vault me={me} /><div className="grid-2"><ChangePasscode onDone={() => alertSaved()} /></div></>}
      </main>
      {openItem && (
        <ItemDrawer
          key={openItem.id}
          item={openItem}
          today={today}
          onClose={() => setOpen(null)}
          onSaved={(it) => { setItems((xs) => xs.map((x) => (x.id === it.id ? it : x))); api('/overview').then(setOverview); }}
        />
      )}
    </div>
  );
}
