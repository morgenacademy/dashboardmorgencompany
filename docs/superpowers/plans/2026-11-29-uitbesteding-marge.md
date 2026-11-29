# Uitbesteding-marge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Een tab `#/uitbesteding` die per uitbestede opdracht toont wat wij rekenden, wat wij de onderaannemer betaalden en welke marge daarop zit.

**Architecture:** Een uitbestede kost is een `finance_entries`-regel met `category === 'Uitbesteding'` en een `project_id` naar het klantproject. Nieuwe module `src/ui/uitbesteding.js` met een pure rekenkern plus een render-functie, net als `src/ui/analyse.js` en `src/ui/afsluiting.js`; `app.js` levert alleen het nav-item en de route. Regressietest zonder netwerk.

**Tech Stack:** Buildless vanilla JS (ES-modules), geen dependencies, geen bundler. Tests zijn losse node-scripts met `node:assert/strict`.

**Spec:** `docs/superpowers/specs/2026-11-29-uitbesteding-marge-design.md`

## Global Constraints

- Geen dependencies, geen bundler, geen buildstap. ES-modules, browser laadt `src/*` direct.
- De kostenkant staat inclusief btw in `amount`, met het NL-btw-deel in `vat_amount`. Kosten ex btw = `amount - (vat_amount || 0)`. Omzet (`income`) staat al ex btw.
- Kosten staan per conventie altijd op `payment_status='verwacht'`; die status komt niet in beeld.
- Bedragen op deze tab op de cent, zoals de Afsluiting-tab.
- Rekenregels horen in `src/ui/uitbesteding.js`, niet in `app.js`.
- Merge niet naar `main`: werken op een feature-branch, de gebruiker merget via een PR.

## Review Focus

1. **Omzet nul op een project met uitbestedingskosten** (nog niet gefactureerd): `margePct` mag niet `Infinity` of `NaN` worden → Task 1, Step 1.
2. **Negatieve marge** (meer betaald dan gerekend): moet als negatief getal doorkomen, niet afgekapt → Task 1, Step 1.
3. **`vat_amount` ontbreekt of is null** (buitenlandse onderaannemer, verlegde btw): dan telt `amount` volledig als kost → Task 1, Step 1.
4. **Prognose-template** (`source === 'manual'` én `recurring === 'monthly'`) met categorie `Uitbesteding`: een run-rate, geen werkelijke inkoop, telt niet mee → Task 1, Step 1.
5. **`project_id` wijst naar een project dat niet in `db.projects` zit**: de rij mag niet crashen op `project.name` → Task 1, Step 1.

---

### Task 1: Rekenkern `uitbestedingModel`

**Files:**
- Create: `src/ui/uitbesteding.js`
- Test: `scripts/test-uitbesteding.mjs`

**Interfaces:**
- Consumes: `db` zoals `getDatabase()` het geeft — `{ customers, projects, finance }`.
- Produces: `export const UITBESTEED_CATEGORY = 'Uitbesteding';` en
  `export function uitbestedingModel(db): { rows, totals, ongekoppeld }`
  - `rows`: array, hoogste `kosten` eerst. Per rij:
    `{ projectId, project, customer, leveranciers: string[], regels: Entry[], omzet: number, kosten: number, marge: number, margePct: number, omzetStatus: 'ontvangen'|'gefactureerd'|'verwacht'|'' }`
  - `totals`: `{ omzet, kosten, marge, margePct }`
  - `ongekoppeld`: `Entry[]` — uitbestedingsregels zonder `project_id`.

- [ ] **Step 1: Schrijf de falende test**

```js
import assert from 'node:assert/strict';
import { uitbestedingModel } from '../src/ui/uitbesteding.js';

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

// --- Review Focus 1: omzet nul → geen Infinity of NaN.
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

// --- Review Focus 2: negatieve marge komt als negatief getal door.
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

// --- Review Focus 3: geen vat_amount → amount telt volledig (verlegde btw).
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

// --- Review Focus 4: prognose-template telt niet als werkelijke inkoop.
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

// --- Review Focus 5: onbekend project crasht niet.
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

console.log('test-uitbesteding: alle checks groen');
```

- [ ] **Step 2: Draai de test en controleer dat hij faalt**

