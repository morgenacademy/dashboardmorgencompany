// Teams-bot voor taken: in het kanaal @Morgen typen om een taak toe te voegen,
// af te vinken of je open taken te zien. Werkt via een uitgaande webhook van
// Teams ("Outgoing webhook"): Teams stuurt elk @-bericht als POST naar
// /api/teams, ondertekend met HMAC-SHA256. Het antwoord moet binnen 5 seconden.
//
// Commando's (hoofdletters maken niet uit):
//   taak <titel> [voor Karin|Harmen|ons] [op vrijdag|12 dec|2027-01-15]
//   klaar <woorden uit de titel>   of   klaar #<code>
//   open [Harmen|Karin]
//   help
//
// parseCommand(), parseDatum() en antwoord() zijn puur en getest in
// scripts/test-teamsbot.mjs. handleTeams() doet de HMAC-check en Supabase.

import { createHmac, timingSafeEqual } from 'node:crypto';

const SUPABASE_URL = 'https://jeqvjtnxgxpjviwhjmzr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_uO70RUh9JTZZEykA_mUyzw_hyMNfi7-';
const DASHBOARD = 'https://morgendashboard.netlify.app/dashboard';
const PERSONEN = ['Harmen', 'Karin'];

const MAANDEN = { jan: 1, feb: 2, mrt: 3, maa: 3, apr: 4, mei: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12 };
const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const plusDagen = (isoDag, n) => { const d = new Date(`${isoDag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };

// Vandaag in Nederland als YYYY-MM-DD.
export function vandaagNL(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function datumKort(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// Herkent een datum aan het eind van een zin. Geeft { datum, rest } of null.
const DATUM_RE = new RegExp(
  '(?:\\s+(?:op|uiterlijk|deadline|vóór|voor))?\\s+(' +
  'vandaag|morgen|overmorgen|volgende week|' + DAGEN.join('|') + '|' +
  '\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[-/]\\d{1,2}(?:[-/]\\d{2,4})?|' +
  '\\d{1,2}\\s+(?:jan|feb|mrt|maa|apr|mei|jun|jul|aug|sep|okt|nov|dec)[a-z]*\\.?(?:\\s+\\d{4})?' +
  ')\\s*$', 'i');

export function parseDatum(tekst, vandaag) {
  const s = tekst.toLowerCase().trim();
  const isoDow = new Date(`${vandaag}T12:00:00Z`).getUTCDay();
  if (s === 'vandaag') return vandaag;
  if (s === 'morgen') return plusDagen(vandaag, 1);
  if (s === 'overmorgen') return plusDagen(vandaag, 2);
  if (s === 'volgende week') return plusDagen(vandaag, 7);
  const dag = DAGEN.indexOf(s);
  if (dag >= 0) return plusDagen(vandaag, ((dag - isoDow + 7) % 7) || 7);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  let d, m, y;
  let mm = s.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?$/);
  if (mm) { d = +mm[1]; m = +mm[2]; y = mm[3] ? +mm[3] : null; }
  mm = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/);
  if (mm) { d = +mm[1]; m = MAANDEN[mm[2]]; y = mm[3] ? +mm[3] : null; }
  if (!d || !m || m > 12 || d > 31) return null;
  if (y && y < 100) y += 2000;
  if (!y) {
    y = +vandaag.slice(0, 4);
    if (`${y}-${pad(m)}-${pad(d)}` < vandaag) y += 1; // 5 jan in december = volgend jaar
  }
  return `${y}-${pad(m)}-${pad(d)}`;
}

const EIGENAAR_RE = /\s+voor\s+(harmen\s*(?:&|en)\s*karin|karin\s*(?:&|en)\s*harmen|ons(?:\s+allebei)?|allebei|harmen|karin)\b/i;
function eigenaarVan(woord) {
  const w = woord.toLowerCase();
  if (w === 'harmen') return 'Harmen';
  if (w === 'karin') return 'Karin';
  return 'Harmen & Karin';
}

// Haalt de tekst uit een Teams-bericht: zonder <at>-vermelding en HTML.
export function schoneTekst(html) {
  return String(html || '')
    .replace(/<at>.*?<\/at>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Voornaam van de afzender als die Harmen of Karin is.
export function afzender(naam) {
  const voornaam = String(naam || '').trim().split(/\s+/)[0];
  return PERSONEN.find((p) => p.toLowerCase() === voornaam.toLowerCase()) || null;
}

export function parseCommand(tekst, { vandaag, van } = {}) {
  const s = schoneTekst(tekst);
  const [eerste = '', ...rest] = s.split(' ');
  const cmd = eerste.toLowerCase().replace(/[:,]$/, '');
  let args = rest.join(' ').trim();

  if (['taak', 'todo', 'nieuw', 'nieuwe'].includes(cmd)) {
    if (/^taak\b/i.test(args)) args = args.replace(/^taak\s*:?\s*/i, '');
    let owner = null;
    let due = null;
    // Datum en eigenaar mogen in beide volgordes aan het eind staan.
    for (let i = 0; i < 2; i += 1) {
      const dm = !due && args.match(DATUM_RE);
      if (dm) { const p = parseDatum(dm[1], vandaag); if (p) { due = p; args = args.slice(0, dm.index).trim(); continue; } }
      const em = !owner && args.match(EIGENAAR_RE);
      if (em && em.index + em[0].length >= args.length - 1) { owner = eigenaarVan(em[1]); args = args.slice(0, em.index).trim(); }
    }
    const title = args.replace(/^[:\-\s]+/, '').replace(/[.\s]+$/, '');
    if (!title) return { type: 'help', fout: 'Ik mis de titel van de taak.' };
    return { type: 'taak', title: title.charAt(0).toUpperCase() + title.slice(1), owner: owner || van || 'Harmen & Karin', due_date: due };
  }
  if (['klaar', 'af', 'done', 'gedaan', 'afvinken'].includes(cmd)) {
    if (!args) return { type: 'help', fout: 'Welke taak? Bijvoorbeeld: klaar offerte Tilburg' };
    const code = args.match(/^#?([a-z0-9_]+)$/i);
    return { type: 'klaar', code: code && /\d|_/.test(code[1]) ? code[1].toLowerCase() : null, zoek: args.toLowerCase() };
  }
  if (['open', 'mijn', 'lijst', 'taken', 'overzicht'].includes(cmd)) {
    const wie = afzender(args) || van;
    return { type: 'open', wie };
  }
  return { type: 'help' };
}

const code = (t) => `#${String(t.id).replace(/^tsk_/, '')}`;

// Zoekt open taken die bij de klaar-opdracht passen. Eigen taken eerst.
export function zoekTaken(tasks, cmd, van) {
  const open = tasks.filter((t) => t.status !== 'done');
  if (cmd.code) return open.filter((t) => String(t.id).toLowerCase() === `tsk_${cmd.code}` || String(t.id).toLowerCase() === cmd.code);
  const woorden = cmd.zoek.split(/\s+/).filter((w) => w.length > 1);
  const hits = open.filter((t) => woorden.every((w) => String(t.title).toLowerCase().includes(w)));
  const eigen = hits.filter((t) => van && String(t.owner || '').split('&').map((x) => x.trim()).includes(van));
  return eigen.length === 1 ? eigen : hits;
}

export const HELP = [
  'Zo werk je met mij (begin met @Morgen):',
  '- **taak** Offerte sturen voor Karin op vrijdag',
  '- **klaar** offerte (of klaar #code)',
  '- **open** (je eigen open taken) of **open Karin**',
  `Alles staat ook op [het dashboard](${DASHBOARD}#/taken).`,
].join('\n');

// Tekst voor het overzicht van open taken van één persoon.
export function openOverzicht(tasks, wie, vandaag) {
  const open = tasks.filter((t) => t.status !== 'done' && (!wie || String(t.owner || '').split('&').map((x) => x.trim()).includes(wie)));
  const los = open.filter((t) => !t.lijst).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const regel = (t) => `- ${t.due_date && t.due_date < vandaag ? '⚠️ ' : ''}${t.title} (${t.due_date ? datumKort(t.due_date) : 'geen deadline'}) ${code(t)}`;
  const lijsten = [...new Set(open.filter((t) => t.lijst).map((t) => t.lijst))]
    .map((l) => `${l}: ${open.filter((t) => t.lijst === l).length} open`);
  const kop = `**Open taken${wie ? ` van ${wie}` : ''}: ${los.length}**`;
  const regels = los.slice(0, 10).map(regel);
  if (los.length > 10) regels.push(`- en nog ${los.length - 10}, zie [het dashboard](${DASHBOARD}#/taken)`);
  return [kop, ...regels, ...(lijsten.length ? [`Lijsten: ${lijsten.join(', ')}`] : [])].join('\n');
}

// ---- Supabase ----
async function rest(path, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.status === 204 ? null : res.json();
}

export function verifyHmac(rawBody, authHeader, secret) {
  if (!secret || !authHeader) return false;
  const gegeven = String(authHeader).replace(/^HMAC\s+/i, '').trim();
  const verwacht = createHmac('sha256', Buffer.from(secret, 'base64')).update(Buffer.from(rawBody, 'utf8')).digest('base64');
  const a = Buffer.from(gegeven); const b = Buffer.from(verwacht);
  return a.length === b.length && timingSafeEqual(a, b);
}

const bericht = (text) => ({ status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'message', text }) });

