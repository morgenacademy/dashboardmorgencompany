// Weekoverzicht voor Teams: elke maandagochtend per persoon wat te laat is en
// wat deze week moet, plus de omzet tot nu toe tegen het jaardoel.
//
// Gedeeld door netlify/functions/weekoverzicht.mjs (gepland) en
// scripts/weekoverzicht.mjs (handmatig: --dry toont, --send verstuurt).
// buildWeekoverzicht() is puur en wordt getest in scripts/test-weekoverzicht.mjs.
//
// Versturen gaat naar een Teams-workflow ("Post to a channel when a webhook
// request is received") waarvan de URL in TEAMS_WEBHOOK_URL staat.

const SUPABASE_URL = 'https://jeqvjtnxgxpjviwhjmzr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_uO70RUh9JTZZEykA_mUyzw_hyMNfi7-';
const DASHBOARD = 'https://morgendashboard.netlify.app/dashboard';
export const OMZETDOEL = { 2027: 100000, 2028: 200000 };
export const PERSONEN = ['Harmen', 'Karin'];

const eur = (n) => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(Math.round(n || 0));
const ymd = (d) => d.toISOString().slice(0, 10);

function voorPersoon(task, wie) {
  return String(task.owner || '').split('&').map((s) => s.trim()).includes(wie);
}

function datumKort(dateStr) {
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// Pure kern: bepaalt wat er in het bericht komt.
export function weekoverzichtModel({ tasks = [], projects = [], customers = [], finance = [] }, { today = new Date() } = {}) {
  const vandaag = ymd(today);
  const overWeek = ymd(new Date(today.getTime() + 7 * 86400000));
  const jaar = vandaag.slice(0, 4);
  const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));
  const customersById = Object.fromEntries(customers.map((c) => [c.id, c]));
  const context = (t) => {
    if (!t.project_id) return t.portfolio ? `intern · ${t.portfolio}` : 'intern';
    const p = projectsById[t.project_id];
    return customersById[p?.customer_id]?.name || p?.name || '';
  };
  // Taken uit een lijst (bv. Overzetting BV) krijgen één samenvattende regel per
  // lijst, zodat een lange checklist de persoonlijke regels niet overspoelt.
  const alleOpen = tasks.filter((t) => t.status !== 'done');
  const open = alleOpen.filter((t) => !t.lijst);
  const lijsten = [...new Set(alleOpen.filter((t) => t.lijst).map((t) => t.lijst))].sort().map((naam) => {
    const items = alleOpen.filter((t) => t.lijst === naam);
    return {
      naam,
      open: items.length,
      teLaat: items.filter((t) => t.due_date && t.due_date < vandaag).length,
      dezeWeek: items.filter((t) => t.due_date && t.due_date >= vandaag && t.due_date <= overWeek).length,
      perPersoon: PERSONEN.map((wie) => ({ wie, open: items.filter((t) => voorPersoon(t, wie)).length })).filter((x) => x.open),
    };
  });
  const opDeadline = (a, b) => String(a.due_date).localeCompare(String(b.due_date));

  const personen = PERSONEN.map((wie) => {
    const eigen = open.filter((t) => voorPersoon(t, wie));
    const teLaat = eigen.filter((t) => t.due_date && t.due_date < vandaag).sort(opDeadline);
    const dezeWeek = eigen.filter((t) => t.due_date && t.due_date >= vandaag && t.due_date <= overWeek).sort(opDeadline);
    return {
      wie,
      teLaat: teLaat.map((t) => ({ title: t.title, due: t.due_date, context: context(t) })),
      dezeWeek: dezeWeek.map((t) => ({ title: t.title, due: t.due_date, context: context(t) })),
      open: eigen.length,
    };
  });

  const inJaar = finance.filter((f) => f.type === 'income' && String(f.date || '').startsWith(jaar));
  const gerealiseerd = inJaar.filter((f) => ['gefactureerd', 'ontvangen'].includes(f.payment_status))
    .reduce((s, f) => s + Number(f.amount || 0), 0);
  const toegezegd = inJaar.filter((f) => f.payment_status === 'verwacht' && f.recurring !== 'monthly')
    .reduce((s, f) => s + Number(f.amount || 0), 0);

  return { vandaag, jaar, personen, lijsten, omzet: { gerealiseerd, toegezegd, doel: OMZETDOEL[jaar] || null } };
}

