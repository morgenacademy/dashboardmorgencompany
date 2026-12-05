// Regressietest voor het Teams-weekoverzicht (lib/weekoverzicht.mjs). Geen netwerk nodig.
import assert from 'node:assert/strict';
import { weekoverzichtModel, buildWeekoverzicht, sendWeekoverzicht } from '../lib/weekoverzicht.mjs';

const today = new Date('2027-03-01T07:00:00Z');
const data = {
  customers: [{ id: 'cus_a', name: 'Klant A' }],
  projects: [{ id: 'prj_a', name: 'Project A', customer_id: 'cus_a' }],
  tasks: [
    { id: 't1', project_id: 'prj_a', title: 'Offerte', status: 'open', due_date: '2027-02-20', owner: 'Karin' },
    { id: 't2', project_id: null, portfolio: 'Build', title: 'Architectuur', status: 'open', due_date: '2027-03-05', owner: 'Harmen & Karin' },
    { id: 't3', project_id: null, title: 'Later', status: 'open', due_date: '2027-04-30', owner: 'Harmen' },
    { id: 't4', project_id: null, title: 'Klaar', status: 'done', due_date: '2027-02-01', owner: 'Harmen' },
    { id: 't5', project_id: null, title: 'Geen datum', status: 'open', owner: 'Harmen' },
    { id: 'l1', project_id: null, lijst: 'Overzetting BV', title: 'KvK', status: 'open', due_date: '2027-02-15', owner: 'Harmen' },
    { id: 'l2', project_id: null, lijst: 'Overzetting BV', title: 'Bank', status: 'open', due_date: '2027-03-03', owner: 'Harmen & Karin' },
    { id: 'l3', project_id: null, lijst: 'Overzetting BV', title: 'Notaris', status: 'open', due_date: '2027-05-01', owner: 'Notaris' },
  ],
  finance: [
    { type: 'income', date: '2027-01-10', amount: 10000, payment_status: 'ontvangen' },
    { type: 'income', date: '2027-02-10', amount: 5000, payment_status: 'gefactureerd' },
    { type: 'income', date: '2027-04-10', amount: 3000, payment_status: 'verwacht' },
    { type: 'income', date: '2026-12-10', amount: 9999, payment_status: 'ontvangen' },
  ],
};

const m = weekoverzichtModel(data, { today });
const [harmen, karin] = m.personen;
assert.equal(harmen.wie, 'Harmen');
assert.deepEqual(harmen.teLaat, []);
assert.deepEqual(harmen.dezeWeek.map((t) => t.title), ['Architectuur'], 'gedeelde taak telt bij allebei');
assert.equal(harmen.open, 3, 'afgevinkt telt niet');
assert.deepEqual(karin.teLaat.map((t) => t.context), ['Klant A']);
assert.deepEqual(karin.dezeWeek.map((t) => t.context), ['intern · Build']);
assert.deepEqual(m.lijsten, [{ naam: 'Overzetting BV', open: 3, teLaat: 1, dezeWeek: 1,
  perPersoon: [{ wie: 'Harmen', open: 2 }, { wie: 'Karin', open: 1 }] }], 'lijsttaken samengevat, niet per persoon');
assert.equal(m.omzet.gerealiseerd, 15000, 'alleen gefactureerd en ontvangen in dit jaar');
assert.equal(m.omzet.toegezegd, 3000);
assert.equal(m.omzet.doel, 100000);

const card = buildWeekoverzicht(data, { today });
const tekst = card.attachments[0].content.body.map((b) => b.text).join('\n');
assert.match(tekst, /Omzet 2027: \*\*15\.000\*\* van 100\.000 \(15%\), plus 3\.000 toegezegd/);
assert.match(tekst, /Te laat \(1\)/);
assert.match(tekst, /\*\*Overzetting BV\*\*: 3 open \(Harmen 2, Karin 1\), 1 te laat, 1 deze week/);
assert.doesNotMatch(tekst, /KvK/, 'lijstitems niet los in het bericht');
assert.match(tekst, /- Offerte \(20 feb\., Klant A\)|- Offerte \(20 feb, Klant A\)/);
assert.equal(card.attachments[0].contentType, 'application/vnd.microsoft.card.adaptive');

assert.equal((await sendWeekoverzicht({})).ok, false, 'zonder webhook niets versturen');
console.log('test-weekoverzicht: ok');
