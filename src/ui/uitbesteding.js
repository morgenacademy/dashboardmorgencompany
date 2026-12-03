// Uitbesteding: wat hebben we uitbesteed, aan wie, wat rekenden wij de klant,
// wat betaalden wij de onderaannemer, en wat hielden we over.
//
// Pure rekenkern (uitbestedingModel) + render, zoals analyse.js en afsluiting.js.
// Dek rekenregels af in scripts/test-uitbesteding.mjs; bouw geen tweede
// uitbestedingslogica in app.js.
//
// Grondslag:
// - Een uitbestede kost is een finance_entries-regel met category 'Uitbesteding',
//   vendor = de onderaannemer en project_id = het klantproject. Geen aparte tabel,
//   zodat de kost ook gewoon in Finance en in de Afsluiting meetelt.
// - Alles ex btw. Omzet (income) staat al ex btw; bij kosten gaat vat_amount eraf
//   (ontbreekt het veld, dan telt de post als zonder NL-btw, bv. verlegde btw).
// - Prognose-templates (manual + monthly) zijn een run-rate, geen werkelijke
//   inkoop, en tellen niet mee — dezelfde regel als in finance-model.js.
// - payment_status van kosten staat per conventie altijd op 'verwacht' en zegt
//   hier dus niets; alleen de omzetstatus komt in beeld.
// - Doorbelast is alleen wat ook echt gefactureerd of ontvangen is, dezelfde
//   definitie als in finance-model.js. Toegezegde omzet ('verwacht') staat als
//   omzetVerwacht apart en telt niet in de marge: anders zou de tab marge tonen
//   op geld dat nog nergens gefactureerd is.

import { isExpenseForecastTemplate } from '../finance-model.js';

export const UITBESTEED_CATEGORY = 'Uitbesteding';

// Zwaarste status die op de doorbelaste omzetregels van een project voorkomt.
const STATUS_RANK = { ontvangen: 2, gefactureerd: 1 };
// Wat als doorbelast telt; 'verwacht' is toegezegd en telt apart.
const DOORBELAST = ['gefactureerd', 'ontvangen'];

const num = (v) => Number(v || 0);
const round2 = (v) => Math.round(v * 100) / 100;

function isUitbesteed(entry) {
  return entry.type === 'expense'
    && entry.category === UITBESTEED_CATEGORY
    && !isExpenseForecastTemplate(entry);
}

// Kosten staan inclusief btw in amount, met het NL-btw-deel in vat_amount.
function kostenExBtw(entry) {
  return num(entry.amount) - num(entry.vat_amount);
}

function zwaarsteStatus(entries) {
  let best = '';
  for (const entry of entries) {
    const status = entry.payment_status || '';
    if ((STATUS_RANK[status] || 0) > (STATUS_RANK[best] || 0)) best = status;
  }
  return best;
}

export function uitbestedingModel(db) {
  const finance = db?.finance || [];
  const projectsById = Object.fromEntries((db?.projects || []).map((p) => [p.id, p]));
  const customersById = Object.fromEntries((db?.customers || []).map((c) => [c.id, c]));

  const uitbesteed = finance.filter(isUitbesteed);
  const ongekoppeld = uitbesteed
    .filter((entry) => !entry.project_id)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const regelsPerProject = new Map();
  for (const entry of uitbesteed) {
    if (!entry.project_id) continue;
    if (!regelsPerProject.has(entry.project_id)) regelsPerProject.set(entry.project_id, []);
    regelsPerProject.get(entry.project_id).push(entry);
  }

  const rows = [];
  for (const [projectId, regels] of regelsPerProject) {
    const project = projectsById[projectId] || null;
    const customer = project ? (customersById[project.customer_id] || null) : null;
    const inkomsten = finance.filter((f) => f.type === 'income' && f.project_id === projectId);
    const omzetRegels = inkomsten.filter((f) => DOORBELAST.includes(f.payment_status));
    const omzet = round2(omzetRegels.reduce((sum, f) => sum + num(f.amount), 0));
    const omzetVerwacht = round2(inkomsten
      .filter((f) => f.payment_status === 'verwacht')
      .reduce((sum, f) => sum + num(f.amount), 0));
    const kosten = round2(regels.reduce((sum, e) => sum + kostenExBtw(e), 0));
    const marge = round2(omzet - kosten);
    rows.push({
      projectId,
      project,
      customer,
      leveranciers: [...new Set(regels.map((e) => e.vendor).filter(Boolean))],
      regels: regels.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))),
      omzet,
      omzetVerwacht,
      kosten,
      marge,
      margePct: omzet > 0 ? marge / omzet : 0,
      omzetStatus: zwaarsteStatus(omzetRegels),
    });
  }
  rows.sort((a, b) => b.kosten - a.kosten);

  const omzet = round2(rows.reduce((sum, r) => sum + r.omzet, 0));
  const omzetVerwacht = round2(rows.reduce((sum, r) => sum + r.omzetVerwacht, 0));
  const kosten = round2(rows.reduce((sum, r) => sum + r.kosten, 0));
  const marge = round2(omzet - kosten);

  return {
    rows,
    ongekoppeld,
    totals: { omzet, omzetVerwacht, kosten, marge, margePct: omzet > 0 ? marge / omzet : 0 },
  };
}

