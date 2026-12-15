// Doelen 2027: portefeuilles, eigenaren, KPI's per kwartaal en de doorrekening
// van omzet en capaciteit, zoals vastgesteld op de strategiedag van 4-12-2026.
//
// Bron is het Claude Doc "Portefeuilles 2027: invul-opzet" (DOC_URL). Dit is een
// statische spiegel: pas eerst het doc aan en neem de wijziging dan hier over.
// Geen rekenlogica; alleen render. Uitzondering: de actiepunten bovenaan zijn
// gewone taken uit Supabase (tabel tasks) zonder project_id, met de portefeuille
// in tasks.portfolio (zonder portefeuille staan ze alleen op Taken). Die zijn wel af te vinken en toe te voegen.

export const DOC_URL = 'https://claude.ai/artifact/3UzM7uEY4RoRgMuzBCNdQY';

const LEEG = '…';

export const PORTEFEUILLES = [
  { domein: 'Bedrijfsvoering', naam: 'Financiën', eigenaar: 'Harmen', meedenker: '', informeren: 'Karin, per kwartaal',
    doel: 'Op elke kwartaaldag liggen de cijfers klaar. Iedereen heeft zijn declaraties ingevoerd; anders zijn het halve cijfers.' },
  { domein: 'Bedrijfsvoering', naam: 'HR en team', eigenaar: 'Karin', meedenker: '', informeren: '',
    doel: 'Per aanbodportefeuille minstens twee vaste externen, zodat we kunnen terugvallen.' },
  { domein: 'Bedrijfsvoering', naam: 'Juridisch en compliance', eigenaar: 'Harmen', meedenker: '', informeren: '',
    doel: 'Geen doel voor 2027. Overeenkomsten en verwerkersovereenkomsten regelen als een klant erom vraagt, zoals bij Maak en Pharma Partners.' },
  { domein: 'Markt en klanten', naam: 'Relatiemanagement en CRM', eigenaar: 'Karin', meedenker: '', informeren: '',
    doel: 'De kansenscan is de vaste stap met elke klant. Iedereen die een scan deed, krijgt elk kwartaal een update over wat er nu kan.' },
  { domein: 'Markt en klanten', naam: 'Sales en acquisitie', eigenaar: 'Samen', meedenker: '', informeren: '',
    doel: 'Nieuwe klanten via keynote, training of AI-middag naar de kansenscan. Dit doen we samen, gekoppeld aan relatiemanagement.' },
  { domein: 'Markt en klanten', naam: 'Marketing en communicatie', eigenaar: 'Karin', meedenker: 'Harmen', informeren: '',
    doel: 'LinkedIn, website, nieuwsbrief, blogs, cases, boek, podcast en AI-middag. De eigenaar bewaakt dat wat we beloven ook gebeurt.' },
  { domein: 'Aanbod', naam: 'Academy', eigenaar: 'Samen', meedenker: '', informeren: '',
    doel: 'Een samenhangend aanbod van trainingen, driekwart gegeven door externe trainers.' },
  { domein: 'Aanbod', naam: 'Inspire', eigenaar: 'Samen', meedenker: '', informeren: '',
    doel: 'Keynotes: één per maand, zonder salespitch, waarna mensen een dag later bellen.' },
  { domein: 'Aanbod', naam: 'Adopt', eigenaar: 'Karin', meedenker: '', informeren: '',
    doel: 'Drie grote adoptietrajecten zoals Pharma Partners en Tilburg, plus kleinere die uit de scans komen.' },
  { domein: 'Aanbod', naam: 'Build', eigenaar: 'Harmen', meedenker: '', informeren: '',
    doel: 'Vijf oplossingen laten bouwen. De eigenaar denkt ook na over de architectuur van CRM, facturering en dashboard.' },
  { domein: 'Aanbod', naam: 'Leergang procesdenken', eigenaar: 'Karin', meedenker: '', informeren: '',
    doel: 'In Q1 het programma opzetten, in Q2 de eerste groep. Na 2027 opschalen naar twee leergangen per jaar.' },
  { domein: 'Aanbod', naam: 'Innovatie', eigenaar: 'Harmen', meedenker: '', informeren: '',
    doel: 'Geen eigen KPI in 2027. Inzichten delen loopt via marketing, betaalde updates via terugkerende omzet bij financiën.' },
];

