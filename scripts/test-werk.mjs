import assert from 'node:assert/strict';
import {
  sessieId, bepaalSoort, isUitgesloten, personenVan, klantUitTitel, klantUitDomein, kiesProject,
  sessiesUitEvent, ontdubbel, effectieveUren, geleerdeKoppelingen, weekStart, periodes, werkModel, normTitle,
} from '../src/werk-model.js';

const customers = [
  { id: 'cus_pp', name: 'PharmaPartners', email_domains: ['pharmapartners.nl'], aliases: ['PP'] },
  { id: 'cus_agri', name: 'AgriFood Capital B.V.', email_domains: ['agrifoodcapital.nl', 'mkbteamnob.nl'], aliases: ['MKB Boost'] },
  { id: 'cus_til', name: 'Gemeente Tilburg', email_domains: ['tilburg.nl'], aliases: [] },
  { id: 'cus_rtl', name: 'RTL (DPG Media)', email_domains: ['rtl.nl'], aliases: ['DPG Media', 'DPG', 'RTL'] },
  { id: 'cus_maek', name: 'MAEK Academie', email_domains: ['maekacademie.nl'], aliases: ['MAEK'] },
  { id: 'cus_lin', name: 'Lindenhaeghe B.V.', email_domains: [], aliases: ['Lindehaeghe'] },
];
const projects = [
  { id: 'prj_pp_agentic', customer_id: 'cus_pp', start_date: '2026-07-10', end_date: '2026-11-06', pipeline_status: 'afgerond' },
  { id: 'prj_pp_claude', customer_id: 'cus_pp', start_date: null, end_date: null, pipeline_status: 'afgerond' },
  { id: 'prj_til_hub', customer_id: 'cus_til', start_date: '2026-10-29', pipeline_status: 'afgerond' },
  { id: 'prj_til_voorlopers', customer_id: 'cus_til', start_date: '2027-01-15', pipeline_status: 'geaccepteerd' },
  { id: 'prj_til_oud', customer_id: 'cus_til', start_date: '2026-03-01', end_date: '2026-03-31', pipeline_status: 'verloren' },
  { id: 'prj_rtl', customer_id: 'cus_rtl', start_date: '2026-07-20', pipeline_status: 'geaccepteerd' },
];
const ev = (o) => ({ id: o.id || 'e1', subject: '', organizer: 'karin@morgenacademy.nl', attendees: [], start: { dateTime: '2026-09-22T13:00:00.0000000' }, end: { dateTime: '2026-09-22T15:00:00.0000000' }, showAs: 'busy', ...o });

// --- Soort werk uit de titel.
assert.equal(bepaalSoort('Vervolgsessie MorgenAcademy: Rol specifieke sessie voor Developers'), 'levering');
assert.equal(bepaalSoort('Harmen: DPG Media cohort 2, Werklab'), 'levering');
assert.equal(bepaalSoort('MKB Boost voorbereiden'), 'voorbereiding', 'voorbereiden wint van Boost');
assert.equal(bepaalSoort('Reistijd MKB Boost + sessie 2'), 'reistijd', 'reistijd wint van sessie');
assert.equal(bepaalSoort('Velo Vital in Tilburg: kennismaking'), 'sales');
assert.equal(bepaalSoort('Check-In Morgen / Pharma'), 'overleg');
assert.equal(bepaalSoort('Werkboek afmaken'), 'voorbereiding');
assert.equal(bepaalSoort('Developers'), 'voorbereiding', 'eigen blok zonder klant = voorbereiding');
assert.equal(bepaalSoort('Linkje meeting', { metKlant: true }), 'overleg');
assert.equal(bepaalSoort('Iets onduidelijks', { metKlant: true }), 'overleg');

// --- Niet importeren: Avans, afgewezen, geannuleerd, hele dag, vrij.
assert.ok(isUitgesloten(ev({ subject: 'Teamoverleg studieadviseurs', attendees: ['km.vantongerlo@avans.nl'], location: 'HF302' })));
assert.ok(isUitgesloten(ev({ subject: 'Training gespreksvoering', attendees: ['km.vantongerlo@avans.nl'], location: 'LD310' })));
assert.ok(isUitgesloten(ev({ subject: 'X', calendarOwnerResponse: 'declined' })));
assert.ok(isUitgesloten(ev({ subject: 'Geweigerd: Afstemmen samenwerking' })));
assert.ok(isUitgesloten(ev({ subject: 'Kerstvakantie', isAllDay: true })));
assert.ok(isUitgesloten(ev({ subject: 'Frontier week', showAs: 'free' })));
assert.ok(!isUitgesloten(ev({ subject: 'MKB Boost + sessie 1', organizer: 'ai@morgencompany.com', attendees: ['km.vantongerlo@avans.nl', 'karinvantongerlo@gmail.com'] })),
  'Karins MKB Boost-blok met haar Avans-adres als deelnemer is wel Morgen-werk');