// Op de cent: bij uitbesteed werk is de marge soms dun, dan is afronden hinderlijk.
const fmtEuroCent = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Marges op uitbesteed werk zijn soms dun. Hele procenten maken van 0,4% een '0%'
// en van een klein verlies een '-0%', dus tot twee decimalen — maar zonder
// overbodige nullen, zodat 25% gewoon 25% blijft.
const fmtPct = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 });

const STATUS_LABEL = {
  ontvangen: 'betaald door klant',
  gefactureerd: 'gefactureerd, nog niet betaald',
  verwacht: 'toegezegd, nog niet gefactureerd',
};

export function renderUitbesteding(db, { escapeHtml } = {}) {
  const m = uitbestedingModel(db);
  const eur = (n) => fmtEuroCent.format(n || 0);
  const esc = (s) => escapeHtml(String(s ?? ''));
  const datum = (d) => (d ? esc(String(d).split('-').reverse().join('-')) : '');
  const pct = (v) => `${fmtPct.format(v * 100)}%`;
  const neg = (n) => (n < 0 ? ' ub-neg' : '');

  // `tint` is het getal dat de kleur bepaalt; een tegel die een percentage als
  // tekst toont kan zo toch meekleuren met de marge waar het percentage bij hoort.
  const tegel = (label, waarde, sub, extraClass = '', tint = null) => `<div class="an-marge-tile${extraClass}">
    <span class="an-marge-label">${esc(label)}</span>
    <span class="an-marge-val${neg(tint === null ? (typeof waarde === 'number' ? waarde : 0) : tint)}">${typeof waarde === 'number' ? eur(waarde) : esc(waarde)}</span>
    <span class="an-marge-sub">${esc(sub)}</span>
  </div>`;

  const projectCel = (r) => {
    const naam = r.project?.name || r.projectId;
    const klant = r.customer?.name || (r.project ? '' : 'project onbekend');
    const titel = r.project
      ? `<a href="#/projecten/${esc(r.projectId)}"><strong>${esc(naam)}</strong></a>`
      : `<strong>${esc(naam)}</strong>`;
    return `${titel}${klant ? `<br /><span class="ub-sub">${esc(klant)}</span>` : ''}`;
  };

  const detailRegel = (r) => {
    const posten = r.regels
      .map((e) => `${datum(e.date)} · ${esc(e.description || e.vendor || '—')}`)
      .join(' · ');
    const status = r.omzetStatus
      ? ` · omzet ${esc(STATUS_LABEL[r.omzetStatus] || r.omzetStatus)}`
      : '';
    const toegezegd = r.omzetVerwacht
      ? ` · ${eur(r.omzetVerwacht)} toegezegd, nog niet gefactureerd — telt niet in de marge`
      : (r.omzetStatus ? '' : ' · nog niets gefactureerd op dit project');
    return `<tr class="ub-detail"><td colspan="5"><span class="ub-sub">${posten}${status}${toegezegd}</span></td></tr>`;
  };

  const rijen = m.rows.map((r) => `<tr class="ub-row">
    <td>${projectCel(r)}</td>
    <td>${esc(r.leveranciers.join(', ') || '—')}</td>
    <td class="num">${eur(r.omzet)}</td>
    <td class="num">${eur(r.kosten)}</td>
    <td class="num ub-marge${neg(r.marge)}">${eur(r.marge)}<span class="ub-pct">${r.omzet > 0 ? pct(r.margePct) : '—'}</span></td>
  </tr>${detailRegel(r)}`).join('');

  const tabel = m.rows.length
    ? `<table class="an-table ub-table">
        <thead><tr>
          <th>Opdracht</th><th>Uitbesteed aan</th>
          <th class="num">Wij rekenden</th><th class="num">Wij betaalden</th><th class="num">Marge</th>
        </tr></thead>
        <tbody>${rijen}</tbody>
        <tfoot><tr class="ub-total">
          <td>Totaal</td><td>${m.rows.length} opdracht${m.rows.length === 1 ? '' : 'en'}</td>
          <td class="num">${eur(m.totals.omzet)}</td>
          <td class="num">${eur(m.totals.kosten)}</td>
          <td class="num ub-marge${neg(m.totals.marge)}">${eur(m.totals.marge)}<span class="ub-pct">${m.totals.omzet > 0 ? pct(m.totals.margePct) : '—'}</span></td>
        </tr></tfoot>
      </table>`
    : `<p class="muted">Nog niets uitbesteed. Een opdracht komt hier te staan zodra er een kostenregel in Supabase staat met <code>category = '${esc(UITBESTEED_CATEGORY)}'</code>, de onderaannemer in <code>vendor</code> en het klantproject in <code>project_id</code>.</p>`;

  const ongekoppeldBlok = m.ongekoppeld.length
    ? `<section class="card an-card">
        <p class="eyebrow">Nog koppelen</p>
        <p class="afs-warn">${m.ongekoppeld.length} uitbestedingsregel${m.ongekoppeld.length === 1 ? '' : 's'} zonder project. Zonder <code>project_id</code> valt er geen marge op te rekenen; deze tellen niet mee in de totalen hierboven.</p>
        <table class="an-table"><thead><tr><th>Datum</th><th>Leverancier</th><th>Omschrijving</th><th class="num">Betaald ex btw</th></tr></thead>
        <tbody>${m.ongekoppeld.map((e) => `<tr>
          <td>${datum(e.date)}</td><td>${esc(e.vendor || '—')}</td><td>${esc(e.description || '')}</td>
          <td class="num">${eur(Number(e.amount || 0) - Number(e.vat_amount || 0))}</td>
        </tr>`).join('')}</tbody></table>
      </section>`
    : '';

  return `<div class="page an-page ub-page">
    <header class="page-head">
      <h1>Uitbesteding</h1>
      <p>Opdrachten die wij hebben binnengehaald en door een ander laten uitvoeren. Wat wij de klant rekenden tegen wat wij de onderaannemer betaalden. Alle bedragen ex btw.</p>
    </header>

    <section class="card an-card">
      <p class="eyebrow">Over alle uitbestede opdrachten</p>
      <div class="an-marge-duo ub-tiles">
        ${tegel('Doorbelast', m.totals.omzet, m.totals.omzetVerwacht ? `gefactureerd of ontvangen; ${fmtEuroCent.format(m.totals.omzetVerwacht)} nog toegezegd` : 'wat wij de klant rekenden')}
        ${tegel('Ingekocht', m.totals.kosten, 'wat wij de onderaannemer betaalden', ' an-marge-tile--soft')}
        ${tegel('Marge', m.totals.marge, 'wat wij overhielden')}
        ${tegel('Marge %', m.totals.omzet > 0 ? pct(m.totals.margePct) : '—', 'van de doorbelaste omzet', ' an-marge-tile--soft', m.totals.marge)}
      </div>
    </section>

    <section class="card an-card">
      <p class="eyebrow">Per opdracht</p>
      <p class="muted">Doorbelast is wat op het project gefactureerd of ontvangen is; toegezegd werk dat nog niet gefactureerd is telt niet mee in de marge en staat onder de regel vermeld. Inkoop is elke kostenregel in de categorie <code>${esc(UITBESTEED_CATEGORY)}</code> op dat project, ex btw; een maandelijkse prognoseregel telt niet mee.</p>
      ${tabel}
    </section>

    ${ongekoppeldBlok}
  </div>`;
}
