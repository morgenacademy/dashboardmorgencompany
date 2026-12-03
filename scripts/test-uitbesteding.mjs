import assert from 'node:assert/strict';
import { uitbestedingModel, renderUitbesteding } from '../src/ui/uitbesteding.js';

const near = (actual, expected, msg) => assert.ok(Math.abs(actual - expected) < 0.005, `${msg}: ${actual} ≠ ${expected}`);

// --- Het echte geval: Tilburg € 600 ex btw binnen, Novant € 544,50 incl btw eruit.
{
  const db = {
    customers: [{ id: 'cus_gem_tilburg', name: 'Gemeente Tilburg' }],
    projects: [{ id: 'prj_t', name: 'Design thinking workshop', customer_id: 'cus_gem_tilburg' }],
    finance: [
      { id: 'i1', type: 'income', project_id: 'prj_t', amount: 600, date: '2026-11-03', payment_status: 'ontvangen' },
      { id: 'e1', type: 'expense', project_id: 'prj_t', amount: 544.50, vat_amount: 94.50, category: 'Uitbesteding', vendor: 'Novant', date: '2026-11-28', source: 'invoice', recurring: 'one_off', payment_status: 'verwacht' },
    ],
  };
  const m = uitbestedingModel(db);
  assert.equal(m.rows.length, 1);
  const r = m.rows[0];
  near(r.omzet, 600, 'omzet ex btw');
  near(r.kosten, 450, 'kosten ex btw');
  near(r.marge, 150, 'marge');
  near(r.margePct, 0.25, 'marge%');
  assert.deepEqual(r.leveranciers, ['Novant']);
  assert.equal(r.customer.name, 'Gemeente Tilburg');
  assert.equal(r.omzetStatus, 'ontvangen');
  near(m.totals.marge, 150, 'totaal marge');
  near(m.totals.margePct, 0.25, 'totaal marge%');
}

// --- Alleen de categorie Uitbesteding telt; SaaS op hetzelfde project niet.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 1000, date: '2026-01-01', payment_status: 'ontvangen' },
      { id: 'saas', type: 'expense', project_id: 'p', amount: 42, category: 'Software/SaaS', vendor: 'Airtable', date: '2026-01-02' },
      { id: 'sub', type: 'expense', project_id: 'p', amount: 121, vat_amount: 21, category: 'Uitbesteding', vendor: 'Erik', date: '2026-01-03' },
    ],
  });
  near(m.rows[0].kosten, 100, 'alleen de uitbestedingsregel, ex btw');
  near(m.rows[0].marge, 900, 'SaaS telt niet mee in deze marge');
}

// --- Omzet nul → geen Infinity of NaN.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [{ id: 'e', type: 'expense', project_id: 'p', amount: 300, category: 'Uitbesteding', vendor: 'X', date: '2026-02-01' }],
  });
  near(m.rows[0].omzet, 0, 'nog niets gefactureerd');
  near(m.rows[0].marge, -300, 'marge is de kost');
  assert.equal(m.rows[0].margePct, 0, 'geen deling door nul');
  assert.equal(m.rows[0].omzetStatus, '', 'geen omzetstatus zonder omzet');
  assert.equal(Number.isFinite(m.totals.margePct), true, 'totaal marge% blijft eindig');
}

// --- Negatieve marge komt als negatief getal door.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 400, date: '2026-03-01', payment_status: 'gefactureerd' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 500, category: 'Uitbesteding', vendor: 'X', date: '2026-03-02' },
    ],
  });
  near(m.rows[0].marge, -100, 'verlies blijft staan');
  near(m.rows[0].margePct, -0.25, 'negatief percentage');
  assert.equal(m.rows[0].omzetStatus, 'gefactureerd');
}

// --- Geen vat_amount → amount telt volledig (verlegde btw).
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 1000, date: '2026-04-01', payment_status: 'ontvangen' },
      { id: 'e1', type: 'expense', project_id: 'p', amount: 200, category: 'Uitbesteding', vendor: 'Buitenland', date: '2026-04-02' },
      { id: 'e2', type: 'expense', project_id: 'p', amount: 100, vat_amount: null, category: 'Uitbesteding', vendor: 'Buitenland', date: '2026-04-03' },
    ],
  });
  near(m.rows[0].kosten, 300, 'beide regels volledig');
  assert.deepEqual(m.rows[0].leveranciers, ['Buitenland'], 'leverancier staat er één keer in');
}

