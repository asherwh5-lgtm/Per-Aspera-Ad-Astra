/* Galactic Tycoon prototype — drawing and interface. Rules live in econ.js. */
(function () {
  "use strict";
  const E = window.ECON;
  const KEY = "paaa-tycoon-v1";
  let S = load() || E.newState();
  const ui = { view: "colony", ci: 0, sel: null, tile: null, crewSel: null, make: { name: "", suit: "#f3ede2", skin: 1, style: 0, hair: 0 } };

  // saves from the earlier version of the prototype get the new fields filled in
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (!s || !s.colonies) return null;
      const fresh = E.newState();
      Object.keys(fresh).forEach((k) => { if (!(k in s)) s[k] = fresh[k]; });
      return s;
    } catch (e) { return null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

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

  // ------------------------------------------------------------------ planet themes
  const THEMES = {
    earth:    { sky: ["#8ec5ff", "#ffe9d6"], top: ["#a3cf7f", "#97c473"], side: "#8a6a4a", deco: "tree", space: false, obj: null },
    luna:     { sky: ["#03040c", "#1b1f3a"], top: ["#c3c6cf", "#b3b7c1"], side: "#6f7280", deco: "crater", space: true, obj: "earth" },
    mars:     { sky: ["#d98a6a", "#ffe2c6"], top: ["#d66a3e", "#c95f35"], side: "#7d3219", deco: "rock", space: false, obj: "phobos" },
    ceres:    { sky: ["#070915", "#26203d"], top: ["#958b9b", "#887e8e"], side: "#4a4452", deco: "crystal", space: true, obj: "belt" },
    europa:   { sky: ["#06122a", "#24406a"], top: ["#eef7ff", "#ddeefa"], side: "#8fb4d4", deco: "ice", space: true, obj: "jupiter" },
    titan:    { sky: ["#c97a22", "#f5c76b"], top: ["#cfa354", "#c29647"], side: "#7a5a24", deco: "lake", space: false, obj: "saturn" },
    pluto:    { sky: ["#0f0b1c", "#3a2c4a"], top: ["#f4e0d0", "#ead3c1"], side: "#a08070", deco: "ice", space: true, obj: "charon" },
    proxima:  { sky: ["#2a0a20", "#c2456a"], top: ["#8549bd", "#773fab"], side: "#3e1d5c", deco: "alien", space: false, obj: "redsun" },
    barnard:  { sky: ["#140303", "#5a1414"], top: ["#94352a", "#852e24"], side: "#45130e", deco: "rock", space: true, obj: "redsun" },
    sirius:   { sky: ["#0a1736", "#6fa8ff"], top: ["#e2f4ff", "#cfe9fb"], side: "#6d8fc0", deco: "crystal", space: false, obj: "whitesun" },
    tauceti:  { sky: ["#5ab8d8", "#fdebd3"], top: ["#ecd8a0", "#e2cb8d"], side: "#9a8250", deco: "palm", space: false, obj: "sun" },
    trappist: { sky: ["#0c3333", "#55c9a6"], top: ["#45bb80", "#3bab73"], side: "#1f5c3d", deco: "fern", space: false, obj: "planets" },
    core:     { sky: ["#14052a", "#8a3cc9"], top: ["#3a2766", "#32205a"], side: "#140a2a", deco: "obelisk", space: true, obj: "core" }
  };

  // ------------------------------------------------------------------ isometric primitives
  const TW = 96, TH = 48, D = 46;
  const P = (q, r) => [(q - r) * TW / 2, (q + r - (E.GRID - 1)) * TH / 2];
  const pts = (a) => a.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");

  function box(x, y, s, h, c, lift) {
    lift = lift || 0;
    const hx = s * TW / 2, hy = s * TH / 2, b = y - lift, t = b - h;
    return `<polygon points="${pts([[x, t - hy], [x + hx, t], [x, t + hy], [x - hx, t]])}" fill="${shade(c, .18)}"/>` +
      `<polygon points="${pts([[x - hx, t], [x, t + hy], [x, b + hy], [x - hx, b]])}" fill="${shade(c, -.08)}"/>` +
      `<polygon points="${pts([[x, t + hy], [x + hx, t], [x + hx, b], [x, b + hy]])}" fill="${shade(c, -.28)}"/>`;
  }
  // a small window on a box face: side "l" or "r", u across (0..1), v up (0..1)
  function win(x, y, s, h, lift, side, u, v, w, hh, col) {
    const hx = s * TW / 2, hy = s * TH / 2, b = y - (lift || 0);
    const at = side === "l" ? (uu, vv) => [x - hx + uu * hx, b + uu * hy - vv * h] : (uu, vv) => [x + uu * hx, b + hy - uu * hy - vv * h];
    return `<polygon points="${pts([at(u, v), at(u + w, v), at(u + w, v + hh), at(u, v + hh)])}" fill="${col}"/>`;
  }
  function cyl(x, y, rx, h, c, lift) {
    lift = lift || 0;
    const ry = rx * .5, b = y - lift, t = b - h;
    return `<path d="M${x - rx},${t} L${x - rx},${b} A${rx},${ry} 0 0 0 ${x},${b + ry} L${x},${t + ry} A${rx},${ry} 0 0 1 ${x - rx},${t} Z" fill="${shade(c, -.06)}"/>` +
      `<path d="M${x},${t + ry} L${x},${b + ry} A${rx},${ry} 0 0 0 ${x + rx},${b} L${x + rx},${t} A${rx},${ry} 0 0 1 ${x},${t + ry} Z" fill="${shade(c, -.26)}"/>` +
      `<ellipse cx="${x}" cy="${t}" rx="${rx}" ry="${ry}" fill="${shade(c, .2)}"/>`;
  }
  function dome(x, y, rx, lift, c, op, cls) {
    const b = y - lift;
    return `<g class="${cls || ""}"><path d="M${x - rx},${b} A${rx},${rx * .95} 0 0 1 ${x + rx},${b} A${rx},${rx * .5} 0 0 1 ${x - rx},${b} Z" fill="${c}" opacity="${op || 1}"/>` +
      `<path d="M${x - rx * .55},${b - rx * .45} A${rx * .7},${rx * .7} 0 0 1 ${x - rx * .05},${b - rx * .85}" stroke="#fff" stroke-width="3" fill="none" opacity=".55" stroke-linecap="round"/></g>`;
  }

  // ------------------------------------------------------------------ building art
  // Neo-Roman, high tech: white marble, gold trim, soft cyan energy.
  const MARBLE3 = ["#fbf7ef", "#e6dfd1", "#c6bba7"], STONE3 = ["#e6ddcc", "#cbbfa9", "#a99c85"], GOLD3 = ["#f6dc8c", "#d9b25b", "#a5802f"];
  const GOLD = "#d9b25b", GOLD_DK = "#9c7a2e", GLOW = "#6fe3ff", PURP = "#5b2b84", CRIM = "#8e2a3a";
  const ART_DEFS = `<defs>
    <linearGradient id="gGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e3a0"/><stop offset=".55" stop-color="#d9b25b"/><stop offset="1" stop-color="#9c7a2e"/></linearGradient>
    <radialGradient id="gDome" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff3c8"/><stop offset=".45" stop-color="#e2bd64"/><stop offset="1" stop-color="#8f6d25"/></radialGradient>
    <radialGradient id="gGlass" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#effdff" stop-opacity=".95"/><stop offset=".6" stop-color="#8fe3f2" stop-opacity=".6"/><stop offset="1" stop-color="#3aa7c9" stop-opacity=".6"/></radialGradient>
    <radialGradient id="gGlow"><stop offset="0" stop-color="#e3fdff" stop-opacity=".95"/><stop offset=".4" stop-color="#6fe3ff" stop-opacity=".5"/><stop offset="1" stop-color="#6fe3ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="gGoldGlow"><stop offset="0" stop-color="#fff4c4" stop-opacity=".95"/><stop offset=".45" stop-color="#ffd76a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
    <linearGradient id="gBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6fe3ff" stop-opacity=".75"/><stop offset="1" stop-color="#6fe3ff" stop-opacity="0"/></linearGradient>
  </defs>`;

  // a box with explicit top/left/right colours and an optional gold rim
  function box3(x, y, s, h, cols, lift, rim) {
    lift = lift || 0;
    const hx = s * TW / 2, hy = s * TH / 2, b = y - lift, t = b - h;
    let o = `<polygon points="${pts([[x, t - hy], [x + hx, t], [x, t + hy], [x - hx, t]])}" fill="${cols[0]}"/>` +
      `<polygon points="${pts([[x - hx, t], [x, t + hy], [x, b + hy], [x - hx, b]])}" fill="${cols[1]}"/>` +
      `<polygon points="${pts([[x, t + hy], [x + hx, t], [x + hx, b], [x, b + hy]])}" fill="${cols[2]}"/>`;
    if (rim) o += `<polyline points="${pts([[x - hx, t], [x, t + hy], [x + hx, t]])}" fill="none" stroke="${rim}" stroke-width="1.6"/>`;
    return o;
  }
  function cyl3(x, y, rx, h, cols, lift, rim) {
    lift = lift || 0;
    const ry = rx * .5, b = y - lift, t = b - h;
    return `<path d="M${x - rx},${t} L${x - rx},${b} A${rx},${ry} 0 0 0 ${x},${b + ry} L${x},${t + ry} A${rx},${ry} 0 0 1 ${x - rx},${t} Z" fill="${cols[1]}"/>` +
      `<path d="M${x},${t + ry} L${x},${b + ry} A${rx},${ry} 0 0 0 ${x + rx},${b} L${x + rx},${t} A${rx},${ry} 0 0 1 ${x},${t + ry} Z" fill="${cols[2]}"/>` +
      `<ellipse cx="${x}" cy="${t}" rx="${rx}" ry="${ry}" fill="${cols[0]}"${rim ? ` stroke="${rim}" stroke-width="1.6"` : ""}/>`;
  }
  // a fluted marble column with a gold capital, standing at (cx, by)
  function column(cx, by, h, w) {
    w = w || 5;
    return `<rect x="${cx - w / 2 - 1}" y="${by - 2}" width="${w + 2}" height="2.5" fill="#d3c9b6"/>` +
      `<rect x="${cx - w / 2}" y="${by - h}" width="${w / 2}" height="${h - 1}" fill="#fbf7ef"/><rect x="${cx}" y="${by - h}" width="${w / 2}" height="${h - 1}" fill="#d9d0bf"/>` +
      `<rect x="${cx - w / 2 - 1.5}" y="${by - h - 2.5}" width="${w + 3}" height="3" fill="${GOLD}"/>`;
  }
  function goldDome(x, y, rx, lift, glass) {
    const b = y - lift, h = rx * .95;
    let o = `<path d="M${x - rx},${b} A${rx},${h} 0 0 1 ${x + rx},${b} A${rx},${rx * .45} 0 0 1 ${x - rx},${b} Z" fill="url(#${glass ? "gGlass" : "gDome"})"/>`;
    o += `<path d="M${x},${b - h} L${x},${b + rx * .45} M${x - rx * .55},${b - h * .8} Q${x - rx * .7},${b} ${x - rx * .5},${b + rx * .38} M${x + rx * .55},${b - h * .8} Q${x + rx * .7},${b} ${x + rx * .5},${b + rx * .38}" stroke="${glass ? GOLD : GOLD_DK}" stroke-width="1.1" fill="none" opacity=".8"/>`;
    o += `<ellipse cx="${x}" cy="${b}" rx="${rx}" ry="${rx * .45}" fill="none" stroke="${GOLD}" stroke-width="1.6"/>`;
    return o + `<circle cx="${x}" cy="${b - h - 2}" r="2.2" fill="${GOLD}"/>`;
  }
  const glowDot = (x, y, r, gold) => `<circle class="glow" cx="${x}" cy="${y}" r="${r}" fill="url(#${gold ? "gGoldGlow" : "gGlow"})"/>`;
  const shadow = (x, y, s) => `<ellipse cx="${x}" cy="${y + 5}" rx="${s * TW / 2}" ry="${s * TH / 2}" fill="#1a1030" opacity=".16"/>`;

  const ART = {
    // Forum: stepped podium, columned hall with a pediment, rotunda, gold dome
    hq(x, y, L) {
      let s = shadow(x, y, .9) + box3(x, y, .9, 5, STONE3) + box3(x, y, .8, 4, MARBLE3, 5, GOLD);
      s += `<polyline points="${pts([[x - .8 * TW / 2, y - 9], [x, y - 9 + .8 * TH / 2], [x + .8 * TW / 2, y - 9]])}" fill="none" stroke="${GLOW}" stroke-width="1" opacity=".7"/>`;
      const hh = 18 + 4 * L, s2 = .52, hx = s2 * TW / 2, hy = s2 * TH / 2, base = y - 9;
      s += box3(x, y, s2, hh, MARBLE3, 9, GOLD);
      // windows of light on the right face
      for (let i = 0; i < 2; i++) s += win(x, y, s2, hh, 9, "r", .22 + i * .38, .3, .14, .45, "#bff3ff");
      // portico on the left face: columns + pediment
      const n = L >= 3 ? 5 : 4, a = [x - hx - 6, base + 3], b2 = [x - 6, base + hy + 3], colH = hh + 2;
      const cols = [];
      for (let i = 0; i < n; i++) { const f = .1 + i * (.8 / (n - 1)); cols.push([a[0] + (b2[0] - a[0]) * f, a[1] + (b2[1] - a[1]) * f]); }
      cols.forEach(([cx, cy]) => { s += column(cx, cy, colH); });
      const t0 = [cols[0][0] - 4, cols[0][1] - colH - 3], t1 = [cols[n - 1][0] + 4, cols[n - 1][1] - colH - 3];
      s += `<polygon points="${pts([t0, t1, [t1[0], t1[1] - 4], [t0[0], t0[1] - 4]])}" fill="${GOLD}"/>`;
      s += `<polygon points="${pts([[t0[0], t0[1] - 4], [t1[0], t1[1] - 4], [(t0[0] + t1[0]) / 2, (t0[1] + t1[1]) / 2 - 18]])}" fill="#fbf7ef" stroke="${GOLD}" stroke-width="1.5"/>`;
      s += `<circle cx="${(t0[0] + t1[0]) / 2}" cy="${(t0[1] + t1[1]) / 2 - 10}" r="2.6" fill="${GOLD}"/>`;
      if (L >= 3) {   // colonnade along the right face too
        const c0 = [x + 4, base + hy + 4], c1 = [x + hx + 4, base + 4];
        for (let i = 0; i < 3; i++) { const f = .2 + i * .3; s += column(c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, colH - 2, 4.5); }
      }
      const roof = 9 + hh;
      if (L >= 2) {
        const rh = 8 + 2 * L;
        s += cyl3(x + 4, y - 4, 15, rh, MARBLE3, roof, GOLD);
        for (let i = -2; i <= 2; i++) s += `<line x1="${x + 4 + i * 5.5}" y1="${y - 4 - roof - rh + 3 + Math.abs(i)}" x2="${x + 4 + i * 5.5}" y2="${y - 4 - roof + 5 - Math.abs(i)}" stroke="#cfc4ae" stroke-width="1.2"/>`;
        s += goldDome(x + 4, y - 4, 16, roof + rh);
        if (L >= 4) s += `<g class="hover"><ellipse cx="${x + 4}" cy="${y - 4 - roof - rh - 22}" rx="30" ry="8" fill="none" stroke="${GOLD}" stroke-width="2.5"/><ellipse cx="${x + 4}" cy="${y - 4 - roof - rh - 22}" rx="25" ry="6" fill="none" stroke="${GLOW}" stroke-width="1" opacity=".8"/></g>`;
        if (L >= 5) s += `<polygon points="${pts([[x + 1, y - 4 - roof - rh - 15], [x + 7, y - 4 - roof - rh - 15], [x + 4, y - 4 - roof - rh - 58]])}" fill="url(#gGold)"/>` + glowDot(x + 4, y - 4 - roof - rh - 60, 8);
      } else s += goldDome(x + 2, y - 2, 11, roof);
      // purple banners with the empire's gold sun
      s += `<polygon points="${pts([[x + hx * .45, y - 9 + hy * .55 - hh * .9], [x + hx * .62, y - 9 + hy * .38 - hh * .9], [x + hx * .62, y - 9 + hy * .38 - hh * .3], [x + hx * .45, y - 9 + hy * .55 - hh * .25]])}" fill="${PURP}"/>` +
        `<circle cx="${x + hx * .535}" cy="${y - 9 + hy * .46 - hh * .62}" r="1.8" fill="${GOLD}"/>`;
      return s;
    },
    // Aurarium: a marble arch over a glowing gold crystal, mined by an energy beam
    mine(x, y, L) {
      let s = shadow(x, y, .82) + box3(x, y, .82, 6, STONE3, 0, GOLD);
      const ph = 28 + 5 * L, top = y - 6 - ph;
      const pillar = L >= 5 ? GOLD3 : MARBLE3;
      s += box3(x - 24, y - 2, .13, ph, pillar, 6) + box3(x + 24, y - 2, .13, ph, pillar, 6);
      s += `<path d="M${x - 27},${top + 2} Q${x},${top - 26} ${x + 27},${top + 2}" fill="none" stroke="${L >= 5 ? GOLD : "#f4efe5"}" stroke-width="7" stroke-linecap="round"/>` +
        `<path d="M${x - 24},${top + 1} Q${x},${top - 21} ${x + 24},${top + 1}" fill="none" stroke="${GOLD}" stroke-width="1.4"/>`;
      const ch = 16 + 3 * L, cy = y - 8;
      s += glowDot(x, cy - ch * .5, 12 + 2 * L, true);
      s += `<polygon points="${pts([[x - 9, cy], [x - 3, cy - ch], [x + 2, cy - ch - 4], [x, cy + 2]])}" fill="#f8e3a0"/><polygon points="${pts([[x + 2, cy - ch - 4], [x + 9, cy], [x, cy + 2]])}" fill="#c99a3a"/>`;
      if (L >= 2) s += `<polygon points="${pts([[x - 16, cy + 2], [x - 13, cy - ch * .5], [x - 9, cy + 1]])}" fill="#f2d27a"/>`;
      if (L >= 3) s += `<polygon points="${pts([[x + 10, cy + 1], [x + 14, cy - ch * .6], [x + 17, cy + 3]])}" fill="#e6bf5a"/>`;
      s += `<polygon class="glow" points="${pts([[x - 2, top - 8], [x + 2, top - 8], [x + 4, cy - ch - 6], [x - 4, cy - ch - 6]])}" fill="${GLOW}" opacity=".55"/>`;
      s += `<g class="bob"><ellipse cx="${x}" cy="${top - 9}" rx="7" ry="3" fill="none" stroke="${GLOW}" stroke-width="2"/></g>`;
      if (L >= 4) s += `<g transform="translate(${x} ${cy - ch * .5})"><g class="spin"><circle cx="20" cy="0" r="2" fill="${GOLD}"/><circle cx="-20" cy="0" r="1.6" fill="${GOLD}"/></g></g>`;
      return s;
    },
    // Observatory: a round temple of columns under a glass dome, armillary sphere above
    lab(x, y, L) {
      let s = shadow(x, y, .78) + cyl3(x, y, 34, 5, STONE3, 0, GOLD);
      const R = 24, ry = R * .5, h = 20 + 2 * L, b = y - 5, n = 8;
      const colsAt = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + R * Math.cos(a), b + ry * Math.sin(a), Math.sin(a)]; });
      colsAt.filter((c) => c[2] < 0).forEach(([cx, cy]) => { s += column(cx, cy, h, 4.5); });
      s += `<ellipse class="glow" cx="${x}" cy="${b - h * .45}" rx="${R * .55}" ry="${h * .4}" fill="url(#gGlow)"/>`;
      colsAt.filter((c) => c[2] >= 0).forEach(([cx, cy]) => { s += column(cx, cy, h, 4.5); });
      s += `<ellipse cx="${x}" cy="${b - h - 2}" rx="${R + 5}" ry="${ry + 3}" fill="#f4efe5" stroke="${GOLD}" stroke-width="1.6"/>`;
      s += goldDome(x, y, R + 2, 5 + h + 2, true);
      if (L >= 2) {
        const ay = b - h - R - 22;
        s += `<line x1="${x}" y1="${b - h - R - 2}" x2="${x}" y2="${ay + 12}" stroke="${GOLD}" stroke-width="1.5"/>`;
        s += `<g transform="translate(${x} ${ay})"><circle r="11" fill="none" stroke="${GOLD}" stroke-width="1.6"/><g class="spin" style="animation-duration:9s"><ellipse rx="11" ry="4" fill="none" stroke="${GOLD}" stroke-width="1.4"/><ellipse rx="4" ry="11" fill="none" stroke="${GOLD}" stroke-width="1.2" opacity=".8"/></g>${L >= 4 ? `<ellipse rx="16" ry="5" fill="none" stroke="${GLOW}" stroke-width="1" transform="rotate(-20)"/>` : ""}<circle r="3" fill="${GLOW}"/></g>`;
      }
      return s;
    },
    // Navalia: a marble slipway under a gold gantry arch, with a trireme-style starship
    yard(x, y, L) {
      let s = shadow(x, y, .95) + box3(x, y, .94, 5, STONE3, 0, GOLD);
      s += `<line x1="${x - 34}" y1="${y - 5 - 4}" x2="${x + 30}" y2="${y - 5 + 13}" stroke="${GLOW}" stroke-width="1.5" opacity=".7"/>`;
      const gh = 38 + 5 * L;
      s += box3(x - 32, y - 8, .11, gh, MARBLE3, 5) + box3(x + 30, y - 10, .11, gh - 4, MARBLE3, 5);
      s += `<path d="M${x - 33},${y - 13 - gh} Q${x - 2},${y - 40 - gh} ${x + 30},${y - 15 - gh + 4}" fill="none" stroke="${GOLD}" stroke-width="4"/>`;
      s += `<line x1="${x - 2}" y1="${y - 33 - gh}" x2="${x - 2}" y2="${y - 22}" stroke="${GOLD_DK}" stroke-width="1" opacity=".6"/>`;
      s += shipArt(x + 2, y - 16, .55 + .1 * L, L >= 5 ? "dread" : L >= 3 ? "cruiser" : "frigate");
      return s;
    },
    // Aquilarium: a round landing court with a gold eagle on a column and hovering drones
    drones(x, y, L) {
      let s = shadow(x, y, .74) + cyl3(x, y, 30, 7, MARBLE3, 0, GOLD);
      s += `<ellipse cx="${x}" cy="${y - 7}" rx="20" ry="10" fill="none" stroke="${GLOW}" stroke-width="1.2" opacity=".7"/>`;
      s += column(x, y - 7, 18, 5);
      s += `<g transform="translate(${x} ${y - 28})"><path d="M0,-2 Q-6,-9 -15,-6 Q-9,-3 -4,1 Z M0,-2 Q6,-9 15,-6 Q9,-3 4,1 Z" fill="url(#gGold)"/><circle cx="0" cy="-3" r="2.4" fill="${GOLD}"/></g>`;
      const n = E.BUILDINGS.drones.builders[Math.max(0, L - 1)] + 1;
      for (let i = 0; i < n; i++) {
        const dx = x - 26 + i * 26, dy = y - 50 - (i % 2) * 10;
        s += `<g class="hover" style="animation-delay:${i * .5}s"><path d="M${dx},${dy} Q${dx - 6},${dy - 6} ${dx - 12},${dy - 3} Q${dx - 6},${dy} ${dx},${dy + 2} Q${dx + 6},${dy} ${dx + 12},${dy - 3} Q${dx + 6},${dy - 6} ${dx},${dy} Z" fill="#f4efe5" stroke="${GOLD}" stroke-width="1"/><circle cx="${dx}" cy="${dy}" r="2" fill="${GLOW}"/></g>`;
      }
      return s;
    },
    // Hortus: cypress garden and fountain under a gold-ribbed glass dome
    garden(x, y, L) {
      let s = shadow(x, y, .76) + cyl3(x, y, 32, 5, MARBLE3, 0, GOLD);
      s += `<ellipse cx="${x}" cy="${y - 5}" rx="27" ry="13" fill="#7cc46a"/>`;
      const spots = [[-14, -3], [12, -6], [-4, -9], [18, 3], [-20, 4], [6, 6]];
      for (let i = 0; i < Math.min(spots.length, 2 + L * 2); i++) {
        const [tx, ty] = spots[i], hh = 18 + (i % 2) * 5;
        s += `<ellipse cx="${x + tx}" cy="${y - 5 + ty - hh / 2}" rx="4" ry="${hh / 2}" fill="#2f6b4a"/><ellipse cx="${x + tx - 1.2}" cy="${y - 5 + ty - hh / 2 - 2}" rx="1.6" ry="${hh / 2 - 3}" fill="#4f8f5f"/>`;
      }
      s += cyl3(x + 2, y + 4, 5, 3, MARBLE3, 4) + `<path d="M${x - 2},${y - 4} Q${x + 2},${y - 14} ${x + 6},${y - 4}" fill="none" stroke="${GLOW}" stroke-width="1.6" opacity=".85"/>`;
      if (L >= 2) s += `<circle cx="${x + 8}" cy="${y - 1}" r="1.8" fill="#b36bd6"/><circle cx="${x - 10}" cy="${y + 1}" r="1.8" fill="#b36bd6"/><circle cx="${x + 20}" cy="${y - 3}" r="1.6" fill="#f2d27a"/>`;
      s += `<path d="M${x - 31},${y - 5} A31,34 0 0 1 ${x + 31},${y - 5}" fill="url(#gGlass)" opacity=".35"/>` +
        `<path d="M${x - 31},${y - 5} A31,34 0 0 1 ${x + 31},${y - 5} M${x},${y - 39} L${x},${y - 5} M${x - 18},${y - 32} Q${x - 22},${y - 15} ${x - 18},${y - 2} M${x + 18},${y - 32} Q${x + 22},${y - 15} ${x + 18},${y - 2}" fill="none" stroke="${GOLD}" stroke-width="1.2" opacity=".85"/>`;
      return s;
    }
  };

  // Trireme-style starship pointing right. enemy = red raider colours.
  function shipArt(x, y, sc, kind, enemy) {
    const k = kind || "frigate";
    const len = { frigate: 46, cruiser: 60, dread: 78 }[k] * sc, h = len * .17;
    const hull = enemy ? "#5a1d27" : "#f6f1e6", belly = enemy ? "#3a1118" : "#d4c9b4", trim = enemy ? "#b4553a" : GOLD, glow = enemy ? "#ff8a5a" : GLOW, sail = enemy ? "#1d1a24" : PURP;
    let s = `<g>`;
    s += `<ellipse class="glow" cx="${x - len * .56}" cy="${y - h * .1}" rx="${len * .1}" ry="${h * .55}" fill="${glow}" opacity=".8"/>`;
    if (k !== "frigate") {
      const mx = x - len * .02;
      s += `<line x1="${mx}" y1="${y - h}" x2="${mx}" y2="${y - h * 4.2}" stroke="${trim}" stroke-width="${1.2 * sc + .4}"/>`;
      s += `<path d="M${mx - len * .16},${y - h * 3.9} L${mx + len * .16},${y - h * 3.9} L${mx + len * .2},${y - h * 1.5} L${mx - len * .2},${y - h * 1.5} Z" fill="${sail}" stroke="${trim}" stroke-width=".8"/>`;
      s += `<circle cx="${mx}" cy="${y - h * 2.7}" r="${h * .55}" fill="none" stroke="${trim}" stroke-width="${.9 * sc + .3}"/>`;
      if (k === "dread") s += `<path d="M${mx - len * .38},${y - h * 3.1} L${mx - len * .22},${y - h * 3.1} L${mx - len * .2},${y - h * 1.5} L${mx - len * .4},${y - h * 1.5} Z" fill="${sail}" stroke="${trim}" stroke-width=".8"/>`;
    }
    s += `<path d="M${x - len * .5},${y - h} L${x + len * .32},${y - h} Q${x + len * .5},${y - h * .6} ${x + len * .52},${y + h * .1} L${x + len * .3},${y + h * .65} Q${x - len * .1},${y + h * 1.05} ${x - len * .44},${y + h * .45} Q${x - len * .56},${y - h * .2} ${x - len * .5},${y - h} Z" fill="${hull}"/>`;
    s += `<path d="M${x - len * .46},${y + h * .1} Q${x - len * .1},${y + h * .5} ${x + len * .45},${y + h * .1} L${x + len * .3},${y + h * .65} Q${x - len * .1},${y + h * 1.05} ${x - len * .44},${y + h * .45} Z" fill="${belly}"/>`;
    s += `<line x1="${x - len * .46}" y1="${y - h * .5}" x2="${x + len * .38}" y2="${y - h * .5}" stroke="${trim}" stroke-width="${1.6 * sc + .4}"/>`;
    s += `<polygon points="${pts([[x + len * .44, y - h * .35], [x + len * .64, y + h * .05], [x + len * .44, y + h * .4]])}" fill="${trim}"/>`;
    s += `<path d="M${x - len * .5},${y - h} Q${x - len * .64},${y - h * 1.9} ${x - len * .46},${y - h * 2.2}" fill="none" stroke="${trim}" stroke-width="${1.6 * sc + .4}" stroke-linecap="round"/>`;
    for (let i = 0; i < 5; i++) { const ox = x - len * .3 + i * len * .14; s += `<line x1="${ox}" y1="${y + h * .55}" x2="${ox - len * .07}" y2="${y + h * 1.5}" stroke="${glow}" stroke-width="${.9 * sc + .3}" opacity=".85"/>`; }
    for (let i = 0; i < 3; i++) s += `<circle cx="${x - len * .2 + i * len * .18}" cy="${y - h * .1}" r="${h * .13}" fill="${glow}" opacity=".9"/>`;
    return s + `</g>`;
  }

  function scaffold(x, y, h, job) {
    const frac = 1 - job.left / job.total;
    let s = `<g stroke="#d9b25b" stroke-width="1.8" fill="none" opacity=".9">`;
    [-1, 1].forEach((sd) => { s += `<line x1="${x + sd * 34}" y1="${y + 2}" x2="${x + sd * 34}" y2="${y - h - 6}"/>`; });
    s += `<line x1="${x}" y1="${y + 20}" x2="${x}" y2="${y - h + 10}"/>`;
    for (let k = 0; k < 3; k++) {
      const yy = y - k * (h / 3);
      s += `<line x1="${x - 34}" y1="${yy}" x2="${x}" y2="${yy + 18}"/><line x1="${x}" y1="${yy + 18}" x2="${x + 34}" y2="${yy}"/>`;
    }
    s += `</g>`;
    const py = y - h - 34;
    s += `<g><rect x="${x - 42}" y="${py - 12}" width="84" height="24" rx="12" fill="#2a2150" stroke="#d9b25b" stroke-width="1.6"/>` +
      `<rect x="${x - 38}" y="${py - 8}" width="${76 * frac}" height="16" rx="8" fill="#6fe3ff" opacity=".85"/>` +
      `<text x="${x}" y="${py + 5}" text-anchor="middle" font-family="Cinzel, serif" font-weight="700" font-size="12" fill="#fff" stroke="#2a2150" stroke-width="3" paint-order="stroke">${Math.max(0, Math.ceil(job.left))} cards</text></g>`;
    return s;
  }

  function foundation(x, y) { return shadow(x, y, .8) + box3(x, y, .78, 5, STONE3, 0, GOLD); }

  // ------------------------------------------------------------------ sky & scenery
  function starfield(seed, n, x0, y0, w, h, col) {
    let s = "", r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < n; i++) s += `<circle cx="${(x0 + rnd() * w).toFixed(0)}" cy="${(y0 + rnd() * h).toFixed(0)}" r="${(rnd() * 1.3 + .3).toFixed(1)}" fill="${col || "#fff"}" opacity="${(rnd() * .6 + .2).toFixed(2)}"/>`;
    return s;
  }
  function skyObject(kind) {
    const X = 190, Y = -215;
    switch (kind) {
      case "earth": return `<circle cx="${X}" cy="${Y}" r="46" fill="#3d8be0"/><path d="M${X - 30},${Y - 10} q20,-25 40,-5 q10,20 -15,25 q-20,5 -25,-20 Z" fill="#5fbf5a"/><circle cx="${X}" cy="${Y}" r="46" fill="none" stroke="#bfe3ff" stroke-width="4" opacity=".5"/>`;
      case "phobos": return `<circle cx="${X}" cy="${Y}" r="16" fill="#b08b70"/><circle cx="${X - 120}" cy="${Y + 40}" r="9" fill="#a07a60"/>`;
      case "belt": return starfield(4, 40, X - 200, Y - 30, 400, 60, "#c8b8a8");
      case "jupiter": return `<circle cx="${X}" cy="${Y + 10}" r="90" fill="#e2b98a"/><rect x="${X - 90}" y="${Y - 20}" width="180" height="14" fill="#b07c4f" opacity=".7"/><rect x="${X - 90}" y="${Y + 20}" width="180" height="18" fill="#c99566" opacity=".7"/><ellipse cx="${X + 30}" cy="${Y + 30}" rx="18" ry="10" fill="#c0503a"/>`;
      case "saturn": return `<ellipse cx="${X}" cy="${Y}" rx="110" ry="22" fill="none" stroke="#f3dca8" stroke-width="10" opacity=".8"/><circle cx="${X}" cy="${Y}" r="52" fill="#f0d49a"/><path d="M${X - 110},${Y} A110,22 0 0 0 ${X + 110},${Y}" fill="none" stroke="#f3dca8" stroke-width="10"/>`;
      case "charon": return `<circle cx="${X}" cy="${Y}" r="26" fill="#a99a9a"/>`;
      case "redsun": return `<circle cx="${X}" cy="${Y}" r="70" fill="#ff5a3a" opacity=".25"/><circle cx="${X}" cy="${Y}" r="44" fill="#ff7a4a"/>`;
      case "whitesun": return `<circle cx="${X}" cy="${Y}" r="80" fill="#fff" opacity=".2"/><circle cx="${X}" cy="${Y}" r="34" fill="#fff"/><circle cx="${X + 70}" cy="${Y + 30}" r="8" fill="#dfe8ff"/>`;
      case "sun": return `<circle cx="${X}" cy="${Y}" r="64" fill="#fff6c8" opacity=".5"/><circle cx="${X}" cy="${Y}" r="36" fill="#fff3a8"/>`;
      case "planets": return `<circle cx="${X}" cy="${Y}" r="34" fill="#7fd0b0"/><circle cx="${X - 100}" cy="${Y + 20}" r="18" fill="#c7a0e0"/><circle cx="${X - 160}" cy="${Y - 20}" r="10" fill="#f0b090"/>`;
      case "core": {
        let s = `<circle cx="${X}" cy="${Y + 20}" r="120" fill="#ffd27a" opacity=".12"/><circle cx="${X}" cy="${Y + 20}" r="50" fill="#ffe6a8" opacity=".6"/>`;
        let r2 = 3;
        for (let i = 0; i < 160; i++) { r2 = (r2 * 16807) % 2147483647; const t = i / 160, a = (i % 2) * Math.PI + t * 5; s += `<circle cx="${X + (20 + t * 140) * Math.cos(a)}" cy="${Y + 20 + (20 + t * 140) * Math.sin(a) * .35}" r="${1.6 - t}" fill="#fff1c1" opacity="${1 - t * .7}"/>`; }
        return s;
      }
    }
    return "";
  }
  // Sparse scenery on uncleared land. Only some tiles get anything, to keep it calm.
  function deco(kind, x, y, seed) {
    if (seed % 3 !== 0) return "";
    if (seed % 7 === 0) {   // an old marble column, fallen or standing
      return `<rect x="${x - 3}" y="${y - 16}" width="6" height="15" fill="#efe8da"/><rect x="${x}" y="${y - 16}" width="3" height="15" fill="#d6ccb9"/><rect x="${x - 4.5}" y="${y - 18}" width="9" height="3" fill="${GOLD}" opacity=".85"/>` +
        `<rect x="${x + 6}" y="${y - 3}" width="12" height="4" rx="2" fill="#e2dacb" transform="rotate(-18 ${x + 6} ${y})"/>`;
    }
    const v = seed % 2;
    switch (kind) {
      case "tree": return v ? `<ellipse cx="${x}" cy="${y - 13}" rx="4.5" ry="13" fill="#2f6b4a"/><ellipse cx="${x - 1.3}" cy="${y - 15}" rx="1.8" ry="10" fill="#4f8f5f"/>`
        : `<rect x="${x - 1.5}" y="${y - 9}" width="3" height="9" fill="#7a6650"/><ellipse cx="${x}" cy="${y - 13}" rx="9" ry="6.5" fill="#8fa77a"/><ellipse cx="${x - 3}" cy="${y - 15}" rx="4" ry="3" fill="#a9bf92"/>`;
      case "crater": return `<ellipse cx="${x}" cy="${y}" rx="${13 + v * 4}" ry="${6 + v * 2}" fill="#9fa3ad"/><ellipse cx="${x}" cy="${y + 1}" rx="${10 + v * 4}" ry="${4 + v * 2}" fill="#b4b8c1"/>`;
      case "rock": return `<polygon points="${pts([[x - 11, y], [x - 4, y - 11 - v * 3], [x + 5, y - 8], [x + 11, y]])}" fill="${shade("#8a3b22", .1)}"/><polygon points="${pts([[x + 5, y - 8], [x + 11, y], [x, y + 2]])}" fill="#6b2a17"/>`;
      case "crystal": return `<polygon points="${pts([[x - 5, y], [x - 1, y - 20 - v * 4], [x + 3, y]])}" fill="#c7a8ff"/><polygon points="${pts([[x + 2, y], [x + 7, y - 12], [x + 10, y]])}" fill="#e3d2ff"/>`;
      case "ice": return `<polygon points="${pts([[x - 8, y], [x - 3, y - 18 - v * 3], [x + 2, y]])}" fill="#ffffff"/><polygon points="${pts([[x + 1, y], [x + 6, y - 11], [x + 9, y]])}" fill="#d6ebfa"/>`;
      case "lake": return `<ellipse cx="${x}" cy="${y}" rx="${18 + v * 3}" ry="${8 + v}" fill="#3f4f70" opacity=".8"/>`;
      case "alien": return `<path d="M${x},${y} q-4,-14 2,-24" stroke="#e58ad9" stroke-width="2.5" fill="none"/><circle class="glow" cx="${x + 2}" cy="${y - 26}" r="4" fill="#ffc2f1"/>`;
      case "palm": return `<path d="M${x},${y} q3,-15 -2,-26" stroke="#8a6a3a" stroke-width="2.5" fill="none"/><path d="M${x - 2},${y - 26} q-12,-2 -15,7 M${x - 2},${y - 26} q12,-4 15,5" stroke="#3d8b57" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
      case "fern": return `<path d="M${x},${y} q-8,-12 -3,-26 M${x},${y} q8,-12 5,-24" stroke="#2c8c5e" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      case "obelisk": return `<polygon points="${pts([[x - 4, y], [x - 2.5, y - 26], [x, y - 31], [x + 2.5, y - 26], [x + 4, y]])}" fill="url(#gGold)"/>`;
    }
    return "";
  }

  // ------------------------------------------------------------------ colony view
  const ART_H = { hq: (L) => 60 + 12 * L, mine: (L) => 40 + 6 * L, lab: (L) => 40 + 3 * L, yard: (L) => 50 + 6 * L, drones: () => 46, garden: () => 40 };

  function colonySVG() {
    const col = S.colonies[ui.ci], pl = E.planet(col.planet), th = THEMES[pl.theme];
    const open = E.openTiles(col), openSet = new Set(open.map(([q, r]) => q + "," + r));
    let s = `<svg viewBox="-400 -292 900 572" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Your colony on ${esc(pl.name)}">`;
    s += `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.sky[0]}"/><stop offset="1" stop-color="${th.sky[1]}"/></linearGradient></defs>` + ART_DEFS;
    s += `<rect x="-800" y="-700" width="2000" height="1600" fill="url(#sky)"/>`;
    if (th.space) s += starfield(11, 150, -600, -500, 1400, 700);
    else s += `<ellipse cx="-260" cy="-230" rx="70" ry="16" fill="#fff" opacity=".35"/><ellipse cx="200" cy="-260" rx="90" ry="18" fill="#fff" opacity=".3"/>`;
    s += skyObject(th.obj);

    // floating island: a marble-rimmed plateau over a tapered rock keel with a levitation core
    const N = E.GRID - 1;
    const right = [P(N, 0)[0] + TW / 2, P(N, 0)[1]], bottom = [P(N, N)[0], P(N, N)[1] + TH / 2], left = [P(0, N)[0] - TW / 2, P(0, N)[1]];
    const RIM = 9;
    
    // keel
    const tip = [bottom[0] + 4, bottom[1] + D + 62];
    s += `<polygon points="${pts([[left[0], left[1] + D], [bottom[0], bottom[1] + D], tip])}" fill="${shade(th.side, -.18)}"/>`;
    s += `<polygon points="${pts([[bottom[0], bottom[1] + D], [right[0], right[1] + D], tip])}" fill="${shade(th.side, -.42)}"/>`;
    s += `<polyline points="${pts([[left[0] * .5, left[1] + D + 30], [bottom[0], bottom[1] + D + 42], [right[0] * .5, right[1] + D + 30]])}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/>`;
    s += `<g class="glow"><circle cx="${tip[0]}" cy="${tip[1] + 6}" r="26" fill="url(#gGlow)"/></g>` +
      `<ellipse cx="${tip[0]}" cy="${tip[1] + 6}" rx="18" ry="5.5" fill="none" stroke="${GOLD}" stroke-width="1.8"/><circle cx="${tip[0]}" cy="${tip[1] + 6}" r="4" fill="#e9fdff"/>`;
    // cliff faces
    s += `<polygon points="${pts([left, bottom, [bottom[0], bottom[1] + D], [left[0], left[1] + D]])}" fill="${th.side}"/>`;
    s += `<polygon points="${pts([bottom, right, [right[0], right[1] + D], [bottom[0], bottom[1] + D]])}" fill="${shade(th.side, -.25)}"/>`;
    s += `<polyline points="${pts([[left[0], left[1] + D * .62], [bottom[0], bottom[1] + D * .62], [right[0], right[1] + D * .62]])}" fill="none" stroke="#000" stroke-opacity=".1" stroke-width="2"/>`;
    // marble rim with a gold band
    s += `<polygon points="${pts([left, bottom, [bottom[0], bottom[1] + RIM], [left[0], left[1] + RIM]])}" fill="#e6dfd1"/>`;
    s += `<polygon points="${pts([bottom, right, [right[0], right[1] + RIM], [bottom[0], bottom[1] + RIM]])}" fill="#c6bba7"/>`;
    s += `<polyline points="${pts([[left[0], left[1] + RIM], [bottom[0], bottom[1] + RIM], [right[0], right[1] + RIM]])}" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
    s += `<polyline points="${pts([[left[0], left[1] + RIM + 4], [bottom[0], bottom[1] + RIM + 4], [right[0], right[1] + RIM + 4]])}" fill="none" stroke="${GLOW}" stroke-width="1" opacity=".55"/>`;

    // tiles
    const order = [];
    for (let q = 0; q <= N; q++) for (let r = 0; r <= N; r++) order.push([q, r]);
    order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    order.forEach(([q, r]) => {
      const [x, y] = P(q, r), isOpen = openSet.has(q + "," + r) || (q === N / 2 && r === N / 2);
      const c = th.top[(q + r) % 2], pave = mix(["#f3ede2", "#e9e1d2"][(q + r) % 2], th.top[0], .1);
      const dia = pts([[x, y - TH / 2], [x + TW / 2, y], [x, y + TH / 2], [x - TW / 2, y]]);
      const free = isOpen && E.tileFree(col, q, r);
      const sel = ui.tile && ui.tile[0] === q && ui.tile[1] === r;
      s += `<g class="tile" data-tile="${q},${r}" data-open="${isOpen ? 1 : 0}">` +
        `<polygon points="${dia}" fill="${isOpen ? pave : c}" stroke="${isOpen ? "#d3c8b3" : shade(c, -.1)}" stroke-width="1"/>` +
        `<polygon class="hl" points="${dia}" fill="#fff" opacity="0" style="${sel ? "opacity:.35" : ""}" fill-opacity=".35" stroke="#fff" stroke-width="2"/>`;
      if (!isOpen) s += deco(th.deco, x, y + 4, q * 7 + r * 3);
      else if (free) s += `<text x="${x}" y="${y + 5}" text-anchor="middle" font-family="Cinzel, serif" font-size="16" font-weight="700" fill="#b4995a" opacity="${sel ? .95 : .5}">+</text>`;
      s += `</g>`;
    });

    // buildings, back to front
    const bl = col.buildings.map((b, i) => ({ b, i })).sort((a, b) => (a.b.tile[0] + a.b.tile[1]) - (b.b.tile[0] + b.b.tile[1]));
    bl.forEach(({ b, i }) => {
      const [x, y] = P(b.tile[0], b.tile[1]);
      const L = Math.max(b.level, 1);
      s += `<g class="bld" data-b="${i}">`;
      s += b.level === 0 ? foundation(x, y) : ART[b.type](x, y, b.level);
      if (b.job) s += scaffold(x, y, ART_H[b.type](L) * (b.level === 0 ? .5 : .8), b.job);
      if (b.damaged) {
        const hh = ART_H[b.type](L) * .7;
        s += `<g opacity=".85"><circle class="hover" cx="${x - 8}" cy="${y - hh}" r="12" fill="#6b6f7a"/><circle class="hover" style="animation-delay:.5s" cx="${x + 8}" cy="${y - hh - 14}" r="9" fill="#878b96"/><circle class="hover" style="animation-delay:1s" cx="${x}" cy="${y - hh - 28}" r="7" fill="#a0a4ae"/></g>` +
          `<g><rect x="${x - 46}" y="${y - hh - 58}" width="92" height="24" rx="12" fill="#3a0e12" stroke="#ff6b5a" stroke-width="2"/><text x="${x}" y="${y - hh - 41}" text-anchor="middle" font-family="Cinzel, serif" font-weight="700" font-size="12" fill="#fff">\u{1F527} ${Math.ceil(b.damaged.left)} cards</text></g>`;
      }
      const cid = E.crewAt(S, ui.ci, i);
      if (cid) s += `<g class="bob" pointer-events="none" style="animation-duration:2.4s">${chibi(x + 30, y + 16, crewLook(E.crewDef(cid)), .9)}</g>`;
      if (ui.sel === i) s += `<g class="arrow"><polygon points="${pts([[x - 10, y - ART_H[b.type](L) - 34], [x + 10, y - ART_H[b.type](L) - 34], [x, y - ART_H[b.type](L) - 20]])}" fill="#ffd23f" stroke="#7a4a00" stroke-width="2"/></g>`;
      s += `</g>`;
    });

    // you, walking your rounds
    if (S.commander) {
      s += `<g pointer-events="none">${chibi(0, 0, cmdLook(), 1.15)}<polygon points="-5,-54 5,-54 0,-47" fill="#ffd23f"/><animateMotion dur="22s" repeatCount="indefinite" path="M0,52 L84,8 L0,-38 L-84,8 Z"/></g>`;
    }
    // raiders and your shield
    if (S.raid) {
      const frac = Math.min(1, S.raid.charge / S.raid.need);
      s += `<path pointer-events="none" d="M-300,40 A300,250 0 0 1 300,40 A300,90 0 0 1 -300,40 Z" fill="#7fe6ff" opacity="${(.04 + .12 * frac).toFixed(2)}" stroke="#bff6ff" stroke-width="${1 + 2 * frac}" stroke-opacity="${(.2 + .6 * frac).toFixed(2)}"/>`;
      for (let i = 0; i < 3; i++) s += `<g class="hover" pointer-events="none" style="animation-delay:${i * .6}s"><g transform="translate(${-300 + i * 44} ${10 + (i % 2) * 30}) scale(-1 1)">${shipArt(0, 0, .9, "cruiser", true)}</g></g>`;
    }
    // your fleet circling the island
    const shown = Math.min(3, S.fleet.frigate + S.fleet.cruiser + S.fleet.dread);
    if (shown) {
      s += `<g transform="translate(0 -20) scale(1 .42)" pointer-events="none" opacity=".9">`;
      for (let i = 0; i < shown; i++) {
        const kind = i < S.fleet.dread ? "dread" : i < S.fleet.dread + S.fleet.cruiser ? "cruiser" : "frigate";
        s += `<g class="orbiter" style="animation-duration:${18 + i * 2}s;animation-delay:-${i * 3.1}s"><g transform="translate(${290 + (i % 3) * 16} 0) scale(1 2.4)">${shipArt(0, 0, .38, kind)}</g></g>`;
      }
      s += `</g>`;
    }
    s += `<g id="fx"></g></svg>`;
    return s;
  }

  // ------------------------------------------------------------------ galaxy view
  const GPOS = {
    earth: [-330, 40], luna: [-292, -12], mars: [-240, 70], ceres: [-190, -30], europa: [-140, 60], titan: [-90, -40], pluto: [-30, 40],
    proxima: [70, -70], barnard: [150, 50], sirius: [230, -90], tauceti: [300, 40], trappist: [370, -60], core: [470, 20]
  };
  function galaxySVG() {
    const next = E.nextTarget(S);
    let s = `<svg viewBox="-450 -300 1320 600" preserveAspectRatio="xMinYMid meet" role="img" aria-label="Galaxy map">`;
    s += `<defs><radialGradient id="neb" cx=".5" cy=".5"><stop offset="0" stop-color="#5a2fd0" stop-opacity=".55"/><stop offset="1" stop-color="#0a1028" stop-opacity="0"/></radialGradient></defs>`;
    s += `<rect x="-900" y="-700" width="2200" height="1600" fill="#0e0a20"/>` + starfield(7, 260, -700, -500, 1600, 1000);
    [160, 320, 480, 640, 800].forEach((r) => { s += `<circle cx="-380" cy="40" r="${r}" fill="none" stroke="#d9b25b" stroke-opacity=".1" stroke-width="1"/>`; });
    for (let a = 0; a < 12; a++) { const ang = a * Math.PI / 6; s += `<line x1="-380" y1="40" x2="${-380 + 900 * Math.cos(ang)}" y2="${40 + 900 * Math.sin(ang)}" stroke="#d9b25b" stroke-opacity=".05"/>`; }
    s += `<ellipse cx="300" cy="0" rx="460" ry="190" fill="url(#neb)"/><ellipse cx="-280" cy="20" rx="170" ry="120" fill="url(#neb)" opacity=".6"/>`;
    let r2 = 5;
    for (let i = 0; i < 260; i++) { r2 = (r2 * 16807) % 2147483647; const t = i / 260, a = (i % 2) * Math.PI + t * 6; s += `<circle cx="${470 + (14 + t * 200) * Math.cos(a)}" cy="${20 + (14 + t * 200) * Math.sin(a) * .4}" r="${(1.8 - t * 1.2).toFixed(2)}" fill="#ffe6b0" opacity="${(.9 - t * .6).toFixed(2)}"/>`; }
    s += `<circle cx="-380" cy="40" r="26" fill="#ffd23f" opacity=".3"/><circle cx="-380" cy="40" r="14" fill="#fff3a8"/><text x="-380" y="80" text-anchor="middle" font-family="Cinzel, serif" font-size="13" fill="#ffe7a0">Sol</text>`;
    // path
    for (let i = 1; i < E.PLANETS.length; i++) {
      const a = GPOS[E.PLANETS[i - 1].id], b = GPOS[E.PLANETS[i].id], owned = S.captured.includes(E.PLANETS[i].id);
      const isNext = next && next.id === E.PLANETS[i].id;
      s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${owned ? "#d9b25b" : isNext ? "#f3ede2" : "#3b3466"}" stroke-width="${owned ? 3 : 2}" stroke-dasharray="${owned ? "0" : "6 6"}" opacity="${owned || isNext ? .9 : .6}"/>`;
    }
    E.PLANETS.forEach((p) => {
      const [x, y] = GPOS[p.id], th = THEMES[p.theme], owned = S.captured.includes(p.id), isNext = next && next.id === p.id;
      const r = p.id === "core" ? 26 : p.id === "earth" ? 15 : 12;
      s += `<g class="gnode" data-planet="${p.id}" style="cursor:${owned || isNext ? "pointer" : "default"}">`;
      if (isNext) s += `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 6}" fill="none" stroke="#fff" stroke-width="2"/>`;
      if (owned) s += `<circle cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#d9b25b" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r + 9}" fill="none" stroke="#d9b25b" stroke-opacity=".35" stroke-width="1"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${owned || isNext ? th.top[0] : shade(th.top[0], -.55)}"/><circle cx="${x - r * .3}" cy="${y - r * .3}" r="${r * .35}" fill="#fff" opacity="${owned || isNext ? .35 : .08}"/>`;
      if (owned) s += `<line x1="${x}" y1="${y - r}" x2="${x}" y2="${y - r - 18}" stroke="#ddd" stroke-width="2"/><polygon points="${pts([[x, y - r - 18], [x + 13, y - r - 18], [x + 13, y - r - 7], [x + 6.5, y - r - 10], [x, y - r - 7]])}" fill="#5b2b84" stroke="#d9b25b" stroke-width="1"/>`;
      if (isNext) s += `<g transform="translate(${x} ${y - r - 22})"><rect x="-40" y="-13" width="80" height="22" rx="4" fill="#8e2a3a" stroke="#d9b25b" stroke-width="1.5"/><text y="3" text-anchor="middle" font-family="Cinzel, serif" font-weight="700" font-size="12" fill="#fff">\u{1F6E1} ${fmt(p.def)}</text></g>`;
      if (!owned && !isNext) s += `<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Cinzel, serif" font-size="12" font-weight="700" fill="#8b96c8">?</text>`;
      s += `<text x="${x}" y="${y + r + 16}" text-anchor="middle" font-family="Cinzel, serif" font-size="12" font-weight="600" fill="${owned ? "#f6dc8c" : "#f3ede2"}">${owned || isNext ? esc(p.name) : ""}</text></g>`;
    });
    s += `<g id="fx"></g></svg>`;
    return s;
  }

  // ------------------------------------------------------------------ icons
  const ICON = {
    coin: `<svg viewBox="0 0 34 34"><defs><radialGradient id="aur" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff2bf"/><stop offset=".5" stop-color="#e2bd64"/><stop offset="1" stop-color="#9c7a2e"/></radialGradient></defs><circle cx="17" cy="18" r="13.5" fill="#7a5c1e"/><circle cx="17" cy="16.5" r="13.5" fill="url(#aur)"/><circle cx="17" cy="16.5" r="10" fill="none" stroke="#9c7a2e" stroke-width="1"/><path d="M10.5,20 Q9,14 12,10 M23.5,20 Q25,14 22,10" stroke="#9c7a2e" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-dasharray="2 1.6"/><text x="17" y="20.5" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="11" fill="#7a5c1e">A</text></svg>`,
    fleet: `<svg viewBox="0 0 34 34"><polygon points="4,22 30,15 10,8 6,13" fill="#eef2fb"/><polygon points="4,22 30,15 12,26" fill="#b9c3da"/><circle cx="17" cy="15" r="2.6" fill="#5ec8ff"/><ellipse cx="3" cy="17" rx="3" ry="2.4" fill="#7fe6ff"/></svg>`,
    drone: `<svg viewBox="0 0 34 34"><ellipse cx="17" cy="20" rx="10" ry="5" fill="#e8edf7"/><ellipse cx="17" cy="18" rx="5" ry="2.5" fill="#5ee6ff"/><line x1="3" y1="13" x2="13" y2="13" stroke="#c9d1e3" stroke-width="3"/><line x1="21" y1="13" x2="31" y2="13" stroke="#c9d1e3" stroke-width="3"/></svg>`,
    card: `<svg viewBox="0 0 34 34"><rect x="7" y="6" width="18" height="24" rx="3" fill="#6fa8ff" transform="rotate(-10 16 18)"/><rect x="10" y="5" width="18" height="24" rx="3" fill="#fff"/><path d="M14 13 h10 M14 17 h10 M14 21 h6" stroke="#6fa8ff" stroke-width="2"/></svg>`,
    flame: `<svg viewBox="0 0 34 34"><path d="M17 4 C22 11 27 14 27 21 a10 10 0 0 1 -20 0 C7 15 12 13 13 8 C15 12 17 12 17 4 Z" fill="#ff8a3a"/><path d="M17 15 C20 19 22 20 22 23 a5 5 0 0 1 -10 0 C12 20 15 19 17 15 Z" fill="#ffd23f"/></svg>`
  };
  const coinSmall = () => ICON.coin.replace("<svg ", '<svg width="18" height="18" ');
  const priceHTML = (n) => `<span class="price">${coinSmall()}${fmt(n)}</span>`;
  function planetIcon(id) {
    const th = THEMES[E.planet(id).theme];
    return `<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11" fill="${th.top[0]}"/><circle cx="9" cy="9" r="4" fill="#fff" opacity=".35"/><circle cx="13" cy="13" r="11" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="2"/></svg>`;
  }
  function buildingThumb(type, L, h) {
    const hh = h || 120;
    return `<svg viewBox="-56 -${hh} 112 ${hh + 30}">${ART_DEFS}<ellipse cx="0" cy="8" rx="50" ry="18" fill="#000" opacity=".15"/>${ART[type](0, 0, L)}</svg>`;
  }


  // ------------------------------------------------------------------ people
  const SKINS = ["#f5d0b5", "#e0ac8a", "#c68a62", "#8d5a3b", "#5c3a24"];
  const HAIRS = ["#2b1d14", "#6b4226", "#c9a15a", "#d9d9d9", "#a33b2a", "#1f2a44"];
  const SUITS = ["#f3ede2", "#5b2b84", "#2f4fb0", "#1f6b5a"];
  function hashStr(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; }
  function crewLook(c) {
    const h = hashStr(c.id);
    return { skin: h % SKINS.length, hair: (h >> 3) % HAIRS.length, style: c.role === "pilot" ? 3 : (h >> 5) % 3, suit: E.ROLES[c.role].color, rarity: c.rarity };
  }
  const cmdLook = () => Object.assign({ cape: true }, S.commander || { suit: ui.make.suit, skin: ui.make.skin, style: ui.make.style, hair: ui.make.hair });

  function hairSVG(style, col, cx, cy, r) {
    switch (style) {
      case 0: return `<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy} Q${cx + r * .3},${cy - r * .55} ${cx - r},${cy} Z" fill="${col}"/>`;
      case 1: return `<path d="M${cx - r - 1},${cy + r * .9} L${cx - r - 1},${cy} A${r + 1},${r + 1} 0 0 1 ${cx + r + 1},${cy} L${cx + r + 1},${cy + r * .9} L${cx + r * .6},${cy + r * .9} L${cx + r * .6},${cy - r * .1} Q${cx},${cy - r * .5} ${cx - r * .6},${cy - r * .1} L${cx - r * .6},${cy + r * .9} Z" fill="${col}"/>`;
      case 2: return `<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy} Q${cx},${cy - r * .4} ${cx - r},${cy} Z" fill="${col}"/><circle cx="${cx}" cy="${cy - r * 1.05}" r="${r * .42}" fill="${col}"/>`;
      default: // a gold galea helmet with a crimson crest
        return `<path d="M${cx - r - 1.5},${cy + r * .45} L${cx - r - 1.5},${cy} A${r + 1.5},${r + 1.5} 0 0 1 ${cx + r + 1.5},${cy} L${cx + r + 1.5},${cy + r * .45} L${cx + r * .7},${cy + r * .45} L${cx + r * .7},${cy + r * .1} L${cx - r * .7},${cy + r * .1} L${cx - r * .7},${cy + r * .45} Z" fill="url(#gGold)"/>` +
          `<path d="M${cx - r * .9},${cy - r * .75} Q${cx},${cy - r * 2.1} ${cx + r * .9},${cy - r * .75} L${cx + r * .7},${cy - r * .55} Q${cx},${cy - r * 1.55} ${cx - r * .7},${cy - r * .55} Z" fill="${CRIM}"/>` +
          `<line x1="${cx - r - 1.5}" y1="${cy}" x2="${cx + r + 1.5}" y2="${cy}" stroke="#fff5d0" stroke-width=".8" opacity=".7"/>`;
    }
  }
  function laurelRing(cx, cy, r, col) {
    let o = "";
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < 7; i++) {
        const phi = 28 + i * 19, rad = phi * Math.PI / 180;
        const lx = cx + sd * r * Math.sin(rad), ly = cy + r * Math.cos(rad);
        o += `<ellipse cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" rx="1.7" ry="3.8" fill="${col}" stroke="#9c7a2e" stroke-width=".4" transform="rotate(${(sd * (phi - 90) + sd * 25).toFixed(0)} ${lx.toFixed(1)} ${ly.toFixed(1)})"/>`;
      }
    });
    return o;
  }
  function portrait(look, ring, size, dim) {
    const skin = SKINS[look.skin], hair = HAIRS[look.hair];
    const fancy = look.rarity === "epic" || look.rarity === "legendary" || look.cape;
    const body = dim
      ? `<g fill="#120d22"><circle cx="32" cy="28" r="12"/><path d="M12,60 Q14,42 32,42 Q50,42 52,60 Z"/></g><text x="32" y="33" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="13" fill="#4f4670">?</text>`
      : `${look.cape ? `<path d="M9,64 Q10,44 22,42 L42,42 Q54,44 55,64 Z" fill="${CRIM}"/>` : ""}
        <path d="M14,64 Q15,45 32,45 Q49,45 50,64 Z" fill="${look.suit}"/>
        ${look.cape ? `<path d="M22,48 Q32,44 42,48 L40,60 Q32,63 24,60 Z" fill="url(#gGold)"/><path d="M27,52 Q32,50 37,52" stroke="#9c7a2e" stroke-width="1" fill="none"/>` : `<path d="M24,45 Q32,51 40,45" stroke="${GOLD}" stroke-width="2.4" fill="none"/>`}
        <rect x="28.5" y="36" width="7" height="9" fill="${skin}"/>
        <circle cx="32" cy="28" r="11.5" fill="${skin}"/>
        <circle cx="27.8" cy="29" r="1.6" fill="#221a2e"/><circle cx="36.2" cy="29" r="1.6" fill="#221a2e"/>
        <path d="M29,33.5 Q32,35.8 35,33.5" stroke="#221a2e" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        ${hairSVG(look.style, hair, 32, 24, 11.5)}`;
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${ART_DEFS}
      <circle cx="32" cy="32" r="31" fill="${ring}"/><circle cx="32" cy="32" r="28" fill="${dim ? "#1d1636" : "#2b2150"}"/>
      <circle cx="32" cy="32" r="28" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>
      <clipPath id="pclip"><circle cx="32" cy="32" r="28"/></clipPath><g clip-path="url(#pclip)">${body}</g>
      ${!dim && fancy ? laurelRing(32, 32, 29, "#f6dc8c") : ""}</svg>`;
  }
  // a little person standing on the island
  function chibi(x, y, look, sc) {
    sc = sc || 1;
    const skin = SKINS[look.skin], hair = HAIRS[look.hair];
    return `<g transform="translate(${x} ${y}) scale(${sc})"><ellipse cx="0" cy="1" rx="9" ry="3.5" fill="#1a1030" opacity=".2"/>
      ${look.cape ? `<path d="M-7,-23 Q-11,-8 -9,-1 L9,-1 Q11,-8 7,-23 Z" fill="${CRIM}"/>` : ""}
      <rect x="-4.5" y="-11" width="3.6" height="11" rx="1.8" fill="#2b2440"/><rect x="0.9" y="-11" width="3.6" height="11" rx="1.8" fill="#2b2440"/>
      <rect x="-6.5" y="-24" width="13" height="15" rx="4.5" fill="${look.suit}"/>
      ${look.cape ? `<path d="M-5,-22 Q0,-24 5,-22 L4.5,-14 Q0,-12.5 -4.5,-14 Z" fill="url(#gGold)"/>` : `<path d="M-4.5,-23 Q0,-20 4.5,-23" stroke="${GOLD}" stroke-width="1.6" fill="none"/>`}
      <rect x="-9.5" y="-22" width="3.6" height="10" rx="1.8" fill="${look.suit}"/><rect x="5.9" y="-22" width="3.6" height="10" rx="1.8" fill="${look.suit}"/>
      <circle cx="0" cy="-31" r="7.5" fill="${skin}"/><circle cx="-2.5" cy="-31" r="1" fill="#221a2e"/><circle cx="2.5" cy="-31" r="1" fill="#221a2e"/>
      ${hairSVG(look.style, hair, 0, -33, 7.5)}</g>`;
  }
  function stars(n) { return n ? `<span style="color:#ffd23f;letter-spacing:-1px">${"★".repeat(n)}</span>` : ""; }
  function crewBonusText(id) {
    const c = E.crewDef(id), b = E.crewBonus(S, id), R = E.ROLES[c.role];
    return `+${Math.round(b * 100)}% ${R.effect} in a ${E.BUILDINGS[R.building].name}`;
  }
  function roleFor(type) { return Object.keys(E.ROLES).find((r) => E.ROLES[r].building === type); }

  // ---- commander creation
  function commanderOverlay() {
    const m = ui.make, look = cmdLook();
    const row = (key, values, bg, label) => values.map((v, i) => {
      const val = key === "suit" ? v : i, on = m[key] === val;
      return `<button class="swatch ${on ? "on" : ""}" data-make="${key}" data-val="${val}" style="background:${bg(v, i)}" aria-label="${key} ${i + 1}">${label ? label(i) : ""}</button>`;
    }).join("");
    return `<div class="overlay"><div class="modal make">
      <h2>Take command</h2><p>Every card you review drives your colony forward. Who's in charge?</p>
      <div class="makegrid"><div class="preview">${portrait(look, "#ffd23f", 150)}</div><div>
        <label class="fld">Name<input id="cmdName" maxlength="20" placeholder="Commander Asher" value="${esc(m.name)}" autocomplete="off"></label>
        <div class="fld">Uniform<div class="swatches">${row("suit", SUITS, (v) => v)}</div></div>
        <div class="fld">Skin<div class="swatches">${row("skin", SKINS, (v) => v)}</div></div>
        <div class="fld">Hair colour<div class="swatches">${row("hair", HAIRS, (v) => v)}</div></div>
        <div class="fld">Style<div class="swatches">${row("style", [0, 1, 2, 3], () => "#253a7a", (i) => ["Short", "Long", "Bun", "Helmet"][i])}</div></div>
      </div></div>
      <button class="btn" data-mkcmd="1">Begin</button>
      <p style="font-size:13px;margin-top:10px">You start with one recruit pod. Open it to meet your first crew member.</p>
    </div></div>`;
  }

  // ---- recruit pod reveal
  function openPodOverlay() {
    const res = E.openPod(S);
    if (!res.ok) return toast(res.why);
    save();
    const c = res.crew, R = E.RARITY[c.rarity], k = S.crew[c.id];
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal pod">
      <div class="podstage"><svg class="podsvg shake" viewBox="0 0 120 140" width="150" height="175" aria-hidden="true">${ART_DEFS}
        <ellipse cx="60" cy="130" rx="38" ry="7" fill="#000" opacity=".25"/>
        <circle class="glow" cx="60" cy="70" r="58" fill="url(#gGlow)" opacity=".5"/>
        <path d="M24,70 Q24,16 60,12 Q96,16 96,70 L96,94 Q96,122 60,124 Q24,122 24,94 Z" fill="#f4efe5"/>
        <path d="M60,12 Q96,16 96,70 L96,94 Q96,122 60,124 Z" fill="#ddd4c3"/>
        <rect x="24" y="64" width="72" height="9" fill="url(#gGold)"/>
        <rect x="58.5" y="14" width="3" height="108" fill="${R.color}" opacity=".9"/>
        <path d="M34,36 Q60,22 86,36" stroke="#d9b25b" stroke-width="3" fill="none"/>
        <circle cx="60" cy="98" r="9" fill="url(#gGold)"/><circle class="blink" cx="60" cy="98" r="4" fill="${R.color}"/></svg></div>
      <p class="podhint">Opening recruit pod…</p></div></div>`;
    render();
    setTimeout(() => {
      const box = document.querySelector(".modal.pod");
      if (!box) return;
      box.style.borderColor = R.color;
      box.innerHTML = `<div class="burst" style="--c:${R.color}"></div>
        <div class="reveal">${portrait(crewLook(c), R.color, 140)}
        <div class="rarity" style="color:${R.color}">${R.name} ${E.ROLES[c.role].name}</div>
        <h2>${esc(c.name)}</h2>
        <p>${res.isNew ? `<b class="newtag">NEW!</b> ` : res.promoted ? `<b class="newtag">Promoted ${stars(k.stars)}</b> ` : "Already at max stars: +2,000 credits. "}${crewBonusText(c.id)}</p>
        <div class="row-actions" style="justify-content:center">
          ${S.pods > 0 ? `<button class="btn blue" data-openpod="1">Open another (${S.pods})</button>` : ""}
          <button class="btn" data-crewsel="${c.id}">Put to work</button>
          <button class="btn grey" data-dismiss="1">Done</button>
        </div></div>`;
    }, 1300);
  }

  // ---- raids
  function raidBar() {
    if (!S.raid) return "";
    const R = S.raid, frac = Math.min(1, R.charge / R.need), full = frac >= 1;
    return `<div class="raidbar ${full ? "safe" : ""}"><b>${full ? "\u{1F6E1} Shields full" : "⚠ Raid tonight"}</b>
      <span>${esc(R.faction)} raiders arrive at the end of today. ${full ? "Your colony is safe." : `Review ${R.need - R.charge} more cards to block them completely.`}</span>
      <span class="meter"><i style="width:${Math.round(frac * 100)}%;background:${full ? "linear-gradient(180deg,#8af0ff,#3bc4e0)" : "linear-gradient(180deg,#ffb3a8,#ff5a4a)"}"></i></span><b>${R.charge}/${R.need}</b></div>`;
  }
  function raidResultOverlay(r) {
    const name = (d) => `${E.planet(d.planet).name} ${E.BUILDINGS[d.type].name}`;
    const title = r.frac >= 1 ? "Raid repelled!" : r.frac >= .5 ? "Raid partly blocked" : "You were raided!";
    const col = r.frac >= 1 ? "#6fe39a" : r.frac >= .5 ? "#ffd23f" : "#ff7a7a";
    $("#overlay").innerHTML = `<div class="overlay"><div class="modal" style="border-color:${col}">
      <h2 style="color:${col}">${title}</h2>
      <p>The ${esc(r.faction)} hit your shields at ${Math.round(r.frac * 100)}% charge.</p>
      <div class="loot">${r.frac >= 1 ? `<span style="color:#6fe39a">+${fmt(r.bounty)} credits bounty</span><span>+1 recruit pod</span>` : `<span style="color:#ff8a7a">Stolen: ${fmt(r.stolen)} credits</span>${r.damaged ? `<span style="color:#ff8a7a">Damaged: ${esc(name(r.damaged))}</span>` : ""}`}</div>
      ${r.damaged ? `<p>Damaged buildings stop working until you review 30 cards to repair them.</p>` : ""}
      ${r.frac < 1 ? `<p>Next time, review ${E.RAID_CARDS} cards on raid day to block it completely.</p>` : ""}
      <button class="btn" data-dismiss="1">${r.frac >= 1 ? "Collect" : "Rebuild"}</button></div></div>`;
  }

  // ---- crew roster
  function panelCrew() {
    const owned = Object.keys(S.crew).length;
    let h = `<button class="close" data-close="1" aria-label="Close">×</button><h2>Your crew</h2><p>${owned} of ${E.CREW.length} recruited. Each crew member works in one kind of building and levels up as you review.</p>`;
    if (S.pods > 0) h += `<div class="row-actions"><button class="btn blue" data-openpod="1">\u{1F381} Open recruit pod (${S.pods})</button></div>`;
    if (ui.crewSel && S.crew[ui.crewSel]) {
      const id = ui.crewSel, c = E.crewDef(id), k = S.crew[id], R = E.RARITY[c.rarity], role = E.ROLES[c.role];
      const post = E.crewPost(S, id);
      h += `<div class="crewdetail" style="border-color:${R.color}"><div style="display:flex;gap:12px;align-items:center">${portrait(crewLook(c), R.color, 84)}<div>
        <div class="rarity" style="color:${R.color}">${R.name} ${role.name}</div><div class="nm">${esc(c.name)} ${stars(k.stars)}</div>
        <p>Level ${k.level}${k.level < 10 ? ` (${k.xp}/${40 * k.level} XP)` : " (max)"}</p></div></div>
        <div class="bar" style="margin:6px 0"><i style="width:${k.level < 10 ? Math.round(k.xp / (40 * k.level) * 100) : 100}%;background:linear-gradient(180deg,#8af0b0,#39c46e)"></i></div>
        <p>${crewBonusText(id)}.</p>
        <p><b style="color:#fff">${post ? `On duty at ${esc(E.planet(S.colonies[post[0]].planet).name)} ${E.BUILDINGS[role.building].name}.` : "Off duty. Put them to work to earn the bonus and XP."}</b></p>
        <div class="assignlist">`;
      let any = false;
      S.colonies.forEach((col, ci) => col.buildings.forEach((b, bi) => {
        if (b.type !== role.building || b.level < 1) return;
        any = true;
        const here = post && post[0] === ci && post[1] === bi, other = E.crewAt(S, ci, bi);
        h += `<button class="btn small ${here ? "" : "blue"}" data-assign="${id}" data-ci="${ci}" data-bi="${bi}" ${here ? "disabled" : ""}>${here ? "✓ " : ""}${esc(E.planet(col.planet).name)} ${E.BUILDINGS[b.type].name} Lv${b.level}${other && !here ? " (swap)" : ""}</button>`;
      }));
      if (!any) h += `<p>You need a ${E.BUILDINGS[role.building].name} for them to work in.</p>`;
      if (post) h += `<button class="btn small red" data-assign="" data-ci="${post[0]}" data-bi="${post[1]}">Send off duty</button>`;
      h += `</div></div>`;
    }
    h += `<div class="crewgrid">`;
    E.CREW.forEach((c) => {
      const k = S.crew[c.id], R = E.RARITY[c.rarity], post = k && E.crewPost(S, c.id);
      h += `<button class="crewtile ${ui.crewSel === c.id ? "on" : ""}" ${k ? `data-crewsel="${c.id}"` : "disabled"} style="border-color:${k ? R.color : "#2b3f7d"}">
        ${portrait(k ? crewLook(c) : { skin: 0, hair: 0, style: 0, suit: "#000" }, k ? R.color : "#2b3f7d", 52, !k)}
        <span class="cn">${k ? esc(c.name.split(" ").slice(-1)[0]) : "???"}</span>
        <span class="cl">${k ? `Lv${k.level} ${stars(k.stars)}` : esc(E.ROLES[c.role].name)}</span>${post ? '<span class="onduty" title="On duty"></span>' : ""}</button>`;
    });
    return h + `</div>`;
  }

  function crewSlot(ci, bi, b) {
    const role = roleFor(b.type);
    if (!role || b.level < 1) return "";
    const R = E.ROLES[role], id = E.crewAt(S, ci, bi);
    let h = `<h3>Crew slot: ${R.name}</h3>`;
    if (id) {
      const c = E.crewDef(id), k = S.crew[id], RR = E.RARITY[c.rarity];
      return h + `<div class="crewdetail" style="border-color:${RR.color}"><div style="display:flex;gap:10px;align-items:center">${portrait(crewLook(c), RR.color, 56)}<div style="flex:1">
        <div class="nm">${esc(c.name)} ${stars(k.stars)}</div><p>Lv ${k.level}. ${crewBonusText(id)}.</p></div></div>
        <div class="row-actions"><button class="btn small blue" data-crewsel="${id}">Details</button><button class="btn small red" data-assign="" data-ci="${ci}" data-bi="${bi}">Off duty</button></div></div>`;
    }
    const free = Object.keys(S.crew).filter((cid) => E.crewDef(cid).role === role).sort((a, c) => E.crewBonus(S, c) - E.crewBonus(S, a));
    if (!free.length) return h + `<p>No ${R.name}s yet. Recruit pods can contain them.</p>`;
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
    const me = S.commander ? `<button class="chip me" data-crew="1" title="Commander ${esc(S.commander.name)}">${portrait(cmdLook(), "#ffd23f", 40)}<div><div class="nm">${esc(S.commander.name)}</div><div class="small">Commander Lv ${cl}</div><div class="meter thin"><i style="width:${Math.round((S.cards - lo) / (hi - lo) * 100)}%;background:linear-gradient(180deg,#ffe07a,#ffb21e)"></i></div></div></button>` : "";
    const pods = `<button class="chip podchip ${S.pods ? "has" : ""}" data-openpod="1" ${S.pods ? "" : "disabled"}><span class="ico podico">\u{1F381}</span><div><div class="big">${S.pods}</div><div class="small">recruit pod${S.pods === 1 ? "" : "s"}</div></div></button>`;
    return me + pods + `<div class="chip coins" id="coinchip"><span class="ico">${ICON.coin}</span><div><div class="big">${fmt(S.credits)}</div><div class="small">+${fmt(pc)} per card</div></div></div>` +
      `<div class="chip"><span class="ico">${ICON.fleet}</span><div><div class="big">${fmt(E.power(S))}</div><div class="small">fleet power</div></div></div>` +
      `<div class="chip"><span class="ico">${ICON.drone}</span><div><div class="big">${busy}/${total}</div><div class="small">builders busy</div></div></div>` +
      `<div class="chip today"><span class="ico">${ICON.card}</span><div><div class="small">Day ${S.day}: ${S.today} / ${E.GOAL} cards ${S.goalPaid ? "(supply drop claimed)" : ""}</div><div class="meter"><i style="width:${pct}%"></i></div></div>` +
      `<span class="ico" style="margin-left:6px">${ICON.flame}</span><div><div class="big">${S.streak}</div><div class="small">day streak</div></div></div>`;
  }
  function tabs() {
    const owned = S.colonies.map((c, i) => `<button class="colbtn ${ui.view === "colony" && ui.ci === i ? "on" : ""}" data-col="${i}">${planetIcon(c.planet)}${esc(E.planet(c.planet).name)}${c.buildings.some((b) => b.job) ? '<span class="dot" title="Construction under way"></span>' : ""}</button>`).join("");
    const next = E.nextTarget(S);
    return `<button class="colbtn crew ${ui.view === "crew" ? "on" : ""}" data-crew="1">\u{1F465} Crew ${Object.keys(S.crew).length}/${E.CREW.length}</button>` +
      `<button class="colbtn galaxy ${ui.view === "galaxy" ? "on" : ""}" data-galaxy="1">✨ Galaxy map${next && E.power(S) >= next.def ? '<span class="dot"></span>' : ""}</button>` + owned;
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
    let h = `<h2>${esc(pl.name)}</h2><p>${col.planet === "earth" ? "Your homeworld." : `Taken from the ${esc(pl.holder)}.`} This colony earns <b style="color:#ffd23f">${fmt(E.colonyIncome(col, S, ui.ci))}</b> credits per card${pl.bonus ? `, with a +${Math.round(pl.bonus * 100)}% planet bonus` : ""}.</p>`;
    h += `<div class="stat"><span>Land used</span><span>${used} / ${plots}</span></div>`;
    h += `<h3>${ui.tile ? "Build on this plot" : "Build"}</h3><div class="cards">`;
    E.BUILD_ORDER.forEach((type) => {
      const B = E.BUILDINGS[type], chk = E.buildCheck(S, ui.ci, type);
      h += `<button class="card" data-build="${type}" ${chk.ok ? "" : "disabled"}>${buildingThumb(type, 1, 90)}<div><div class="nm">${B.name}</div><div class="bl">${B.blurb}</div>` +
        `<div class="meta">${priceHTML(B.cost[0])}<span class="cardsneeded">${B.cards[0]} cards to build</span></div>${chk.ok ? "" : `<div class="why">${esc(chk.why)}</div>`}</div></button>`;
    });
    return h + `</div>`;
  }

  function panelBuilding() {
    const col = S.colonies[ui.ci], b = col.buildings[ui.sel], B = E.BUILDINGS[b.type];
    let h = `<button class="close" data-close="1" aria-label="Close">×</button><h2>${B.name}<span class="lvl">Lv ${b.level}</span></h2><p>${B.blurb}</p>`;
    h += `<div class="thumb">${buildingThumb(b.type, Math.max(1, b.level), 130)}</div>`;
    effectLines(b.type, Math.max(1, b.level)).forEach(([k, v]) => { h += `<div class="stat"><span>${k}</span><span>${v}</span></div>`; });
    if (b.damaged) h += `<div class="why" style="font-size:14px">\u{1F527} Damaged in a raid. Not working until repaired: ${Math.ceil(b.damaged.left)} more cards.</div>`;
    h += crewSlot(ui.ci, ui.sel, b);
    if (b.job) {
      const frac = 1 - b.job.left / b.job.total;
      h += `<h3>Under construction: level ${b.job.to}</h3><div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div><p>${Math.ceil(b.job.left)} more cards to finish. Keep reviewing.</p>`;
    } else if (b.level < B.max) {
      const chk = E.upgradeCheck(S, ui.ci, ui.sel);
      h += `<div class="row-actions"><button class="btn" data-upgrade="1" ${chk.ok ? "" : "disabled"}>Upgrade to Lv ${b.level + 1}: ${priceHTML(B.cost[b.level])}</button></div>`;
      h += `<p style="margin-top:8px">Takes <b style="color:#9fd0ff">${B.cards[b.level]} cards</b> to build.</p>`;
      if (!chk.ok) h += `<div class="why">${esc(chk.why)}</div>`;
    } else h += `<p style="margin-top:12px"><b style="color:#ffd23f">Maximum level.</b></p>`;
    if (b.type === "yard" && b.level > 0) {
      h += `<h3>Build warships</h3><div class="ships">`;
      Object.entries(E.SHIPS).forEach(([k, sh]) => {
        const locked = E.yardLevel(S) < sh.yard;
        h += `<div class="ship"><svg viewBox="-36 -30 72 42">${ART_DEFS}${shipArt(0, 0, .8, k)}</svg><div><div class="nm">${sh.name}</div><div class="bl">${locked ? `Needs Shipyard Lv ${sh.yard}` : `Power ${sh.power}. You have ${S.fleet[k]}.`}</div></div>` +
          `<div style="display:flex;gap:4px;flex-direction:column"><button class="btn small" data-ship="${k}" data-n="1" ${locked || S.credits < sh.cost ? "disabled" : ""}>${priceHTML(sh.cost)}</button>` +
          `<button class="btn small blue" data-ship="${k}" data-n="10" ${locked || S.credits < sh.cost * 10 ? "disabled" : ""}>×10</button></div></div>`;
      });
      h += `</div>`;
    }
    return h;
  }

  function panelGalaxy() {
    const next = E.nextTarget(S), pow = E.power(S);
    let h = `<h2>Galaxy map</h2><p>${S.captured.length} of ${E.PLANETS.length} worlds are yours.</p>`;
    if (next) {
      const frac = Math.min(1, pow / next.def);
      h += `<h3>Next target</h3><div style="display:flex;gap:12px;align-items:center"><svg viewBox="0 0 26 26" width="54" height="54">${planetIcon(next.id).replace(/<\/?svg[^>]*>/g, "")}</svg><div><div class="nm" style="font-family:var(--display);font-size:20px;font-weight:700">${esc(next.name)}</div><p>${esc(next.sys)}. Held by the ${esc(next.holder)}.</p></div></div>`;
      h += `<div class="versus"><div><div class="num" style="color:#9fd0ff">${fmt(pow)}</div><div class="lbl">your fleet</div></div><div class="vs">vs</div><div><div class="num" style="color:#ff8a7a">${fmt(next.def)}</div><div class="lbl">their defences</div></div></div>`;
      h += `<div class="bar"><i style="width:${Math.round(frac * 100)}%"></i></div>`;
      h += `<div class="row-actions"><button class="btn red" data-attack="1" ${pow >= next.def ? "" : "disabled"}>⚔ Launch the attack</button></div>`;
      if (pow < next.def) {
        const need = next.def - pow;
        h += `<p style="margin-top:8px">You need <b style="color:#fff">${fmt(need)}</b> more fleet power. Build warships at a Shipyard.</p>`;
      } else h += `<p style="margin-top:8px">Half your fleet will be lost in the battle. Capturing it gives you a new colony and +${Math.round(next.bonus * 100)}% income there.</p>`;
    } else h += `<p><b style="color:#ffd23f">The whole galaxy is yours.</b></p>`;
    h += `<h3>Your fleet</h3>`;
    Object.entries(E.SHIPS).forEach(([k, sh]) => { h += `<div class="stat"><span>${sh.name}s (power ${sh.power})</span><span>${S.fleet[k]}</span></div>`; });
    return h;
  }

  // ------------------------------------------------------------------ render
  function render() {
    $("#hud").innerHTML = hud();
    $("#colonies").innerHTML = tabs();
    $("#world").innerHTML = ui.view === "galaxy" ? galaxySVG() : colonySVG();
    $("#panel").innerHTML = ui.view === "galaxy" ? panelGalaxy() : ui.view === "crew" ? panelCrew() : ui.sel !== null ? panelBuilding() : panelColony();
    let rb = $("#raidbar");
    if (!rb) { rb = document.createElement("div"); rb.id = "raidbar"; document.body.appendChild(rb); }
    rb.innerHTML = raidBar();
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
      g.innerHTML = `<circle cx="${x - 18}" cy="${y - 70}" r="9" fill="#ffd23f" stroke="#e09a12" stroke-width="2"/><text x="${x - 6}" y="${y - 65}" font-family="Cinzel, serif" font-weight="700" font-size="15" fill="#fff" stroke="#7a4a00" stroke-width="3" paint-order="stroke">+${fmt(per)}</text>`;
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
      g.innerHTML = `<g class="drop"><path d="M${x - 26},${y - 60} Q${x},${y - 100} ${x + 26},${y - 60}" fill="#ff6b5a" stroke="#fff" stroke-width="2"/><line x1="${x - 24}" y1="${y - 60}" x2="${x - 10}" y2="${y - 26}" stroke="#ddd"/><line x1="${x + 24}" y1="${y - 60}" x2="${x + 10}" y2="${y - 26}" stroke="#ddd"/>` +
        box(x, y, .32, 22, "#c9853a") + `<rect x="${x - 4}" y="${y - 30}" width="8" height="22" fill="#ffd23f" opacity=".8"/></g>`;
      fx.appendChild(g);
      setTimeout(() => g.remove(), 2600);
    }
    toast(`Daily goal reached! Supply drop: +${fmt(amount)} credits`);
  }

  function afterReview(res) {
    render();
    floatGains(res.gained - res.drop);
    if (res.drop) setTimeout(() => supplyDrop(res.drop), 150);
    const notes = [];
    if (res.announced) notes.push(`⚠ ${res.announced.faction} raiders are coming tonight! Review ${res.announced.need} cards to charge your shields.`);
    if (res.commanderLevel) notes.push(`Commander level ${res.commanderLevel}! +1 recruit pod`);
    if (res.levelled && res.levelled.length) { const lid = res.levelled[res.levelled.length - 1]; notes.push(`${E.crewDef(lid).name} reached level ${S.crew[lid].level}!`); }
    if (res.repaired && res.repaired.length) notes.push(`${E.BUILDINGS[res.repaired[0].type].name} repaired.`);
    if (res.pods && !res.commanderLevel) notes.push(`+${res.pods} recruit pod${res.pods > 1 ? "s" : ""}!`);
    notes.forEach((n, i) => setTimeout(() => toast(n), (res.drop ? 2700 : 200) + 2700 * (i + (res.done.length ? 1 : 0))));
    if (res.done.length) {
      const d = res.done[res.done.length - 1];
      const nm = E.BUILDINGS[d.type].name;
      setTimeout(() => toast(res.done.length > 1 ? `${res.done.length} buildings finished!` : `${nm} ${d.level === 1 ? "built" : "upgraded to Lv " + d.level}!`), res.drop ? 2700 : 200);
    }
    save();
  }

  function proto(kind) {
    if (kind === "cards") { afterReview(E.review(S, 20)); return; }
    if (kind === "reset") { S = E.newState(); ui.ci = 0; ui.sel = null; ui.tile = null; ui.view = "colony"; ui.crewSel = null; save(); $("#overlay").innerHTML = ""; render(); return; }
    if (kind === "skip") {
      const r = E.endDay(S); save(); render();
      if (r.raid) raidResultOverlay(r.raid); else toast("A day without study. Your streak is broken.");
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

  function doAttack() {
    const target = E.nextTarget(S);
    const res = E.attack(S);
    if (!res.ok) { toast(res.why); return; }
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
      boom.innerHTML = `<circle class="pulse" cx="${x2}" cy="${y2}" r="20" fill="#ffd23f" style="animation-delay:1.3s;animation-iteration-count:2;opacity:0"/>`;
      fx.appendChild(boom);
    }
    save();
    setTimeout(() => {
      render();
      const lost = Object.entries(res.lost).filter(([, n]) => n).map(([k, n]) => `${n} ${E.SHIPS[k].name}${n > 1 ? "s" : ""}`).join(", ") || "no ships";
      const won = S.won;
      $("#overlay").innerHTML = `<div class="overlay"><div class="modal">
        <h2>${won ? "The galaxy is yours!" : esc(target.name) + " captured!"}</h2>
        <p>${won ? `From one workshop on Earth to the heart of the galaxy in ${S.day} days and ${fmt(S.cards)} cards.` : `The ${esc(target.holder)} surrender. A new colony is yours to build.`}</p>
        <div class="loot"><span>+${Math.round(target.bonus * 100)}% income there</span><span style="color:#ff8a7a">Lost: ${lost}</span></div>
        <button class="btn" data-visit="${res.ci}">${won ? "Visit the throne world" : "Visit your new colony"}</button>
      </div></div>`;
    }, 1600);
  }

  // ------------------------------------------------------------------ events
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-proto],[data-col],[data-galaxy],[data-build],[data-upgrade],[data-ship],[data-attack],[data-close],[data-visit],[data-crew],[data-crewsel],[data-assign],[data-openpod],[data-dismiss],[data-make],[data-mkcmd],.bld,.tile,.gnode");
    if (!t) return;
    const d = t.dataset;
    if (d.make) {
      ui.make.name = ($("#cmdName") || {}).value || ui.make.name;
      ui.make[d.make] = d.make === "suit" ? d.val : +d.val;
      $("#overlay").innerHTML = commanderOverlay().replace('class="modal make"', 'class="modal make still"'); return;
    }
    if (d.mkcmd) {
      const name = (($("#cmdName") || {}).value || "").trim() || "Commander";
      S.commander = { name, suit: ui.make.suit, skin: ui.make.skin, style: ui.make.style, hair: ui.make.hair };
      save(); $("#overlay").innerHTML = ""; render();
      return setTimeout(openPodOverlay, 400);
    }
    if (d.openpod) return openPodOverlay();
    if (d.dismiss) { $("#overlay").innerHTML = ""; return render(); }
    if (d.crewsel) { $("#overlay").innerHTML = ""; ui.view = "crew"; ui.crewSel = d.crewsel; return render(); }
    if (d.crew) { ui.view = "crew"; return render(); }
    if (d.assign !== undefined) {
      const r = E.assignCrew(S, +d.ci, +d.bi, d.assign || null);
      if (!r.ok) return toast(r.why);
      save(); render();
      return toast(d.assign ? `${E.crewDef(d.assign).name} is on duty.` : "Sent off duty.");
    }
    if (d.proto) return proto(d.proto);
    if (d.col !== undefined) { ui.view = "colony"; ui.ci = +d.col; ui.sel = null; ui.tile = null; return render(); }
    if (d.galaxy) { ui.view = "galaxy"; ui.sel = null; ui.tile = null; return render(); }
    if (d.build) {
      const r = E.build(S, ui.ci, d.build, ui.tile);
      if (!r.ok) return toast(r.why);
      const col = S.colonies[ui.ci];
      ui.sel = col.buildings.length - 1; ui.tile = null; save(); render();
      return toast(`Construction started: ${E.BUILDINGS[d.build].name}. Review ${E.BUILDINGS[d.build].cards[0]} cards to finish it.`);
    }
    if (d.upgrade) {
      const r = E.upgrade(S, ui.ci, ui.sel);
      if (!r.ok) return toast(r.why);
      save(); render();
      const b = S.colonies[ui.ci].buildings[ui.sel];
      return toast(`Upgrade started. ${b.job.total} cards to finish.`);
    }
    if (d.ship) {
      const r = E.buyShip(S, d.ship, +d.n);
      if (!r.ok) return toast(r.why);
      save(); render();
      return toast(`${r.n} ${E.SHIPS[d.ship].name}${r.n > 1 ? "s" : ""} launched. Fleet power ${fmt(E.power(S))}.`);
    }
    if (d.attack) return doAttack();
    if (d.close) { ui.sel = null; if (ui.view === "crew") ui.view = "colony"; return render(); }
    if (d.visit !== undefined) { $("#overlay").innerHTML = ""; ui.view = "colony"; ui.ci = +d.visit; ui.sel = null; return render(); }
    if (t.classList.contains("bld")) { ui.view = "colony"; ui.sel = +d.b; ui.tile = null; return render(); }
    if (t.classList.contains("tile")) {
      const [q, r] = d.tile.split(",").map(Number);
      const col = S.colonies[ui.ci];
      if (d.open === "1" && E.tileFree(col, q, r)) { ui.view = "colony"; ui.tile = [q, r]; ui.sel = null; render(); }
      else if (d.open !== "1") toast("Upgrade the Command Centre to clear more land.");
      return;
    }
    if (t.classList.contains("gnode")) {
      const id = d.planet, ci = S.colonies.findIndex((c) => c.planet === id);
      if (ci >= 0) { ui.view = "colony"; ui.ci = ci; ui.sel = null; render(); }
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.commander) { ui.sel = null; ui.tile = null; $("#overlay").innerHTML = ""; render(); }
  });

  render();
})();
