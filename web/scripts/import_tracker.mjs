// Turn docs/ADT_Tracker_Live.md into SQL for the founders' dashboard.
// Usage: node scripts/import_tracker.mjs ../docs/ADT_Tracker_Live.md seed/tracker_seed.sql
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [src, out] = process.argv.slice(2);
const md = readFileSync(src, 'utf8');

function tables(text) {
  const result = {};
  let section = null;
  let header = null;
  for (const line of text.split('\n')) {
    const h = line.match(/^## (\S+)/);
    if (h) { section = h[1]; header = null; result[section] = []; continue; }
    if (!section || !line.startsWith('|')) { header = line.startsWith('|') ? header : null; continue; }
    const cells = line.slice(1, -1).split('|').map((c) => c.trim());
    if (!header) { header = cells; continue; }
    if (cells.every((c) => /^-+$/.test(c))) continue;
    const row = Object.fromEntries(header.map((k, i) => [k, cells[i] ?? '']));
    result[section].push(row);
  }
  return result;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// "2027-01-25" stays; windows like "Jan - Feb 2027", "Nov - Jan", "Early Event (Mar)" become the window's last day.
function targetDate(t) {
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const found = [...t.toLowerCase().matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/g)].map((m) => MONTHS.indexOf(m[1]));
  if (!found.length) return null;
  const m = found[found.length - 1];
  const y = Number((t.match(/20\d{2}/) || [])[0]) || (m >= 10 ? 2026 : 2027);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return `${y}-${String(m + 1).padStart(2, '0')}-${last}`;
}

const num = (v) => { const n = Number(String(v || '').replace(/[^\d.]/g, '')); return v && Number.isFinite(n) ? n : null; };

function agentFor(id) {
  if (id.startsWith('N-') || id.startsWith('MS-')) return 'strategy_pmo';
  if (id.startsWith('LEG-')) return 'legal_finance';
  if (id.startsWith('TCH-')) return 'tech_integration';
  const n = Number(id.split('-')[1]);
  if (id.startsWith('BRD-')) {
    if (n <= 6) return 'brand';
    if ([7, 8, 9, 10, 14].includes(n)) return 'marcom';
    return 'content_ai';
  }
  if (id.startsWith('EVT-')) {
    if ([3, 4, 5].includes(n)) return 'fnb';
    if ([7, 8].includes(n)) return 'artist_mgmt';
    return 'live_shows';
  }
  return 'strategy_pmo';
}

const t = tables(md);
const items = [];
const push = (o) => items.push({ ...o, target_date: targetDate(o.target), agent: agentFor(o.id) });

for (const r of t.Master_32_Notes_Tracker) {
  if (!/^\d+$/.test(r['Note #'])) continue;
  push({
    id: `N-${r['Note #'].padStart(2, '0')}`, workstream: 'Master notes', category: r['Workstream Category'],
    title: r['Pointer Title'], detail: r['Detailed Execution Scope & Deliverables'], owner: r['Lead Partner'],
    support: r['Supporting Pillar'], priority: r.Priority, phase: r['Rollout Phase'], status: r.Status,
    target: null, est_cost: num(r['Est. Budget (INR)']), actual_cost: num(r['Actual Spend (INR)']), remarks: `MoM ${r['MoM Page']}`,
  });
}
const MONTH_COLS = ['Nov-Dec', 'Jan-Feb', 'Mar (Early Event)', 'April', 'May', 'June'];
for (const r of t.Launch_Roadmap) {
  if (!r['Milestone ID'].startsWith('MS-')) continue;
  push({
    id: r['Milestone ID'], workstream: 'Roadmap', category: r['Rollout Phase'], title: r['Milestone Title'],
    detail: r['Key Deliverables & Gate Criteria'], owner: r['Lead Pillar'], support: null, priority: r.Priority,
    phase: r['Rollout Phase'], status: r.Status, target: r['Target Window'],
    est_cost: num(r['Est. Budget (INR)']), actual_cost: num(r['Actual Spend (INR)']),
    remarks: 'Months: ' + MONTH_COLS.filter((c) => r[c]).join(', '),
  });
}
for (const r of t.Legal_Finance_LLP) {
  if (!r['Item ID'].startsWith('LEG-')) continue;
  push({
    id: r['Item ID'], workstream: 'Legal & Finance', category: r['Authority / Portal'], title: r['Registration / Compliance Item'],
    detail: r['Detailed Action Steps & Documentation Required'], owner: r['Designated Partner Lead'], support: null,
    priority: r.Priority, phase: 'Phase 1: Foundation', status: r.Status, target: r['Target Date'],
    est_cost: num(r['Est. Cost (INR)']), actual_cost: num(r['Actual Cost (INR)']), remarks: r['Remarks / Reference'],
  });
}
for (const r of t.Brand_MARCOM_AI) {
  if (!r['Asset ID'].startsWith('BRD-')) continue;
  push({
    id: r['Asset ID'], workstream: 'Brand, MARCOM & AI', category: r['Sub-Vertical'], title: r['Deliverable Name'],
    detail: r['Detailed Creative & AI Specifications (From MoM)'], owner: r['Lead Owner'], support: null, priority: null,
    phase: null, status: r.Status, target: r['Target Delivery'], est_cost: num(r['Est. Cost (INR)']),
    actual_cost: num(r['Actual Spend (INR)']),
    remarks: [r['Theme / Aesthetic Reference'], r['AI / Creative Tech Stack'], r['Distribution Channel']].filter(Boolean).join(' · '),
  });
}
for (const r of t.Tech_AV_Production) {
  if (!r['Tech ID'].startsWith('TCH-')) continue;
  push({
    id: r['Tech ID'], workstream: 'Tech & AV', category: r['Equipment / Tech Category'], title: r['System / Deliverable Name'],
    detail: r['Technical Specifications & Integration Scope'], owner: r['Lead Partner'], support: null, priority: null,
    phase: null, status: r.Status, target: r['Target Ready Date'], est_cost: num(r['Est. Cost / CapEx (INR)']),
    actual_cost: num(r['Actual Spend (INR)']), remarks: r['Procurement Model'],
  });
}
for (const r of t.Events_FB_Artist_Mgmt) {
  if (!r['Task ID'].startsWith('EVT-')) continue;
  push({
    id: r['Task ID'], workstream: 'Events, F&B & Artists', category: r['Focus Area'], title: r['Initiative / Milestone'],
    detail: r['Detailed Execution Plan & MoM Benchmarks'], owner: r['Lead Partner'], support: null, priority: null,
    phase: null, status: r.Status, target: r['Target Timeline'], est_cost: num(r['Est. Budget (INR)']),
    actual_cost: num(r['Actual Spend (INR)']), remarks: r['Target Metric / Capacity'],
  });
}

const AGENTS = [
  ['guruji', 'ADT Guruji OS', 'head', null, 'Founders', 'Orchestrates every agent; daily brief, weekly review, owns the brain and the live tracker.'],
  ['manpreet_os', 'Manpreet OS', 'lead', 'guruji', 'Manpreet Singh', 'Build & Certify: approvals for Tech & AV.'],
  ['nonidh_os', 'Nonidh OS', 'lead', 'guruji', 'Nonidh Singh', 'Access & Experience: approvals for Events, F&B & Artists.'],
  ['vaibhav_os', 'Vaibhav OS', 'lead', 'guruji', 'Vaibhav Mittal', 'Story & Intelligence: approvals for Brand, MARCOM & AI.'],
  ['strategy_pmo', 'Strategy & PMO Senior OS', 'senior', 'guruji', 'All Partners', 'Master 32 notes and the launch roadmap.'],
  ['legal_finance', 'Legal & Finance Senior OS', 'senior', 'guruji', 'Nonidh Singh / Manpreet Singh', 'Incorporation, LLP agreement, GST, MSME, bank, trademarks, permits.'],
  ['brand', 'Brand Senior OS', 'senior', 'vaibhav_os', 'Vaibhav Mittal', 'Monogram, logo, brand book, stationery, bios, company profile.'],
  ['marcom', 'MARCOM Senior OS', 'senior', 'vaibhav_os', 'Vaibhav Mittal', 'Website, lead gen, social, GEO/AEO, B2B directories.'],
  ['content_ai', 'Content Design & AI Video Senior OS', 'senior', 'vaibhav_os', 'Vaibhav Mittal', 'Launch film, teasers, promo videos, collaterals, live AI visuals.'],
  ['tech_integration', 'Tech Integration Senior OS', 'senior', 'manpreet_os', 'Manpreet Singh', 'LED, media servers, sound, lighting, guest tech, AERO/MSS sourcing.'],
  ['fnb', 'F&B Senior OS', 'senior', 'nonidh_os', 'Nonidh Singh', 'Five-to-seven-star F&B model and benchmarks.'],
  ['artist_mgmt', 'Artist Management Senior OS', 'senior', 'nonidh_os', 'Nonidh Singh', 'Artist roster and VVIP riders.'],
  ['live_shows', 'Live Shows Senior OS', 'senior', 'nonidh_os', 'Nonidh Singh', 'Venues, guestlist, theme nights, Early Event, summer series.'],
];

const q = (v) => (v === null || v === undefined || v === '' ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const cols = ['id', 'workstream', 'category', 'title', 'detail', 'owner', 'support', 'priority', 'phase', 'status', 'target', 'target_date', 'est_cost', 'actual_cost', 'remarks', 'agent'];
let sql = '-- Generated from docs/ADT_Tracker_Live.md by scripts/import_tracker.mjs. Safe to re-run: existing rows are kept.\n';
for (const it of items) sql += `INSERT OR IGNORE INTO items (${cols.join(', ')}) VALUES (${cols.map((c) => q(it[c])).join(', ')});\n`;
for (const a of AGENTS) sql += `INSERT OR IGNORE INTO agents (id, name, layer, reports_to, human, mandate) VALUES (${a.map(q).join(', ')});\n`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, sql);
const by = items.reduce((m, i) => ((m[i.workstream] = (m[i.workstream] || 0) + 1), m), {});
console.log(`${items.length} items`, by, `${AGENTS.length} agents`);