// --- Prognose-template telt niet als werkelijke inkoop.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 1000, date: '2026-05-01', payment_status: 'ontvangen' },
      { id: 'tpl', type: 'expense', project_id: 'p', amount: 250, category: 'Uitbesteding', vendor: 'Retainer', date: '2026-05-01', source: 'manual', recurring: 'monthly' },
      { id: 'echt', type: 'expense', project_id: 'p', amount: 121, vat_amount: 21, category: 'Uitbesteding', vendor: 'Erik', date: '2026-05-02', source: 'invoice', recurring: 'one_off' },
    ],
  });
  near(m.rows[0].kosten, 100, 'alleen de werkelijke inkoop');
  assert.deepEqual(m.rows[0].leveranciers, ['Erik']);
}

// --- Onbekend project crasht niet.
{
  const m = uitbestedingModel({
    customers: [], projects: [],
    finance: [{ id: 'e', type: 'expense', project_id: 'weg', amount: 50, category: 'Uitbesteding', vendor: 'X', date: '2026-06-01' }],
  });
  assert.equal(m.rows.length, 1);
  assert.equal(m.rows[0].project, null);
  assert.equal(m.rows[0].customer, null);
  assert.equal(m.ongekoppeld.length, 0, 'onbekend project is niet hetzelfde als geen project');
}

// --- Regels zonder project_id staan apart, niet in de marge.
{
  const m = uitbestedingModel({
    customers: [], projects: [],
    finance: [{ id: 'e', type: 'expense', amount: 75, category: 'Uitbesteding', vendor: 'X', date: '2026-07-01' }],
  });
  assert.equal(m.rows.length, 0);
  assert.equal(m.ongekoppeld.length, 1);
  near(m.totals.kosten, 0, 'ongekoppeld telt niet in de totalen');
}

// --- Meerdere projecten: hoogste kosten eerst, totalen kloppen.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    finance: [
      { id: 'ia', type: 'income', project_id: 'a', amount: 300, date: '2026-08-01', payment_status: 'ontvangen' },
      { id: 'ea', type: 'expense', project_id: 'a', amount: 100, category: 'Uitbesteding', vendor: 'X', date: '2026-08-02' },
      { id: 'ib', type: 'income', project_id: 'b', amount: 900, date: '2026-08-03', payment_status: 'ontvangen' },
      { id: 'eb', type: 'expense', project_id: 'b', amount: 500, category: 'Uitbesteding', vendor: 'Y', date: '2026-08-04' },
    ],
  });
  assert.deepEqual(m.rows.map((r) => r.projectId), ['b', 'a']);
  near(m.totals.omzet, 1200, 'totale omzet');
  near(m.totals.kosten, 600, 'totale kosten');
  near(m.totals.marge, 600, 'totale marge');
  near(m.totals.margePct, 0.5, 'totaal marge%');
}

// --- Lege database.
{
  const m = uitbestedingModel({ customers: [], projects: [], finance: [] });
  assert.deepEqual(m.rows, []);
  assert.deepEqual(m.ongekoppeld, []);
  assert.equal(m.totals.margePct, 0);
}

// --- Toegezegde omzet (verwacht) telt niet als doorbelast; hij staat apart.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 600, date: '2026-09-01', payment_status: 'verwacht' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 544.50, vat_amount: 94.50, category: 'Uitbesteding', vendor: 'Novant', date: '2026-09-02' },
    ],
  });
  near(m.rows[0].omzet, 0, 'toegezegd is niet doorbelast');
  near(m.rows[0].omzetVerwacht, 600, 'toegezegd staat apart');
  near(m.rows[0].marge, -450, 'marge alleen op doorbelaste omzet');
  assert.equal(m.rows[0].omzetStatus, '', 'geen status zonder doorbelaste omzet');
  near(m.totals.omzet, 0, 'totaal doorbelast');
  near(m.totals.omzetVerwacht, 600, 'totaal toegezegd');
}

