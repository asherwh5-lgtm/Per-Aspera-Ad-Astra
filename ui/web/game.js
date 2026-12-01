/* Per Aspera ad Astra — drawing and interface. Rules live in econ.js.
   Runs in two places:
   - inside Anki (window.PAAA_BOOT is set): the save lives in the collection, and
     Anki sends review counts per day through PAAA.sync();
   - in a browser as a preview with test buttons (saves to localStorage). */
(function () {
  "use strict";
  const E = window.ECON;
  const KEY = "paaa-tycoon-v1";
  const BOOT = window.PAAA_BOOT || null;
  const ANKI = !!BOOT;
  let S = load() || E.newState();
  const ui = { view: "colony", ci: 0, sel: null, tile: null, crewSel: null, menus: true, full: false, ready: false, allBuild: true, demolish: null, make: { name: "", style: 3, field: "porphyry" } };

  // saves from the earlier version of the prototype get the new fields filled in
  function load() {
    try {
      return E.migrate(ANKI ? BOOT.state : JSON.parse(localStorage.getItem(KEY)));
    } catch (e) { return null; }
  }
  let lastSent = null;
  function save() {
    if (ANKI) {
      const job = E.jobs(S).map(({ ci, b }) => ({ name: E.BUILDINGS[b.type].name, to: b.job.to, left: Math.ceil(b.job.left), total: Math.ceil(b.job.total || b.job.left), planet: E.planet(S.colonies[ci].planet).name })).sort((a, b) => a.left - b.left)[0] || null;
      const summary = { credits: Math.floor(S.credits), perCard: E.perCard(S), raid: S.raid ? { need: S.raid.need, charge: S.raid.charge } : null,
        worlds: S.captured.length, totalWorlds: E.PLANETS.length, won: !!S.won, job, streak: S.streak, today: S.today, goal: E.GOAL, name: S.commander ? S.commander.name : null };
      // only write when something changed: the save syncs with the collection, so keep writes rare
      const payload = JSON.stringify({ game: S, summary });
      if (payload === lastSent) return;
      lastSent = payload;
      send("paaa:save:" + payload);
      return;
    }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }

  // Anki's bridge can appear a moment after the page starts
  function send(msg, tries) {
    if (typeof window.pycmd === "function") return window.pycmd(msg);
    if ((tries || 0) < 50) setTimeout(() => send(msg, (tries || 0) + 1), 100);
  }

  const $ = (q) => document.querySelector(q);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function fmt(n) {
    n = Math.floor(n);
    if (n < 10000) return n.toLocaleString("en-GB");
    if (n < 1e6) return (n / 1000).toFixed(n < 1e5 ? 1 : 0) + "k";
    return (n / 1e6).toFixed(n < 1e7 ? 2 : 1) + "M";
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
    return "#" + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
  }

  // ==================================================================
  // ART — two looks: "day" (architectural model) and "night" (cinematic)
  // ==================================================================
  const LOOK = "term";

  const LOOKS = {};
  LOOKS.term = {
    marble: ["#163322", "#0e2416", "#08170e"], stone: ["#11291a", "#0b1d12", "#06120b"], dark: ["#0a1d11", "#07150c", "#040d07"],
    roof: ["#143020", "#0d2216", "#08150d"], lead: ["#12301e", "#0b2114", "#06140c"],
    gold: "#86ffb4", goldHi: "#d2ffe0", goldDk: "#3fb36e", steel: "#55e08f",
    glass: "#0b2717", glassHi: "#5dff9a", glow: "#a8ffcb", win: "#a8ffcb", winGlow: true,
    shadow: "#000", shadowA: .55, edge: -.18, tree: "#174a2a", cypress: "#123d22", water: "#082214",
    person: "#a8ffcb", cape: "#d6463a", night: true, grain: .18,
    line: "#3be37c", pave: ["#08160d", "#07130b"], grid: "#1c5c34", term: true
  };
  const A = () => LOOKS[LOOK];

  // The phosphor look used to be a live SVG filter over the whole world, which Anki's
  // web view had to recompute on every frame. Now every colour is turned green once,
  // when the picture is built: same look, no filter at paint time.
  const PHOS = new Map();
  let BRIGHT = 1.15;   // Settings → Brightness
  function phos(hex) {
    let h = hex.slice(1);
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    let out = PHOS.get(h);
    if (out) return out;
    const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    const L = (k) => Math.max(0, Math.min(1, k));
    const R = 1.1 * Math.pow(L(.07 * r + .14 * g + .03 * b), .85);
    const G = 1.15 * Math.pow(L(.36 * r + .72 * g + .14 * b + .01), .8);
    const B = 1.1 * Math.pow(L(.14 * r + .28 * g + .055 * b), .85);
    const c = (v) => Math.round(L(v * BRIGHT) * 255).toString(16).padStart(2, "0");
    out = "#" + c(R) + c(G) + c(B);
    PHOS.set(h, out);
    return out;
  }
  // Green everything except parts marked <!--keep-->...<!--/keep--> (enemies and people keep their colours).
  function green(svg) {
    return svg.split(/(<!--keep-->[\s\S]*?<!--\/keep-->)/).map((part, i) =>
      i % 2 ? part : part.replace(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, phos)).join("")
      .replace(/ filter="url\(#(?:phos|bloom|soft)\)"/g, "");
  }
  const ed = (c) => A().line || shade(c, A().edge);

  // ------------------------------------------------------------------ planet themes (raw colours, adjusted per look)
  const THEMES = {
    earth:    { sky: ["#9cc4e4", "#f2e6d6"], ground: "#8fa274", side: "#8a7258", deco: ["olive", "cypress"], space: false, obj: null },
    luna:     { sky: ["#05060c", "#1b1e2c"], ground: "#b4b6bc", side: "#77787f", deco: ["rock"], space: true, obj: "earth" },
    mars:     { sky: ["#c88f72", "#ecd2bb"], ground: "#b8735a", side: "#7a4030", deco: ["rock"], space: false, obj: "phobos" },
    ceres:    { sky: ["#07080f", "#232030"], ground: "#8d8790", side: "#55505a", deco: ["rock", "crystal"], space: true, obj: "belt" },
    europa:   { sky: ["#070d1c", "#1f3350"], ground: "#e3eaf0", side: "#8ea4b6", deco: ["ice"], space: true, obj: "jupiter" },
    titan:    { sky: ["#b98443", "#e9c88e"], ground: "#b99a62", side: "#7a6037", deco: ["rock"], space: false, obj: "saturn" },
    pluto:    { sky: ["#0c0a14", "#2e2638"], ground: "#e6d6c8", side: "#9a8476", deco: ["ice"], space: true, obj: "charon" },
    proxima:  { sky: ["#2a1020", "#a4566c"], ground: "#7d5a92", side: "#45304f", deco: ["frond"], space: false, obj: "redsun" },
    barnard:  { sky: ["#120606", "#4a1a18"], ground: "#8a4a3c", side: "#4a221a", deco: ["rock"], space: true, obj: "redsun" },
    sirius:   { sky: ["#0c1730", "#7a9ccc"], ground: "#d9e6ef", side: "#7489a6", deco: ["crystal"], space: false, obj: "whitesun" },
    tauceti:  { sky: ["#77b0c6", "#f0e4cf"], ground: "#d9c79a", side: "#9a855a", deco: ["cypress", "olive"], space: false, obj: "sun" },
    trappist: { sky: ["#0f2e2e", "#6fae99"], ground: "#5f9c7a", side: "#2f5a45", deco: ["frond", "cypress"], space: false, obj: "planets" },
    core:     { sky: ["#120624", "#5a2f88"], ground: "#4a3a66", side: "#1e1530", deco: ["obelisk"], space: true, obj: "core" }
  };
  // planet colours toned to the current look
  function T(th) {
    const a = A();
    if (a.term) return { sky: ["#000000", th.space ? "#010402" : "#020a05"], ground: "#06120a", side: "#04100a", stars: true };
    if (!a.night) return {
      sky: [mix(th.sky[0], "#e8e6e0", th.space ? .15 : .45), mix(th.sky[1], "#f1efe9", .5)],
      ground: mix(th.ground, "#b9b6a6", .45), side: mix(th.side, "#9d968a", .35), stars: th.space
    };
    return {
      sky: [mix(th.sky[0], "#05070f", .82), mix(th.sky[1], "#0c1020", .72)],
      ground: mix(th.ground, "#121624", .72), side: mix(th.side, "#0d1019", .7), stars: true
    };
  }

  // ------------------------------------------------------------------ isometric primitives
  const TW = 96, TH = 48, D = 46;
  const P = (q, r) => [(q - r) * TW / 2, (q + r - (E.GRID - 1)) * TH / 2];
  const pts = (a) => a.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const f1 = (n) => n.toFixed(1);

  // defs for small pictures: ids must not clash with the world's
  const thumbDefs = () => defs().replace(/id="(\w+)"/g, 'id="t_$1"').replace(/url\(#(\w+)\)/g, "url(#t_$1)");
  function defs() {
    const a = A();
    return `<defs>
      <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>
      <filter id="bloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="n"/>
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${a.grain} 0"/><feComposite operator="in" in2="SourceGraphic"/></filter>
      <filter id="mottle" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="9" result="n"/>
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${a.night ? .35 : .22} 0"/><feComposite operator="in" in2="SourceGraphic"/></filter>
      <pattern id="dith" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="${a.line || "#fff"}" opacity=".55"/><rect x="1.5" y="1.5" width="1" height="1" fill="${a.line || "#fff"}" opacity=".3"/></pattern>
      <pattern id="dith2" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="${a.line || "#fff"}" opacity=".35"/></pattern>
      <radialGradient id="shadowG"><stop offset=".35" stop-color="${a.shadow}"/><stop offset="1" stop-color="${a.shadow}" stop-opacity="0"/></radialGradient>
      <radialGradient id="lightPool"><stop offset="0" stop-color="#ffcf86" stop-opacity=".38"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></radialGradient>
      <radialGradient id="cyanPool"><stop offset="0" stop-color="${a.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${a.glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="dome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${a.lead[0]}"/><stop offset=".55" stop-color="${a.lead[1]}"/><stop offset="1" stop-color="${a.lead[2]}"/></linearGradient>
      <linearGradient id="goldDome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${a.goldHi}"/><stop offset=".5" stop-color="${a.gold}"/><stop offset="1" stop-color="${a.goldDk}"/></linearGradient>
      <linearGradient id="glassG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a.glassHi}" stop-opacity=".8"/><stop offset="1" stop-color="${a.glass}" stop-opacity=".55"/></linearGradient>
    </defs>`;
  }

  // box with three shaded faces and crisp model edges
  function box3(x, y, s, h, cols, lift, sy) {
    lift = lift || 0; sy = sy || s;
    const a = A(), hx = s * TW / 2, hy = sy * TH / 2, b = y - lift, t = b - h, e = ed;
    return `<polygon points="${pts([[x - hx, t], [x, t + hy], [x, b + hy], [x - hx, b]])}" fill="${cols[1]}" stroke="${e(cols[1])}" stroke-width=".5"/>` +
      `<polygon points="${pts([[x, t + hy], [x + hx, t], [x + hx, b], [x, b + hy]])}" fill="${cols[2]}" stroke="${e(cols[2])}" stroke-width=".5"/>` +
      `<polygon points="${pts([[x, t - hy], [x + hx, t], [x, t + hy], [x - hx, t]])}" fill="${cols[0]}" stroke="${e(cols[0])}" stroke-width=".5"/>` +
      (a.term ? `<polygon points="${pts([[x, t - hy], [x + hx, t], [x, t + hy], [x - hx, t]])}" fill="url(#dith)"/><polygon points="${pts([[x - hx, t], [x, t + hy], [x, b + hy], [x - hx, b]])}" fill="url(#dith2)"/>` : "");
  }
  // point on a box face: side l/r, u across 0..1 (back to front), v up 0..1
  function facePt(x, y, s, h, lift, side, u, v) {
    const hx = s * TW / 2, hy = s * TH / 2, b = y - (lift || 0);
    return side === "l" ? [x - hx + u * hx, b + u * hy - v * h] : [x + hx - u * hx, b + u * hy - v * h];
  }
  function faceQuad(x, y, s, h, lift, side, u0, u1, v0, v1, fill, extra) {
    const p = (u, v) => facePt(x, y, s, h, lift, side, u, v);
    return `<polygon points="${pts([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)])}" fill="${fill}" ${extra || ""}/>`;
  }
  function cyl3(x, y, rx, h, cols, lift, ryf) {
    lift = lift || 0;
    const a = A(), ry = rx * (ryf || .5), b = y - lift, t = b - h;
    return `<path d="M${f1(x - rx)},${f1(t)} L${f1(x - rx)},${f1(b)} A${rx},${ry} 0 0 0 ${f1(x)},${f1(b + ry)} L${f1(x)},${f1(t + ry)} A${rx},${ry} 0 0 1 ${f1(x - rx)},${f1(t)} Z" fill="${cols[1]}"/>` +
      `<path d="M${f1(x)},${f1(t + ry)} L${f1(x)},${f1(b + ry)} A${rx},${ry} 0 0 0 ${f1(x + rx)},${f1(b)} L${f1(x + rx)},${f1(t)} A${rx},${ry} 0 0 1 ${f1(x)},${f1(t + ry)} Z" fill="${cols[2]}"/>` +
      `<ellipse cx="${f1(x)}" cy="${f1(t)}" rx="${rx}" ry="${ry}" fill="${cols[0]}" stroke="${ed(cols[0])}" stroke-width=".5"/>`;
  }
  // a slender column in front of a face, drawn in that face's perspective
  function faceColumn(x, y, s, h, lift, side, u, colW, out) {
    const a = A(), p = (uu, v) => { const q = facePt(x, y, s, h, lift, side, uu, v); return [q[0] + (side === "l" ? -out : out), q[1] + out * .5]; };
    const w = colW / (s * TW);   // width in u units
    return `<polygon points="${pts([p(u - w, 0), p(u + w, 0), p(u + w, 1), p(u - w, 1)])}" fill="${side === "l" ? a.marble[0] : a.marble[1]}" stroke="${ed(a.marble[1])}" stroke-width=".4"/>` +
      `<polygon points="${pts([p(u - w * 1.7, .96), p(u + w * 1.7, .96), p(u + w * 1.7, 1.02), p(u - w * 1.7, 1.02)])}" fill="${a.marble[0]}"/>`;
  }
  // a pitched roof with a pediment on the left face: s = footprint, at height top (from ground), ridge rh
  function gable(x, y, s, top, rh, cols) {
    const a = A(), hx = s * TW / 2, hy = s * TH / 2, t = y - top;
    const L = [x - hx, t], F = [x, t + hy], R = [x + hx, t], B = [x, t - hy];
    const r1 = [(L[0] + F[0]) / 2, (L[1] + F[1]) / 2 - rh], r2 = [(B[0] + R[0]) / 2, (B[1] + R[1]) / 2 - rh];
    return `<polygon points="${pts([L, r1, r2, B])}" fill="${cols[0]}" stroke="${ed(cols[0])}" stroke-width=".5"/>` +
      `<polygon points="${pts([F, r1, r2, R])}" fill="${cols[2]}" stroke="${ed(cols[2])}" stroke-width=".5"/>` +
      // roof tile lines
      [.25, .5, .75].map((k) => `<line x1="${f1(F[0] + (R[0] - F[0]) * k)}" y1="${f1(F[1] + (R[1] - F[1]) * k)}" x2="${f1(r1[0] + (r2[0] - r1[0]) * k)}" y2="${f1(r1[1] + (r2[1] - r1[1]) * k)}" stroke="${shade(cols[2], -.15)}" stroke-width=".5"/>`).join("") +
      `<polygon points="${pts([L, F, r1])}" fill="${a.marble[1]}" stroke="${ed(a.marble[1])}" stroke-width=".5"/>` +
      `<polyline points="${pts([L, r1, F])}" fill="none" stroke="${a.marble[0]}" stroke-width="1.4"/>` +
      `<polygon points="${pts([[L[0] + (F[0] - L[0]) * .3, L[1] + (F[1] - L[1]) * .3 - 1.5], [L[0] + (F[0] - L[0]) * .7, L[1] + (F[1] - L[1]) * .7 - 1.5], [r1[0], r1[1] + rh * .45]])}" fill="none" stroke="${a.gold}" stroke-width=".7" opacity=".8"/>`;
  }
  function domeShape(x, y, rx, lift, fill, ribs) {
    const a = A(), b = y - lift, h = rx * .78;
    let o = `<path d="M${f1(x - rx)},${f1(b)} A${rx},${f1(h)} 0 0 1 ${f1(x + rx)},${f1(b)} A${rx},${f1(rx * .42)} 0 0 1 ${f1(x - rx)},${f1(b)} Z" fill="${fill}"/>`;
    if (ribs) for (let i = -2; i <= 2; i++) o += `<path d="M${f1(x + i * rx * .38)},${f1(b + rx * .4 * Math.cos(i * .55))} Q${f1(x + i * rx * .3)},${f1(b - h * .7)} ${f1(x)},${f1(b - h)}" fill="none" stroke="${a.night ? a.goldDk : shade(a.lead[1], -.15)}" stroke-width=".6" opacity=".8"/>`;
    return o + `<ellipse cx="${f1(x)}" cy="${f1(b)}" rx="${rx}" ry="${f1(rx * .42)}" fill="none" stroke="${a.marble[0]}" stroke-width="1"/>`;
  }
  const shadowAt = (x, y, rx, ry) => { const a = A(); return `<ellipse cx="${f1(x + 4)}" cy="${f1(y + 4)}" rx="${rx}" ry="${ry}" fill="url(#shadowG)" opacity="${a.shadowA * 1.4}"/>`; };
  const pool = (x, y, r) => A().night ? `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .5}" fill="url(#lightPool)"/>` : "";
  // a lit (night) or dark-glass (day) window on a face
  function window_(x, y, s, h, lift, side, u, v, w, hh) {
    const a = A();
    return faceQuad(x, y, s, h, lift, side, u, u + w, v, v + hh, a.win, a.night ? `filter="url(#bloom)" opacity=".95"` : `opacity=".85"`);
  }

  // ------------------------------------------------------------------ buildings
  const ART = {
    // Curia: stepped stylobate, peristyle temple with a pediment; a domed rotunda behind from Lv2
    hq(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 46, 22) + pool(x, y + 8, 60);
      s += box3(x, y, .94, 2.5, a.stone) + box3(x, y, .88, 2.5, a.stone, 2.5) + box3(x, y, .82, 2.5, a.marble, 5);
      const base = 7.5, colH = 17 + 2 * L, cs = .7;
      if (L >= 2) {   // rotunda behind
        const rx = 15 + L, rh = 10 + 2 * L, cx = x + 14, cy = y - 12;
        s += cyl3(cx, cy, rx, rh, a.marble, base);
        for (let i = 1; i < 5; i++) s += `<line x1="${f1(cx - rx + i * rx * .4)}" y1="${f1(cy - base - rh + 2)}" x2="${f1(cx - rx + i * rx * .4)}" y2="${f1(cy - base + rx * .35)}" stroke="${shade(a.marble[1], -.12)}" stroke-width=".5"/>`;
        s += domeShape(cx, cy, rx + 1, base + rh, L >= 5 ? "url(#goldDome)" : "url(#dome)", true);
        s += cyl3(cx, cy - rx * .78 - 1, 3, 4, [a.goldHi, a.gold, a.goldDk], base + rh);
      }
      // cella and peristyle
      s += box3(x, y, .5, colH, a.dark, base);
      for (let i = 0; i < 3; i++) s += window_(x, y, .5, colH, base, "r", .18 + i * .25, .25, .1, .45);
      const nl = L >= 3 ? 7 : 6, nr = L >= 3 ? 5 : 4;
      for (let i = 0; i < nr; i++) s += faceColumn(x, y, cs, colH, base, "r", .1 + i * (.8 / (nr - 1)), 2.6, 0);
      for (let i = 0; i < nl; i++) s += faceColumn(x, y, cs, colH, base, "l", .06 + i * (.88 / (nl - 1)), 2.6, 0);
      s += box3(x, y, .74, 3, a.marble, base + colH);
      s += `<polyline points="${pts([facePt(x, y, .74, 3, base + colH, "l", 0, .4), facePt(x, y, .74, 3, base + colH, "l", 1, .4), facePt(x, y, .74, 3, base + colH, "r", 0, .4)])}" fill="none" stroke="${a.gold}" stroke-width=".7"/>`;
      s += gable(x, y, .74, base + colH + 3, 11, a.roof);
      if (L >= 3) {   // bronze quadriga on the apex
        const ap = [x - .74 * TW / 4, y - base - colH - 3 + .74 * TH / 4 - 11];
        s += `<path d="M${f1(ap[0] - 4)},${f1(ap[1])} l2,-5 l3,0 l1,-3 l2,3 l1,5 Z" fill="${a.gold}"/>`;
      }
      if (L >= 4) [[-34, 6], [34, 6]].forEach(([dx, dy]) => {   // twin obelisks with bronze tips
        s += box3(x + dx, y + dy, .07, 30, a.marble, 0) + `<polygon points="${pts([[x + dx - 3.4, y + dy - 30], [x + dx + 3.4, y + dy - 30], [x + dx, y + dy - 37]])}" fill="${a.gold}"/>`;
        if (a.night) s += `<circle cx="${x + dx}" cy="${y + dy - 38}" r="1.6" fill="${a.glow}" filter="url(#bloom)"/>`;
      });
      if (L >= 5) s += `<ellipse cx="${x + 14}" cy="${y - 12 - base - 30 - 2 * L}" rx="26" ry="7" fill="none" stroke="${a.glow}" stroke-width=".8" opacity="${a.night ? .9 : .5}"${a.night ? ` filter="url(#bloom)"` : ""}/>`;
      s += `<polyline points="${pts([[x - .88 * TW / 2, y - 5], [x, y - 5 + .88 * TH / 2], [x + .88 * TW / 2, y - 5]])}" fill="none" stroke="${a.glow}" stroke-width=".7" opacity="${a.night ? .9 : .35}"/>`;
      return s;
    },
    // Aurarium: a stone platform over a shaft, a steel headframe with a winding wheel, an ore house
    mine(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 40, 19) + pool(x, y + 6, 46);
      s += box3(x, y, .84, 4, a.stone);
      // shaft
      s += `<polygon points="${pts([[x - 14, y - 4 - 2], [x, y - 4 + 5], [x + 14, y - 4 - 2], [x, y - 4 - 9]])}" fill="${a.night ? "#0c0d14" : "#3d3832"}"/>`;
      s += `<ellipse cx="${x}" cy="${y - 6}" rx="7" ry="3" fill="${a.gold}" opacity="${a.night ? .9 : .35}"${a.night ? ` filter="url(#bloom)"` : ""}/>`;
      // ore house with a gabled roof
      s += box3(x - 22, y - 2, .3, 10, a.marble, 4) + gable(x - 22, y - 2, .3, 14, 6, L >= 5 ? [a.goldHi, a.gold, a.goldDk] : a.roof);
      s += window_(x - 22, y - 2, .3, 10, 4, "r", .3, .3, .3, .4);
      if (L >= 3) s += box3(x + 22, y - 4, .26, 9, a.marble, 4) + gable(x + 22, y - 4, .26, 13, 5, a.roof);
      if (L >= 2) s += `<polygon points="${pts([[x + 6, y - 4], [x + 24, y + 5], [x + 24, y + 3], [x + 6, y - 6]])}" fill="${a.dark[1]}"/>`;
      // headframe
      const hh = 30 + 5 * L, top = y - 4 - hh, st = a.steel;
      s += `<g stroke="${st}" stroke-width="1.3" fill="none"><line x1="${x - 9}" y1="${y - 4}" x2="${x - 2}" y2="${top}"/><line x1="${x + 9}" y1="${y - 4}" x2="${x + 2}" y2="${top}"/>` +
        [.25, .5, .75].map((k) => `<line x1="${f1(x - 9 + 7 * k)}" y1="${f1(y - 4 - hh * k)}" x2="${f1(x + 9 - 7 * k)}" y2="${f1(y - 4 - hh * k)}"/>`).join("") +
        `<line x1="${x - 9}" y1="${y - 4}" x2="${x + 6}" y2="${y - 4 - hh * .5}"/><line x1="${x + 9}" y1="${y - 4 - hh * .5}" x2="${x - 4}" y2="${top + 4}"/></g>`;
      s += `<line x1="${x + 2}" y1="${top}" x2="${x + 18}" y2="${y - 12}" stroke="${st}" stroke-width="1.6"/>`;
      s += `<circle cx="${x}" cy="${top - 3}" r="5" fill="none" stroke="${a.gold}" stroke-width="1.3"/><circle cx="${x}" cy="${top - 3}" r="1" fill="${a.gold}"/>`;
      if (L >= 4) s += `<circle cx="${x + 7}" cy="${top + 3}" r="3.5" fill="none" stroke="${a.gold}" stroke-width="1"/>`;
      s += `<line x1="${x}" y1="${top + 2}" x2="${x}" y2="${y - 7}" stroke="${shade(st, -.2)}" stroke-width=".5"/>`;
      // ore pile
      s += `<polygon points="${pts([[x + 10, y + 6], [x + 15, y - 1], [x + 21, y + 6]])}" fill="${a.gold}" opacity=".9"/><polygon points="${pts([[x + 15, y - 1], [x + 21, y + 6], [x + 17, y + 7]])}" fill="${a.goldDk}"/>`;
      if (a.night) s += `<circle cx="${x}" cy="${top - 10}" r="1.5" fill="#ff6b5a" filter="url(#bloom)" class="blink"/>`;
      return s;
    },
    // Observatory: a round temple of slender columns under a lead dome with a viewing slit and telescope
    lab(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 38, 18) + pool(x, y + 6, 50);
      s += cyl3(x, y, 34, 2.5, a.stone) + cyl3(x, y, 30, 2.5, a.marble, 2.5);
      const R = 22, ry = R * .5, h = 18 + 2 * L, b = y - 5, n = 12;
      const cols = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [x + R * Math.cos(t), b + ry * Math.sin(t), Math.sin(t), Math.cos(t)]; });
      const col = ([cx, cy, , c]) => `<rect x="${f1(cx - 1.3)}" y="${f1(cy - h)}" width="2.6" height="${h}" fill="${c < 0 ? a.marble[0] : a.marble[1]}" stroke="${ed(a.marble[1])}" stroke-width=".3"/><rect x="${f1(cx - 2)}" y="${f1(cy - h - 1)}" width="4" height="1.4" fill="${a.marble[0]}"/>`;
      cols.filter((c) => c[2] < 0).forEach((c) => { s += col(c); });
      s += cyl3(x, y, R - 6, h, a.dark, 5);
      if (a.night) s += `<ellipse cx="${x}" cy="${b - h * .4}" rx="10" ry="${h * .3}" fill="${a.win}" opacity=".45" filter="url(#bloom)"/>`;
      cols.filter((c) => c[2] >= 0).forEach((c) => { s += col(c); });
      s += `<ellipse cx="${x}" cy="${f1(b - h - 1)}" rx="${R + 3}" ry="${ry + 1.5}" fill="${a.marble[0]}" stroke="${ed(a.marble[1])}" stroke-width=".5"/>`;
      s += `<ellipse cx="${x}" cy="${f1(b - h - 1)}" rx="${R + 3}" ry="${ry + 1.5}" fill="none" stroke="${a.gold}" stroke-width=".6" transform="translate(0 1.5)"/>`;
      s += domeShape(x, y, R + 1, 5 + h + 2, L >= 5 ? "url(#goldDome)" : "url(#dome)", true);
      // viewing slit and telescope
      s += `<path d="M${x - 2},${f1(b - h - 3)} L${x - 3},${f1(b - h - 3 - (R + 1) * .74)} L${x + 3},${f1(b - h - 3 - (R + 1) * .74)} L${x + 2},${f1(b - h - 3)} Z" fill="${a.night ? "#0b0d16" : "#4a4f52"}"/>`;
      if (L >= 2) s += `<line x1="${x}" y1="${f1(b - h - 10)}" x2="${x + 14}" y2="${f1(b - h - 30)}" stroke="${a.steel}" stroke-width="3.2" stroke-linecap="round"/><line x1="${x + 13}" y1="${f1(b - h - 29)}" x2="${x + 16}" y2="${f1(b - h - 33)}" stroke="${a.gold}" stroke-width="3.6"/>`;
      if (L >= 3) {   // armillary sphere on a plinth
        const ax = x - 30, ay = y - 2;
        s += box3(ax, ay, .1, 8, a.marble, 0);
        s += `<g transform="translate(${ax} ${ay - 16})" fill="none" stroke="${a.gold}" stroke-width=".8"><circle r="6.5"/><ellipse rx="6.5" ry="2.4"/><ellipse rx="2.4" ry="6.5" transform="rotate(25)"/><line x1="-8" y1="5" x2="8" y2="-5"/></g>`;
      }
      if (L >= 4) s += `<g transform="translate(${x + 30} ${y + 2})"><line x1="0" y1="0" x2="0" y2="-12" stroke="${a.steel}" stroke-width="1.2"/><ellipse cx="0" cy="-15" rx="7" ry="3" fill="${a.marble[0]}" stroke="${a.steel}" stroke-width=".5" transform="rotate(-25 0 -15)"/></g>`;
      return s;
    },
    // Navalia: a stone quay with a dry dock, gantry cranes and a ship
    yard(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 48, 22) + pool(x, y + 8, 60);
      s += box3(x, y, .96, 5, a.stone);
      // dry dock basin
      s += `<polygon points="${pts([[x - 34, y - 5 - 2], [x + 10, y - 5 + 20], [x + 34, y - 5 + 8], [x - 10, y - 5 - 14]])}" fill="${a.night ? "#0c0e16" : "#5d574e"}"/>`;
      s += `<polyline points="${pts([[x - 34, y - 7], [x + 10, y + 15], [x + 34, y + 3]])}" fill="none" stroke="${a.marble[0]}" stroke-width="1"/>`;
      if (a.night) s += `<polyline points="${pts([[x - 30, y - 6], [x + 10, y + 13]])}" fill="none" stroke="${a.glow}" stroke-width=".8" filter="url(#bloom)"/>`;
      if (L >= 3) {   // covered slipway: a long roof on columns behind the dock
        for (let i = 0; i < 4; i++) s += `<rect x="${f1(x - 30 + i * 13)}" y="${f1(y - 34 - i * 6.5 + 6)}" width="2.2" height="22" fill="${a.marble[1]}"/>`;
        s += `<polygon points="${pts([[x - 34, y - 34 + 4], [x + 14, y - 58 + 4], [x + 22, y - 54 + 4], [x - 26, y - 30 + 4]])}" fill="${a.roof[2]}" stroke="${ed(a.roof[2])}" stroke-width=".5"/>`;
      }
      s += shipArt(x + 2, y - 5, .5 + .08 * L, L >= 5 ? "dread" : L >= 3 ? "cruiser" : "frigate");
      // gantry crane
      const gh = 40 + 4 * L, st = a.steel;
      s += `<g stroke="${st}" stroke-width="1.2" fill="none"><line x1="${x - 30}" y1="${y + 2}" x2="${x - 30}" y2="${y + 2 - gh}"/><line x1="${x - 24}" y1="${y + 5}" x2="${x - 24}" y2="${y + 5 - gh}"/>` +
        `<line x1="${x + 26}" y1="${y - 8}" x2="${x + 26}" y2="${y - 8 - gh}"/><line x1="${x + 32}" y1="${y - 5}" x2="${x + 32}" y2="${y - 5 - gh}"/>` +
        `<line x1="${x - 32}" y1="${y + 1 - gh}" x2="${x + 34}" y2="${y - 6 - gh}" stroke-width="2.2"/>` +
        [.3, .6].map((k) => `<line x1="${x - 30}" y1="${f1(y + 2 - gh * k)}" x2="${x - 24}" y2="${f1(y + 5 - gh * (k + .1))}"/>`).join("") + `</g>`;
      s += `<line x1="${x + 4}" y1="${f1(y - 2 - gh)}" x2="${x + 4}" y2="${y - 22}" stroke="${shade(st, -.2)}" stroke-width=".6"/>`;
      if (a.night) s += `<circle cx="${x - 30}" cy="${y + 1 - gh}" r="1.5" fill="#ff6b5a" filter="url(#bloom)" class="blink"/>`;
      return s;
    },
    // Drone court: a round landing court around a carved column, with delta drones hovering
    drones(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 36, 17) + pool(x, y + 6, 46);
      s += cyl3(x, y, 32, 3, a.stone) + cyl3(x, y, 29, 2, a.marble, 3);
      [20, 12].forEach((r) => { s += `<ellipse cx="${x}" cy="${y - 5}" rx="${r}" ry="${r / 2}" fill="none" stroke="${a.night ? a.glow : a.gold}" stroke-width=".7" opacity="${a.night ? .8 : .7}"${a.night ? ` filter="url(#bloom)"` : ""}/>`; });
      const ch = 30 + 2 * L;
      s += cyl3(x, y - 2, 3.4, ch, a.marble, 5, .45);
      for (let i = 0; i < 5; i++) s += `<path d="M${x - 3.4},${f1(y - 7 - i * ch / 5)} Q${x},${f1(y - 7 - i * ch / 5 - 2)} ${x + 3.4},${f1(y - 7 - i * ch / 5 - 4)}" fill="none" stroke="${shade(a.marble[1], -.15)}" stroke-width=".5"/>`;
      s += box3(x, y - 2, .1, 2, a.marble, 5 + ch) + `<path d="M${x},${f1(y - 9 - ch)} l-5,-3 l3,0 l2,-3 l2,3 l3,0 Z" fill="${a.gold}"/>`;
      const n = E.BUILDINGS.drones.builders[Math.max(0, L - 1)] + 1;
      for (let i = 0; i < n; i++) {
        const dx = x - 24 + i * 24, dy = y - 46 - (i % 2) * 8;
        s += `<g class="hover" style="animation-delay:${i * .5}s"><ellipse cx="${dx + 2}" cy="${y - 4}" rx="5" ry="2" fill="${a.shadow}" opacity=".18"/>` +
          `<polygon points="${pts([[dx - 8, dy + 1], [dx + 6, dy - 1], [dx - 8, dy - 3], [dx - 5, dy - 1]])}" fill="${a.marble[0]}" stroke="${a.steel}" stroke-width=".4"/>` +
          `<circle cx="${dx - 6}" cy="${dy - 1}" r="${a.night ? 1.3 : .9}" fill="${a.glow}"${a.night ? ` filter="url(#bloom)"` : ""}/></g>`;
      }
      return s;
    },
    // Hortus: a walled formal garden with cypress rows, a reflecting pool and a glass conservatory
    garden(x, y, L) {
      const a = A(); let s = shadowAt(x, y, 38, 18) + pool(x, y + 6, 40);
      s += box3(x, y, .82, 3, a.stone);
      s += box3(x, y, .74, .6, [a.night ? "#2a3a2f" : "#94a37d", a.dark[1], a.dark[2]], 3);
      // reflecting pool
      s += `<polygon points="${pts([[x - 16, y - 4 + 2], [x + 4, y - 4 + 12], [x + 10, y - 4 + 9], [x - 10, y - 4 - 1]])}" fill="${a.water}" stroke="${a.marble[0]}" stroke-width=".8"/>`;
      // cypress rows
      const spots = [[-26, -4], [-18, -8], [-10, -12], [16, -6], [24, -2], [8, -10], [30, 2], [-30, 0]];
      for (let i = 0; i < Math.min(spots.length, 2 + 2 * L); i++) {
        const [tx, ty] = spots[i], hh = 15 + (i % 3) * 2;
        s += `<ellipse cx="${x + tx + 2}" cy="${y + ty - 2}" rx="3" ry="1.4" fill="${a.shadow}" opacity=".2"/>` +
          `<path d="M${x + tx},${y + ty - 3} Q${x + tx - 3.4},${y + ty - hh * .45} ${x + tx},${y + ty - hh} Q${x + tx + 3.4},${y + ty - hh * .45} ${x + tx},${y + ty - 3} Z" fill="${a.cypress}"/>` +
          `<path d="M${x + tx},${y + ty - 3} Q${x + tx + 3.4},${y + ty - hh * .45} ${x + tx},${y + ty - hh}" fill="${shade(a.cypress, -.25)}"/>`;
      }
      // glass conservatory
      const gx = x + 2, gy = y + 8;
      s += `<path d="M${gx - 15},${gy - 4} A15,14 0 0 1 ${gx + 15},${gy - 4} A15,6 0 0 1 ${gx - 15},${gy - 4} Z" fill="url(#glassG)" stroke="${a.gold}" stroke-width=".6"/>` +
        `<path d="M${gx - 8},${gy - 16} Q${gx - 10},${gy - 9} ${gx - 9},${gy + 1} M${gx},${gy - 18} L${gx},${gy + 2} M${gx + 8},${gy - 16} Q${gx + 10},${gy - 9} ${gx + 9},${gy + 1} M${gx - 14},${gy - 9} Q${gx},${gy - 12} ${gx + 14},${gy - 9}" fill="none" stroke="${a.gold}" stroke-width=".5" opacity=".9"/>`;
      if (a.night) s += `<ellipse cx="${gx}" cy="${gy - 6}" rx="8" ry="5" fill="${a.win}" opacity=".35" filter="url(#bloom)"/>`;
      return s;
    }
  };

  // A sleek starship in profile, bow to the right.
  function shipArt(x, y, sc, kind, enemy) {
    const a = A(), k = kind || "frigate";
    const len = { frigate: 46, cruiser: 62, dread: 82 }[k] * sc, h = len * .12;
    const hull = enemy ? "#2a0c09" : a.marble[0], lower = enemy ? "#170605" : a.marble[2];
    const trim = enemy ? "#ff5a4a" : a.gold, light = enemy ? "#ff6a50" : a.glow;
    let s = `<g>`;
    s += `<ellipse cx="${f1(x - len * .55)}" cy="${f1(y - h * .2)}" rx="${f1(len * .07)}" ry="${f1(h * .35)}" fill="${light}" opacity="${a.night ? .95 : .6}"${a.night ? ` filter="url(#bloom)"` : ""}/>`;
    // upper hull, superstructure, lower hull
    s += `<path d="M${f1(x - len * .5)},${f1(y - h * .9)} L${f1(x + len * .2)},${f1(y - h * .9)} Q${f1(x + len * .44)},${f1(y - h * .6)} ${f1(x + len * .52)},${f1(y)} L${f1(x - len * .5)},${f1(y)} Z" fill="${hull}" stroke="${shade(hull, -.2)}" stroke-width=".5"/>`;
    s += `<path d="M${f1(x - len * .48)},${f1(y)} L${f1(x + len * .52)},${f1(y)} Q${f1(x + len * .3)},${f1(y + h * .9)} ${f1(x - len * .1)},${f1(y + h * .95)} L${f1(x - len * .46)},${f1(y + h * .6)} Z" fill="${lower}" stroke="${shade(lower, -.2)}" stroke-width=".5"/>`;
    s += `<path d="M${f1(x - len * .32)},${f1(y - h * .9)} L${f1(x - len * .26)},${f1(y - h * 1.7)} L${f1(x + len * .02)},${f1(y - h * 1.7)} L${f1(x + len * .1)},${f1(y - h * .9)} Z" fill="${shade(hull, -.06)}" stroke="${shade(hull, -.2)}" stroke-width=".5"/>`;
    if (k !== "frigate") s += `<path d="M${f1(x - len * .2)},${f1(y - h * 1.7)} L${f1(x - len * .17)},${f1(y - h * 2.4)} L${f1(x - len * .04)},${f1(y - h * 2.4)} L${f1(x - len * .01)},${f1(y - h * 1.7)} Z" fill="${shade(hull, -.1)}"/>`;
    if (k === "dread") s += `<line x1="${f1(x - len * .12)}" y1="${f1(y - h * 2.4)}" x2="${f1(x - len * .12)}" y2="${f1(y - h * 3.4)}" stroke="${trim}" stroke-width=".7"/>`;
    s += `<line x1="${f1(x - len * .48)}" y1="${f1(y - h * .1)}" x2="${f1(x + len * .5)}" y2="${f1(y - h * .1)}" stroke="${trim}" stroke-width=".9"/>`;
    s += `<polygon points="${pts([[x + len * .46, y - h * .25], [x + len * .6, y + h * .1], [x + len * .44, y + h * .35]])}" fill="${trim}"/>`;
    // port lights
    for (let i = 0; i < 6; i++) s += `<rect x="${f1(x - len * .36 + i * len * .1)}" y="${f1(y - h * .55)}" width="${f1(len * .035)}" height="${f1(h * .18)}" fill="${a.night ? (enemy ? light : a.win) : shade(hull, -.35)}"${a.night ? ` opacity=".95"` : ""}/>`;
    return s + `</g>`;
  }

  function scaffold(x, y, h, job) {
    const a = A(), frac = 1 - job.left / job.total, c = a.night ? "#a28a62" : "#8f7a5a";
    let s = `<g stroke="${c}" stroke-width=".8" fill="none" opacity=".95">`;
    [-30, -10, 10, 30].forEach((dx) => { s += `<line x1="${x + dx}" y1="${y + 4 - Math.abs(dx) * .3}" x2="${x + dx}" y2="${f1(y - h - 4 - Math.abs(dx) * .3)}"/>`; });
    for (let k = 0; k <= 3; k++) { const yy = y - k * (h / 3); s += `<line x1="${x - 30}" y1="${f1(yy - 5)}" x2="${x + 30}" y2="${f1(yy - 5)}"/>`; }
    s += `</g>`;
    const py = y - h - 26, w = 74;
    s += `<g><rect x="${x - w / 2}" y="${py - 10}" width="${w}" height="20" rx="3" fill="${a.night ? "#11131d" : "#f6f3ec"}" stroke="${a.gold}" stroke-width=".8" opacity=".95"/>` +
      `<rect x="${x - w / 2 + 3}" y="${py + 5}" width="${(w - 6) * frac}" height="2" fill="${a.glow}"/>` +
      `<text x="${x}" y="${py + 2}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="9.5" letter-spacing=".04em" fill="${a.night ? "#e9e4d8" : "#3a342b"}">${Math.max(0, Math.ceil(job.left))} CARDS</text></g>`;
    return s;
  }
  function foundation(x, y) {
    const a = A();
    return shadowAt(x, y, 34, 16) + box3(x, y, .78, 2, a.stone) +
      `<polygon points="${pts([[x - 26, y - 2], [x, y - 2 + 13], [x + 26, y - 2], [x, y - 2 - 13]])}" fill="none" stroke="${a.gold}" stroke-width=".6" stroke-dasharray="3 2"/>`;
  }

  // ------------------------------------------------------------------ sky & scenery
  function starfield(seed, n, x0, y0, w, h, col) {
    let s = "", r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < n; i++) s += `<circle cx="${(x0 + rnd() * w).toFixed(0)}" cy="${(y0 + rnd() * h).toFixed(0)}" r="${(rnd() * .9 + .25).toFixed(2)}" fill="${col || "#fff"}" opacity="${(rnd() * .55 + .15).toFixed(2)}"/>`;
    return s;
  }
  function planetDisc(x, y, r, c1, c2, extra) {
    const id = "pd" + Math.round(x) + Math.round(y);
    return `<defs><radialGradient id="${id}" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>` +
      `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>${extra || ""}` +
      `<path d="M${x + r * .2},${y - r} A${r},${r} 0 0 1 ${x + r * .2},${y + r} A${r * .7},${r} 0 0 0 ${x + r * .2},${y - r} Z" fill="#000" opacity=".25"/>`;
  }
  function skyObject(kind) {
    const a = A(), X = 190, Y = -215, dim = a.night ? .85 : .6;
    const g = `<g opacity="${dim}">`;
    switch (kind) {
      case "earth": return g + planetDisc(X, Y, 44, "#8fb4d8", "#2c5a86", `<path d="M${X - 26},${Y - 8} q18,-22 36,-4 q8,16 -12,22 q-18,4 -24,-18 Z" fill="#6f8f5f" opacity=".7"/>`) + `</g>`;
      case "phobos": return g + planetDisc(X, Y, 14, "#b49a88", "#6d5848") + planetDisc(X - 120, Y + 40, 8, "#a48a78", "#5d4838") + `</g>`;
      case "belt": return g + starfield(4, 40, X - 200, Y - 30, 400, 60, "#bfb4a6") + `</g>`;
      case "jupiter": return g + planetDisc(X, Y + 10, 86, "#e4cdaa", "#9a7652", `<g opacity=".45"><rect x="${X - 86}" y="${Y - 22}" width="172" height="10" fill="#9a6e48"/><rect x="${X - 86}" y="${Y + 16}" width="172" height="14" fill="#b88a5e"/></g>`) + `</g>`;
      case "saturn": return g + `<ellipse cx="${X}" cy="${Y}" rx="104" ry="20" fill="none" stroke="#d9c79e" stroke-width="6" opacity=".7"/>` + planetDisc(X, Y, 48, "#eed9a8", "#a98a5a") + `<path d="M${X - 104},${Y} A104,20 0 0 0 ${X + 104},${Y}" fill="none" stroke="#d9c79e" stroke-width="6" opacity=".8"/></g>`;
      case "charon": return g + planetDisc(X, Y, 24, "#b6aaa6", "#6a5e5a") + `</g>`;
      case "redsun": return `<circle cx="${X}" cy="${Y}" r="70" fill="#ff6a4a" opacity=".12"/><circle cx="${X}" cy="${Y}" r="40" fill="#e8805c" opacity="${dim}"/>`;
      case "whitesun": return `<circle cx="${X}" cy="${Y}" r="80" fill="#fff" opacity=".12"/><circle cx="${X}" cy="${Y}" r="30" fill="#fbfbff" opacity=".9"/>`;
      case "sun": return `<circle cx="${X}" cy="${Y}" r="64" fill="#fff6d8" opacity=".25"/><circle cx="${X}" cy="${Y}" r="32" fill="#fff4cf" opacity=".85"/>`;
      case "planets": return g + planetDisc(X, Y, 30, "#9fcfba", "#3f7a66") + planetDisc(X - 100, Y + 20, 16, "#c9b0d8", "#6f5a80") + planetDisc(X - 160, Y - 20, 9, "#e8c0a8", "#8a5e48") + `</g>`;
      case "core": {
        let s = `<circle cx="${X}" cy="${Y + 20}" r="110" fill="#ffd9a0" opacity=".08"/><circle cx="${X}" cy="${Y + 20}" r="30" fill="#ffe8c0" opacity=".45"/>`;
        for (let i = 0; i < 140; i++) { const t = i / 140, an = (i % 2) * Math.PI + t * 5; s += `<circle cx="${f1(X + (20 + t * 140) * Math.cos(an))}" cy="${f1(Y + 20 + (20 + t * 140) * Math.sin(an) * .35)}" r="${f1(1.3 - t)}" fill="#ffefcf" opacity="${f1(.9 - t * .7)}"/>`; }
        return s;
      }
    }
    return "";
  }
  // sparse, realistic scenery on uncleared land
  function deco(kinds, x, y, seed) {
    if (seed % 3 !== 0) return "";
    const a = A();
    if (seed % 7 === 0) return `<g opacity=".9">${box3(x - 4, y, .08, 13, a.marble)}<polygon points="${pts([[x + 2, y + 1], [x + 16, y - 4], [x + 17, y - 1], [x + 3, y + 4]])}" fill="${a.marble[1]}" stroke="${ed(a.marble[1])}" stroke-width=".4"/></g>`;
    const kind = kinds[seed % kinds.length], v = seed % 2;
    switch (kind) {
      case "cypress": { const hh = 20 + v * 5; return `<ellipse cx="${x + 4}" cy="${y + 1}" rx="5" ry="2" fill="${a.shadow}" opacity=".2"/><path d="M${x},${y} Q${x - 4},${y - hh * .45} ${x},${y - hh} Q${x + 4},${y - hh * .45} ${x},${y} Z" fill="${a.cypress}"/><path d="M${x},${y} Q${x + 4},${y - hh * .45} ${x},${y - hh}" fill="${shade(a.cypress, -.28)}"/>`; }
      case "olive": return `<ellipse cx="${x + 5}" cy="${y + 1}" rx="9" ry="3" fill="${a.shadow}" opacity=".18"/><path d="M${x},${y} l-1,-7 m1,7 l2,-6" stroke="${shade(a.tree, -.4)}" stroke-width="1.2"/><ellipse cx="${x}" cy="${y - 11}" rx="9" ry="6" fill="${a.tree}"/><ellipse cx="${x + 3}" cy="${y - 10}" rx="6" ry="4.5" fill="${shade(a.tree, -.18)}"/>`;
      case "rock": return `<polygon points="${pts([[x - 9, y + 1], [x - 4, y - 7 - v * 3], [x + 4, y - 6], [x + 9, y + 1]])}" fill="${a.dark[0]}" stroke="${ed(a.dark[0])}" stroke-width=".4"/><polygon points="${pts([[x + 4, y - 6], [x + 9, y + 1], [x + 1, y + 2]])}" fill="${a.dark[2]}"/>`;
      case "crystal": return `<polygon points="${pts([[x - 4, y], [x - 1, y - 16 - v * 3], [x + 2, y]])}" fill="${a.night ? "#6a5a9a" : "#b9aed0"}"/><polygon points="${pts([[x - 1, y - 16 - v * 3], [x + 2, y], [x, y + 1]])}" fill="${a.night ? "#463a6a" : "#9488ae"}"/>`;
      case "ice": return `<polygon points="${pts([[x - 6, y], [x - 2, y - 14 - v * 3], [x + 2, y]])}" fill="${a.marble[0]}"/><polygon points="${pts([[x - 2, y - 14 - v * 3], [x + 2, y], [x, y + 1]])}" fill="${a.marble[2]}"/>`;
      case "frond": return `<path d="M${x},${y} q-5,-10 -2,-20 M${x},${y} q5,-8 4,-18" stroke="${a.night ? "#4a3a6a" : "#7a6a92"}" stroke-width="2.4" fill="none" stroke-linecap="round"/>${a.night ? `<circle cx="${x - 2}" cy="${y - 20}" r="1.4" fill="#e6a8ff" filter="url(#bloom)"/>` : ""}`;
      case "obelisk": return box3(x, y, .07, 22, a.dark) + `<polygon points="${pts([[x - 3.4, y - 22], [x + 3.4, y - 22], [x, y - 28]])}" fill="${a.gold}"/>`;
    }
    return "";
  }

  // tiny people seen from afar: commander (caped) and crew
  function figure(x, y, sc, caped) {
    const a = A(), c = a.person;
    return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${sc})"><ellipse cx="2" cy="0.6" rx="4" ry="1.4" fill="${a.shadow}" opacity=".3"/>` +
      (caped ? `<path d="M-2.4,-9 Q-3.6,-3 -2.8,0 L2.8,0 Q3.6,-3 2.4,-9 Z" fill="${a.cape}"/>` : "") +
      `<path d="M-1.5,0 L-1.1,-5 L1.1,-5 L1.5,0 Z M-2,-5 Q-2.2,-9.5 0,-10 Q2.2,-9.5 2,-5 Z" fill="${c}"/><circle cx="0" cy="-11.6" r="1.7" fill="${c}"/>` +
      (a.night ? `<circle cx="1.6" cy="-7" r=".7" fill="${a.win}" filter="url(#bloom)"/>` : "") + `</g>`;
  }

  // ------------------------------------------------------------------ colony view
  const ART_H = { hq: (L) => 62 + 6 * L, mine: (L) => 40 + 5 * L, lab: (L) => 48 + 3 * L, yard: (L) => 50 + 4 * L, drones: (L) => 44 + 2 * L, garden: () => 30 };

  function colonySVG() {
    const a = A(), col = S.colonies[ui.ci], pl = E.planet(col.planet), th = THEMES[pl.theme], tt = T(th);
    const open = E.openTiles(col), openSet = new Set(open.map(([q, r]) => q + "," + r));
    let s = `<svg viewBox="-400 -292 900 572" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Your colony on ${esc(pl.name)}">` + defs();
    s += `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tt.sky[0]}"/><stop offset="1" stop-color="${tt.sky[1]}"/></linearGradient>` +
      `<radialGradient id="haze" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="${a.term ? "#0a2a16" : a.night ? "#2a3150" : "#ffffff"}" stop-opacity="${a.term ? .6 : a.night ? .5 : .55}"/><stop offset="1" stop-color="${a.night ? "#2a3150" : "#ffffff"}" stop-opacity="0"/></radialGradient></defs>`;
    s += `<g filter="url(#phos)"><rect x="-800" y="-700" width="2000" height="1600" fill="url(#sky)"/>`;
    if (tt.stars) s += starfield(11, a.night ? 220 : 120, -600, -500, 1400, 700);
    s += skyObject(th.obj);
    s += `<ellipse cx="0" cy="40" rx="430" ry="260" fill="url(#haze)"/>`;

    // floating island
    const N = E.GRID - 1;
    const top = [P(0, 0)[0], P(0, 0)[1] - TH / 2], right = [P(N, 0)[0] + TW / 2, P(N, 0)[1]], bottom = [P(N, N)[0], P(N, N)[1] + TH / 2], left = [P(0, N)[0] - TW / 2, P(0, N)[1]];
    const RIM = 7, tip = [bottom[0] + 2, bottom[1] + D + 26];
    s += `<polygon points="${pts([[left[0], left[1] + D], [bottom[0], bottom[1] + D], tip])}" fill="${shade(tt.side, -.15)}"/>`;
    s += `<polygon points="${pts([[bottom[0], bottom[1] + D], [right[0], right[1] + D], tip])}" fill="${shade(tt.side, -.38)}"/>`;
    s += `<ellipse cx="${tip[0]}" cy="${tip[1] + 6}" rx="14" ry="4" fill="none" stroke="${a.gold}" stroke-width="1.2"/>` +
      `<circle cx="${tip[0]}" cy="${tip[1] + 6}" r="3" fill="${a.glow}"${a.night ? ` filter="url(#bloom)"` : ` opacity=".7"`}/>` +
      (a.night ? `<ellipse cx="${tip[0]}" cy="${tip[1] + 6}" rx="40" ry="22" fill="url(#cyanPool)"/>` : "");
    s += `<polygon points="${pts([left, bottom, [bottom[0], bottom[1] + D], [left[0], left[1] + D]])}" fill="${tt.side}"/>`;
    s += `<polygon points="${pts([bottom, right, [right[0], right[1] + D], [bottom[0], bottom[1] + D]])}" fill="${shade(tt.side, -.22)}"/>`;
    [.45, .72].forEach((k) => { s += `<polyline points="${pts([[left[0], left[1] + D * k], [bottom[0], bottom[1] + D * k], [right[0], right[1] + D * k]])}" fill="none" stroke="#000" stroke-opacity=".1" stroke-width="1"/>`; });
    // marble cornice
    s += `<polygon points="${pts([left, bottom, [bottom[0], bottom[1] + RIM], [left[0], left[1] + RIM]])}" fill="${a.marble[1]}"/>`;
    s += `<polygon points="${pts([bottom, right, [right[0], right[1] + RIM], [bottom[0], bottom[1] + RIM]])}" fill="${a.marble[2]}"/>`;
    for (let i = 1; i < 24; i++) { const f = i / 24; s += `<line x1="${f1(left[0] + (bottom[0] - left[0]) * f)}" y1="${f1(left[1] + (bottom[1] - left[1]) * f + RIM - 2.5)}" x2="${f1(left[0] + (bottom[0] - left[0]) * f)}" y2="${f1(left[1] + (bottom[1] - left[1]) * f + RIM)}" stroke="${shade(a.marble[1], -.18)}" stroke-width=".8"/>`; }
    for (let i = 1; i < 24; i++) { const f = i / 24; s += `<line x1="${f1(bottom[0] + (right[0] - bottom[0]) * f)}" y1="${f1(bottom[1] + (right[1] - bottom[1]) * f + RIM - 2.5)}" x2="${f1(bottom[0] + (right[0] - bottom[0]) * f)}" y2="${f1(bottom[1] + (right[1] - bottom[1]) * f + RIM)}" stroke="${shade(a.marble[2], -.18)}" stroke-width=".8"/>`; }
    s += `<polyline points="${pts([[left[0], left[1] + RIM], [bottom[0], bottom[1] + RIM], [right[0], right[1] + RIM]])}" fill="none" stroke="${a.gold}" stroke-width=".9"/>`;
    if (a.night) s += `<polyline points="${pts([[left[0], left[1] + RIM + 3], [bottom[0], bottom[1] + RIM + 3], [right[0], right[1] + RIM + 3]])}" fill="none" stroke="${a.glow}" stroke-width=".8" opacity=".8" filter="url(#bloom)"/>`;

    // tiles
    const order = [];
    for (let q = 0; q <= N; q++) for (let r = 0; r <= N; r++) order.push([q, r]);
    order.sort((p1, p2) => p1[0] + p1[1] - (p2[0] + p2[1]));
    const pave = a.pave || (a.night ? ["#4f5365", "#4a4e60"] : ["#ece7dc", "#e5dfd2"]);
    order.forEach(([q, r]) => {
      const [x, y] = P(q, r), isOpen = openSet.has(q + "," + r) || (q === N / 2 && r === N / 2);
      const g = a.term ? ["#061009", "#050e08", "#071209", "#050d07"][(q * 3 + r * 5) % 4] : shade(tt.ground, (q * 3 + r * 5) % 4 * -.02);
      const dia = pts([[x, y - TH / 2], [x + TW / 2, y], [x, y + TH / 2], [x - TW / 2, y]]);
      const free = isOpen && E.tileFree(col, q, r);
      const sel = ui.tile && ui.tile[0] === q && ui.tile[1] === r;
      s += `<g class="tile" data-tile="${q},${r}" data-open="${isOpen ? 1 : 0}">` +
        `<polygon points="${dia}" fill="${isOpen ? pave[(q + r) % 2] : g}" stroke="${a.grid || (isOpen ? shade(pave[0], -.1) : shade(g, -.06))}" stroke-width="${a.grid ? .8 : .6}"/>`;
      if (isOpen) s += `<path d="M${x - TW / 4},${y - TH / 4} L${x + TW / 4},${y + TH / 4} M${x + TW / 4},${y - TH / 4} L${x - TW / 4},${y + TH / 4}" stroke="${a.grid || shade(pave[0], -.07)}" stroke-width=".4" ${a.grid ? 'stroke-dasharray="1 3"' : ""}/>`;
      s += `<polygon class="hl" points="${dia}" fill="${a.night ? a.glow : "#fff"}" fill-opacity=".18" stroke="${a.gold}" stroke-width="1.2" style="${sel ? "opacity:1" : ""}"/>`;
      if (!isOpen) s += deco(th.deco, x, y + 4, q * 7 + r * 3);
      else if (free) s += `<g opacity="${sel ? .95 : .35}" stroke="${a.gold}" stroke-width=".8"><line x1="${x - 4}" y1="${y}" x2="${x + 4}" y2="${y}"/><line x1="${x}" y1="${y - 2}" x2="${x}" y2="${y + 2}"/></g>`;
      s += `</g>`;
    });

    // buildings, back to front
    let alerts = "";
    const bl = col.buildings.map((b, i) => ({ b, i })).sort((p1, p2) => (p1.b.tile[0] + p1.b.tile[1]) - (p2.b.tile[0] + p2.b.tile[1]));
    bl.forEach(({ b, i }) => {
      const [x, y] = P(b.tile[0], b.tile[1]);
      const L = Math.max(b.level, 1), H = ART_H[b.type](L);
      s += `<g class="bld" data-b="${i}">`;
      s += b.level === 0 ? foundation(x, y) : ART[b.type](x, y, b.level);
      if (b.job) s += scaffold(x, y, H * (b.level === 0 ? .45 : .75), b.job);
      if (b.damaged) {
        const hh = H * .7;
        s += `<g opacity=".7" fill="${a.night ? "#5a5e6e" : "#8a8680"}"><ellipse class="hover" cx="${x - 6}" cy="${y - hh}" rx="9" ry="6"/><ellipse class="hover" style="animation-delay:.6s" cx="${x + 4}" cy="${y - hh - 12}" rx="7" ry="5"/><ellipse class="hover" style="animation-delay:1.2s" cx="${x - 2}" cy="${y - hh - 23}" rx="5" ry="3.5"/></g>`;
        alerts += `<g><rect x="${x - 30}" y="${y - hh - 50}" width="60" height="18" rx="2" fill="#1a0604" stroke="#ff5a4a" stroke-width=".8"/><text x="${x}" y="${y - hh - 38}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="9" letter-spacing=".04em" fill="#ff8a7a">REPAIR ${Math.ceil(b.damaged.left)}</text></g>`;
      }
      const cid = E.crewAt(S, ui.ci, i);
      if (cid) s += `<g pointer-events="none">${figure(x + 30, y + 14, 1.05, false)}</g>`;
      if (ui.sel === i) s += `<g class="arrow" pointer-events="none"><path d="M${x - 7},${y - H - 22} L${x},${y - H - 14} L${x + 7},${y - H - 22}" fill="none" stroke="${a.gold}" stroke-width="2"/></g>`;
      s += `</g>`;
    });

    s += `</g><!--keep-->` + alerts;
    // you, walking your rounds
    if (S.commander) s += `<g pointer-events="none">${figure(0, 0, 1.3, true)}<animateMotion dur="26s" repeatCount="indefinite" path="M0,52 L84,8 L0,-38 L-84,8 Z"/></g>`;
    // raiders and your shield
    if (S.raid) {
      const frac = Math.min(1, S.raid.charge / S.raid.need);
      s += `<path pointer-events="none" d="M-290,40 A290,240 0 0 1 290,40 A290,86 0 0 1 -290,40 Z" fill="${a.glow}" opacity="${f1((a.term ? .3 : 1) * (.03 + .08 * frac))}" stroke="${a.glow}" stroke-width=".8" stroke-opacity="${f1(.2 + .6 * frac)}"/>`;
      for (let i = 0; i < 3; i++) s += `<g class="hover" pointer-events="none" style="animation-delay:${i * .6}s"><g transform="translate(${-300 + i * 44} ${10 + (i % 2) * 30}) scale(-1 1)">${shipArt(0, 0, .9, "cruiser", true)}</g></g>`;
    }
    s += `<!--/keep-->`;
    // a few of your ships on patrol
    const shown = Math.min(3, S.fleet.frigate + S.fleet.cruiser + S.fleet.dread);
    if (shown) {
      s += `<g filter="url(#phos)"><g transform="translate(0 -30) scale(1 .4)" pointer-events="none">`;
      for (let i = 0; i < shown; i++) {
        const kind = i < S.fleet.dread ? "dread" : i < S.fleet.dread + S.fleet.cruiser ? "cruiser" : "frigate";
        s += `<g class="orbiter" style="animation-duration:${30 + i * 4}s;animation-delay:-${i * 6}s"><g transform="translate(${300 + i * 14} 0) scale(1 2.5)">${shipArt(0, 0, .32, kind)}</g></g>`;
      }
      s += `</g></g>`;
    }
    s += `<g id="fx"></g></svg>`;
    return green(s);
  }

  // ------------------------------------------------------------------ galaxy view (day: an engraved star chart; night: dark sky)
  const GPOS = {
    earth: [-330, 40], luna: [-292, -12], mars: [-240, 70], ceres: [-190, -30], europa: [-140, 60], titan: [-90, -40], pluto: [-30, 40],
    proxima: [70, -70], barnard: [150, 50], sirius: [230, -90], tauceti: [300, 40], trappist: [370, -60], core: [470, 20]
  };
  function galaxySVG() {
    const a = A(), next = E.nextTarget(S), day = !a.night;
    const ink = day ? "#5a4e3c" : "#d6c08a", bg = day ? "#efe8da" : "#0c0d18", faint = day ? .16 : .1;
    let s = `<svg viewBox="-450 -300 1320 600" preserveAspectRatio="xMinYMid meet" role="img" aria-label="Galaxy map">` + defs();
    let alerts = "";
    s += `<g filter="url(#phos)"><rect x="-900" y="-700" width="2200" height="1600" fill="${bg}"/>`;
    s += starfield(7, day ? 160 : 300, -700, -500, 1600, 1000, day ? "#5a4e3c" : "#fff");
    [160, 320, 480, 640, 800].forEach((r) => { s += `<circle cx="-380" cy="40" r="${r}" fill="none" stroke="${ink}" stroke-opacity="${faint}" stroke-width=".8"/>`; });
    for (let k = 0; k < 24; k++) { const ang = k * Math.PI / 12; s += `<line x1="-380" y1="40" x2="${f1(-380 + 900 * Math.cos(ang))}" y2="${f1(40 + 900 * Math.sin(ang))}" stroke="${ink}" stroke-opacity="${faint * .5}" stroke-width=".6"/>`; }
    for (let i = 0; i < 300; i++) { const t = i / 300, an = (i % 2) * Math.PI + t * 6; s += `<circle cx="${f1(470 + (14 + t * 200) * Math.cos(an))}" cy="${f1(20 + (14 + t * 200) * Math.sin(an) * .4)}" r="${f1(1.4 - t)}" fill="${day ? "#8a6e3e" : "#ffe6b0"}" opacity="${f1(.8 - t * .6)}"/>`; }
    s += `<circle cx="-380" cy="40" r="12" fill="none" stroke="${ink}" stroke-width="1"/><circle cx="-380" cy="40" r="4" fill="${a.gold}"/>`;
    s += `<text x="-380" y="68" text-anchor="middle" stroke="${bg}" stroke-width="4" paint-order="stroke" font-family="Cinzel, serif" font-size="11" letter-spacing=".2em" fill="${ink}">SOL</text>`;
    for (let i = 1; i < E.PLANETS.length; i++) {
      const p1 = GPOS[E.PLANETS[i - 1].id], p2 = GPOS[E.PLANETS[i].id], owned = S.captured.includes(E.PLANETS[i].id), isNext = next && next.id === E.PLANETS[i].id;
      s += `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${owned ? a.gold : ink}" stroke-width="${owned ? 1.6 : .8}" stroke-dasharray="${owned ? "0" : "3 4"}" opacity="${owned || isNext ? .95 : .4}"/>`;
    }
    E.PLANETS.forEach((p) => {
      const [x, y] = GPOS[p.id], th = THEMES[p.theme], owned = S.captured.includes(p.id), isNext = next && next.id === p.id;
      const r = p.id === "core" ? 18 : p.id === "earth" ? 10 : 8, known = owned || isNext;
      s += `<g class="gnode" data-planet="${p.id}" style="cursor:${owned ? "pointer" : "default"}">`;
      if (isNext) alerts += `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#ff5a4a" stroke-width="1.2"/>`;
      if (isNext && p.id === "core") alerts += `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 18}" fill="none" stroke="#ff5a4a" stroke-width=".8" style="animation-delay:.9s"/><circle class="pulse" cx="${x}" cy="${y}" r="${r + 34}" fill="none" stroke="#ff5a4a" stroke-width=".6" style="animation-delay:1.7s"/>`;
      if (owned) s += `<circle cx="${x}" cy="${y}" r="${r + 4}" fill="none" stroke="${a.gold}" stroke-width="1.2"/>`;
      s += known ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${mix(th.ground, day ? "#d8cdb8" : "#20202c", .35)}" stroke="${ink}" stroke-width=".8"/><path d="M${x + r * .2},${y - r} A${r},${r} 0 0 1 ${x + r * .2},${y + r} A${r * .7},${r} 0 0 0 ${x + r * .2},${y - r} Z" fill="#000" opacity=".22"/>`
        : `<circle cx="${x}" cy="${y}" r="${r * .6}" fill="none" stroke="${ink}" stroke-width=".8" opacity=".5"/>`;
      if (isNext) alerts += `<g transform="translate(${x} ${y - r - 16})"><rect x="-26" y="-9" width="52" height="16" rx="2" fill="#1a0604" stroke="#ff5a4a" stroke-width=".8"/><text y="3" text-anchor="middle" font-family="VT323, monospace" font-size="13" fill="#ff8a7a">${fmt(p.def)}</text></g>`;
      s += `<text x="${x}" y="${y + r + 15}" text-anchor="middle" font-family="Cinzel, serif" font-size="10.5" letter-spacing=".08em" stroke="${bg}" stroke-width="4" paint-order="stroke" fill="${owned ? a.gold : ink}" opacity="${known ? 1 : .45}">${known ? esc(p.name.toUpperCase()) : "UNCHARTED"}</text></g>`;
    });
    s += `</g><!--keep-->` + alerts + `<!--/keep--><g id="fx"></g></svg>`;
    return green(s);
  }

  // ------------------------------------------------------------------ line icons
  const svgI = (body, vb) => `<svg viewBox="${vb || "0 0 24 24"}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const ICON = {
    gear: svgI(`<circle cx="12" cy="12" r="3"/><path d="M12 2.8 L13.6 5.2 L16.4 4.6 L17 7.4 L19.4 9 L18.8 11.8 L21 13.6 L19 15.6 L19.4 18.4 L16.6 18.8 L15 21.2 L12.4 20 L9.8 21.2 L8.2 18.8 L5.4 18.4 L5.8 15.6 L3.4 13.8 L5.4 11.8 L4.8 9 L7.4 7.6 L8 4.8 L10.8 5.4 Z"/>`),
    coin: svgI(`<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="6"/><path d="M9.5 15 L12 8.5 L14.5 15 M10.4 12.8 H13.6"/>`),
    fleet: svgI(`<path d="M3 13 H17 Q20 13 21.5 11.8 Q20 10.6 17 10.6 H8 L6.5 8.5 H4.5 L5.5 10.6 H3 Z"/><path d="M8 15.5 H16"/>`),
    drone: svgI(`<path d="M4 13 L12 9.5 L20 13 L12 11.8 Z"/><circle cx="12" cy="14.5" r="1.2"/>`),
    card: svgI(`<rect x="7" y="4" width="11" height="15" rx="1.5"/><path d="M5 7.5 V18.5 Q5 20 6.5 20 H14"/><path d="M10 9 H15 M10 12 H15 M10 15 H13"/>`),
    flame: svgI(`<path d="M12 3.5 C14.5 7 17 9 17 13.5 A5 5 0 0 1 7 13.5 C7 10.5 9 9.5 9.5 7 C10.6 8.6 11.5 9 12 3.5 Z"/>`),
    pod: svgI(`<path d="M8 6.5 Q12 3 16 6.5 V17.5 Q12 21 8 17.5 Z"/><path d="M8 12 H16 M12 4.5 V19.5"/>`),
    crew: svgI(`<path d="M9.5 19 Q9 15.5 10.5 14.2 L10.2 12.2 Q8.6 11.3 8.8 9 Q9 5.5 12.2 5.2 Q15.4 5.2 15.5 8.2 L16.6 10.2 L15.6 10.6 Q15.8 12.6 14.2 12.8 L14.4 14.4 Q16.5 15.3 17 19 Z"/>`),
    galaxy: svgI(`<path d="M12 12 m-1.5 0 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0"/><path d="M12 12 C18 12 19 6 14 5 M12 12 C6 12 5 18 10 19 M12 12 C12 18 18 19 19 14 M12 12 C12 6 6 5 5 10"/>`),
    alert: svgI(`<path d="M12 4 L20.5 19 H3.5 Z"/><path d="M12 10 V14 M12 16.6 V16.7"/>`),
    shield: svgI(`<path d="M12 3.5 L19 6.2 V11.5 Q19 17 12 20.5 Q5 17 5 11.5 V6.2 Z"/>`),
    laurel: svgI(`<path d="M12 20 C7 18 4.5 13.5 5 8 M12 20 C17 18 19.5 13.5 19 8"/><path d="M5.6 11 L3.6 10 M6.6 14 L4.4 13.8 M8.4 16.6 L6.6 17.4 M18.4 11 L20.4 10 M17.4 14 L19.6 13.8 M15.6 16.6 L17.4 17.4"/><circle cx="12" cy="8.5" r="2.5"/>`),
    hide: svgI(`<path d="M4 6 H20 M4 12 H20 M4 18 H20"/><path d="M3 3 L21 21"/>`),
    show: svgI(`<path d="M4 6 H20 M4 12 H20 M4 18 H20"/>`),
    centre: svgI(`<circle cx="12" cy="12" r="3"/><path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22"/>`),
    full: svgI(`<path d="M3 9 V3 H9 M15 3 H21 V9 M21 15 V21 H15 M9 21 H3 V15"/>`),
    unfull: svgI(`<path d="M9 3 V9 H3 M21 9 H15 V3 M15 21 V15 H21 M3 15 H9 V21"/>`),
    mini: svgI(`<path d="M5 18 H19"/>`),
    sword: svgI(`<path d="M5 19 L15.5 8.5 L17.5 4.5 L19.5 6.5 L15.5 8.5 M8 13.5 L10.5 16 M6 17.5 L4.5 19"/>`),
  };
  const coinSmall = () => ICON.coin.replace("<svg ", '<svg width="14" height="14" class="coin" ');
  const priceHTML = (n) => `<span class="price">${coinSmall()}${fmt(n)}</span>`;
  function planetIcon(id) {
    const th = THEMES[E.planet(id).theme], c = mix(th.ground, LOOK === "day" ? "#d8cdb8" : "#20202c", .3);
    return green(`<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="9" fill="${c}"/><path d="M15 4 A9 9 0 0 1 15 22 A6.5 9 0 0 0 15 4 Z" fill="#000" opacity=".22"/><circle cx="13" cy="13" r="9" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width=".8"/></svg>`);
  }
  function buildingThumb(type, L, h) {
    const hh = h || 120;
    return green(`<svg viewBox="-60 -${hh} 120 ${hh + 34}">${thumbDefs()}${ART[type](0, 0, L)}</svg>`);
  }

  // ------------------------------------------------------------------ people: carved cameo portraits
  // Each crew member is a carved profile on a medallion. Rarity sets the metal rim.
  const METAL = {
    common: ["#c08b5c", "#8a5a33", "#5e3b20"],      // bronze
    rare: ["#e4e6ea", "#b4b8c0", "#7d828c"],        // silver
    epic: ["#f2d792", "#c9a24f", "#8a6a28"],        // gold
    legendary: ["#fbf3dc", "#e2cf9a", "#a8925a"]    // white gold
  };
  const FIELDS = { onyx: "#2a2730", lapis: "#22344f", porphyry: "#4a2038", carnelian: "#5a2a22" };
  const FIELD_BY_RARITY = { common: "onyx", rare: "lapis", epic: "porphyry", legendary: "carnelian" };
  function hashStr(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; }
  function crewLook(c) {
    const h = hashStr(c.id);
    return { style: c.role === "pilot" || c.role === "guardian" ? 3 : (h >> 3) % 3, field: FIELD_BY_RARITY[c.rarity], rarity: c.rarity, beard: (h >> 6) % 3 === 0 };
  }
  const cmdLook = () => Object.assign({ rarity: "legendary", laurel: true }, S.commander || { style: ui.make.style, field: ui.make.field });

  // profile facing right, in a 64x64 box
  const PROFILE = "M24,47 C19,42 18,30 22,24 C25,18 33,16 39,19 C42,21 43,24 43,27 L46.5,32.2 L43.6,33.4 C44.1,34.4 43.8,35.4 43,35.9 C43.8,36.7 43.4,37.9 42.4,38.4 C42.7,40.4 41.4,42.3 39,42.9 C37.6,43.3 36.6,44 36.6,45.6 L37.6,50 C42.5,51 48,54 51,62 L13,62 C15,56 19,52.5 24,50.2 Z";
  const HAIR = [
    // close curls
    "M21.5,26 C23.5,17.5 33,15 40.2,19.3 C41.6,20.6 41,22.2 39.2,22 C36,21.2 32.6,22.4 30.8,25.5 C29.4,28.2 29.2,32.4 27.2,35.4 C24.8,38.2 21.4,35.8 21,31.2 Z",
    // long, to the shoulder
    "M21.5,25 C24,16 34.5,14.6 40.6,19.8 C38.8,21.8 34,21.8 31.6,25.6 C29.6,31.4 30.6,40.4 32.6,48.6 L24.6,50.4 C18.6,44 18.2,31.2 21.5,25 Z",
    // gathered at the back
    "M21.5,26 C23.5,17.5 33,15 40.2,19.3 C39,21.4 35.6,21.4 33,23.6 C30.8,25.8 29.6,30.4 27.4,33.6 C24.8,36.8 21.4,34.6 21,30.4 Z"
  ];
  // crested galea helmet
  const HELMET = "M20.2,31 C19.6,20.6 27.6,15 36.8,16.8 C41.8,17.8 44.2,21.6 44.2,25.4 L40.4,26.2 C38.4,24.4 33.6,23.6 30.6,26.4 L30.8,35.2 L26.6,37.2 C22.6,37 20.4,34.8 20.2,31 Z";
  const CREST = "M21.6,21.4 C23,10.8 36,7.4 43,14.6 L40.4,16.8 C35.8,11.8 27.2,12.8 25.4,22 Z";

  function laurel(cx, cy, col, dk) {
    let o = "";
    for (let i = 0; i < 6; i++) {
      const t = -1.9 + i * .34, lx = cx + 13 * Math.cos(t), ly = cy + 9 * Math.sin(t);
      o += `<ellipse cx="${f1(lx)}" cy="${f1(ly)}" rx="1.2" ry="2.8" fill="${col}" stroke="${dk}" stroke-width=".3" transform="rotate(${f1(t * 57 + 70)} ${f1(lx)} ${f1(ly)})"/>`;
    }
    return o;
  }
  // size in px; dim = unknown silhouette
  function portrait(look, _ring, size, dim) {
    const m = METAL[look.rarity || "common"], field = FIELDS[look.field || "onyx"];
    const ivory = "#efe7d6", ivoryShade = "#cfc4ae", ivoryDeep = "#a99c84";
    const id = "cm" + hashStr(JSON.stringify(look) + "|" + size + "|" + !!dim);
    let fig;
    if (dim) {
      fig = `<path d="${PROFILE}" fill="#000" opacity=".35"/><text x="32" y="38" text-anchor="middle" font-family="Cinzel,serif" font-size="12" fill="${m[1]}" opacity=".5">?</text>`;
    } else {
      const hair = look.style === 3 ? `<path d="${CREST}" fill="${ivoryShade}" stroke="${ivoryDeep}" stroke-width=".4"/><path d="${HELMET}" fill="${ivory}" stroke="${ivoryDeep}" stroke-width=".5"/><path d="M22,30 C24,32 27,32.6 30.4,31.4" stroke="${ivoryDeep}" stroke-width=".5" fill="none"/>`
        : `<path d="${HAIR[look.style || 0]}" fill="${ivoryShade}" stroke="${ivoryDeep}" stroke-width=".4"/>` +
          (look.style === 0 ? `<g fill="none" stroke="${ivoryDeep}" stroke-width=".45">${[[26, 21], [31, 19], [35.5, 19.5], [24, 26], [27.5, 24.5], [24.5, 31]].map(([x, y]) => `<path d="M${x - 1.6},${y} a1.6,1.6 0 1 1 3.2,0"/>`).join("")}</g>` : "") +
          (look.style === 2 ? `<circle cx="20.6" cy="27.6" r="4.2" fill="${ivoryShade}" stroke="${ivoryDeep}" stroke-width=".4"/>` : "");
      fig = `<path d="${PROFILE}" fill="${ivoryDeep}" transform="translate(1.1 1.1)" opacity=".7"/>` +
        `<path d="${PROFILE}" fill="${ivory}" stroke="${ivoryShade}" stroke-width=".5"/>` +
        `<path d="M24,50.2 C30,52 34,55 36,62 M30,51.4 C34,54 38,57 40,62 M19,55 C22,56 25,58.5 27,62" fill="none" stroke="${ivoryShade}" stroke-width=".7"/>` +
        `<path d="M37.6,27.2 C39.2,26.6 40.6,26.8 41.4,27.6" stroke="${ivoryDeep}" stroke-width=".6" fill="none"/>` +
        (look.beard ? `<path d="M36.6,38.6 C38,41.6 40.4,42.6 42.2,41.6 L41.4,43 C38.6,44.6 35.4,43 34.6,40 Z" fill="${ivoryShade}"/>` : "") +
        hair + (look.style === 3 ? "" : `<path d="M28.6,30.4 C26.4,29.4 25.2,32.2 26.4,34.4 C27.2,35.8 28.8,35.6 29,34.4" fill="${ivory}" stroke="${ivoryDeep}" stroke-width=".55"/>`) +
        `<path d="M40.2,38.5 L42.3,38.3 M43,35.9 L41.8,35.6" stroke="${ivoryDeep}" stroke-width=".5" fill="none"/>` + (look.laurel || look.rarity === "legendary" ? laurel(31.5, 24.5, "#c9a24f", "#8a6a28") : "");
    }
    return `<svg class="cameo" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
      <defs><radialGradient id="${id}r" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="${m[0]}"/><stop offset=".55" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></radialGradient>
      <radialGradient id="${id}f" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${shade(field, .18)}"/><stop offset="1" stop-color="${shade(field, -.25)}"/></radialGradient>
      <clipPath id="${id}c"><ellipse cx="32" cy="32" rx="25.5" ry="27.5"/></clipPath></defs>
      <ellipse cx="32" cy="32" rx="31" ry="31" fill="url(#${id}r)"/>
      <ellipse cx="32" cy="32" rx="28.2" ry="29.6" fill="none" stroke="${m[2]}" stroke-width=".6"/>
      ${[...Array(36)].map((_, i) => { const t = i * Math.PI / 18; return `<circle cx="${f1(32 + 29.7 * Math.cos(t))}" cy="${f1(32 + 30.4 * Math.sin(t))}" r=".55" fill="${m[0]}"/>`; }).join("")}
      <ellipse cx="32" cy="32" rx="25.5" ry="27.5" fill="url(#${id}f)"/>
      <g clip-path="url(#${id}c)">${fig}</g>
      <ellipse cx="32" cy="32" rx="25.5" ry="27.5" fill="none" stroke="${m[2]}" stroke-width=".8"/></svg>`;
  }

  function stars(n) { return n ? `<span class="stars">${"★".repeat(n)}</span>` : ""; }
  function crewBonusText(id) {
    const c = E.crewDef(id), b = E.crewBonus(S, id), R = E.ROLES[c.role];
    return `+${Math.round(b * 100)}% ${R.effect} in a ${E.BUILDINGS[R.building].name}`;
  }
  function roleFor(type) { return Object.keys(E.ROLES).find((r) => E.ROLES[r].building === type); }

  // ---- commander creation
  function commanderOverlay() {
    const m = ui.make, look = cmdLook();
    const styles = ["Curls", "Long", "Gathered", "Galea"];
    const fields = [["porphyry", "Porphyry"], ["lapis", "Lapis"], ["onyx", "Onyx"], ["carnelian", "Carnelian"]];
    return `<div class="overlay"><div class="modal make">
      <h2>Take command</h2><p>Every card you review builds your empire.</p>
      <div class="makegrid"><div class="preview">${portrait(look, null, 168)}</div><div>
        <label class="fld">Name<input id="cmdName" maxlength="20" placeholder="Count" value="${esc(m.name)}" autocomplete="off"></label>
        <div class="fld">Profile<div class="swatches">${styles.map((n, i) => `<button class="swatch txt ${m.style === i ? "on" : ""}" data-make="style" data-val="${i}">${n}</button>`).join("")}</div></div>
        <div class="fld">Stone<div class="swatches">${fields.map(([k, n]) => `<button class="swatch stone ${m.field === k ? "on" : ""}" data-make="field" data-val="${k}" title="${n}" style="background:${FIELDS[k]}" aria-label="${n}"></button>`).join("")}</div></div>
      </div></div>
      <button class="btn" data-mkcmd="1">Begin</button>
    </div></div>`;
  }

  // ---- recruit pod reveal
  function openPodOverlay() {
    const res = E.openPod(S);
    if (!res.ok) return fail(res.why);
    sfx("pod");
    save();
    const c = res.crew, R = E.RARITY[c.rarity], k = S.crew[c.id];
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal pod">
      <div class="podstage">${green(`<svg class="podsvg shake" viewBox="0 0 120 150" width="140" height="175" aria-hidden="true">${thumbDefs()}
        <ellipse cx="60" cy="140" rx="34" ry="5" fill="#000" opacity=".25" filter="url(#soft)"/>
        <rect x="30" y="122" width="60" height="10" fill="${A().stone[1]}"/><rect x="34" y="116" width="52" height="7" fill="${A().stone[0]}"/>
        <path d="M38,116 V52 Q38,20 60,16 Q82,20 82,52 V116 Z" fill="${A().marble[1]}"/>
        <path d="M60,16 Q82,20 82,52 V116 H60 Z" fill="${A().marble[2]}"/>
        <path d="M38,52 H82 M38,96 H82" stroke="${A().gold}" stroke-width="1.6"/>
        <rect x="59.2" y="18" width="1.6" height="98" fill="${R.color}" ${A().night ? 'filter="url(#bloom)"' : 'opacity=".8"'}/>
        <path d="M44,40 Q60,28 76,40" stroke="${A().gold}" stroke-width="1" fill="none"/>
        <circle cx="60" cy="76" r="7" fill="none" stroke="${A().gold}" stroke-width="1.2"/><circle class="blink" cx="60" cy="76" r="2.4" fill="${R.color}"/></svg>`)}</div>
      <p class="podhint">Opening recruit pod</p></div></div>`;
    render();
    setTimeout(() => {
      const box = document.querySelector(".modal.pod");
      if (!box) return;
      box.style.borderColor = R.color;
      box.innerHTML = `<div class="burst" style="--c:${R.color}"></div>
        <div class="reveal">${portrait(crewLook(c), R.color, 140)}
        <div class="rarity" style="color:${R.color}">${R.name} ${E.ROLES[c.role].name}</div>
        <h2>${esc(c.name)}</h2>
        <p>${res.isNew ? `<b class="newtag">NEW</b> ` : res.promoted ? `<b class="newtag">Promoted ${stars(k.stars)}</b> ` : "Max stars: +2,000 credits. "}${crewBonusText(c.id)}</p>
        <div class="row-actions" style="justify-content:center">
          ${S.pods > 0 ? `<button class="btn blue" data-openpod="1">Open another (${S.pods})</button>` : ""}
          <button class="btn" data-crewsel="${c.id}">Put to work</button>
          <button class="btn grey" data-dismiss="1">Done</button>
        </div></div>`;
    }, 1300);
  }

  // ---- settings and the guide
  function settingsOverlay(confirmReset) {
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal settings">
      <button class="close" data-dismiss="1" aria-label="Close">×</button>
      <h2>Settings</h2>
      <div class="setlist">
        <button class="btn" data-guide="1">How to play</button>
        <label class="slider">Brightness<input type="range" min="0.7" max="1.6" step="0.05" value="${BRIGHT}" data-bright="1" aria-label="Brightness"></label>
        <div class="pair"><button class="btn grey" data-music="1">Music: ${S.music ? "on" : "off"}</button><button class="btn grey" data-sound="1">Sound: ${S.sound ? "on" : "off"}</button></div>
        <button class="btn grey" data-fx="1" title="Light keeps the world still, for slower computers">Effects: ${S.fx === "auto" ? `auto (${lowfx ? "light" : "full"})` : S.fx}</button>
        ${ANKI ? `<div class="pair"><button class="btn grey" data-opt="show_deck_strip" title="The review calendar on Anki's deck list">Deck list panel: ${ankiOpts.show_deck_strip ? "on" : "off"}</button><button class="btn grey" data-opt="show_progress_bar" title="Progress bars near the bottom of the review screen">Review tracker: ${ankiOpts.show_progress_bar ? "on" : "off"}</button></div>` : ""}
        ${ANKI && DEV ? `<button class="btn grey" data-testmode="1">Test mode: ${testMode ? "on" : "off"}</button>` : ""}
        <button class="btn ${confirmReset ? "danger" : "grey"}" data-reset="${confirmReset ? 2 : 1}">${confirmReset ? "Erase everything and start over" : "Start over"}</button>
      </div>
      ${confirmReset ? `<p class="alert">This deletes your colonies, fleet and crew. Your Anki cards are not touched.</p>` : ""}
      <p class="fine">Per Aspera ad Astra${ANKI ? (BOOT.version ? " v" + esc(BOOT.version) : "") : " (browser preview)"}</p>
    </div></div>`;
  }
  const GUIDE = [
    ["The idea", [
      ["Study to build", "Every Anki card you review earns credits. Spend them on buildings and warships, conquer worlds, and take the galaxy one planet at a time."],
      ["What counts", "Every answered card: new, learning, review and relearning cards, in any deck. Which button you press makes no difference."],
      ["Desktop and phone", "Cards done on desktop count straight away. Cards done on AnkiMobile or AnkiDroid count after you sync. A card is never counted twice."],
      ["Window closed", "You don't need the game open while you study. Cards wait and are paid out when you open it."],
      ["In Anki", "The deck list shows your review record: a calendar of the past year and the next two months, month by month (hover a day for its reviews or cards due, click it to open those cards), plus today against your goal, cards due, your streak and how much of the galaxy you control. It follows Anki's light or dark theme. While you review, a small tracker just above the answer buttons shows progress bars for your next build, the daily goal and, on raid days, your shields. Press hide on it to fold it down to a small Per Aspera ad Astra box, and click open to bring the bars back. A little galaxy on the deck list lights up from the rim to the Core as you conquer it. Click either to open the game. Turn either off in Settings."],
      ["Days", "A game day is an Anki day, so it rolls over at the time set in Anki's preferences (\"Next day starts at\")."]
    ]],
    ["Controls", [
      ["Move the board", "Drag anywhere on the board to move it. Double-click the sky, or press Centre (bottom right), to put it back."],
      ["Hide the menus", "Press Hide menus (bottom right) or the H key to see just your board. Clicking a building brings them back."],
      ["Full screen and minimise", "Press Full screen (bottom right) or F11 to fill the screen; press it again or Escape to leave. Minimise tucks the game away. It is its own window, so Anki can always come in front of it."],
      ["Zoom", "Pinch with two fingers on a trackpad, or use a mouse wheel, to zoom the board. Two-finger scrolling moves it."],
      ["Small windows", "Make the window smaller and everything shrinks to fit."]
    ]],
    ["Credits", [
      ["Per card", `The top bar shows what one card earns. You start at ${E.BASE_PER_CARD} credits per card. Credit Mines add to that and labs, biodomes, crew and world bonuses multiply it.`],
      ["Daily goal", `Reach ${E.GOAL} cards in a day for a supply drop worth ${E.GOAL / 4} cards. Every third daily goal also gives a recruit pod.`],
      ["Streak", `Each day with at least ${E.STREAK_MIN} cards adds 1% to all income, up to +30%. A day with fewer resets it to zero.`]
    ]],
    ["Building", [
      ["How to build", "Pick a building in the side panel (or click an empty plot first). You pay the credits now, then it finishes as you review the number of cards shown."],
      ["Builders", "You have one builder, so one construction at a time. Drone Bays add more."],
      ["Ready now", "Under Build, open Ready now to see everything you can start this moment, in every colony: new buildings, upgrades and warships. Start any of them from the list. All buildings lists every building for this colony. Click either heading to open or close it."],
      ["Demolish", "Pick a building and press Demolish to free its land, for example to make room without upgrading the Command Centre. You get back 60% of what it cost at Lv 1, rising to 75% at its top level. Crew on duty there go off duty. The Command Centre and buildings under construction can't be demolished."],
      ["Upgrades", "Click a building to see what the next level does and upgrade it. Upgrades work the same way: credits now, cards to finish."],
      ["Command Centre", "Opens more land (4, 7, 10, 14 then 18 plots). No other building can be a higher level than it."],
      ["Credit Mine", "Adds credits per card (3, 6, 10, 15, 21 by level). You can have one more mine than your Command Centre level."],
      ["Research Lab", "Raises the whole colony's income by 5% up to 32%. One per colony."],
      ["Biodome", "Raises the colony's income by 2% to 7%. Up to two per colony, level 3 at most."],
      ["Shipyard", "Builds warships: Frigates from level 1, Cruisers from level 3, Dreadnoughts from level 5. One per colony."],
      ["Drone Bay", "Adds builders (1, 1, 2, 2, 3 by level) so you can build several things at once. One per colony."],
      ["Colonies", "Each world you take becomes a new colony with its own land. A colony's labs and biodomes only boost that colony. Credits are shared."]
    ]],
    ["Conquest", [
      ["Fleet power", "Each ship adds power: Frigate 10, Cruiser 75, Dreadnought 340. Buy them at a Shipyard, one at a time or ten at once."],
      ["Attacking", "Open the Galaxy map. When your fleet power reaches the next world's defence, press Attack. Half of each ship type is lost in the battle."],
      ["Rewards", "The world becomes a colony with a permanent income bonus, and you get a recruit pod."],
      ["Winning", `There are ${E.PLANETS.length} worlds: the rest of the solar system, then nearby stars, then the Galactic Core. Taking the Core wins the game, with awards for how you got there.`]
    ]],
    ["Crew", [
      ["Recruit pods", "Open a pod to recruit a crew member. You get pods at the start, every commander level, every third daily goal, for each world you take, and for fully blocking a raid."],
      ["Rarity", "Bronze (60%), Silver (28%), Gold (10%) and Imperial (2%). Rarer crew give bigger bonuses."],
      ["Duplicates", "Recruiting someone you already have adds a star (up to 5), which raises their bonus. After 5 stars you get 2,000 credits instead."],
      ["Roles", "Each crew member works in one kind of building: Miners in Mines, Scientists in Labs, Pilots in Shipyards (more fleet power), Engineers in Drone Bays (faster building), Guardians in the Command Centre (fewer cards needed to charge shields) and Botanists in Biodomes."],
      ["On duty", "Put crew to work from the Crew panel or by clicking a building. One per building. They only help while on duty, and they level up (to 10) as you review."],
      ["Commander", "That's you. You level up with every card you have ever reviewed in the game, and each level gives a recruit pod."]
    ]],
    ["Raids", [
      ["Warning", "Every few days, from day 3, raiders come. A red banner appears with your first card of that day."],
      ["Defending", `Every card you review that day charges your shields. ${E.RAID_CARDS} cards charges them fully (Guardians lower this).`],
      ["The raid", "It lands when the Anki day ends. Full shields: you win a bounty and a recruit pod. Less than full: they steal some credits. Less than half: they also damage a building."],
      ["Damage", "A damaged building stops working until you review 30 more cards to repair it."]
    ]],
    ["Your save", [
      ["Where it lives", ANKI ? "In your Anki collection, so it syncs with AnkiWeb along with your cards." : "This preview saves in your browser. Inside Anki the save lives in your collection and syncs."],
      ["Start over", "Settings → Start over erases the game (never your cards)."],
      ["Brightness and sound", "Settings → Brightness, Music and Sound. All music and sounds are made by the game itself."],
      ["Effects", "If the game feels slow, Settings → Effects: light keeps the world still. Auto does this by itself on slower computers."]
    ]]
  ];
  function guideOverlay() {
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal guide">
      <button class="close" data-dismiss="1" aria-label="Close">×</button>
      <h2>How to play</h2>
      <nav class="guidenav">${GUIDE.map(([h], i) => `<a href="#g${i}" data-gjump="${i}">${h}</a>`).join("")}</nav>
      <div class="guidebody">${GUIDE.map(([h, rows], i) => `<section id="g${i}"><h3>${h}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl></section>`).join("")}</div>
      <div class="row-actions" style="justify-content:center"><button class="btn" data-dismiss="1">Back to the game</button></div>
    </div></div>`;
  }

  // ---- raids
  function raidBar() {
    if (!S.raid) return "";
    const R = S.raid, frac = Math.min(1, R.charge / R.need), full = frac >= 1;
    return `<div class="raidbar ${full ? "safe" : ""}" title="${full ? "Shields full. Your colony is safe tonight." : `Review ${R.need - R.charge} more cards today to block the raid.`}"><span class="ico">${full ? ICON.shield : ICON.alert}</span><b>${full ? "Shields full" : "Raid tonight"}</b>
      <span class="who">${esc(R.faction)}</span><span class="meter"><i style="width:${Math.round(frac * 100)}%"></i></span><b class="cnt">${R.charge}/${R.need}</b></div>`;
  }
  function raidResultOverlay(r) {
    sfx(r.frac >= 1 ? "win" : "lose");
    const name = (d) => `${E.planet(d.planet).name} ${E.BUILDINGS[d.type].name}`;
    const title = r.frac >= 1 ? "Raid repelled" : r.frac >= .5 ? "Raid partly blocked" : "You were raided";
    const col = r.frac >= 1 ? "var(--edge-strong)" : "var(--alert)";
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal" style="border-color:${col}">
      <h2 style="color:${col}">${title}</h2>
      <p>Shields at ${Math.round(r.frac * 100)}%</p>
      <div class="loot">${r.frac >= 1 ? `<span class="good">+${fmt(r.bounty)} credits</span><span>+1 recruit pod</span>` : `<span class="alert">\u2212${fmt(r.stolen)} credits</span>${r.damaged ? `<span class="alert">${esc(name(r.damaged))} damaged</span>` : ""}`}</div>
      <button class="btn" data-dismiss="1">${r.frac >= 1 ? "Collect" : "Rebuild"}</button></div></div>`;
  }

  // ---- crew roster
  function panelCrew() {
    const owned = Object.keys(S.crew).length;
    let h = `<button class="close" data-close="1" aria-label="Close">×</button><h2>Your crew</h2><p>${owned} of ${E.CREW.length} recruited</p>`;
    if (S.pods > 0) h += `<div class="row-actions"><button class="btn blue" data-openpod="1"><span class="ico">${ICON.pod}</span>Open pod (${S.pods})</button></div>`;
    if (ui.crewSel && S.crew[ui.crewSel]) {
      const id = ui.crewSel, c = E.crewDef(id), k = S.crew[id], R = E.RARITY[c.rarity], role = E.ROLES[c.role];
      const post = E.crewPost(S, id);
      h += `<div class="crewdetail" style="border-color:${R.color}"><div style="display:flex;gap:12px;align-items:center">${portrait(crewLook(c), R.color, 84)}<div>
        <div class="rarity" style="color:${R.color}">${R.name} ${role.name}</div><div class="nm">${esc(c.name)} ${stars(k.stars)}</div>
        <p>Level ${k.level}${k.level < 10 ? "" : " (max)"}</p></div></div>
        <div class="bar" style="margin:6px 0"><i style="width:${k.level < 10 ? Math.round(k.xp / (40 * k.level) * 100) : 100}%"></i></div>
        <p>${crewBonusText(id)}${post ? "" : " <b>(off duty)</b>"}</p>
        <div class="assignlist">`;
      let any = false;
      S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => {
        if (b.type !== role.building || b.level < 1) return;
        any = true;
        const here = post && post[0] === ci && post[1] === bi, other = E.crewAt(S, ci, bi);
        h += `<button class="btn small ${here ? "" : "blue"}" data-assign="${id}" data-ci="${ci}" data-bi="${bi}" ${here ? "disabled" : ""}>${here ? "✓ " : ""}${esc(E.planet(col.planet).name)} ${E.BUILDINGS[b.type].name} Lv${b.level}${other && !here ? " (swap)" : ""}</button>`;
      }));
      if (!any) h += `<p>Needs a ${E.BUILDINGS[role.building].name}</p>`;
      if (post) h += `<button class="btn small red" data-assign="" data-ci="${post[0]}" data-bi="${post[1]}">Send off duty</button>`;
      h += `</div></div>`;
    }
    h += `<div class="crewgrid">`;
    E.CREW.forEach((c) => {
      const k = S.crew[c.id], R = E.RARITY[c.rarity], post = k && E.crewPost(S, c.id);
      h += `<button class="crewtile ${ui.crewSel === c.id ? "on" : ""}" ${k ? `data-crewsel="${c.id}"` : "disabled"} style="--rc:${R.color}">
        ${portrait(k ? crewLook(c) : { rarity: c.rarity, field: FIELD_BY_RARITY[c.rarity] }, null, 52, !k)}
        <span class="cn">${k ? esc(c.name.split(" ").slice(-1)[0]) : "???"}</span>
        <span class="cl">${k ? `Lv${k.level} ${stars(k.stars)}` : esc(E.ROLES[c.role].name)}</span>${post ? '<span class="onduty" title="On duty"></span>' : ""}</button>`;
    });
    return h + `</div>`;
  }

  function crewSlot(ci, bi, b) {
    const role = roleFor(b.type);
    if (!role || b.level < 1) return "";
    const R = E.ROLES[role], id = E.crewAt(S, ci, bi);
    let h = `<h3>${R.name}</h3>`;
    if (id) {
      const c = E.crewDef(id), k = S.crew[id], RR = E.RARITY[c.rarity];
      return h + `<div class="crewdetail" style="border-color:${RR.color}"><div style="display:flex;gap:10px;align-items:center">${portrait(crewLook(c), RR.color, 56)}<div style="flex:1">
        <div class="nm">${esc(c.name)} ${stars(k.stars)}</div><p>${crewBonusText(id)}</p></div></div>
        <div class="row-actions"><button class="btn small blue" data-crewsel="${id}">Details</button><button class="btn small red" data-assign="" data-ci="${ci}" data-bi="${bi}">Off duty</button></div></div>`;
    }
    const free = Object.keys(S.crew).filter((cid) => E.crewDef(cid).role === role).sort((a, c) => E.crewBonus(S, c) - E.crewBonus(S, a));
    if (!free.length) return h + `<p>None yet</p>`;
    h += `<div class="assignlist">`;
    free.forEach((cid) => {
      const c = E.crewDef(cid), RR = E.RARITY[c.rarity], busy = E.crewPost(S, cid);
      h += `<button class="assignbtn" data-assign="${cid}" data-ci="${ci}" data-bi="${bi}" style="border-color:${RR.color}">${portrait(crewLook(c), RR.color, 36)}<span><b>${esc(c.name)}</b><br><small>+${Math.round(E.crewBonus(S, cid) * 100)}% ${R.effect}${busy ? " (move here)" : ""}</small></span></button>`;
    });
    return h + `</div>`;
  }


  // ------------------------------------------------------------------ HUD, tabs, panels
  function hud() {
    const pc = E.perCard(S), busy = E.jobs(S).length, total = E.builders(S);
    const pct = Math.min(100, Math.round(S.today / E.GOAL * 100));
    const cl = E.commanderLevel(S), lo = E.cardsForCommander(cl), hi = E.cardsForCommander(cl + 1);
    const me = S.commander ? `<button class="chip me" data-crew="1" title="Commander ${esc(S.commander.name)}">${portrait(cmdLook(), null, 38)}<div><div class="nm">${esc(S.commander.name)}</div><div class="small">${S.won ? "Imperator, " : ""}Lv ${cl}</div><div class="meter thin"><i style="width:${Math.round((S.cards - lo) / (hi - lo) * 100)}%"></i></div></div></button>` : "";
    const pods = `<button class="chip podchip ${S.pods ? "has" : ""}" data-openpod="1" ${S.pods ? "" : "disabled"}><span class="ico">${ICON.pod}</span><div><div class="big">${S.pods}</div><div class="small">recruit pod${S.pods === 1 ? "" : "s"}</div></div></button>`;
    return me + pods + `<div class="chip coins" id="coinchip"><span class="ico">${ICON.coin}</span><div><div class="big">${fmt(S.credits)}</div><div class="small">+${fmt(pc)}/card</div></div></div>` +
      `<div class="chip"><span class="ico">${ICON.fleet}</span><div><div class="big">${fmt(E.power(S))}</div><div class="small">fleet power</div></div></div>` +
      `<div class="chip"><span class="ico">${ICON.drone}</span><div><div class="big">${busy}/${total}</div><div class="small">builders</div></div></div>` +
      `<div class="chip today"><span class="ico">${ICON.card}</span><div><div class="small">${S.today} / ${E.GOAL} today</div><div class="meter"><i style="width:${pct}%"></i></div></div>` +
      `<span class="ico" style="margin-left:6px">${ICON.flame}</span><div><div class="big">${S.streak}</div><div class="small">streak</div></div></div>` +
      `<button class="chip setchip" data-settings="1" title="Settings and how to play" aria-label="Settings and how to play"><span class="ico">${ICON.gear}</span></button>`;
  }
  function tabs() {
    const owned = S.colonies.map((c, i) => `<button class="colbtn ${ui.view === "colony" && ui.ci === i ? "on" : ""}" data-col="${i}">${planetIcon(c.planet)}${esc(E.planet(c.planet).name)}${c.buildings.some((b) => b.job) ? '<span class="dot" title="Construction under way"></span>' : ""}</button>`).join("");
    const next = E.nextTarget(S);
    return `<button class="colbtn crew ${ui.view === "crew" ? "on" : ""}" data-crew="1"><span class="ico">${ICON.crew}</span>Crew ${Object.keys(S.crew).length}/${E.CREW.length}</button>` +
      `<button class="colbtn galaxy ${ui.view === "galaxy" ? "on" : ""}" data-galaxy="1"><span class="ico">${ICON.galaxy}</span>Galaxy${next && E.power(S) >= next.def ? '<span class="dot"></span>' : ""}</button>` + owned;
  }

  function effectLines(type, L) {
    const B = E.BUILDINGS[type], at = (arr, l) => (l > 0 ? arr[l - 1] : 0);
    const nxt = L < B.max ? L + 1 : null, up = (a, b) => nxt ? ` <span class="up">→ ${b}</span>` : "";
    switch (type) {
      case "hq": return [["Land plots", `${E.PLOTS_BY_HQ[L - 1]}${up(0, E.PLOTS_BY_HQ[nxt - 1])}`], ["Max building level", `${L}${up(0, nxt)}`]];
      case "mine": return [["Credits per card", `+${at(B.perCard, L)}${up(0, "+" + at(B.perCard, nxt))}`]];
      case "lab": return [["Colony income", `+${Math.round(at(B.pct, L) * 100)}%${up(0, "+" + Math.round(at(B.pct, nxt) * 100) + "%")}`]];
      case "garden": return [["Colony income", `+${Math.round(at(B.pct, L) * 100)}%${up(0, "+" + Math.round(at(B.pct, nxt) * 100) + "%")}`]];
      case "drones": return [["Extra builders", `+${at(B.builders, L)}${up(0, "+" + at(B.builders, nxt))}`]];
      case "yard": return [["Ships unlocked", Object.values(E.SHIPS).filter((s) => s.yard <= L).map((s) => s.name).join(", ") || "None"]];
    }
    return [];
  }

  function panelColony() {
    const col = S.colonies[ui.ci], pl = E.planet(col.planet);
    const used = col.buildings.length - 1, plots = E.plots(col);
    let h = `<h2>${esc(pl.name)}</h2><p>This colony: <b class="gold">+${fmt(E.colonyIncome(col, S, ui.ci))}</b> per card${pl.bonus ? ` (+${Math.round(pl.bonus * 100)}% world bonus)` : ""}</p>`;
    h += `<div class="stat"><span>Land</span><span>${used} / ${plots}</span></div>`;
    const ready = E.readyList(S);
    h += `<h3>Build</h3>`;
    h += drop("ready", "Ready now", ready.length, ui.ready, "Everything you can start right now, in every colony") + (ui.ready ? readyMenu(ready) : "");
    h += drop("allbuild", "All buildings", E.BUILD_ORDER.length, ui.allBuild, "Every building for this colony");
    if (!ui.allBuild) return h;
    h += `<div class="cards dropbody">`;
    E.BUILD_ORDER.forEach((type) => {
      const B = E.BUILDINGS[type], chk = E.buildCheck(S, ui.ci, type);
      h += `<button class="card" data-build="${type}" ${chk.ok ? "" : "disabled"}>${buildingThumb(type, 1, 90)}<div><div class="nm">${B.name}</div><div class="bl">${B.blurb}</div>` +
        `<div class="meta">${priceHTML(B.cost[0])}<span class="cardsneeded">${B.cards[0]} cards</span></div>${chk.ok || chk.why === "Not enough credits" ? "" : `<div class="why">${esc(chk.why)}</div>`}</div></button>`;
    });
    return h + `</div>`;
  }

  // a drop-down header in the build panel
  function drop(key, label, n, open, title) {
    return `<button class="bdrop${open ? " open" : ""}" data-drop="${key}" title="${title}" aria-expanded="${open}"><span class="caret">▸</span><span>${label}</span><b>${n}</b></button>`;
  }
  // "Ready now": everything affordable this moment, in every colony, one click to start
  function readyMenu(list) {
    let h = `<div class="readymenu dropbody">`;
    if (!list.length) {
      const why = E.freeBuilders(S) < 1 ? "All builders busy." : "Nothing affordable yet. Keep reviewing.";
      return h + `<p class="rmempty">${why}</p></div>`;
    }
    list.forEach((it) => {
      const where = E.planet(S.colonies[it.ci === undefined ? 0 : it.ci].planet).name;
      let name, sub, act, data;
      if (it.kind === "build") { name = E.BUILDINGS[it.type].name; sub = `New, ${esc(where)}`; act = "Build"; data = `data-rk="build" data-ci="${it.ci}" data-type="${it.type}"`; }
      else if (it.kind === "upgrade") { name = `${E.BUILDINGS[it.type].name} Lv ${it.to}`; sub = `Upgrade, ${esc(where)}`; act = "Upgrade"; data = `data-rk="upgrade" data-ci="${it.ci}" data-bi="${it.bi}"`; }
      else { name = E.SHIPS[it.ship].name; sub = `Warship, ${fmt(it.afford)} affordable`; act = "Buy"; data = `data-rk="ship" data-rship="${it.ship}"`; }
      h += `<div class="rmrow"><div><div class="nm">${name}</div><div class="bl">${sub}</div><div class="meta">${priceHTML(it.cost)}${it.cards ? `<span class="cardsneeded">${it.cards} cards</span>` : ""}</div></div>` +
        `<button class="btn small" ${data}>${act}</button></div>`;
    });
    return h + `</div>`;
  }

  function panelBuilding() {
    const col = S.colonies[ui.ci], b = col.buildings[ui.sel], B = E.BUILDINGS[b.type];
    let h = `<button class="close" data-close="1" aria-label="Close">×</button><h2>${B.name}<span class="lvl">Lv ${b.level}</span></h2><p>${B.blurb}</p>`;
    h += `<div class="thumb">${buildingThumb(b.type, Math.max(1, b.level), 130)}</div>`;
    effectLines(b.type, Math.max(1, b.level)).forEach(([k, v]) => { h += `<div class="stat"><span>${k}</span><span>${v}</span></div>`; });
    if (b.damaged) h += `<div class="why alert">Damaged: ${Math.ceil(b.damaged.left)} cards to repair</div>`;
    h += crewSlot(ui.ci, ui.sel, b);
    if (b.job) {
      const frac = 1 - b.job.left / b.job.total;
      h += `<h3>Building Lv ${b.job.to}</h3><div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div><p>${Math.ceil(b.job.left)} cards to go</p>`;
    } else if (b.level < B.max) {
      const chk = E.upgradeCheck(S, ui.ci, ui.sel);
      h += `<div class="row-actions"><button class="btn" data-upgrade="1" ${chk.ok ? "" : "disabled"}>Upgrade to Lv ${b.level + 1}: ${priceHTML(B.cost[b.level])}</button><span class="cardsneeded">${B.cards[b.level]} cards</span></div>`;
      if (!chk.ok && chk.why !== "Not enough credits") h += `<div class="why">${esc(chk.why)}</div>`;
    } else h += `<p class="maxed">Maximum level</p>`;
    if (b.type !== "hq" && !b.job) {
      const dc = E.demolishCheck(S, ui.ci, ui.sel);
      if (ui.demolish === ui.sel) {
        h += `<div class="demolish confirm"><p>Demolish ${B.name} Lv ${b.level}? You get back ${priceHTML(dc.refund)} and the land is freed.</p>` +
          `<div class="row-actions"><button class="btn red small" data-demolish="2">Demolish</button><button class="btn small" data-demolish="0">Keep it</button></div></div>`;
      } else {
        h += `<div class="demolish"><button class="btn small ghost" data-demolish="1" title="Free the land. You get back ${Math.round(dc.rate * 100)}% of what it cost.">Demolish: +${priceHTML(dc.refund)}</button><span class="cardsneeded">${Math.round(dc.rate * 100)}% back</span></div>`;
      }
    }
    if (b.type === "yard" && b.level > 0) {
      h += `<h3>Build warships</h3><div class="ships">`;
      Object.entries(E.SHIPS).forEach(([k, sh]) => {
        const locked = E.yardLevel(S) < sh.yard;
        h += `<div class="ship">${green(`<svg viewBox="-40 -20 84 34">${shipArt(0, 0, .85, k)}</svg>`)}<div><div class="nm">${sh.name}</div><div class="bl">${locked ? `Needs Shipyard Lv ${sh.yard}` : `Power ${sh.power}, own ${S.fleet[k]}`}</div></div>` +
          `<div style="display:flex;gap:4px;flex-direction:column"><button class="btn small" data-ship="${k}" data-n="1" ${locked || S.credits < sh.cost ? "disabled" : ""}>${priceHTML(sh.cost)}</button>` +
          `<button class="btn small blue" data-ship="${k}" data-n="10" ${locked || S.credits < sh.cost * 10 ? "disabled" : ""}>×10</button></div></div>`;
      });
      h += `</div>`;
    }
    return h;
  }

  function panelGalaxy() {
    const next = E.nextTarget(S), pow = E.power(S);
    let h = `<h2>Galaxy</h2><p>${S.captured.length} of ${E.PLANETS.length} worlds</p>`;
    if (next) {
      const frac = Math.min(1, pow / next.def);
      const last = next.id === "core";
      h += `<h3>${last ? "The final battle" : "Next target"}</h3>${last ? `<p class="finalnote">The last world. Take it and the galaxy is yours.</p>` : ""}<div style="display:flex;gap:12px;align-items:center"><svg viewBox="0 0 26 26" width="54" height="54">${planetIcon(next.id).replace(/<\/?svg[^>]*>/g, "")}</svg><div><div class="nm" style="font-family:var(--display);font-size:20px;font-weight:700">${esc(next.name)}</div><p>${esc(next.holder)}</p></div></div>`;
      h += `<div class="versus"><div><div class="num num-you">${fmt(pow)}</div><div class="lbl">you</div></div><div class="vs">vs</div><div><div class="num num-them">${fmt(next.def)}</div><div class="lbl">them</div></div></div>`;
      h += `<div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div>`;
      h += `<div class="row-actions"><button class="btn red" data-attack="1" ${pow >= next.def ? "" : "disabled"}>${last ? "Launch the final assault" : "Attack"}</button></div>`;
      if (pow < next.def) {
        const need = next.def - pow;
        h += `<p style="margin-top:8px"><b>${fmt(need)}</b> more power needed</p>`;
      } else h += `<p style="margin-top:8px">Costs half your fleet</p>`;
    } else h += `<p class="maxed">The whole galaxy is yours</p><div class="row-actions"><button class="btn" data-finale="1">Relive the triumph</button></div>`;
    h += `<h3>Your fleet</h3>`;
    Object.entries(E.SHIPS).forEach(([k, sh]) => { h += `<div class="stat"><span>${sh.name}s</span><span>${S.fleet[k]}</span></div>`; });
    return h;
  }

  // ------------------------------------------------------------------ render
  const shown = {};
  function put(id, html) {
    if (shown[id] === html) return false;
    shown[id] = html;
    document.getElementById(id).innerHTML = html;
    return true;
  }
  function render() {
    put("hud", hud());
    put("colonies", tabs());
    if (put("world", ui.view === "galaxy" ? galaxySVG() : colonySVG())) { applyPan(); applyStill(); }
    put("panel", ui.view === "galaxy" ? panelGalaxy() : ui.view === "crew" ? panelCrew() : ui.sel !== null ? panelBuilding() : panelColony());
    let rb = $("#raidbar");
    if (!rb) { rb = document.createElement("div"); rb.id = "raidbar"; document.body.appendChild(rb); }
    if (rb.innerHTML !== raidBar()) rb.innerHTML = raidBar();
    if (!S.commander && !document.querySelector(".modal.make")) $("#overlay").innerHTML = commanderOverlay();
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // floating "+credits" over each mine (and the HQ) in the colony you're looking at
  function floatGains(total) {
    const fx = $("#fx");
    if (!fx || ui.view !== "colony") return;
    const col = S.colonies[ui.ci];
    const srcs = col.buildings.filter((b) => b.type === "mine" && b.level > 0);
    const per = srcs.length ? Math.floor(total / (srcs.length + 1)) : total;
    [col.buildings[0], ...srcs].forEach((b, i) => {
      const [x, y] = P(b.tile[0], b.tile[1]);
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "float");
      g.style.animationDelay = (i * 0.08) + "s";
      g.innerHTML = `<text x="${x}" y="${y - 66}" text-anchor="middle" font-family="VT323, monospace" font-size="15" fill="${A().gold}" stroke="#020804" stroke-width="2.5" paint-order="stroke">+${fmt(per)}</text>`;
      fx.appendChild(g);
      setTimeout(() => g.remove(), 1600);
    });
    const chip = $("#coinchip"); if (chip) { chip.classList.remove("bump"); void chip.offsetWidth; chip.classList.add("bump"); }
  }

  function supplyDrop(amount) {
    const fx = $("#fx");
    if (fx && ui.view === "colony") {
      const [x, y] = P(1, 3);
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.innerHTML = `<g class="drop"><path d="M${x - 22},${y - 56} Q${x},${y - 86} ${x + 22},${y - 56}" fill="${A().marble[0]}" stroke="${A().line}" stroke-width=".6"/><line x1="${x - 21}" y1="${y - 56}" x2="${x - 7}" y2="${y - 24}" stroke="${A().steel}" stroke-width=".6"/><line x1="${x + 21}" y1="${y - 56}" x2="${x + 7}" y2="${y - 24}" stroke="${A().steel}" stroke-width=".6"/>` +
        box3(x, y, .28, 16, A().stone) + `<polyline points="${pts([[x - 13, y - 16], [x, y - 16 + 7], [x + 13, y - 16]])}" fill="none" stroke="${A().gold}" stroke-width="1"/></g>`;
      fx.appendChild(g);
      setTimeout(() => g.remove(), 2600);
    }
    toast(`Daily goal: +${fmt(amount)} credits`);
  }

  function afterReview(res) {
    if (res.done && res.done.length) sfx("complete");
    else if (res.announced) sfx("raid");
    else if (res.gained > 0) sfx("coin");
    render();
    if (res.gained - res.drop > 0) floatGains(res.gained - res.drop);
    if (res.drop) setTimeout(() => supplyDrop(res.drop), 150);
    const notes = [];
    if (res.announced) notes.push(`Raid tonight: review ${res.announced.need} cards to block it`);
    if (res.commanderLevel) notes.push(`Commander level ${res.commanderLevel}: +1 recruit pod`);
    if (res.levelled && res.levelled.length) { const lid = res.levelled[res.levelled.length - 1]; notes.push(`${E.crewDef(lid).name}: level ${S.crew[lid].level}`); }
    if (res.repaired && res.repaired.length) notes.push(`${E.BUILDINGS[res.repaired[0].type].name} repaired.`);
    if (res.pods && !res.commanderLevel) notes.push(`+${res.pods} recruit pod${res.pods > 1 ? "s" : ""}`);
    notes.forEach((n, i) => setTimeout(() => toast(n), (res.drop ? 2700 : 200) + 2700 * (i + (res.done.length ? 1 : 0))));
    if (res.done.length) {
      const d = res.done[res.done.length - 1];
      const nm = E.BUILDINGS[d.type].name;
      setTimeout(() => toast(res.done.length > 1 ? `${res.done.length} buildings finished` : `${nm} ${d.level === 1 ? "built" : "upgraded to Lv " + d.level}`), res.drop ? 2700 : 200);
    }
    save();
  }

  // Anki calls this when the window opens, after each answer and after each sync.
  function sync(today, counts) {
    const ev = E.syncDays(S, today, counts);
    if (!ev.length) return;
    const sum = { gained: 0, drop: 0, done: [], repaired: [], levelled: [], pods: 0, commanderLevel: null, announced: null };
    let raid = null, broke = false;
    ev.forEach((e) => {
      if (e.type === "review") {
        const r = e.res;
        sum.gained += r.gained; sum.drop += r.drop; sum.pods += r.pods;
        sum.done.push(...r.done); sum.repaired.push(...r.repaired); sum.levelled.push(...r.levelled);
        if (r.commanderLevel) sum.commanderLevel = r.commanderLevel;
        if (r.announced) sum.announced = r.announced;
      } else {
        if (e.res.raid) raid = e.res.raid;
        if (S.streak === 0) broke = true;
      }
    });
    if (sum.announced !== S.raid) sum.announced = null;   // only warn about a raid that is still coming
    afterReview(sum);
    if (raid) raidResultOverlay(raid);
    else if (broke && !sum.gained) toast("Streak broken");
  }
  window.PAAA = { sync, setFull };

  // ---- the board: drag to move it (within limits), hide the menus, fit any window size
  const pans = { colony: { x: 0, y: 0, z: 1 }, galaxy: { x: 0, y: 0, z: 1 } };
  const panOf = () => pans[ui.view === "galaxy" ? "galaxy" : "colony"];
  const ZMIN = .6, ZMAX = 2.6;
  // keep the middle of the board within reach, however far you zoom
  function clampPan(p) {
    const W = innerWidth, H = innerHeight, mx = .42 * W * Math.max(1, p.z), my = .42 * H * Math.max(1, p.z);
    const cx = Math.max(W / 2 - mx, Math.min(W / 2 + mx, p.x + p.z * W / 2));
    const cy = Math.max(H / 2 - my, Math.min(H / 2 + my, p.y + p.z * H / 2));
    p.x = cx - p.z * W / 2; p.y = cy - p.z * H / 2;
  }
  function applyPan() {
    const svg = $("#world svg"), p = panOf();
    if (svg) svg.style.transform = p.x || p.y || p.z !== 1 ? `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${p.z.toFixed(4)})` : "";
  }
  // while moving, the board is one picture that slides; when it stops it is redrawn sharp
  let settle = 0;
  function moving() {
    world.classList.add("moving");
    clearTimeout(settle);
    settle = setTimeout(() => world.classList.remove("moving"), 180);
  }
  let panRaf = 0;
  const schedulePan = () => { if (!panRaf) panRaf = requestAnimationFrame(() => { panRaf = 0; applyPan(); }); };
  function zoomAt(cx, cy, factor) {
    const p = panOf(), z = Math.max(ZMIN, Math.min(ZMAX, p.z * factor));
    p.x = cx - (cx - p.x) * (z / p.z); p.y = cy - (cy - p.y) * (z / p.z); p.z = z;
    clampPan(p); moving(); schedulePan();
  }
  function recentre() { const p = panOf(); p.x = 0; p.y = 0; p.z = 1; applyPan(); }
  // Trackpad pinch arrives as a wheel event with Ctrl held: zoom the board, never the page.
  // Two-finger scrolling moves the board; a mouse wheel zooms.
  addEventListener("wheel", (e) => {
    const inMenu = e.target.closest && e.target.closest(".panel,.modal,.colonies,.guidebody,.overlay");
    if (inMenu && !e.ctrlKey) return;                  // let menus scroll normally
    e.preventDefault();
    if (inMenu || !S.commander) return;
    const lines = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * lines, dy = e.deltaY * lines;
    const mouseWheel = !e.ctrlKey && dx === 0 && Math.abs(dy) >= 50 && Number.isInteger(dy);
    if (e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(-dy * .012));
    else if (mouseWheel) zoomAt(e.clientX, e.clientY, Math.exp(-dy * .0016));
    else { const p = panOf(); p.x -= dx; p.y -= dy; clampPan(p); moving(); schedulePan(); }
  }, { passive: false });
  // Safari-style gesture events (some Macs): block page zoom
  ["gesturestart", "gesturechange"].forEach((n) => addEventListener(n, (e) => e.preventDefault(), { passive: false }));
  let drag = null, justDragged = false;
  const world = document.getElementById("world");
  world.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { sx: e.clientX, sy: e.clientY, px: panOf().x, py: panOf().y, moving: false, id: e.pointerId };
  });
  world.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moving) {
      if (Math.abs(dx) + Math.abs(dy) < 6) return;
      drag.moving = true; world.classList.add("dragging");
      try { world.setPointerCapture(e.pointerId); } catch (err) {}
    }
    const p = panOf();
    p.x = drag.px + dx; p.y = drag.py + dy; clampPan(p);
    moving(); schedulePan();
  });
  const endDrag = () => {
    if (drag && drag.moving) { justDragged = true; setTimeout(() => { justDragged = false; }, 0); world.classList.remove("dragging"); applyPan(); }
    drag = null;
  };
  world.addEventListener("pointerup", endDrag);
  world.addEventListener("pointercancel", endDrag);
  // a drag should not also count as a click on a building or plot
  document.addEventListener("click", (e) => { if (justDragged) { e.stopPropagation(); e.preventDefault(); justDragged = false; } }, true);
  world.addEventListener("dblclick", (e) => { if (!e.target.closest(".bld,.tile,.gnode")) recentre(); });

  function setMenus(open) { ui.menus = open; document.body.classList.toggle("clean", !open); put("viewctl", viewCtl()); }
  function viewCtl() {
    return `<button class="vbtn" data-menus="1" title="${ui.menus ? "Hide the menus (H)" : "Show the menus (H)"}">${ui.menus ? ICON.hide : ICON.show}<span>${ui.menus ? "Hide menus" : "Menus"}</span></button>` +
      `<button class="vbtn" data-recentre="1" title="Put the board back in the middle (double-click the sky)">${ICON.centre}<span>Centre</span></button>` +
      `<button class="vbtn" data-full="1" title="${ui.full ? "Leave full screen (F11)" : "Full screen (F11)"}">${ui.full ? ICON.unfull : ICON.full}<span>${ui.full ? "Exit full screen" : "Full screen"}</span></button>` +
      (ANKI ? `<button class="vbtn" data-mini="1" title="Minimise the window">${ICON.mini}<span>Minimise</span></button>` : "");
  }
  // full screen: Anki's window does it in Qt; the browser preview uses the page's own full screen
  function setFull(on) { ui.full = !!on; put("viewctl", viewCtl()); }
  function toggleFull() {
    if (ANKI) return pycmd("paaa:win:full");
    if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }
  document.addEventListener("fullscreenchange", () => setFull(!!document.fullscreenElement));
  // shrink everything on the page in a small window
  function fit() {
    const k = Math.max(.5, Math.min(1, innerWidth / 1366, innerHeight / 780));
    document.documentElement.style.setProperty("--ui", k.toFixed(3));
  }
  addEventListener("resize", () => { if (!fit.raf) fit.raf = requestAnimationFrame(() => { fit.raf = 0; fit(); }); });
  fit();

  // ---- brightness: the board's greens are rebuilt; the menus' colours are set here
  const UI_GREENS = { text: "#9dffc4", muted: "#4fbf7e", gold: "#d2ffe0", "gold-soft": "#86ffb4", good: "#9dffc4", cyan: "#d2ffe0", "btn-text": "#b8ffd2" };
  function setBright(k, redraw) {
    BRIGHT = Math.max(.7, Math.min(1.6, +k || 1.15)); S.bright = BRIGHT; PHOS.clear();
    const st = document.body.style, sc = (hex) => "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * BRIGHT)).toString(16).padStart(2, "0")).join("");
    Object.keys(UI_GREENS).forEach((k2) => st.setProperty("--" + k2, sc(UI_GREENS[k2])));
    st.setProperty("--edge", `rgba(90, 255, 160, ${(.22 * BRIGHT).toFixed(3)})`);
    st.setProperty("--edge-strong", `rgba(90, 255, 160, ${Math.min(1, .6 * BRIGHT).toFixed(3)})`);
    st.setProperty("--scan", (.24 / BRIGHT).toFixed(3));
    st.setProperty("--vig", (.48 / BRIGHT).toFixed(3));
    if (redraw) render();
  }
  const sfx = (name) => { if (window.AUDIO) window.AUDIO.play(name); };
  function fail(msg) { sfx("error"); toast(msg); }

  // ---- performance: keep the world still when a window is open or the machine is slow
  let lowfx = false;
  function applyStill() {
    const still = lowfx || !!$("#overlay").children.length;
    document.body.classList.toggle("still", still);
    document.body.classList.toggle("lowfx", lowfx);
    const svg = $("#world svg");
    if (svg && svg.pauseAnimations) { if (still) svg.pauseAnimations(); else svg.unpauseAnimations(); }
  }
  function setFx(mode) {
    S.fx = mode;
    if (mode === "auto") { lowfx = false; applyStill(); measureFx(); } else { lowfx = mode === "light"; applyStill(); }
  }
  // Effects: auto watches the frame rate for two seconds and turns movement off if it is low.
  let measurePending = false;
  function measureFx() {
    if ($("#overlay").children.length) { measurePending = true; return; }   // measure the moving world, not a still one
    measurePending = false;
    let n = 0; const t0 = performance.now();
    const tick = (t) => {
      n++;
      if (t - t0 < 2000) return requestAnimationFrame(tick);
      if (S.fx === "auto" && n * 1000 / (t - t0) < 40) { lowfx = true; applyStill(); }
    };
    requestAnimationFrame(tick);
  }
  new MutationObserver(() => { applyStill(); if (measurePending && !$("#overlay").children.length) measureFx(); }).observe(document.getElementById("overlay"), { childList: true });

  // Test controls: the browser preview always has them; in Anki, Settings → Test mode.
  // They change the game only (fake cards, extra days); your Anki reviews are untouched.
  const DEV = !ANKI || !!BOOT.dev;   // test controls: always in the browser preview, in Anki only for developers
  let testMode = ANKI ? DEV && !!BOOT.testMode : true;
  // what Anki shows while the game is closed (kept in the add-on's config)
  const ankiOpts = { show_deck_strip: ANKI ? BOOT.deckPanel !== false : true, show_progress_bar: ANKI ? BOOT.bottomBar !== false : true };
  function showTestBar() { const bar = $(".proto"); if (bar) bar.hidden = !testMode; }
  function proto(kind) {
    if (kind === "cards" || kind === "cards100") { afterReview(E.review(S, kind === "cards" ? 20 : 100)); return; }
    if (kind === "raid") {
      if (S.raid) { toast("A raid is already coming"); return; }
      S.nextRaidDay = S.day; afterReview(E.review(S, 1)); return;
    }
    if (kind === "endgame") {
      // take every world except the Core, then leave a fleet strong enough for it
      let guard = 0;
      while (E.nextTarget(S) && E.nextTarget(S).id !== "core" && guard++ < 20) { S.fleet.dread += Math.ceil(E.nextTarget(S).def / 300) + 2; E.attack(S); }
      if (E.nextTarget(S)) S.fleet.dread += Math.ceil(E.nextTarget(S).def / 150) + 10;
      S.credits += 2000000; save(); ui.view = "galaxy"; ui.sel = null; render();
      toast("Endgame: only the Galactic Core remains. Press Attack.");
      return;
    }
    if (kind === "pod") { S.pods += 1; save(); render(); toast("+1 recruit pod"); return; }
    if (kind === "credits") { S.credits += 50000; save(); render(); floatGains(50000); return; }
    if (kind === "reset") { S = E.newState(); ui.ci = 0; ui.sel = null; ui.tile = null; ui.view = "colony"; ui.crewSel = null; save(); $("#overlay").innerHTML = ""; render(); return; }
    if (kind === "skip") {
      const r = E.endDay(S); save(); render();
      if (r.raid) raidResultOverlay(r.raid); else toast("Streak broken");
      return;
    }
    const days = kind === "week" ? 7 : 1;
    let gained = 0, done = 0, drop = 0, pods = 0, raid = null, raids = 0;
    for (let i = 0; i < days; i++) {
      const r = E.review(S, Math.max(0, 150 - S.today));
      gained += r.gained; done += r.done.length; drop += r.drop; pods += r.pods;
      const e = E.endDay(S);
      if (e.raid) { raid = e.raid; raids += 1; pods += e.raid.pod ? 1 : 0; }
    }
    render(); floatGains(gained - drop); save();
    const msg = days === 1 ? `Day finished: +${fmt(gained)} credits${done ? `, ${done} build${done > 1 ? "s" : ""} done` : ""}` : `A week of study: +${fmt(gained)} credits, ${done} builds finished${raids ? `, ${raids} raid${raids > 1 ? "s" : ""} repelled` : ""}`;
    toast(msg + (pods ? `. +${pods} recruit pod${pods > 1 ? "s" : ""}` : ""));
    if (raid && days === 1) raidResultOverlay(raid);
  }

  // ---- the finale: taking the Galactic Core
  // A full-screen sequence (about 12 s, click to skip): the galaxy turns, your whole
  // fleet converges on the Core, a flash, then the imperial title and your record.
  const CONTACT_EMAIL = "paaaankiaddon@gmail.com";
  // awards for the end of the campaign, from your record
  function awards() {
    const w = S.wonAt || { day: S.day, cards: S.cards, bestStreak: S.bestStreak };
    const best = Math.max(w.bestStreak || 0, S.bestStreak || 0), crew = Object.keys(S.crew).length, raids = S.raidsBlocked || 0;
    const list = [["Imperator", "Conquered all " + E.PLANETS.length + " worlds"]];
    list.push(w.day <= 100 ? ["Swift Conquest", `Won in ${w.day} days`] : w.day <= 150 ? ["Steady Conquest", `Won in ${w.day} days`] : ["Patient Conquest", `Won in ${w.day} days`]);
    if (best >= 60) list.push(["Iron Discipline", `${best}-day streak`]); else if (best >= 30) list.push(["Unbroken Will", `${best}-day streak`]); else if (best >= 7) list.push(["Devoted", `${best}-day streak`]);
    if (raids >= 20) list.push(["Shield of the Empire", `${raids} raids repelled`]); else if (raids >= 5) list.push(["Defender", `${raids} raids repelled`]);
    if (crew >= E.CREW.length) list.push(["Full Muster", "Every crew member recruited"]); else if (crew >= 16) list.push(["Grand Recruiter", `${crew} crew recruited`]);
    if (w.cards >= 20000) list.push(["Scholar Supreme", `${fmt(w.cards)} cards`]); else if (w.cards >= 10000) list.push(["Scholar", `${fmt(w.cards)} cards`]);
    return list;
  }
  function awardText() {
    const w = S.wonAt || { day: S.day, cards: S.cards };
    return `Per Aspera ad Astra: galaxy conquered\nImperator ${S.commander ? S.commander.name : ""}\n` +
      `Days: ${w.day}. Cards reviewed: ${fmt(w.cards)}. Crew: ${Object.keys(S.crew).length}/${E.CREW.length}. Raids repelled: ${S.raidsBlocked || 0}. Best streak: ${Math.max(S.bestStreak || 0, (S.wonAt || {}).bestStreak || 0)} days.\n` +
      `Awards: ${awards().map(([n]) => n).join(", ")}`;
  }
  function finaleOverlay() {
    const W = 1600, H = 1000, cx = W / 2, cy = H / 2;
    let stars = "", r = 97;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < 900; i++) {   // a spiral galaxy, drawn once
      const arm = i % 3, t = rnd(), a = arm * 2.094 + t * 5.6 + (rnd() - .5) * .5, d = 30 + t * 620;
      const x = cx + d * Math.cos(a), y = cy + d * Math.sin(a) * .62, s = 2.2 - t * 1.6;
      stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(2)}" opacity="${(.9 - t * .6).toFixed(2)}"/>`;
    }
    let fleet = "";
    for (let i = 0; i < 26; i++) {   // ships streak in from every side
      const a = i / 26 * Math.PI * 2 + rnd() * .2, d = 900 + rnd() * 300;
      const sx = Math.cos(a) * d, sy = Math.sin(a) * d * .7, rot = a * 180 / Math.PI + 180;
      fleet += `<g class="fin-ship" style="--sx:${sx.toFixed(0)}px;--sy:${sy.toFixed(0)}px;animation-delay:${(1.2 + rnd() * 1.6).toFixed(2)}s">` +
        `<g transform="rotate(${rot.toFixed(0)})"><path d="M-14,0 L10,-3 L16,0 L10,3 Z" fill="#c8ffdc"/><path d="M-14,0 L-40,-1.2 L-40,1.2 Z" fill="#7dffb0" opacity=".6"/></g></g>`;
    }
    const days = S.wonAt ? S.wonAt.day : S.day, cards = S.wonAt ? S.wonAt.cards : S.cards;
    const crew = Object.keys(S.crew).length, name = S.commander ? S.commander.name : "Commander";
    const stats = [["Days", fmt(days)], ["Cards reviewed", fmt(cards)], ["Worlds", `${S.captured.length} / ${E.PLANETS.length}`],
      ["Crew", `${crew} / ${E.CREW.length}`], ["Raids repelled", fmt(S.raidsBlocked || 0)], ["Fleet power", fmt(E.power(S))]];
    const el = document.createElement("div");
    el.className = "finale";
    el.innerHTML = `
      <svg class="fin-sky" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><radialGradient id="finCore"><stop offset="0" stop-color="#ffffff"/><stop offset=".18" stop-color="#d2ffe0"/><stop offset=".5" stop-color="#3be37c" stop-opacity=".35"/><stop offset="1" stop-color="#3be37c" stop-opacity="0"/></radialGradient></defs>
        <g class="fin-spin" style="transform-origin:${cx}px ${cy}px"><g fill="#9dffc4">${stars}</g></g>
        <circle class="fin-core" cx="${cx}" cy="${cy}" r="170" fill="url(#finCore)"/>
        <g transform="translate(${cx} ${cy})">${fleet}</g>
        <g transform="translate(${cx} ${cy})" fill="none" stroke="#d2ffe0">
          <circle class="fin-ring" r="60" stroke-width="3"/><circle class="fin-ring r2" r="60" stroke-width="2"/><circle class="fin-ring r3" r="60" stroke-width="1"/>
        </g>
      </svg>
      <div class="fin-flash"></div>
      <div class="fin-card">
        <div class="fin-kicker">&gt; core secured_</div>
        <div class="fin-cameo">${portrait(Object.assign({}, cmdLook(), { rarity: "legendary", laurel: true }), null, 120)}</div>
        <h1 class="fin-title">Imperium Galacticum</h1>
        <div class="fin-name">Imperator ${esc(name)}</div>
        <div class="fin-motto">Per aspera ad astra</div>
        <dl class="fin-stats">${stats.map(([k, v], i) => `<div style="animation-delay:${(8.4 + i * .25).toFixed(2)}s"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
        <p class="fin-line">Congratulations. From one workshop on Earth to the heart of the galaxy, every world answers to you.</p>
        <div class="fin-awards">${awards().map(([n, why], i) => `<div class="award" style="animation-delay:${(10.4 + i * .2).toFixed(2)}s"><span class="medal">${ICON.laurel}</span><b>${n}</b><small>${esc(why)}</small></div>`).join("")}</div>
        <div class="fin-contact">Finished? Tell the maker: <a href="mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("I conquered the galaxy")}&body=${encodeURIComponent(awardText())}" data-mail="1">${CONTACT_EMAIL}</a></div>
        <div class="fin-actions"><button class="btn" data-mailto="1">Email my awards</button><button class="btn grey" data-copyaward="1">Copy summary</button><button class="btn grey" data-finend="1">Continue your reign</button></div>
      </div>
      <button class="fin-skip" data-finskip="1">Skip</button>`;
    document.body.appendChild(el);
    if (window.AUDIO) AUDIO.fanfare();
    document.body.classList.add("still");
    const end = () => { el.classList.add("done"); };
    el._timer = setTimeout(end, 12500);
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-finskip]")) { clearTimeout(el._timer); el.classList.add("skip"); end(); }
      if (e.target.closest("[data-mailto]") || e.target.closest("[data-mail]")) {
        e.preventDefault();
        const url = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("I conquered the galaxy")}&body=${encodeURIComponent(awardText())}`;
        if (ANKI) send("paaa:open:" + url); else location.href = url;
      }
      if (e.target.closest("[data-copyaward]")) {
        const txt = awardText();
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Summary copied"), () => { if (ANKI) send("paaa:copy:" + txt); toast("Summary copied"); });
      }
      if (e.target.closest("[data-finend]")) { el.classList.add("out"); setTimeout(() => { el.remove(); applyStill(); }, 600); }
      e.stopPropagation();
    });
  }

  function doAttack() {
    const target = E.nextTarget(S);
    const res = E.attack(S);
    if (!res.ok) { fail(res.why); return; }
    sfx("attack");
    // ships fly from the last world you held to the target
    const prev = E.PLANETS[E.PLANETS.indexOf(target) - 1];
    const [x1, y1] = GPOS[prev.id], [x2, y2] = GPOS[target.id], fx = $("#fx");
    if (fx) {
      for (let i = 0; i < 5; i++) {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.innerHTML = shipArt(0, 0, .45, "cruiser");
        g.style.offsetPath = `path("M${x1},${y1 + (i - 2) * 6} L${x2},${y2 + (i - 2) * 4}")`;
        g.style.offsetRotate = "auto";
        g.style.animationDelay = i * 0.08 + "s";
        g.setAttribute("class", "fly");
        fx.appendChild(g);
      }
      const boom = document.createElementNS("http://www.w3.org/2000/svg", "g");
      boom.innerHTML = `<circle class="pulse" cx="${x2}" cy="${y2}" r="20" fill="${A().gold}" style="animation-delay:1.3s;animation-iteration-count:2;opacity:0"/>`;
      fx.appendChild(boom);
    }
    save();
    if (S.won) { setTimeout(() => { render(); finaleOverlay(); }, 900); return; }
    setTimeout(() => {
      render();
      const lost = Object.entries(res.lost).filter(([, n]) => n).map(([k, n]) => `${n} ${E.SHIPS[k].name}${n > 1 ? "s" : ""}`).join(", ") || "no ships";
      const won = S.won;
      $("#overlay").innerHTML = `<div class="overlay"><div class="modal">
        <h2>${won ? "The galaxy is yours!" : esc(target.name) + " captured!"}</h2>
        <p>${won ? `From one workshop on Earth to the heart of the galaxy in ${S.day} days and ${fmt(S.cards)} cards.` : `The ${esc(target.holder)} surrender. A new colony is yours to build.`}</p>
        <div class="loot"><span>+${Math.round(target.bonus * 100)}% income there</span><span class="bad">Lost: ${lost}</span></div>
        <button class="btn" data-visit="${res.ci}">${won ? "Visit the throne world" : "Visit your new colony"}</button>
      </div></div>`;
    }, 1600);
  }

  // ------------------------------------------------------------------ events
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-proto],[data-col],[data-galaxy],[data-build],[data-upgrade],[data-ship],[data-attack],[data-close],[data-visit],[data-crew],[data-crewsel],[data-assign],[data-openpod],[data-dismiss],[data-make],[data-mkcmd],[data-settings],[data-guide],[data-reset],[data-gjump],[data-testmode],[data-fx],[data-menus],[data-recentre],[data-full],[data-mini],[data-drop],[data-rk],[data-demolish],[data-music],[data-sound],[data-finale],[data-opt],.bld,.tile,.gnode");
    if (!t) return;
    const d = t.dataset;
    if (!ui.menus && t.matches(".bld,.tile,.gnode,[data-crew],[data-openpod]")) setMenus(true);   // picking something brings the menus back
    const quiet = d.rk || d.demolish === "2" || d.build || d.upgrade || d.ship || d.attack || d.openpod || d.assign !== undefined || d.mkcmd || d.reset || d.sound || d.proto;
    if (!quiet) sfx(d.close || d.dismiss ? "close" : d.guide ? "data" : (d.col !== undefined || d.galaxy || d.crew || d.settings) ? "open" : t.matches(".bld,.tile,.gnode") ? "select" : "click");
    if (d.opt) {
      ankiOpts[d.opt] = !ankiOpts[d.opt];
      send(`paaa:opt:${d.opt}:${ankiOpts[d.opt] ? 1 : 0}`);
      return settingsOverlay(false);
    }
    if (d.finale) return finaleOverlay();
    if (d.music) { S.music = !S.music; if (window.AUDIO) AUDIO.setMusic(S.music); save(); return settingsOverlay(false); }
    if (d.sound) { S.sound = !S.sound; if (window.AUDIO) AUDIO.setSound(S.sound); save(); sfx("click"); return settingsOverlay(false); }
    if (d.menus) return setMenus(!ui.menus);
    if (d.full) return toggleFull();
    if (d.mini) return pycmd("paaa:win:min");
    if (d.recentre) return recentre();
    if (d.settings) return settingsOverlay(false);
    if (d.guide) return guideOverlay();
    if (d.fx) {
      setFx({ auto: "light", light: "full", full: "auto" }[S.fx || "auto"]); save();
      return settingsOverlay(false);
    }
    if (d.testmode && DEV) {
      testMode = !testMode; send("paaa:testmode:" + (testMode ? 1 : 0)); showTestBar();
      toast(testMode ? "Test mode on: controls at the bottom left" : "Test mode off");
      return settingsOverlay(false);
    }
    if (d.gjump !== undefined) { e.preventDefault(); const el = $("#g" + d.gjump); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (d.reset === "1") return settingsOverlay(true);
    if (d.reset === "2") { S = E.newState(); if (ANKI) S.ankiDay = null; ui.ci = 0; ui.sel = null; ui.tile = null; ui.view = "colony"; ui.crewSel = null; save(); $("#overlay").innerHTML = ""; render(); return; }
    if (d.make) {
      ui.make.name = ($("#cmdName") || {}).value || ui.make.name;
      ui.make[d.make] = d.make === "field" ? d.val : +d.val;
      // update only the preview and the selected swatch (rebuilding the window is slow and flickers)
      document.querySelectorAll(`[data-make="${d.make}"]`).forEach((b) => b.classList.toggle("on", b.dataset.val === String(d.val)));
      const pv = $(".modal.make .preview"); if (pv) pv.innerHTML = portrait(cmdLook(), null, 168);
      return;
    }
    if (d.mkcmd) sfx("complete");
    if (d.mkcmd) {
      const name = (($("#cmdName") || {}).value || "").trim() || "Commander";
      S.commander = { name, style: ui.make.style, field: ui.make.field };
      save(); $("#overlay").innerHTML = ""; render();
      return setTimeout(openPodOverlay, 400);
    }
    if (d.openpod) return openPodOverlay();
    if (d.dismiss) { $("#overlay").innerHTML = ""; return render(); }
    if (d.crewsel) { $("#overlay").innerHTML = ""; ui.view = "crew"; ui.crewSel = d.crewsel; return render(); }
    if (d.crew) { ui.view = "crew"; return render(); }
    if (d.assign !== undefined) {
      const r = E.assignCrew(S, +d.ci, +d.bi, d.assign || null);
      if (!r.ok) return fail(r.why);
      sfx("select");
      save(); render();
      return toast(d.assign ? `${E.crewDef(d.assign).name} on duty` : "Off duty");
    }
    if (d.proto) return proto(d.proto);
    if (d.col !== undefined) { ui.view = "colony"; ui.ci = +d.col; ui.sel = null; ui.tile = null; return render(); }
    if (d.galaxy) { ui.view = "galaxy"; ui.sel = null; ui.tile = null; return render(); }
    if (d.drop === "ready") { ui.ready = !ui.ready; return render(); }
    if (d.drop === "allbuild") { ui.allBuild = !ui.allBuild; return render(); }
    if (d.demolish === "1") { ui.demolish = ui.sel; return render(); }
    if (d.demolish === "0") { ui.demolish = null; return render(); }
    if (d.demolish === "2") {
      const name = E.BUILDINGS[S.colonies[ui.ci].buildings[ui.sel].type].name;
      const r = E.demolish(S, ui.ci, ui.sel);
      ui.demolish = null;
      if (!r.ok) return fail(r.why);
      sfx("close");
      ui.sel = null; save(); render(); floatGains(r.refund);
      return toast(`${name} demolished: +${fmt(r.refund)} credits`);
    }
    if (d.rk) {
      // started from the Ready now pop-up; it stays open and refreshes
      let r, msg;
      if (d.rk === "build") { r = E.build(S, +d.ci, d.type); msg = () => `${E.BUILDINGS[d.type].name}: ${E.BUILDINGS[d.type].cards[0]} cards to build`; }
      else if (d.rk === "upgrade") { r = E.upgrade(S, +d.ci, +d.bi); msg = () => `Upgrade: ${S.colonies[+d.ci].buildings[+d.bi].job.total} cards to build`; }
      else { r = E.buyShip(S, d.rship, 1); msg = () => `+1 ${E.SHIPS[d.rship].name}`; }
      if (!r.ok) return fail(r.why);
      sfx(d.rk === "ship" ? "ship" : "build");
      save(); render();
      return toast(msg());
    }
    if (d.build) {
      const r = E.build(S, ui.ci, d.build, ui.tile);
      if (!r.ok) return fail(r.why);
      sfx("build");
      const col = S.colonies[ui.ci];
      ui.sel = col.buildings.length - 1; ui.tile = null; save(); render();
      return toast(`${E.BUILDINGS[d.build].name}: ${E.BUILDINGS[d.build].cards[0]} cards to build`);
    }
    if (d.upgrade) {
      const r = E.upgrade(S, ui.ci, ui.sel);
      if (!r.ok) return fail(r.why);
      sfx("build");
      save(); render();
      const b = S.colonies[ui.ci].buildings[ui.sel];
      return toast(`Upgrade: ${b.job.total} cards to build`);
    }
    if (d.ship) {
      const r = E.buyShip(S, d.ship, +d.n);
      if (!r.ok) return fail(r.why);
      sfx("ship");
      save(); render();
      return toast(`+${r.n} ${E.SHIPS[d.ship].name}${r.n > 1 ? "s" : ""}`);
    }
    if (d.attack) return doAttack();
    if (d.close) { ui.sel = null; if (ui.view === "crew") ui.view = "colony"; return render(); }
    if (d.visit !== undefined) { $("#overlay").innerHTML = ""; ui.view = "colony"; ui.ci = +d.visit; ui.sel = null; return render(); }
    if (t.classList.contains("bld")) { ui.view = "colony"; ui.sel = +d.b; ui.tile = null; ui.demolish = null; return render(); }
    if (t.classList.contains("tile")) {
      const [q, r] = d.tile.split(",").map(Number);
      const col = S.colonies[ui.ci];
      if (d.open === "1" && E.tileFree(col, q, r)) { ui.view = "colony"; ui.tile = [q, r]; ui.sel = null; render(); }
      else if (d.open !== "1") toast("Upgrade the Command Centre for more land");
      return;
    }
    if (t.classList.contains("gnode")) {
      const id = d.planet, ci = S.colonies.findIndex((c) => c.planet === id);
      if (ci >= 0) { ui.view = "colony"; ui.ci = ci; ui.sel = null; render(); }
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.key === "h" || e.key === "H") && !e.target.closest("input,textarea") && S.commander) return setMenus(!ui.menus);
    if (e.key === "F11") { e.preventDefault(); return toggleFull(); }
    if (e.key === "Escape" && ui.full) { toggleFull(); return; }
    if (e.key === "Escape" && ui.ready) { ui.ready = false; render(); return; }
    if (e.key === "Escape" && S.commander) { ui.sel = null; ui.tile = null; $("#overlay").innerHTML = ""; render(); }
  });

  document.addEventListener("input", (e) => {
    if (e.target.matches && e.target.matches("[data-bright]")) {
      const v = e.target.value;
      if (!setBright.raf) setBright.raf = requestAnimationFrame(() => { setBright.raf = 0; setBright(v, true); });
    }
  });
  document.addEventListener("change", (e) => { if (e.target.matches && e.target.matches("[data-bright]")) save(); });
  setBright(S.bright || 1.15, false);
  if (window.AUDIO) { AUDIO.setSound(S.sound !== false); AUDIO.setMusic(S.music !== false); }
  showTestBar();
  setMenus(true);
  setFx(S.fx || "auto");
  render();
  if (ANKI) sync(BOOT.today, BOOT.counts || {});
})();
