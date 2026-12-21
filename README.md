# LedgerLens · Banking Risk Analytics

[**Launch interactive demo**](https://ledgerlens-risk.pages.dev/) · [Alert queue](https://ledgerlens-risk.pages.dev/#alerts) · [Rule simulator](https://ledgerlens-risk.pages.dev/#rules) · [Case study](docs/portfolio/case_study.md)

[![CI](https://github.com/yuz331/banking-risk-analytics-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/yuz331/banking-risk-analytics-platform/actions/workflows/ci.yml)

Follow a banking alert from the first signal to the transactions behind it. Investigate a case, record a practice decision or test how stricter rules change the review queue. The demo opens with **50,000 synthetic transactions** across 450 accounts. No login, installation or upload is required.

[![LedgerLens risk overview showing quarterly transaction volume and alerts by rule](docs/screenshots/ledgerlens.jpg)](https://ledgerlens-risk.pages.dev/)

## Investigate a case in one minute

1. Choose **Sample data → Rapid in/out** or press `/` and search for `AL-0530`.
2. Inspect the CAD 10,000 receipt and the CAD 8,500 outgoing wire six hours later. The 85% transfer meets the rule. What else would you check before escalating?
3. Open a transaction to inspect its account history. Return to the case via search, choose an outcome and save a note. **Review log → Your reviews** shows your decision. **Reset demo** clears your changes.
4. In [Detection rules](https://ledgerlens-risk.pages.dev/#rules), raise the minimum to CAD 3,000 and the median multiplier to 5. The unusual amount rule retains **228 of 366** alerts. An independent Python scan verifies the exact transaction IDs.

## What the rules detect

| Rule and specification | Signal | Web alerts | Guided case |
| --- | --- | ---: | --- |
| [R001 · Unusual amount](docs/R001_rule_spec.md) | Transfer above CAD 2,000 and 4× its historical median | 366 | AL-0014 |
| [R002 · High velocity](docs/R002_rule_spec.md) | Five or more outgoing transfers in 60 minutes | 151 | AL-0294 |
| [R003 · Rapid in/out](docs/R003_rule_spec.md) | At least 80% of a qualifying receipt moves out within 24 hours | 99 | AL-0530 |
| [R004 · Cross-border wire](docs/R004_rule_spec.md) | International wire with a new destination or unusually large amount | 85 | AL-0062 |

The sample covers January–March 2026. The 701 alerts are **review prompts**. Scores set an illustrative priority. The data has no verified fraud labels, so the project makes no claims about detection accuracy or avoided losses.

## Two ways to run the project

| | Browser demo | Local analyst dashboard |
| --- | --- | --- |
| Interface | HTML, CSS, JavaScript and SVG | Streamlit, pandas and Altair |
| Data | Enriched quarter with 701 alerts | Reproducible benchmark with 282 alerts |
| Decisions | Practice history in the current browser tab | SQLite history with revision checks |
| Best for | Exploring evidence and threshold sensitivity | Running detectors and testing durable case review |

Both use the same Python import, SQLite schema and four [configurable rules](config/rules.json). The web profile adds examples of the less frequent patterns while keeping the total transaction count fixed. See [sample design and metric definitions](docs/web_demo.md).

### Run the web demo locally

Use Python 3.10 or newer from the repository root. Only the Python standard library is needed for this build.

```bash
python build_web.py --serve
```

Open [localhost on port 8080](http://127.0.0.1:8080/). For static hosting, `python build_web.py --zip` produces a deployment archive containing only the public assets and freshly generated sample.

### Run the persistent dashboard and tests

In a Python virtual environment, install the pinned dependencies. Use Node.js 20 or newer for the JavaScript checks. No npm install is needed.

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests
python run_demo.py
```

The full suite includes 99 Python tests. With Node installed, it also runs five JavaScript checks against a freshly built snapshot. The local launcher opens Streamlit on port 8501 and reuses validated data on subsequent runs. For SQL queries, alternative seeds, configuration and batch commands, see the [local reference](docs/local_reference.md).

## Design and evidence

- [Architecture and data flow](docs/portfolio/architecture.md) · [SQL schema](sql/schema.sql) · [Analysis queries](sql/analysis.sql)
- [Business requirements](BRD.md) · [Data dictionary](docs/data_dictionary.md) · [User stories](docs/user_stories.md) · [Traceability](docs/requirements_traceability.md)
- [Web checks and deployment](docs/web_demo.md) · [Local acceptance testing](docs/UAT.md) · [Portfolio guide](docs/portfolio/README.md)

**Scope.** This portfolio prototype uses synthetic records only. It does not connect to banks, execute payments or submit external reports. Keep personal and customer information out of practice notes.