Run: `node scripts/test-uitbesteding.mjs`
Expected: FAIL — `Cannot find module '../src/ui/uitbesteding.js'`

- [ ] **Step 3: Implementeer `uitbestedingModel(db)` in `src/ui/uitbesteding.js`**

Kopblok met commentaar in de stijl van `src/ui/afsluiting.js`: wat de tab is, dat de rekenkern puur is, en dat rekenregels in `scripts/test-uitbesteding.mjs` gedekt worden.

Hergebruik de bestaande regel voor prognose-templates: dezelfde conditie als
`isExpenseForecastTemplate` in `src/finance-model.js` (`type === 'expense' && recurring === 'monthly' && source === 'manual'`). Importeer die functie uit `../finance-model.js` in plaats van hem over te schrijven.

`omzetStatus` is de zwaarste status die op de income-regels van het project voorkomt, in de volgorde `ontvangen` > `gefactureerd` > `verwacht`; zonder omzet is het `''`.

`margePct` is `omzet ? marge / omzet : 0`.

- [ ] **Step 4: Draai de test en controleer dat hij slaagt**

Run: `node scripts/test-uitbesteding.mjs`
Expected: PASS — `test-uitbesteding: alle checks groen`

- [ ] **Step 5: Commit**

```bash
git add src/ui/uitbesteding.js scripts/test-uitbesteding.mjs
git commit -m "Uitbesteding: rekenkern voor marge op doorbelast werk"
```

---

### Task 2: De tab zelf

**Files:**
- Modify: `src/ui/uitbesteding.js` (render erbij)
- Modify: `src/app.js` (import, nav-item, route)
- Modify: `package.json` (lint-script)

**Interfaces:**
- Consumes: `uitbestedingModel(db)` uit Task 1.
- Produces: `export function renderUitbesteding(db, { fmtCurrency, escapeHtml }): string`

- [ ] **Step 1: Implementeer `renderUitbesteding(db, { fmtCurrency, escapeHtml })` in `src/ui/uitbesteding.js`**

Geeft een HTML-string terug, zoals `renderAfsluiting`. Bevat:

- Vier tegels: **Doorbelast** (`totals.omzet`), **Ingekocht** (`totals.kosten`), **Marge** (`totals.marge`), **Marge %** (`totals.margePct`).
- Een tabel met kolommen: Opdracht (projectnaam + klantnaam eronder, gelinkt naar `#/projecten/<id>` als het project bestaat), Uitbesteed aan, Wij rekenden, Wij betaalden, Marge (bedrag + percentage). Onder elke rij een muted regel met per kostenregel datum en omschrijving, plus de omzetstatus.
- Een totaalrij onderaan de tabel.
- Lege staat als `rows` leeg is: korte uitleg dat een kost uitbesteed wordt door hem in Supabase op `category='Uitbesteding'` te zetten met een `project_id`.
- Blok "Nog koppelen" alleen als `ongekoppeld` niet leeg is, met per regel datum, leverancier, omschrijving en bedrag.

Bedragen op de cent: formatteer met `toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })`, zoals `afsluiting.js` doet, niet met de meegegeven `fmtCurrency` (die rondt af). Negatieve marge krijgt dezelfde rode kleur als elders in de app.

Alles wat uit de data komt door `escapeHtml()`.

- [ ] **Step 2: Hang de tab in `src/app.js`**

- Import naast de andere ui-imports: `import { renderUitbesteding } from './ui/uitbesteding.js';`
- In `renderNavigation` (rond `src/app.js:1727`): `['/uitbesteding', 'Uitbesteding'],` direct ná `['/finance', 'Finance']`.
- In `renderPage` (rond `src/app.js:1749`): `case '/uitbesteding': return renderUitbesteding(db, { fmtCurrency, escapeHtml });`

- [ ] **Step 3: Voeg de module toe aan het lint-script in `package.json`**

`&& node --check src/ui/uitbesteding.js` achter de regel voor `src/ui/afsluiting.js`.

- [ ] **Step 4: Controleer syntax en tests**

Run: `npm run lint && node scripts/test-uitbesteding.mjs`
Expected: beide zonder fouten; de test print `test-uitbesteding: alle checks groen`

