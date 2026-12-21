import {
  rules,
  types,
  outcomes,
  loadSnapshot,
  review,
  reset,
  summarize,
  groupDays,
  shortDate,
  addDays,
  retained,
  csv,
} from "./model.mjs";
import paths from "./icons.mjs";
const $ = (s) => document.querySelector(s),
  modal = $("#modal");
const icon = (k, n = 18) =>
  k
    ? `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths[k]}</svg>`
    : "";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const btn = (label, action, k = "", cls = "btn", extra = "") =>
  `<button type="button" data-do="${action}" class="${cls}" ${extra}>${icon(k)}${label}</button>`;
const tool = (k, a, t, cls = "") => btn("", a, k, "icon " + cls, `aria-label="${t}" title="${t}"`);
const tile = (k, c) => `<i style="--color:${c}">${icon(k)}</i>`;
const dot = (c) => `<i class="dot" style="background:${c}"></i>`;
const fmt = (n) => n.toLocaleString("en-CA");
const money = (n) =>
  "$" + (n / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = (n) => (n >= 1e8 ? "$" + (n / 1e8).toFixed(2) + "M" : "$" + (n / 1e5).toFixed(1) + "K");
const time = (s) => s.replace("T", " ").slice(0, 16);
const pretty = (s) =>
  s
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
const badge = (s, label = pretty(s)) =>
  `<span class="badge ${s.toLowerCase().replaceAll(" ", "-")}">${label}</span>`;
const pages = {
  overview: ["overview", "Overview"],
  alerts: ["alert", "Alert queue"],
  transactions: ["swap", "Transactions"],
  reviews: ["log", "Review log"],
  rules: ["rules", "Detection rules"],
};
const clean = () => ({
  query: "",
  rule: "",
  priority: "",
  status: "",
  direction: "",
  type: "",
  order: "new",
  page: 0,
});
const ui = { page: "overview", filter: clean(), period: 7, ledger: [], local: true };
let book, key, scope, selected, timer, points;
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => $("#toast").classList.remove("show"), 3200);
}
function nav() {
  const item = (k) =>
    btn(
      pages[k][1] + (k === "alerts" ? `<b>${scope.alerts.length}</b>` : ""),
      "go:" + k,
      pages[k][0],
      "nav",
      ui.page === k ? 'aria-current="page"' : "",
    );
  $("#sidebar").innerHTML =
    `<div class="brand"><img src="./logo.svg" width="34" alt="">LedgerLens${tool("close", "menu", "Close navigation", "mobile")}</div>
 <nav><h2>Workspace</h2>${item("overview")}${item("alerts")}${item("transactions")}${item("reviews")}<h2>Analysis</h2>${item("rules")}</nav>
 <div class="bottom">${btn("Demo guide", "guide", "book", "nav")}
 <a class="nav" href="https://github.com/yuz331/banking-risk-analytics-platform" target="_blank" rel="noopener">${icon("source")}Source code</a>
 ${btn("Reset demo", "reset", "reset", "nav")}</div>
 <div class="analyst"><b>DA</b><div>Demo Analyst<small>Risk operations</small></div></div>`;
  $("#top").innerHTML = `${tool("menu", "menu", "Open navigation", "mobile")}
 ${btn('<span>Search<span class="wide"> alerts, accounts or transactions</span></span><kbd>/</kbd>', "search", "search", "finder")}
 <div class="headRight">${btn('<i class="dot"></i>Sample data', "guide", "", "sample") + tool("help", "guide", "Demo guide")}</div>`;
}
function go(page, filters = {}) {
  modal.close();
  document.body.classList.remove("menu-open");
  ui.page = page;
  ui.filter = { ...clean(), ...filters };
  if (location.hash !== "#" + page) history.pushState(null, "", "#" + page);
  render();
  window.scrollTo(0, 0);
}
function render() {
  scope = summarize(book, ui.from, ui.to);
  nav();
  const title = ui.page === "overview" ? "Risk overview" : pages[ui.page][1];
  document.title = title + " | LedgerLens";
  const range =
    (ui.from === ui.to ? "" : shortDate(ui.from) + " – ") + shortDate(ui.to) + ", " + ui.to.slice(0, 4);
  $("#main").innerHTML = `<div class="pageHead"><h1>${title}</h1><div class="actions">
 ${btn(range + icon("down", 15), "dates", "date") + btn("Export", "export", "save", "btn primary")}</div></div>
 ${ui.local ? "" : "<p>Tab storage is unavailable. Changes will be lost on reload.</p>"}
 ${ui.page === "overview" ? overview() : ui.page === "rules" ? rulePage() : listPage()}`;
  if (ui.page === "rules") simulate();
}
function line(values, color, id, mini = false, scale = 0) {
  const m = mini ? Math.min(...values) : 0,
    span = scale || Math.max(...values) - m || 1;
  const w = mini ? 94 : 600,
    h = mini ? 36 : 200;
  const coords = values.map((n, i) => [
    values.length === 1 ? w / 2 : (i * w) / (values.length - 1),
    mini ? 28 - (24 * (n - m)) / span : h - (h * n) / span,
  ]);
  const d = coords.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2)).join(" ");
  return `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".20"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
 ${values.length === 1 ? `<circle cx="${w / 2}" cy="${coords[0][1]}" r="4" fill="${color}"/>` : `<path d="${d} L${w} ${h} H0Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${mini ? 1.8 : 2.5}" vector-effect="non-scaling-stroke"/>`}`;
}
function overview() {
  const s = scope,
    group = groupDays(s.days, Math.ceil(s.days.length / 20));
  const kpis = [
    [
      "Transactions",
      fmt(s.tx.length),
      "swap",
      "#087f75",
      "transactions",
      (d) => d.count,
      "Posted transactions",
    ],
    [
      "Total volume",
      compact(s.volume),
      "money",
      "#526de1",
      "transactions",
      (d) => d.IN + d.OUT,
      money(s.volume) + " gross (in + out)",
    ],
    ["Open alerts", fmt(s.open), "inbox", "#b5740a", "open", (d) => d.open, "New and in review"],
    [
      "High priority",
      fmt(s.high),
      "flag",
      "#d24c5b",
      "high",
      (d) => d.high,
      "Open alerts with a score of at least 70",
    ],
  ];
  return `<div class="kpis">${kpis
    .map(([name, value, k, c, to, measure, hint], i) =>
      btn(
        `<span>${tile(k, c)}${name}</span><strong>${value}</strong><svg class="spark" viewBox="0 0 96 36" aria-hidden="true">${line(group.map(measure), c, "g" + i, true)}</svg>`,
        "go:" + to,
        "",
        "card metric",
        `title="${hint}" aria-label="${name}: ${value}. ${hint}"`,
      ),
    )
    .join("")}</div>
 <div class="charts">
 <section class="card trend"><div class="row"><h2>Transaction volume</h2>
 <div class="seg">${[1, 7].map((n) => btn(n === 1 ? "Daily" : "Weekly", "period:" + n, "", "", `aria-pressed="${n === ui.period}"`)).join("")}</div></div>
 <div class="legend"><span>${dot("#099789")}Inbound</span><span>${dot("#5474e8")}Outbound</span><span>CAD</span></div>${graph()}</section>
 <section class="card distribution"><div class="row"><h2>Alerts by rule</h2>${tool("rules", "go:rules", "Explore detection rules")}</div>${donut()}</section>
 </div>
 <section class="card recent"><div class="row"><h2>Recent alerts</h2>${btn("View all alerts", "go:alerts", "", "link")}</div>${table(s.alerts.slice(0, 6), "alerts")}</section>`;
}
function donut() {
  const total = scope.alerts.length,
    defs = Object.entries(rules);
  let offset = 0;
  const parts = defs.map(([k, r]) => {
    const share = (scope.counts[k] * 100) / (total || 1),
      len = share - Math.min(0.65, share * 0.12);
    const arc = `<circle cx="65" cy="65" r="54" fill="none" pathLength="100" stroke="${r.color}" stroke-width="17" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${-offset}"/>`;
    offset += share;
    return arc;
  });
  return `<div class="ring"><svg viewBox="0 0 130 130" aria-hidden="true">${parts.join("")}</svg><div><strong>${fmt(total)}</strong>Total alerts</div></div>
 <div class="breakdown">${defs.map(([k, r]) => btn(`${dot(r.color)}${r.name}<b>${scope.counts[k]}</b><span>${((scope.counts[k] * 100) / (total || 1)).toFixed(1)}%</span>`, "rule:" + k, "", "")).join("")}</div>`;
}
function graph() {
  points = groupDays(scope.days, ui.period);
  const peak = Math.max(...points.flatMap((d) => [d.IN, d.OUT]), 100);
  const unit = 10 ** Math.floor(Math.log10(peak / 4));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((i) => i * unit * 4 >= peak) * unit;
  const label = (n) =>
    n === 0 ? "$0" : n >= 1e8 ? "$" + Number((n / 1e8).toFixed(2)) + "M" : "$" + n / 1e5 + "K";
  const count = Math.min(points.length, innerWidth < 600 ? 4 : 6);
  const ticks = Array.from({ length: count }, (_, i) =>
    Math.round((i * (points.length - 1)) / (count - 1 || 1)),
  );
  return `<div class="plot" tabindex="0" role="group" aria-label="Inbound and outbound volumes. Use the arrow keys for exact values.">
 ${[0, 1, 2, 3, 4].map((i) => `<div class="gridLine" style="bottom:${i * 25}%"><span>${label(i * step)}</span></div>`).join("")}
 <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">${
   line(
     points.map((d) => d.IN),
     "#099789",
     "in",
     false,
     step * 4,
   ) +
   line(
     points.map((d) => d.OUT),
     "#5474e8",
     "out",
     false,
     step * 4,
   )
 }</svg>
 ${ticks.map((i) => `<span class="xlabel" style="left:${points.length < 2 ? 50 : (i * 100) / (points.length - 1)}%">${shortDate(points[i].start)}</span>`).join("")}
 <div class="tracker" hidden></div><output hidden></output></div>`;
}
function track(p, index) {
  const i = Math.min(points.length - 1, Math.max(0, index)),
    d = points[i],
    x = points.length === 1 ? 50 : (i * 100) / (points.length - 1);
  const cursor = p.querySelector(".tracker"),
    tip = p.querySelector("output");
  p.dataset.index = i;
  cursor.hidden = tip.hidden = false;
  cursor.style.left = x + "%";
  tip.style.left = "clamp(-28px, calc(" + x + "% - 75px), 100% - 140px)";
  tip.innerHTML = `<b>${shortDate(d.start)}${d.end === d.start ? "" : " – " + shortDate(d.end)}</b><br>In ${money(d.IN)}<br>Out ${money(d.OUT)}<br>${fmt(d.count)} transactions`;
}

