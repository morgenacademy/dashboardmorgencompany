#!/usr/bin/env node
// Agenda -> work_sessions (tab Werk & omzet).
//
// Claude leest de agenda's met de Microsoft 365-koppeling (outlook_calendar_search,
// query '*', alle pagina's) en bewaart de resultaten als JSON:
//   [{ "owner": "totmorgen@morgenacademy.nl", "events": [ ...items zoals de koppeling ze geeft... ] },
//    { "owner": "karin@morgenacademy.nl",     "events": [ ... ] }]
// Dit script maakt daar work_sessions-rijen van met de regels uit src/werk-model.js.
//
//   node scripts/import-agenda.mjs agenda.json --van 2026-01-01 --tot 2027-06-30 --dry
//   node scripts/import-agenda.mjs agenda.json --van ... --tot ...          # schrijft via de Supabase REST-API
//   node scripts/import-agenda.mjs agenda.json --van ... --tot ... --db db.json --sql > upsert.sql
//
// --db leest klanten, projecten en bestaande sessies uit een JSON-bestand
// ({customers, projects, workSessions}) in plaats van uit Supabase; --sql schrijft
// SQL in plaats van te posten (voor de Supabase-koppeling als de REST-API niet
// bereikbaar is).
//
// Regels:
// - Een bevestigde rij (confirmed) wordt nooit overschreven: wat Karin of Harmen
//   gekoppeld heeft, blijft staan.
// - Een rij binnen --van/--tot die niet meer in de agenda staat (verplaatst,
//   hernoemd of geannuleerd) wordt verwijderd, ook als hij bevestigd was. De
//   koppeling gaat niet verloren: het verplaatste item krijgt hem via de titel.
// - De id komt uit start, eind en titel (sessieId), niet uit Outlook: zo is
//   hetzelfde item in totmorgen@ en in Karins agenda één rij. Van een
//   agenda-item zijn dus alleen subject, start, end, organizer, attendees,
//   location en de vlaggen (isCancelled, isAllDay, showAs,
//   calendarOwnerResponse) nodig.
// - Altijd eerst --dry draaien en de uitvoer lezen.

import fs from 'node:fs';
import { sessiesUitEvent, ontdubbel, geleerdeKoppelingen, SOORT_LABEL } from '../src/werk-model.js';

const SUPABASE_URL = 'https://jeqvjtnxgxpjviwhjmzr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_uO70RUh9JTZZEykA_mUyzw_hyMNfi7-';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const bestand = args.find((a) => !a.startsWith('--') && a !== opt('--van') && a !== opt('--tot') && a !== opt('--db'));
const van = opt('--van');
const tot = opt('--tot');
if (!bestand || !van || !tot) {
  console.error('Gebruik: node scripts/import-agenda.mjs agenda.json --van JJJJ-MM-DD --tot JJJJ-MM-DD [--dry] [--db db.json --sql]');
  process.exit(1);
}

