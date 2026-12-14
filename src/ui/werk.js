// Werk & omzet (#/werk): de uren uit de agenda naast de omzet op factuurdatum,
// per week of maand, tot drie maanden vooruit. Rekenregels in src/werk-model.js
// (getest in scripts/test-werk.mjs); hier alleen weergave. app.js levert
// nav-item, route en de events van de vraaglijst.

import { werkModel, SOORTEN, SOORT_LABEL, PERSONEN } from '../werk-model.js';

const fmtEuro = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmtUur = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
const MAANDEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

function labelVan(key, periode) {
  if (periode === 'maand') {
    const [y, m] = key.split('-');
    return `${MAANDEN[Number(m) - 1]}${m === '01' ? ` '${y.slice(2)}` : ''}`;
  }
  const [, m, d] = key.split('-');
  return `${Number(d)} ${MAANDEN[Number(m) - 1]}`;
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// Gestapelde staven (uren per soort) met de omzet als lijn op een tweede as.
function werkOmzetChart(reeks, periode) {
  if (!reeks.length) return '<p class="muted">Geen periodes.</p>';
  const W = 1120;
  const H = 300;
  const pad = { top: 16, right: 64, bottom: 34, left: 48 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;
  const maxU = niceMax(Math.max(...reeks.map((r) => r.uren), 1));
  const maxE = niceMax(Math.max(...reeks.map((r) => r.omzet + r.verwacht), 1));
  const slot = iw / reeks.length;
  const bw = Math.max(3, Math.min(28, slot * 0.62));
  const x = (i) => pad.left + slot * i + slot / 2;
  const yU = (v) => pad.top + ih - (v / maxU) * ih;
  const yE = (v) => pad.top + ih - (v / maxE) * ih;

  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = pad.top + ih - t * ih;
    return `<line class="chart-grid" x1="${pad.left}" x2="${W - pad.right}" y1="${y}" y2="${y}"/>
      <text class="chart-label" x="${pad.left - 8}" y="${y + 4}" text-anchor="end">${fmtUur.format(maxU * t)} u</text>
      <text class="chart-label" x="${W - pad.right + 8}" y="${y + 4}" text-anchor="start">${fmtEuro.format(maxE * t)}</text>`;
  }).join('');

  const eersteToekomst = reeks.findIndex((r) => r.toekomst);
  const nu = eersteToekomst > 0
    ? `<line x1="${pad.left + slot * eersteToekomst}" x2="${pad.left + slot * eersteToekomst}" y1="${pad.top}" y2="${pad.top + ih}" stroke="rgba(155,111,207,.5)" stroke-dasharray="3 4"/>
       <text class="chart-label" x="${pad.left + slot * eersteToekomst + 4}" y="${pad.top + 10}">gepland</text>`
    : '';

  const staven = reeks.map((r, i) => {
    let y = pad.top + ih;
    const tip = `${labelVan(r.key, periode)}: ${fmtUur.format(r.uren)} uur, omzet ${fmtEuro.format(r.omzet)}${r.verwacht ? `, toegezegd ${fmtEuro.format(r.verwacht)}` : ''}`;
    const delen = SOORTEN.map((s) => {
      const v = r.perSoort[s.value] || 0;
      if (!v) return '';
      const h = (v / maxU) * ih;
      y -= h;
      return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" style="fill:${s.color};opacity:${r.toekomst ? 0.55 : 1}"><title>${tip} · ${s.label} ${fmtUur.format(v)} u</title></rect>`;
    }).join('');
    return delen;
  }).join('');

  // Omzet als steeltje met stip per periode, niet als doorlopende lijn: omzet
  // komt in losse facturen binnen, een lijn ertussen suggereert een verloop.
  const steel = (r, i) => {
    const xs = (x(i) + bw / 2 + 4).toFixed(1);
    const delen = [];
    if (r.omzet) delen.push(`<line x1="${xs}" x2="${xs}" y1="${yE(0)}" y2="${yE(r.omzet).toFixed(1)}" stroke="#2f9e6b" stroke-width="2"/><circle cx="${xs}" cy="${yE(r.omzet).toFixed(1)}" r="4" style="fill:#2f9e6b"><title>${labelVan(r.key, periode)}: omzet ${fmtEuro.format(r.omzet)}</title></circle>`);
    if (r.verwacht) delen.push(`<line x1="${xs}" x2="${xs}" y1="${yE(r.omzet)}" y2="${yE(r.omzet + r.verwacht).toFixed(1)}" stroke="#2f9e6b" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="${xs}" cy="${yE(r.omzet + r.verwacht).toFixed(1)}" r="4" style="fill:none;stroke:#2f9e6b;stroke-width:1.5"><title>${labelVan(r.key, periode)}: toegezegd ${fmtEuro.format(r.verwacht)}</title></circle>`);
    return delen.join('');
  };
  const punten = reeks.map(steel).join('');

  const elke = Math.ceil(reeks.length / 18);
  const labels = reeks.map((r, i) => (i % elke === 0
    ? `<text class="chart-label" x="${x(i).toFixed(1)}" y="${H - 10}" text-anchor="middle">${labelVan(r.key, periode)}</text>`
    : '')).join('');

  return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg werk-chart" role="img" aria-label="Uren werk per ${periode} naast omzet op factuurdatum">
    ${grid}${nu}${staven}${punten}${labels}
  </svg>`;
}

function legenda() {
  return `<div class="chart-legend">
    ${SOORTEN.map((s) => `<span><i class="legend-dot" style="background:${s.color}"></i>${s.label}</span>`).join('')}
    <span><i class="legend-dot" style="background:#2f9e6b"></i>Omzet op factuurdatum (gefactureerd + ontvangen)</span>
    <span><i class="legend-dot" style="background:transparent;border:1.5px solid #2f9e6b"></i>Toegezegd, nog niet gefactureerd</span>
  </div>`;
}

export function renderWerk(db, { escapeHtml, periode = 'maand', persoon = 'Iedereen', vandaag } = {}) {
  const esc = (s) => escapeHtml(String(s ?? ''));
  const datum = (d) => (d ? esc(String(d).slice(0, 10).split('-').reverse().join('-')) : '');
  const tijd = (s) => String(s || '').slice(11, 16);

  if (db.workSessionsError) {
    return `<div class="page an-page"><header class="page-head"><h1>Werk &amp; omzet</h1></header>
      <section class="card an-card"><p class="afs-warn">De tabel <code>work_sessions</code> kon niet geladen worden: ${esc(db.workSessionsError)}. Draai eerst <code>docs/sql/2026-12-14-werk-sessies.sql</code> in Supabase.</p></section></div>`;
  }

  // Per maand: het hele jaar. Per week: het laatste halfjaar, anders worden de
  // staven te smal om te lezen.
  const nu = vandaag || new Date().toISOString().slice(0, 10);
  const van = periode === 'week'
    ? new Date(Date.parse(`${nu}T00:00:00Z`) - 26 * 7 * 864e5).toISOString().slice(0, 10)
    : '2026-01-01';
  const m = werkModel(db, { periode, persoon, van, vandaag: nu });
  const projectsById = Object.fromEntries((db.projects || []).map((p) => [p.id, p]));
  const customersById = Object.fromEntries((db.customers || []).map((c) => [c.id, c]));

  const knop = (actie, waarde, huidig, label) => `<button type="button" class="button ${waarde === huidig ? 'primary' : 'ghost'} small" data-action="${actie}" data-value="${esc(waarde)}">${esc(label)}</button>`;
  const schakel = `<div class="werk-schakel">
    ${knop('werk-periode', 'week', periode, 'Per week')}${knop('werk-periode', 'maand', periode, 'Per maand')}
    <span class="werk-sep"></span>
    ${['Iedereen', ...PERSONEN].map((p) => knop('werk-persoon', p, persoon, p)).join('')}
  </div>`;

  // Opdrachten om uit te kiezen, gegroepeerd per klant; lopend werk bovenaan.
  const projectKeuze = (s) => {
    const opties = [...(db.customers || [])]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => {
        const ps = (db.projects || []).filter((p) => p.customer_id === c.id && p.pipeline_status !== 'verloren');
        const items = [`<option value="klant:${esc(c.id)}" ${!s.project_id && s.customer_id === c.id ? 'selected' : ''}>${esc(c.name)} (geen specifieke opdracht)</option>`]
          .concat(ps.map((p) => `<option value="project:${esc(p.id)}" ${s.project_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`));
        return `<optgroup label="${esc(c.name)}">${items.join('')}</optgroup>`;
      }).join('');
    return `<select data-role="werk-project" data-id="${esc(s.id)}"><option value="">Kies opdracht…</option>${opties}</select>`;
  };
  const soortKeuze = (s) => `<select data-role="werk-soort" data-id="${esc(s.id)}">${SOORTEN.map((k) => `<option value="${k.value}" ${s.kind === k.value ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select>`;

  const sessieRij = (s) => {
    const klant = s.customer_id ? customersById[s.customer_id]?.name : '';
    const via = { titel: 'herkend aan de titel', domein: 'herkend aan het maildomein', eerder: 'zelfde titel als eerder' }[s.matched_by] || '';
    return `<tr data-id="${esc(s.id)}">
      <td>${datum(s.start_at)}<br /><span class="ub-sub">${tijd(s.start_at)}–${tijd(s.end_at)} · ${esc(s.person)}</span></td>
      <td><strong>${esc(s.title || '(geen titel)')}</strong>${s.attendee_domains?.length ? `<br /><span class="ub-sub">${esc(s.attendee_domains.join(', '))}</span>` : ''}${klant ? `<br /><span class="ub-sub">${esc(klant)}${via ? ` · ${esc(via)}` : ''}</span>` : ''}</td>
      <td>${projectKeuze(s)}</td>
      <td>${soortKeuze(s)}</td>
      <td class="werk-knoppen">
        <button type="button" class="button primary small" data-action="werk-koppel" data-id="${esc(s.id)}">${s.customer_id ? 'Klopt' : 'Koppel'}</button>
        <button type="button" class="button ghost small" data-action="werk-negeer" data-id="${esc(s.id)}">Geen klantwerk</button>
      </td>
    </tr>`;
  };
  const sessieTabel = (lijst) => `<table class="an-table werk-vraag"><thead><tr><th>Wanneer</th><th>Agenda-item</th><th>Opdracht</th><th>Soort</th><th></th></tr></thead>
    <tbody>${lijst.map(sessieRij).join('')}</tbody></table>`;

  const opdrachtRijen = m.opdrachten.map((o) => `<tr>
    <td><a href="#/projecten/${esc(o.projectId)}"><strong>${esc(o.project?.name || o.projectId)}</strong></a><br /><span class="ub-sub">${esc(o.customer?.name || '')}</span></td>
    <td>${datum(o.eerste)}${o.laatste !== o.eerste ? ` – ${datum(o.laatste)}` : ''}</td>
    <td class="num">${fmtUur.format(o.uren)} u<br /><span class="ub-sub">${fmtUur.format(o.urenLevering)} u levering</span></td>
    <td class="num">${fmtEuro.format(o.omzet)}${o.verwacht ? `<br /><span class="ub-sub">+ ${fmtEuro.format(o.verwacht)} toegezegd</span>` : ''}</td>
    <td class="num">${o.perUur ? fmtEuro.format(o.perUur) : '—'}</td>
    <td class="werk-fact">${o.teFactureren ? `<span class="badge badge-warning">${fmtUur.format(o.urenNaFactuur)} u geleverd na ${o.laatsteFactuur ? `factuur ${datum(o.laatsteFactuur)}` : 'start, nog geen factuur'}</span>` : (o.laatsteFactuur ? `<span class="ub-sub">laatste factuur ${datum(o.laatsteFactuur)}</span>` : '<span class="ub-sub">nog niets geleverd</span>')}</td>
  </tr>`).join('');

  const leeg = !(db.workSessions || []).length;

  return `<div class="page an-page werk-page">
    <header class="page-head">
      <h1>Werk &amp; omzet</h1>
      <p>Wanneer we leveren, uit de agenda van totmorgen@ en die van Karin, naast de omzet op factuurdatum. Zo zie je waar de piek in het werk zit, en dat de omzet daar achteraan komt.</p>
    </header>

    ${leeg ? `<section class="card an-card"><p class="afs-warn">Nog geen agenda ingelezen. Vraag Claude: "lees de agenda in voor het dashboard".</p></section>` : ''}

    <section class="card an-card">
      <div class="werk-kop"><p class="eyebrow">Uren per ${periode} tegenover omzet</p>${schakel}</div>
      <div class="an-marge-duo ub-tiles">
        <div class="an-marge-tile"><span class="an-marge-label">Uren tot nu</span><span class="an-marge-val">${fmtUur.format(m.totals.urenTotNu)} u</span><span class="an-marge-sub">gekoppeld klantwerk sinds ${datum(van)}</span></div>
        <div class="an-marge-tile an-marge-tile--soft"><span class="an-marge-label">Gepland</span><span class="an-marge-val">${fmtUur.format(m.totals.urenGepland)} u</span><span class="an-marge-sub">komende 13 weken in de agenda</span></div>
        <div class="an-marge-tile"><span class="an-marge-label">Omzet tot nu</span><span class="an-marge-val">${fmtEuro.format(m.totals.omzetTotNu)}</span><span class="an-marge-sub">gefactureerd + ontvangen</span></div>
        <div class="an-marge-tile an-marge-tile--soft"><span class="an-marge-label">Nog te factureren</span><span class="an-marge-val">${m.totals.teFactureren}</span><span class="an-marge-sub">opdrachten met levering na de laatste factuur</span></div>
      </div>
      ${werkOmzetChart(m.reeks, periode)}
      ${legenda()}
      <p class="muted">Alleen agenda-items die aan een klant gekoppeld zijn tellen mee. Overlappende blokken van dezelfde persoon tellen één keer. Lichtere staven zijn gepland werk.</p>
    </section>

    ${m.teKoppelen.length ? `<section class="card an-card">
      <p class="eyebrow">Te koppelen (${m.teKoppelen.length})</p>
      <p class="muted">Deze agenda-items herkende het dashboard niet. Kies de opdracht, of zeg dat het geen klantwerk is. Je antwoord geldt ook voor andere items met dezelfde titel, nu en later.</p>
      ${sessieTabel(m.teKoppelen)}
    </section>` : ''}

    <section class="card an-card">
      <p class="eyebrow">Per opdracht</p>
      <p class="muted">Uren uit de agenda tegenover wat er op de opdracht gefactureerd of ontvangen is. Een opdracht met levering na de laatste factuur krijgt een markering.</p>
      ${m.opdrachten.length ? `<table class="an-table"><thead><tr><th>Opdracht</th><th>Periode</th><th class="num">Uren</th><th class="num">Omzet</th><th class="num">Per uur</th><th class="werk-fact">Factureren</th></tr></thead><tbody>${opdrachtRijen}</tbody></table>` : '<p class="muted">Nog geen werk aan een opdracht gekoppeld.</p>'}
    </section>

    ${m.nogBevestigen.length ? `<section class="card an-card">
      <details>
        <summary class="eyebrow">Automatisch gekoppeld, nog niet bevestigd (${m.nogBevestigen.length})</summary>
        <p class="muted">Deze tellen al mee. Klopt een koppeling niet, kies dan de juiste opdracht.</p>
        ${sessieTabel(m.nogBevestigen)}
      </details>
    </section>` : ''}
  </div>`;
}
