---
name: morgen-ritten
description: Zorgt dat elke zakelijke afspraak van Karin met een rit een van- en naar-adres en km in de agenda heeft, en maakt het ritoverzicht (km × € 0,25) per maand. Gebruik bij elke afspraak op locatie die je inboekt of bespreekt, en bij "ritten", "kilometers", "km-vergoeding", "ritoverzicht".
---

# Morgen-ritten

Karin declareert haar zakelijke kilometers met een ritoverzicht. Dat overzicht
wordt elke maand uit haar Morgen-agenda (Microsoft 365, karin@morgenacademy.nl)
gehaald. Dat werkt alleen als elke afspraak met een rit zegt waar ze vandaan
reed, waar naartoe, en hoeveel km dat heen en terug was. Deze skill zorgt
daarvoor, en maakt het overzicht.

## 1. Bij elke inboeking: van, naar en km vastleggen

Geldt zodra je voor Karin een afspraak maakt of wijzigt in Outlook, of ze een
afspraak noemt die niet online is (een adres, een plaats, een klant op locatie,
"ik moet naar ...").

1. **Is het een zakelijke rit voor Morgen?** Online (Teams, Meet, Zoom) is geen
   rit. Afspraken voor Avans (Karins andere werk, adressen als HF302 of LD310,
   deelnemer `km.vantongerlo@avans.nl`) en privé tellen niet. Twijfel? Vraag het
   één keer.
2. **Vraag van en naar**, in één zin, met een voorstel:
   "Rij je vanaf huis (Vianendreef 86, Prinsenbeek) naar <adres>, en weer terug?"
   - Van: standaard huis, Vianendreef 86, 4841 LG Prinsenbeek.
   - Naar: het volledige adres (straat, nummer, plaats). Staat alleen een
     plaats of een bedrijfsnaam in de afspraak, vraag of zoek het adres op en
     laat het bevestigen.
   - Komt ze van een andere afspraak, of rijdt ze door, dan is het een
     rondrit: noteer de route (A → B → C → A).
3. **Km**: heen en terug, afgerond op hele km. Neem een bekende afstand uit de
   tabel hieronder, of schat de route over de weg en zeg erbij dat het een
   schatting is. Karin mag het aanpassen. Wat zij zegt, wint.
4. **Schrijf het in de afspraak**, altijd in deze vorm:
   - Locatie: het naar-adres.
   - Bovenaan de beschrijving één regel:
     `Rit: Vianendreef 86, Prinsenbeek → Onderwijsboulevard 225, 's-Hertogenbosch · 90 km v.v.`
     Enkele reis: `· 45 km enkel`. Rondrit: `Rit: A → B → C → A · 130 km`.
   - Wijzig alleen de afspraak die je inboekt. Bij een uitnodiging van een
     ander kan dat niet altijd: zet het dan in een eigen agenda-item
     "Rit <plaats>" op dezelfde dag (vrij/free), met dezelfde regel.

Vraag het per afspraak één keer. Zegt Karin dat het geen rit is, laat het los.

### Bekende afstanden vanaf Prinsenbeek (heen en terug)

| Bestemming | km v.v. |
|---|---|
| Breda centrum, Teteringsedijk (MAEK) | 16–20 |
| Den Hout | 30 |
| Oosterhout (PharmaPartners) | 30 |
| Tilburg | 50 |
| 's-Hertogenbosch (AgriFood Capital Plaza, Hambaken, Hinthamerstraat) | 90 |
| Rotterdam | 100 |
| Molenaarsgraaf | 100 |
| Utrecht / Nieuwegein | 160 |
| Amsterdam | 210 |

Komt er een nieuwe vaste bestemming bij, voeg hem hier toe.

## 2. Ritoverzicht per maand

Een geplande taak draait op de 1e van elke maand en maakt het overzicht van de
vorige maand. Handmatig kan het ook ("maak het ritoverzicht van november").

1. Haal alle agenda-items van die maand op (`outlook_calendar_search`, query `*`,
   blader tot het eind). Kijk in Karins eigen agenda; afspraken van
   `totmorgen@morgenacademy.nl` en `ai@morgencompany.com` staan daar ook in.
2. **Ritten** = items met een `Rit:`-regel (lees de volledige beschrijving met
   `read_resource` als de samenvatting is afgekapt). Neem van, naar en km
   letterlijk over. Dubbele items op dezelfde dag naar dezelfde plek
   (uitnodiging plus eigen item, "Reistijd ..."-blokken) tellen één keer.
3. **Te checken** = items op een fysieke locatie zonder `Rit:`-regel, die
   zakelijk lijken (niet Avans, niet online, niet privé). Die gaan **niet** in
   de PDF. Zet ze in je samenvatting met een voorstel (van, naar, km) zodat
   Karin ze kan bevestigen; daarna maak je het overzicht opnieuw.
4. Bouw het overzicht met het script uit de dashboard-repo:
   ```bash
   python3 scripts/ritoverzicht.py ritten.json --uit /tmp/rit
   ```
   `ritten.json` (zie de uitleg bovenin het script):
   `periode` (`2026-11`), `persoon` (`Karin`), `tarief` (`0.25`),
   `kop` (`Karin van Tongerlo, Morgen Academy, Vianendreef 86, 4841 LG Prinsenbeek`),
   `toelichting`, en `ritten` met `datum`, `van`, `naar`, `doel`, `km`.
   Het script rekent per rit km × tarief en geeft de bestandsnaam:
   `JJMMDD Ritoverzicht <maand> <jaar> Karin EUR x,xx.pdf` (JJMMDD = opsteldatum),
   dezelfde opzet als `261206 Ritoverzicht 2026 Karin EUR 645,50.pdf`.
   Geen ritten? Dan toch een overzicht met € 0,00, zodat de maand afgesloten is.
5. Zet de PDF in de map (zie hieronder) met `sharepoint_upload_file`. Bestaat er
   al een overzicht van die maand, vervang het dan alleen als Karin dat zegt;
   anders `conflictBehavior: rename`.
6. Meld kort: aantal ritten, km, bedrag, link naar de PDF, en de lijst "te checken".

### Tarief en map

- **Tarief**: € 0,25 per km in 2026 (IB-ondernemer, Staatscourant 21-05-2026,
  terugwerkend tot 01-01-2026) en ook in 2027, tenzij Karin anders zegt.
- **Map 2026**: SharePoint-site Morgen, documentbibliotheek, map
  `Morgen intern/Admin/Finance/Crediteuren/<jaar> Q<n> Karin`
  (driveId `b!tdlxdZQRc0id8nxp0o0NVZa_GF290ipLkQrvtFw8W0cWECfTNc4MToKq_QC1y_Xz`).
  Ontbreekt de kwartaalmap, maak hem aan met `sharepoint_create_folder`.
- **Map 2027**: Karin werkt vanaf 1-1-2027 via haar eigen BV. Gebruik de map die
  in de geplande taak staat; staat daar niets, vraag het voor je iets uploadt.
- Het ritoverzicht is alleen een overzicht. Boek niets in Supabase of in de
  administratie zonder dat Karin het vraagt.
