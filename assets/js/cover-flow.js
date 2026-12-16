/**
 * Vanilla JS CoverFlow mount for static HTML pages.
 * Mirrors the geometry, squircle clipping, spring physics, ambient backdrop glow,
 * and pointer/wheel/keyboard interactions of components/ui/cover-flow.tsx.
 */
(function () {
  const DEFAULT_FONT =
    '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, "Helvetica Neue", Arial, sans-serif';

  const STAGE_RATIO = 2.1807;
  const PAGE_PAD = 0.02;
  const CARD = 0.8745;
  const CARD_REFLECT = 0.74;
  const STAGE_CORNER = 0.1602;
  const STAGE_CORNER_N = 2.65;
  const CORNER_C = 0.0573;
  const CORNER_C_N = 2.5;
  const CORNER_S = 0.115;
  const CORNER_S_N = 1.9;
  const SHIFT = 0.011;
  const PERSP = 2.5;
  const SLOPE = 0.366;
  const THETA = Math.atan(2 * PERSP * SLOPE);
  const LEFT = { h: 0.48065, edges: [0.27594, 0.64944, 0.97468, 1.27] };
  const RIGHT = { h: 0.46949, edges: [0.3315, 0.6386, 0.91841, 1.2] };
  const FADE_FROM = 0.3428;
  const FADE_TO = 0.9813;
  const FLOOR = [[40, 0], [44, 3], [52, 13], [61, 43], [69, 63], [78, 77], [87, 92], [90, 100]];
  const EDGE = [[0, 100], [1.3, 88], [2.29, 76], [3.27, 60], [4.26, 40], [5.24, 16], [6.06, 0]];
  const TITLE = { size: 0.067, base: 0.8685 };
  const SUB = { size: 0.0407, base: 0.9288 };
  const LEAD = 14;
  const SPRING = 13;
  const DAMP = 0.78;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const mod = (v, n) => ((v % n) + n) % n;
  const ease = (u) => u * u * (3 - 2 * u);

  function squircle(w, h, a, n, ox = 0, oy = 0, seg = 18) {
    const r = Math.max(0, Math.min(a, w / 2, h / 2));
    const e = 2 / n;
    const pts = [];
    const put = (x, y) => pts.push(`${(x + ox).toFixed(2)} ${(y + oy).toFixed(2)}`);
    const corners = [
      (c, s) => [r - r * c, r - r * s],
      (c, s) => [w - r + r * s, r - r * c],
      (c, s) => [w - r + r * c, h - r + r * s],
      (c, s) => [r - r * s, h - r + r * c],
    ];
    for (const f of corners) {
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * (Math.PI / 2);
        const [x, y] = f(Math.pow(Math.cos(t), e), Math.pow(Math.sin(t), e));
        put(x, y);
      }
    }
    return `M ${pts.join(" L ")} Z`;
  }

  function monotone(ys) {
    const n = ys.length;
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push(ys[i + 1] - ys[i]);
    const m = [d[0]];
    for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
    m.push(d[n - 2]);
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        m[i] = t * a * d[i];
        m[i + 1] = t * b * d[i];
      }
    }
    return (u) => {
      const x = u - 1;
      if (x >= n - 1) return ys[n - 1] + m[n - 1] * (x - (n - 1));
      const i = Math.max(0, Math.floor(x));
      const t = x - i;
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * m[i + 1];
    };
  }

  function buildSide(spec, free) {
    const sin = Math.sin(THETA);
    const cos = Math.cos(THETA);
    const fo = PERSP / (PERSP - 0.5 * sin);
    const k = (2 * spec.h) / fo;
    const wo = spec.h * cos;
    const slots = spec.edges.map((e) => 0.5 + e * free - wo);
    const outer = monotone(slots);
    const x1 = slots[0];
    const m1 = outer(1.001) - outer(1) > 0 ? (outer(1.001) - outer(1)) / 0.001 : 0;
    const m0 = 2.1 * x1;
    return {
      h: spec.h,
      k,
      x: (u) => {
        if (u >= 1) return outer(u);
        const t = u;
        const t2 = t * t;
        const t3 = t2 * t;
        return (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * x1 + (t3 - t2) * m1;
      },
    };
  }

  function integrate(m, target, h) {
    const a1 = -LEAD * LEAD * (m.aim - target) - 2 * LEAD * m.aimVel;
    m.aimVel += a1 * h;
    m.aim += m.aimVel * h;
    const a2 = -SPRING * SPRING * (m.pos - m.aim) - 2 * DAMP * SPRING * m.vel;
    m.vel += a2 * h;
    m.pos += m.vel * h;
  }

  function rgbOf(hex) {
    const h = hex.replace("#", "");
    const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function mix(a, b, t) {
    const A = rgbOf(a);
    const B = rgbOf(b);
    const c = (i) => Math.round(lerp(A[i], B[i], t));
    return `rgb(${c(0)}, ${c(1)}, ${c(2)})`;
  }
  function fade(hex, a) {
    const [r, g, b] = rgbOf(hex);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let GRAIN = null;
  function grain(c, N, amount) {
    if (!GRAIN) {
      GRAIN = document.createElement("canvas");
      GRAIN.width = GRAIN.height = 256;
      const g = GRAIN.getContext("2d");
      if (g) {
        const img = g.createImageData(256, 256);
        const r = rng(11);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 128 + (r() + r() + r() - 1.5) * 110;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      }
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "overlay";
    c.globalAlpha = amount;
    const s = Math.max(1, N / 1000) * 256;
    for (let y = 0; y < N; y += s) for (let x = 0; x < N; x += s) c.drawImage(GRAIN, x, y, s, s);
    c.restore();
  }

  function vgrad(c, stops, x0 = 0, y0 = 0, x1 = 0, y1 = 1) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [o, col] of stops) g.addColorStop(o, col);
    return g;
  }
  function radial(c, x, y, r, stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, col] of stops) g.addColorStop(o, col);
    return g;
  }
  function disc(c, x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function drawType(c, N, str, x, y, size, color, opts) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.font = `${opts.weight || 500} ${size * N}px ${opts.font}`;
    c.fillStyle = color;
    c.textBaseline = "alphabetic";
    const track = (opts.track || 0) * size * N;
    const widths = [...str].map((ch) => c.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + track * (str.length - 1);
    let px = x * N - (opts.align === "center" ? total / 2 : opts.align === "right" ? total : 0);
    [...str].forEach((ch, i) => {
      c.fillText(ch, px, y * N);
      px += widths[i] + track;
    });
    c.restore();
  }
  function ridge(c, base, waves, fill) {
    c.beginPath();
    c.moveTo(-0.01, 1.01);
    for (let i = 0; i <= 120; i++) {
      const x = i / 120;
      let y = base;
      for (const [a, f, p] of waves) y += a * Math.sin(Math.PI * 2 * (f * x + p));
      c.lineTo(x, y);
    }
    c.lineTo(1.01, 1.01);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function ridgeY(base, waves, x) {
    let y = base;
    for (const [a, f, p] of waves) y += a * Math.sin(Math.PI * 2 * (f * x + p));
    return y;
  }
  function flower(c, x, y, r, petals, col, mid, rot, shade) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    for (let i = 0; i < petals; i++) {
      c.save();
      c.rotate((i / petals) * Math.PI * 2);
      c.beginPath();
      c.ellipse(0, -r * 0.56, r * (petals > 8 ? 0.17 : 0.34), r * 0.5, 0, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
      if (shade) {
        c.beginPath();
        c.ellipse(0, -r * 0.42, r * (petals > 8 ? 0.05 : 0.1), r * 0.3, 0, 0, Math.PI * 2);
        c.fillStyle = shade;
        c.fill();
      }
      c.restore();
    }
    disc(c, 0, 0, r * 0.28, mid);
    disc(c, -r * 0.07, -r * 0.08, r * 0.1, "rgba(255, 255, 255, 0.35)");
    c.restore();
  }
  function leaf(c, x, y, len, ang, col) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.35, -len * 0.22, len, 0);
    c.quadraticCurveTo(len * 0.35, len * 0.22, 0, 0);
    c.fillStyle = col;
    c.fill();
    c.restore();
  }
  function cloud(c, x, y, w, col, shade, r) {
    const puffs = 7;
    c.fillStyle = shade;
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1);
      const pr = w * (0.12 + 0.14 * Math.sin(Math.PI * t)) * (0.85 + r() * 0.3);
      disc(c, x + (t - 0.5) * w * 0.9, y + w * 0.02, pr, shade);
    }
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1);
      const pr = w * (0.11 + 0.14 * Math.sin(Math.PI * t)) * (0.85 + r() * 0.3);
      disc(c, x + (t - 0.5) * w * 0.9, y - pr * 0.15, pr, col);
    }
    c.fillRect(x - w * 0.45, y - 0.001, w * 0.9, w * 0.06);
  }

  const ART = {
    "meadow-hum": (c, N) => {
      const r = rng(4);
      const sky = "#f8ecd5", skyLow = "#fbdcb6", sun = "#ffc94d", sunRing = "#ffe3a1";
      const hills = ["#b9d6a6", "#8fc27f", "#5fa863", "#3f8d4b"];
      const deep = "#24502e", trunk = "#6b4c36", canopy = "#2f7a4c", canopyLit = "#56a065";
      c.fillStyle = vgrad(c, [[0, sky], [0.62, skyLow]]);
      c.fillRect(0, 0, 1, 1);
      c.fillStyle = radial(c, 0.68, 0.33, 0.42, [[0, fade(sunRing, 0.7)], [0.45, fade(sunRing, 0.18)], [1, fade(sunRing, 0)]]);
      c.fillRect(0, 0, 1, 1);
      for (const [rr, a] of [[0.24, 0.35], [0.19, 0.5]]) disc(c, 0.68, 0.33, rr, fade(sunRing, a));
      disc(c, 0.68, 0.33, 0.145, sun);
      cloud(c, 0.2, 0.2, 0.3, "#fffaf0", "#f3e2c6", r);
      cloud(c, 0.9, 0.44, 0.22, "#fffaf0", "#f3e2c6", r);
      c.strokeStyle = "#5a4a3c";
      c.lineWidth = 0.004;
      c.lineCap = "round";
      for (const [bx, by, s] of [[0.42, 0.2, 0.022], [0.47, 0.17, 0.016], [0.51, 0.215, 0.012]]) {
        c.beginPath();
        c.moveTo(bx - s, by);
        c.quadraticCurveTo(bx - s * 0.45, by - s * 0.7, bx, by);
        c.quadraticCurveTo(bx + s * 0.45, by - s * 0.7, bx + s, by);
        c.stroke();
      }
      const waves = [
        [[0.03, 0.8, 0.1], [0.012, 2.1, 0.4]],
        [[0.035, 0.9, 0.55], [0.014, 2.4, 0.2]],
        [[0.04, 0.7, 0.85], [0.012, 2.8, 0.1]],
        [[0.03, 0.9, 0.3], [0.01, 3.1, 0.7]],
      ];
      const bases = [0.53, 0.6, 0.69, 0.8];
      hills.forEach((col, i) => {
        ridge(c, bases[i], waves[i], vgrad(c, [[bases[i] - 0.06, mix(col, "#ffffff", 0.14)], [Math.min(1, bases[i] + 0.3), mix(col, deep, 0.18)]]));
        if (i === 1 || i === 2) {
          c.save();
          c.globalAlpha = 0.28;
          c.strokeStyle = mix(col, "#ffffff", 0.45);
          c.lineWidth = 0.0035;
          for (let k = 1; k <= 5; k++) {
            c.beginPath();
            for (let s = 0; s <= 60; s++) {
              const x = s / 60;
              const y = ridgeY(bases[i], waves[i], x) + k * 0.016 + k * k * 0.002;
              if (s) c.lineTo(x, y); else c.moveTo(x, y);
            }
            c.stroke();
          }
          c.restore();
        }
        if (i === 1) {
          for (const [tx, s] of [[0.08, 1], [0.14, 0.75], [0.33, 0.9], [0.78, 1.1], [0.86, 0.8]]) {
            const ty = ridgeY(bases[i], waves[i], tx) + 0.012;
            c.fillStyle = trunk;
            c.fillRect(tx - 0.004 * s, ty - 0.05 * s, 0.008 * s, 0.05 * s);
            disc(c, tx, ty - 0.065 * s, 0.035 * s, canopy);
            disc(c, tx - 0.01 * s, ty - 0.075 * s, 0.018 * s, canopyLit);
          }
        }
        if (i === 2) {
          const cols = ["#f48fb1", "#ffd166", "#ffffff", "#c39bf5"];
          for (let j = 0; j < 130; j++) {
            const fx = r(), fy = ridgeY(bases[i], waves[i], fx) + 0.015 + r() * 0.12;
            if (fx > 0.24 && fx < 0.76 && fy > 0.79) continue;
            flower(c, fx, fy, 0.008 + r() * 0.006, 5, cols[j % cols.length], "#f2a93b", r() * 3);
          }
        }
      });
      c.strokeStyle = mix(hills[3], deep, 0.3);
      c.lineWidth = 0.0024;
      c.lineCap = "round";
      for (let j = 0; j < 90; j++) {
        const gx = r(), gy = ridgeY(bases[3], waves[3], gx) + 0.03 + r() * 0.18;
        const tall = 0.012 + r() * 0.012, lean = (r() - 0.5) * 0.006;
        for (let b = -1; b <= 1; b++) {
          c.beginPath();
          c.moveTo(gx, gy);
          c.quadraticCurveTo(gx + b * 0.003 + lean, gy - tall * 0.6, gx + b * 0.006 + lean * 2, gy - tall * (b ? 0.8 : 1));
          c.stroke();
        }
      }
      const fcols = [["#f48fb1", "#f6b93b"], ["#ffd166", "#e07a2e"], ["#ffffff", "#f6b93b"], ["#f39a4a", "#9b4b1f"], ["#b48cf0", "#f6d365"]];
      for (let j = 0; j < 44; j++) {
        const fx = r(), fy = ridgeY(bases[3], waves[3], fx) + 0.035 + r() * 0.15;
        const [col, mid] = fcols[j % fcols.length];
        if (fx > 0.22 && fx < 0.78 && fy > 0.78) continue;
        c.strokeStyle = "#2f6f3a";
        c.lineWidth = 0.004;
        c.beginPath();
        c.moveTo(fx, fy);
        c.lineTo(fx + 0.004, fy + 0.05);
        c.stroke();
        leaf(c, fx + 0.002, fy + 0.03, 0.025, -0.5, "#3a7d40");
        flower(c, fx, fy, 0.018 + r() * 0.012, 5 + (j % 3 === 0 ? 3 : 0), col, mid, r() * 3, fade("#ffffff", 0.18));
      }
      for (const [lx, ly, lh, lean] of [[0.9, 0.9, 0.2, 0.15], [0.95, 0.86, 0.17, 0.25], [0.86, 0.94, 0.15, -0.05], [0.04, 0.82, 0.14, -0.2], [0.1, 0.84, 0.12, -0.05]]) {
        c.strokeStyle = "#2f6f3a";
        c.lineWidth = 0.004;
        c.beginPath();
        c.moveTo(lx, ly + lh * 0.3);
        c.lineTo(lx + lean * lh, ly - lh);
        c.stroke();
        for (let k = 0; k < 9; k++) {
          const t = k / 9;
          const px = lx + lean * lh * (1 - t * 0.9) + (k % 2 ? 0.006 : -0.006), py = ly - lh + t * lh * 0.9;
          c.beginPath();
          c.ellipse(px, py, 0.007 * (0.6 + t * 0.5), 0.011 * (0.6 + t * 0.5), (k % 2 ? 0.5 : -0.5), 0, Math.PI * 2);
          c.fillStyle = k % 3 ? "#9b7be0" : "#7e5cc9";
          c.fill();
        }
      }
      const big = [
        [0.07, 0.95, 0.1, 8, "#f48fb1", "#d9577f"],
        [0.27, 1.02, 0.08, 5, "#ffd166", "#e07a2e"],
        [0.93, 0.9, 0.09, 12, "#ffffff", "#f6b93b"],
        [0.72, 1.03, 0.095, 6, "#f39a4a", "#9b4b1f"],
      ];
      for (const [bx, by, br, p, col, mid] of big) {
        leaf(c, bx, by + br * 0.6, br * 1.6, -2.4, "#2f6f3a");
        leaf(c, bx, by + br * 0.6, br * 1.5, -0.6, "#3a7d40");
        flower(c, bx, by, br, p, col, mid, 0.3, fade("#ffffff", 0.2));
      }
      grain(c, N, 0.09);
    },
    "rose-static": (c, N, font) => {
      const pink = "#d8a6b3", pinkLow = "#ad7a8c", ink = "#2a1f24", inkDeep = "#150f12", rim = "#f7dce4";
      c.fillStyle = vgrad(c, [[0, pink], [1, pinkLow]]);
      c.fillRect(0, 0, 1, 1);
      c.fillStyle = fade("#ffffff", 0.035);
      for (let y = 0; y < 1; y += 1 / 160) c.fillRect(0, y, 1, 0.5 / 160);
      disc(c, 0.565, 0.585, 0.338, rim);
      disc(c, 0.575, 0.597, 0.338, radial(c, 0.5, 0.5, 0.45, [[0, ink], [1, inkDeep]]));
      disc(c, 0.575, 0.597, 0.338, radial(c, 0.45, 0.42, 0.3, [[0, fade(pink, 0.18)], [1, fade(pink, 0)]]));
      drawType(c, N, "CEBU 01", 0.075, 0.12, 0.034, ink, { weight: 600, track: 0.32, font });
      drawType(c, N, "DAY 01", 0.925, 0.12, 0.022, ink, { weight: 500, track: 0.2, align: "right", font });
      grain(c, N, 0.16);
    },
    "amber-room": (c, N) => {
      const r = rng(9);
      const cream = "#efdfbd", creamLow = "#dcc497", wall = "#a8653b", wallLow = "#723d22", floor = "#43230f", glass = "#fdf5e3", glassLow = "#efd8ad", leafCol = "#2f3b22";
      c.fillStyle = vgrad(c, [[0, cream], [1, creamLow]], 0, 0, 0, 0.24);
      c.fillRect(0, 0, 1, 0.24);
      c.fillStyle = vgrad(c, [[0, wall], [1, wallLow]], 0, 0.24, 0, 0.86);
      c.fillRect(0, 0.24, 1, 0.62);
      c.fillStyle = fade(floor, 1);
      c.fillRect(0, 0.86, 1, 0.14);
      c.fillStyle = fade(creamLow, 0.9);
      c.fillRect(0, 0.235, 1, 0.012);
      const patch = (dx, a, grow) => {
        c.beginPath();
        c.moveTo(0.18 + dx - grow, 0.5 - grow);
        c.lineTo(0.44 + dx + grow, 0.47 - grow);
        c.lineTo(0.4 + dx + grow, 0.98 + grow);
        c.lineTo(0.05 + dx - grow, 1.0 + grow);
        c.closePath();
        c.fillStyle = fade("#e9a46a", a);
        c.fill();
      };
      for (let i = 0; i < 6; i++) patch(0, 0.07, 0.012 * (5 - i));
      const wx = 0.56, ww = 0.28, wy = 0.34, wb = 0.78;
      c.beginPath();
      c.moveTo(wx, wb);
      c.lineTo(wx, wy + ww / 2);
      c.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
      c.lineTo(wx + ww, wb);
      c.closePath();
      c.fillStyle = vgrad(c, [[0, glass], [1, glassLow]], 0, wy, 0, wb);
      c.fill();
      c.strokeStyle = wallLow;
      c.lineWidth = 0.011;
      c.beginPath();
      c.moveTo(wx + ww / 2, wy);
      c.lineTo(wx + ww / 2, wb);
      c.moveTo(wx, 0.6);
      c.lineTo(wx + ww, 0.6);
      c.stroke();
      c.fillStyle = mix(wallLow, floor, 0.4);
      c.fillRect(wx - 0.015, wb, ww + 0.03, 0.018);
      c.fillStyle = "#5a2f18";
      c.beginPath();
      c.moveTo(0.1, 0.86);
      c.lineTo(0.22, 0.86);
      c.lineTo(0.2, 0.97);
      c.lineTo(0.12, 0.97);
      c.closePath();
      c.fill();
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.2;
        leaf(c, 0.16, 0.86, 0.1 + r() * 0.16, a, i % 2 ? leafCol : mix(leafCol, "#556b34", 0.5));
      }
      grain(c, N, 0.12);
    },
    "high-kite": (c, N) => {
      const r = rng(21);
      const top = "#2a62c9", mid = "#5d97e3", low = "#acd0f4", white = "#ffffff", shade = "#c9dcf2", red = "#ef5136", gold = "#f7b331", spar = "#5b2b1a";
      c.fillStyle = vgrad(c, [[0, top], [0.55, mid], [1, low]]);
      c.fillRect(0, 0, 1, 1);
      const bank = (cx, cy, w, h, count) => {
        const puffs = [];
        for (let i = 0; i < count; i++) {
          const t = i / Math.max(1, count - 1);
          const rr = (0.025 + r() * 0.05) * (0.55 + Math.sin(Math.PI * t) * 0.7);
          puffs.push([cx + (t - 0.5) * w + (r() - 0.5) * 0.02, cy - Math.sin(Math.PI * t) * h * (0.4 + r() * 0.6), rr]);
        }
        for (const [x, y, rr] of puffs) disc(c, x + rr * 0.08, y + rr * 0.22, rr, shade);
        for (const [x, y, rr] of puffs) disc(c, x, y, rr * 0.94, white);
        for (const [x, y, rr] of puffs) disc(c, x - rr * 0.2, y - rr * 0.25, rr * 0.5, fade(white, 0.6));
        if (w > 1) {
          c.fillStyle = shade;
          c.fillRect(cx - w / 2, cy, w, h * 0.6);
          c.fillStyle = white;
          c.fillRect(cx - w / 2, cy + h * 0.6, w, 1);
        }
      };
      bank(0.24, 0.3, 0.3, 0.07, 9);
      bank(0.86, 0.6, 0.22, 0.05, 7);
      bank(0.5, 0.92, 1.25, 0.14, 26);
      c.strokeStyle = fade(white, 0.75);
      c.lineWidth = 0.0028;
      c.beginPath();
      c.moveTo(0.63, 0.47);
      c.bezierCurveTo(0.55, 0.62, 0.32, 0.72, 0.12, 1.02);
      c.stroke();
      c.strokeStyle = fade(spar, 0.7);
      c.beginPath();
      c.moveTo(0.63, 0.47);
      for (let i = 1; i <= 30; i++) c.lineTo(0.63 + Math.sin(i * 0.5) * 0.02, 0.47 + i * 0.008);
      c.stroke();
      for (let i = 1; i <= 4; i++) {
        const y = 0.47 + i * 0.055, x = 0.63 + Math.sin(i * 3.4) * 0.02;
        c.fillStyle = i % 2 ? red : white;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 0.018, y - 0.01);
        c.lineTo(x - 0.018, y + 0.01);
        c.closePath();
        c.moveTo(x, y);
        c.lineTo(x + 0.018, y - 0.01);
        c.lineTo(x + 0.018, y + 0.01);
        c.closePath();
        c.fill();
      }
      c.save();
      c.translate(0.63, 0.33);
      c.rotate(0.22);
      const kw = 0.085, kt = 0.1, kb = 0.15;
      const quad = (pts, col) => {
        c.beginPath();
        c.moveTo(0, 0);
        pts.forEach(([x, y]) => c.lineTo(x, y));
        c.closePath();
        c.fillStyle = col;
        c.fill();
      };
      quad([[0, -kt], [-kw, 0]], red);
      quad([[0, -kt], [kw, 0]], gold);
      quad([[kw, 0], [0, kb]], red);
      quad([[-kw, 0], [0, kb]], gold);
      c.strokeStyle = spar;
      c.lineWidth = 0.004;
      c.beginPath();
      c.moveTo(0, -kt);
      c.lineTo(0, kb);
      c.moveTo(-kw, 0);
      c.lineTo(kw, 0);
      c.stroke();
      c.restore();
      grain(c, N, 0.07);
    },
    "blue-hour": (c, N) => {
      const r = rng(33);
      const top = "#061638", mid = "#0f3a88", low = "#2f74d4", glowCol = "#5f9bea", hill = "#04102a", moon = "#f4f0dd", warm = "#ffc56b";
      const sky = vgrad(c, [[0, top], [0.5, mid], [0.88, low], [1, glowCol]]);
      c.fillStyle = sky;
      c.fillRect(0, 0, 1, 1);
      for (let i = 0; i < 110; i++) {
        const y = r() * 0.6;
        disc(c, r(), y, 0.001 + r() * 0.0025, fade("#ffffff", (0.25 + r() * 0.6) * (1 - y)));
      }
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.ellipse(r(), 0.45 + r() * 0.35, 0.18 + r() * 0.2, 0.012 + r() * 0.012, 0, 0, Math.PI * 2);
        c.fillStyle = fade("#9cc2f5", 0.1 + r() * 0.12);
        c.fill();
      }
      disc(c, 0.74, 0.24, 0.065, moon);
      disc(c, 0.765, 0.225, 0.06, sky);
      c.beginPath();
      c.moveTo(-0.01, 1.01);
      c.lineTo(-0.01, 0.6);
      c.bezierCurveTo(0.1, 0.5, 0.26, 0.5, 0.36, 0.62);
      c.bezierCurveTo(0.46, 0.74, 0.58, 0.9, 0.7, 1.01);
      c.closePath();
      c.fillStyle = hill;
      c.fill();
      c.fillStyle = radial(c, 0.215, 0.535, 0.09, [[0, fade(warm, 0.35)], [1, fade(warm, 0)]]);
      c.fillRect(0.1, 0.43, 0.24, 0.24);
      c.fillStyle = hill;
      c.beginPath();
      c.moveTo(0.18, 0.56);
      c.lineTo(0.18, 0.53);
      c.lineTo(0.215, 0.505);
      c.lineTo(0.25, 0.53);
      c.lineTo(0.25, 0.56);
      c.closePath();
      c.fill();
      c.fillStyle = warm;
      c.fillRect(0.207, 0.535, 0.016, 0.014);
      grain(c, N, 0.08);
    },
    "open-door": (c, N, font) => {
      const paper = "#f4f3ef", paperShade = "#dedcd5", door = "#1a1817", doorWarm = "#3d2b20", light = "#d8b083", ink = "#1d1b1a", inkSoft = "#8a8780";
      c.fillStyle = vgrad(c, [[0, paperShade], [0.45, paper], [1, paper]], 0, 0, 1, 0);
      c.fillRect(0, 0, 1, 1);
      c.fillStyle = vgrad(c, [[0, fade(paperShade, 0)], [1, fade(paperShade, 0.75)]], 0, 0.55, 0, 1);
      c.fillRect(0, 0.55, 1, 0.45);
      c.beginPath();
      c.moveTo(0.34, 0.8);
      c.lineTo(0.62, 0.8);
      c.lineTo(0.5, 0.86);
      c.lineTo(0.2, 0.86);
      c.closePath();
      c.fillStyle = fade(paperShade, 0.9);
      c.fill();
      c.fillStyle = door;
      c.fillRect(0.08, 0.17, 0.26, 0.63);
      c.fillStyle = vgrad(c, [[0, fade(doorWarm, 0)], [1, doorWarm]], 0, 0.4, 0, 0.8);
      c.fillRect(0.1, 0.19, 0.22, 0.61);
      c.fillStyle = light;
      c.fillRect(0.2, 0.3, 0.05, 0.07);
      c.fillStyle = fade(light, 0.25);
      c.fillRect(0.19, 0.29, 0.07, 0.09);
      drawType(c, N, "CEBU TOUR", 0.92, 0.12, 0.03, ink, { weight: 600, track: 0.34, align: "right", font });
      drawType(c, N, "FRAME 06", 0.92, 0.16, 0.02, inkSoft, { weight: 500, track: 0.3, align: "right", font });
      grain(c, N, 0.05);
    },
    "ember-season": (c, N) => {
      const r = rng(52);
      const night = "#120905", deep = "#7c2c0d", core = "#e86c2a", spark = "#ffbf66", hot = "#ff6a2a";
      c.fillStyle = night;
      c.fillRect(0, 0, 1, 1);
      c.fillStyle = radial(c, 0.44, 0.62, 0.62, [[0, fade(deep, 0.95)], [0.55, fade(deep, 0.35)], [1, fade(deep, 0)]]);
      c.fillRect(0, 0, 1, 1);
      c.fillStyle = radial(c, 0.42, 0.66, 0.22, [[0, fade(core, 0.65)], [1, fade(core, 0)]]);
      c.fillRect(0, 0, 1, 1);
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 150; i++) {
        const x = 0.44 + (r() - 0.5) * 0.9 * (0.4 + r()), y = 0.15 + r() * 0.85;
        const s = 0.0015 + Math.pow(r(), 3) * 0.009;
        const col = mix(spark, hot, r());
        disc(c, x, y, s * 4, radial(c, x, y, s * 4, [[0, fade(spark, 0.25)], [1, fade(spark, 0)]]));
        disc(c, x, y, s, col);
        if (r() > 0.7) {
          c.strokeStyle = fade(spark, 0.35);
          c.lineWidth = s * 0.8;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + (r() - 0.5) * 0.02, y + 0.02 + r() * 0.03);
          c.stroke();
        }
      }
      c.restore();
      c.fillStyle = radial(c, 0.5, 0.5, 0.75, [[0.55, fade(night, 0)], [1, fade(night, 0.85)]]);
      c.fillRect(0, 0, 1, 1);
      grain(c, N, 0.18);
    },
    "paper-comets": (c, N, font) => {
      const r = rng(64);
      const paper = "#f1eadb", pink = "#ff4f93", teal = "#17969a";
      c.fillStyle = paper;
      c.fillRect(0, 0, 1, 1);
      c.strokeStyle = fade("#b9a98a", 0.18);
      c.lineWidth = 0.0012;
      for (let i = 0; i < 260; i++) {
        const x = r(), y = r(), a = r() * Math.PI;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * 0.012, y + Math.sin(a) * 0.012);
        c.stroke();
      }
      c.save();
      c.globalCompositeOperation = "multiply";
      const comet = (x, y, rr, len, ang, col) => {
        c.save();
        c.translate(x, y);
        c.rotate(ang);
        c.beginPath();
        c.moveTo(0, -rr);
        c.quadraticCurveTo(-len * 0.5, -rr * 0.6, -len, 0);
        c.quadraticCurveTo(-len * 0.5, rr * 0.6, 0, rr);
        c.arc(0, 0, rr, Math.PI / 2, -Math.PI / 2, true);
        c.closePath();
        c.fillStyle = col;
        c.fill();
        c.restore();
      };
      comet(0.66, 0.42, 0.13, 0.62, 0.62, pink);
      comet(0.36, 0.7, 0.07, 0.36, 0.62, teal);
      comet(0.84, 0.82, 0.045, 0.22, 0.62, pink);
      for (let y = 0.05; y < 0.95; y += 0.018) {
        for (let x = 0.05; x < 0.95; x += 0.018) {
          const d = Math.hypot(x - 0.69, y - 0.45);
          const s = clamp(0.17 - d, 0, 0.17) / 0.17;
          if (s > 0.02) disc(c, x, y, 0.0075 * Math.sqrt(s), teal);
        }
      }
      c.restore();
      for (let i = 0; i < 9; i++) {
        const x = 0.08 + r() * 0.84, y = 0.06 + r() * 0.5, s = 0.008 + r() * 0.012;
        c.fillStyle = i % 2 ? pink : teal;
        c.beginPath();
        c.moveTo(x, y - s);
        c.quadraticCurveTo(x, y, x + s, y);
        c.quadraticCurveTo(x, y, x, y + s);
        c.quadraticCurveTo(x, y, x - s, y);
        c.quadraticCurveTo(x, y, x, y - s);
        c.fill();
      }
      drawType(c, N, "CEBU MEMORIES", 0.07, 0.93, 0.052, teal, { weight: 800, track: 0.04, font });
      grain(c, N, 0.1);
    },
    glasshouse: (c, N) => {
      const base = "#1b0a3a", violet = "#7a2ff0", lime = "#b8f23a", cyan = "#25c7e8", rose = "#ff6fb1";
      const field = document.createElement("canvas");
      field.width = field.height = Math.max(64, Math.round(N / 2));
      const f = field.getContext("2d");
      if (!f) return;
      f.scale(field.width, field.width);
      f.fillStyle = base;
      f.fillRect(0, 0, 1, 1);
      f.globalCompositeOperation = "screen";
      const blob = (x, y, rr, col, a) => {
        f.fillStyle = radial(f, x, y, rr, [[0, fade(col, a)], [1, fade(col, 0)]]);
        f.fillRect(0, 0, 1, 1);
      };
      blob(0.22, 0.28, 0.7, violet, 0.95);
      blob(0.82, 0.78, 0.5, lime, 0.8);
      blob(0.8, 0.16, 0.42, cyan, 0.85);
      blob(0.12, 0.88, 0.4, rose, 0.7);
      c.drawImage(field, 0, 0, 1, 1);
      c.save();
      c.beginPath();
      c.arc(0.5, 0.52, 0.24, 0, Math.PI * 2);
      c.clip();
      c.translate(0.5, 0.52);
      c.scale(-1.35, 1.35);
      c.drawImage(field, -0.5, -0.5, 1, 1);
      c.restore();
      disc(c, 0.5, 0.52, 0.24, radial(c, 0.42, 0.42, 0.34, [[0, fade("#ffffff", 0.32)], [0.5, fade("#ffffff", 0.04)], [1, fade(base, 0.25)]]));
      c.strokeStyle = fade("#ffffff", 0.35);
      c.lineWidth = 0.003;
      c.beginPath();
      c.arc(0.5, 0.52, 0.2385, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.ellipse(0.43, 0.41, 0.06, 0.03, -0.6, 0, Math.PI * 2);
      c.fillStyle = fade("#ffffff", 0.7);
      c.fill();
      c.beginPath();
      c.ellipse(0.5, 0.79, 0.17, 0.02, 0, 0, Math.PI * 2);
      c.fillStyle = fade(base, 0.35);
      c.fill();
      grain(c, N, 0.06);
    },
    "tidal-lines": (c, N, font) => {
      const sea = "#0e4b5a", seaLow = "#093642", cream = "#f2e6d0", sun = "#f38b3c";
      c.fillStyle = vgrad(c, [[0, sea], [1, seaLow]]);
      c.fillRect(0, 0, 1, 1);
      c.strokeStyle = cream;
      let i = 0;
      for (let rr = 0.16; rr < 0.86; rr += 0.055) {
        c.lineWidth = i % 3 === 0 ? 0.014 : 0.0045;
        c.beginPath();
        c.arc(-0.02, 1.04, rr, -Math.PI / 2, 0);
        c.stroke();
        i++;
      }
      disc(c, 0.77, 0.3, 0.088, sun);
      c.fillStyle = fade(cream, 0.6);
      c.fillRect(0.075, 0.18, 0.2, 0.003);
      drawType(c, N, "CEBU COAST", 0.075, 0.115, 0.034, cream, { weight: 600, track: 0.24, font });
      drawType(c, N, "FRAME 10", 0.075, 0.155, 0.022, fade(cream, 0.7), { weight: 500, track: 0.2, font });
      grain(c, N, 0.1);
    },
  };

  function paintArt(canvas, art, N, font) {
    if (canvas.width !== N) { canvas.width = N; canvas.height = N; }
    const c = canvas.getContext("2d");
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, N, N);
    c.save();
    c.scale(N, N);
    (ART[art] || ART["meadow-hum"])(c, N, font);
    c.restore();
  }

  function glow(src, w, h, out) {
    if (!w || !h) return;
    try {
      const s = Math.min(w, h);
      const mid = document.createElement("canvas");
      mid.width = mid.height = 80;
      const m = mid.getContext("2d");
      const tiny = document.createElement("canvas");
      tiny.width = tiny.height = 20;
      const t = tiny.getContext("2d");
      const o = out.getContext("2d");
      if (!m || !t || !o) return;
      m.imageSmoothingQuality = "high";
      m.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 80, 80);
      t.imageSmoothingQuality = "high";
      t.drawImage(mid, 0, 0, 20, 20);
      out.width = out.height = 64;
      o.imageSmoothingQuality = "high";
      if ("filter" in o) o.filter = "saturate(1.7)";
      o.drawImage(tiny, 0, 0, 64, 64);
      if ("filter" in o) o.filter = "none";
      o.fillStyle = "rgba(0, 0, 0, 0.915)";
      o.fillRect(0, 0, 64, 64);
    } catch {
      // Ignore cross-origin canvas taint if remote images lack CORS
    }
  }

  function computeLayout(W, H, reflect) {
    const padX = W >= 600 ? W * PAGE_PAD : lerp(12, 600 * PAGE_PAD, clamp((W - 375) / 225, 0, 1));
    const padY = 12;
    const availW = Math.max(40, W - 2 * padX);
    const availH = Math.max(40, H - 2 * padY);
    const ratio = lerp(1.22, STAGE_RATIO, smooth(340, 560, availW));
    let sw = availW;
    let sh = sw / ratio;
    if (sh > availH) { sh = availH; sw = Math.min(availW, sh * ratio); }
    sw = Math.round(sw);
    sh = Math.round(sh);
    const sx = Math.round((W - sw) / 2 + W * 0.0005);
    const sy = Math.round((H - sh) / 2);
    const S = sh * (reflect ? CARD_REFLECT : CARD);
    const cx = sw / 2 + SHIFT * S;
    const cy = reflect ? sh * 0.43 : sh / 2;
    const free = Math.max(0, (sw / 2 - S / 2) / S);
    return { W, H, sx, sy, sw, sh, S, cx, cy, free, reflect, left: buildSide(LEFT, free), right: buildSide(RIGHT, free) };
  }

  function pose(L, o, swayDeg) {
    const side = o < 0 ? L.left : L.right;
    const sgn = o < 0 ? -1 : 1;
    const u = Math.abs(o);
    const e = u >= 1 ? 1 : ease(u);
    const theta = THETA * e + (swayDeg * Math.PI / 180) * e;
    const h = 0.5 + (side.h - 0.5) * e;
    const sin = Math.sin(theta);
    const fo = PERSP / (PERSP - 0.5 * sin);
    const k = (2 * h) / fo;
    const x = sgn * side.x(u);
    return { u, sgn, theta, k, x, e, fo };
  }

  function mountCoverFlow(container, options = {}) {
    const items = options.items || [];
    const n = items.length;
    if (!container || !n) return;

    const cfg = {
      defaultIndex: options.defaultIndex ?? 0,
      autoplay: options.autoplay ?? true,
      interval: options.interval ?? 3.5,
      loop: options.loop ?? true,
      stageColor: options.stageColor ?? "#060608",
      pageColor: options.pageColor ?? "#050505",
      accent: options.accent ?? "#00F3FF",
      captionColor: options.captionColor ?? "#ffffff",
      showReflection: options.showReflection ?? true,
      showCaptions: options.showCaptions ?? true,
      sway: options.sway ?? 1,
      wheel: options.wheel ?? true,
      font: options.font ?? DEFAULT_FONT,
      ariaLabel: options.ariaLabel ?? "Cebu Tour Photo Gallery",
    };

    const start = mod(Math.round(cfg.defaultIndex), n);
    let active = start;
    let layout = null;
    let baseline = 0.86;
    let focusRing = false;

    const st = {
      pos: start, vel: 0, aim: start, aimVel: 0, target: start, emitted: start,
      dragging: false, moved: false, startX: 0, startPos: 0, downCard: -1, samples: [],
      wheelAt: 0, wheelAcc: 0, wheelStep: 0, wheelLast: 0, wheelTimer: 0,
      hover: false, focus: false, visible: true, hidden: false,
      reduced: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false,
      raf: 0, last: 0, t0: performance.now(), autoAt: performance.now() + cfg.interval * 1000,
      clipCache: [],
    };

    container.innerHTML = "";
    container.setAttribute("role", "region");
    container.setAttribute("aria-roledescription", "carousel");
    container.setAttribute("aria-label", cfg.ariaLabel);
    container.tabIndex = 0;
    Object.assign(container.style, {
      position: "relative",
      width: "100%",
      height: "100%",
      minHeight: "360px",
      background: cfg.pageColor,
      overflow: "hidden",
      outline: "none",
      WebkitTapHighlightColor: "transparent",
    });

    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    Object.assign(probe.style, {
      position: "absolute", left: "-9999px", top: "0", fontFamily: cfg.font,
      fontSize: "100px", lineHeight: "1", whiteSpace: "nowrap", visibility: "hidden",
    });
    probe.innerHTML = '<span style="display:inline-block;vertical-align:top">H</span><span style="display:inline-block;width:1px;height:0;vertical-align:baseline"></span>';
    container.appendChild(probe);

    const bSpan1 = probe.firstElementChild;
    const bSpan2 = probe.lastElementChild;
    if (bSpan1 && bSpan2) {
      const b = bSpan2.getBoundingClientRect().top - bSpan1.getBoundingClientRect().top;
      if (b > 0) baseline = b / 100;
    }

    const svgNS = "http://www.w3.org/2000/svg";
    const ringSvg = document.createElementNS(svgNS, "svg");
    ringSvg.setAttribute("aria-hidden", "true");
    Object.assign(ringSvg.style, { position: "absolute", pointerEvents: "none", opacity: "0", transition: "opacity 160ms ease" });
    const ringPath = document.createElementNS(svgNS, "path");
    ringPath.setAttribute("fill", "none");
    ringPath.setAttribute("stroke", cfg.accent);
    ringPath.setAttribute("stroke-width", "2.5");
    ringSvg.appendChild(ringPath);
    container.appendChild(ringSvg);

    const stage = document.createElement("div");
    Object.assign(stage.style, {
      position: "absolute",
      background: cfg.stageColor,
      touchAction: "pan-y",
      userSelect: "none",
      WebkitUserSelect: "none",
      cursor: "grab",
      isolation: "isolate",
    });
    container.appendChild(stage);

    const backdrop = document.createElement("div");
    backdrop.setAttribute("aria-hidden", "true");
    Object.assign(backdrop.style, { position: "absolute", inset: "0", overflow: "hidden" });
    stage.appendChild(backdrop);

    const backRefs = [];
    const backArtRefs = [];
    items.forEach(() => {
      const div = document.createElement("div");
      Object.assign(div.style, { position: "absolute", opacity: "0", visibility: "hidden" });
      const cv = document.createElement("canvas");
      Object.assign(cv.style, { width: "100%", height: "100%", display: "block" });
      div.appendChild(cv);
      backdrop.appendChild(div);
      backRefs.push(div);
      backArtRefs.push(cv);
    });

    const centerGlowBox = document.createElement("div");
    Object.assign(centerGlowBox.style, { position: "absolute", zIndex: "3" });
    backdrop.appendChild(centerGlowBox);

    const sideDim = document.createElement("div");
    Object.assign(sideDim.style, {
      position: "absolute", inset: "0", zIndex: "3",
      background: `linear-gradient(90deg, color-mix(in srgb, ${cfg.stageColor} 30%, transparent) 0%, transparent 32%, transparent 62%, color-mix(in srgb, ${cfg.stageColor} 45%, transparent) 100%)`,
    });
    backdrop.appendChild(sideDim);

    const floorFade = document.createElement("div");
    Object.assign(floorFade.style, {
      position: "absolute", inset: "0", zIndex: "4",
      background: `linear-gradient(180deg, ${FLOOR.map(([o, a]) => `color-mix(in srgb, ${cfg.stageColor} ${a}%, transparent) ${o}%`).join(", ")})`,
    });
    backdrop.appendChild(floorFade);

    const cardsLayer = document.createElement("div");
    Object.assign(cardsLayer.style, { position: "absolute", inset: "0" });
    stage.appendChild(cardsLayer);

    const wrapRefs = [];
    const cardRefs = [];
    const shadowRefs = [];
    const mirrorRefs = [];
    const mirrorArtRefs = [];
    const clipRefs = [];
    const artRefs = [];
    const fadeRefs = [];

    items.forEach((it, i) => {
      const wrap = document.createElement("div");
      Object.assign(wrap.style, { position: "absolute", inset: "0", pointerEvents: "none", visibility: "hidden" });

      const card = document.createElement("div");
      card.dataset.cfI = String(i);
      card.setAttribute("role", "button");
      card.tabIndex = -1;
      card.setAttribute("aria-label", i === active ? `${it.title}${it.subtitle ? `, ${it.subtitle}` : ""}` : `Show ${it.title}`);
      Object.assign(card.style, {
        position: "absolute", left: "0", top: "0", transformOrigin: "50% 50%",
        pointerEvents: "auto", willChange: "transform",
      });

      const sh = document.createElement("div");
      Object.assign(sh.style, { position: "absolute", inset: "0", opacity: "0" });
      card.appendChild(sh);

      let mir = null;
      let mirCv = null;
      if (cfg.showReflection) {
        mir = document.createElement("div");
        mir.setAttribute("aria-hidden", "true");
        Object.assign(mir.style, {
          position: "absolute", left: "0", transform: "scaleY(-1)", opacity: "0",
          WebkitMaskImage: "linear-gradient(0deg, rgba(0, 0, 0, 0.42) 0%, transparent 36%)",
          maskImage: "linear-gradient(0deg, rgba(0, 0, 0, 0.42) 0%, transparent 36%)",
          overflow: "hidden",
        });
        if (it.src) {
          const im = document.createElement("img");
          im.src = it.src;
          im.alt = "";
          im.draggable = false;
          Object.assign(im.style, { width: "100%", height: "100%", objectFit: "cover", display: "block" });
          mir.appendChild(im);
        } else {
          mirCv = document.createElement("canvas");
          Object.assign(mirCv.style, { width: "100%", height: "100%", display: "block" });
          mir.appendChild(mirCv);
        }
        card.appendChild(mir);
      }

      const clipEl = document.createElement("div");
      Object.assign(clipEl.style, { position: "absolute", inset: "0", overflow: "hidden", background: cfg.stageColor });

      let artCv = null;
      if (it.src) {
        const im = document.createElement("img");
        im.src = it.src;
        im.alt = it.alt || it.title;
        im.draggable = false;
        Object.assign(im.style, { width: "100%", height: "100%", objectFit: "cover", display: "block" });
        clipEl.appendChild(im);
      } else {
        artCv = document.createElement("canvas");
        artCv.setAttribute("role", "img");
        artCv.setAttribute("aria-label", it.alt || it.title);
        Object.assign(artCv.style, { width: "100%", height: "100%", display: "block" });
        clipEl.appendChild(artCv);
      }

      const fadeEl = document.createElement("div");
      Object.assign(fadeEl.style, {
        position: "absolute", inset: "0", opacity: "0",
        background: `linear-gradient(180deg, transparent ${FADE_FROM * 100}%, ${cfg.stageColor} ${FADE_TO * 100}%)`,
      });
      clipEl.appendChild(fadeEl);

      card.appendChild(clipEl);
      wrap.appendChild(card);
      cardsLayer.appendChild(wrap);

      wrapRefs.push(wrap);
      cardRefs.push(card);
      shadowRefs.push(sh);
      mirrorRefs.push(mir);
      mirrorArtRefs.push(mirCv);
      clipRefs.push(clipEl);
      artRefs.push(artCv);
      fadeRefs.push(fadeEl);
    });

    const edgeFade = document.createElement("div");
    edgeFade.setAttribute("aria-hidden", "true");
    Object.assign(edgeFade.style, {
      position: "absolute", inset: "0", zIndex: "2000", pointerEvents: "none",
      background: `linear-gradient(90deg, ${EDGE.map(([o, a]) => `color-mix(in srgb, ${cfg.stageColor} ${a}%, transparent) ${o}%`).join(", ")})`,
    });
    stage.appendChild(edgeFade);

    const capRefs = [];
    if (cfg.showCaptions) {
      const capLayer = document.createElement("div");
      capLayer.setAttribute("aria-hidden", "true");
      Object.assign(capLayer.style, { position: "absolute", inset: "0", zIndex: "2001", pointerEvents: "none" });
      items.forEach((it) => {
        const cap = document.createElement("div");
        Object.assign(cap.style, {
          position: "absolute", left: "0", opacity: "0", visibility: "hidden",
          fontFamily: cfg.font, textAlign: "center", color: cfg.captionColor,
        });
        const tDiv = document.createElement("div");
        tDiv.textContent = it.title;
        Object.assign(tDiv.style, {
          position: "absolute", left: "0", right: "0", lineHeight: "1",
          fontWeight: "500", letterSpacing: "-0.005em", whiteSpace: "nowrap",
          overflow: "hidden", textOverflow: "ellipsis",
        });
        cap.appendChild(tDiv);
        if (it.subtitle) {
          const sDiv = document.createElement("div");
          sDiv.textContent = it.subtitle;
          Object.assign(sDiv.style, {
            position: "absolute", left: "0", right: "0", lineHeight: "1",
            fontWeight: "400", opacity: "0.6", whiteSpace: "nowrap",
            overflow: "hidden", textOverflow: "ellipsis",
          });
          cap.appendChild(sDiv);
        }
        capLayer.appendChild(cap);
        capRefs.push(cap);
      });
      stage.appendChild(capLayer);
    }

    const liveRegion = document.createElement("div");
    liveRegion.setAttribute("aria-live", "polite");
    Object.assign(liveRegion.style, {
      position: "absolute", width: "1px", height: "1px", overflow: "hidden",
      clip: "rect(0 0 0 0)", whiteSpace: "nowrap",
    });
    container.appendChild(liveRegion);

    function drawArtworks() {
      if (!layout) return;
      const dpr = window.devicePixelRatio || 1;
      const N = clamp(Math.ceil((layout.S * dpr) / 64) * 64, 64, 2048);
      items.forEach((it, i) => {
        if (it.src) {
          const b = backArtRefs[i];
          if (!b) return;
          const im = new Image();
          im.decoding = "async";
          im.onload = () => glow(im, im.naturalWidth, im.naturalHeight, b);
          im.src = it.src;
        } else {
          const cv = artRefs[i];
          if (!cv) return;
          paintArt(cv, it.art || "meadow-hum", N, cfg.font);
          const m = mirrorArtRefs[i];
          if (m) {
            const mn = Math.max(32, Math.round(N / 2));
            m.width = m.height = mn;
            m.getContext("2d")?.drawImage(cv, 0, 0, mn, mn);
          }
          const b = backArtRefs[i];
          if (b) glow(cv, N, N, b);
        }
      });
    }

    function applyLayout() {
      const r = container.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      layout = computeLayout(r.width, r.height, cfg.showReflection);
      const L = layout;
      const S = L.S;
      const ringPad = 5;

      ringSvg.setAttribute("width", String(L.sw + ringPad * 2 + 4));
      ringSvg.setAttribute("height", String(L.sh + ringPad * 2 + 4));
      ringSvg.style.left = `${L.sx - ringPad - 2}px`;
      ringSvg.style.top = `${L.sy - ringPad - 2}px`;
      ringPath.setAttribute("d", squircle(L.sw + ringPad * 2, L.sh + ringPad * 2, STAGE_CORNER * L.sh + ringPad, STAGE_CORNER_N, 2, 2));

      stage.style.left = `${L.sx}px`;
      stage.style.top = `${L.sy}px`;
      stage.style.width = `${L.sw}px`;
      stage.style.height = `${L.sh}px`;
      stage.style.clipPath = `path("${squircle(L.sw, L.sh, STAGE_CORNER * L.sh, STAGE_CORNER_N)}")`;

      backRefs.forEach((b) => {
        b.style.left = `${L.sw * 0.02}px`;
        b.style.top = `${-L.sh * 0.15}px`;
        b.style.width = `${L.sw * 1.06}px`;
        b.style.height = `${L.sh * 2.2}px`;
      });

      Object.assign(centerGlowBox.style, {
        left: `${L.cx - S * 0.5}px`,
        top: `${L.cy - S * 0.5}px`,
        width: `${S}px`,
        height: `${S}px`,
        borderRadius: `${S * 0.06}px`,
        boxShadow: `0 0 ${(S * 0.09).toFixed(1)}px ${(S * 0.02).toFixed(1)}px rgba(0, 0, 0, 0.55)`,
      });

      const titlePx = Math.max(13, S * TITLE.size);
      const subPx = Math.max(11, S * SUB.size);
      cardRefs.forEach((card, i) => {
        card.style.width = `${S}px`;
        card.style.height = `${S}px`;
        const sh = shadowRefs[i];
        if (sh) {
          sh.style.borderRadius = `${S * 0.05}px`;
          sh.style.boxShadow = `0 ${(S * 0.012).toFixed(1)}px ${(S * 0.05).toFixed(1)}px rgba(0, 0, 0, 0.32)`;
        }
        const mir = mirrorRefs[i];
        if (mir) {
          mir.style.top = `${S * 1.012}px`;
          mir.style.width = `${S}px`;
          mir.style.height = `${S}px`;
          mir.style.borderRadius = `${CORNER_C * S}px`;
        }
        const cap = capRefs[i];
        if (cap) {
          cap.style.top = `${L.cy - S / 2}px`;
          cap.style.width = `${S * 0.92}px`;
          cap.style.height = `${S}px`;
          const tDiv = cap.children[0];
          const sDiv = cap.children[1];
          if (tDiv) {
            tDiv.style.top = `${S * TITLE.base - baseline * titlePx}px`;
            tDiv.style.fontSize = `${titlePx}px`;
          }
          if (sDiv) {
            sDiv.style.top = `${S * TITLE.base + Math.max(subPx * 1.18, S * (SUB.base - TITLE.base)) - baseline * subPx}px`;
            sDiv.style.fontSize = `${subPx}px`;
          }
        }
      });

      drawArtworks();
      paint(st.pos, (performance.now() - st.t0) / 1000);
    }

    function paint(pos, t) {
      const L = layout;
      if (!L) return;
      const swayDeg = st.reduced ? 0 : 1.2 * clamp(cfg.sway, 0, 1) * Math.sin((Math.PI * 2 * t) / 6);
      const S = L.S;
      const offs = [];
      let A = -1;
      let B = -1;
      for (let i = 0; i < n; i++) {
        let o = i - pos;
        if (cfg.loop) o = mod(o + n / 2, n) - n / 2;
        offs.push(o);
        if (o < 0 && o > -1 && (A < 0 || o > offs[A])) A = i;
        if (o >= 0 && o < 1 && (B < 0 || o < offs[B])) B = i;
      }
      const poses = offs.map((o) => pose(L, o, swayDeg));
      let cutX = NaN;
      if (A >= 0 && B >= 0) {
        const a = poses[A];
        const b = poses[B];
        const tA = Math.tan(a.theta);
        const tB = Math.tan(b.theta);
        if (tA + tB > 1e-4) cutX = (0.6 * b.u - 0.6 * a.u + a.x * tA + b.x * tB) / (tA + tB);
      }
      for (let i = 0; i < n; i++) {
        const wrap = wrapRefs[i];
        const card = cardRefs[i];
        const q = poses[i];
        const vis = q.u < 4.2;
        wrap.style.visibility = vis ? "visible" : "hidden";
        const cap = capRefs[i];
        if (!vis) {
          if (cap) cap.style.opacity = "0";
          continue;
        }
        const px = L.cx + q.x * S;
        card.style.transform = `translate3d(${(px - S / 2).toFixed(3)}px, ${(L.cy - S / 2).toFixed(3)}px, 0) scale(${q.k.toFixed(5)}) perspective(${(PERSP * S).toFixed(1)}px) rotateY(${(-q.sgn * q.theta * 180 / Math.PI).toFixed(4)}deg)`;
        wrap.style.zIndex = String(1000 - Math.round(q.u * 100));
        wrap.style.opacity = String(1 - smooth(3, 3.85, q.u));
        let clip = "none";
        if (!isNaN(cutX) && (i === A || i === B)) {
          const front = poses[A].u < poses[B].u ? A : B;
          if (i === front) {
            const cx = L.cx + cutX * S;
            clip = i === B ? `inset(0 0 0 ${Math.max(0, cx).toFixed(2)}px)` : `inset(0 ${Math.max(0, L.sw - cx).toFixed(2)}px 0 0)`;
          }
        }
        if (st.clipCache[i] !== clip) {
          wrap.style.clipPath = clip;
          st.clipCache[i] = clip;
        }
        const fadeEl = fadeRefs[i];
        if (fadeEl) fadeEl.style.opacity = String(Math.min(1, q.u));
        const sh = shadowRefs[i];
        if (sh) sh.style.opacity = String(Math.max(0, 1 - q.u * 1.6));
        const mir = mirrorRefs[i];
        if (mir) mir.style.opacity = String(Math.max(0, 1 - q.u * 1.4));
        const clipEl = clipRefs[i];
        if (clipEl) {
          const a = lerp(CORNER_C, CORNER_S, q.e) * S;
          const nn = lerp(CORNER_C_N, CORNER_S_N, q.e);
          const key = `${a.toFixed(1)}|${nn.toFixed(2)}`;
          if (clipEl.dataset.k !== key) {
            clipEl.dataset.k = key;
            clipEl.style.clipPath = `path("${squircle(S, S, a, nn)}")`;
            if (sh) sh.style.borderRadius = `${(a * 0.82).toFixed(1)}px`;
          }
        }
        if (cap) {
          const op = 1 - smooth(0, 0.26, q.u);
          cap.style.opacity = op.toFixed(3);
          cap.style.transform = `translate3d(${(px - S * 0.46).toFixed(2)}px, 0, 0)`;
          cap.style.visibility = op > 0 ? "visible" : "hidden";
        }
      }
      const base = Math.floor(pos);
      const w = smooth(0, 1, pos - base);
      const ia = mod(base, n);
      const ib = mod(base + 1, n);
      for (let i = 0; i < n; i++) {
        const b = backRefs[i];
        if (!b) continue;
        const op = i === ia ? 1 : i === ib ? w : 0;
        b.style.opacity = op.toFixed(3);
        b.style.zIndex = i === ib ? "2" : "1";
        b.style.visibility = op > 0.001 ? "visible" : "hidden";
      }
    }

    function updateActive(idx) {
      active = idx;
      const cur = items[active];
      liveRegion.textContent = cur ? `${cur.title}${cur.subtitle ? `, ${cur.subtitle}` : ""}. ${active + 1} of ${n}` : "";
      cardRefs.forEach((c, i) => {
        const it = items[i];
        c.setAttribute("aria-label", i === active ? `${it.title}${it.subtitle ? `, ${it.subtitle}` : ""}` : `Show ${it.title}`);
        if (i === active) c.setAttribute("aria-current", "true");
        else c.removeAttribute("aria-current");
      });
    }

    function kick() {
      if (!st.raf && st.visible && !st.hidden) {
        st.last = performance.now();
        st.raf = requestAnimationFrame(frame);
      }
    }

    function request(t) {
      const tt = cfg.loop ? t : clamp(t, 0, n - 1);
      st.target = tt;
      const idx = mod(tt, n);
      st.autoAt = performance.now() + Math.max(0.4, cfg.interval) * 1000;
      if (idx !== st.emitted) {
        st.emitted = idx;
        updateActive(idx);
      }
      kick();
    }

    function frame(now) {
      st.raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - (st.last || now)) / 1000));
      st.last = now;
      if (!st.dragging && now - st.wheelAt > 160) {
        if (st.reduced) {
          st.pos = st.aim = st.target;
          st.vel = st.aimVel = 0;
        } else {
          let rem = dt;
          while (rem > 0) {
            const h = Math.min(rem, 1 / 240);
            integrate(st, st.target, h);
            rem -= h;
          }
          if (Math.abs(st.pos - st.target) < 1e-4 && Math.abs(st.vel) < 1e-3 && Math.abs(st.aim - st.target) < 1e-4) {
            st.pos = st.aim = st.target;
            st.vel = st.aimVel = 0;
          }
        }
      }
      if (cfg.autoplay && !st.hover && !st.focus && !st.dragging && now >= st.autoAt) {
        request(st.target + 1);
        st.autoAt = now + Math.max(0.4, cfg.interval) * 1000;
      }
      paint(st.pos, (now - st.t0) / 1000);
      const swaying = !st.reduced && cfg.sway > 0;
      const moving = st.dragging || st.pos !== st.target || now - st.wheelAt < 400;
      if (st.visible && !st.hidden && (moving || swaying || cfg.autoplay)) {
        st.raf = requestAnimationFrame(frame);
      }
    }

    const pxPer = () => (layout ? layout.S * 0.5 : 200);
    const nearest = (i) => {
      let o = i - st.target;
      if (cfg.loop) o = mod(o + n / 2, n) - n / 2;
      return st.target + o;
    };

    stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const el = e.target.closest?.("[data-cf-i]");
      st.downCard = el ? Number(el.dataset.cfI) : -1;
      st.dragging = true;
      st.moved = false;
      st.startX = e.clientX;
      st.startPos = st.pos;
      st.vel = 0;
      st.aim = st.pos;
      st.aimVel = 0;
      st.samples = [{ t: performance.now(), p: st.pos }];
      stage.style.cursor = "grabbing";
      stage.setPointerCapture?.(e.pointerId);
      kick();
    });

    stage.addEventListener("pointermove", (e) => {
      if (!st.dragging) return;
      const dx = e.clientX - st.startX;
      if (!st.moved && Math.abs(dx) > 6) st.moved = true;
      if (!st.moved) return;
      let p = st.startPos - dx / pxPer();
      if (!cfg.loop) {
        const lo = 0;
        const hi = n - 1;
        if (p < lo) p = lo - (1 - 1 / (1 + (lo - p) * 0.6)) / 0.6;
        if (p > hi) p = hi + (1 - 1 / (1 + (p - hi) * 0.6)) / 0.6;
      }
      st.pos = p;
      const now = performance.now();
      st.samples.push({ t: now, p });
      while (st.samples.length > 2 && now - st.samples[0].t > 100) st.samples.shift();
    });

    const endDrag = (e) => {
      if (!st.dragging) return;
      st.dragging = false;
      stage.style.cursor = "grab";
      stage.releasePointerCapture?.(e.pointerId);
      if (!st.moved) {
        if (st.downCard >= 0) {
          const t = nearest(st.downCard);
          if (t !== st.target || Math.abs(st.pos - st.target) >= 0.5) request(t);
        }
        return;
      }
      const a = st.samples[0];
      const b = st.samples[st.samples.length - 1];
      const v = b && a && b.t - a.t > 8 ? ((b.p - a.p) / (b.t - a.t)) * 1000 : 0;
      st.vel = st.reduced ? 0 : clamp(v, -30, 30);
      st.aim = st.pos;
      st.aimVel = st.vel;
      const proj = st.pos + st.vel * 0.2;
      request(clamp(Math.round(proj), Math.round(st.pos) - 6, Math.round(st.pos) + 6));
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    stage.addEventListener(
      "wheel",
      (e) => {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const dx = e.deltaX * unit;
        const dy = e.deltaY * unit;
        const now = performance.now();
        if (Math.abs(dx) > Math.abs(dy) || (e.shiftKey && dy)) {
          e.preventDefault();
          const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
          let p = st.pos + d / pxPer();
          if (!cfg.loop) p = clamp(p, -0.35, n - 1 + 0.35);
          st.pos = p;
          st.vel = 0;
          st.aim = p;
          st.aimVel = 0;
          st.wheelAt = now;
          clearTimeout(st.wheelTimer);
          st.wheelTimer = setTimeout(() => request(Math.round(st.pos)), 150);
          kick();
        } else if (cfg.wheel && dy) {
          e.preventDefault();
          if (now - st.wheelLast > 400) st.wheelAcc = 0;
          st.wheelLast = now;
          st.wheelAcc += dy;
          if (Math.abs(st.wheelAcc) >= 36 && now - st.wheelStep > 140) {
            request(st.target + Math.sign(st.wheelAcc));
            st.wheelAcc = 0;
            st.wheelStep = now;
          }
        }
      },
      { passive: false }
    );

    container.addEventListener("keydown", (e) => {
      let t = null;
      if (e.key === "ArrowRight") t = st.target + 1;
      else if (e.key === "ArrowLeft") t = st.target - 1;
      else if (e.key === "Home") t = nearest(0);
      else if (e.key === "End") t = nearest(n - 1);
      if (t === null) return;
      e.preventDefault();
      request(t);
    });

    container.addEventListener("focus", (e) => {
      st.focus = true;
      try { focusRing = e.target.matches(":focus-visible"); } catch { focusRing = true; }
      if (e.target === container) ringSvg.style.opacity = focusRing ? "1" : "0";
    });
    container.addEventListener("blur", (e) => {
      if (!container.contains(e.relatedTarget)) {
        st.focus = false;
        ringSvg.style.opacity = "0";
      }
    });
    container.addEventListener("pointerenter", () => { st.hover = true; });
    container.addEventListener("pointerleave", () => { st.hover = false; });

    const ro = new ResizeObserver(applyLayout);
    ro.observe(container);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((es) => { st.visible = es.some((e) => e.isIntersecting); if (st.visible) kick(); })
      : null;
    if (io) io.observe(container);
    document.addEventListener("visibilitychange", () => {
      st.hidden = document.hidden;
      if (!st.hidden) kick();
    });

    applyLayout();
    updateActive(start);
    kick();
  }

  window.mountCoverFlow = mountCoverFlow;
})();
