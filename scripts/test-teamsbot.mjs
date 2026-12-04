// Regressietest voor de Teams-bot (lib/teamsbot.mjs). Geen netwerk nodig.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { parseCommand, parseDatum, schoneTekst, afzender, zoekTaken, openOverzicht, verifyHmac, handleTeams } from '../lib/teamsbot.mjs';

const vandaag = '2026-12-04'; // vrijdag
assert.equal(parseDatum('vrijdag', vandaag), '2026-12-11', 'zelfde weekdag = volgende week');
assert.equal(parseDatum('maandag', vandaag), '2026-12-07');
assert.equal(parseDatum('morgen', vandaag), '2026-12-05');
assert.equal(parseDatum('12 dec', vandaag), '2026-12-12');
assert.equal(parseDatum('5 januari', vandaag), '2027-01-05', 'verleden datum = volgend jaar');
assert.equal(parseDatum('15-1', vandaag), '2027-01-15');
assert.equal(parseDatum('2027-03-31', vandaag), '2027-03-31');

assert.equal(schoneTekst('<at>Morgen</at>&nbsp;taak <b>Offerte</b> sturen'), 'taak Offerte sturen');
assert.equal(afzender('Harmen van Heist'), 'Harmen');
assert.equal(afzender('Iemand Anders'), null);

const ctx = { vandaag, van: 'Harmen' };
assert.deepEqual(parseCommand('<at>Morgen</at> taak offerte Tilburg sturen voor Karin op vrijdag', ctx),
  { type: 'taak', title: 'Offerte Tilburg sturen', owner: 'Karin', due_date: '2026-12-11' });
assert.deepEqual(parseCommand('<at>Morgen</at> taak bank bellen 12 dec voor ons', ctx),
  { type: 'taak', title: 'Bank bellen', owner: 'Harmen & Karin', due_date: '2026-12-12' });
assert.deepEqual(parseCommand('<at>Morgen</at> taak website teksten nalopen', ctx),
  { type: 'taak', title: 'Website teksten nalopen', owner: 'Harmen', due_date: null }, 'standaard: afzender, geen deadline');
assert.equal(parseCommand('<at>Morgen</at> taak plan voor de bank', ctx).title, 'Plan voor de bank', '"voor" midden in de titel blijft staan');
assert.equal(parseCommand('<at>Morgen</at> taak', ctx).type, 'help');
assert.deepEqual(parseCommand('<at>Morgen</at> klaar #bv_25', ctx), { type: 'klaar', code: 'bv_25', zoek: '#bv_25' });
assert.equal(parseCommand('<at>Morgen</at> klaar offerte', ctx).code, null);
assert.deepEqual(parseCommand('<at>Morgen</at> open karin', ctx), { type: 'open', wie: 'Karin' });
assert.equal(parseCommand('<at>Morgen</at> hallo', ctx).type, 'help');

const tasks = [
  { id: 'tsk_a1', title: 'Offerte Tilburg', owner: 'Karin', status: 'open', due_date: '2026-12-01' },
  { id: 'tsk_a2', title: 'Offerte SoloSolis', owner: 'Harmen', status: 'open', due_date: '2026-12-20' },
  { id: 'tsk_bv_25', title: 'Tools omzetten', owner: 'Karin', status: 'open', lijst: 'Overzetting BV' },
  { id: 'tsk_a3', title: 'Offerte oud', owner: 'Harmen', status: 'done' },
];
assert.deepEqual(zoekTaken(tasks, { zoek: 'offerte tilburg' }, 'Harmen').map((t) => t.id), ['tsk_a1']);
assert.deepEqual(zoekTaken(tasks, { zoek: 'offerte' }, 'Harmen').map((t) => t.id), ['tsk_a2'], 'eigen taak wint bij twijfel');
assert.equal(zoekTaken(tasks, { zoek: 'offerte' }, null).length, 2);
assert.deepEqual(zoekTaken(tasks, { code: 'bv_25' }, null).map((t) => t.id), ['tsk_bv_25']);
const ov = openOverzicht(tasks, 'Karin', vandaag);
assert.match(ov, /Open taken van Karin: 1/);
assert.match(ov, /⚠️ Offerte Tilburg/);
assert.match(ov, /Overzetting BV: 1 open/);

// HMAC en de volledige afhandeling met een nep-database.
const secret = Buffer.from('geheim-voor-de-test').toString('base64');
const body = JSON.stringify({ text: '<at>Morgen</at> klaar tilburg', from: { name: 'Karin Test' } });
const auth = 'HMAC ' + createHmac('sha256', Buffer.from(secret, 'base64')).update(body).digest('base64');
assert.equal(verifyHmac(body, auth, secret), true);
assert.equal(verifyHmac(body + ' ', auth, secret), false);
assert.equal((await handleTeams({ rawBody: body, auth }, {})).status, 503);
assert.equal((await handleTeams({ rawBody: body, auth: 'HMAC fout' }, { TEAMS_OUTGOING_SECRET: secret })).status, 401);
const calls = [];
const db = async (path, init = {}) => { calls.push([path, init.method || 'GET']); return init.method ? [] : tasks.filter((t) => t.status !== 'done'); };
const res = await handleTeams({ rawBody: body, auth }, { TEAMS_OUTGOING_SECRET: secret }, { db, now: new Date('2026-12-04T10:00:00Z') });
assert.equal(res.status, 200);
assert.match(JSON.parse(res.body).text, /Afgevinkt: \*\*Offerte Tilburg\*\*/);
assert.deepEqual(calls[1], ['tasks?id=eq.tsk_a1', 'PATCH']);
console.log('test-teamsbot: ok');