// Verwerkt één Teams-aanroep. Gooit nooit; geeft { status, headers, body }.
export async function handleTeams({ rawBody, auth }, env = process.env, { now = new Date(), db = rest } = {}) {
  const secret = env.TEAMS_OUTGOING_SECRET || '';
  if (!secret) return { status: 503, headers: {}, body: 'TEAMS_OUTGOING_SECRET ontbreekt' };
  if (!verifyHmac(rawBody, auth, secret)) return { status: 401, headers: {}, body: 'Ongeldige handtekening' };
  try {
    const activity = JSON.parse(rawBody);
    const van = afzender(activity?.from?.name);
    const vandaag = vandaagNL(now);
    const cmd = parseCommand(activity?.text || '', { vandaag, van });

    if (cmd.type === 'taak') {
      const id = `tsk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await db('tasks', { method: 'POST', body: JSON.stringify({
        id, project_id: null, title: cmd.title, description: `Toegevoegd via Teams door ${activity?.from?.name || 'onbekend'}.`,
        status: 'open', priority: 'medium', due_date: cmd.due_date, owner: cmd.owner,
      }) });
      return bericht(`✅ Taak toegevoegd: **${cmd.title}** voor ${cmd.owner}${cmd.due_date ? `, deadline ${datumKort(cmd.due_date)}` : ', zonder deadline'} (${code({ id })}).`);
    }
    if (cmd.type === 'klaar') {
      const tasks = await db('tasks?select=id,title,owner,due_date,status,lijst&status=neq.done');
      const hits = zoekTaken(tasks, cmd, van);
      if (!hits.length) return bericht(`Ik vind geen open taak met "${cmd.zoek}". Typ **open** voor je lijst.`);
      if (hits.length > 1) {
        return bericht([`Meerdere taken passen (${hits.length}). Welke bedoel je? Typ bijvoorbeeld **klaar ${code(hits[0])}**`,
          ...hits.slice(0, 8).map((t) => `- ${t.title} (${t.owner || '—'}) ${code(t)}`)].join('\n'));
      }
      const t = hits[0];
      await db(`tasks?id=eq.${encodeURIComponent(t.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'done', completed_at: new Date().toISOString() }) });
      return bericht(`☑️ Afgevinkt: **${t.title}**${t.owner ? ` (${t.owner})` : ''}.`);
    }
    if (cmd.type === 'open') {
      const tasks = await db('tasks?select=id,title,owner,due_date,status,lijst&status=neq.done');
      return bericht(openOverzicht(tasks, cmd.wie, vandaag));
    }
    return bericht(cmd.fout ? `${cmd.fout}\n\n${HELP}` : HELP);
  } catch (error) {
    return bericht(`Er ging iets mis: ${error.message}. Probeer het later nog eens of gebruik [het dashboard](${DASHBOARD}#/taken).`);
  }
}
