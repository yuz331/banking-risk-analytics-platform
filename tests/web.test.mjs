import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadSnapshot, review, reset, summarize, groupDays, retained, csv } from "../web/model.mjs";
const raw = JSON.parse(
  readFileSync(process.env.RISK_SNAPSHOT || new URL("../dist/snapshot.json", import.meta.url)),
);
const book = loadSnapshot(raw);
test("quarter, last week and single day use inclusive UTC boundaries", () => {
  const s = summarize(book);
  assert.deepEqual([s.days.length, s.open, s.high], [90, 508, 390]);
  const weeks = groupDays(s.days, 7);
  assert.equal(weeks.length, 13);
  assert.equal(weeks.at(-1).end, book.last);
  assert.equal(
    weeks.reduce((n, d) => n + d.IN + d.OUT, 0),
    s.volume,
  );
  assert.throws(() => groupDays(s.days, 0));
  const week = summarize(book, "2026-03-25", book.last);
  assert.deepEqual([week.open, week.high], [43, 30]);
  assert.equal(summarize(book, book.last, book.last).days.length, 1);
});
test("evidence is bidirectional and sample amounts reconcile", () => {
  const a = book.byId.get("AL-0530");
  assert.ok(a.scenario);
  assert.deepEqual(
    a.evidence.map((t) => t.cents),
    [1000000, 850000],
  );
  assert.equal(a.cents, 850000);
  assert.equal(a.details.elapsed_seconds, 21600);
  for (const a of book.alerts) for (const t of a.evidence) assert.ok(t.alerts.includes(a.id));
});
test("reject stale or empty notes and preserve original sample decisions on reset", () => {
  const a = book.byId.get("AL-0530");
  const r = {
    id: a.id,
    uid: a.uid,
    notes: "Review outflow",
    outcome: "ESCALATE",
    at: "2026-12-20T20:00:00Z",
  };
  for (const change of [
    { notes: " " },
    { notes: "x".repeat(2001) },
    { uid: "stale" },
    { outcome: "OTHER" },
    { at: "invalid" },
  ])
    assert.throws(() => review(book, { ...r, ...change }));
  assert.equal(a.history.length, 0);
  review(book, r);
  assert.equal(summarize(book).high, 389);
  review(book, { ...r, outcome: "IN_REVIEW" });
  assert.equal(a.history.length, 2);
  assert.equal(summarize(book).open, 508);
  reset(book);
  assert.equal(a.status, "New");
  assert.equal(book.alerts.flatMap((a) => a.history).length, 332);
});
test("strict thresholds reproduce a full detector rerun without mutating the queue", () => {
  const base = book.config.R001;
  const ids = retained(book.alerts, base, 300000, 5)
    .map((a) => a.details.trigger_transaction_id)
    .sort();
  assert.equal(ids.length, 228);
  if (process.env.EXPECTED_R001) assert.deepEqual(ids, JSON.parse(process.env.EXPECTED_R001));
  assert.equal(retained(book.alerts, base, 200000, 4).length, 366);
  assert.throws(() => retained([], base, 199999, 4));
  const item = { rule: "R001", cents: 300000, details: { median_twice_cents: 120000 } };
  assert.equal(retained([item], base, 300000, 4).length, 0);
  assert.equal(retained([item], base, 200000, 5).length, 0);
});
test("CSV quotes newlines and prefixes spreadsheet formulas", () => {
  assert.equal(csv([['a,"\nb', " =2+2", "@sum", 42]]), '"a,""\nb","\' =2+2","\'@sum","42"\r\n');
});