- [ ] **Step 5: Controleer de tab in de browser**

Start `npm start`, open `http://localhost:4173/dashboard#/uitbesteding`. Verwacht: de Tilburg-rij met € 600 / € 450 / € 150 · 25%, geen fouten in de console.

- [ ] **Step 6: Commit**

```bash
git add src/ui/uitbesteding.js src/app.js package.json
git commit -m "Uitbesteding: tab met marge per uitbestede opdracht"
```

---

### Task 3: Marge per project ex btw + documentatie

**Files:**
- Modify: `src/app.js:843`
- Modify: `CLAUDE.md`, `AGENTS.md`

**Interfaces:**
- Consumes: niets uit eerdere taken.
- Produces: niets voor latere taken.

- [ ] **Step 1: Trek `directExpense` recht in `src/app.js:843`**

De regel telt nu `Number(f.amount)`, dus inclusief btw, terwijl de omzet ernaast ex btw staat. Wordt `Number(f.amount) - Number(f.vat_amount || 0)`. Zet er een korte comment bij dat kosten inclusief btw in `amount` staan.

- [ ] **Step 2: Controleer het effect in de browser**

Open `http://localhost:4173/dashboard#/projecten`, zoek de Tilburg design thinking-rij. Verwacht: `marge € 150 · 25%`, niet € 55,50.

- [ ] **Step 3: Werk `CLAUDE.md` en `AGENTS.md` bij**

Beide bestanden inhoudelijk gelijk houden; alleen de openingszin van `CLAUDE.md` is tool-specifiek.

- Bij de commando's: `node scripts/test-uitbesteding.mjs # regressietest voor de Uitbesteding-tab (geen netwerk nodig)`, en het aantal regressietests in de omringende tekst van vijf naar zes.
- Nieuwe sectie **Uitbesteding (`src/ui/uitbesteding.js`, route `#/uitbesteding`)** onder Afsluiting: wat de tab doet, dat een uitbestede kost een `finance_entries`-regel is met `category='Uitbesteding'`, `vendor` = onderaannemer en `project_id` naar het klantproject, dat omzet al ex btw is en kosten `amount - vat_amount`, dat prognose-templates niet meetellen, en dat de tab alleen-lezen is.
- Bij de categorielijst in de Karin-sectie: `Uitbesteding` toevoegen aan `Software/SaaS`, `AI/API credits`, `Verzekering`, `Hardware`, `Juridisch`, `Overig`.

- [ ] **Step 4: Commit**

```bash
git add src/app.js CLAUDE.md AGENTS.md
git commit -m "Marge per project ex btw; documenteer de Uitbesteding-tab"
```

---

### Task 4: De factuur van Novant vastleggen

Dit is een datataak, geen code: niets hiervan staat in de repo.

**Files:** geen.

- [ ] **Step 1: Zet de kostenregel in Supabase**

Project `jeqvjtnxgxpjviwhjmzr`, via `execute_sql`:

```sql
insert into finance_entries (id, date, type, description, amount, vat_amount,
  category, vendor, project_id, recurring, source, owner, entity,
  factuur_status, payment_status)
values ('fin_exp_harmen_20261128_novant', '2026-11-28', 'expense',
  'Novant (Erik Pesman) — maatwerktraining 1,5 uur Design Thinking Gemeente Tilburg (factuur F00005)',
  544.50, 94.50, 'Uitbesteding', 'Novant', 'prj_tilburg_design_thinking',
  'one_off', 'invoice', 'Harmen', 'Morgen', '✓ Factuur', 'verwacht');
```

- [ ] **Step 2: Lees terug wat er staat**

```sql
select id, date, amount, vat_amount, category, vendor, project_id
from finance_entries where id = 'fin_exp_harmen_20261128_novant';
```
Expected: één rij, `amount` 544.50, `vat_amount` 94.50, `category` `Uitbesteding`.

- [ ] **Step 3: Zet de bon in de kwartaalmap**

Verplaats `Crediteuren/F00005.pdf` naar
`Crediteuren/2026 Q4 Harmen/261128 Novant EUR 544,50 - F00005.pdf`,
volgens de naamgeving `JJMMDD Leverancier EUR x,xx - factuurnr.pdf`.