// [portefeuille, KPI, jaardoel, Q1, Q2, Q3, Q4]
export const KPIS = [
  ['Financiën', 'Omzet (euro, nu 51.000 over 12 maanden)', '100.000 (in 2028: 200.000)', LEEG, LEEG, LEEG, LEEG],
  ['Financiën', 'Terugkerende omzet als deel van de omzet (nu 1.000 euro per jaar)', '10% van de omzet', LEEG, LEEG, LEEG, LEEG],
  ['Financiën', 'Omzet die niet door onszelf is gemaakt (%)', '25%', LEEG, LEEG, LEEG, LEEG],
  ['HR en team', 'Externen per aanbodportefeuille met minstens twee uitgevoerde opdrachten', '2 per portefeuille', LEEG, LEEG, LEEG, LEEG],
  ['Relatiemanagement en CRM', 'Kansenscans uitgevoerd (nu 1)', '60 (5 per maand)', '15 scans. Nieuwe naam voor de scan, scan online', '15', '15', '15'],
  ['Relatiemanagement en CRM', 'Scans die doorlopen naar vervolg (%)', '33%', '33%', '33%', '33%', '33%'],
  ['Relatiemanagement en CRM', 'Oud-klanten en netwerk gebeld (nu 0)', '80%', 'Erik, Gielke, Alice, Hanneke bij Maak gebeld', LEEG, LEEG, LEEG],
  ['Relatiemanagement en CRM', 'Scanklanten met kwartaal-update', '100% van scans met vervolg, 85% van scans zonder vervolg (samen 90%)', 'Eerste update naar Esther (begin maart)', LEEG, LEEG, LEEG],
  ['Sales en acquisitie', 'Klanten met vervolg na een scan', '20 (gemiddeld ongeveer 4.900 euro per klant)', '5', '5', '5', '5'],
  ['Sales en acquisitie', 'Deelnemers aan keynote, training of AI-middag die een scan afnemen', '2% (aangeboden aan 100%)', 'Scan bij elke keynote en training aangeboden', LEEG, LEEG, LEEG],
  ['Marketing en communicatie', 'Volgers bedrijfspagina LinkedIn (nu 141)', '1.000', 'Werkwijze voor posts klaar: skill of copywriter', LEEG, LEEG, LEEG],
  ['Marketing en communicatie', 'Inzichten gedeeld (blog of post over wat er in AI gebeurt)', '26 (om de week)', '6', '7', '6', '7'],
  ['Marketing en communicatie', 'Nieuwsbrieven verstuurd', '12 (1 per maand)', '3. Adressen uit trainingen Lindehagen toegevoegd', '3', '3', '3'],
  ['Marketing en communicatie', 'Podcastafleveringen (nu 0)', '20 (om de twee weken)', '5', '5', '5', '5'],
  ['Marketing en communicatie', 'Boeken weggegeven als relatiegeschenk', '200', '150', '50', '0, daarna te bestellen', '0'],
  ['Marketing en communicatie', 'AI-middagen gehouden', '4', '1, staat gepland', '1', '1', '1'],
  ['Academy', 'Trainingen gegeven', '16', '4', '4', '4', '4'],
  ['Academy', 'Trainingen door externe trainers', '75% (12)', 'Eerste training uitbesteed', LEEG, LEEG, LEEG],
  ['Inspire', 'Keynotes gegeven', '12 (6 Harmen, 6 Karin)', '3. Coaching met Fleur of Linda, één vaste keynote', '3', '3', '3'],
  ['Adopt', 'Grote adoptietrajecten', '3 (2 in Tilburg al gepland)', LEEG, LEEG, LEEG, LEEG],
  ['Build', 'Oplossingen laten bouwen', '5', '1', '1', '1', '2'],
  ['Leergang procesdenken', 'Deelnemers', '6', 'Programma opgezet', 'Eerste groep gestart', LEEG, LEEG],
];