async function rest(path, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function laadDb() {
  if (opt('--db')) return JSON.parse(fs.readFileSync(opt('--db'), 'utf8'));
  const [customers, projects, workSessions] = await Promise.all([
    rest('customers?select=*'),
    rest('projects?select=*'),
    rest('work_sessions?select=*'),
  ]);
  return { customers, projects, workSessions };
}

const sqlStr = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const sqlArr = (a) => `array[${(a || []).map(sqlStr).join(',')}]::text[]`;

function naarSql(rijen, weg) {
  const regels = [];
  if (rijen.length) {
    const cols = ['id', 'person', 'start_at', 'end_at', 'title', 'location', 'attendee_domains', 'kind', 'customer_id', 'project_id', 'matched_by', 'confirmed', 'ignored', 'source'];
    const values = rijen.map((r) => `(${[
      sqlStr(r.id), sqlStr(r.person), sqlStr(r.start_at), sqlStr(r.end_at), sqlStr(r.title), sqlStr(r.location),
      sqlArr(r.attendee_domains), sqlStr(r.kind), sqlStr(r.customer_id), sqlStr(r.project_id), sqlStr(r.matched_by),
      r.confirmed ? 'true' : 'false', r.ignored ? 'true' : 'false', sqlStr(r.source),
    ].join(', ')})`);
    const update = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
    regels.push(`insert into public.work_sessions (${cols.join(', ')}) values\n${values.join(',\n')}\non conflict (id) do update set ${update}, updated_at = now()\nwhere public.work_sessions.confirmed = false;`);
  }
  if (weg.length) regels.push(`delete from public.work_sessions where source = 'outlook' and id in (${weg.map(sqlStr).join(', ')});`);
  return regels.join('\n\n');
}

const invoer = JSON.parse(fs.readFileSync(bestand, 'utf8'));
const db = await laadDb();
const bestaand = new Map((db.workSessions || []).map((s) => [s.id, s]));
const geleerd = geleerdeKoppelingen(db.workSessions || []);

let rijen = [];
for (const agenda of invoer) {
  for (const event of agenda.events || []) {
    const dag = String(event.start?.dateTime || '').slice(0, 10);
    if (dag < van || dag > tot) continue;
    rijen.push(...sessiesUitEvent(event, { customers: db.customers, projects: db.projects, geleerd, owner: agenda.owner }));
  }
}
rijen = ontdubbel(rijen);

const ids = new Set(rijen.map((r) => r.id));
const nieuwOfBij = rijen.filter((r) => !bestaand.get(r.id)?.confirmed);
const overgeslagen = rijen.length - nieuwOfBij.length;
const weg = (db.workSessions || [])
  .filter((s) => s.source === 'outlook' && String(s.start_at).slice(0, 10) >= van && String(s.start_at).slice(0, 10) <= tot && !ids.has(s.id))
  .map((s) => s.id);

const klantNaam = Object.fromEntries((db.customers || []).map((c) => [c.id, c.name]));
const projNaam = Object.fromEntries((db.projects || []).map((p) => [p.id, p.name]));

if (flag('--sql')) {
  process.stdout.write(`${naarSql(nieuwOfBij, weg)}\n`);
  process.exit(0);
}

const herkend = nieuwOfBij.filter((r) => r.customer_id && !r.ignored);
const open = nieuwOfBij.filter((r) => !r.customer_id && !r.ignored);
console.log(`Agenda ${van} t/m ${tot}: ${rijen.length} sessies (${overgeslagen} al bevestigd, blijven staan).`);
console.log(`  herkend: ${herkend.length} · te koppelen: ${open.length} · genegeerd (eerder zo gekozen): ${nieuwOfBij.filter((r) => r.ignored).length} · verdwenen uit agenda: ${weg.length}`);
for (const r of herkend) {
  console.log(`  ✓ ${r.start_at.replace('T', ' ').slice(0, 16)} ${r.person.padEnd(6)} ${SOORT_LABEL[r.kind].padEnd(14)} ${r.title.slice(0, 60).padEnd(60)} → ${klantNaam[r.customer_id] || r.customer_id}${r.project_id ? ` / ${projNaam[r.project_id] || r.project_id}` : ''} (${r.matched_by})`);
}
for (const r of open) console.log(`  ? ${r.start_at.replace('T', ' ').slice(0, 16)} ${r.person.padEnd(6)} ${r.title}`);

if (flag('--dry')) {
  console.log('\n--dry: niets geschreven.');
  process.exit(0);
}
if (nieuwOfBij.length) {
  // on_conflict + merge: alleen niet-bevestigde rijen (bevestigde zijn hierboven al weggefilterd).
  await rest('work_sessions?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(nieuwOfBij.map((r) => ({ ...r, updated_at: new Date().toISOString() }))),
  });
}
if (weg.length) {
  await rest(`work_sessions?source=eq.outlook&id=in.(${weg.map((id) => `"${id}"`).join(',')})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
}
console.log(`\nGeschreven: ${nieuwOfBij.length} sessies, ${weg.length} verwijderd.`);
