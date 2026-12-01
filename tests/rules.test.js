// Rules tests (run: node --test tests/rules.test.js). Python's test suite runs these too.
const test = require("node:test");
const assert = require("node:assert");
const E = require("../ui/web/econ.js");
const { simulate } = require("../tools/simulate.js");

const reviewsPaid = (ev) => ev.filter((e) => e.type === "review").reduce((t, e) => t + e.n, 0);

test("first run pays today's reviews but not your history", () => {
  const S = E.newState();
  const ev = E.syncDays(S, 500, { 498: 300, 499: 200, 500: 40 });
  assert.strictEqual(reviewsPaid(ev), 40);
  assert.strictEqual(S.ankiDay, 500);
  assert.strictEqual(S.today, 40);
});

test("re-reading the log never pays twice", () => {
  const S = E.newState();
  E.syncDays(S, 500, { 500: 40 });
  const credits = S.credits;
  assert.strictEqual(E.syncDays(S, 500, { 500: 40 }).length, 0);
  assert.strictEqual(S.credits, credits);
  assert.strictEqual(reviewsPaid(E.syncDays(S, 500, { 500: 55 })), 15);
  assert.strictEqual(S.today, 55);
});

test("phone reviews that sync late are still paid, once", () => {
  const S = E.newState();
  E.syncDays(S, 500, { 500: 10 });
  E.syncDays(S, 501, { 500: 10, 501: 5 });       // day 500 closed
  const ev = E.syncDays(S, 501, { 500: 30, 501: 5 });  // phone sync adds 20 to day 500
  assert.strictEqual(reviewsPaid(ev), 20);
  assert.strictEqual(reviewsPaid(E.syncDays(S, 501, { 500: 30, 501: 5 })), 0);
});

test("finished days are closed in order: streaks and raids", () => {
  const S = E.newState();
  E.syncDays(S, 500, { 500: 50 });
  const ev = E.syncDays(S, 504, { 500: 50, 501: 50, 502: 70, 503: 0 });
  const ends = ev.filter((e) => e.type === "endDay").map((e) => e.day);
  assert.deepStrictEqual(ends, [500, 501, 502, 503]);
  assert.strictEqual(S.day, 5);
  assert.strictEqual(S.streak, 0);                 // day 503 had no reviews
  assert.ok(S.lastRaid, "the day-3 raid landed");
  assert.strictEqual(S.lastRaid.frac, 1);           // 70 cards on raid day = full shields
});

test("old day records are forgotten", () => {
  const S = E.newState();
  E.syncDays(S, 500, { 500: 5 });
  E.syncDays(S, 560, { 560: 1 });
  assert.ok(!("500" in S.credited));
  assert.strictEqual(S.ankiDay, 560);
});

test("pacing: the galaxy takes about 3 to 6 months at 100 to 200 cards a day", () => {
  const slow = simulate(100).days, fast = simulate(200).days;
  assert.ok(slow >= 90 && slow <= 185, `100/day took ${slow} days`);
  assert.ok(fast >= 90 && fast <= 185, `200/day took ${fast} days`);
});

// ---- saves from released versions must keep working in every later version
const fs = require("node:fs");
const path = require("node:path");
const savedAt = (v) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", `save-${v}.json`), "utf8"));

test("a save from 2.0 still loads and plays, with nothing lost", () => {
  const old = savedAt("2.0");
  const before = JSON.parse(JSON.stringify(old));
  const S = E.migrate(old);
  // everything the player had is untouched
  ["credits", "cards", "day", "streak", "colonies", "fleet", "captured", "crew", "pods", "commander", "credited", "ankiDay"].forEach((k) =>
    assert.deepStrictEqual(S[k], before[k], k));
  // and the game carries on: reviews pay out, days close, building works
  const credits = S.credits;
  E.syncDays(S, before.ankiDay + 1, { [before.ankiDay + 1]: 80 });
  assert.ok(S.credits > credits);
  assert.ok(E.nextTarget(S));
});

test("keys added after a save was made get their starting values", () => {
  const old = savedAt("2.0");
  ["bestStreak", "raidsBlocked", "wonAt", "bright", "music", "sound", "fx"].forEach((k) => delete old[k]);
  const S = E.migrate(old);
  const fresh = E.newState();
  Object.keys(fresh).forEach((k) => assert.ok(k in S, k));
  assert.strictEqual(S.bright, fresh.bright);
  assert.strictEqual(E.migrate(null), null);
});

test("Ready now lists only what can be started this moment", () => {
  const E = require("../ui/web/econ.js");
  const S = E.newState();
  S.credits = 0;
  assert.deepEqual(E.readyList(S), []);
  S.credits = 1e9;
  const list = E.readyList(S);
  assert.ok(list.some((x) => x.kind === "build" && x.type === "mine"));
  assert.ok(list.every((x) => x.kind !== "ship"));           // no shipyard yet
  for (const x of list.filter((y) => y.kind === "build")) assert.ok(E.buildCheck(S, x.ci, x.type).ok);
  for (const x of list.filter((y) => y.kind === "upgrade")) assert.ok(E.upgradeCheck(S, x.ci, x.bi).ok);
  // with every builder busy, buildings and upgrades drop out
  while (E.freeBuilders(S) > 0) assert.ok(E.build(S, 0, "mine").ok || E.upgrade(S, 0, 0).ok);
  assert.ok(E.readyList(S).every((x) => x.kind === "ship"));
});

test("Demolish refunds 60% at Lv 1 rising to 75% at max, frees land and moves crew posts", () => {
  const S = E.newState();
  const col = S.colonies[0], B = E.BUILDINGS.mine;
  col.buildings.length = 1;                                                // just the Command Centre
  col.buildings.push({ type: "mine", level: 1, tile: E.TILE_ORDER[0], job: null });
  col.buildings.push({ type: "lab", level: 1, tile: E.TILE_ORDER[1], job: null });
  col.buildings.push({ type: "mine", level: B.max, tile: E.TILE_ORDER[2], job: null });
  assert.equal(E.demolishCheck(S, 0, 0).ok, false);                       // Command Centre stays
  const low = E.demolishCheck(S, 0, 1), top = E.demolishCheck(S, 0, 3);
  assert.equal(low.refund, Math.round(B.cost[0] * 0.6));
  assert.equal(top.rate, 0.75);
  assert.equal(top.refund, Math.round(B.cost.slice(0, B.max).reduce((a, c) => a + c, 0) * 0.75));
  S.assign = { "0:2": "ada", "0:3": "magnus", "0:1": "pip" };
  const before = S.credits, n = col.buildings.length;
  assert.ok(E.demolish(S, 0, 1).ok);
  assert.equal(S.credits, before + low.refund);
  assert.equal(col.buildings.length, n - 1);
  assert.deepEqual(S.assign, { "0:1": "ada", "0:2": "magnus" });         // pip went off duty, the rest moved down
  col.buildings[1].job = { to: 2, left: 5, total: 5 };
  assert.equal(E.demolishCheck(S, 0, 1).why, "Under construction");
});
