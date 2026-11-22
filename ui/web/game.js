/* Per Aspera ad Astra — game window.
   Python sends a view model with PAAA.render(vm); the page sends actions
   back with pycmd("paaa:" + JSON). No game rules live here. */
(function () {
  "use strict";

  const RES = ["fuel", "alloys", "research"];
  const RES_NAME = { fuel: "Fuel", alloys: "Alloys", research: "Research" };
  const DOC = { iron: "Iron", reason: "Reason", concord: "Concord" };
  const ui = { tab: "command", selected: null, showBuilt: false, creed: null, name: "" };
  let vm = null;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Math.floor(n).toLocaleString("en-GB");

  function send(action) {
    if (typeof pycmd === "function") pycmd("paaa:" + JSON.stringify(action));
  }

  function toast(msg, isErr) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = "toast"; }, 2600);
  }

  function costHtml(cost) {
    return '<div class="cost">' + RES.filter((r) => cost[r]).map((r) => {
      const short = vm.resources[r] < cost[r] ? " short" : "";
      return `<span class="${r}${short}" title="${RES_NAME[r]}">${num(cost[r])}</span>`;
    }).join("") + "</div>";
  }

  function chip(text) {
    const m = /\+\d+ (Iron|Reason|Concord)$/.exec(text);
    return `<span class="chip ${m ? m[1].toLowerCase() : ""}">${esc(text)}</span>`;
  }

  // ------------------------------------------------------------------ header
  function header() {
    const t = vm.today;
    const pct = Math.min(100, Math.round((t.reviews / Math.max(1, t.goal)) * 100));
    const res = RES.map((r) => `
      <div class="res ${r}"><span class="glyph"></span>
        <span class="amt">${num(vm.resources[r])}</span>
        <span class="name">${RES_NAME[r]}</span>
        <span class="rate">${vm.mult[r].toFixed(2)} per card</span></div>`).join("");
    return `
      <h1 class="inscription">Per aspera ad astra<small>Through hardships, to the stars</small></h1>
      <div class="who">${vm.founded ? `<div class="team">${esc(vm.team_name)}</div><div class="title">${esc(vm.title)}</div>` : ""}</div>
      <div class="economy">${res}
        <div class="today">
          <span>${t.goal_met ? `Today <b>${num(t.reviews)}</b> cards, daily goal reached` : `Today <b>${num(t.reviews)}</b> of ${num(t.goal)} cards`}</span>
          <span class="goalbar" title="${t.goal_met ? "Daily goal reached" : "Daily goal"}"><i style="width:${pct}%"></i></span>
          <span>${vm.streak ? `<b>${vm.streak}</b>-day streak, +${vm.streak_bonus}%` : "No streak yet"}</span>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------------ orrery
  const R = (n) => 30 + n * 36;
  function polar(r, deg) { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }

  function orrery() {
    const pos = {};
    vm.bodies.forEach((b) => { pos[b.id] = polar(R(b.orbit), b.angle); });
    const heldOrbits = new Set([3]);
    vm.worlds.forEach((w) => {
      if (w.parent) {
        const [px, py] = pos[w.parent];
        const parent = vm.bodies.find((b) => b.id === w.parent);
        const [mx, my] = polar((parent ? parent.size : 9) + 13, w.moon_angle);
        pos[w.id] = [px + mx, py + my];
        if (w.status === "held" && parent) heldOrbits.add(parent.orbit);
      } else {
        pos[w.id] = polar(R(w.orbit), w.angle);
        if (w.status === "held") heldOrbits.add(w.orbit);
      }
    });

    let s = `<svg viewBox="-410 -410 820 820" role="img" aria-label="Map of the solar system">`;
    s += `<defs><radialGradient id="sun"><stop offset="0" stop-color="#fff6d6"/><stop offset=".5" stop-color="#f2c45c"/><stop offset="1" stop-color="#f2c45c" stop-opacity="0"/></radialGradient></defs>`;
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 140; i++) {
      s += `<circle cx="${(rnd() * 820 - 410).toFixed(1)}" cy="${(rnd() * 820 - 410).toFixed(1)}" r="${(rnd() * 0.9 + 0.2).toFixed(2)}" fill="#cfd6ff" opacity="${(rnd() * 0.5 + 0.15).toFixed(2)}"/>`;
    }
    for (let n = 1; n <= 10; n++) {
      s += `<circle class="orbit${heldOrbits.has(n) ? " reached" : ""}" r="${R(n)}"${n === 5 ? ' stroke-dasharray="2 5"' : ""}/>`;
    }
    s += `<circle r="34" fill="url(#sun)"/><circle r="11" fill="#fff1c2"/>`;
    vm.bodies.forEach((b) => {
      const [x, y] = pos[b.id];
      const home = b.kind === "home";
      if (b.rings) s += `<ellipse cx="${x}" cy="${y}" rx="${b.size + 8}" ry="${(b.size + 8) * 0.35}" fill="none" stroke="#7d7a95" stroke-width="1.5"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${b.size}" fill="${home ? "#3d7fb8" : "#3a3f63"}" stroke="${home ? "#d9b45a" : "#565b84"}" stroke-width="${home ? 2 : 1}"/>`;
      s += `<text class="body-label" x="${x}" y="${y + b.size + 13}" text-anchor="middle"${home ? ' style="fill:#d9b45a"' : ""}>${esc(b.name)}</text>`;
    });
    vm.worlds.forEach((w) => {
      const [x, y] = pos[w.id];
      const r = w.parent ? 4 : w.size;
      const sel = ui.selected === w.id ? " selected" : "";
      let lx = x, ly = y + r + 13, anchor = "middle";
      if (w.parent) {
        const dx = x - pos[w.parent][0], dy = y - pos[w.parent][1], len = Math.hypot(dx, dy) || 1;
        lx = x + (dx / len) * 9; ly = y + (dy / len) * 9 + 4;
        anchor = dx / len > 0.3 ? "start" : dx / len < -0.3 ? "end" : "middle";
        if (anchor === "middle") ly += dy > 0 ? 6 : -2;
      }
      s += `<g class="world ${w.status}${sel}" data-world="${w.id}" tabindex="0" role="button" aria-label="${esc(w.name)}, ${w.status}">`;
      if (w.status === "available") s += `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 2}"/>`;
      s += `<circle class="halo" cx="${x}" cy="${y}" r="${r + 6}"/>`;
      s += `<circle class="dot" cx="${x}" cy="${y}" r="${r}"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${r + 9}" fill="transparent"/>`;
      s += `<text class="body-label" x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(w.name)}</text></g>`;
    });
    s += "</svg>";
    const e = vm.era;
    s += `<div class="era-caption"><div class="era-name">Era ${e.roman}: ${esc(e.name)}</div>
      <div class="era-sub">${esc(e.subtitle)}</div>
      ${e.total ? `<div class="era-progress">${e.done} of ${e.total} objectives complete. ${vm.worlds_held} of ${vm.worlds_total} worlds held.</div>` : ""}</div>`;
    return s;
  }

  // ------------------------------------------------------------------ panes
  function paneCommand() {
    let h = "";
    if (vm.complete) {
      h += `<div class="victory"><h2 class="inscription">Dominion of Sol<small>Every world from Mercury to Pluto flies your banner</small></h2>
        <p class="narrative">${esc(vm.era.blurb)}</p></div>`;
    }
    if (vm.event) {
      const ev = vm.event;
      h += `<section class="dispatch" aria-label="Today's decision"><h2>${esc(ev.title)}</h2><p class="narrative">${esc(ev.text)}</p>`;
      ev.options.forEach((o, i) => {
        h += `<button class="choice" data-event="${i}" ${o.affordable ? "" : "disabled"}>
          <span class="label">${esc(o.label)}</span>
          <div class="chips">${o.effects.map(chip).join("")}</div></button>`;
      });
      h += `</section>`;
    } else if (vm.founded) {
      h += `<p class="muted">Today's decision appears once you've reviewed some cards.</p>`;
    }
    if (!vm.complete) {
      h += `<h2>Era ${vm.era.roman}: ${esc(vm.era.name)}</h2><p class="narrative">${esc(vm.era.blurb)}</p>`;
      h += `<h3>To advance</h3><ul class="objectives">`;
      vm.objectives.forEach((o) => {
        const tab = o.kind === "project" ? "works" : o.kind === "world" ? "worlds" : "rivals";
        h += `<li><span>${esc(o.name)}</span><button data-goto="${tab}" data-id="${o.id}">View</button></li>`;
      });
      h += `</ul>`;
    }
    h += `<h3>Doctrine</h3><div class="doctrine">`;
    const max = Math.max(10, ...Object.values(vm.doctrine));
    Object.keys(DOC).forEach((d) => {
      h += `<span>${DOC[d]}</span><span class="bar"><i style="width:${(vm.doctrine[d] / max) * 100}%;background:var(--${d})"></i></span><span>${vm.doctrine[d]}</span>`;
    });
    h += `</div><p class="muted" style="margin-top:8px">Each point of doctrine adds 2% to ${"alloys (Iron), research (Reason) or fuel (Concord)"}, and your strongest doctrine sets your title.</p>`;
    h += `<h3>Record</h3><p>${num(vm.lifetime_reviews)} cards reviewed for the cause. Best streak ${vm.best_streak} days.</p>`;
    return h;
  }

  function paneWorks() {
    const era = vm.era.id;
    const list = vm.projects.filter((p) => p.era <= era + 1 && (ui.showBuilt || p.status !== "built"));
    const builtCount = vm.projects.filter((p) => p.status === "built").length;
    let h = `<div class="filter"><label><input type="checkbox" id="showBuilt" ${ui.showBuilt ? "checked" : ""}> Show completed (${builtCount})</label></div>`;
    if (!list.length) h += `<p class="muted">Everything here is complete.</p>`;
    list.forEach((p) => {
      let right;
      if (p.status === "built") right = `<div class="state-note">Complete</div>`;
      else if (p.status === "available") right = `<button class="btn" data-build="${p.id}" ${p.affordable ? "" : "disabled"}>Build</button>`;
      else right = `<div class="state-note">${esc(p.reason)}</div>`;
      h += `<div class="row ${p.status}" id="p-${p.id}">
        <div><div class="name">${esc(p.name)}${p.optional ? ' <span class="muted" style="font-size:12px">optional</span>' : ""}</div>
        ${p.effects ? `<div class="effect">${esc(p.effects)}</div>` : ""}</div>
        ${right}
        <div class="desc">${esc(p.desc)}${p.status !== "built" ? costHtml(p.cost) : ""}</div></div>`;
    });
    return h;
  }

  function approachesHtml(list, kind, id) {
    return `<div class="approaches">` + list.map((a) => `
      <div class="approach ${a.key}"><div class="a-name">${esc(a.label)}</div>
        <div class="a-desc">${esc(a.desc)}</div>${costHtml(a.cost)}
        <button class="btn" data-${kind}="${id}" data-approach="${a.key}" ${a.affordable ? "" : "disabled"}>${esc(a.label)}</button></div>`).join("") + `</div>`;
  }

  function paneWorlds() {
    let h = "";
    const order = { available: 0, held: 1, locked: 2, future: 3 };
    const worlds = vm.worlds.slice().sort((a, b) => order[a.status] - order[b.status] || a.era - b.era);
    worlds.forEach((w) => {
      if (w.status === "future" && w.era > vm.era.id + 1 && ui.selected !== w.id) return;
      const sel = ui.selected === w.id;
      let right = "";
      if (w.status === "held") right = `<div class="state-note">Yours, by ${esc(w.approach_label)}</div>`;
      else if (w.status !== "available") right = `<div class="state-note">${esc(w.reason)}</div>`;
      h += `<div class="row ${w.status === "held" ? "built" : w.status}" id="w-${w.id}" ${sel ? 'style="background:#18214c"' : ""}>
        <div><div class="name">${esc(w.name)}</div>
          <div class="effect">${esc(w.yields)}</div></div>${right}
        <div class="desc">${w.holder ? `Held by the ${esc(w.holder)}. ` : "Unclaimed. "}${esc(w.desc)}</div>
        ${w.status === "available" ? approachesHtml(w.approaches, "claim", w.id) : ""}</div>`;
    });
    const hidden = vm.worlds.filter((w) => w.status === "future" && w.era > vm.era.id + 1).length;
    if (hidden) h += `<p class="muted" style="margin-top:14px">${hidden} more worlds lie further out. Select one on the map to read about it.</p>`;
    return h;
  }

  function paneRivals() {
    let h = `<p class="narrative">Four teams, one sky. Rivals you beat to orbit will join you cheaply. Rivals who get there first will expect a much better deal.</p>`;
    if (!vm.orbit_reached) {
      h += `<div class="race"><div class="lane you"><span>${esc(vm.team_name || "Your team")}</span><span class="track"><i style="width:${Math.round(vm.my_race_progress * 100)}%"></i></span><span class="eta">${Math.round(vm.my_race_progress * 100)}%</span></div>`;
      vm.rivals.forEach((r) => {
        h += `<div class="lane"><span>${esc(r.name)}</span><span class="track"><i style="width:${Math.round(r.progress * 100)}%"></i></span>
          <span class="eta">${r.days_left ? r.days_left + (r.days_left === 1 ? " day" : " days") : "In orbit"}</span></div>`;
      });
      h += `</div><p class="muted">Rivals move on a fixed schedule. Your bar moves with your rocket programme in Works.</p>`;
    }
    vm.rivals.forEach((r) => {
      let right = "";
      if (r.status === "absorbed") right = `<div class="state-note">Joined you by ${esc(r.absorbed_label)}</div>`;
      else if (r.status === "racing") right = `<div class="state-note">Racing you to orbit</div>`;
      else right = `<div class="state-note">${r.beaten ? "You beat them to orbit" : "They reached orbit first"}</div>`;
      h += `<div class="row ${r.status === "absorbed" ? "built" : ""}" id="r-${r.id}">
        <div><div class="name">${esc(r.name)}</div><div class="effect">${esc(r.perk)} when they join</div></div>${right}
        <div class="desc">${esc(r.desc)}</div>
        ${r.status === "available" ? approachesHtml(r.approaches, "absorb", r.id) : ""}</div>`;
    });
    return h;
  }

  function paneChronicle() {
    if (!vm.log.length) return `<p class="muted">Nothing has happened yet. Review some cards to begin.</p>`;
    return `<ul class="log">` + vm.log.map((l, i) => {
      const prev = vm.log[i + 1];
      return `<li class="${l.kind}"><span class="d">${prev && prev.day === l.day ? "" : "Day " + (l.day - (vm.log[vm.log.length - 1].day) + 1)}</span><span>${esc(l.text)}</span></li>`;
    }).join("") + `</ul>`;
  }

  const PANES = { command: ["Command", paneCommand], works: ["Works", paneWorks], worlds: ["Worlds", paneWorlds],
    rivals: ["Rivals", paneRivals], chronicle: ["Chronicle", paneChronicle] };

  function tabs() {
    const avail = vm.projects.filter((p) => p.status === "available" && p.affordable).length;
    const worlds = vm.worlds.filter((w) => w.status === "available").length;
    const counts = { command: vm.event ? 1 : 0, works: avail, worlds: worlds,
      rivals: vm.rivals.filter((r) => r.status === "available").length };
    return Object.keys(PANES).map((k) => `<button class="tab${ui.tab === k ? " on" : ""}" data-tab="${k}">${PANES[k][0]}${counts[k] ? `<span class="count">${counts[k]}</span>` : ""}</button>`).join("");
  }

  // ------------------------------------------------------------------ founding
  function founding() {
    const c = vm.creeds;
    return `<div class="founding"><div class="inner">
      <h1 class="inscription">Per aspera ad astra<small>Through hardships, to the stars</small></h1>
      <p class="narrative">Earth is running out of time. Four teams are racing to build a rocket that can reach orbit. Whoever gets there first will lead humanity off-world. Every card you review fuels your team.</p>
      <label class="field">Name your team<input type="text" id="teamName" maxlength="40" placeholder="e.g. The Ascendant Works" value="${esc(ui.name)}"></label>
      <div>Choose your creed. It shapes your bonuses and how your society is remembered.</div>
      <div class="creeds">${Object.keys(c).map((k) => `<button class="creed ${k}${ui.creed === k ? " on" : ""}" data-creed="${k}">
        <div class="c-name">${esc(c[k].name)}</div><div class="c-motto">${esc(c[k].motto)}</div><div class="c-desc">${esc(c[k].desc)}</div></button>`).join("")}</div>
      <button class="btn go" id="found" ${ui.creed ? "" : "disabled"}>Found your team</button>
      ${vm.lifetime_reviews ? `<p class="muted" style="text-align:center;margin-top:12px">${num(vm.lifetime_reviews)} cards already reviewed are waiting as resources.</p>` : ""}
    </div></div>`;
  }

  // ------------------------------------------------------------------ render
  function render(next) {
    vm = next;
    const scroll = $("#pane") ? $("#pane").scrollTop : 0;
    $("#top").innerHTML = header();
    $("#orrery").innerHTML = orrery();
    $("#tabs").innerHTML = tabs();
    $("#pane").innerHTML = PANES[ui.tab][1]();
    $("#pane").scrollTop = scroll;
    $("#overlay").innerHTML = vm.founded ? "" : founding();
  }

  function goTo(tab, anchor) {
    ui.tab = tab;
    render(vm);
    $("#pane").scrollTop = 0;
    if (anchor) { const el = document.getElementById(anchor); if (el) el.scrollIntoView({ block: "start" }); }
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab],[data-goto],[data-build],[data-claim],[data-absorb],[data-event],[data-world],[data-creed],#found");
    if (!t) return;
    const d = t.dataset;
    if (d.tab) goTo(d.tab);
    else if (d.goto) { if (d.goto === "worlds") ui.selected = d.id; goTo(d.goto, { works: "p-", worlds: "w-", rivals: "r-" }[d.goto] + d.id); }
    else if (d.build) send({ type: "build", id: d.build });
    else if (d.claim) send({ type: "claim", id: d.claim, approach: d.approach });
    else if (d.absorb) send({ type: "absorb", id: d.absorb, approach: d.approach });
    else if (d.event !== undefined) send({ type: "event", option: Number(d.event) });
    else if (d.world) { ui.selected = d.world; goTo("worlds", "w-" + d.world); }
    else if (d.creed) { ui.name = ($("#teamName") || {}).value || ui.name; ui.creed = d.creed; render(vm); }
    else if (t.id === "found") {
      const name = ($("#teamName").value || "").trim();
      if (!name) { toast("Give your team a name.", true); return; }
      send({ type: "found", name: name, creed: ui.creed });
    }
  });
  document.addEventListener("keydown", (e) => {
    const w = e.target.closest && e.target.closest("[data-world]");
    if (w && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); w.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "showBuilt") { ui.showBuilt = e.target.checked; render(vm); }
  });

  window.PAAA = { render, toast };
  document.addEventListener("DOMContentLoaded", () => { if (window.PAAA_INITIAL) render(window.PAAA_INITIAL); });
  if (document.readyState !== "loading" && window.PAAA_INITIAL) render(window.PAAA_INITIAL);
})();
