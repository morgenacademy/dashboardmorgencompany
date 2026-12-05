#!/usr/bin/env python3
"""Takenlijst van Morgen (dezelfde als het company dashboard).

Gebruik:
  python3 todo.py open [--wie Harmen|Karin]
  python3 todo.py zoek <woorden>
  python3 todo.py add --titel "..." --wie "Harmen|Karin|Harmen & Karin" [--deadline 2027-01-15] [--toelichting "..."] [--portefeuille "..."]
  python3 todo.py klaar <taak-id>

Alleen standaardbibliotheek. Schrijft naar Supabase (tabel tasks) met de
publieke anon-sleutel die het dashboard ook gebruikt.
"""
import argparse
import json
import random
import string
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

URL = "https://jeqvjtnxgxpjviwhjmzr.supabase.co/rest/v1/tasks"
KEY = "sb_publishable_uO70RUh9JTZZEykA_mUyzw_hyMNfi7-"
DASHBOARD = "https://morgendashboard.netlify.app/dashboard#/taken"
EIGENAREN = {"Harmen", "Karin", "Harmen & Karin"}


def call(method, query="", body=None):
    req = urllib.request.Request(
        URL + query,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "apikey": KEY,
            "Authorization": f"Bearer {KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as res:
        txt = res.read().decode()
        return json.loads(txt) if txt else None


def voor(taak, wie):
    return not wie or wie in [x.strip() for x in (taak.get("owner") or "").split("&")]


def regel(t):
    lijst = f" [{t['lijst']}]" if t.get("lijst") else ""
    return f"{t['id']} | {t['title']} | {t.get('owner') or '-'} | {t.get('due_date') or 'geen deadline'}{lijst}"


def open_taken():
    return call("GET", "?select=id,title,owner,due_date,lijst,portfolio,status&status=neq.done&order=due_date.asc.nullslast")


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    o = sub.add_parser("open"); o.add_argument("--wie")
    z = sub.add_parser("zoek"); z.add_argument("woorden", nargs="+")
    a = sub.add_parser("add")
    a.add_argument("--titel", required=True); a.add_argument("--wie", required=True)
    a.add_argument("--deadline"); a.add_argument("--toelichting", default=""); a.add_argument("--portefeuille")
    k = sub.add_parser("klaar"); k.add_argument("id")
    args = p.parse_args()

    if args.cmd == "open":
        taken = [t for t in open_taken() if voor(t, args.wie)]
        los = [t for t in taken if not t.get("lijst")]
        for t in los:
            print(regel(t))
        lijsten = {}
        for t in taken:
            if t.get("lijst"):
                lijsten[t["lijst"]] = lijsten.get(t["lijst"], 0) + 1
        for naam, n in lijsten.items():
            print(f"(lijst {naam}: {n} open, niet los getoond)")
    elif args.cmd == "zoek":
        w = [x.lower() for x in args.woorden if len(x) > 1]
        for t in open_taken():
            if all(x in t["title"].lower() for x in w):
                print(regel(t))
    elif args.cmd == "add":
        if args.wie not in EIGENAREN:
            sys.exit(f"--wie moet een van {sorted(EIGENAREN)} zijn")
        if args.deadline:
            datetime.strptime(args.deadline, "%Y-%m-%d")
        tid = "tsk_" + format(int(time.time() * 1000), "x") + "".join(random.choices(string.ascii_lowercase + string.digits, k=4))
        rij = call("POST", "", {
            "id": tid, "project_id": None, "title": args.titel, "description": args.toelichting,
            "status": "open", "priority": "medium", "due_date": args.deadline, "owner": args.wie,
            "portfolio": args.portefeuille,
        })[0]
        print("Toegevoegd: " + regel(rij))
        print(DASHBOARD)
    elif args.cmd == "klaar":
        rij = call("PATCH", "?id=eq." + urllib.parse.quote(args.id),
                   {"status": "done", "completed_at": datetime.now(timezone.utc).isoformat()})
        if not rij:
            sys.exit(f"Geen taak met id {args.id}")
        print("Afgevinkt: " + rij[0]["title"])


if __name__ == "__main__":
    main()
