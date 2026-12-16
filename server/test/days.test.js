// The dashboard's days: UTC or Pacific.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import dashboard from "../src/dashboard.js";
import { pacificDay, pacificFlags, pacificMidnight, shift, utcDay } from "../src/days.js";
import { ingest } from "../src/ingest.js";
import { overview, summary } from "../src/queries.js";
import { database } from "./db.js";

const HOUR = 3_600_000;
const id = (n) => `${n}f1c2b3a-1111-4222-8333-444455556666`;
const env = () => ({ DB: database(), APP_KEYS: JSON.stringify({ reader: "k" }) });
const send = (e, time, session, events) => ingest(new Request("https://in.example/v1/events", {
  method: "POST", headers: { "x-stats-key": "k" },
  body: JSON.stringify({ app: "reader", v: "3.0", build: "1", os: "18", lang: "en", pro: "free", device: "iphone", session, events }),
}), e, Date.parse(time));
const first = { n: "first_run", p: { kind: "onboarding" } };
const paywall = { n: "paywall_shown", p: { context: "settings" } };
const bought = { n: "purchase", p: { product: "yearly", context: "settings", outcome: "purchased" } };

test("a Pacific day starts at 07:00 UTC in daylight time, else 08:00, also when the clocks change", () => {
  const start = (day) => new Date(pacificMidnight(day)).toISOString().slice(0, 16);
  assert.equal(start("2026-07-01"), "2026-07-01T07:00");
  assert.equal(start("2026-12-12"), "2026-12-12T08:00");
  assert.equal(start("2026-03-08"), "2026-03-08T08:00");
  assert.equal(start("2026-03-09"), "2026-03-09T07:00");
  assert.equal(start("2026-11-01"), "2026-11-01T07:00");
  assert.equal(start("2026-11-02"), "2026-11-02T08:00");
  for (let day = "2025-01-01"; day < "2028-01-01"; day = shift(day, -1)) {
    assert.equal(pacificDay(pacificMidnight(day)), day);
    assert.equal(pacificDay(pacificMidnight(day) - 1), shift(day, 1));
  }
});

test("Pacific days move sessions, first launches and money; UTC stays as it was", async () => {
  const e = env();
  await send(e, "2026-12-10T07:59:00Z", id(1), [first, paywall]);  // Dec 9 in California
  await send(e, "2026-12-10T08:00:00Z", id(1), [bought]);          // the same session, now Dec 10
  await send(e, "2026-12-10T20:00:00Z", id(2), [first]);
  await send(e, "2026-12-11T03:00:00Z", id(3), [paywall, bought]); // still Dec 10
  const now = Date.parse("2026-12-11T05:00:00Z");
  const view = (zone, day = null, filters = {}) => summary(e, "reader", 7, now, day, filters, zone);

  const utc = await view("utc");
  assert.deepEqual(await summary(e, "reader", 7, now), utc, "UTC unless asked");
  assert.equal(utc.from, "2026-12-05");
  assert.deepEqual(utc.daily, [{ day: "2026-12-10", sessions: 2, firstRuns: 2 }, { day: "2026-12-11", sessions: 1, firstRuns: 0 }]);

  const pt = await view("pt");
  assert.equal(pt.zone, "pt");
  assert.equal(pt.from, "2026-12-04", "today is still Dec 10 in California");
  assert.deepEqual(pt.daily, [{ day: "2026-12-09", sessions: 1, firstRuns: 1 }, { day: "2026-12-10", sessions: 3, firstRuns: 1 }]);
  assert.deepEqual(pt.breakdown.devices, [{ value: "iphone", sessions: 3 }], "once over the period");

  const dec9 = await view("pt", "2026-12-09"), dec10 = await view("pt", "2026-12-10");
  const money = (s) => s.paywalls.map((p) => [p.shown, p.purchased]);
  assert.deepEqual(money(dec9), [[1, 0]]);
  assert.deepEqual(money(dec10), [[1, 2]]);
  const both = await view("pt", null, { ev: JSON.stringify({ e: "first_run", p: {} }) });
  assert.deepEqual(both.daily.map((r) => r.sessions), [1, 2], "an event filter keeps its sessions on every day");

  const o = await overview(e, 7, now, "2026-12-10", {}, "pt");
  const reader = o.perApp.find((a) => a.app === "reader");
  assert.deepEqual([reader.sessions, reader.firstRuns, reader.shown, reader.purchased], [3, 1, 1, 2], "the overview agrees");
});

test("the Pacific period before ends where the period starts", async () => {
  const e = env();
  await send(e, "2026-12-04T07:59:00Z", id(1), [first, paywall]);          // Dec 3: before
  await send(e, "2026-12-04T08:00:00Z", id(2), [paywall]);                 // Dec 4: the period's first day
  await send(e, "2026-11-27T07:59:00Z", id(3), [first, paywall]);          // Nov 26: older than both
  const s = await summary(e, "reader", 7, Date.parse("2026-12-10T20:00:00Z"), null, {}, "pt");
  assert.equal(s.from, "2026-12-04");
  assert.deepEqual(s.daily, [{ day: "2026-12-04", sessions: 1, firstRuns: 0 }]);
  assert.equal(s.paywalls[0].shown, 1);
  assert.deepEqual(s.previous, { sessions: 1, firstRuns: 1, shown: 1, purchased: 0, saw: 1, converted: 0, from: "2026-11-27" });
});

