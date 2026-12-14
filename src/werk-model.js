// Werk & omzet: wanneer leveren we, en hoe verhoudt dat werk zich tot de omzet,
// die pas later (op factuurdatum) binnenkomt.
//
// Pure rekenkern, gedeeld door het import-script (scripts/import-agenda.mjs) en
// de tab #/werk (src/ui/werk.js). Geen DOM, geen netwerk. Dek rekenregels af in
// scripts/test-werk.mjs; bouw geen tweede werklogica in app.js.
//
// Grondslag:
// - Bron is de agenda: de gedeelde agenda totmorgen@ (daar plannen Harmen en
//   Karin klantwerk en nodigen ze de uitvoerder uit) plus Karins eigen agenda
//   (voor voorbereidingsblokken). Elk agenda-item wordt een rij in work_sessions.
// - Een item wordt aan een klant gekoppeld via (1) een eerder bevestigd item met
//   dezelfde titel, (2) de klantnaam of een alias in de titel, (3) het maildomein
//   van een deelnemer (customers.email_domains). Bij de klant kiest het model de
//   opdracht die op die datum liep. Wat niet herkend wordt, komt op de vraaglijst.
// - De titel wordt nooit aangepast; de koppeling staat in work_sessions.
// - Uren tellen per persoon per dag als vereniging van tijdblokken: een eigen
//   blok naast de uitnodiging van de klant (of hetzelfde item in twee agenda's)
//   telt één keer.
// - Starttijden zijn lokale wandkloktijd (Europe/Amsterdam), zonder tijdzone.

export const SOORTEN = [
  { value: 'levering', label: 'Levering', color: '#9b6fcf' },
  { value: 'voorbereiding', label: 'Voorbereiding', color: '#c9b2e6' },
  { value: 'overleg', label: 'Overleg met klant', color: '#6fa8cf' },
  { value: 'sales', label: 'Sales', color: '#d6c25a' },
  { value: 'reistijd', label: 'Reistijd', color: '#b8b8b8' },
];
export const SOORT_LABEL = Object.fromEntries(SOORTEN.map((s) => [s.value, s.label]));

export const PERSONEN = ['Karin', 'Harmen'];
const PERSOON_MAIL = {
  'karin@morgenacademy.nl': 'Karin',
  'ai@morgencompany.com': 'Karin',
  'harmen@morgenacademy.nl': 'Harmen',
};

// Domeinen die nooit een klant aanwijzen: wijzelf, privé-mail, Avans (Karins
// andere werk), partners die opdrachten aanbrengen (MichielPro), en zalen.
const NEUTRALE_DOMEINEN = new Set([
  'morgenacademy.nl', 'morgencompany.com', 'gmail.com', 'hotmail.com', 'outlook.com',
  'icloud.com', 'live.nl', 'avans.nl', 'michiel.pro', 'microsoft.com',
]);

// Volgorde telt: de eerste soort die past wint.
const SOORT_REGELS = [
  ['reistijd', /\breis\s*tijd\b|\breistijd\b/i],
  ['sales', /kennismak|kennis maken|kansenscan|offerte|\bvoorstel\b|45 minutes meeting|nice to meet|eerste gesprek/i],
  ['voorbereiding', /voorbereid|werkboek|droogloop|materiaal|uitwerken|reservering/i],
  ['levering', /sessie|training|workshop|bootcamp|keynote|moderator|kick\s*-?off|werklab|cohort|masterclass|lezing|presentatie|boost/i],
  ['overleg', /afstem|afsteming|check-?in|bijpraten|evaluatie|overleg|bespreken|bespreking|intake|sparren|call|meeting/i],
];

const lc = (v) => String(v || '').toLowerCase();