// --- Wie doet het werk.
assert.deepEqual(personenVan(ev({ subject: 'Harmen: DPG Media cohort 2', organizer: 'harmen@morgenacademy.nl', attendees: ['harmen@morgenacademy.nl', 'totmorgen@morgenacademy.nl'] })), ['Harmen']);
assert.deepEqual(personenVan(ev({ subject: 'Gemeente Tilburg | Karin | AI Hub', organizer: 'totmorgen@morgenacademy.nl', attendees: ['karin@morgenacademy.nl', 'harmen@morgenacademy.nl'] })), ['Karin'], 'naam in de titel wint van de deelnemerslijst');
assert.deepEqual(personenVan(ev({ subject: 'Vervolgsessie Developers', organizer: 'x@pharmapartners.nl', attendees: ['harmen@morgenacademy.nl', 'karin@morgenacademy.nl'] })).sort(), ['Harmen', 'Karin']);
assert.deepEqual(personenVan(ev({ subject: 'Werkboek afmaken', organizer: 'karin@morgenacademy.nl', attendees: [] })), ['Karin']);
assert.deepEqual(personenVan(ev({ subject: 'Programma bespreken', organizer: 'maxim@tilburg.nl', attendees: ['totmorgen@morgenacademy.nl'] })), ['Team']);
assert.deepEqual(personenVan(ev({ subject: 'Procesverbeteraars-call', organizer: 'totmorgen@morgenacademy.nl', attendees: [] }), { owner: 'karin@morgenacademy.nl' }), ['Karin'], 'eigenaar van de agenda als laatste redmiddel');

// --- Klant herkennen.
assert.equal(klantUitTitel('Testers PP', customers), 'cus_pp', 'afkorting als los woord');
assert.equal(klantUitTitel('Happy hour', customers), null, '"pp" binnen een woord telt niet');
assert.equal(klantUitTitel('Karin | Lindehaeghe training', customers), 'cus_lin', 'alias met andere spelling');
assert.equal(klantUitTitel('Lindenhaeghe workshop', customers), 'cus_lin', 'naam zonder B.V.');
assert.equal(klantUitTitel('Harmen: DPG Media cohort 2', customers), 'cus_rtl');
assert.equal(klantUitTitel('Procesverbeteraars-call Tilburg', customers), 'cus_til', 'naam zonder "Gemeente"');
assert.equal(klantUitDomein(ev({ organizer: 'anne@pharmapartners.nl', attendees: ['karin@morgenacademy.nl'] }), customers), 'cus_pp');
assert.equal(klantUitDomein(ev({ organizer: 'guulke@mkbteamnob.nl', attendees: ['j@agrifoodcapital.nl'] }), customers), 'cus_agri');
assert.equal(klantUitDomein(ev({ organizer: 'mail@michiel.pro', attendees: ['karin@morgenacademy.nl'] }), customers), null, 'MichielPro is een kanaal, geen klant');

// --- Opdracht kiezen op datum.
assert.equal(kiesProject('cus_pp', '2026-09-22', projects), 'prj_pp_agentic', 'lopende opdracht op die datum');
assert.equal(kiesProject('cus_til', '2026-11-26', projects), 'prj_til_hub', 'laatst gestarte vóór de datum; verloren telt niet');
assert.equal(kiesProject('cus_til', '2027-02-01', projects), 'prj_til_voorlopers');
assert.equal(kiesProject('cus_til', '2026-01-10', projects), 'prj_til_hub', 'vóór alles: de eerstvolgende');
assert.equal(kiesProject('cus_maek', '2026-09-22', projects), null, 'klant zonder opdracht');

