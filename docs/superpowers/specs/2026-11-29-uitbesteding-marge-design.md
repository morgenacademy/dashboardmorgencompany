# Uitbesteding: marge op doorbelast werk — ontwerp

Datum: 2026-11-29 · Status: ter goedkeuring · Omvang: kleine wijziging

## Waarom

Morgen besteedt werk uit aan derden: Erik Pesman (Novant) gaf op 28-11-2026 een
maatwerktraining Design Thinking bij Gemeente Tilburg en factureerde € 450 ex btw.
Morgen factureerde Tilburg € 600 ex btw en is betaald. Die € 150 marge is nu
nergens te zien. Harmen wil dit vaker gaan doen, dus de vraag wordt structureel:
**welke opdrachten hebben we uitbesteed, aan wie, wat rekenden wij, wat betaalden
wij, en wat hielden we over?**

## Doelen

- Eén scherm met per uitbestede opdracht: opdracht, klant, onderaannemer,
  omzet, inkoop, marge in euro's en procenten.
- Totalen onderaan/bovenaan, zodat "wat verdienen we aan uitbesteden" één getal is.
- Werkt vanzelf mee als er meer uitbesteed werk bijkomt; geen handwerk per regel.

## Niet-doelen

- Geen marge per kanaal (MichielPro, Karin). Dat is de andere kant van dezelfde
  munt en een eigen project.
- Geen invoer op de tab. Kostenregels komen in Supabase, net als bij Afsluiting.
- Geen urenregistratie of intern uurtarief in deze berekening.

## Anti-doelen

- Geen tweede bron van waarheid naast `finance_entries`. Een uitbestede kost die
  niet in Finance en niet in de Afsluiting meetelt, is erger dan geen tab.
- Geen derde omzetdefinitie. De tab leest dezelfde `finance_entries` als Finance.

## Randvoorwaarden

- Buildless vanilla JS, geen dependencies, geen buildstap.
- `category` op `finance_entries` heeft geen CHECK-constraint; `type`, `source`,
  `entity`, `payment_status` en `recurring` wel. Een nieuwe categoriewaarde kan
  dus zonder migratie.
- Omzet (`income`) staat al ex btw. Kosten (`expense`) staan inclusief btw in
  `amount`, met het NL-btw-deel in `vat_amount`.
- Kosten staan per conventie altijd op `payment_status='verwacht'`. Die status
  zegt hier dus niets en komt niet in beeld.

## Afwegingen

**Hoe markeren we een kost als uitbesteding?**

1. **`category='Uitbesteding'` + `project_id` naar het klantproject** — gekozen.
   Geen migratie. De kost loopt automatisch mee in Finance, in de
   Afsluiting-berekening en in de bestaande marge-per-project. `vendor` is de
   onderaannemer.
2. *Eigen tabel `subcontracts`* — afgevallen. Tweede bron van waarheid; de kost
   valt uit Finance en uit de Afsluiting.
3. *Boolean `is_outsourced`* — afgevallen. Extra kolom voor wat één
   categoriewaarde ook doet, en je verliest de kostensoort.

**Waar komt het te staan?**

Eigen tab `#/uitbesteding` in de linkernavigatie, als module `src/ui/uitbesteding.js`
met pure kern plus regressietest — het patroon van `analyse.js` en `afsluiting.js`.
Een blok op Analyse viel af: dat is een jaaroverzicht per label, een ander verhaal.

## Wat er gebouwd wordt

### 1. Data in Supabase

Eén kostenregel voor F00005:

```sql
insert into finance_entries (id, date, type, description, amount, vat_amount,
  category, vendor, project_id, recurring, source, owner, entity,
  factuur_status, payment_status)
values ('fin_exp_harmen_20261128_novant', '2026-11-28', 'expense',
  'Novant (Erik Pesman) — maatwerktraining 1,5 uur Design Thinking Gemeente Tilburg (factuur F00005)',
  544.50, 94.50, 'Uitbesteding', 'Novant', 'prj_tilburg_design_thinking',
  'one_off', 'invoice', 'Harmen', 'Morgen', '✓ Factuur', 'verwacht');
```

