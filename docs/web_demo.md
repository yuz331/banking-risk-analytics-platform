# Browser demo reference

[Open LedgerLens](https://ledgerlens-risk.pages.dev/) · [Project overview](../README.md)

## Where the numbers come from

[build_web.py](../build_web.py) creates a fresh temporary directory on every run. It starts with the seed-42 generator and the four guided scenarios, then reserves part of the 50,000 rows for additional transfer bursts, one-to-one receipt pairs and foreign wires. The additional generator uses a separate fixed seed of 238. The importer validates the resulting CSVs before any rule runs.

The builder calls the four detectors in [the registry](../src/detect_risks.py) with [the checked-in parameters](../config/rules.json). It exports posted transactions, synthetic account identifiers, alert explanations, rule details and evidence links. It has no input option for an existing database or an analyst's notes. The local [benchmark](local_reference.md) remains separate.

| Profile | Transactions | R001 | R002 | R003 | R004 | Alerts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Web, q1-2026-v1 | 50,000 | 366 | 151 | 99 | 85 | 701 |
| Local, default seed 42 | 50,000 | 277 | 1 | 2 | 2 | 282 |

The short `AL-` numbers are display IDs assigned in event order within this snapshot. Alert exports also include the full detector ID and linked transaction IDs. A transaction may appear in several alerts, including as historical evidence.

## Reading the dashboard

- **Volume** sums posted inbound and outbound amounts once per transaction, in integer CAD cents. Gross volume is CAD 35,329,783.85. The chart starts weekly buckets on the first selected date and includes the last partial bucket.
- **Dates** are inclusive in UTC. Transactions use posting time. Alerts and review log filters use alert event end time. Earlier evidence stays available for context. Global search, account history and the guided cases span the full quarter.
- **Open alerts** include new and in-review cases. **High priority** counts open alerts with a score of at least 70. Daily alert figures reflect the current state of alerts detected on that day. They do not reconstruct a historical backlog.
- **Alert amounts** use the trigger for R001 and R004, the event sum for R002 and the outgoing leg for R003. Summing these values can double-count money.
- **Practice reviews** start with 332 illustrative decisions distributed deterministically by detector ID. The four guided cases start new. Of 701 alerts, 508 are open and 390 are both open and high priority. These statuses are independent of detection.
- **Privacy**. The site loads a public sample and local static assets. Notes are held in session storage when available. Reset restores the illustrative decisions. Closing the tab normally ends the session. CSV exports are separate files on the visitor's device. An escalation only changes the practice record.

## Reproducing the simulator

With the lookback and eligible history fixed, raising a cutoff can only remove hits. The browser compares the transfer in cents to the new floor and tests `2 × amount > multiplier × twice_median`. This preserves half-cent precision and excludes equality. The simulator leaves the original queue and scores unchanged. A lower floor or different lookback would require a new scan.

At CAD 3,000 and 5× the prior median, 228 alerts remain, a decrease of 138 (37.7%). This indicates a change in review volume. Evaluating detection quality would require labelled outcomes and a separate validation period.

[The Python integration test](../tests/test_web.py) reruns the historical detector over all eligible transfers and passes the expected trigger IDs to [the JavaScript suite](../tests/web.test.mjs). Node must be available for cross-language verification. The browser model can also be checked independently.

```bash
python build_web.py --zip
node --test tests/web.test.mjs
```

## Release checklist

1. Run the full suite with dashboard dependencies and Node installed. Run `python build_web.py --serve` to inspect the generated site.
2. Open **Sample data → Rapid in/out**. Confirm that T0036950 and T0037087 are six hours apart. Open a transaction and inspect the account history for A00003.
3. Close AL-0530 with a practice escalation. Expect 507 open alerts and 389 high priority. Reload the same tab. Export the review log, then reset to 508 and 390.
4. Choose **Last 7 days**. Check 43 open alerts and 30 high priority. Switch to the full quarter and reproduce the threshold calculation above.
5. Build `ledgerlens.zip` with `python build_web.py --zip`. Upload this archive as a new production deployment in the existing Cloudflare Pages **ledgerlens-risk** project. The allowlist excludes unrelated files even when the output folder contains other material. Do not publish the repository root.
6. Check the public URL and drill into an alert on desktop and a narrow viewport. The public site uses direct upload. A Git push alone does not replace the hosted snapshot.

All UI assets are local. The selected Lucide icons and their license are in [icons.mjs](../web/icons.mjs).
