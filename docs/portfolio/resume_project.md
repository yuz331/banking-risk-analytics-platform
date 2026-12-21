# Project wording for applications

**LedgerLens | Banking Transaction Monitoring and Risk Analytics**

Python, SQL, SQLite, JavaScript, Streamlit · October–December 2026
[Interactive demo](https://ledgerlens-risk.pages.dev/) · [Source](https://github.com/yuz331/banking-risk-analytics-platform)

## Business analyst

- Translated a simulated transaction review process into a requirements document, data dictionary, user stories and acceptance tests.
- Designed an alert queue with linked evidence, review outcomes and a persistent SQLite history for the local dashboard.
- Modelled how stricter transfer thresholds change review volume and validated the resulting transaction IDs against a full Python scan.

## Risk and data analytics

- Built a reproducible Python and SQLite pipeline for 50,000 synthetic transactions across 450 accounts, with validated imports and exact cent-based comparisons.
- Implemented four explainable rules covering unusual amounts, transfer velocity, rapid fund movements and cross-border wires.
- Published an interactive dashboard with transaction drill-down, date filters, review history and a threshold simulator.

## One line

Built a banking risk dashboard for 50,000 synthetic transactions with four explainable Python and SQL monitoring rules, linked evidence and interactive case review.

## Evidence

The [sample profile](../web_demo.md) explains the 701 alerts, the independent threshold check and the difference between simulated reviews and local persistence. The project measures functional behaviour on synthetic records. Production adoption, fraud accuracy and operational savings have not been evaluated.