`Uitbesteding` wordt daarmee de zevende categorie naast `Software/SaaS`,
`AI/API credits`, `Verzekering`, `Hardware`, `Juridisch` en `Overig`.

### 2. `src/ui/uitbesteding.js`

Twee pure exports, geen DOM:

- `uitbestedingModel(db)` → `{ rows, totals, ongekoppeld }`
  - `rows`: één per project dat minstens één `expense` met
    `category === 'Uitbesteding'` heeft. Per rij:
    `project`, `customer`, `leveranciers` (unieke `vendor`s), `regels`
    (de kostenregels, voor de detailregel), `omzet`, `kosten`, `marge`, `margePct`,
    `omzetStatus` (ontvangen / gefactureerd / verwacht, de "zwaarste" die voorkomt).
  - `omzet` = som van `amount` over `income`-regels op dat project (al ex btw).
  - `kosten` = som van `amount − (vat_amount || 0)` over de uitbestedingsregels.
  - `marge` = `omzet − kosten`; `margePct` = `marge / omzet` (0 als omzet 0 is).
  - Sortering: hoogste kosten eerst.
  - `totals`: `omzet`, `kosten`, `marge`, `margePct` over alle rijen.
  - `ongekoppeld`: uitbestedingsregels zónder `project_id`. Daar is geen marge op
    te rekenen, dus die staan apart als "nog koppelen".
- `renderUitbesteding(db, { fmtCurrency, escapeHtml })` → HTML-string.

Geen jaarfilter (mijn keuze): bij één rij is dat ruis. Elke rij toont de datum van
de kostenregel, dus het jaar is zichtbaar. Komt er volume, dan is een filter een
losse toevoeging.

### 3. De tab

Vier tegels bovenaan: **doorbelast** (omzet), **ingekocht** (kosten), **marge**,
**marge %**. Daaronder de tabel:

```
Opdracht                                   Uitbesteed aan   Wij rekenden  Wij betaalden     Marge
Gemeente Tilburg: Design thinking workshop Novant             € 600,00      € 450,00   € 150,00  25%
  28-11-2026 · F00005 · maatwerktraining 1,5 uur                                        ontvangen
───────────────────────────────────────────────────────────────────────────────────────────────
Totaal                                                        € 600,00      € 450,00   € 150,00  25%
```

Bedragen op de cent, zoals de Afsluiting-tab: bij kleine marges is afronden hinderlijk.
Lege staat als er niets uitbesteed is. Blok "nog koppelen" alleen als er
ongekoppelde regels zijn.

### 4. Aansluiting in `app.js`

- `import { renderUitbesteding } from './ui/uitbesteding.js';`
- navigatie-item `['/uitbesteding', 'Uitbesteding']`, na `Finance`
- route `case '/uitbesteding': return renderUitbesteding(db, { fmtCurrency, escapeHtml });`

Geen events: de tab is alleen-lezen.

### 5. Bugfix: marge per project telt btw mee

`src/app.js:843` telt directe kosten als `Number(f.amount)`, dus inclusief btw,
terwijl de omzet ernaast ex btw is. Bij Tilburg wordt dat € 600 − € 544,50 = € 55,50
in plaats van € 150. Wordt `Number(f.amount) - Number(f.vat_amount || 0)`.

### 6. Test en lint

- `scripts/test-uitbesteding.mjs`: fixture-db, geen netwerk. Dekt de marge-berekening,
  het ex-btw aftrekken van `vat_amount`, meerdere leveranciers op één project,
  ongekoppelde regels, en de totalen.
- `src/ui/uitbesteding.js` toevoegen aan het `lint`-script in `package.json`.
- `CLAUDE.md` en `AGENTS.md`: sectie over de tab, de categorie `Uitbesteding` als
  conventie, en het commando voor de nieuwe test.

## Aan de bouwer gelaten

Opmaak van tegels en tabel binnen de bestaande CSS-klassen, en de precieze
kolombreedtes.
