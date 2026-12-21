"""Build a public, synthetic snapshot without reading local case files."""
import argparse
import csv
import json
import random
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))

from detect_risks import load_parameters, rule_registry
from generate_data import START, TRANSACTION_COLUMNS, create_dataset, timestamp, write_csv
from load_database import load_dataset

ROWS = 50_000
PROFILE = "q1-2026-v1"
ASSETS = ("index.html", "app.mjs", "model.mjs", "styles.css", "logo.svg", "icons.mjs", "_headers")


def examples():
    """Add coverage for less frequent rules without changing the local benchmark."""
    rng = random.Random(238)
    records = []

    def add(account, when, cents, kind="E_TRANSFER", direction="OUT", country="CA"):
        records.append(dict(
            account_id=f"A{account:05d}", transaction_time=timestamp(when),
            amount_cad=f"{cents // 100}.{cents % 100:02d}", transaction_type=kind,
            direction=direction, counterparty_id=f"CP{6000 + len(records):05d}",
            counterparty_country=country, status="POSTED",
        ))

    for account in range(11, 161):
        start = START + timedelta(days=rng.randrange(90), minutes=rng.randrange(420, 1150))
        for i in range(rng.choice([5, 5, 5, 6, 7, 8])):
            add(account, start + timedelta(minutes=i * 7), rng.randrange(16000, 130000))

    for account in range(161, 256):
        start = START + timedelta(days=rng.randrange(89), minutes=rng.randrange(420, 960))
        receipt = rng.randrange(550000, 2200000)
        add(account, start, receipt, "WIRE", "IN")
        add(account, start + timedelta(minutes=rng.randrange(15, 800)),
            receipt * rng.randrange(81, 98) // 100, "WIRE")

    for account in range(256, 321):
        start = START + timedelta(days=rng.randrange(79), minutes=rng.randrange(420, 970))
        for i in range(5):
            add(account, start + timedelta(days=i * 2), rng.randrange(86000, 170000), "WIRE")
        add(account, start + timedelta(days=10), rng.randrange(225000, 790000),
            "WIRE", country=rng.choice(["FR", "DE", "AU", "SG", "CH"]))
    return records


def create_sample(folder):
    extra = examples()
    create_dataset(ROWS - len(extra), seed=42, output_dir=folder, include_r001=True,
                   include_r003=True, include_r004=True)
    path = folder / "transactions.csv"
    with path.open(newline="", encoding="utf-8") as handle:
        records = list(csv.DictReader(handle))
    for i, row in enumerate(extra, len(records) + 1):
        row["transaction_id"] = f"T{i:07d}"
    records.extend(extra)
    records.sort(key=lambda r: (r["transaction_time"], r["transaction_id"]))
    write_csv(path, TRANSACTION_COLUMNS, records)
    db = folder / "banking.db"
    load_dataset(folder, db)
    rules = {}
    for rule, (detect, _, _) in rule_registry().items():
        rules[rule] = load_parameters(rule=rule)
        detect(db, **rules[rule])
    return db, rules


def snapshot():
    with tempfile.TemporaryDirectory() as tmp:
        db, rules = create_sample(Path(tmp))
        with closing(sqlite3.connect(db)) as con:
            con.row_factory = sqlite3.Row
            accounts = {row["account_id"]: dict(row) for row in con.execute("""
                SELECT account_id, customer_id, account_type, segment
                FROM accounts JOIN customers USING (customer_id) ORDER BY account_id
            """)}
            tx = [list(row) for row in con.execute("""
                SELECT transaction_id,account_id,transaction_time,amount_cents,direction,
                       transaction_type,counterparty_id,counterparty_country
                FROM transactions WHERE status='POSTED' ORDER BY transaction_time DESC, transaction_id DESC
            """)]
            evidence = {}
            for row in con.execute("""
                SELECT alert_id, transaction_id FROM alert_transactions JOIN transactions USING(transaction_id)
                ORDER BY transaction_time,transaction_id
            """):
                evidence.setdefault(row[0], []).append(row[1])
            alerts = []
            for row in con.execute("""
                SELECT alert_id,rule_id,rule_version,account_id,event_start_utc,event_end_utc,
                       score,priority,explanation,details_json
                FROM alerts LEFT JOIN alert_details USING(alert_id)
                ORDER BY event_end_utc DESC,alert_id
            """):
                item = dict(row)
                item["details"] = json.loads(item.pop("details_json") or "{}")
                item["evidence"] = evidence[item["alert_id"]]
                alerts.append(item)
            with (Path(tmp) / "injected_scenarios.csv").open(encoding="utf-8") as handle:
                scenarios = {r["rule_id"]: r["transaction_ids"].split("|") for r in csv.DictReader(handle)}
    if len(tx) != ROWS or {a["rule_id"] for a in alerts} != set(rules):
        raise ValueError("Unexpected snapshot coverage")
    return dict(profile=PROFILE, rules=rules, accounts=accounts, transactions=tx,
                alerts=alerts, scenarios=scenarios)


def build(out, archive=None):
    data = snapshot()
    out.mkdir(exist_ok=True, parents=True)
    for name in ASSETS:
        shutil.copyfile(ROOT / "web" / name, out / name)
    (out / "snapshot.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    if archive:
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
            for name in (*ASSETS, "snapshot.json"):
                bundle.write(out / name, name)
    print(f"Built {len(data['transactions']):,} transactions and {len(data['alerts'])} alerts in {out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve", action="store_true", help="Preview on localhost after building")
    parser.add_argument("--zip", action="store_true", help="Package public assets as ledgerlens.zip")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    directory = ROOT / "dist"
    build(directory, ROOT / "ledgerlens.zip" if args.zip else None)
    if args.serve:
        with ThreadingHTTPServer(("127.0.0.1", args.port),
                                 partial(SimpleHTTPRequestHandler, directory=directory)) as server:
            print(f"http://127.0.0.1:{args.port}")
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