// Adaptive Card zoals de Teams-workflow die verwacht.
export function buildWeekoverzicht(data, opts = {}) {
  const m = weekoverzichtModel(data, opts);
  const body = [
    { type: 'TextBlock', text: `Weekoverzicht Morgen · ${datumKort(m.vandaag)}`, weight: 'Bolder', size: 'Large', wrap: true },
  ];

  const omzetRegel = m.omzet.doel
    ? `Omzet ${m.jaar}: **${eur(m.omzet.gerealiseerd)}** van ${eur(m.omzet.doel)} (${Math.round((m.omzet.gerealiseerd / m.omzet.doel) * 100)}%)`
    : `Omzet ${m.jaar}: **${eur(m.omzet.gerealiseerd)}** gefactureerd`;
  body.push({ type: 'TextBlock', text: `${omzetRegel}${m.omzet.toegezegd ? `, plus ${eur(m.omzet.toegezegd)} toegezegd` : ''}.`, wrap: true, spacing: 'Small' });

  const regel = (t) => `- ${t.title} (${datumKort(t.due)}${t.context ? `, ${t.context}` : ''})`;
  for (const p of m.personen) {
    body.push({ type: 'TextBlock', text: p.wie, weight: 'Bolder', size: 'Medium', spacing: 'Large', separator: true });
    if (!p.teLaat.length && !p.dezeWeek.length) {
      body.push({ type: 'TextBlock', text: `Niets te laat en geen deadlines deze week. ${p.open} open in totaal.`, wrap: true, isSubtle: true });
      continue;
    }
    if (p.teLaat.length) {
      body.push({ type: 'TextBlock', text: `**Te laat (${p.teLaat.length})**`, color: 'Attention', wrap: true, spacing: 'Small' });
      body.push({ type: 'TextBlock', text: p.teLaat.map(regel).join('\n'), wrap: true, spacing: 'None' });
    }
    if (p.dezeWeek.length) {
      body.push({ type: 'TextBlock', text: `**Deze week (${p.dezeWeek.length})**`, wrap: true, spacing: 'Small' });
      body.push({ type: 'TextBlock', text: p.dezeWeek.map(regel).join('\n'), wrap: true, spacing: 'None' });
    }
    body.push({ type: 'TextBlock', text: `${p.open} open in totaal.`, isSubtle: true, wrap: true, spacing: 'Small' });
  }

  if (m.lijsten.length) {
    body.push({ type: 'TextBlock', text: 'Lijsten', weight: 'Bolder', size: 'Medium', spacing: 'Large', separator: true });
    body.push({
      type: 'TextBlock',
      wrap: true,
      spacing: 'Small',
      text: m.lijsten.map((l) => {
        const delen = [`${l.open} open`];
        if (l.perPersoon.length) delen[0] += ` (${l.perPersoon.map((x) => `${x.wie} ${x.open}`).join(', ')})`;
        if (l.teLaat) delen.push(`${l.teLaat} te laat`);
        if (l.dezeWeek) delen.push(`${l.dezeWeek} deze week`);
        return `- **${l.naam}**: ${delen.join(', ')}`;
      }).join('\n'),
    });
  }

  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        body,
        actions: [
          { type: 'Action.OpenUrl', title: 'Actiepunten', url: `${DASHBOARD}#/doelen` },
          { type: 'Action.OpenUrl', title: 'Alle taken', url: `${DASHBOARD}#/taken` },
        ],
      },
    }],
  };
}

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

export async function loadWeekoverzichtData() {
  const [tasks, projects, customers, finance] = await Promise.all([
    rest('tasks?select=id,project_id,title,status,due_date,owner,portfolio,lijst&status=neq.done'),
    rest('projects?select=id,name,customer_id'),
    rest('customers?select=id,name'),
    rest('finance_entries?select=type,date,amount,payment_status,recurring&type=eq.income'),
  ]);
  return { tasks, projects, customers, finance };
}

// Bouwt en verstuurt. Geeft { ok, error? } terug; gooit nooit.
export async function sendWeekoverzicht(env = process.env, { today = new Date() } = {}) {
  const url = env.TEAMS_WEBHOOK_URL || '';
  if (!url) return { ok: false, error: 'TEAMS_WEBHOOK_URL ontbreekt; niets verstuurd.' };
  try {
    const card = buildWeekoverzicht(await loadWeekoverzichtData(), { today });
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(card) });
    if (!res.ok) return { ok: false, error: `Teams antwoordde ${res.status}` };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