// [product, volume, prijs per stuk, omzet]
export const OMZET = [
  ['Grote adoptietrajecten', '3 (2 in Tilburg al gepland)', 'Aanname: 12.000 (Pharma Partners was 16.250)', 36000],
  ['Kansenscans', '60 (5 per maand), bij 33% conversie 20 vervolgen', '595, min 195 verrekend bij 20 vervolgen', 31800],
  ['Trainingen', '16 (12 extern)', '995 per dagdeel', 15920],
  ['Leergang procesdenken', '6 deelnemers', 'Aanname: 1.995 (prijs AI Accelerator)', 11970],
  ['Bouwopdrachten', '5', 'Aanname: 4.000 (SoloSolis 6.184, Zjoske 2.222)', 20000],
  ['AI-middagen', '4 × 8 deelnemers', '249', 7968],
  ['Keynotes', '12', '495 (minimum, borrelkeynote)', 5940],
];

// [activiteit, volume, dagdelen per stuk, dagdelen]
export const CAPACITEIT = [
  ['Grote adoptietrajecten', '3', '25 (Pharma Partners was ongeveer 108 uur)', 75],
  ['Kansenscans', '60', '1 (uit het gesprek)', 60],
  ['Marketing: nieuwsbrief, inzichten, LinkedIn', '12 + 26 + 52', '0,5 + 0,25 + 0,125 (met AI-skill)', 19],
  ['Intake en offerte per scan', '60', '0,5', 30],
  ['Bedrijfsvoering: kwartaaldagen, weekoverleg, financiën', '', '', 30],
  ['Podcast', '20', '1 (uit het gesprek)', 20],
  ['Keynotes', '12', '1,5', 18],
  ['Kwartaal-updates aan scanklanten', 'ongeveer 54 klanten × 4', '15 minuten', 14],
  ['Eigen trainingen, met voorbereiding', '4', '1,5', 6],
  ['Leergang: opzetten en sessies', '6 deelnemers', '', 12],
  ['AI-middagen', '4', '2', 8],
  ['Oud-klanten en netwerk bellen', 'ongeveer 30', '0,25', 8],
  ['Regie op bouwopdrachten', '5', '2', 10],
];

export const BESCHIKBAAR = [
  ['Beschikbaar bij 2 dagen per week, 44 weken, met z\'n tweeën', 352],
  ['Beschikbaar bij 1,5 dag per week', 264],
];

const fmtGetal = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });

export function doelenTotalen() {
  const omzet = OMZET.reduce((s, r) => s + r[3], 0);
  const dagdelen = CAPACITEIT.reduce((s, r) => s + r[3], 0);
  return { omzet, dagdelen };
}

// Actiepunten bij de doelen: interne taken (zonder klantproject, geen lijst)
// die aan een portefeuille hangen. Losse interne todo's zonder portefeuille
// (bv. via de Teams-bot of de skill morgen-todo) horen alleen op de Taken-tab.
// Open eerst, op deadline (zonder deadline achteraan), daarna op aanmaakdatum.
export function isActiepunt(t) {
  return !t.project_id && !t.lijst && !!t.portfolio;
}
export function actiepunten(db) {
  const intern = (db?.tasks || []).filter(isActiepunt);
  const open = intern.filter((t) => t.status !== 'done').sort((a, b) =>
    (a.due_date || '9999').localeCompare(b.due_date || '9999')
    || (a.created_at || '').localeCompare(b.created_at || ''));
  const klaar = intern.filter((t) => t.status === 'done')
    .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))
    .slice(0, 10);
  return { open, klaar };
}

// Filter per persoon voor het weekoverleg. Een gedeeld actiepunt
// ("Harmen & Karin") staat bij allebei.
export const ACTIEPUNT_FILTERS = ['Iedereen', 'Harmen', 'Karin'];
export function voorPersoon(taak, wie) {
  if (!wie || wie === 'Iedereen') return true;
  return String(taak.owner || '').split('&').map((s) => s.trim()).includes(wie);
}

