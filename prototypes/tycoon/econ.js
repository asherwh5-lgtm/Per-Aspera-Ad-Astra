/* Per Aspera ad Astra — tycoon prototype: the rules (no drawing here).
   Cards earn credits. Credits buy buildings and warships. Construction
   finishes as you review more cards. Fleets capture planets; every planet
   becomes a new colony to build on. Works in the browser (window.ECON)
   and in Node (require) for the pacing simulation. */
(function (root) {
  "use strict";

  const BASE_PER_CARD = 10;
  const GOAL = 100;              // daily goal: a supply drop worth 25 cards
  const STREAK_MIN = 10, STREAK_CAP = 30;
  const GRID = 5;                // colony is a 5x5 tile grid, HQ in the middle

  // cost[i] = credits to reach level i+1; cards[i] = cards to finish it.
  const BUILDINGS = {
    hq: { name: "Command Centre", unique: true, max: 5,
      cost: [0, 3000, 12000, 36000, 90000], cards: [0, 40, 90, 160, 260],
      blurb: "Unlocks more land and higher building levels." },
    mine: { name: "Credit Mine", max: 5,
      cost: [400, 1400, 4000, 10000, 24000], cards: [15, 30, 55, 90, 140],
      perCard: [3, 6, 10, 15, 21], limit: (hq) => hq + 1,
      blurb: "Every card you review earns more credits." },
    lab: { name: "Research Lab", unique: true, max: 5,
      cost: [1000, 3200, 9000, 22000, 52000], cards: [20, 40, 70, 110, 170],
      pct: [0.05, 0.10, 0.16, 0.23, 0.32],
      blurb: "Boosts the income of this colony's mines." },
    yard: { name: "Shipyard", unique: true, max: 5,
      cost: [1200, 4000, 11000, 26000, 60000], cards: [25, 45, 80, 130, 200],
      blurb: "Builds warships. Higher levels unlock bigger ships." },
    drones: { name: "Drone Bay", unique: true, max: 5,
      cost: [1800, 6000, 16000, 36000, 80000], cards: [30, 55, 90, 140, 210],
      builders: [1, 1, 2, 2, 3],
      blurb: "Construction drones: build more things at once." },
    garden: { name: "Biodome", max: 3,
      cost: [700, 2400, 7000], cards: [10, 20, 40],
      pct: [0.02, 0.04, 0.07], limit: () => 2,
      blurb: "A garden under glass. Happy colonists, a little more income." }
  };
  const BUILD_ORDER = ["mine", "lab", "yard", "drones", "garden"];

  const SHIPS = {
    frigate: { name: "Frigate", yard: 1, cost: 500, power: 10 },
    cruiser: { name: "Cruiser", yard: 3, cost: 3400, power: 75 },
    dread: { name: "Dreadnought", yard: 5, cost: 14000, power: 340 }
  };

  // Conquest order. def = fleet power needed. bonus = income boost once taken.
  const PLANETS = [
    { id: "earth", name: "Earth", sys: "Sol", def: 0, bonus: 0, holder: null, theme: "earth" },
    { id: "luna", name: "Luna", sys: "Sol", def: 60, bonus: 0.05, holder: "Helios Consortium", theme: "luna" },
    { id: "mars", name: "Mars", sys: "Sol", def: 300, bonus: 0.08, holder: "Ares Compact", theme: "mars" },
    { id: "ceres", name: "Ceres", sys: "Sol", def: 1800, bonus: 0.08, holder: "Belt Miners' Union", theme: "ceres" },
    { id: "europa", name: "Europa", sys: "Sol", def: 5300, bonus: 0.10, holder: "Europan Directorate", theme: "europa" },
    { id: "titan", name: "Titan", sys: "Sol", def: 9700, bonus: 0.10, holder: "Titan Syndicate", theme: "titan" },
    { id: "pluto", name: "Pluto", sys: "Sol", def: 17000, bonus: 0.10, holder: "The Last Outpost", theme: "pluto" },
    { id: "proxima", name: "Proxima b", sys: "Alpha Centauri", def: 30000, bonus: 0.12, holder: "Centauri Free State", theme: "proxima" },
    { id: "barnard", name: "Barnard's World", sys: "Barnard's Star", def: 51000, bonus: 0.12, holder: "Red Dwarf Clans", theme: "barnard" },
    { id: "sirius", name: "Sirius Prime", sys: "Sirius", def: 85000, bonus: 0.14, holder: "Varn Hegemony", theme: "sirius" },
    { id: "tauceti", name: "Tau Ceti e", sys: "Tau Ceti", def: 130000, bonus: 0.14, holder: "Varn Hegemony", theme: "tauceti" },
    { id: "trappist", name: "Trappist-1e", sys: "Trappist-1", def: 205000, bonus: 0.16, holder: "Varn Hegemony", theme: "trappist" },
    { id: "core", name: "Galactic Core", sys: "The Core", def: 340000, bonus: 0.25, holder: "The Varn Throne", theme: "core" }
  ];
  const PLOTS_BY_HQ = [4, 7, 10, 14, 18];

  // Tiles in the order they open up: nearest to the HQ first.
  const TILE_ORDER = (() => {
    const c = (GRID - 1) / 2, out = [];
    for (let r = 0; r < GRID; r++) for (let q = 0; q < GRID; q++) {
      if (q === c && r === c) continue;
      out.push({ q, r, d: Math.hypot(q - c, r - c), a: Math.atan2(r - c, q - c) });
    }
    out.sort((x, y) => x.d - y.d || x.a - y.a);
    return out.map((t) => [t.q, t.r]);
  })();

  function newColony(planetId) {
    const c = (GRID - 1) / 2;
    return { planet: planetId, buildings: [{ type: "hq", level: 1, tile: [c, c], job: null }] };
  }

  function newState() {
    const S = { credits: 600, cards: 0, day: 1, today: 0, goalPaid: false, streak: 0,
      colonies: [newColony("earth")], fleet: { frigate: 0, cruiser: 0, dread: 0 }, captured: ["earth"], won: false };
    S.colonies[0].buildings.push({ type: "mine", level: 1, tile: TILE_ORDER[0], job: null });
    return S;
  }

  const planet = (id) => PLANETS.find((p) => p.id === id);
  const hqLevel = (col) => col.buildings.find((b) => b.type === "hq").level;
  const plots = (col) => PLOTS_BY_HQ[hqLevel(col) - 1];
  const openTiles = (col) => TILE_ORDER.slice(0, plots(col));
  const tileFree = (col, q, r) => !col.buildings.some((b) => b.tile[0] === q && b.tile[1] === r);

  function streakMult(S) { return 1 + 0.01 * Math.min(S.streak, STREAK_CAP); }

  // Each colony's mines are boosted by that colony's own lab, biodomes and planet bonus.
  function colonyIncome(col) {
    let flat = 0, pct = planet(col.planet).bonus;
    col.buildings.forEach((b) => {
      if (b.level < 1) return;
      const B = BUILDINGS[b.type];
      if (B.perCard) flat += B.perCard[b.level - 1];
      if (B.pct) pct += B.pct[b.level - 1];
    });
    return flat * (1 + pct);
  }
  function perCard(S) {
    const total = S.colonies.reduce((t, col) => t + colonyIncome(col), BASE_PER_CARD);
    return total * streakMult(S);
  }

  function builders(S) {
    let n = 1;
    S.colonies.forEach((col) => col.buildings.forEach((b) => {
      if (b.type === "drones" && b.level > 0) n += BUILDINGS.drones.builders[b.level - 1];
    }));
    return n;
  }
  function jobs(S) {
    const out = [];
    S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => { if (b.job) out.push({ ci, bi, b }); }));
    return out;
  }
  const freeBuilders = (S) => builders(S) - jobs(S).length;
  function yardLevel(S) {
    let m = 0;
    S.colonies.forEach((col) => col.buildings.forEach((b) => { if (b.type === "yard") m = Math.max(m, b.level); }));
    return m;
  }
  function power(S) { return Object.keys(SHIPS).reduce((t, k) => t + S.fleet[k] * SHIPS[k].power, 0); }

  // ------------------------------------------------------------ reviews
  function review(S, n) {
    const pc = perCard(S);
    let gained = n * pc, drop = 0;
    S.today += n; S.cards += n;
    if (!S.goalPaid && S.today >= GOAL) { S.goalPaid = true; drop = GOAL * 0.25 * pc; gained += drop; }
    S.credits += gained;
    const done = [];
    jobs(S).forEach(({ ci, bi, b }) => {
      b.job.left -= n;
      if (b.job.left <= 0) { b.level = b.job.to; b.job = null; done.push({ ci, bi, type: b.type, level: b.level }); }
    });
    return { gained, drop, done };
  }
  function endDay(S) {
    S.streak = S.today >= STREAK_MIN ? S.streak + 1 : 0;
    S.day += 1; S.today = 0; S.goalPaid = false;
  }

  // ------------------------------------------------------------ building
  function buildCheck(S, ci, type) {
    const col = S.colonies[ci], B = BUILDINGS[type];
    if (B.unique && col.buildings.some((b) => b.type === type)) return { ok: false, why: "One per colony" };
    if (B.limit && col.buildings.filter((b) => b.type === type).length >= B.limit(hqLevel(col)))
      return { ok: false, why: `Limit ${B.limit(hqLevel(col))} per colony at this Command Centre level` };
    if (!openTiles(col).some(([q, r]) => tileFree(col, q, r))) return { ok: false, why: "No free land: upgrade the Command Centre" };
    if (freeBuilders(S) < 1) return { ok: false, why: "All builders busy" };
    if (S.credits < B.cost[0]) return { ok: false, why: "Not enough credits" };
    return { ok: true };
  }
  function build(S, ci, type, tile) {
    const chk = buildCheck(S, ci, type);
    if (!chk.ok) return chk;
    const col = S.colonies[ci];
    const t = tile && tileFree(col, tile[0], tile[1]) && openTiles(col).some(([q, r]) => q === tile[0] && r === tile[1])
      ? tile : openTiles(col).find(([q, r]) => tileFree(col, q, r));
    S.credits -= BUILDINGS[type].cost[0];
    col.buildings.push({ type, level: 0, tile: t, job: { to: 1, left: BUILDINGS[type].cards[0], total: BUILDINGS[type].cards[0] } });
    return { ok: true };
  }
  function upgradeCheck(S, ci, bi) {
    const col = S.colonies[ci], b = col.buildings[bi], B = BUILDINGS[b.type];
    if (b.job) return { ok: false, why: "Under construction" };
    if (b.level >= B.max) return { ok: false, why: "Max level" };
    if (b.type !== "hq" && b.level >= hqLevel(col)) return { ok: false, why: "Upgrade the Command Centre first" };
    if (freeBuilders(S) < 1) return { ok: false, why: "All builders busy" };
    if (S.credits < B.cost[b.level]) return { ok: false, why: "Not enough credits" };
    return { ok: true, cost: B.cost[b.level], cards: B.cards[b.level] };
  }
  function upgrade(S, ci, bi) {
    const chk = upgradeCheck(S, ci, bi);
    if (!chk.ok) return chk;
    const b = S.colonies[ci].buildings[bi];
    S.credits -= chk.cost;
    b.job = { to: b.level + 1, left: chk.cards, total: chk.cards };
    return { ok: true };
  }

  // ------------------------------------------------------------ fleet & conquest
  function buyShip(S, kind, count) {
    const sh = SHIPS[kind];
    if (yardLevel(S) < sh.yard) return { ok: false, why: `Needs a level ${sh.yard} Shipyard` };
    const n = Math.min(count || 1, Math.floor(S.credits / sh.cost));
    if (n < 1) return { ok: false, why: "Not enough credits" };
    S.credits -= n * sh.cost; S.fleet[kind] += n;
    return { ok: true, n };
  }
  const nextTarget = (S) => PLANETS.find((p) => !S.captured.includes(p.id)) || null;
  function attack(S) {
    const p = nextTarget(S);
    if (!p) return { ok: false, why: "Nothing left to conquer" };
    if (power(S) < p.def) return { ok: false, why: "Fleet too weak" };
    const lost = {};
    Object.keys(SHIPS).forEach((k) => { lost[k] = Math.floor(S.fleet[k] / 2); S.fleet[k] -= lost[k]; });
    S.captured.push(p.id);
    S.colonies.push(newColony(p.id));
    if (p.id === "core") S.won = true;
    return { ok: true, planet: p, lost, ci: S.colonies.length - 1 };
  }

  const api = { BASE_PER_CARD, GOAL, STREAK_MIN, GRID, BUILDINGS, BUILD_ORDER, SHIPS, PLANETS, PLOTS_BY_HQ, TILE_ORDER,
    newState, planet, colonyIncome, hqLevel, plots, openTiles, tileFree, perCard, builders, jobs, freeBuilders, yardLevel, power,
    review, endDay, buildCheck, build, upgradeCheck, upgrade, buyShip, nextTarget, attack, streakMult };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ECON = api;
})(typeof window !== "undefined" ? window : this);
