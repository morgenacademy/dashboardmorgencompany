#!/usr/bin/env python3
"""Ritoverzicht zakelijke kilometers als PDF (opzet van "261206 Ritoverzicht 2026 Karin").

Gebruik:
  python3 scripts/ritoverzicht.py ritten.json            # schrijft de PDF in de huidige map
  python3 scripts/ritoverzicht.py ritten.json --uit map/  # of in een andere map
  python3 scripts/ritoverzicht.py --test                 # rekencontrole, schrijft niets

ritten.json:
{
  "periode": "2026-11",            # een maand (JJJJ-MM) of een jaar (JJJJ)
  "persoon": "Karin",
  "kop": "Karin van Tongerlo, Morgen Academy, Vianendreef 86, 4841 LG Prinsenbeek",
  "tarief": 0.25,                  # euro per km
  "toelichting": "Eigen auto, ... ",  # optioneel, komt na de kop
  "opgesteld": "2026-12-01",       # optioneel, standaard vandaag
  "ritten": [
    {"datum": "2026-11-06", "van": "Vianendreef 86, Prinsenbeek",
     "naar": "Onderwijsboulevard 225, 's-Hertogenbosch", "doel": "MKB Boost sessie 1",
     "km": 90}
  ]
}
km is altijd heen en terug (v.v.), tenzij de rit enkele reis was; dat staat dan in "doel".
Bedragen worden per rit op de cent afgerond; het totaal is km-totaal x tarief.
"""
import json
import sys
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli",
           "augustus", "september", "oktober", "november", "december"]


def eur(x):
    """1234.5 -> '1.234,50'"""
    d = Decimal(str(x)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    s = f"{d:,.2f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def km_fmt(x):
    n = Decimal(str(x))
    s = f"{n:,.0f}" if n == n.to_integral() else f"{n:,.1f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def nl_datum(iso):
    j, m, d = iso[:10].split("-")
    return f"{d}-{m}-{j}"


def periode_label(periode):
    if len(periode) == 4:
        return periode
    j, m = periode.split("-")
    return f"{MAANDEN[int(m) - 1]} {j}"


def model(data):
    tarief = Decimal(str(data.get("tarief", 0.25)))
    ritten = sorted(data.get("ritten", []), key=lambda r: r["datum"])
    regels = []
    for r in ritten:
        km = Decimal(str(r["km"]))
        regels.append({**r, "km": km, "bedrag": (km * tarief).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)})
    totaal_km = sum((r["km"] for r in regels), Decimal(0))
    totaal = (totaal_km * tarief).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return {"tarief": tarief, "regels": regels, "totaal_km": totaal_km, "totaal": totaal}


def bestandsnaam(data, m):
    opgesteld = data.get("opgesteld") or date.today().isoformat()
    yymmdd = opgesteld[2:4] + opgesteld[5:7] + opgesteld[8:10]
    return f"{yymmdd} Ritoverzicht {periode_label(data['periode'])} {data.get('persoon', 'Karin')} EUR {eur(m['totaal'])}.pdf"


def render(data, uitmap="."):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    m = model(data)
    pad = Path(uitmap) / bestandsnaam(data, m)
    opgesteld = data.get("opgesteld") or date.today().isoformat()

    st = getSampleStyleSheet()
    titel = ParagraphStyle("t", parent=st["Title"], fontName="Helvetica-Bold", fontSize=16)
    tekst = ParagraphStyle("p", parent=st["Normal"], fontName="Helvetica", fontSize=9, leading=12)
    cel = ParagraphStyle("c", parent=tekst, fontSize=8.5, leading=10.5)
    kop = ParagraphStyle("k", parent=cel, fontName="Helvetica-Bold")

    doc = SimpleDocTemplate(str(pad), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=16 * mm,
                            title=f"Ritoverzicht {periode_label(data['periode'])}")
    els = [Paragraph(f"Ritoverzicht zakelijke kilometers {periode_label(data['periode'])}", titel)]
    intro = f"{data.get('kop', '')}. Vergoeding € {eur(m['tarief'])} per km."
    if data.get("toelichting"):
        intro += " " + data["toelichting"]
    intro += f" Opgesteld {nl_datum(opgesteld)} uit de agenda."
    els += [Paragraph(intro, tekst), Spacer(1, 6 * mm)]

    rows = [[Paragraph(h, kop) for h in ["Datum", "Van", "Naar", "Doel", "km", "€"]]]
    for r in m["regels"]:
        rows.append([Paragraph(nl_datum(r["datum"]), cel), Paragraph(r["van"], cel),
                     Paragraph(r["naar"], cel), Paragraph(r.get("doel", ""), cel),
                     km_fmt(r["km"]), eur(r["bedrag"])])
    rows.append(["", "", "", Paragraph("Totaal", kop), km_fmt(m["totaal_km"]), eur(m["totaal"])])
    if not m["regels"]:
        rows.insert(1, ["", Paragraph("Geen zakelijke ritten in deze periode.", cel), "", "", "0", "0,00"])

    t = Table(rows, colWidths=[20 * mm, 38 * mm, 46 * mm, 44 * mm, 12 * mm, 14 * mm], repeatRows=1)
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eeeeee")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (4, 0), (5, -1), "RIGHT"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("FONTNAME", (4, -1), (5, -1), "Helvetica-Bold"),
    ]))
    els.append(t)
    els += [Spacer(1, 5 * mm),
            Paragraph(f"Totaal {periode_label(data['periode'])}: {km_fmt(m['totaal_km'])} km × € {eur(m['tarief'])} = € {eur(m['totaal'])}", kop)]
    doc.build(els)
    return pad, m


def test():
    d = {"periode": "2026-11", "persoon": "Karin", "tarief": 0.25, "opgesteld": "2026-12-01",
         "ritten": [{"datum": "2026-11-27", "van": "a", "naar": "b", "km": 90},
                    {"datum": "2026-11-06", "van": "a", "naar": "b", "km": 90},
                    {"datum": "2026-11-16", "van": "a", "naar": "b", "km": 50}]}
    m = model(d)
    assert m["totaal_km"] == 230 and str(m["totaal"]) == "57.50", m
    assert [r["datum"] for r in m["regels"]] == ["2026-11-06", "2026-11-16", "2026-11-27"]
    assert bestandsnaam(d, m) == "261201 Ritoverzicht november 2026 Karin EUR 57,50.pdf", bestandsnaam(d, m)
    assert eur(1234.5) == "1.234,50" and eur(645.5) == "645,50"
    assert periode_label("2027") == "2027"
    leeg = model({"periode": "2027-01", "ritten": []})
    assert leeg["totaal"] == 0
    print("ok: ritoverzicht")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--test"]:
        test()
        sys.exit(0)
    if not args:
        print(__doc__)
        sys.exit(1)
    uit = args[args.index("--uit") + 1] if "--uit" in args else "."
    with open(args[0], encoding="utf-8") as f:
        pad, m = render(json.load(f), uit)
    print(f"{pad}  ({km_fmt(m['totaal_km'])} km, € {eur(m['totaal'])})")
