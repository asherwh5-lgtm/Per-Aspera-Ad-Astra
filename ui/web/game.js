/* Per Aspera ad Astra — game window.
   Python sends a view model with PAAA.render(vm); the page sends choices
   back with pycmd("paaa:" + JSON). No game rules live here. */
(function () {
  "use strict";

  const ui = { creed: null, name: "" };
  let vm = null;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Math.floor(n).toLocaleString("en-GB");
  const pct = (f) => Math.round(f * 100);

  function send(action) { if (typeof pycmd === "function") pycmd("paaa:" + JSON.stringify(action)); }

  function toast(msg, isErr) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = "toast"; }, 2600);
  }

  // ------------------------------------------------------------------ svg helpers
  function starfield(seed, n, x0, y0, w, h) {
    let s = "", r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < n; i++) {
      s += `<circle cx="${(x0 + rnd() * w).toFixed(1)}" cy="${(y0 + rnd() * h).toFixed(1)}" r="${(rnd() * 0.9 + 0.2).toFixed(2)}" fill="#7dffa8" opacity="${(rnd() * 0.5 + 0.15).toFixed(2)}"/>`;
    }
    return s;
  }

  function ring(cx, cy, r, frac) {
    const c = 2 * Math.PI * r;
    return `<circle class="ring-bg" cx="${cx}" cy="${cy}" r="${r}"/>` +
      `<circle class="ring" cx="${cx}" cy="${cy}" r="${r}" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>` +
      `<circle class="pulse" cx="${cx}" cy="${cy}" r="${r}"/>`;
  }

  const DEFS = `<defs>
    <pattern id="dith" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#5cff9d"/><rect x="1" y="1" width="1" height="1" fill="#5cff9d" opacity=".55"/></pattern>
    <pattern id="dithdim" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#2f8a55"/></pattern>
    <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#5cff9d" opacity=".05"/></pattern>
  </defs>`;
  const SCAN = `<rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#scan)" pointer-events="none"/>`;

  let clipN = 0;
  // Draw a part: done = solid, current = ghost + fill rising from the bottom, future = ghost.
  function part(shape, top, bottom, status, frac, gold) {
    if (status === "skipped") return "";
    if (status === "done") return shape("solid" + (gold ? " gold" : ""));
    if (status === "current") {
      const id = "clip" + (++clipN), h = bottom - top, fh = h * frac;
      return shape("ghost") + `<clipPath id="${id}"><rect x="-2000" y="${bottom - fh}" width="4000" height="${fh + 1}"/></clipPath>` +
        `<g clip-path="url(#${id})">${shape("solid gold")}</g>`;
    }
    return shape("ghost");
  }

  function stepBy(key, val) { return vm.board.steps.find((s) => s[key] === val) || { status: "future", frac: 0 }; }

  // ------------------------------------------------------------------ board: launchpad
  function boardLaunchpad() {
    const b = vm.board;
    const st = (p) => stepBy("part", p);
    const noseStep = vm.board.steps.find((s) => s.id === "nose") || { status: "future", frac: 0 };
    let s = `<svg viewBox="0 0 600 560" role="img" aria-label="Your rocket on the launch pad">${DEFS}`;
    s += `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020604"/><stop offset="1" stop-color="#06160d"/></linearGradient></defs>`;
    s += `<rect width="600" height="560" fill="url(#sky)"/>` + starfield(11, 90, 0, 0, 600, 420);
    s += `<rect y="500" width="600" height="60" fill="#04100a"/><line x1="0" y1="500" x2="600" y2="500" stroke="#16341f"/>`;

    // rival rockets in the distance
    const rx = { helios: 80, kestrel: 160, meridian: 520 };
    b.rivals.forEach((r) => {
      const x = rx[r.id] || 80, H = 120, top = 500 - H;
      const shape = (cls) => `<path class="${cls}" d="M${x - 8},500 L${x - 8},${top + 26} Q${x - 8},${top + 8} ${x},${top} Q${x + 8},${top + 8} ${x + 8},${top + 26} L${x + 8},500 Z M${x - 8},488 L${x - 15},500 L${x - 8},500 Z M${x + 8},488 L${x + 15},500 L${x + 8},500 Z"/>`;
      const inOrbit = r.progress >= 1;
      s += inOrbit ? `<path d="M${x},490 L${x},40" stroke="#2a6040" stroke-dasharray="2 6"/>` : part(shape, top, 500, "current", r.progress, false).replace(/solid gold/g, "solid");
      s += `<text class="lbl" x="${x}" y="520" text-anchor="middle">${esc(r.name.split(" ")[0])}</text>`;
      s += `<text class="lbl" x="${x}" y="536" text-anchor="middle">${inOrbit ? "in orbit" : r.days_left + (r.days_left === 1 ? " day" : " days")}</text>`;
    });

    // your pad and rocket (centre x = 300)
    s += part((c) => `<g class="${c}"><rect class="${c}" x="230" y="488" width="140" height="12"/><rect class="${c}" x="352" y="200" width="10" height="288"/>` +
      `<path class="${c}" d="M352,240 L330,240 M352,320 L330,320 M352,400 L330,400"/></g>`, 200, 500, st("pad").status, st("pad").frac, true);
    s += part((c) => `<path class="${c}" d="M280,462 L276,488 L292,488 L288,462 Z M296,462 L292,488 L308,488 L304,462 Z M312,462 L308,488 L324,488 L320,462 Z"/>`, 462, 488, st("engines").status, st("engines").frac);
    s += part((c) => `<rect class="${c}" x="278" y="392" width="44" height="70" rx="3"/>`, 392, 462, st("tanks").status, st("tanks").frac);
    s += part((c) => `<path class="${c}" d="M278,330 L322,330 L322,392 L278,392 Z M278,430 L262,476 L278,466 Z M322,430 L338,476 L322,466 Z"/>`, 330, 476, st("stage1").status, st("stage1").frac);
    s += part((c) => `<rect class="${c}" x="282" y="262" width="36" height="66" rx="2"/>`, 262, 328, st("stage2").status, st("stage2").frac);
    const capsule = (c) => `<path class="${c}" d="M282,262 L294,214 L306,214 L318,262 Z"/><circle class="${c}" cx="300" cy="240" r="5"/>`;
    const fairing = (c) => `<path class="${c}" d="M282,262 C282,228 294,206 300,198 C306,206 318,228 318,262 Z"/>`;
    s += part(noseStep.part === "capsule" ? capsule : fairing, 198, 262, noseStep.status, noseStep.frac);
    const L = st("launch");
    if (L.status === "current") {
      const h = 20 + 70 * L.frac;
      s += `<path class="flame" d="M284,490 Q300,${490 + h} 316,490 Z" fill="#8dffb8" opacity="${0.4 + 0.6 * L.frac}"/>`;
      s += `<ellipse cx="300" cy="505" rx="${40 + 60 * L.frac}" ry="12" fill="#16341f" opacity="${0.3 + 0.5 * L.frac}"/>`;
    }
    s += `<text class="lbl gold" x="300" y="520" text-anchor="middle">${esc(vm.team_name || "Your team")}</text>`;
    s += `<text class="lbl" x="300" y="536" text-anchor="middle">${pct(b.my_progress)}% built</text>`;
    return s + SCAN + "</svg>";
  }

  // ------------------------------------------------------------------ board: orbit
  function boardOrbit() {
    const st = (p) => stepBy("part", p);
    const P = (deg, r) => [150 + r * Math.sin(deg * Math.PI / 180), 640 - r * Math.cos(deg * Math.PI / 180)];
    let s = `<svg viewBox="0 0 600 560" role="img" aria-label="Earth orbit and the Moon">${DEFS}`;
    s += `<defs><radialGradient id="earth" cx=".45" cy=".3"><stop offset="0" stop-color="#1f6b43"/><stop offset=".7" stop-color="#134a2e"/><stop offset="1" stop-color="#0a2818"/></radialGradient></defs>`;
    s += starfield(5, 120, 0, 0, 600, 560);
    s += `<circle cx="150" cy="640" r="318" fill="none" stroke="#1f6b43" stroke-dasharray="1 4"/><circle cx="150" cy="640" r="300" fill="url(#dithdim)" stroke="#5cff9d" stroke-width="1.2"/>`;
    s += `<circle class="orbit" cx="150" cy="640" r="380" stroke-dasharray="3 6"/>`;
    s += `<text class="lbl gold" x="70" y="470">Earth</text>`;

    // rival teams joining (beaten rivals were skipped = already joined)
    ["rival_helios", "rival_kestrel", "rival_meridian"].forEach((id, i) => {
      const step = vm.board.steps.find((x) => x.id === id) || { status: "future", frac: 0 };
      const [x, y] = P(-8 + i * 6, 380);
      const status = step.status === "skipped" ? "done" : step.status;
      s += part((c) => `<path class="${c}" d="M${x},${y - 8} L${x + 6},${y + 6} L${x - 6},${y + 6} Z"/>`, y - 8, y + 6, status, step.frac, true);
    });
    s += `<text class="lbl" x="${P(-2, 380)[0]}" y="${P(-2, 380)[1] + 26}" text-anchor="middle">Rival teams</text>`;

    const [sx, sy] = P(32, 380);
    s += part((c) => `<g><ellipse class="${c}" cx="${sx}" cy="${sy}" rx="26" ry="9" fill-opacity=".9"/><rect class="${c}" x="${sx - 4}" y="${sy - 14}" width="8" height="28"/></g>`, sy - 14, sy + 14, st("station").status, st("station").frac, true);
    s += `<text class="lbl" x="${sx}" y="${sy + 30}" text-anchor="middle">Station</text>`;
    const [yx, yy] = P(16, 380);
    s += part((c) => `<g><rect class="${c}" x="${yx - 22}" y="${yy - 8}" width="44" height="16"/><path class="${c}" d="M${yx - 11},${yy - 8} L${yx - 11},${yy + 8} M${yx},${yy - 8} L${yx},${yy + 8} M${yx + 11},${yy - 8} L${yx + 11},${yy + 8}"/></g>`, yy - 8, yy + 8, st("yard").status, st("yard").frac, true);
    s += `<text class="lbl" x="${yx}" y="${yy - 14}" text-anchor="middle">Shipyard</text>`;

    // lander route and the Moon
    const lander = st("lander");
    const route = `M${sx + 20},${sy - 8} Q430,250 448,170`;
    if (lander.status === "done") s += `<path d="${route}" fill="none" stroke="#5cff9d" stroke-width="1.5"/>`;
    else if (lander.status === "current") s += `<path d="${route}" class="ghost"/><path d="${route}" fill="none" stroke="#5cff9d" stroke-width="2" pathLength="1" stroke-dasharray="${lander.frac} 1"/>`;
    else s += `<path d="${route}" class="ghost"/>`;
    const luna = st("luna");
    s += `<circle cx="470" cy="130" r="46" fill="url(#dithdim)"/><circle cx="455" cy="118" r="8" fill="#0a2416"/><circle cx="484" cy="146" r="6" fill="#0a2416"/>`;
    if (luna.status === "done") s += `<circle cx="470" cy="130" r="49" fill="none" stroke="#5cff9d" stroke-width="2"/><path d="M462,96 a8,8 0 0 1 16,0 Z" fill="#5cff9d"/>`;
    else if (luna.status === "current") s += ring(470, 130, 56, luna.frac);
    s += `<text class="lbl ${luna.status === "done" ? "gold" : ""}" x="470" y="200" text-anchor="middle">Luna</text>`;

    // ion drive ship heading out
    const ion = st("ion");
    s += part((c) => `<g><path class="${c}" d="M520,330 L556,318 L520,306 Z"/><rect class="${c}" x="500" y="312" width="20" height="12"/></g>`, 306, 330, ion.status, ion.frac, true);
    if (ion.status !== "future") s += `<path d="M498,318 L380,330" stroke="#7affd4" stroke-width="2" opacity="${ion.status === "done" ? .8 : .3 + .5 * ion.frac}"/>`;
    s += `<text class="lbl" x="528" y="348" text-anchor="middle">Ion drive</text>`;
    return s + SCAN + "</svg>";
  }

  // ------------------------------------------------------------------ board: solar system
  const R = (n) => 30 + n * 36;
  function polar(r, deg) { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }

  function boardSol() {
    const status = vm.board.worlds;
    const cur = vm.current;
    const pos = {};
    vm.bodies.forEach((b) => { pos[b.id] = polar(R(b.orbit), b.angle); });
    vm.world_pos.forEach((w) => {
      if (w.parent) {
        const parent = vm.bodies.find((b) => b.id === w.parent);
        const [px, py] = pos[w.parent];
        const [mx, my] = polar((parent ? parent.size : 9) + 13, w.moon_angle);
        pos[w.id] = [px + mx, py + my];
      } else pos[w.id] = polar(R(w.orbit), w.angle);
    });
    let s = `<svg viewBox="-410 -410 820 820" role="img" aria-label="Map of the solar system">${DEFS}`;
    s += `<defs><radialGradient id="sun"><stop offset="0" stop-color="#c8ffd9"/><stop offset=".5" stop-color="#5cff9d"/><stop offset="1" stop-color="#5cff9d" stop-opacity="0"/></radialGradient></defs>`;
    s += starfield(7, 140, -410, -410, 820, 820);
    for (let n = 1; n <= 10; n++) s += `<circle class="orbit" r="${R(n)}"${n === 5 ? ' stroke-dasharray="2 5"' : ""}/>`;
    s += `<circle r="30" fill="none" stroke="#2f8a55" stroke-dasharray="1 3"/><circle r="20" fill="none" stroke="#5cff9d" stroke-dasharray="2 3"/><circle r="10" fill="url(#dith)" stroke="#c8ffd9"/>`;
    vm.bodies.forEach((b) => {
      const [x, y] = pos[b.id], home = b.kind === "home";
      if (b.rings) s += `<ellipse cx="${x}" cy="${y}" rx="${b.size + 8}" ry="${(b.size + 8) * 0.35}" fill="none" stroke="#2f6b45" stroke-width="1.5"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${b.size}" fill="${home ? "#0f3a24" : "#0d2617"}" stroke="${home ? "#5cff9d" : "#2a6040"}" stroke-width="${home ? 2 : 1}"/>`;
      s += `<text class="lbl${home ? " gold" : ""}" x="${x}" y="${y + b.size + 14}" text-anchor="middle">${esc(b.name)}</text>`;
    });
    vm.world_pos.forEach((w) => {
      const [x, y] = pos[w.id], st = status[w.id] || "future", r = w.parent ? 4 : (w.size || 5);
      let lx = x, ly = y + r + 14, anchor = "middle";
      if (w.parent) {
        const dx = x - pos[w.parent][0], dy = y - pos[w.parent][1], len = Math.hypot(dx, dy) || 1;
        lx = x + (dx / len) * 9; ly = y + (dy / len) * 9 + 4;
        anchor = dx / len > 0.3 ? "start" : dx / len < -0.3 ? "end" : "middle";
        if (anchor === "middle") ly += dy > 0 ? 6 : -2;
      }
      if (st === "current" && cur) s += ring(x, y, r + 8, cur.frac);
      const fill = st === "done" ? "#5cff9d" : st === "current" ? "#0a1610" : "#0b1d13";
      const stroke = st === "done" ? "#c8ffd9" : st === "current" ? "#b8f5c8" : "#1e4a30";
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
      s += `<text class="lbl${st === "done" ? " gold" : st === "current" ? " big" : ""}" x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(w.name)}</text>`;
    });
    if (cur && cur.kind === "build") {
      const [ex, ey] = pos.earth;
      s += ring(ex, ey, 18, cur.frac);
      s += `<text class="lbl big" x="${ex + 24}" y="${ey - 14}">${esc(cur.name)}</text>`;
    }
    return s + SCAN + "</svg>";
  }

  // ------------------------------------------------------------------ board: galaxy
  function boardGalaxy() {
    const status = vm.board.stars, cur = vm.current, K = 22;
    let s = `<svg viewBox="-310 -310 620 620" role="img" aria-label="Map of the nearest stars">${DEFS}`;
    s += starfield(3, 220, -310, -310, 620, 620);
    [5, 10].forEach((ly) => {
      s += `<circle class="orbit" r="${ly * K}" stroke-dasharray="2 6"/>`;
      s += `<text class="lbl" x="4" y="${-ly * K - 5}">${ly} light years</text>`;
    });
    vm.star_pos.forEach((st) => {
      const [x, y] = polar(st.ly * K, st.angle), stt = status[st.id];
      if (stt === "done") s += `<line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#5cff9d" stroke-width="1.2" opacity=".7"/>`;
      if (stt === "current") s += `<line x1="0" y1="0" x2="${x}" y2="${y}" class="ghost"/>`;
    });
    s += `<circle r="14" fill="none" stroke="#2f8a55" stroke-dasharray="1 3"/><circle r="6" fill="url(#dith)" stroke="#c8ffd9"/><text class="lbl gold" x="0" y="24" text-anchor="middle">Sol</text>`;
    vm.star_pos.forEach((st) => {
      const [x, y] = polar(st.ly * K, st.angle), stt = status[st.id];
      if (!stt) {
        const end = x > 180;
        s += `<circle cx="${x}" cy="${y}" r="2.5" fill="#2a5a3c"/><text class="lbl" x="${end ? x - 6 : x + 6}" y="${y + 4}" text-anchor="${end ? "end" : "start"}" opacity=".5">${esc(st.name)}</text>`;
        return;
      }
      if (stt === "current" && cur) s += ring(x, y, 13, cur.frac);
      s += `<circle cx="${x}" cy="${y}" r="${stt === "done" ? 6 : 5}" fill="${stt === "done" ? "#5cff9d" : st.color}" stroke="${stt === "done" ? "#c8ffd9" : "none"}"/>`;
      s += `<text class="lbl${stt === "done" ? " gold" : stt === "current" ? " big" : ""}" x="${x + 10}" y="${y + 4}">${esc(st.name)}</text>`;
    });
    if (cur && cur.kind === "build") {
      s += ring(0, 0, 26, cur.frac);
      s += `<text class="lbl big" x="0" y="-34" text-anchor="middle">${esc(cur.name)}</text>`;
    }
    return s + SCAN + "</svg>";
  }

  const BOARDS = { launchpad: boardLaunchpad, orbit: boardOrbit, sol: boardSol, galaxy: boardGalaxy };

  // ------------------------------------------------------------------ header & side
  function header() {
    const t = vm.today;
    const g = Math.min(100, pct(t.reviews / Math.max(1, t.goal)));
    return `<h1 class="inscription">per_aspera_ad_astra<span class="cursor">_</span></h1>
      <div class="stats">
        <span>${t.goal_met ? `Today <b>${num(t.reviews)}</b> cards, goal reached` : `Today <b>${num(t.reviews)}</b> of ${num(t.goal)} cards`}<span class="goalbar"><i style="width:${g}%"></i></span></span>
        <span>${vm.streak ? `<b>${vm.streak}</b>-day streak, +${vm.streak_bonus}%` : "No streak yet"}</span>
        <span><b>${vm.per_card.toFixed(2)}</b> Thrust per card</span>
      </div>
      <div class="who">${vm.founded ? `<div>${esc(vm.team_name)}</div><div class="title">${esc(vm.title)}</div>` : ""}</div>`;
  }

  function choiceButtons(options, kind) {
    return `<div class="choices two">` + options.map((o, i) => `
      <button class="choice ${o.doctrine || ""}" data-${kind}="${i}">
        <span class="label">${esc(o.label)}</span>
        ${o.line ? `<span class="line">${esc(o.line)}</span>` : ""}
        ${o.effect ? `<span class="eff">${esc(o.effect)}</span>` : ""}
      </button>`).join("") + `</div>`;
  }

  function side() {
    let h = "";
    const c = vm.current;
    if (!c) {
      h += `<section><h2>The Near Stars are yours</h2><p class="sub">Act III, the Spiral Arm, is still to be written. Your cards keep adding Thrust until then.</p></section>`;
    } else if (c.choosing) {
      h += `<section><div class="kicker">&gt; ${esc(c.name.toLowerCase())}: choose one</div><h2>${esc(c.prompt)}</h2>
        ${vm.reserve ? `<p class="sub">${num(vm.reserve)} Thrust is waiting for your answer.</p>` : ""}
        ${choiceButtons(c.options, "choose")}</section>`;
    } else {
      h += `<section><div class="kicker">&gt; now building</div><h2>${esc(c.chosen ? c.chosen : c.name)}</h2>
        <p class="sub">${esc(c.line)}</p>
        <div class="bar" role="progressbar" aria-valuenow="${pct(c.frac)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct(c.frac)}%"></i></div>
        <div class="barnote"><span>${pct(c.frac)}%</span><span>about ${num(c.cards_left)} cards to go</span></div></section>`;
    }
    if (vm.dilemma) {
      h += `<section class="dilemma"><div class="text">${esc(vm.dilemma.text)}</div>${choiceButtons(vm.dilemma.options, "dilemma")}</section>`;
    }
    if (vm.upcoming.length) {
      h += `<section class="next"><h3>// up next</h3><ol>${vm.upcoming.map((u) => `<li>${esc(u)}</li>`).join("")}</ol></section>`;
    }
    if (vm.log.length) {
      h += `<section><h3>// log</h3><ul class="log">${vm.log.map((l) => `<li class="${l.kind}">${esc(l.text)}</li>`).join("")}</ul></section>`;
    }
    return h;
  }

  function founding() {
    const c = vm.creeds;
    return `<div class="founding"><div class="inner">
      <h1 class="inscription">per_aspera_ad_astra<span class="cursor">_</span></h1>
      <div class="motto">Through hardships, to the stars</div>
      <label class="prompt">&gt;<input type="text" id="teamName" maxlength="40" placeholder="name your team" aria-label="Team name" value="${esc(ui.name)}"></label>
      <div class="ask">// choose your creed</div>
      <div class="creeds">${Object.keys(c).map((k) => `<button class="creed ${k}${ui.creed === k ? " on" : ""}" data-creed="${k}">
        <div class="c-name">${esc(c[k].name)}</div><div class="c-motto">${esc(c[k].motto)}</div><div class="c-perk">${esc(c[k].perk)}</div></button>`).join("")}</div>
      <button class="btn" id="found" ${ui.creed ? "" : "disabled"}>[ begin ]</button>
      ${vm.lifetime_reviews ? `<p class="note">The ${num(vm.lifetime_reviews)} cards you've already reviewed today go straight into your rocket.</p>` : ""}
    </div></div>`;
  }

  // ------------------------------------------------------------------ render
  function render(next) {
    vm = next;
    clipN = 0;
    $("#top").innerHTML = header();
    const e = vm.era;
    $("#board").innerHTML = BOARDS[vm.board.kind]() +
      `<div class="caption ${vm.board.kind}"><div class="era">Era ${e.roman}: ${esc(e.name)}</div><div class="line">${esc(e.line)}</div></div>`;
    $("#side").innerHTML = side();
    $("#overlay").innerHTML = vm.founded ? "" : founding();
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-choose],[data-dilemma],[data-creed],#found");
    if (!t) return;
    const d = t.dataset;
    if (d.choose !== undefined) send({ type: "choose", option: Number(d.choose) });
    else if (d.dilemma !== undefined) send({ type: "dilemma", option: Number(d.dilemma) });
    else if (d.creed) { ui.name = ($("#teamName") || {}).value || ui.name; ui.creed = d.creed; render(vm); }
    else if (t.id === "found") {
      const name = ($("#teamName").value || "").trim();
      if (!name) { toast("Give your team a name.", true); return; }
      send({ type: "found", name: name, creed: ui.creed });
    }
  });

  window.PAAA = { render, toast };
  document.addEventListener("DOMContentLoaded", () => { if (window.PAAA_INITIAL) render(window.PAAA_INITIAL); });
  if (document.readyState !== "loading" && window.PAAA_INITIAL) render(window.PAAA_INITIAL);
})();