// --- Verwacht naast gefactureerd op hetzelfde project telt niet dubbel.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i1', type: 'income', project_id: 'p', amount: 600, date: '2026-09-01', payment_status: 'verwacht' },
      { id: 'i2', type: 'income', project_id: 'p', amount: 600, date: '2026-10-01', payment_status: 'gefactureerd' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 450, category: 'Uitbesteding', vendor: 'Novant', date: '2026-10-02' },
    ],
  });
  near(m.rows[0].omzet, 600, 'alleen de gefactureerde regel');
  near(m.rows[0].marge, 150, 'geen dubbeltelling');
  assert.equal(m.rows[0].omzetStatus, 'gefactureerd');
}

// --- Render: alles wat uit de data komt gaat door escapeHtml, ook de datum.
{
  const escapeHtml = (value = '') => String(value)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const boos = '<img src=x onerror=alert(1)>';
  const html = renderUitbesteding({
    customers: [{ id: 'c', name: boos }],
    projects: [{ id: 'p', name: boos, customer_id: 'c' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 600, date: '2026-10-01', payment_status: 'ontvangen' },
      { id: 'e1', type: 'expense', project_id: 'p', amount: 450, category: 'Uitbesteding', vendor: boos, description: boos, date: boos },
      { id: 'e2', type: 'expense', amount: 10, category: 'Uitbesteding', vendor: boos, description: boos, date: boos },
    ],
  }, { escapeHtml });
  assert.ok(!html.includes(boos), 'geen ongeëscapete data in de HTML');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'wel geëscapet aanwezig');
}

// --- Negatieve omzet (creditnota) geeft geen positief percentage.
{
  const m = uitbestedingModel({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: -100, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 100, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  });
  near(m.rows[0].marge, -200, 'marge is omzet min kosten');
  assert.equal(m.rows[0].margePct, 0, 'geen percentage op een negatieve omzet');
  assert.equal(m.totals.margePct, 0, 'ook niet in de totalen');
}

// --- Een dunne marge verdwijnt niet in de afronding.
{
  const html = renderUitbesteding({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 1000, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 996, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  }, { escapeHtml: (v = '') => String(v) });
  assert.ok(html.includes('0,4%'), 'marge van 0,4% toont als 0,4%, niet als 0%');
  assert.ok(!/>0%</.test(html), 'geen kale 0% bij een marge die er wel is');
}

// --- Een marge die nog onder een tiende procent zit, liegt niet "0%".
{
  const html = renderUitbesteding({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 10000, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 9999, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  }, { escapeHtml: (v = '') => String(v) });
  assert.ok(html.includes('0,01%'), 'een honderdste procent toont als 0,01%');
}

// --- Een rond percentage blijft rond.
{
  const html = renderUitbesteding({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 600, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 450, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  }, { escapeHtml: (v = '') => String(v) });
  assert.ok(html.includes('25%'), '25% blijft 25%, geen 25,0%');
  assert.ok(!html.includes('25,0%'), 'geen overbodige decimaal');
}

// --- Bij verlies kleurt ook de tegel "Marge %" rood.
{
  const html = renderUitbesteding({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: 400, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 500, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  }, { escapeHtml: (v = '') => String(v) });
  const pctTegel = html.slice(html.indexOf('Marge %'));
  assert.ok(pctTegel.includes('ub-neg'), 'de percentage-tegel krijgt dezelfde rode kleur als de marge-tegel');
}

// --- Bij een negatieve omzet staat er een streepje, geen "0%".
{
  const html = renderUitbesteding({
    customers: [], projects: [{ id: 'p', name: 'P' }],
    finance: [
      { id: 'i', type: 'income', project_id: 'p', amount: -100, date: '2026-11-01', payment_status: 'ontvangen' },
      { id: 'e', type: 'expense', project_id: 'p', amount: 100, category: 'Uitbesteding', vendor: 'X', date: '2026-11-02' },
    ],
  }, { escapeHtml: (v = '') => String(v) });
  assert.ok(!html.includes('>0%<'), 'geen 0% bij een negatieve omzet');
  assert.ok(html.includes('>—<'), 'wel een streepje');
}

console.log('test-uitbesteding: alle checks groen');