// --- Van agenda-item naar sessies.
{
  const rows = sessiesUitEvent(ev({ id: 'A', subject: 'Vervolgsessie MorgenAcademy: Rol specifieke sessie voor Developers', organizer: 'bjorn@pharmapartners.nl', attendees: ['harmen@morgenacademy.nl', 'karin@morgenacademy.nl'] }), { customers, projects });
  assert.equal(rows.length, 2, 'één rij per uitvoerder');
  assert.deepEqual(rows.map((r) => r.id.split(':')[1]).sort(), ['harmen', 'karin']);
  assert.match(rows[0].id, /^ws_20260922_/);
  const nogmaals = sessiesUitEvent(ev({ id: 'ANDERE-OUTLOOK-ID', subject: 'FW: Vervolgsessie MorgenAcademy: Rol specifieke sessie voor Developers', organizer: 'bjorn@pharmapartners.nl', attendees: ['harmen@morgenacademy.nl', 'karin@morgenacademy.nl'] }), { customers, projects });
  assert.deepEqual(nogmaals.map((r) => r.id).sort(), rows.map((r) => r.id).sort(), 'zelfde item in een andere agenda = zelfde id');
  assert.equal(rows[0].customer_id, 'cus_pp');
  assert.equal(rows[0].project_id, 'prj_pp_agentic');
  assert.equal(rows[0].matched_by, 'domein');
  assert.equal(rows[0].kind, 'levering');
  assert.equal(rows[0].start_at, '2026-09-22T13:00:00');
  assert.equal(rows[0].confirmed, false);
}
{
  const geleerd = geleerdeKoppelingen([
    { title: 'Developers', confirmed: true, customer_id: 'cus_pp', project_id: 'prj_pp_agentic', kind: 'levering' },
    { title: 'Kapper', confirmed: true, ignored: true, kind: 'overleg' },
    { title: 'Niet bevestigd', confirmed: false, customer_id: 'cus_maek' },
  ]);
  const [dev] = sessiesUitEvent(ev({ id: 'B', subject: 'Developers' }), { customers, projects, geleerd });
  assert.equal(dev.customer_id, 'cus_pp', 'eerder bevestigde titel wordt herkend');
  assert.equal(dev.matched_by, 'eerder');
  assert.equal(dev.kind, 'levering');
  const [kap] = sessiesUitEvent(ev({ id: 'C', subject: 'Kapper' }), { customers, projects, geleerd });
  assert.equal(kap.ignored, true, 'eerder genegeerde titel blijft genegeerd');
  assert.equal(geleerd.has(normTitle('Niet bevestigd')), false);
}
{
  const [r] = sessiesUitEvent(ev({ id: 'D', subject: 'Linkje meeting', attendees: ['hi@by-eric.nl'] }), { customers, projects });
  assert.equal(r.customer_id, null, 'onbekende klant: op de vraaglijst');
  assert.equal(r.kind, 'overleg');
}

assert.notEqual(sessieId('2026-12-01T09:00:00', '2026-12-01T10:00:00', 'A', 'Karin'), sessieId('2026-12-01T09:00:00', '2026-12-01T10:00:00', 'B', 'Karin'));

// --- Dubbelingen tussen totmorgen@ en Karins agenda.
{
  const a = { id: 'x1:karin', person: 'Karin', start_at: '2026-12-01T09:30:00', end_at: '2026-12-01T15:30:00', title: 'Karin | Lindehaeghe training', customer_id: 'cus_lin' };
  const b = { ...a, id: 'x2:karin' };
  const c = { ...a, id: 'x3:harmen', person: 'Harmen' };
  assert.equal(ontdubbel([a, b, c]).length, 2);
}

// --- Uren: overlap telt één keer, de levering krijgt de uren.
{
  const s = [
    { id: 'blok', person: 'Karin', start_at: '2026-09-22T13:00:00', end_at: '2026-09-22T15:00:00', kind: 'voorbereiding', customer_id: null, project_id: null },
    { id: 'sessie', person: 'Karin', start_at: '2026-09-22T13:00:00', end_at: '2026-09-22T15:00:00', kind: 'levering', customer_id: 'cus_pp', project_id: 'prj_pp_agentic' },
    { id: 'reis', person: 'Karin', start_at: '2026-09-22T12:00:00', end_at: '2026-09-22T13:00:00', kind: 'reistijd', customer_id: 'cus_pp', project_id: 'prj_pp_agentic' },
    { id: 'harmen', person: 'Harmen', start_at: '2026-09-22T13:00:00', end_at: '2026-09-22T15:00:00', kind: 'levering', customer_id: 'cus_pp', project_id: 'prj_pp_agentic' },
    { id: 'half', person: 'Karin', start_at: '2026-09-22T14:00:00', end_at: '2026-09-22T16:00:00', kind: 'overleg', customer_id: 'cus_pp', project_id: 'prj_pp_agentic' },
    { id: 'weg', person: 'Karin', start_at: '2026-09-22T08:00:00', end_at: '2026-09-22T09:00:00', kind: 'overleg', ignored: true },
  ];
  const u = effectieveUren(s);
  assert.equal(u.get('sessie'), 2);
  assert.equal(u.get('blok'), 0, 'eigen blok onder de klantsessie telt niet dubbel');
  assert.equal(u.get('reis'), 1);
  assert.equal(u.get('harmen'), 2, 'andere persoon telt apart');
  assert.equal(u.get('half'), 1, 'alleen het deel na de sessie');
  assert.equal(u.has('weg'), false, 'genegeerd telt niet');
}

// --- Periodes.
assert.equal(weekStart('2026-12-14'), '2026-12-14', 'maandag');
assert.equal(weekStart('2026-12-20'), '2026-12-14', 'zondag hoort bij de week ervoor');
assert.equal(weekStart('2027-01-01'), '2026-12-28', 'over de jaargrens');
assert.deepEqual(periodes('2026-11-15', '2027-02-03', 'maand'), ['2026-11', '2026-12', '2027-01', '2027-02']);
assert.deepEqual(periodes('2026-12-02', '2026-12-16', 'week'), ['2026-11-30', '2026-12-07', '2026-12-14']);

