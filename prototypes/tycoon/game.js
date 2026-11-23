/* Galactic Tycoon prototype — drawing and interface. Rules live in econ.js. */
(function () {
  "use strict";
  const E = window.ECON;
  const KEY = "paaa-tycoon-v1";
  let S = load() || E.newState();
  const ui = { view: "colony", ci: 0, sel: null, tile: null, crewSel: null, make: { name: "", suit: "#4dabf7", skin: 1, style: 0, hair: 0 } };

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

  // ------------------------------------------------------------------ planet themes
  const THEMES = {
    earth:    { sky: ["#6fc0ff", "#d4f1ff"], top: ["#7fd35e", "#72c651"], side: "#8a5a35", deco: "tree", space: false, obj: null },
    luna:     { sky: ["#03040c", "#1b1f3a"], top: ["#c3c6cf", "#b3b7c1"], side: "#6f7280", deco: "crater", space: true, obj: "earth" },
    mars:     { sky: ["#e9905a", "#ffd9b0"], top: ["#d66a3e", "#c95f35"], side: "#7d3219", deco: "rock", space: false, obj: "phobos" },
    ceres:    { sky: ["#070915", "#26203d"], top: ["#958b9b", "#887e8e"], side: "#4a4452", deco: "crystal", space: true, obj: "belt" },
    europa:   { sky: ["#06122a", "#24406a"], top: ["#eef7ff", "#ddeefa"], side: "#8fb4d4", deco: "ice", space: true, obj: "jupiter" },
    titan:    { sky: ["#c97a22", "#f5c76b"], top: ["#cfa354", "#c29647"], side: "#7a5a24", deco: "lake", space: false, obj: "saturn" },
    pluto:    { sky: ["#0f0b1c", "#3a2c4a"], top: ["#f4e0d0", "#ead3c1"], side: "#a08070", deco: "ice", space: true, obj: "charon" },
    proxima:  { sky: ["#2a0a20", "#c2456a"], top: ["#8549bd", "#773fab"], side: "#3e1d5c", deco: "alien", space: false, obj: "redsun" },
    barnard:  { sky: ["#140303", "#5a1414"], top: ["#94352a", "#852e24"], side: "#45130e", deco: "rock", space: true, obj: "redsun" },
    sirius:   { sky: ["#0a1736", "#6fa8ff"], top: ["#e2f4ff", "#cfe9fb"], side: "#6d8fc0", deco: "crystal", space: false, obj: "whitesun" },
    tauceti:  { sky: ["#36aac4", "#c6f5ff"], top: ["#ecd8a0", "#e2cb8d"], side: "#9a8250", deco: "palm", space: false, obj: "sun" },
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
  const shadow = (x, y, s) => `<ellipse cx="${x}" cy="${y + 4}" rx="${s * TW / 2}" ry="${s * TH / 2}" fill="#000" opacity=".18"/>`;

  // ------------------------------------------------------------------ building art
  const ART = {
    hq(x, y, L) {
      const h1 = 22 + 6 * L;
      let s = shadow(x, y, .8) + box(x, y, .78, h1, "#e6ecf7");
      const rows = 1 + Math.floor(L / 2);
      for (let i = 0; i < rows; i++) for (let j = 0; j < 3; j++) {
        s += win(x, y, .78, h1, 0, "l", .15 + j * .27, .2 + i * (.6 / rows), .16, .12, "#5ec8ff");
        s += win(x, y, .78, h1, 0, "r", .15 + j * .27, .2 + i * (.6 / rows), .16, .12, "#3a9ad8");
      }
      let top = h1;
      if (L >= 3) { s += cyl(x - 30, y - 2, 8, h1 + 10, "#d4dcee") + cyl(x + 30, y - 2, 8, h1 + 10, "#d4dcee"); }
      if (L >= 2) { const h2 = 14 + 5 * L; s += box(x, y, .44, h2, "#f4f7fc", h1); top += h2; }
      if (L >= 4) s += `<ellipse cx="${x}" cy="${y - top + 6}" rx="34" ry="11" fill="none" stroke="#ffd23f" stroke-width="4"/>`;
      s += dome(x, y, 15, top, "#3b82f6");
      if (L >= 2) s += `<line x1="${x}" y1="${y - top - 14}" x2="${x}" y2="${y - top - 34}" stroke="#8b93a8" stroke-width="2"/><circle class="blink" cx="${x}" cy="${y - top - 35}" r="3" fill="#ff4d4d"/>`;
      if (L >= 5) s += `<polygon points="${pts([[x - 5, y - top - 12], [x + 5, y - top - 12], [x, y - top - 52]])}" fill="#ffd23f"/>`;
      s += `<line x1="${x + 22}" y1="${y - h1 - 8}" x2="${x + 22}" y2="${y - h1 - 36}" stroke="#6b7387" stroke-width="2"/><polygon class="glow" points="${pts([[x + 22, y - h1 - 36], [x + 44, y - h1 - 30], [x + 22, y - h1 - 24]])}" fill="#ffd23f"/>`;
      return s;
    },
    mine(x, y, L) {
      let s = shadow(x, y, .82) + box(x, y, .8, 6, "#7d8597");
      s += cyl(x - 18, y - 4, 10, 18 + 4 * L, L >= 5 ? "#ffcf3a" : "#c07a3f", 6);
      if (L >= 3) s += cyl(x - 32, y + 6, 8, 14 + 3 * L, "#b06d36", 6);
      if (L >= 4) s += box(x + 4, y + 8, .25, 4, "#4a5163", 6);
      const dh = 34 + 6 * L, bx = x + 14, by = y - 4;
      s += `<g stroke="#56607a" stroke-width="2.4" fill="none"><polyline points="${pts([[bx - 12, by], [bx, by - dh], [bx + 12, by]])}"/>` +
        `<line x1="${bx - 8}" y1="${by - dh * .3}" x2="${bx + 8}" y2="${by - dh * .3}"/><line x1="${bx - 5}" y1="${by - dh * .58}" x2="${bx + 5}" y2="${by - dh * .58}"/>` +
        `<line x1="${bx - 10}" y1="${by - 4}" x2="${bx + 6}" y2="${by - dh * .45}"/></g>`;
      s += `<g class="bob"><rect x="${bx - 3}" y="${by - dh * .55}" width="6" height="${dh * .5}" fill="#9aa3b8"/><polygon points="${pts([[bx - 4, by - 4], [bx + 4, by - 4], [bx, by + 4]])}" fill="#ffd23f"/></g>`;
      const o = 7 + 2 * L, ox = x + 26, oy = y + 10;
      s += `<polygon points="${pts([[ox - o, oy], [ox, oy - o * 1.1], [ox + o, oy]])}" fill="#ffcf3a"/><polygon points="${pts([[ox, oy - o * 1.1], [ox + o, oy], [ox, oy + 3]])}" fill="#e09a12"/>` +
        `<circle class="blink" cx="${ox - 2}" cy="${oy - o * .6}" r="1.6" fill="#fff"/>`;
      return s;
    },
    lab(x, y, L) {
      let s = shadow(x, y, .74) + box(x, y, .72, 12, "#eef2fa");
      if (L >= 2) s += `<line x1="${x + 30}" y1="${y - 10}" x2="${x + 30}" y2="${y - 34}" stroke="#8b93a8" stroke-width="3"/><ellipse cx="${x + 30}" cy="${y - 40}" rx="12" ry="6" fill="#dfe6f3" transform="rotate(-25 ${x + 30} ${y - 40})"/>`;
      if (L >= 3) s += dome(x - 26, y + 6, 10, 12, "#a8f0ff", .85);
      const r = 17 + 2 * L;
      s += `<ellipse class="glow" cx="${x}" cy="${y - 12 - r * .4}" rx="${r * .6}" ry="${r * .4}" fill="#e6fdff"/>`;
      s += dome(x, y, r, 12, "#6fdcff", .82);
      if (L >= 4) s += `<line x1="${x}" y1="${y - 12 - r}" x2="${x}" y2="${y - 12 - r - 20}" stroke="#8b93a8" stroke-width="2"/><circle class="blink" cx="${x}" cy="${y - 12 - r - 21}" r="3" fill="#7dff9a"/>`;
      if (L >= 5) s += `<g transform="translate(${x} ${y - 12 - r * .5})"><ellipse class="spin" rx="${r + 10}" ry="${(r + 10) * .3}" fill="none" stroke="#ffd23f" stroke-width="2.5" stroke-dasharray="6 5"/></g>`;
      return s;
    },
    yard(x, y, L) {
      let s = shadow(x, y, .94) + box(x, y, .92, 6, "#66718d");
      const hy = .92 * TH / 2, hx = .92 * TW / 2;
      for (let i = 0; i < 4; i++) {
        const u = .15 + i * .2;
        s += `<line x1="${x - hx + u * hx}" y1="${y - 6 - u * hy}" x2="${x + u * hx * .2}" y2="${y - 6 + hy * (1 - u) * .2}" stroke="#ffd23f" stroke-width="3" opacity=".8"/>`;
      }
      const ch = 44 + 6 * L, cx = x - 30, cy = y - 8;
      s += `<rect x="${cx - 3}" y="${cy - ch}" width="6" height="${ch}" fill="#ff9a1e"/><rect x="${cx - 3}" y="${cy - ch}" width="${46 + 3 * L}" height="5" fill="#ff9a1e"/>` +
        `<line x1="${cx + 30 + 3 * L}" y1="${cy - ch + 5}" x2="${cx + 30 + 3 * L}" y2="${cy - ch + 28}" stroke="#444" stroke-width="1.5"/>`;
      if (L >= 3) s += box(x + 34, y - 4, .22, 22 + 2 * L, "#8a94ae", 6);
      s += shipArt(x + 6, y - 14, .55 + .1 * L, L >= 5 ? "dread" : L >= 3 ? "cruiser" : "frigate");
      return s;
    },
    drones(x, y, L) {
      let s = shadow(x, y, .72) + box(x, y, .7, 8, "#2fb8a8");
      s += `<ellipse cx="${x}" cy="${y - 8}" rx="18" ry="9" fill="none" stroke="#e8fff9" stroke-width="2.5"/><text x="${x}" y="${y - 4}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="11" fill="#e8fff9">D</text>`;
      const n = E.BUILDINGS.drones.builders[Math.max(0, L - 1)] + 1;
      for (let i = 0; i < n; i++) {
        const dx = x - 22 + i * 22, dy = y - 38 - (i % 2) * 10;
        s += `<g class="hover" style="animation-delay:${i * .4}s"><ellipse cx="${dx}" cy="${dy}" rx="8" ry="4" fill="#e8edf7"/><ellipse cx="${dx}" cy="${dy - 2}" rx="4" ry="2" fill="#5ee6ff"/>` +
          `<line x1="${dx - 12}" y1="${dy - 5}" x2="${dx - 4}" y2="${dy - 5}" stroke="#c9d1e3" stroke-width="2"/><line x1="${dx + 4}" y1="${dy - 5}" x2="${dx + 12}" y2="${dy - 5}" stroke="#c9d1e3" stroke-width="2"/></g>`;
      }
      return s;
    },
    garden(x, y, L) {
      let s = shadow(x, y, .74) + box(x, y, .72, 6, "#a2acc8");
      s += `<ellipse cx="${x}" cy="${y - 6}" rx="32" ry="16" fill="#6fcf4f"/>`;
      const trees = [[-12, -4], [10, -8], [0, 4], [-20, 4], [20, 2], [-4, -12], [14, 8]];
      for (let i = 0; i < Math.min(trees.length, 2 + L * 2); i++) {
        const [tx, ty] = trees[i];
        s += `<rect x="${x + tx - 1.5}" y="${y - 6 + ty - 10}" width="3" height="10" fill="#7a5230"/><circle cx="${x + tx}" cy="${y - 6 + ty - 14}" r="${6 + (i % 2) * 2}" fill="${i % 3 ? "#2f9e44" : "#40c057"}"/>`;
      }
      if (L >= 2) s += `<circle cx="${x + 6}" cy="${y - 2}" r="2" fill="#ff6fb1"/><circle cx="${x - 8}" cy="${y}" r="2" fill="#ffd23f"/><circle cx="${x + 16}" cy="${y - 4}" r="2" fill="#ff6fb1"/>`;
      s += dome(x, y, 34, 6, "#c8f6ff", .28);
      return s;
    }
  };

  function shipArt(x, y, sc, kind) {
    const k = kind || "frigate";
    const len = { frigate: 40, cruiser: 54, dread: 70 }[k] * sc, w = { frigate: 12, cruiser: 16, dread: 22 }[k] * sc;
    let s = `<g><polygon points="${pts([[x - len / 2, y], [x + len / 2, y - w * .2], [x - len / 2 + len * .2, y - w], [x - len / 2, y - w * .6]])}" fill="#eef2fb"/>` +
      `<polygon points="${pts([[x - len / 2, y], [x + len / 2, y - w * .2], [x - len / 2 + len * .25, y + w * .25]])}" fill="#b9c3da"/>` +
      `<circle cx="${x + len * .12}" cy="${y - w * .45}" r="${w * .18}" fill="#5ec8ff"/>` +
      `<ellipse class="glow" cx="${x - len / 2 - 3}" cy="${y - w * .3}" rx="${4 * sc + 2}" ry="${w * .22}" fill="#7fe6ff"/>`;
    if (k !== "frigate") s += `<rect x="${x - len * .2}" y="${y - w * 1.15}" width="${len * .25}" height="${w * .3}" fill="#ff9a1e"/>`;
    if (k === "dread") s += `<rect x="${x + len * .05}" y="${y - w * 1.05}" width="${len * .18}" height="${w * .25}" fill="#ff6b5a"/>`;
    return s + "</g>";
  }

  function scaffold(x, y, h, job) {
    const frac = 1 - job.left / job.total;
    let s = `<g stroke="#ff9a1e" stroke-width="2" fill="none" opacity=".9">`;
    [-1, 1].forEach((sd) => { s += `<line x1="${x + sd * 34}" y1="${y + 2}" x2="${x + sd * 34}" y2="${y - h - 6}"/>`; });
    s += `<line x1="${x}" y1="${y + 20}" x2="${x}" y2="${y - h + 10}"/>`;
    for (let k = 0; k < 3; k++) {
      const yy = y - k * (h / 3);
      s += `<line x1="${x - 34}" y1="${yy}" x2="${x}" y2="${yy + 18}"/><line x1="${x}" y1="${yy + 18}" x2="${x + 34}" y2="${yy}"/>`;
    }
    s += `</g>`;
    const py = y - h - 34;
    s += `<g><rect x="${x - 42}" y="${py - 12}" width="84" height="24" rx="12" fill="#101a3c" stroke="#ffd23f" stroke-width="2"/>` +
      `<rect x="${x - 38}" y="${py - 8}" width="${76 * frac}" height="16" rx="8" fill="#6fe39a"/>` +
      `<text x="${x}" y="${py + 5}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="#fff" stroke="#101a3c" stroke-width="3" paint-order="stroke">${Math.max(0, Math.ceil(job.left))} cards</text></g>`;
    return s;
  }

  function foundation(x, y) { return shadow(x, y, .8) + box(x, y, .78, 5, "#9aa3b8"); }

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
  function deco(kind, x, y, seed) {
    const v = seed % 3;
    switch (kind) {
      case "tree": return `<rect x="${x - 2}" y="${y - 14}" width="4" height="12" fill="#7a5230"/><circle cx="${x}" cy="${y - 20}" r="${9 + v}" fill="#2f9e44"/><circle cx="${x + 9}" cy="${y - 10}" r="6" fill="#40c057"/>`;
      case "crater": return `<ellipse cx="${x}" cy="${y}" rx="${16 + v * 3}" ry="${8 + v}" fill="#8f939e"/><ellipse cx="${x}" cy="${y + 1}" rx="${12 + v * 3}" ry="${5 + v}" fill="#a2a6b1"/>`;
      case "rock": return `<polygon points="${pts([[x - 14, y], [x - 6, y - 14 - v * 3], [x + 6, y - 10], [x + 14, y]])}" fill="#8a3b22"/><polygon points="${pts([[x + 6, y - 10], [x + 14, y], [x, y + 3]])}" fill="#6b2a17"/>`;
      case "crystal": return `<polygon points="${pts([[x - 6, y], [x - 2, y - 24 - v * 4], [x + 3, y]])}" fill="#b98cff"/><polygon points="${pts([[x + 2, y], [x + 8, y - 16], [x + 11, y]])}" fill="#d7b8ff"/>`;
      case "ice": return `<polygon points="${pts([[x - 10, y], [x - 4, y - 22 - v * 3], [x + 2, y]])}" fill="#ffffff"/><polygon points="${pts([[x], [x + 6, y - 14], [x + 10, y]].map((p) => p.length === 1 ? [x, y] : p))}" fill="#cfe6f7"/>`;
      case "lake": return `<ellipse cx="${x}" cy="${y}" rx="${22 + v * 3}" ry="${10 + v}" fill="#3a4a6a" opacity=".85"/>`;
      case "alien": return `<path d="M${x},${y} q-4,-16 2,-28" stroke="#ff7ad9" stroke-width="3" fill="none"/><circle class="glow" cx="${x + 2}" cy="${y - 30}" r="5" fill="#ff9ae6"/><path d="M${x + 8},${y} q6,-12 2,-20" stroke="#ff7ad9" stroke-width="3" fill="none"/><circle class="glow" cx="${x + 10}" cy="${y - 21}" r="4" fill="#ffd0f2"/>`;
      case "palm": return `<path d="M${x},${y} q4,-18 -2,-30" stroke="#8a6a3a" stroke-width="3" fill="none"/><path d="M${x - 2},${y - 30} q-14,-2 -18,8 M${x - 2},${y - 30} q14,-4 18,6 M${x - 2},${y - 30} q-2,-12 -12,-14" stroke="#2f9e44" stroke-width="4" fill="none"/>`;
      case "fern": return `<path d="M${x},${y} q-10,-14 -4,-30 M${x},${y} q10,-14 6,-28 M${x},${y} q0,-18 0,-34" stroke="#1f8a52" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      case "obelisk": return `<polygon points="${pts([[x - 5, y], [x - 3, y - 30], [x, y - 36], [x + 3, y - 30], [x + 5, y]])}" fill="#ffd23f"/><polygon points="${pts([[x, y - 36], [x + 3, y - 30], [x + 5, y], [x, y + 2]])}" fill="#c99a1a"/>`;
    }
    return "";
  }

  // ------------------------------------------------------------------ colony view
  const ART_H = { hq: (L) => 60 + 12 * L, mine: (L) => 40 + 6 * L, lab: (L) => 40 + 3 * L, yard: (L) => 50 + 6 * L, drones: () => 46, garden: () => 40 };

  function colonySVG() {
    const col = S.colonies[ui.ci], pl = E.planet(col.planet), th = THEMES[pl.theme];
    const open = E.openTiles(col), openSet = new Set(open.map(([q, r]) => q + "," + r));
    let s = `<svg viewBox="-400 -300 900 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Your colony on ${esc(pl.name)}">`;
    s += `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.sky[0]}"/><stop offset="1" stop-color="${th.sky[1]}"/></linearGradient></defs>`;
    s += `<rect x="-800" y="-700" width="2000" height="1600" fill="url(#sky)"/>`;
    if (th.space) s += starfield(11, 150, -600, -500, 1400, 700);
    else s += `<ellipse cx="-260" cy="-230" rx="70" ry="16" fill="#fff" opacity=".35"/><ellipse cx="200" cy="-260" rx="90" ry="18" fill="#fff" opacity=".3"/>`;
    s += skyObject(th.obj);

    // floating island
    const N = E.GRID - 1;
    const top = [P(0, 0)[0], P(0, 0)[1] - TH / 2], right = [P(N, 0)[0] + TW / 2, P(N, 0)[1]], bottom = [P(N, N)[0], P(N, N)[1] + TH / 2], left = [P(0, N)[0] - TW / 2, P(0, N)[1]];
    s += `<ellipse cx="0" cy="${bottom[1] + D + 30}" rx="230" ry="40" fill="#000" opacity=".12"/>`;
    s += `<polygon points="${pts([left, bottom, [bottom[0], bottom[1] + D], [left[0], left[1] + D]])}" fill="${th.side}"/>`;
    s += `<polygon points="${pts([bottom, right, [right[0], right[1] + D], [bottom[0], bottom[1] + D]])}" fill="${shade(th.side, -.25)}"/>`;
    s += `<polyline points="${pts([[left[0], left[1] + D * .45], [bottom[0], bottom[1] + D * .45], [right[0], right[1] + D * .45]])}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="3"/>`;
    // rocky underside hanging from the two visible side faces
    const rock = (x0, y0, w, h, c) => `<polygon points="${pts([[x0 - w, y0 - 2], [x0 - w * .25, y0 + h], [x0 + w * .3, y0 + h * .65], [x0 + w, y0 - 2]])}" fill="${c}"/>`;
    const along = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + D];
    [[.2, 26, 34], [.55, 34, 58], [.88, 30, 70]].forEach(([f, w, h]) => { const [x0, y0] = along(left, bottom, f); s += rock(x0, y0, w, h, shade(th.side, -.12)); });
    [[.12, 30, 74], [.45, 34, 52], [.8, 24, 30]].forEach(([f, w, h]) => { const [x0, y0] = along(bottom, right, f); s += rock(x0, y0, w, h, shade(th.side, -.4)); });

    // tiles
    const order = [];
    for (let q = 0; q <= N; q++) for (let r = 0; r <= N; r++) order.push([q, r]);
    order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    order.forEach(([q, r]) => {
      const [x, y] = P(q, r), isOpen = openSet.has(q + "," + r) || (q === N / 2 && r === N / 2);
      const c = th.top[(q + r) % 2];
      const dia = pts([[x, y - TH / 2], [x + TW / 2, y], [x, y + TH / 2], [x - TW / 2, y]]);
      const free = isOpen && E.tileFree(col, q, r);
      const sel = ui.tile && ui.tile[0] === q && ui.tile[1] === r;
      s += `<g class="tile" data-tile="${q},${r}" data-open="${isOpen ? 1 : 0}">` +
        `<polygon points="${dia}" fill="${isOpen ? c : shade(c, -.22)}" stroke="${shade(c, -.15)}" stroke-width="1"/>` +
        `<polygon class="hl" points="${dia}" fill="#fff" opacity="0" style="${sel ? "opacity:.35" : ""}" fill-opacity=".35" stroke="#fff" stroke-width="2"/>`;
      if (!isOpen) s += deco(th.deco, x, y + 4, q * 7 + r * 3);
      else if (free) s += `<text x="${x}" y="${y + 5}" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="16" font-weight="700" fill="#fff" opacity="${sel ? .95 : .35}">+</text>`;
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
          `<g><rect x="${x - 46}" y="${y - hh - 58}" width="92" height="24" rx="12" fill="#3a0e12" stroke="#ff6b5a" stroke-width="2"/><text x="${x}" y="${y - hh - 41}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="#fff">\u{1F527} ${Math.ceil(b.damaged.left)} cards</text></g>`;
      }
      const cid = E.crewAt(S, ui.ci, i);
      if (cid) s += `<g class="bob" style="animation-duration:2.4s">${chibi(x + 30, y + 16, crewLook(E.crewDef(cid)), .9)}</g>`;
      if (ui.sel === i) s += `<g class="arrow"><polygon points="${pts([[x - 10, y - ART_H[b.type](L) - 34], [x + 10, y - ART_H[b.type](L) - 34], [x, y - ART_H[b.type](L) - 20]])}" fill="#ffd23f" stroke="#7a4a00" stroke-width="2"/></g>`;
      s += `</g>`;
    });

    // you, walking your rounds
    if (S.commander) {
      s += `<g>${chibi(0, 0, cmdLook(), 1.15)}<polygon points="-5,-54 5,-54 0,-47" fill="#ffd23f"/><animateMotion dur="22s" repeatCount="indefinite" path="M0,52 L84,8 L0,-38 L-84,8 Z"/></g>`;
    }
    // raiders and your shield
    if (S.raid) {
      const frac = Math.min(1, S.raid.charge / S.raid.need);
      s += `<path d="M-300,40 A300,250 0 0 1 300,40 A300,90 0 0 1 -300,40 Z" fill="#7fe6ff" opacity="${(.05 + .18 * frac).toFixed(2)}" stroke="#bff6ff" stroke-width="${1 + 3 * frac}" stroke-opacity="${(.25 + .7 * frac).toFixed(2)}"/>`;
      for (let i = 0; i < 3; i++) s += `<g class="hover" style="animation-delay:${i * .6}s"><g transform="translate(${-175 + i * 50} ${-230 + (i % 2) * 28}) scale(-1 1)">${shipArt(0, 0, .9, "cruiser").replace(/#eef2fb/g, "#ff6b5a").replace(/#b9c3da/g, "#a8323a").replace(/#7fe6ff/g, "#ffb36b")}</g></g>`;
    }
    // your fleet circling the island
    const shown = Math.min(8, S.fleet.frigate + S.fleet.cruiser + S.fleet.dread);
    if (shown) {
      s += `<g transform="translate(0 -20) scale(1 .42)">`;
      for (let i = 0; i < shown; i++) {
        const kind = i < S.fleet.dread ? "dread" : i < S.fleet.dread + S.fleet.cruiser ? "cruiser" : "frigate";
        s += `<g class="orbiter" style="animation-duration:${18 + i * 2}s;animation-delay:-${i * 3.1}s"><g transform="translate(${300 + (i % 3) * 18} 0) scale(1 2.4)">${shipArt(0, 0, .5, kind)}</g></g>`;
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
    s += `<rect x="-900" y="-700" width="2200" height="1600" fill="#070b22"/>` + starfield(7, 320, -700, -500, 1600, 1000);
    s += `<ellipse cx="300" cy="0" rx="460" ry="190" fill="url(#neb)"/><ellipse cx="-280" cy="20" rx="170" ry="120" fill="url(#neb)" opacity=".6"/>`;
    let r2 = 5;
    for (let i = 0; i < 260; i++) { r2 = (r2 * 16807) % 2147483647; const t = i / 260, a = (i % 2) * Math.PI + t * 6; s += `<circle cx="${470 + (14 + t * 200) * Math.cos(a)}" cy="${20 + (14 + t * 200) * Math.sin(a) * .4}" r="${(1.8 - t * 1.2).toFixed(2)}" fill="#ffe6b0" opacity="${(.9 - t * .6).toFixed(2)}"/>`; }
    s += `<circle cx="-380" cy="40" r="26" fill="#ffd23f" opacity=".3"/><circle cx="-380" cy="40" r="14" fill="#fff3a8"/><text x="-380" y="80" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="13" fill="#ffe7a0">Sol</text>`;
    // path
    for (let i = 1; i < E.PLANETS.length; i++) {
      const a = GPOS[E.PLANETS[i - 1].id], b = GPOS[E.PLANETS[i].id], owned = S.captured.includes(E.PLANETS[i].id);
      const isNext = next && next.id === E.PLANETS[i].id;
      s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${owned ? "#ffd23f" : isNext ? "#ffffff" : "#3a4680"}" stroke-width="${owned ? 3 : 2}" stroke-dasharray="${owned ? "0" : "6 6"}" opacity="${owned || isNext ? .9 : .6}"/>`;
    }
    E.PLANETS.forEach((p) => {
      const [x, y] = GPOS[p.id], th = THEMES[p.theme], owned = S.captured.includes(p.id), isNext = next && next.id === p.id;
      const r = p.id === "core" ? 26 : p.id === "earth" ? 15 : 12;
      s += `<g class="gnode" data-planet="${p.id}" style="cursor:${owned || isNext ? "pointer" : "default"}">`;
      if (isNext) s += `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 6}" fill="none" stroke="#fff" stroke-width="2"/>`;
      if (owned) s += `<circle cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#ffd23f" stroke-width="3"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${owned || isNext ? th.top[0] : shade(th.top[0], -.55)}"/><circle cx="${x - r * .3}" cy="${y - r * .3}" r="${r * .35}" fill="#fff" opacity="${owned || isNext ? .35 : .08}"/>`;
      if (owned) s += `<line x1="${x}" y1="${y - r}" x2="${x}" y2="${y - r - 18}" stroke="#ddd" stroke-width="2"/><polygon points="${pts([[x, y - r - 18], [x + 14, y - r - 13], [x, y - r - 8]])}" fill="#ffd23f"/>`;
      if (isNext) s += `<g transform="translate(${x} ${y - r - 22})"><rect x="-38" y="-13" width="76" height="22" rx="11" fill="#e04444" stroke="#fff" stroke-width="2"/><text y="3" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="#fff">\u{1F6E1} ${fmt(p.def)}</text></g>`;
      if (!owned && !isNext) s += `<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="12" font-weight="700" fill="#8b96c8">?</text>`;
      s += `<text x="${x}" y="${y + r + 16}" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="12" font-weight="600" fill="${owned ? "#ffe7a0" : "#fff"}">${owned || isNext ? esc(p.name) : ""}</text></g>`;
    });
    s += `<g id="fx"></g></svg>`;
    return s;
  }

  // ------------------------------------------------------------------ icons
  const ICON = {
    coin: `<svg viewBox="0 0 34 34"><circle cx="17" cy="18" r="13" fill="#e09a12"/><circle cx="17" cy="16" r="13" fill="#ffd23f"/><circle cx="17" cy="16" r="9" fill="none" stroke="#e09a12" stroke-width="2"/><text x="17" y="21" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="13" fill="#b36b00">C</text></svg>`,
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
    return `<svg viewBox="-56 -${hh} 112 ${hh + 30}"><ellipse cx="0" cy="8" rx="50" ry="18" fill="#000" opacity=".15"/>${ART[type](0, 0, L)}</svg>`;
  }


  // ------------------------------------------------------------------ people
  const SKINS = ["#f5d0b5", "#e0ac8a", "#c68a62", "#8d5a3b", "#5c3a24"];
  const HAIRS = ["#2b1d14", "#6b4226", "#c9a15a", "#d9d9d9", "#a33b2a", "#1f2a44"];
  const SUITS = ["#4dabf7", "#e03131", "#ffb21e", "#9b5de5"];
  function hashStr(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; }
  function crewLook(c) {
    const h = hashStr(c.id);
    return { skin: h % SKINS.length, hair: (h >> 3) % HAIRS.length, style: c.role === "pilot" ? 3 : (h >> 5) % 3, suit: E.ROLES[c.role].color };
  }
  const cmdLook = () => S.commander || { suit: ui.make.suit, skin: ui.make.skin, style: ui.make.style, hair: ui.make.hair };

  function hairSVG(style, col, cx, cy, r) {
    switch (style) {
      case 0: return `<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy} Q${cx + r * .3},${cy - r * .55} ${cx - r},${cy} Z" fill="${col}"/>`;
      case 1: return `<path d="M${cx - r - 1},${cy + r * .9} L${cx - r - 1},${cy} A${r + 1},${r + 1} 0 0 1 ${cx + r + 1},${cy} L${cx + r + 1},${cy + r * .9} L${cx + r * .6},${cy + r * .9} L${cx + r * .6},${cy - r * .1} Q${cx},${cy - r * .5} ${cx - r * .6},${cy - r * .1} L${cx - r * .6},${cy + r * .9} Z" fill="${col}"/>`;
      case 2: return `<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy} Q${cx},${cy - r * .4} ${cx - r},${cy} Z" fill="${col}"/><circle cx="${cx}" cy="${cy - r * 1.05}" r="${r * .42}" fill="${col}"/>`;
      default: return `<circle cx="${cx}" cy="${cy + 4}" r="${r + 3}" fill="none" stroke="#dfe8f7" stroke-width="3"/><path d="M${cx - r - 3},${cy + 4} A${r + 3},${r + 3} 0 0 1 ${cx + r + 3},${cy + 4}" fill="none" stroke="#ffffff" stroke-width="2" opacity=".7"/>`;
    }
  }
  function portrait(look, ring, size, dim) {
    const skin = SKINS[look.skin], hair = HAIRS[look.hair];
    const body = dim
      ? `<g fill="#0f1733"><circle cx="32" cy="28" r="12"/><path d="M12,60 Q14,42 32,42 Q50,42 52,60 Z"/></g><text x="32" y="33" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="14" fill="#4a5a9a">?</text>`
      : `<path d="M12,62 Q13,44 32,44 Q51,44 52,62 Z" fill="${look.suit}"/><path d="M26,44 L32,52 L38,44 Z" fill="#fff" opacity=".85"/>
        <rect x="28" y="36" width="8" height="9" fill="${skin}"/>
        <circle cx="32" cy="28" r="12" fill="${skin}"/>
        <circle cx="27.5" cy="29" r="1.8" fill="#1b1b2b"/><circle cx="36.5" cy="29" r="1.8" fill="#1b1b2b"/>
        <path d="M28.5,33.5 Q32,36.5 35.5,33.5" stroke="#1b1b2b" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        <circle cx="25" cy="32.5" r="2" fill="#ff8a8a" opacity=".35"/><circle cx="39" cy="32.5" r="2" fill="#ff8a8a" opacity=".35"/>
        ${hairSVG(look.style, hair, 32, 24, 12)}`;
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="${ring}"/><circle cx="32" cy="32" r="27" fill="${dim ? "#1a2450" : "#253a7a"}"/>${body}</svg>`;
  }
  // a little person standing on the island
  function chibi(x, y, look, sc) {
    sc = sc || 1;
    const skin = SKINS[look.skin], hair = HAIRS[look.hair];
    return `<g transform="translate(${x} ${y}) scale(${sc})"><ellipse cx="0" cy="1" rx="9" ry="3.5" fill="#000" opacity=".22"/>
      <rect x="-5" y="-11" width="4" height="11" rx="2" fill="#2a3350"/><rect x="1" y="-11" width="4" height="11" rx="2" fill="#2a3350"/>
      <rect x="-7" y="-24" width="14" height="15" rx="5" fill="${look.suit}"/><rect x="-10" y="-22" width="4" height="10" rx="2" fill="${look.suit}"/><rect x="6" y="-22" width="4" height="10" rx="2" fill="${look.suit}"/>
      <circle cx="0" cy="-31" r="7.5" fill="${skin}"/><circle cx="-2.5" cy="-31" r="1" fill="#1b1b2b"/><circle cx="2.5" cy="-31" r="1" fill="#1b1b2b"/>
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
      <div class="podstage"><svg class="podsvg shake" viewBox="0 0 120 140" width="150" height="175" aria-hidden="true">
        <ellipse cx="60" cy="128" rx="40" ry="8" fill="#000" opacity=".25"/>
        <path d="M20,70 Q20,18 60,14 Q100,18 100,70 L100,96 Q100,120 60,122 Q20,120 20,96 Z" fill="#e8edf7"/>
        <path d="M20,70 L100,70" stroke="#9aa6c4" stroke-width="4"/>
        <path d="M36,40 Q60,24 84,40 L84,58 L36,58 Z" fill="${R.color}" opacity=".9"/>
        <circle cx="60" cy="94" r="9" fill="${R.color}"/><circle class="blink" cx="60" cy="94" r="4" fill="#fff"/></svg></div>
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
        h += `<div class="ship"><svg viewBox="-30 -20 60 30">${shipArt(0, 0, .8, k)}</svg><div><div class="nm">${sh.name}</div><div class="bl">${locked ? `Needs Shipyard Lv ${sh.yard}` : `Power ${sh.power}. You have ${S.fleet[k]}.`}</div></div>` +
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
      g.innerHTML = `<circle cx="${x - 18}" cy="${y - 70}" r="9" fill="#ffd23f" stroke="#e09a12" stroke-width="2"/><text x="${x - 6}" y="${y - 65}" font-family="Fredoka, sans-serif" font-weight="700" font-size="15" fill="#fff" stroke="#7a4a00" stroke-width="3" paint-order="stroke">+${fmt(per)}</text>`;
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