function renderActiepunten(db, { esc, fmtDate, dueLabel, wie = 'Iedereen' }) {
  const alle = actiepunten(db);
  const open = alle.open.filter((t) => voorPersoon(t, wie));
  const klaar = alle.klaar.filter((t) => voorPersoon(t, wie));
  const filterKnoppen = ACTIEPUNT_FILTERS.map((f) => {
    const n = alle.open.filter((t) => voorPersoon(t, f)).length;
    return `<button type="button" class="doelen-filter${f === wie ? ' is-active' : ''}" data-action="actiepunt-filter" data-wie="${esc(f)}">${esc(f)} <span>${n}</span></button>`;
  }).join('');
  const deadline = (t) => {
    if (!t.due_date) return '<span class="muted">—</span>';
    const label = dueLabel ? dueLabel(t.due_date) : t.due_date;
    const telaat = t.due_date < new Date().toISOString().slice(0, 10);
    return `<span class="${telaat ? 'doelen-telaat' : ''}">${esc(label)}</span>`;
  };
  const rij = (t, done) => `<tr class="row-clickable" data-action="edit-task" data-task-id="${esc(t.id)}" title="Klik om te bewerken">
    <td><input type="checkbox" data-action="toggle-task" data-task-id="${esc(t.id)}" ${done ? 'checked' : ''} /></td>
    <td>${done ? `<span class="doelen-klaar">${esc(t.title)}</span>` : `<strong>${esc(t.title)}</strong>`}</td>
    <td>${esc(t.portfolio || '—')}</td>
    <td>${esc(t.owner || '—')}</td>
    <td>${done ? `<span class="muted">${esc(t.completed_at && fmtDate ? fmtDate(t.completed_at) : '')}</span>` : deadline(t)}</td>
  </tr>`;
  return `<section class="card an-card">
      <div class="doelen-kop">
        <p class="eyebrow">Actiepunten · ${open.length} open${wie !== 'Iedereen' ? ` voor ${esc(wie)}` : ''}</p>
        <div class="doelen-acties">
          <div class="doelen-filters" role="group" aria-label="Filter per persoon">${filterKnoppen}</div>
          <button type="button" class="button primary" data-action="add-actiepunt">+ Actiepunt</button>
        </div>
      </div>
      <p class="muted">Voor het weekoverleg. Vink af wat klaar is, klik op een regel om eigenaar, deadline of portefeuille aan te passen. Ze staan ook op de Taken-tab.</p>
      <table class="an-table"><thead><tr>
        <th></th><th>Actiepunt</th><th>Portefeuille</th><th>Wie</th><th>Deadline</th>
      </tr></thead><tbody>${open.length ? open.map((t) => rij(t, false)).join('') : '<tr><td colspan="5" class="muted">Geen open actiepunten.</td></tr>'}</tbody></table>
      ${klaar.length ? `<details class="doelen-afgerond"><summary>Afgerond (${klaar.length})</summary>
        <table class="an-table"><tbody>${klaar.map((t) => rij(t, true)).join('')}</tbody></table>
      </details>` : ''}
    </section>`;
}