// --- Model: werk en omzet naast elkaar, nog te factureren.
{
  const db = {
    customers, projects,
    workSessions: [
      { id: 's1', person: 'Karin', start_at: '2026-09-22T13:00:00', end_at: '2026-09-22T15:00:00', kind: 'levering', customer_id: 'cus_pp', project_id: 'prj_pp_agentic', confirmed: true },
      { id: 's2', person: 'Karin', start_at: '2026-10-30T10:00:00', end_at: '2026-10-30T12:00:00', kind: 'levering', customer_id: 'cus_pp', project_id: 'prj_pp_agentic' },
      { id: 's3', person: 'Harmen', start_at: '2026-12-17T09:00:00', end_at: '2026-12-17T12:30:00', kind: 'levering', customer_id: 'cus_rtl', project_id: 'prj_rtl' },
      { id: 's4', person: 'Karin', start_at: '2026-11-02T09:00:00', end_at: '2026-11-02T10:00:00', kind: 'overleg', customer_id: null, project_id: null },
      { id: 's5', person: 'Karin', start_at: '2026-11-03T09:00:00', end_at: '2026-11-03T10:00:00', kind: 'overleg', customer_id: 'cus_maek', project_id: null, ignored: true },
    ],
    finance: [
      { type: 'income', project_id: 'prj_pp_agentic', amount: 5000, date: '2026-10-15', payment_status: 'ontvangen' },
      { type: 'income', project_id: 'prj_rtl', amount: 8000, date: '2027-01-31', payment_status: 'verwacht' },
      { type: 'expense', project_id: 'prj_pp_agentic', amount: 99, date: '2026-10-15', payment_status: 'verwacht' },
    ],
  };
  const m = werkModel(db, { periode: 'maand', van: '2026-09-01', vandaag: '2026-12-14', vooruit: 8 });
  const maand = Object.fromEntries(m.reeks.map((r) => [r.key, r]));
  assert.equal(maand['2026-09'].uren, 2);
  assert.equal(maand['2026-09'].omzet, 0, 'omzet loopt achter op het werk');
  assert.equal(maand['2026-10'].omzet, 5000);
  assert.equal(maand['2026-10'].uren, 2);
  assert.equal(maand['2026-11'].uren, 0, 'ongekoppeld werk telt niet in de grafiek');
  assert.equal(maand['2026-12'].uren, 3.5);
  assert.equal(maand['2026-12'].toekomst, false);
  assert.equal(maand['2027-01'].verwacht, 8000);
  assert.equal(maand['2027-01'].toekomst, true);
  assert.equal(m.totals.omzetTotNu, 5000);

  const pp = m.opdrachten.find((o) => o.projectId === 'prj_pp_agentic');
  assert.equal(pp.uren, 4);
  assert.equal(pp.omzet, 5000);
  assert.equal(pp.perUur, 1250);
  assert.equal(pp.laatsteFactuur, '2026-10-15');
  assert.equal(pp.urenNaFactuur, 2, 'de sessie van 30 oktober is na de laatste factuur geleverd');
  assert.equal(pp.teFactureren, true);
  const rtl = m.opdrachten.find((o) => o.projectId === 'prj_rtl');
  assert.equal(rtl.teFactureren, false, 'werk in de toekomst is nog niet te factureren');
  assert.equal(rtl.verwacht, 8000);

  assert.deepEqual(m.teKoppelen.map((s) => s.id), ['s4']);
  assert.deepEqual(m.nogBevestigen.map((s) => s.id), ['s3', 's2'], 'automatisch gekoppeld en nog niet bevestigd, ook gepland werk; nieuwste eerst');
}

// --- Filter per persoon.
{
  const db = { customers, projects, finance: [], workSessions: [
    { id: 'k', person: 'Karin', start_at: '2026-12-01T09:00:00', end_at: '2026-12-01T11:00:00', kind: 'levering', customer_id: 'cus_lin', project_id: null, confirmed: true },
    { id: 'h', person: 'Harmen', start_at: '2026-12-01T09:00:00', end_at: '2026-12-01T12:00:00', kind: 'levering', customer_id: 'cus_rtl', project_id: null, confirmed: true },
  ] };
  const dec = (persoon) => werkModel(db, { periode: 'maand', van: '2026-12-01', vandaag: '2026-12-14', vooruit: 1, persoon }).reeks.find((r) => r.key === '2026-12').uren;
  assert.equal(dec('Iedereen'), 5);
  assert.equal(dec('Karin'), 2);
  assert.equal(dec('Harmen'), 3);
}

console.log('test-werk: alle checks geslaagd');
