export const rules = {
  R001: { name: "Unusual amount", color: "#0a9b8b", icon: "money" },
  R002: { name: "High velocity", color: "#5474e8", icon: "speed" },
  R003: { name: "Rapid in/out", color: "#9673dc", icon: "swap" },
  R004: { name: "Cross-border wire", color: "#f0ad48", icon: "globe" },
};
export const outcomes = { IN_REVIEW: "In review", NO_CONCERN: "No concern", ESCALATE: "Escalated" };
export const types = {
  E_TRANSFER: "e-Transfer",
  ATM_WITHDRAWAL: "ATM withdrawal",
  WIRE: "Wire",
  CASH_DEPOSIT: "Cash deposit",
  DIRECT_DEPOSIT: "Direct deposit",
  BILL_PAYMENT: "Bill payment",
  DEBIT_PURCHASE: "Debit purchase",
};
const day = (s) => s.slice(0, 10);
export const addDays = (d, n) =>
  new Date(Date.parse(day(d) + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const shortDate = (s) =>
  new Date(day(s) + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
export function loadSnapshot(data) {
  const tx = data.transactions.map(([id, account, time, cents, dir, type, party, country]) => ({
    id,
    account,
    time,
    cents,
    dir,
    type,
    party,
    country,
    alerts: [],
  }));
  const transactions = new Map(tx.map((t) => [t.id, t]));
  const alerts = data.alerts.map((r, i) => {
    const {
      account_id: account,
      rule_id: rule,
      event_end_utc: time,
      priority,
      score,
      details,
      alert_id: uid,
    } = r;
    const id = "AL-" + String(data.alerts.length - i).padStart(4, "0");
    const evidence = r.evidence.map((k) => transactions.get(k));
    if (!evidence.length || evidence.some((t) => !t || t.account !== account))
      throw Error("Invalid evidence");
    const trigger = transactions.get(details.trigger_transaction_id || details.outbound_transaction_id);
    const cents = rule === "R002" ? evidence.reduce((s, t) => s + t.cents, 0) : trigger.cents;
    evidence.forEach((t) => t.alerts.push(id));
    const scenario = data.scenarios[rule]?.every((k) => r.evidence.includes(k));
    return {
      id,
      uid,
      version: r.rule_version,
      name: rules[rule].name,
      rule,
      account,
      time,
      priority,
      score,
      cents,
      details,
      evidence,
      scenario,
      explanation: r.explanation,
      history: [],
      status: "New",
    };
  });
  // Deterministic practice decisions, independent of the detector and local database.
  for (const a of alerts) {
    const bucket = parseInt(a.uid.slice(-4), 16) % 10;
    if (bucket > 4 || a.scenario) continue;
    const outcome = bucket >= 3 ? "IN_REVIEW" : bucket === 0 ? "ESCALATE" : "NO_CONCERN";
    const notes = {
      IN_REVIEW: "Compare the evidence with earlier account activity.",
      ESCALATE: "Request a second review of the transaction pattern.",
      NO_CONCERN: "No further action in this practice case.",
    }[outcome];
    const at = new Date(Date.parse(a.time.replace(" ", "T") + "Z") + 900000).toISOString();
    apply(a, { id: a.id, uid: a.uid, at, outcome, notes, sample: true });
  }
  return {
    profile: data.profile,
    config: data.rules,
    accounts: data.accounts,
    transactions,
    tx,
    alerts,
    byId: new Map(alerts.map((a) => [a.id, a])),
    first: day(tx.at(-1).time),
    last: day(tx[0].time),
  };
}
function apply(a, r) {
  a.history.unshift(r);
  a.status = r.outcome === "IN_REVIEW" ? "In review" : "Closed";
}
export function review(book, entry) {
  const a = book.byId.get(entry?.id);
  if (
    !a ||
    a.uid !== entry.uid ||
    !Object.hasOwn(outcomes, entry.outcome) ||
    typeof entry.notes !== "string" ||
    !entry.notes.trim() ||
    entry.notes.length > 2000 ||
    typeof entry.at !== "string" ||
    !Number.isFinite(Date.parse(entry.at))
  )
    throw Error("Enter a valid review with a note between 1 and 2,000 characters.");
  const saved = { id: a.id, uid: a.uid, at: entry.at, outcome: entry.outcome, notes: entry.notes.trim() };
  apply(a, saved);
  return saved;
}
export function reset(book) {
  for (const a of book.alerts) {
    const sample = a.history.find((r) => r.sample);
    a.history = [];
    a.status = "New";
    if (sample) apply(a, sample);
  }
}
export function summarize(book, from = book.first, to = book.last) {
  const days = new Map();
  for (let d = from; d <= to; d = addDays(d, 1))
    days.set(d, { date: d, IN: 0, OUT: 0, count: 0, open: 0, high: 0 });
  const tx = book.tx.filter((t) => days.has(day(t.time))),
    alerts = book.alerts.filter((a) => days.has(day(a.time)));
  const counts = Object.fromEntries(Object.keys(rules).map((k) => [k, 0]));
  let volume = 0,
    open = 0,
    high = 0;
  for (const t of tx) {
    const d = days.get(day(t.time));
    d[t.dir] += t.cents;
    d.count++;
    volume += t.cents;
  }
  for (const a of alerts) {
    counts[a.rule]++;
    if (a.status === "Closed") continue;
    const d = days.get(day(a.time));
    d.open++;
    open++;
    if (a.priority === "HIGH") {
      d.high++;
      high++;
    }
  }
  return { tx, alerts, counts, days: [...days.values()], volume, open, high };
}
export function groupDays(days, size) {
  if (!Number.isInteger(size) || size < 1) throw Error("Invalid group size");
  const result = [];
  for (let i = 0; i < days.length; i += size) {
    const part = days.slice(i, i + size),
      row = { start: part[0].date, end: part.at(-1).date };
    for (const k of ["IN", "OUT", "count", "open", "high"]) row[k] = part.reduce((s, d) => s + d[k], 0);
    result.push(row);
  }
  return result;
}
// Higher thresholds can only remove hits. Historical medians stay unchanged.
export function retained(alerts, baseline, floor, multiplier) {
  if (
    !Number.isSafeInteger(floor) ||
    floor < baseline.minimum_amount_cents ||
    !Number.isInteger(multiplier) ||
    multiplier < baseline.multiplier
  )
    throw Error("Only stricter thresholds are supported");
  return alerts.filter(
    (a) => a.rule === "R001" && a.cents > floor && 2 * a.cents > multiplier * a.details.median_twice_cents,
  );
}
export function csv(rows) {
  return (
    rows
      .map((row) =>
        row
          .map((value) => {
            let s = String(value ?? "");
            if (typeof value === "string" && /^\s*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}
