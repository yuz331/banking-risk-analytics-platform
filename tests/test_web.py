"""Integration coverage for the public sample and its browser model."""
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile

from build_web import ROOT, ASSETS, build
from rule_unusual_amount import find_unusual_amounts


class BrowserDemoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.folder = Path(tmp.name)
        cls.archive = cls.folder / "site.zip"
        cls.snapshot = cls.folder / "snapshot.json"
        (cls.folder / "private.db").write_bytes(b"exclude this")
        build(cls.folder, cls.archive)
        cls.data = json.loads(cls.snapshot.read_text(encoding="utf-8"))

    def test_distribution_and_gross_volume(self):
        data = self.data
        self.assertEqual(len(data["accounts"]), 450)
        self.assertEqual(len({a["customer_id"] for a in data["accounts"].values()}), 300)
        self.assertEqual(len(data["transactions"]), 50_000)
        self.assertEqual(sum(t[3] for t in data["transactions"]), 3_532_978_385)
        self.assertEqual(Counter(a["rule_id"] for a in data["alerts"]),
                         {"R001": 366, "R002": 151, "R003": 99, "R004": 85})

    def test_bundle_only_contains_public_assets(self):
        with ZipFile(self.archive) as package:
            self.assertEqual(set(package.namelist()), {*ASSETS, "snapshot.json"})
            for name in ASSETS:
                self.assertEqual(package.read(name), (ROOT / "web" / name).read_bytes())
                self.assertTrue(package.read(name).strip())
        self.assertEqual(set(self.data), {"profile", "rules", "accounts", "transactions",
                                         "alerts", "scenarios"})

    def test_evidence_and_all_guided_cases_resolve(self):
        data = self.data
        tx = {t[0]: t for t in data["transactions"]}
        self.assertEqual(len(tx), 50_000)
        seen = set()
        for alert in data["alerts"]:
            ids = alert["evidence"]
            self.assertTrue(ids)
            self.assertEqual({tx[i][1] for i in ids}, {alert["account_id"]})
            self.assertEqual(max(tx[i][2] for i in ids), alert["event_end_utc"])
            rule = alert["rule_id"]
            if set(data["scenarios"][rule]) <= set(ids):
                seen.add(rule)
        self.assertEqual(seen, set(data["rules"]))

    def test_stricter_simulation_against_python(self):
        # Re-evaluate all eligible transfers independently of the existing hits.
        accounts = defaultdict(list)
        for tid, aid, time, cents, direction, kind, *_ in reversed(self.data["transactions"]):
            if direction == "OUT" and kind in ("WIRE", "E_TRANSFER"):
                accounts[aid].append(dict(transaction_id=tid, transaction_time=time, amount_cents=cents))
        expected = sorted(
            event["trigger"]["transaction_id"] for rows in accounts.values()
            for event in find_unusual_amounts(rows, minimum_amount_cents=300000, multiplier=5)
            if not event["insufficient_history"]
        )
        self.assertEqual(len(expected), 228)
        # GitHub-hosted runners include Node. A Python-only local run still checks the sample.
        if shutil.which("node") or os.environ.get("GITHUB_ACTIONS") == "true":
            for name in ("app.mjs", "icons.mjs"):
                subprocess.run(["node", "--check", str(ROOT / "web" / name)], check=True)
            subprocess.run(["node", "--test", str(ROOT / "tests" / "web.test.mjs")],
                           env={**os.environ, "RISK_SNAPSHOT": str(self.snapshot),
                                "EXPECTED_R001": json.dumps(expected)}, check=True, timeout=60)
