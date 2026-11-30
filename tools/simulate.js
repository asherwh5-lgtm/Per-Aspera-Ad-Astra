// Pacing check for the tycoon prototype: node prototypes/tycoon/simulate.js 100 150 200
// A simple greedy player: builds/upgrades the cheapest useful thing whenever a
// builder is free, buys the biggest available warships with what's left over,
// and attacks the next planet as soon as the fleet is strong enough.
const E = require("../ui/web/econ.js");

function actions(S) {
  const out = [];
  S.colonies.forEach((col, ci) => {
    col.buildings.forEach((b, bi) => {
      const c = E.upgradeCheck(S, ci, bi);
      if (c.ok || c.why === "Not enough credits") {
        const cost = E.BUILDINGS[b.type].cost[b.level];
        if (cost !== undefined) out.push({ cost, run: () => E.upgrade(S, ci, bi) });
      }
    });
    E.BUILD_ORDER.forEach((type) => {
      const c = E.buildCheck(S, ci, type);
      // the player builds each colony's lab, shipyard and drone bay early
      const w = E.BUILDINGS[type].unique ? 0.3 : 1;
      if (c.ok || c.why === "Not enough credits") out.push({ cost: E.BUILDINGS[type].cost[0] * w, real: E.BUILDINGS[type].cost[0], run: () => E.build(S, ci, type) });
    });
  });
  return out.sort((a, b) => a.cost - b.cost);
}

function crewUp(S) {
  while (S.pods > 0) E.openPod(S);
  // put the strongest crew member of each role into every matching building
  S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => {
    if (E.crewAt(S, ci, bi)) return;
    const free = Object.keys(S.crew).filter((id) => E.ROLES[E.crewDef(id).role].building === b.type && !E.crewPost(S, id))
      .sort((a, c) => E.crewBonus(S, c) - E.crewBonus(S, a));
    if (free.length) E.assignCrew(S, ci, bi, free[0]);
  }));
}

function act(S, log, day) {
  crewUp(S);
  for (let guard = 0; guard < 50; guard++) {
    const t = E.nextTarget(S);
    if (t && E.power(S) >= t.def) { E.attack(S); log.push([t.name, day]); continue; }
    const acts = actions(S);
    const real = (a) => a.real || a.cost;
    if (E.freeBuilders(S) > 0 && acts.length && real(acts[0]) <= S.credits) { acts[0].run(); continue; }
    const reserve = acts.length ? real(acts[0]) : 0;
    const kind = E.yardLevel(S) >= 5 ? "dread" : E.yardLevel(S) >= 3 ? "cruiser" : E.yardLevel(S) >= 1 ? "frigate" : null;
    if (kind && t && S.credits - reserve >= E.SHIPS[kind].cost) {
      E.buyShip(S, kind, Math.floor((S.credits - reserve) / E.SHIPS[kind].cost));
      continue;
    }
    break;
  }
}

function simulate(perDay, maxDays = 600) {
  const S = E.newState(), log = [];
  for (let d = 1; d <= maxDays; d++) {
    for (let i = 0; i < perDay; i += 10) { E.review(S, Math.min(10, perDay - i)); act(S, log, d); }
    E.endDay(S);
    if (S.won) return { days: d, log, S };
  }
  return { days: null, log, S };
}

if (require.main === module) {
  const args = process.argv.slice(2).map(Number);
  (args.length ? args : [50, 100, 150, 200]).forEach((n) => {
    const r = simulate(n);
    console.log(`${n}/day -> galaxy on day ${r.days}; captures: ` + r.log.map(([p, d]) => `${p} d${d}`).join(", "));
  });
}
module.exports = { simulate };
