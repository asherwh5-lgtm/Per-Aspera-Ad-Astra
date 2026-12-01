/* Per Aspera ad Astra — the rules (no drawing here).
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
      blurb: "More land, higher levels." },
    mine: { name: "Credit Mine", max: 5,
      cost: [400, 1400, 4000, 10000, 24000], cards: [15, 30, 55, 90, 140],
      perCard: [3, 6, 10, 15, 21], limit: (hq) => hq + 1,
      blurb: "More credits per card." },
    lab: { name: "Research Lab", unique: true, max: 5,
      cost: [1000, 3200, 9000, 22000, 52000], cards: [20, 40, 70, 110, 170],
      pct: [0.05, 0.10, 0.16, 0.23, 0.32],
      blurb: "Boosts this colony's income." },
    yard: { name: "Shipyard", unique: true, max: 5,
      cost: [1200, 4000, 11000, 26000, 60000], cards: [25, 45, 80, 130, 200],
      blurb: "Builds warships." },
    drones: { name: "Drone Bay", unique: true, max: 5,
      cost: [1800, 6000, 16000, 36000, 80000], cards: [30, 55, 90, 140, 210],
      builders: [1, 1, 2, 2, 3],
      blurb: "Build more at once." },
    garden: { name: "Biodome", max: 3,
      cost: [700, 2400, 7000], cards: [10, 20, 40],
      pct: [0.02, 0.04, 0.07], limit: () => 2,
      blurb: "A little more income." }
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
    { id: "mars", name: "Mars", sys: "Sol", def: 500, bonus: 0.08, holder: "Ares Compact", theme: "mars" },
    { id: "ceres", name: "Ceres", sys: "Sol", def: 3100, bonus: 0.08, holder: "Belt Miners' Union", theme: "ceres" },
    { id: "europa", name: "Europa", sys: "Sol", def: 9000, bonus: 0.10, holder: "Europan Directorate", theme: "europa" },
    { id: "titan", name: "Titan", sys: "Sol", def: 16500, bonus: 0.10, holder: "Titan Syndicate", theme: "titan" },
    { id: "pluto", name: "Pluto", sys: "Sol", def: 29000, bonus: 0.10, holder: "The Last Outpost", theme: "pluto" },
    { id: "proxima", name: "Proxima b", sys: "Alpha Centauri", def: 51000, bonus: 0.12, holder: "Centauri Free State", theme: "proxima" },
    { id: "barnard", name: "Barnard's World", sys: "Barnard's Star", def: 87000, bonus: 0.12, holder: "Red Dwarf Clans", theme: "barnard" },
    { id: "sirius", name: "Sirius Prime", sys: "Sirius", def: 145000, bonus: 0.14, holder: "Varn Hegemony", theme: "sirius" },
    { id: "tauceti", name: "Tau Ceti e", sys: "Tau Ceti", def: 220000, bonus: 0.14, holder: "Varn Hegemony", theme: "tauceti" },
    { id: "trappist", name: "Trappist-1e", sys: "Trappist-1", def: 350000, bonus: 0.16, holder: "Varn Hegemony", theme: "trappist" },
    { id: "core", name: "Galactic Core", sys: "The Core", def: 580000, bonus: 0.25, holder: "The Varn Throne", theme: "core" }
  ];
  const PLOTS_BY_HQ = [4, 7, 10, 14, 18];

  // ------------------------------------------------------------ crew
  const RARITY = {
    common: { name: "Bronze", weight: 60, base: 0.03, color: "#a8794c" },
    rare: { name: "Silver", weight: 28, base: 0.06, color: "#8c96a3" },
    epic: { name: "Gold", weight: 10, base: 0.10, color: "#b8913f" },
    legendary: { name: "Imperial", weight: 2, base: 0.18, color: "#f08cff" }
  };
  // Each role works in one kind of building.
  const ROLES = {
    miner: { name: "Miner", building: "mine", effect: "mine output", color: "#f59f00" },
    scientist: { name: "Scientist", building: "lab", effect: "colony income", color: "#e8edf7" },
    pilot: { name: "Pilot", building: "yard", effect: "fleet power", color: "#4dabf7" },
    engineer: { name: "Engineer", building: "drones", effect: "build speed", color: "#20c997" },
    guardian: { name: "Guardian", building: "hq", effect: "shield charging", color: "#e03131" },
    botanist: { name: "Botanist", building: "garden", effect: "colony income", color: "#51cf66" }
  };
  const CREW = [
    ["dusty", "Dusty Okafor", "miner", "common"], ["rhea", "Rhea Kowalski", "miner", "rare"], ["bess", "Iron Bess", "miner", "epic"], ["magnus", "Magnus Thorne", "miner", "legendary"],
    ["pip", "Pip Anand", "scientist", "common"], ["lena", "Dr Lena Voss", "scientist", "rare"], ["quill", "Professor Quill", "scientist", "epic"], ["ada", "Ada Sol", "scientist", "legendary"],
    ["jet", "Jet Moreno", "pilot", "common"], ["skye", "Skye Tanaka", "pilot", "rare"], ["ace", "Ace Valkov", "pilot", "epic"], ["nova", "Nova Reyes", "pilot", "legendary"],
    ["bolt", "Bolt Mensah", "engineer", "common"], ["wren", "Wren Fischer", "engineer", "rare"], ["gizmo", "Gizmo Park", "engineer", "epic"], ["atlas", "Atlas Brandt", "engineer", "legendary"],
    ["rook", "Rook Hale", "guardian", "common"], ["mae", "Sentinel Mae", "guardian", "rare"], ["kade", "Bastion Kade", "guardian", "epic"], ["imara", "Aegis Imara", "guardian", "legendary"],
    ["fern", "Fern Ito", "botanist", "common"], ["moss", "Moss Delgado", "botanist", "rare"], ["willow", "Willow Achebe", "botanist", "epic"], ["gaia", "Gaia Lind", "botanist", "legendary"]
  ].map(([id, name, role, rarity]) => ({ id, name, role, rarity }));
  const CREW_MAX_LEVEL = 10, CREW_MAX_STARS = 5;

  // ------------------------------------------------------------ raids
  const RAID_CARDS = 60;          // cards that fully charge your shields
  const RAID_FIRST_DAY = 3;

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
      colonies: [newColony("earth")], fleet: { frigate: 0, cruiser: 0, dread: 0 }, captured: ["earth"], won: false,
      commander: null, crew: {}, assign: {}, pods: 1, goalsHit: 0, seed: 20261123,
      raid: null, nextRaidDay: RAID_FIRST_DAY, lastRaid: null,
      ankiDay: null, credited: {}, fx: "auto", bright: 1.15, music: true, sound: true, raidsBlocked: 0, wonAt: null, bestStreak: 0 };
    S.colonies[0].buildings.push({ type: "mine", level: 1, tile: TILE_ORDER[0], job: null });
    return S;
  }

  const planet = (id) => PLANETS.find((p) => p.id === id);
  const hqLevel = (col) => col.buildings.find((b) => b.type === "hq").level;
  const plots = (col) => PLOTS_BY_HQ[hqLevel(col) - 1];
  const openTiles = (col) => TILE_ORDER.slice(0, plots(col));
  const tileFree = (col, q, r) => !col.buildings.some((b) => b.tile[0] === q && b.tile[1] === r);

  function streakMult(S) { return 1 + 0.01 * Math.min(S.streak, STREAK_CAP); }

  function rand(S) { S.seed = (S.seed * 16807) % 2147483647; return S.seed / 2147483647; }
  const crewDef = (id) => CREW.find((c) => c.id === id);
  function crewBonus(S, id) {
    const c = crewDef(id), k = S.crew[id];
    if (!c || !k) return 0;
    return RARITY[c.rarity].base + 0.005 * (k.level - 1) + 0.03 * k.stars;
  }
  const crewAt = (S, ci, bi) => (S && S.assign ? S.assign[ci + ":" + bi] || null : null);
  const working = (b) => b.level > 0 && !b.damaged;
  // total bonus from crew working in one kind of building, across the empire
  function roleBonus(S, type) {
    let t = 0;
    S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => {
      if (b.type === type && working(b)) { const id = crewAt(S, ci, bi); if (id) t += crewBonus(S, id); }
    }));
    return t;
  }

  // Each colony's mines are boosted by that colony's own lab, biodomes, crew and planet bonus.
  function colonyIncome(col, S, ci) {
    let flat = 0, pct = planet(col.planet).bonus;
    col.buildings.forEach((b, bi) => {
      if (!working(b)) return;
      const B = BUILDINGS[b.type], id = crewAt(S, ci, bi), cb = id ? crewBonus(S, id) : 0;
      if (B.perCard) flat += B.perCard[b.level - 1] * (1 + cb);
      if (B.pct) pct += B.pct[b.level - 1] + cb * 0.5;
    });
    return flat * (1 + pct);
  }
  function perCard(S) {
    const total = S.colonies.reduce((t, col, ci) => t + colonyIncome(col, S, ci), BASE_PER_CARD);
    return total * streakMult(S);
  }
  const commanderLevel = (S) => Math.floor(Math.sqrt(S.cards / 50)) + 1;
  const cardsForCommander = (L) => 50 * (L - 1) * (L - 1);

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
  function power(S) {
    const raw = Object.keys(SHIPS).reduce((t, k) => t + S.fleet[k] * SHIPS[k].power, 0);
    return Math.floor(raw * (1 + roleBonus(S, "yard")));
  }

  // ------------------------------------------------------------ reviews
  function review(S, n) {
    const pc = perCard(S), lvlBefore = commanderLevel(S);
    let gained = n * pc, drop = 0, pods = 0;
    S.today += n; S.cards += n;
    if (!S.goalPaid && S.today >= GOAL) {
      S.goalPaid = true; drop = GOAL * 0.25 * pc; gained += drop;
      S.goalsHit += 1;
      if (S.goalsHit % 3 === 0) { S.pods += 1; pods += 1; }
    }
    S.credits += gained;
    // construction (engineers speed it up) and repairs
    const speed = 1 + roleBonus(S, "drones");
    const done = [], repaired = [];
    jobs(S).forEach(({ ci, bi, b }) => {
      b.job.left -= n * speed;
      if (b.job.left <= 0) { b.level = b.job.to; b.job = null; done.push({ ci, bi, type: b.type, level: b.level }); }
    });
    S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => {
      if (!b.damaged) return;
      b.damaged.left -= n;
      if (b.damaged.left <= 0) { b.damaged = null; repaired.push({ ci, bi, type: b.type }); }
    }));
    // crew on duty gain experience
    const levelled = [];
    Object.keys(S.assign).forEach((key) => {
      const id = S.assign[key], k = S.crew[id];
      if (!k || k.level >= CREW_MAX_LEVEL) return;
      k.xp += n;
      while (k.level < CREW_MAX_LEVEL && k.xp >= 40 * k.level) { k.xp -= 40 * k.level; k.level += 1; levelled.push(id); }
    });
    // the commander levels up with every card ever reviewed
    const lvlAfter = commanderLevel(S);
    if (lvlAfter > lvlBefore) { S.pods += lvlAfter - lvlBefore; pods += lvlAfter - lvlBefore; }
    // raids: announced on the first cards of a raid day; cards charge the shields
    let announced = null;
    if (!S.raid && S.day >= S.nextRaidDay) {
      const t = nextTarget(S);
      S.raid = { day: S.day, faction: t ? t.holder : "Varn raiders", charge: 0, need: shieldNeed(S) };
      announced = S.raid;
    }
    if (S.raid) S.raid.charge = Math.min(S.raid.need, S.raid.charge + n);
    return { gained, drop, done, repaired, levelled, pods, commanderLevel: lvlAfter > lvlBefore ? lvlAfter : null, announced };
  }
  function shieldNeed(S) { return Math.max(20, Math.round(RAID_CARDS / (1 + roleBonus(S, "hq")))); }

  // The raid lands at the end of the day it was announced.
  function resolveRaid(S) {
    const R = S.raid;
    const frac = Math.min(1, R.charge / R.need);
    const potential = Math.min(S.credits * 0.35, perCard(S) * 60);
    const stolen = Math.floor(potential * (1 - frac));
    S.credits -= stolen;
    let damaged = null, bounty = 0, pod = false;
    if (frac < 0.5) {
      const targets = [];
      S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => { if (b.type !== "hq" && working(b) && !b.job) targets.push({ ci, bi, b }); }));
      if (targets.length) {
        const t = targets[Math.floor(rand(S) * targets.length)];
        t.b.damaged = { left: 30, total: 30 };
        damaged = { ci: t.ci, bi: t.bi, type: t.b.type, planet: S.colonies[t.ci].planet };
      }
    }
    if (frac >= 1) { bounty = Math.floor(perCard(S) * 20); S.credits += bounty; S.pods += 1; pod = true; S.raidsBlocked = (S.raidsBlocked || 0) + 1; }
    S.lastRaid = { faction: R.faction, frac, stolen, damaged, bounty, pod, day: R.day };
    S.raid = null;
    S.nextRaidDay = S.day + 2 + Math.floor(rand(S) * 3);
    return S.lastRaid;
  }
  function endDay(S) {
    let raid = null;
    if (S.raid) raid = resolveRaid(S);
    S.streak = S.today >= STREAK_MIN ? S.streak + 1 : 0;
    S.bestStreak = Math.max(S.bestStreak || 0, S.streak);
    S.day += 1; S.today = 0; S.goalPaid = false;
    return { raid };
  }

  // ------------------------------------------------------------ old saves
  // Saves from every earlier version must keep working: keys added since then get
  // their starting values, and nothing already in the save is changed or removed.
  function migrate(s) {
    if (!s || !s.colonies) return null;
    const fresh = newState();
    Object.keys(fresh).forEach((k) => { if (!(k in s)) s[k] = fresh[k]; });
    return s;
  }

  // ------------------------------------------------------------ Anki days
  // counts = {ankiDay: reviews that day} from Anki's review log. The state remembers
  // how many reviews it has already paid for each day, so only the difference is paid:
  // re-reading the log is always safe, and phone reviews that sync late still count.
  // Days that have ended are closed one by one (raids land, streaks update).
  const KEEP_DAYS = 45;
  function syncDays(S, today, counts) {
    if (!S.credited) S.credited = {};
    const events = [];
    const days = Object.keys(counts || {}).map(Number).sort((a, b) => a - b);
    if (S.ankiDay == null) {   // first run: only today's reviews count, not your history
      S.ankiDay = today;
      days.forEach((d) => { if (d < today) S.credited[d] = counts[d]; });
    }
    const pay = (d) => {
      const n = (counts[d] || 0) - (S.credited[d] || 0);
      if (n > 0) { S.credited[d] = counts[d]; events.push({ type: "review", day: d, n, res: review(S, n) }); }
    };
    days.filter((d) => d < S.ankiDay).forEach(pay);   // late phone reviews for days already closed
    while (S.ankiDay < today) {
      pay(S.ankiDay);
      events.push({ type: "endDay", day: S.ankiDay, res: endDay(S) });
      S.ankiDay += 1;
    }
    if (S.ankiDay === today) pay(today);
    Object.keys(S.credited).forEach((d) => { if (+d < today - KEEP_DAYS) delete S.credited[d]; });
    return events;
  }
  // ------------------------------------------------------------ crew actions
  function openPod(S) {
    if (S.pods < 1) return { ok: false, why: "No recruit pods" };
    S.pods -= 1;
    let roll = rand(S) * 100, rarity = "common";
    for (const [k, r] of Object.entries(RARITY)) { if (roll < r.weight) { rarity = k; break; } roll -= r.weight; }
    const pool = CREW.filter((c) => c.rarity === rarity);
    const c = pool[Math.floor(rand(S) * pool.length)];
    const k = S.crew[c.id];
    if (!k) { S.crew[c.id] = { level: 1, xp: 0, stars: 0 }; return { ok: true, crew: c, isNew: true }; }
    const promoted = k.stars < CREW_MAX_STARS;
    if (promoted) k.stars += 1; else S.credits += 2000;
    return { ok: true, crew: c, isNew: false, promoted };
  }
  function assignCrew(S, ci, bi, id) {
    const b = S.colonies[ci].buildings[bi];
    Object.keys(S.assign).forEach((key) => { if (S.assign[key] === id) delete S.assign[key]; });
    if (!id) { delete S.assign[ci + ":" + bi]; return { ok: true }; }
    const c = crewDef(id);
    if (!c || !S.crew[id]) return { ok: false, why: "You don't have that crew member" };
    if (ROLES[c.role].building !== b.type) return { ok: false, why: `${ROLES[c.role].name}s work in a ${BUILDINGS[ROLES[c.role].building].name}` };
    S.assign[ci + ":" + bi] = id;
    return { ok: true };
  }
  function crewPost(S, id) {
    const key = Object.keys(S.assign).find((k) => S.assign[k] === id);
    return key ? key.split(":").map(Number) : null;
  }

  // ------------------------------------------------------------ building
  function buildCheck(S, ci, type) {
    const col = S.colonies[ci], B = BUILDINGS[type];
    if (B.unique && col.buildings.some((b) => b.type === type)) return { ok: false, why: "One per colony" };
    if (B.limit && col.buildings.filter((b) => b.type === type).length >= B.limit(hqLevel(col)))
      return { ok: false, why: `Max ${B.limit(hqLevel(col))}: upgrade the Command Centre` };
    if (!openTiles(col).some(([q, r]) => tileFree(col, q, r))) return { ok: false, why: "No free land" };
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

  // Demolish: frees the land and gives back 60% of what the building cost at Lv 1, rising to 75% at its top level.
  function refundRate(b) {
    const B = BUILDINGS[b.type];
    return B.max > 1 ? 0.6 + 0.15 * (Math.max(1, b.level) - 1) / (B.max - 1) : 0.6;
  }
  function demolishCheck(S, ci, bi) {
    const b = S.colonies[ci].buildings[bi];
    if (!b) return { ok: false, why: "Nothing there" };
    if (b.type === "hq") return { ok: false, why: "The Command Centre can't be demolished" };
    if (b.job) return { ok: false, why: "Under construction" };
    const spent = BUILDINGS[b.type].cost.slice(0, b.level).reduce((a, c) => a + c, 0);
    const rate = refundRate(b);
    return { ok: true, refund: Math.round(spent * rate), rate };
  }
  function demolish(S, ci, bi) {
    const chk = demolishCheck(S, ci, bi);
    if (!chk.ok) return chk;
    S.colonies[ci].buildings.splice(bi, 1);
    S.credits += chk.refund;
    // crew posts are keyed "colony:building", so later buildings in this colony move down one
    const moved = {};
    Object.keys(S.assign).forEach((key) => {
      const [c, x] = key.split(":").map(Number);
      if (c !== ci || x < bi) moved[key] = S.assign[key];
      else if (x > bi) moved[c + ":" + (x - 1)] = S.assign[key];
    });
    S.assign = moved;
    return { ok: true, refund: chk.refund };
  }

  // Everything the player can start right now, across all colonies: new buildings, upgrades, warships.
  function readyList(S) {
    const out = [];
    S.colonies.forEach((col, ci) => {
      BUILD_ORDER.forEach((type) => {
        if (buildCheck(S, ci, type).ok) out.push({ kind: "build", ci, type, cost: BUILDINGS[type].cost[0], cards: BUILDINGS[type].cards[0] });
      });
      col.buildings.forEach((b, bi) => {
        const chk = upgradeCheck(S, ci, bi);
        if (chk.ok) out.push({ kind: "upgrade", ci, bi, type: b.type, to: b.level + 1, cost: chk.cost, cards: chk.cards });
      });
    });
    Object.entries(SHIPS).forEach(([ship, sh]) => {
      if (yardLevel(S) >= sh.yard && S.credits >= sh.cost) out.push({ kind: "ship", ship, cost: sh.cost, afford: Math.floor(S.credits / sh.cost) });
    });
    return out;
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
    S.pods += 1;
    if (p.id === "core") { S.won = true; S.wonAt = { day: S.day, cards: S.cards, bestStreak: Math.max(S.bestStreak || 0, S.streak) }; }
    return { ok: true, planet: p, lost, ci: S.colonies.length - 1 };
  }

  const api = { BASE_PER_CARD, GOAL, STREAK_MIN, GRID, BUILDINGS, BUILD_ORDER, SHIPS, PLANETS, PLOTS_BY_HQ, TILE_ORDER,
    newState, planet, colonyIncome, RARITY, ROLES, CREW, crewDef, crewBonus, crewAt, roleBonus, commanderLevel, cardsForCommander, shieldNeed, resolveRaid, openPod, assignCrew, crewPost, RAID_CARDS, working, hqLevel, plots, openTiles, tileFree, perCard, builders, jobs, freeBuilders, yardLevel, power,
    review, endDay, syncDays, migrate, buildCheck, build, upgradeCheck, upgrade, demolishCheck, demolish, refundRate, readyList, freeBuilders, buyShip, nextTarget, attack, streakMult };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ECON = api;
})(typeof window !== "undefined" ? window : this);
