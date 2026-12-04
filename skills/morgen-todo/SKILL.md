---
name: morgen-todo
description: Houdt de takenlijst van Morgen bij (dezelfde lijst als het company dashboard en het Teams-weekoverzicht). Gebruik deze skill zodra Harmen of Karin in een gesprek iets noemt dat een todo is ("ik moet nog", "niet vergeten", "volgende week regelen", "kun je me eraan herinneren", actiepunten uit een meeting of mail, een afspraak met een deadline) of iets dat af is ("is verstuurd", "heb ik geregeld", "dat is rond", "gedaan"). Stel dan voor het op de lijst te zetten of af te vinken, en doe dat pas na een ja. Ook bij "wat staat er nog open", "mijn todo's", "zet op de lijst", "vink af".
---

# Morgen-todo

De takenlijst van Morgen staat in Supabase (tabel `tasks`) en is te zien op
https://morgendashboard.netlify.app/dashboard#/taken. Elke maandag komt een
overzicht in het Teams-kanaal. Deze skill zorgt dat todo's uit gesprekken met
Claude daar ook in komen, zonder dat iemand ze overtypt.

## Wanneer voorstellen

Let tijdens het hele gesprek op twee signalen:

1. **Nieuwe todo**: de gebruiker noemt iets wat hij of zij (of de ander) nog moet
   doen, met of zonder datum. Ook actiepunten uit een meetingverslag, mail of
   document dat je samen bekijkt.
2. **Iets is af**: de gebruiker zegt dat iets gedaan, verstuurd, betaald,
   geregeld of besloten is, en dat kan een open taak zijn.

Niet voorstellen bij: vage ideeën zonder actie ("misschien ooit"), taken van
klanten zelf, dingen die binnen dit gesprek al af zijn (zoals een tekst die je
net samen schreef), of als de gebruiker zegt dat het niet hoeft.

## Hoe voorstellen

- Kort, aan het eind van je antwoord, niet als onderbreking. Eén regel per taak.
- Verzamel: bij meerdere todo's in één gesprek doe je één voorstel met een lijstje.
- Formaat: **Op de todolijst zetten?** Titel (eigenaar, deadline).
  Bij afvinken: **Afvinken op de lijst?** Titel van de bestaande taak.
- Schrijf pas na een duidelijke ja. "Ja", "doe maar", "top" telt; stilte niet.
- Vraag het maar één keer per taak. Zegt de gebruiker nee, laat het dan los.

## Velden

- **Titel**: begint met een werkwoord, concreet, max ongeveer 80 tekens.
  Goed: "Offerte Gemeente Tilburg sturen". Niet: "Tilburg".
- **Wie**: `Harmen`, `Karin` of `Harmen & Karin`. Standaard de gebruiker zelf.
  Weet je niet wie de gebruiker is, vraag het één keer.
- **Deadline**: `YYYY-MM-DD`, alleen als die genoemd is of logisch volgt
  ("voor de kerst" = 2026-12-24). Rekenen vanaf de datum van vandaag. Geen
  deadline verzinnen.
- **Toelichting**: optioneel, één of twee zinnen context (bijvoorbeeld de klant
  of waar het vandaan komt).
- **Portefeuille**: alleen als het duidelijk bij een strategische portefeuille
  hoort (Academy, Inspire, Adopt, Build, Leergang procesdenken,
  Bedrijfsvoering, Markt en klanten). Anders leeg laten.

## Uitvoeren

Kies de eerste route die werkt.

### 1. Script (code-uitvoering of terminal)

```bash
python3 scripts/todo.py zoek offerte tilburg          # eerst: bestaat hij al?
python3 scripts/todo.py add --titel "Offerte Gemeente Tilburg sturen" --wie Karin --deadline 2026-12-11 --toelichting "Uit gesprek 4 dec."
python3 scripts/todo.py open --wie Harmen
python3 scripts/todo.py klaar tsk_abc123
```

- Voor je iets toevoegt: `zoek` op twee kernwoorden. Staat er al een open taak
  die hetzelfde is, stel dan voor die te gebruiken in plaats van een dubbele.
- Voor afvinken: `zoek`, en vink alleen af als precies één taak past. Bij meer
  treffers laat je de gebruiker kiezen.
- Taken in een lijst (zoals "Overzetting BV") kun je afvinken, maar voeg geen
  nieuwe taken aan zo'n lijst toe; zet ze als losse taak.

Blokkeert het netwerk de verbinding met `supabase.co`, ga dan naar route 2 of 3.

### 2. Supabase-connector

Als de Supabase-connector er is (project `jeqvjtnxgxpjviwhjmzr`), gebruik
`execute_sql`:

```sql
-- zoeken
select id, title, owner, due_date from tasks where status <> 'done' and title ilike '%tilburg%';
-- toevoegen
insert into tasks (id, project_id, title, description, status, priority, due_date, owner)
values ('tsk_' || substr(md5(random()::text), 1, 12), null, 'Offerte Gemeente Tilburg sturen', 'Uit gesprek 4 dec.', 'open', 'medium', '2026-12-11', 'Karin');
-- afvinken
update tasks set status = 'done', completed_at = now() where id = 'tsk_abc123';
```

### 3. Teams als vangnet

Lukt geen van beide, geef dan de regel die de gebruiker in het Teams-kanaal
kan plakken:

`@Morgen taak Offerte Gemeente Tilburg sturen voor Karin op 11-12`
of `@Morgen klaar offerte tilburg`

## Na het uitvoeren

Bevestig in één regel wat er gebeurd is, met de link naar het dashboard:
"Staat erop: Offerte Gemeente Tilburg sturen (Karin, vr 11 dec)." Geen
uitleg over hoe het technisch ging.

## Schrijfstijl

Nederlands, kort, geen gedachtestreepjes.
