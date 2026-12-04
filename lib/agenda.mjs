// Agenda-feed (iCalendar) met de deadlines en afspraken uit de takenlijst.
// Abonneer je in Outlook, Google of Apple Agenda op
//   https://<site>/api/agenda?token=<AGENDA_TOKEN>[&wie=Harmen|Karin]
// De agenda-app haalt de feed zelf periodiek op, dus deadlines komen er
// automatisch in en verdwijnen weer als een taak is afgevinkt.
//
// Gedeeld door server.js (lokaal) en netlify/functions/agenda.mjs (productie).
// buildAgendaIcs is puur (geen netwerk) en wordt getest in scripts/test-agenda.mjs.

const SUPABASE_URL = 'https://jeqvjtnxgxpjviwhjmzr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_uO70RUh9JTZZEykA_mUyzw_hyMNfi7-';
const DASHBOARD_URL = 'https://morgendashboard.netlify.app/dashboard#/taken';

const esc = (s) => String(s ?? '')
  .replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// RFC 5545: regels van meer dan 75 octets vouwen.
function fold(line) {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest, 'utf8') > 75) {
    let n = 74;
    while (Buffer.byteLength(rest.slice(0, n), 'utf8') > 74) n--;
    out.push(rest.slice(0, n));
    rest = ' ' + rest.slice(n);
  }
  out.push(rest);
  return out.join('\r\n');
}

const ymd = (d) => String(d).slice(0, 10).replaceAll('-', '');
const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function volgendeDag(dateStr) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function voorPersoon(task, wie) {
  if (!wie) return true;
  return String(task.owner || '').split('&').map((s) => s.trim()).includes(wie);
}

export function buildAgendaIcs({ tasks = [], projects = [], customers = [] }, { wie = '', now = new Date().toISOString() } = {}) {
  const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));
  const customersById = Object.fromEntries(customers.map((c) => [c.id, c]));
  const context = (t) => {
    if (!t.project_id) return `Intern${t.portfolio ? ` · ${t.portfolio}` : ''}`;
    const p = projectsById[t.project_id];
    const c = p ? customersById[p.customer_id] : null;
    return [c?.name, p?.name].filter(Boolean).join(' · ');
  };

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Morgen Dashboard//Agenda//NL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`Morgen taken${wie ? ` (${wie})` : ''}`)}`,
    'X-WR-TIMEZONE:Europe/Amsterdam',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];

  const open = tasks.filter((t) => t.status !== 'done' && voorPersoon(t, wie));
  for (const t of open) {
    const ctx = context(t);
    const wiePrefix = wie ? '' : `${t.owner || '?'}: `;
    const desc = [t.description, ctx, `Wie: ${t.owner || '—'}`, DASHBOARD_URL].filter(Boolean).join('\n');

    if (t.due_date) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${t.id}-deadline@morgendashboard`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART;VALUE=DATE:${ymd(t.due_date)}`,
        `DTEND;VALUE=DATE:${ymd(volgendeDag(t.due_date))}`,
        `SUMMARY:${esc(`Deadline · ${wiePrefix}${t.title}${ctx ? ` (${ctx})` : ''}`)}`,
        `DESCRIPTION:${esc(desc)}`,
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
      );
    }
    if (t.meeting_at) {
      const start = new Date(t.meeting_at);
      const end = new Date(start.getTime() + (Number(t.meeting_duration_minutes) || 60) * 60000);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${t.id}-afspraak@morgendashboard`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART:${stamp(start.toISOString())}`,
        `DTEND:${stamp(end.toISOString())}`,
        `SUMMARY:${esc(`${wiePrefix}${t.title}${ctx ? ` (${ctx})` : ''}`)}`,
        `DESCRIPTION:${esc(desc)}`,
        ...(t.location ? [`LOCATION:${esc(t.location)}`] : []),
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

// Geeft { status, headers, body } terug; gooit nooit.
export async function getAgenda({ token = '', wie = '' } = {}, env = process.env) {
  const text = (status, body) => ({ status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, body });
  const expected = env.AGENDA_TOKEN || '';
  if (!expected) return text(503, 'De agenda-feed staat uit: zet AGENDA_TOKEN in de Netlify-omgeving.');
  if (token !== expected) return text(403, 'Ongeldige of ontbrekende token.');
  const persoon = ['Harmen', 'Karin', 'Danielle'].includes(wie) ? wie : '';
  try {
    const [tasks, projects, customers] = await Promise.all([
      rest('tasks?select=id,project_id,title,description,status,due_date,owner,portfolio,meeting_at,meeting_duration_minutes,location&status=neq.done'),
      rest('projects?select=id,name,customer_id'),
      rest('customers?select=id,name'),
    ]);
    return {
      status: 200,
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300' },
      body: buildAgendaIcs({ tasks, projects, customers }, { wie: persoon }),
    };
  } catch (error) {
    return text(502, `Agenda kon niet worden opgebouwd: ${error?.message || error}`);
  }
}
