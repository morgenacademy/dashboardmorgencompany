// Regressietest voor de agenda-feed (lib/agenda.mjs). Geen netwerk nodig.
import assert from 'node:assert/strict';
import { buildAgendaIcs, getAgenda } from '../lib/agenda.mjs';

const db = {
  customers: [{ id: 'cus_a', name: 'Klant A' }],
  projects: [{ id: 'prj_a', name: 'Project A', customer_id: 'cus_a' }],
  tasks: [
    { id: 't1', project_id: 'prj_a', title: 'Offerte sturen', status: 'open', due_date: '2027-01-15', owner: 'Karin' },
    { id: 't2', project_id: null, portfolio: 'Build', title: 'Architectuur, samen testen', status: 'open', due_date: '2027-03-31', owner: 'Harmen & Karin' },
    { id: 't3', project_id: null, title: 'Klaar', status: 'done', due_date: '2027-01-01', owner: 'Harmen' },
    { id: 't4', project_id: 'prj_a', title: 'Kick-off', status: 'open', owner: 'Harmen', meeting_at: '2027-02-01T09:00:00Z', meeting_duration_minutes: 90, location: 'Den Bosch' },
    { id: 't5', project_id: null, title: 'Zonder datum', status: 'open', owner: 'Harmen' },
  ],
};
const now = '2026-12-04T12:00:00Z';

const unfold = (ics) => ics.replace(/\r\n /g, '');
const raw = buildAgendaIcs(db, { now });
const alle = unfold(raw);
assert.match(alle, /^BEGIN:VCALENDAR\r\n/);
assert.match(alle, /END:VCALENDAR\r\n$/);
assert.equal((alle.match(/BEGIN:VEVENT/g) || []).length, 3, 'twee deadlines + één afspraak; afgevinkt en zonder datum niet');
assert.match(alle, /DTSTART;VALUE=DATE:20270115\r\nDTEND;VALUE=DATE:20270116/);
assert.match(alle, /SUMMARY:Deadline · Karin: Offerte sturen \(Klant A · Project A\)/);
assert.match(alle, /Architectuur\\, samen testen \(Intern · Build\)/, 'komma ge-escaped, intern met portefeuille');
assert.match(alle, /DTSTART:20270201T090000Z\r\nDTEND:20270201T103000Z/);
assert.ok(!alle.includes('Klaar'), 'afgevinkte taak staat er niet in');
for (const line of raw.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, `regel te lang: ${line}`);

const karin = unfold(buildAgendaIcs(db, { wie: 'Karin', now }));
assert.equal((karin.match(/BEGIN:VEVENT/g) || []).length, 2, 'Karin: eigen deadline + gedeelde');
assert.ok(!karin.includes('Kick-off'));
assert.match(karin, /SUMMARY:Deadline · Offerte sturen/, 'geen naam-prefix in een persoonlijke feed');

assert.equal((await getAgenda({ token: 'x' }, {})).status, 503, 'zonder AGENDA_TOKEN staat de feed uit');
assert.equal((await getAgenda({ token: 'fout' }, { AGENDA_TOKEN: 'goed' })).status, 403);
assert.equal((await getAgenda({}, { AGENDA_TOKEN: 'goed' })).status, 403);

console.log('test-agenda: ok');