export function renderDoelen(db, { escapeHtml, fmtDate, dueLabel, wie } = {}) {
  const esc = (s) => escapeHtml(String(s ?? ''));
  const { omzet, dagdelen } = doelenTotalen();

  const portRijen = PORTEFEUILLES.map((p) => `<tr>
    <td>${esc(p.domein)}</td>
    <td><strong>${esc(p.naam)}</strong></td>
    <td>${esc(p.doel)}</td>
    <td>${esc(p.eigenaar)}</td>
    <td>${esc(p.meedenker || LEEG)}</td>
    <td>${esc(p.informeren || LEEG)}</td>
  </tr>`).join('');

  const kpiRijen = KPIS.map(([port, kpi, jaar, ...q]) => `<tr>
    <td>${esc(port)}</td>
    <td>${esc(kpi)}</td>
    <td><strong>${esc(jaar)}</strong></td>
    ${q.map((v) => `<td>${esc(v)}</td>`).join('')}
  </tr>`).join('');

  const omzetRijen = OMZET.map(([p, v, prijs, o]) => `<tr>
    <td>${esc(p)}</td><td>${esc(v)}</td><td>${esc(prijs)}</td><td class="num">${fmtGetal.format(o)}</td>
  </tr>`).join('');

  const capRijen = CAPACITEIT.map(([a, v, per, d]) => `<tr>
    <td>${esc(a)}</td><td>${esc(v)}</td><td>${esc(per)}</td><td class="num">${d}</td>
  </tr>`).join('');

  const beschikbaarRijen = BESCHIKBAAR.map(([label, d]) => `<tr class="ub-total">
    <td colspan="3">${esc(label)}</td><td class="num">${d}</td>
  </tr>`).join('');

  return `<div class="page an-page doelen-page">
    <header class="page-head">
      <h1>Doelen 2027</h1>
      <p>Portefeuilles, eigenaren en KPI's per kwartaal, vastgesteld op de strategiedag van 4 december 2026. De eigenaar stuurt op de KPI, maar hoeft niet alles zelf uit te voeren. Bron: <a href="${esc(DOC_URL)}" target="_blank" rel="noopener">Portefeuilles 2027 (Claude Doc)</a>.</p>
    </header>

    ${renderActiepunten(db, { esc, fmtDate, dueLabel, wie })}

    <section class="card an-card">
      <p class="eyebrow">In het kort</p>
      <div class="an-marge-duo ub-tiles">
        <div class="an-marge-tile"><span class="an-marge-label">Omzetdoel</span><span class="an-marge-val">100.000</span><span class="an-marge-sub">in 2028: 200.000</span></div>
        <div class="an-marge-tile an-marge-tile--soft"><span class="an-marge-label">Doorgerekend</span><span class="an-marge-val">${fmtGetal.format(omzet)}</span><span class="an-marge-sub">euro, met scans meegeteld</span></div>
        <div class="an-marge-tile"><span class="an-marge-label">Dagdelen nodig</span><span class="an-marge-val">${dagdelen}</span><span class="an-marge-sub">past bij 2 dagen per week (352), niet bij 1,5 (264)</span></div>
        <div class="an-marge-tile an-marge-tile--soft"><span class="an-marge-label">Kansenscans</span><span class="an-marge-val">60</span><span class="an-marge-sub">bij 33% conversie 20 klanten met vervolg</span></div>
      </div>
    </section>

    <section class="card an-card">
      <p class="eyebrow">Portefeuilles</p>
      <table class="an-table"><thead><tr>
        <th>Domein</th><th>Portefeuille</th><th>Doel</th><th>Eigenaar</th><th>Meedenker</th><th>Informeren</th>
      </tr></thead><tbody>${portRijen}</tbody></table>
    </section>

    <section class="card an-card">
      <p class="eyebrow">KPI's en doelen 2027</p>
      <table class="an-table"><thead><tr>
        <th>Portefeuille</th><th>KPI</th><th>Jaardoel 2027</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th>
      </tr></thead><tbody>${kpiRijen}</tbody></table>
    </section>

    <section class="card an-card">
      <p class="eyebrow">Doorrekening: omzet</p>
      <table class="an-table"><thead><tr>
        <th>Product</th><th>Volume 2027</th><th>Prijs per stuk (euro)</th><th class="num">Omzet (euro)</th>
      </tr></thead><tbody>${omzetRijen}</tbody>
      <tfoot><tr class="ub-total"><td colspan="3">Totaal</td><td class="num">${fmtGetal.format(omzet)}</td></tr></tfoot></table>
      <p class="muted">Van de omzet maken anderen 12 trainingen en de 5 bouwopdrachten: 31.940 euro, ongeveer 25%. Terugkerende omzet (doel 10%) zit nog niet in de doorrekening, want het product daarvoor is nog niet bekend.</p>
    </section>

    <section class="card an-card">
      <p class="eyebrow">Doorrekening: capaciteit</p>
      <table class="an-table"><thead><tr>
        <th>Activiteit</th><th>Volume</th><th>Dagdelen per stuk (aanname)</th><th class="num">Dagdelen</th>
      </tr></thead><tbody>${capRijen}</tbody>
      <tfoot><tr class="ub-total"><td colspan="3">Nodig</td><td class="num">${dagdelen}</td></tr>${beschikbaarRijen}</tfoot></table>
    </section>
  </div>`;
}