test("a batch still writes one session row, however many Pacific days the session is seen on", async () => {
  const e = env();
  for (const time of ["2026-12-10T07:50:00Z", "2026-12-10T08:10:00Z", "2026-12-10T09:00:00Z"]) await send(e, time, id(1), [first]);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 1);
});

test("Pacific queries read events by the index, never a whole table", async () => {
  const e = env(), prepare = e.DB.prepare;
  let checked = 0;
  e.DB.prepare = (sql) => ({ bind: (...args) => {
    for (const { detail } of e.DB.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...args)) {
      assert.doesNotMatch(detail, /^SCAN (events|sessions)\b/, sql);
      if (/\bevents\b/.test(detail)) assert.match(detail, /INDEX events_app_name_day \(app=\? AND name=\? AND day>/, sql);
      checked++;
    }
    return prepare(sql).bind(...args);
  } });
  const now = Date.UTC(2026, 11, 10, 12), ev = JSON.stringify({ e: "first_run", p: {} });
  await summary(e, "reader", 30, now, null, { ev }, "pt");
  await summary(e, "reader", 30, now, "2026-12-09", {}, "pt");
  await overview(e, 30, now, null, {}, "pt");
  assert.ok(checked >= 10);
});

test("the migration fills in past sessions exactly as ingest would have, and the old ingest still works after it", () => {
  const sql = (name) => readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8");
  const db = new DatabaseSync(":memory:");
  db.exec(sql("0001_initial.sql"));
  const event = db.prepare(`INSERT INTO events (ts, day, app, version, build, os, lang, country, pro, device, session, name, props, at)
    VALUES (?, ?, 'reader', '3.0', '1', '18', 'en', 'US', 'free', 'iphone', ?, ?, '{}', 0)`);
  const oldIngest = `INSERT INTO sessions (app, day, session, version, os, device, country, pro, first_run) VALUES ('reader', ?, ?, '3.0', '18', 'iphone', 'US', 'free', ?)
    ON CONFLICT DO UPDATE SET first_run = MAX(first_run, excluded.first_run)`;
  const expected = new Map();
  const seen = (ts, session, name) => {
    event.run(ts, utcDay(ts), session, name);
    db.prepare(oldIngest).run(utcDay(ts), session, name === "first_run" ? 1 : 0);
    const key = utcDay(ts) + " " + session;
    expected.set(key, (expected.get(key) ?? 0) | pacificFlags(ts, name === "first_run"));
  };
  // Every day through three years of clock changes, around both possible midnights.
  for (let day = "2025-01-01"; day < "2028-01-01"; day = shift(day, -1)) {
    const at = (hour) => Date.parse(day + "T00:00:00Z") + hour * HOUR;
    seen(at(7) - 1, "a", "first_run"); seen(at(7), "b", "first_run"); seen(at(8) - 1, "c", "session_start"); seen(at(8), "d", "first_run");
    seen(at(5), "e", "first_run"); seen(at(12), "e", "session_start");  // across midnight
    seen(at(5), "f", "session_start"); seen(at(12), "f", "first_run");
  }
  db.exec(sql("0002_pacific_days.sql"));
  const stored = db.prepare("SELECT day, session, pacific FROM sessions").all();
  assert.equal(stored.length, expected.size);
  for (const row of stored) assert.equal(row.pacific, expected.get(row.day + " " + row.session), row.day + " " + row.session);
  db.prepare(oldIngest).run("2026-12-12", "g", 1);
  const update = sql("0002_pacific_days.sql").split(";").find((s) => /^UPDATE/m.test(s));
  const plan = db.prepare("EXPLAIN QUERY PLAN " + update.slice(update.indexOf("UPDATE"))).all().map((r) => r.detail);
  assert.ok(plan.some((step) => /^SEARCH sessions USING PRIMARY KEY/.test(step)), plan.join("\n"));
});

test("the API takes tz=pt and ignores any other zone; the page offers and remembers it", async () => {
  const e = { ...env(), DASHBOARD_PASSWORD: "a-long-enough-password" };
  const login = await dashboard.fetch(new Request("https://dash/login", { method: "POST", body: new URLSearchParams({ password: e.DASHBOARD_PASSWORD }) }), e);
  const get = (path) => dashboard.fetch(new Request("https://dash" + path, { headers: { cookie: login.headers.get("set-cookie").split(";")[0] } }), e);
  for (const path of ["/api/overview?days=7", "/api/summary?app=reader"]) {
    assert.equal((await (await get(path + "&tz=pt")).json()).zone, "pt");
    assert.equal((await (await get(path + "&tz=Mars")).json()).zone, "utc");
    assert.equal((await (await get(path)).json()).zone, "utc");
  }
  const html = await (await get("/")).text();
  assert.match(html, /<select id="zone"/);
  assert.match(html, /localStorage\.setItem\("zone"/);
});