const match = (q, ...items) => items.join(" ").toLowerCase().includes(q);
const alertMatch = (a, q) =>
  match(q, a.id, a.uid, a.rule, a.name, a.account, book.accounts[a.account].customer_id);
const txMatch = (t, q) =>
  match(q, t.id, t.account, t.party, t.country, types[t.type], book.accounts[t.account].customer_id);
function filtered() {
  const f = ui.filter,
    q = f.query.trim().toLowerCase();
  if (ui.page === "reviews")
    return scope.alerts
      .flatMap((a) => a.history)
      .filter(
        (r) =>
          (!q || alertMatch(book.byId.get(r.id), q) || match(q, r.notes)) &&
          (!f.status || r.outcome === f.status) &&
          (!f.type || (r.sample ? "sample" : "you") === f.type),
      )
      .sort((a, b) => b.at.localeCompare(a.at));
  const list =
    ui.page === "alerts"
      ? scope.alerts.filter(
          (a) =>
            (!f.status || (f.status === "Open" ? a.status !== "Closed" : a.status === f.status)) &&
            (!f.priority || a.priority === f.priority) &&
            (!f.rule || a.rule === f.rule) &&
            (!q || alertMatch(a, q)),
        )
      : scope.tx.filter(
          (t) =>
            (!f.type || t.type === f.type) &&
            (!f.direction || t.dir === f.direction) &&
            (!f.status || t.alerts.length) &&
            (!q || txMatch(t, q)),
        );
  if (f.order === "old") list.reverse();
  if (f.order === "amount") list.sort((a, b) => b.cents - a.cents);
  if (f.order === "score") list.sort((a, b) => b.score - a.score);
  return list;
}
function table(rows, page) {
  if (!rows.length)
    return `<div class="empty">${icon("inbox", 28)}<h3>No matching records</h3>Try another search or date range.${btn("Clear filters", "clear", "", "link")}</div>`;
  const headers = {
    alerts: ["Alert ID", "Rule", "Account", "Amount", "Priority", "Status", "Detected (UTC)"],
    transactions: [
      "Transaction",
      "Posted (UTC)",
      "Account",
      "Type",
      "Country",
      "Direction",
      "Amount",
      "Alerts",
    ],
    reviews: ["Alert ID", "Reviewed (UTC)", "Reviewer", "Outcome", "Note"],
  }[page];
  return `<div class="tableWrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((a) => {
      const action = (page === "transactions" ? "tx:" : "case:") + a.id;
      const cells = [btn(a.id, action, "", "link")];
      if (page === "alerts")
        cells.push(
          dot(rules[a.rule].color) + a.name,
          a.account,
          money(a.cents),
          badge(a.priority),
          badge(a.status, a.status),
          shortDate(a.time) + ", " + a.time.slice(11, 16),
        );
      if (page === "transactions")
        cells.push(
          time(a.time),
          a.account,
          types[a.type],
          a.country,
          badge(a.dir, a.dir === "IN" ? "Inbound" : "Outbound"),
          money(a.cents),
          a.alerts.length || "–",
        );
      if (page === "reviews")
        cells.push(
          time(a.at),
          a.sample ? "Sample" : "You",
          badge(a.outcome, outcomes[a.outcome]),
          esc(a.notes),
        );
      return `<tr data-do="${action}">${cells.map((s, i) => `<td data-label="${headers[i]}">${s}</td>`).join("")}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function select(k, title, values) {
  return `<select aria-label="${title}" data-filter="${k}">${Object.entries(values)
    .map(([v, s]) => `<option value="${v}" ${ui.filter[k] === v ? "selected" : ""}>${s}</option>`)
    .join("")}</select>`;
}
function listPage() {
  const alerts = ui.page === "alerts",
    log = ui.page === "reviews";
  const hint = alerts
    ? "Amounts show the trigger, the outbound leg or the total for a velocity event. Select a row to review its evidence."
    : log
      ? "Filtered by alert detection date. Practice decisions stay in this tab. Escalations are simulated."
      : "Posted transactions in CAD. Counts include all alerts using the transaction as a trigger or historical evidence.";
  return `<section class="card records"><div class="filters">
 <label class="searchBox">${icon("search")}<input type="search" data-filter="query" aria-label="Filter records" placeholder="${alerts ? "Alert, rule or account" : log ? "Alert, account or note" : "ID, account or country"}" value="${esc(ui.filter.query)}"></label>
 ${
   alerts
     ? select("rule", "Detection rule", {
         "": "All rules",
         ...Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.name])),
       }) +
       select("status", "Status", {
         "": "All statuses",
         Open: "Open",
         New: "New",
         "In review": "In review",
         Closed: "Closed",
       }) +
       select("priority", "Priority", { "": "All priorities", HIGH: "High", MEDIUM: "Medium" })
     : log
       ? select("type", "Reviewer", { "": "All reviewers", you: "Your reviews", sample: "Sample reviews" }) +
         select("status", "Outcome", { "": "All outcomes", ...outcomes })
       : select("direction", "Direction", { "": "All directions", IN: "Inbound", OUT: "Outbound" }) +
         select("type", "Transaction type", { "": "All types", ...types }) +
         select("status", "Alert link", { "": "All records", linked: "Linked to alerts" })
 }
 ${log ? "" : select("order", "Sort order", { new: "Newest first", old: "Oldest first", amount: "Highest amount", ...(alerts ? { score: "Highest score" } : {}) })}
 ${btn("Clear", "clear", "", "link")}</div><p class="hint">${hint}</p><div id="results">${listRows()}</div></section>`;
}
function listRows() {
  const rows = filtered(),
    f = ui.filter,
    size = 12,
    end = Math.ceil(rows.length / size) - 1;
  f.page = Math.max(0, Math.min(end, f.page));
  const start = f.page * size,
    subset = rows.slice(start, start + size);
  return (
    table(subset, ui.page) +
    `<div class="pagination"><span aria-live="polite">${rows.length ? fmt(start + 1) + "–" + fmt(start + subset.length) + " of " : ""}${fmt(rows.length)} records</span>
 ${btn("Previous", "prev", "left", "btn", !f.page ? "disabled" : "") + btn("Next" + icon("right", 16), "next", "", "btn", f.page >= end ? "disabled" : "")}</div>`
  );
}
function rulePage() {
  const { R001: a, R002: b, R003: c, R004: d } = book.config;
  const text = {
    R001: `An outbound e-Transfer or wire exceeds ${money(a.minimum_amount_cents)} and ${a.multiplier}× the median of at least ${a.min_history} prior qualifying transfers in ${a.lookback_days} days.`,
    R002: `At least ${b.min_count} outbound e-Transfers or wires in ${b.window_minutes} minutes. Overlapping windows count as one event.`,
    R003: `An incoming payment of at least ${money(c.minimum_inbound_cents)} is followed within ${c.window_hours} hours by an outbound transfer of at least ${c.outbound_percentage}% of that receipt. Each leg is matched once.`,
    R004: `A foreign wire above ${money(d.minimum_cross_border_cents)} goes to a new country or exceeds ${d.wire_multiplier}× the historical median. Both tests require at least ${d.min_wire_history} outbound wires in the prior ${d.wire_lookback_days} days.`,
  };
  return `<section class="card lab"><div class="row"><h2>Unusual amount simulator</h2>${badge("R001", "R001")}</div>
 <p>Raise either cutoff to see how many alerts would remain in this date range. The original queue stays unchanged.</p>
 <div class="simulation"><div>
 <label>Minimum amount <strong id="floorLabel"></strong><input type="range" id="floor" min="${a.minimum_amount_cents}" max="${a.minimum_amount_cents + 1000000}" step="50000" value="${a.minimum_amount_cents}"></label>
 <label>Median multiplier <strong id="multLabel"></strong><input type="range" id="multiple" min="${a.multiplier}" max="${a.multiplier + 8}" value="${a.multiplier}"></label>
 </div><div id="impact" aria-live="polite"></div></div>
 ${btn("Restore defaults", "defaults", "reset", "link")}</section>
 <div class="ruleGrid">${Object.entries(rules)
   .map(
     ([k, v]) => `<article class="card">
 <div class="row"><h2>${tile(v.icon, v.color)}${v.name}</h2>${badge(k, k)}</div><p>${text[k]}</p>${btn("View " + scope.counts[k] + " alerts " + icon("right", 14), "rule:" + k, "", "link")}</article>`,
   )
   .join("")}</div>`;
}
function simulate() {
  const floor = Number($("#floor").value),
    m = Number($("#multiple").value);
  const count = retained(scope.alerts, book.config.R001, floor, m).length,
    all = scope.counts.R001;
  $("#floorLabel").textContent = "$" + fmt(floor / 100);
  $("#multLabel").textContent = m + "×";
  $("#impact").innerHTML = `<strong>${count} <small>of ${all} alerts retained</small></strong>
 <progress value="${count}" max="${all || 1}"></progress>
 <div>${all ? `${all - count} fewer alerts · ${Math.round(((all - count) * 100) / all)}% reduction` : "No baseline alerts in this period"}</div>`;
}
function show(title, content, drawer = false) {
  document.body.classList.remove("menu-open");
  modal.className = drawer ? "drawer" : "";
  modal.innerHTML = `<div class="modalHead"><h2 id="title">${title}</h2>${tool("close", "close", "Close dialog")}</div><div class="body">${content}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function guide() {
  show(
    "Explore LedgerLens",
    `<p>Select one of four sample cases. Read the rule, inspect a transaction and save a practice decision.</p>
 <div class="options">${["R003", "R002", "R001", "R004"]
   .map((k) => {
     const a = book.alerts.find((a) => a.scenario && a.rule === k);
     return a
       ? btn(
           `${tile(rules[k].icon, rules[k].color)}<span>${a.name}<small>${a.id} · ${a.account} · ${money(a.cents)}</small></span>${icon("right")}`,
           "case:" + a.id,
           "",
           "",
         )
       : "";
   })
   .join("")}</div>
 <h3>About this workspace</h3>
 <p>All ${fmt(book.tx.length)} transactions are synthetic. Python and SQLite produced the alerts. Review history includes illustrative decisions. Scores indicate priority and do not estimate the likelihood of wrongdoing.</p>
 <p>Global search and sample cases span the full quarter. Weekly totals start on the first selected day. The last week may be shorter.</p>
 <p>Your notes stay in this tab. Use Reset demo to clear them. Keep real customer information out of this demo.</p>${btn("Try the rule simulator", "go:rules", "rules", "btn primary")}`,
  );
}
const accountBtn = (id) => btn("View account transactions", "account:" + id, "swap", "link");
const facts = (pairs) =>
  `<dl>${pairs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
function showCase(id) {
  selected = book.byId.get(id);
  const a = selected,
    acc = book.accounts[a.account],
    d = a.details,
    focus = d.trigger_transaction_id || d.outbound_transaction_id;
  const evidence = [...a.evidence]
    .reverse()
    .map((t) =>
      btn(
        `<span>${t.id} · ${types[t.type]}<small>${time(t.time)} · ${t.country} ${focus === t.id ? "· Trigger" : ""}</small></span>
 <b class="${t.dir === "IN" ? "credit" : ""}">${t.dir === "IN" ? "+" : "−"}${money(t.cents)}</b>${icon("right", 15)}`,
        "evidence:" + t.id,
        "",
        "",
      ),
    )
    .join("");
  const metric = d.median_twice_cents
    ? ["Historical median", money(d.median_twice_cents / 2)]
    : a.rule === "R003"
      ? ["Elapsed time", fmt(d.elapsed_seconds / 60) + " min"]
      : ["Transfers", a.evidence.length];
  show(
    a.id + " · " + a.name,
    `<div class="badges">${badge(a.priority, pretty(a.priority) + " priority") + badge(a.status, a.status) + badge(a.rule, a.rule + " · v" + a.version)}<strong>Score ${a.score}</strong></div>
 ${facts([[a.rule === "R002" ? "Event total" : "Outbound amount", money(a.cents)], metric, ["Account", a.account], ["Customer", acc.customer_id], ["Segment", pretty(acc.segment)], ["Detected (UTC)", time(a.time)]])}
 ${accountBtn(a.account)}
 <div class="explain"><h3>Why this was flagged</h3><p>${esc(a.explanation)}</p></div>
 <details open><summary>Transaction evidence (${a.evidence.length})</summary><div class="options evidence">${evidence}</div></details>
 <form id="review"><h3>Record a decision</h3>
 <label>Outcome<select name="outcome"><option value="IN_REVIEW">${a.status === "Closed" ? "Reopen for review" : "In review"}</option>
 <option value="NO_CONCERN">Close · No concern</option><option value="ESCALATE">Close · Escalate for review</option></select></label>
 <label>Review note<textarea name="notes" maxlength="2000" rows="3" placeholder="Summarize the evidence for your decision" required></textarea></label>
 <small>For practice only. Saved in this tab. No escalation is sent.</small>
 <button class="btn primary" type="submit">${icon("check")}Save review</button></form>
 <h3>Review history (${a.history.length})</h3>
 ${a.history.map((r) => `<section class="history"><b>${outcomes[r.outcome]}</b><small>${r.sample ? "Sample" : "You"} · ${time(r.at)} UTC</small><p>${esc(r.notes)}</p></section>`).join("") || "<p>No decisions yet.</p>"}`,
    true,
  );
}
function showTx(id, back) {
  const t = book.transactions.get(id),
    acc = book.accounts[t.account];
  show(
    "Transaction " + id,
    `${back ? btn("Back to " + selected.id, "case:" + selected.id, "left", "link") : ""}
 <div class="amount">${money(t.cents)} ${badge(t.dir, t.dir === "IN" ? "Inbound" : "Outbound")}</div>
 ${facts([
   ["Transaction type", types[t.type]],
   ["Posted (UTC)", t.time],
   ["Account", t.account],
   ["Account type", pretty(acc.account_type)],
   ["Customer", acc.customer_id],
   ["Segment", pretty(acc.segment)],
   ["Counterparty", t.party],
   ["Country", t.country],
 ])}
 ${accountBtn(t.account)}<h3>Related alerts</h3>
 <div class="options">${t.alerts.map((k) => btn(k + " · " + book.byId.get(k).name + icon("right", 15), "case:" + k, "", "")).join("") || "<p>No alerts reference this transaction.</p>"}</div>`,
    true,
  );
}

function dates() {
  show(
    "Date range",
    `<p>Choose dates from the sample quarter. Alert dates use event end times in UTC.</p>
 <div class="presets">${["Full quarter", "January", "February", "March", "Last 30 days", "Last 7 days"].map((s, i) => btn(s, "date:" + i)).join("")}</div>
 <form id="range"><div class="range">${["from", "to"].map((k) => `<label>${pretty(k)}<input name="${k}" type="date" min="${book.first}" max="${book.last}" required value="${ui[k]}"></label>`).join("")}</div>
 <button type="submit" class="btn primary">Apply dates</button></form>`,
  );
}
function setRange(from, to) {
  ui.from = from;
  ui.to = to;
  ui.filter.page = 0;
  modal.close();
  render();
}
function search() {
  show(
    "Search the sample",
    `<label class="searchBox">${icon("search")}<input type="search" id="global" placeholder="Search alerts, accounts or transactions" aria-label="Search sample"></label><div id="found"></div>`,
  );
  $("#global").focus();
  searchResults("");
}
function searchResults(value) {
  const q = value.toLowerCase().trim();
  if (!q) {
    $("#found").innerHTML =
      `<p>Search across the entire quarter. Try A00003, AL-0530 or R004.</p>${btn("Explore sample cases", "guide", "book", "link")}`;
    return;
  }
  const hits = [];
  function add(list, title, action, label) {
    if (list.length)
      hits.push(
        `<h3>${title}</h3><div class="options">${list.map((a) => btn(label(a) + icon("right", 15), action + ":" + a.id, "", "")).join("")}</div>`,
      );
  }
  add(
    Object.keys(book.accounts)
      .filter((k) => match(q, k))
      .slice(0, 3)
      .map((id) => ({ id })),
    "Accounts",
    "account",
    (a) => a.id + " · " + pretty(book.accounts[a.id].segment),
  );
  add(
    book.alerts.filter((a) => alertMatch(a, q)).slice(0, 4),
    "Alerts",
    "case",
    (a) => a.id + " · " + a.name + " · " + a.account,
  );
  add(
    book.tx.filter((t) => txMatch(t, q)).slice(0, 4),
    "Transactions",
    "tx",
    (t) => t.id + " · " + t.account + " · " + money(t.cents),
  );
  $("#found").innerHTML = hits.join("") || "<p>No matching records. Check the ID or try a shorter term.</p>";
}
function download() {
  let rows;
  if (ui.page === "overview")
    rows = [
      ["day_utc", "transactions", "inbound_cad", "outbound_cad", "open_alerts", "high_priority_open"],
      ...scope.days.map((d) => [
        d.date,
        d.count,
        (d.IN / 100).toFixed(2),
        (d.OUT / 100).toFixed(2),
        d.open,
        d.high,
      ]),
    ];
  if (ui.page === "rules")
    rows = [
      [
        "rule_id",
        "name",
        "alerts",
        "parameters",
        "simulation_retained",
        "simulated_minimum_cents",
        "simulated_multiplier",
      ],
      ...Object.entries(rules).map(([k, v]) => [
        k,
        v.name,
        scope.counts[k],
        JSON.stringify(book.config[k]),
        ...(k === "R001"
          ? [$("#impact progress").value, $("#floor").value, $("#multiple").value]
          : ["", "", ""]),
      ]),
    ];
  if (ui.page === "alerts")
    rows = [
      [
        "alert",
        "rule",
        "account",
        "event_end_utc",
        "amount_cad",
        "priority",
        "score",
        "status",
        "evidence_ids",
        "detector_id",
      ],
      ...filtered().map((a) => [
        a.id,
        a.rule,
        a.account,
        a.time,
        (a.cents / 100).toFixed(2),
        a.priority,
        a.score,
        a.status,
        a.evidence.map((t) => t.id).join("|"),
        a.uid,
      ]),
    ];
  if (ui.page === "transactions")
    rows = [
      [
        "transaction",
        "account",
        "posted_utc",
        "amount_cad",
        "direction",
        "type",
        "counterparty",
        "country",
        "alert_ids",
      ],
      ...filtered().map((t) => [
        t.id,
        t.account,
        t.time,
        (t.cents / 100).toFixed(2),
        t.dir,
        t.type,
        t.party,
        t.country,
        t.alerts.join("|"),
      ]),
    ];
  if (ui.page === "reviews")
    rows = [
      ["alert", "reviewed_utc", "reviewer", "outcome", "notes", "detector_id"],
      ...filtered().map((r) => [r.id, r.at, r.sample ? "Sample" : "You", r.outcome, r.notes, r.uid]),
    ];
  if (rows.length === 1) return toast("No matching records to export.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }));
  a.download = `ledgerlens-${ui.page}-${ui.from}-${ui.to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(`Exported ${fmt(rows.length - 1)} rows to CSV.`);
}
document.addEventListener("click", (e) => {
  if (!book) return;
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
    return;
  }
  const el = e.target.closest("[data-do]");
  if (!el) return;
  const [action, id] = el.dataset.do.split(":");
  switch (action) {
    case "go":
      if (id === "open" || id === "high")
        go("alerts", { status: "Open", priority: id === "high" ? "HIGH" : "" });
      else go(id);
      break;
    case "menu":
      document.body.classList.toggle("menu-open");
      break;
    case "guide":
      guide();
      break;
    case "close":
      modal.close();
      break;
    case "search":
      search();
      break;
    case "case":
      showCase(id);
      break;
    case "tx":
    case "evidence":
      showTx(id, action === "evidence");
      break;
    case "rule":
      go("alerts", { rule: id });
      break;
    case "account":
      ui.from = book.first;
      ui.to = book.last;
      go("transactions", { query: id });
      break;
    case "period":
      ui.period = Number(id);
      render();
      $('[data-do="period:' + id + '"]').focus({ preventScroll: true });
      break;
    case "dates":
      dates();
      break;
    case "date": {
      const m = Number(id);
      const from = [
        book.first,
        book.first,
        "2026-02-01",
        "2026-03-01",
        addDays(book.last, -29),
        addDays(book.last, -6),
      ][m];
      setRange(from, m === 1 ? "2026-01-31" : m === 2 ? "2026-02-28" : book.last);
      break;
    }
    case "export":
      download();
      break;
    case "defaults":
      $("#floor").value = book.config.R001.minimum_amount_cents;
      $("#multiple").value = book.config.R001.multiplier;
      simulate();
      break;
    case "clear":
      ui.filter = clean();
      if (!scope.alerts.length && ui.page !== "transactions") {
        ui.from = book.first;
        ui.to = book.last;
      }
      render();
      break;
    case "next":
    case "prev":
      ui.filter.page += action === "next" ? 1 : -1;
      $("#results").innerHTML = listRows();
      $(".records").scrollIntoView({ block: "start" });
      break;
    case "reset":
      show(
        "Reset this demo?",
        `<p>Remove your practice decisions and restore the full sample quarter. Your downloaded files stay on your device.</p><div class="actions">${btn("Cancel", "close") + btn("Reset demo", "confirm", "reset", "btn primary")}</div>`,
      );
      break;
    case "confirm":
      try {
        sessionStorage.removeItem(key);
      } catch {}
      reset(book);
      ui.ledger = [];
      ui.period = 7;
      ui.from = book.first;
      ui.to = book.last;
      go("overview");
      toast("Sample restored.");
      break;
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  t.setCustomValidity?.("");
  if (t.type === "date") t.form.elements.to.setCustomValidity("");
  if (t.id === "global") searchResults(t.value);
  if (t.id === "floor" || t.id === "multiple") simulate();
  if (t.dataset.filter) {
    ui.filter[t.dataset.filter] = t.value;
    ui.filter.page = 0;
    $("#results").innerHTML = listRows();
  }
});
modal.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target,
    values = Object.fromEntries(new FormData(form));
  if (form.id === "range") {
    if (values.from > values.to) {
      form.elements.to.setCustomValidity("Choose an end date on or after the start date.");
      form.reportValidity();
    } else setRange(values.from, values.to);
    return;
  }
  if (form.id === "review") {
    try {
      ui.ledger.push(
        review(book, { ...values, id: selected.id, uid: selected.uid, at: new Date().toISOString() }),
      );
    } catch (err) {
      form.elements.notes.setCustomValidity(err.message);
      form.reportValidity();
      return;
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(ui.ledger));
    } catch {
      ui.local = false;
    }
    modal.close();
    render();
    toast("Review saved for " + selected.id + ".");
  }
});
document.addEventListener("keydown", (e) => {
  if (!book || modal.open) return;
  if (e.key === "Escape") document.body.classList.remove("menu-open");
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest("input,textarea,select")) {
    e.preventDefault();
    search();
  }
  const p = e.target.closest(".plot");
  if (p && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
    e.preventDefault();
    track(p, Number(p.dataset.index ?? -1) + (e.key === "ArrowRight" ? 1 : -1));
  }
});
document.addEventListener("pointermove", (e) => {
  const p = e.target.closest(".plot");
  if (!p) return;
  const r = p.getBoundingClientRect();
  const i = Math.round(((points.length - 1) * (e.clientX - r.left)) / r.width);
  if (String(i) !== p.dataset.index) track(p, i);
});
function hideTip(e) {
  const p = e.target.closest(".plot");
  if (!p || (e.relatedTarget instanceof Node && p.contains(e.relatedTarget))) return;
  delete p.dataset.index;
  p.querySelector("output").hidden = p.querySelector(".tracker").hidden = true;
}
document.addEventListener("pointerout", hideTip);
document.addEventListener("focusout", hideTip);
function route() {
  const name = location.hash.slice(1);
  if (name === "main" && scope) return;
  ui.page = Object.hasOwn(pages, name) ? name : "overview";
  ui.filter = clean();
  modal.close();
  render();
}
window.addEventListener("popstate", () => {
  if (book) route();
});
async function init() {
  const response = await fetch("./snapshot.json");
  if (!response.ok) throw Error("Sample unavailable");
  book = loadSnapshot(await response.json());
  key = "ledgerlens:" + book.profile;
  ui.from = book.first;
  ui.to = book.last;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "[]");
    for (const entry of saved) ui.ledger.push(review(book, entry));
  } catch {
    ui.local = false;
  }
  route();
}
init().catch((e) => {
  console.error(e);
  $("#main").innerHTML =
    '<div class="empty">Could not open the sample. <a href="./">Reload workspace</a></div>';
});