export function normTitle(title) {
  return lc(title)
    .replace(/^(fw|re|doorst|geweigerd|geaccepteerd|voorlopig)\s*:\s*/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function domainOf(mail) {
  const at = lc(mail).lastIndexOf('@');
  return at >= 0 ? lc(mail).slice(at + 1) : '';
}

export function externeDomeinen(event) {
  const mails = [event.organizer, ...(event.attendees || [])].filter(Boolean);
  const out = new Set();
  for (const m of mails) {
    const d = domainOf(m);
    if (d && !NEUTRALE_DOMEINEN.has(d)) out.add(d);
  }
  return [...out];
}

// Wie doet het werk: de Morgen-mensen in de uitnodiging, of een naam vooraan in
// de titel ("Harmen: DPG Media cohort 2", "Gemeente Tilburg | Karin | ...").
export function personenVan(event, { owner = '' } = {}) {
  const titel = String(event.subject || '');
  const uitTitel = PERSONEN.filter((p) => new RegExp(`(^|[|:\\-–]\\s*)${p}\\s*([|:\\-–]|$)|^${p}\\b`, 'i').test(titel));
  if (uitTitel.length) return uitTitel;
  const mails = [event.organizer, ...(event.attendees || [])].map(lc);
  const uitMail = [...new Set(mails.map((m) => PERSOON_MAIL[m]).filter(Boolean))];
  if (uitMail.length) return uitMail;
  const eigenaar = PERSOON_MAIL[lc(owner)];
  return eigenaar ? [eigenaar] : ['Team'];
}

// Zonder herkenbaar woord: een blok zonder externe deelnemers is meestal
// voorbereiding, een afspraak met de klant erbij meestal overleg.
export function bepaalSoort(title, { metKlant = false } = {}) {
  const t = String(title || '');
  for (const [soort, re] of SOORT_REGELS) if (re.test(t)) return soort;
  return metKlant ? 'overleg' : 'voorbereiding';
}

// Is dit agenda-item sowieso geen Morgen-werk? (Niet importeren.)
export function isUitgesloten(event) {
  if (event.isCancelled) return true;
  if (event.calendarOwnerResponse === 'declined') return true;
  if (event.isAllDay) return true;
  if (event.showAs === 'free') return true;
  if (/^geweigerd\s*:/i.test(event.subject || '')) return true;
  const mails = [event.organizer, ...(event.attendees || [])].map(lc).filter(Boolean);
  const avans = mails.some((m) => m.endsWith('@avans.nl'));
  const rest = mails.filter((m) => !m.endsWith('@avans.nl') && !PERSOON_MAIL[m] && !m.startsWith('totmorgen@'));
  if (avans && rest.length === 0) return true;
  if (/^(HF|LD|HQ|OB)\d{3}\b/i.test(String(event.location || '').trim())) return true;
  return false;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function bevatWoord(haystack, needle) {
  const n = String(needle || '').trim();
  if (n.length < 2) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(n)}($|[^\\p{L}\\p{N}])`, 'iu').test(haystack);
}

// Klantnaam zonder rechtsvorm, zodat "Lindenhaeghe B.V." ook "Lindenhaeghe" vindt.
function kernNaam(name) {
  return String(name || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/(^|\s)(b\.?v\.?|n\.?v\.?|gemeente|stichting)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function klantUitTitel(title, customers) {
  const t = String(title || '');
  let best = null;
  for (const c of customers || []) {
    const namen = [c.name, kernNaam(c.name), ...(c.aliases || [])].filter(Boolean);
    for (const naam of namen) {
      if (bevatWoord(t, naam) && (!best || naam.length > best.len)) best = { id: c.id, len: naam.length };
    }
  }
  return best?.id || null;
}

export function klantUitDomein(event, customers) {
  const domeinen = externeDomeinen(event);
  if (!domeinen.length) return null;
  const treffers = new Map();
  for (const c of customers || []) {
    for (const d of c.email_domains || []) {
      if (domeinen.includes(lc(d))) treffers.set(c.id, (treffers.get(c.id) || 0) + 1);
    }
  }
  if (!treffers.size) return null;
  return [...treffers.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

const ACTIEF_OF_GEDAAN = new Set(['verkennen', '1e_gesprek', 'offerte_verzonden', 'geaccepteerd', 'uitvoering', 'afgerond']);

// De opdracht van deze klant die op deze datum liep. Liep er geen, dan de laatst
// gestarte vóór die datum; anders de eerstvolgende; anders geen.
export function kiesProject(customerId, datum, projects) {
  const dag = String(datum || '').slice(0, 10);
  const kandidaten = (projects || []).filter((p) => p.customer_id === customerId && p.pipeline_status !== 'verloren');
  if (!kandidaten.length) return null;
  if (kandidaten.length === 1) return kandidaten[0].id;
  const lopend = kandidaten.filter((p) => p.start_date && p.start_date <= dag && (!p.end_date || p.end_date >= dag) && ACTIEF_OF_GEDAAN.has(p.pipeline_status));
  const pakLaatst = (lijst) => lijst.slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)))[0];
  if (lopend.length) return pakLaatst(lopend).id;
  const eerder = kandidaten.filter((p) => p.start_date && p.start_date <= dag);
  if (eerder.length) return pakLaatst(eerder).id;
  const later = kandidaten.filter((p) => p.start_date).sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
  return later[0]?.id || null;
}

// Wat eerder bevestigd is, per genormaliseerde titel: zo hoeft Karin een
// terugkerend blok ("Developers", "Testers PP") maar één keer te koppelen.
export function geleerdeKoppelingen(sessions) {
  const map = new Map();
  for (const s of sessions || []) {
    if (!s.confirmed) continue;
    const key = normTitle(s.title);
    if (!key) continue;
    map.set(key, { customer_id: s.customer_id || null, project_id: s.project_id || null, kind: s.kind, ignored: !!s.ignored });
  }
  return map;
}

// Stabiele id zonder Outlook-id: hetzelfde item in totmorgen@ en in Karins
// agenda krijgt zo dezelfde id. Verplaatst of hernoemd = nieuwe id; de oude rij
// valt bij de volgende import weg, en de koppeling gaat via de titel mee.
export function sessieId(start, end, title, person) {
  const bron = `${start}|${end}|${normTitle(title)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < bron.length; i += 1) {
    const c = bron.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `ws_${start.slice(0, 10).replace(/-/g, '')}_${h1.toString(36)}${h2.toString(36)}:${person.toLowerCase()}`;
}

function lokaal(dt) {
  // "2026-09-07T09:00:00.0000000" -> "2026-09-07T09:00:00"
  return String(dt?.dateTime || dt || '').slice(0, 19);
}

// Eén agenda-item (zoals de Microsoft 365-koppeling het geeft) -> work_sessions-rijen,
// één per uitvoerder. Bestaande rijen die al bevestigd zijn, blijven ongemoeid.
export function sessiesUitEvent(event, { customers = [], projects = [], geleerd = new Map(), owner = '' } = {}) {
  if (isUitgesloten(event)) return [];
  const start = lokaal(event.start);
  const end = lokaal(event.end);
  if (!start || !end || end <= start) return [];
  const title = String(event.subject || '').trim();
  const eerder = geleerd.get(normTitle(title));
  let customerId = null;
  let projectId = null;
  let matchedBy = null;
  let kind = bepaalSoort(title, { metKlant: externeDomeinen(event).length > 0 });
  let ignored = false;
  if (eerder) {
    customerId = eerder.customer_id;
    projectId = eerder.project_id;
    kind = eerder.kind || kind;
    ignored = eerder.ignored;
    matchedBy = 'eerder';
  } else {
    customerId = klantUitTitel(title, customers);
    if (customerId) matchedBy = 'titel';
    else {
      customerId = klantUitDomein(event, customers);
      if (customerId) matchedBy = 'domein';
    }
    if (customerId) projectId = kiesProject(customerId, start, projects);
  }
  const domeinen = externeDomeinen(event);
  return personenVan(event, { owner }).map((person) => ({
    id: sessieId(start, end, title, person),
    person,
    start_at: start,
    end_at: end,
    title,
    location: event.location || null,
    attendee_domains: domeinen,
    kind,
    customer_id: customerId,
    project_id: projectId,
    matched_by: matchedBy,
    confirmed: false,
    ignored,
    source: 'outlook',
  }));
}

// Dubbelingen tussen agenda's: hetzelfde item (zelfde titel, start, eind,
// persoon) uit totmorgen@ en uit Karins agenda wordt één rij.
export function ontdubbel(rows) {
  const seen = new Map();
  for (const r of rows) {
    const key = [r.person, r.start_at, r.end_at, normTitle(r.title)].join('|');
    const bestaand = seen.get(key);
    if (!bestaand || (!bestaand.customer_id && r.customer_id)) seen.set(key, r);
  }
  return [...seen.values()];
}

// ---------------------------------------------------------------- uren

const minuten = (s) => {
  const [d, t] = String(s).split('T');
  const [h, m] = (t || '0:0').split(':').map(Number);
  return { dag: d, min: h * 60 + m };
};

function overlap(a0, a1, intervals) {
  let tot = 0;
  for (const [b0, b1] of intervals) tot += Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  return tot;
}

function voegToe(intervals, a0, a1) {
  // Houdt een gesorteerde, niet-overlappende lijst bij.
  const out = [];
  let lo = a0;
  let hi = a1;
  for (const [b0, b1] of intervals) {
    if (b1 < lo || b0 > hi) out.push([b0, b1]);
    else { lo = Math.min(lo, b0); hi = Math.max(hi, b1); }
  }
  out.push([lo, hi]);
  return out.sort((x, y) => x[0] - y[0]);
}

const SOORT_PRIO = { levering: 0, overleg: 1, voorbereiding: 2, sales: 3, reistijd: 4 };

// Telt elke sessie alleen voor de minuten die nog niet door een belangrijkere
// sessie van dezelfde persoon op dezelfde dag gedekt zijn. Volgorde: gekoppeld
// aan een opdracht > gekoppeld aan een klant > ongekoppeld; daarbinnen levering
// > overleg > voorbereiding > sales > reistijd.
export function effectieveUren(sessions) {
  const telt = (sessions || []).filter((s) => !s.ignored && s.start_at && s.end_at);
  const prio = (s) => (s.project_id ? 0 : s.customer_id ? 10 : 20) + (SOORT_PRIO[s.kind] ?? 5);
  const gesorteerd = telt.slice().sort((a, b) => prio(a) - prio(b) || String(a.start_at).localeCompare(String(b.start_at)));
  const gedekt = new Map();
  const out = new Map();
  for (const s of gesorteerd) {
    const a = minuten(s.start_at);
    const b = minuten(s.end_at);
    const eind = b.dag === a.dag ? b.min : 24 * 60;
    if (eind <= a.min) { out.set(s.id, 0); continue; }
    const key = `${s.person}|${a.dag}`;
    const iv = gedekt.get(key) || [];
    const eigen = eind - a.min - overlap(a.min, eind, iv);
    gedekt.set(key, voegToe(iv, a.min, eind));
    out.set(s.id, Math.max(0, eigen) / 60);
  }
  return out;
}

// ---------------------------------------------------------------- periodes

function parseDag(d) {
  const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd));
}
const fmtDag = (dt) => dt.toISOString().slice(0, 10);

export function weekStart(datum) {
  const d = parseDag(datum);
  const dow = (d.getUTCDay() + 6) % 7; // maandag = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return fmtDag(d);
}

export function periodeKey(datum, periode) {
  return periode === 'maand' ? String(datum).slice(0, 7) : weekStart(datum);
}

export function periodes(van, tot, periode) {
  const out = [];
  if (periode === 'maand') {
    let [y, m] = String(van).slice(0, 7).split('-').map(Number);
    const eind = String(tot).slice(0, 7);
    for (;;) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      if (k > eind) break;
      out.push(k);
      m += 1; if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }
  const d = parseDag(weekStart(van));
  const eind = weekStart(tot);
  while (fmtDag(d) <= eind) {
    out.push(fmtDag(d));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

// ---------------------------------------------------------------- model

const DOORBELAST = ['gefactureerd', 'ontvangen'];
const num = (v) => Number(v || 0);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

export function werkModel(db, { periode = 'week', van = '2026-01-01', vooruit = 13, vandaag = new Date().toISOString().slice(0, 10), persoon = 'Iedereen' } = {}) {
  const alle = db?.workSessions || [];
  const sessions = alle.filter((s) => persoon === 'Iedereen' || s.person === persoon);
  const uren = effectieveUren(sessions);
  const telt = sessions.filter((s) => !s.ignored && s.customer_id && String(s.start_at).slice(0, 10) >= van);

  const totDag = (() => {
    const d = parseDag(vandaag);
    d.setUTCDate(d.getUTCDate() + vooruit * 7);
    return fmtDag(d);
  })();
  const keys = periodes(van, totDag, periode);
  const vandaagKey = periodeKey(vandaag, periode);
  const rijen = new Map(keys.map((k) => [k, { key: k, uren: 0, perSoort: Object.fromEntries(SOORTEN.map((s) => [s.value, 0])), omzet: 0, verwacht: 0, toekomst: k > vandaagKey }]));

  for (const s of telt) {
    const k = periodeKey(s.start_at, periode);
    const rij = rijen.get(k);
    if (!rij) continue;
    const u = uren.get(s.id) || 0;
    rij.uren += u;
    rij.perSoort[s.kind] = (rij.perSoort[s.kind] || 0) + u;
  }

  const inkomsten = (db?.finance || []).filter((f) => f.type === 'income' && f.date);
  for (const f of inkomsten) {
    const k = periodeKey(f.date, periode);
    const rij = rijen.get(k);
    if (!rij) continue;
    if (DOORBELAST.includes(f.payment_status)) rij.omzet += num(f.amount);
    else if (f.payment_status === 'verwacht') rij.verwacht += num(f.amount);
  }

  const reeks = [...rijen.values()].map((r) => ({
    ...r,
    uren: r1(r.uren),
    perSoort: Object.fromEntries(Object.entries(r.perSoort).map(([k, v]) => [k, r1(v)])),
    omzet: r2(r.omzet),
    verwacht: r2(r.verwacht),
  }));

  // Per opdracht: uren tegenover omzet, en wat er geleverd is na de laatste factuur.
  const projectsById = Object.fromEntries((db?.projects || []).map((p) => [p.id, p]));
  const customersById = Object.fromEntries((db?.customers || []).map((c) => [c.id, c]));
  const perProject = new Map();
  for (const s of telt) {
    if (!s.project_id) continue;
    if (!perProject.has(s.project_id)) perProject.set(s.project_id, { uren: 0, urenLevering: 0, eerste: s.start_at, laatste: s.start_at, sessies: [] });
    const p = perProject.get(s.project_id);
    const u = uren.get(s.id) || 0;
    p.uren += u;
    if (s.kind === 'levering') p.urenLevering += u;
    if (s.start_at < p.eerste) p.eerste = s.start_at;
    if (s.start_at > p.laatste) p.laatste = s.start_at;
    p.sessies.push({ ...s, uren: u });
  }
  const opdrachten = [...perProject.entries()].map(([projectId, p]) => {
    const project = projectsById[projectId] || null;
    const regels = inkomsten.filter((f) => f.project_id === projectId);
    const gefactureerd = regels.filter((f) => DOORBELAST.includes(f.payment_status));
    const omzet = r2(gefactureerd.reduce((sum, f) => sum + num(f.amount), 0));
    const verwacht = r2(regels.filter((f) => f.payment_status === 'verwacht').reduce((sum, f) => sum + num(f.amount), 0));
    const laatsteFactuur = gefactureerd.map((f) => f.date).sort().at(-1) || null;
    const geleverdTotNu = p.sessies.filter((s) => String(s.start_at).slice(0, 10) <= vandaag);
    const urenNaFactuur = r1(geleverdTotNu
      .filter((s) => s.kind === 'levering' && (!laatsteFactuur || String(s.start_at).slice(0, 10) > laatsteFactuur))
      .reduce((sum, s) => sum + s.uren, 0));
    return {
      projectId,
      project,
      customer: project ? customersById[project.customer_id] || null : null,
      uren: r1(p.uren),
      urenLevering: r1(p.urenLevering),
      eerste: String(p.eerste).slice(0, 10),
      laatste: String(p.laatste).slice(0, 10),
      omzet,
      verwacht,
      perUur: p.uren > 0 && omzet > 0 ? r2(omzet / p.uren) : null,
      laatsteFactuur,
      urenNaFactuur,
      teFactureren: urenNaFactuur > 0,
    };
  }).sort((a, b) => b.laatste.localeCompare(a.laatste));

  const openSessies = sessions.filter((s) => !s.ignored && !s.confirmed && String(s.start_at).slice(0, 10) >= van);
  const teKoppelen = openSessies.filter((s) => !s.customer_id).sort((a, b) => String(b.start_at).localeCompare(String(a.start_at)));
  const nogBevestigen = openSessies.filter((s) => s.customer_id).sort((a, b) => String(b.start_at).localeCompare(String(a.start_at)));

  const verleden = reeks.filter((r) => !r.toekomst);
  return {
    periode,
    reeks,
    opdrachten,
    teKoppelen,
    nogBevestigen,
    uren,
    totals: {
      urenTotNu: r1(verleden.reduce((sum, r) => sum + r.uren, 0)),
      urenGepland: r1(reeks.filter((r) => r.toekomst).reduce((sum, r) => sum + r.uren, 0)),
      omzetTotNu: r2(verleden.reduce((sum, r) => sum + r.omzet, 0)),
      teFactureren: opdrachten.filter((o) => o.teFactureren).length,
    },
    personen: [...new Set(alle.map((s) => s.person))].filter(Boolean),
  };
}
