// render.js — chase camera over the Emerald Valley, plus the lit instrument HUD.
// One clear job: turn world + plane state into pixels. It never changes the game.
import { WORLD, terrainHeight, isWater, riverCenterX, buildCity, buildTrees, buildClouds } from "./world.js";
import { forwardOf, compassDeg } from "./flight.js";

const city = buildCity(), trees = buildTrees(), clouds = buildClouds();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
function css(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function cellHash(x, z) { let n = ((x * 73856093) ^ (z * 19349663)) | 0; n = Math.imul(n ^ (n >> 13), 1274126177); return ((n ^ (n >> 16)) >>> 0) / 4294967295; }

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, FOCAL = H * 0.98;
  let cam = null;

  function makeCamera(p, t, lift = 11) {
    const f = forwardOf(p);
    let right = [-f[2], 0, f[0]];
    const rl = Math.hypot(right[0], right[2]) || 1; right = [right[0] / rl, 0, right[2] / rl];
    let up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
    // Camera rolls at half the plane's bank: you feel the turn, the horizon stays readable.
    const cr = Math.cos(-p.roll * 0.55), sr = Math.sin(-p.roll * 0.55);
    const r2 = right.map((v, i) => v * cr + up[i] * sr);
    const u2 = up.map((v, i) => v * cr - right[i] * sr);
    const bob = Math.sin(t * 7) * 0.14 * (p.speed / 90);
    cam = {
      x: p.x - f[0] * 36, y: p.y - f[1] * 36 + lift + bob, z: p.z - f[2] * 36,
      f, right: r2, up: u2,
    };
    const minY = terrainHeight(cam.x, cam.z) + 7;
    if (cam.y < minY) cam.y = minY;
  }
  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    if (cz < 4) return null;
    const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    return { x: W / 2 + cx / cz * FOCAL, y: H * 0.46 - cy / cz * FOCAL, z: cz };
  }
  function poly(pts, fill) {
    if (pts.some((q) => !q)) return;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }

  function drawSky(p, t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#2f6fb4"); g.addColorStop(0.42, "#79b7dd");
    g.addColorStop(0.62, "#cfe7ef"); g.addColorStop(0.72, "#f6d9a8"); g.addColorStop(1, "#e8c491");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Morning sun, fixed in the east; it swings across the sky as you turn.
    const sun = project(cam.x + 5200, cam.y + 1150, cam.z - 2600);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 210);
      glow.addColorStop(0, "rgba(255,244,196,0.95)"); glow.addColorStop(0.18, "rgba(255,220,150,0.55)");
      glow.addColorStop(1, "rgba(255,220,150,0)");
      ctx.fillStyle = glow; ctx.fillRect(sun.x - 220, sun.y - 220, 440, 440);
      ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7); ctx.fill();
    }
    // Clouds: soft puffs drifting slowly east.
    const drift = (t * 6) % 9000;
    const list = [];
    for (const c of clouds) {
      let x = c.x + drift; if (x > 4500) x -= 9000;
      const q = project(x, c.y, c.z);
      if (q && q.z < 7000) list.push({ q, c });
    }
    list.sort((a, b) => b.q.z - a.q.z);
    for (const { q, c } of list) {
      const r = c.r / q.z * FOCAL;
      if (r < 3) continue;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      for (let i = 0; i < c.puffs; i++) {
        const ox = (i - c.puffs / 2) * r * 0.42, oy = Math.sin(c.seed + i * 1.7) * r * 0.1;
        ctx.beginPath(); ctx.ellipse(q.x + ox, q.y + oy, r * (0.42 + 0.1 * Math.sin(i + c.seed)), r * 0.2, 0, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "rgba(190,214,232,0.5)";
      ctx.beginPath(); ctx.ellipse(q.x, q.y + r * 0.14, r * 0.95, r * 0.13, 0, 0, 7); ctx.fill();
    }
  }

  function terrainColor(x, z, h, slope) {
    let c;
    if (isWater(x, z) || h < 15) c = [44, 122, 178];
    else if (h < 27) c = [214, 196, 140];                                   // sandy shore
    else if (h > 565) c = [242, 246, 250];                                  // snow cap
    else if (h > 360) c = mix([122, 108, 92], [168, 158, 146], (h - 360) / 220);
    else if (h > 235) c = mix([74, 116, 66], [122, 108, 92], (h - 235) / 140);
    else {
      const patch = cellHash(Math.round(x / 420), Math.round(z / 420));
      const fields = [[96, 160, 74], [126, 178, 80], [172, 190, 92], [84, 142, 78], [196, 178, 96]];
      c = fields[(patch * fields.length) | 0];
      if (slope > 0.55) c = mix(c, [96, 118, 72], 0.6);
    }
    const shade = clamp(1.06 - slope * 0.34, 0.62, 1.12);
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  }

  function drawTerrain(p) {
    const step = 115, ext = 3450;
    const cx0 = Math.round(p.x / step) * step, cz0 = Math.round(p.z / step) * step;
    const quads = [];
    for (let gx = -ext; gx < ext; gx += step) for (let gz = -ext; gz < ext; gz += step) {
      const x = cx0 + gx, z = cz0 + gz;
      const mx = x + step / 2, mz = z + step / 2;
      const dist = Math.hypot(mx - cam.x, mz - cam.z);
      if (dist > 4300) continue;
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h11 = terrainHeight(x + step, z + step), h01 = terrainHeight(x, z + step);
      const pts = [project(x, h00, z), project(x + step, h10, z), project(x + step, h11, z + step), project(x, h01, z + step)];
      if (pts.some((q) => !q)) continue;
      if (pts.every((q) => q.x < -160 || q.x > W + 160 || q.y < -160 || q.y > H + 160)) continue;
      const hAvg = (h00 + h10 + h11 + h01) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      quads.push({ pts, dist, col: terrainColor(mx, mz, hAvg, slope), water: isWater(mx, mz) });
    }
    quads.sort((a, b) => b.dist - a.dist);
    const fog = [196, 222, 235];
    for (const q of quads) {
      let c = mix(q.col, fog, clamp((q.dist - 1500) / 2900, 0, 0.78));
      poly(q.pts, css(c));
      if (q.water && q.dist < 1800) { // sun glitter on river and lake
        const gl = cellHash((q.pts[0].x | 0), (q.pts[0].y | 0));
        if (gl > 0.72) poly(q.pts, "rgba(190,230,255,0.20)");
      }
    }
    // River banks: a pale ribbon so the water reads as a river, not a stain.
    ctx.lineCap = "round";
    for (const [off, col, wdt] of [[-58, "rgba(222,205,160,0.55)", 3], [58, "rgba(222,205,160,0.55)", 3]]) {
      ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath();
      let pen = false;
      for (let z = p.z - 3200; z < p.z + 3200; z += 160) {
        const x = riverCenterX(z) + off, q = project(x, terrainHeight(x, z) + 1.5, z);
        if (!q) { pen = false; continue; }
        if (!pen) { ctx.moveTo(q.x, q.y); pen = true; } else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
  }

  function boxFaces(b) {
    const y0 = terrainHeight(b.x, b.z) - 2, y1 = y0 + b.h;
    const c = [];
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.push([b.x + dx * b.w / 2, b.z + dz * b.d / 2]);
    const bot = c.map(([x, z]) => project(x, y0, z));
    const top = c.map(([x, z]) => project(x, y1, z));
    return { bot, top, y0, y1 };
  }
  function drawCity(p, t) {
    const near = city.filter((b) => Math.hypot(b.x - cam.x, b.z - cam.z) < 3400)
      .sort((a, b) => Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
    for (const b of near) {
      const { bot, top } = boxFaces(b);
      if (bot.some((q) => !q) || top.some((q) => !q)) continue;
      const dist = Math.hypot(b.x - cam.x, b.z - cam.z);
      const fogT = clamp((dist - 1400) / 2400, 0, 0.72);
      const base = b.cottage ? [196, 132, 88] : [86 + (b.hue - 205), 108, 140];
      const faces = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        faces.push({ pts: [bot[i], bot[j], top[j], top[i]], shade: [0.72, 0.95, 0.82, 1.05][i], i });
      }
      faces.sort((a, bb) => bb.pts[0].z - a.pts[0].z);
      for (const f of faces.slice(0, 3)) {
        const c = mix(base.map((v) => v * f.shade), [196, 222, 235], fogT);
        poly(f.pts, css(c));
        // Lit windows: the city looks flown over, not pasted on.
        if (!b.cottage && dist < 1900 && b.h > 60) {
          const rows = Math.min(9, (b.h / 26) | 0), cols = 4;
          for (let r = 0; r < rows; r++) for (let colI = 0; colI < cols; colI++) {
            if (cellHash((b.seed * 10 + r * 7 + colI * 13) | 0, f.i) > b.lit) continue;
            const u = (colI + 0.5) / cols, v = (r + 0.5) / rows;
            const x = lerp(lerp(f.pts[0].x, f.pts[1].x, u), lerp(f.pts[3].x, f.pts[2].x, u), v);
            const y = lerp(lerp(f.pts[0].y, f.pts[1].y, u), lerp(f.pts[3].y, f.pts[2].y, u), v);
            ctx.fillStyle = "rgba(255,226,150,0.9)";
            const s = clamp(900 / dist, 1.2, 4.2);
            ctx.fillRect(x - s / 2, y - s / 2, s, s * 1.3);
          }
        }
      }
      poly(top, css(mix(b.cottage ? [150, 74, 52] : [58, 74, 96], [196, 222, 235], fogT)));
      if (b.h > 170) { // rooftop beacon
        const q = project(b.x, terrainHeight(b.x, b.z) + b.h + 4, b.z);
        if (q && Math.sin(t * 3 + b.seed) > 0) {
          ctx.fillStyle = "#ff5544"; ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, 7); ctx.fill();
        }
      }
    }
    // Trees as dark conifer cones, only where they can be read.
    const vis = trees.filter((tr) => Math.hypot(tr.x - cam.x, tr.z - cam.z) < 2300)
      .sort((a, b) => Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
    for (const tr of vis.slice(0, 420)) {
      const baseQ = project(tr.x, tr.h, tr.z), topQ = project(tr.x, tr.h + tr.s, tr.z);
      if (!baseQ || !topQ) continue;
      const wdt = tr.s * 0.34 / baseQ.z * FOCAL;
      if (wdt < 1.4) continue;
      ctx.fillStyle = tr.tone > 0.7 ? "#3d7a3a" : "#2c5f34";
      ctx.beginPath(); ctx.moveTo(topQ.x, topQ.y);
      ctx.lineTo(baseQ.x - wdt, baseQ.y); ctx.lineTo(baseQ.x + wdt, baseQ.y);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawRunway(t) {
    const r = WORLD.runway, y = r.elev + 1.2;
    const corners = [[-r.width / 2, -r.length / 2], [r.width / 2, -r.length / 2], [r.width / 2, r.length / 2], [-r.width / 2, r.length / 2]]
      .map(([dx, dz]) => project(r.x + dx, y, r.z + dz));
    poly(corners, "#3c434b");
    const apron = [[-r.width / 2 - 90, 120], [r.width / 2 + 90, 120], [r.width / 2 + 90, 330], [-r.width / 2 - 90, 330]]
      .map(([dx, dz]) => project(r.x + dx, y - 0.4, r.z + dz));
    poly(apron, "#565e66");
    // Threshold piano keys + centreline dashes + touchdown marks.
    ctx.fillStyle = "#f4f7f9";
    for (let i = -2; i <= 2; i++) {
      const q1 = project(r.x + i * 10 - 3, y + 0.3, r.z - r.length / 2 + 12);
      const q2 = project(r.x + i * 10 + 3, y + 0.3, r.z - r.length / 2 + 62);
      const q3 = project(r.x + i * 10 + 3, y + 0.3, r.z + r.length / 2 - 12);
      const q4 = project(r.x + i * 10 - 3, y + 0.3, r.z + r.length / 2 - 62);
      if (q1 && q2) { ctx.fillRect(Math.min(q1.x, q2.x), Math.min(q1.y, q2.y), Math.max(2, Math.abs(q2.x - q1.x)), Math.max(2, Math.abs(q2.y - q1.y))); }
      if (q3 && q4) { ctx.fillRect(Math.min(q3.x, q4.x), Math.min(q3.y, q4.y), Math.max(2, Math.abs(q4.x - q3.x)), Math.max(2, Math.abs(q4.y - q3.y))); }
    }
    for (let dz = -r.length / 2 + 110; dz < r.length / 2 - 90; dz += 90) {
      const a = project(r.x, y + 0.3, r.z + dz), b = project(r.x, y + 0.3, r.z + dz + 46);
      if (a && b) { ctx.strokeStyle = "#f4f7f9"; ctx.lineWidth = clamp(260 / a.z, 1.5, 7); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    // Edge lights, pulsing gently; green threshold, red far end.
    for (let dz = -r.length / 2; dz <= r.length / 2; dz += 75) {
      for (const dx of [-r.width / 2 - 6, r.width / 2 + 6]) {
        const q = project(r.x + dx, y + 2, r.z + dz);
        if (!q) continue;
        ctx.fillStyle = dz === -r.length / 2 ? "#37e08a" : dz === r.length / 2 ? "#ff5544" : "#ffe9a8";
        ctx.beginPath(); ctx.arc(q.x, q.y, clamp(340 / q.z, 1.4, 4.5), 0, 7); ctx.fill();
      }
    }
    // Hangar + control tower beside the apron.
    for (const b of [{ x: 150, z: r.z + 230, w: 90, d: 70, h: 34, cottage: true }, { x: -140, z: r.z + 180, w: 26, d: 26, h: 78 }]) {
      const { bot, top } = boxFaces(b);
      if (bot.some((q) => !q) || top.some((q) => !q)) continue;
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; poly([bot[i], bot[j], top[j], top[i]], i % 2 ? "#7d8a96" : "#66727e"); }
      poly(top, "#46525e");
    }
    const num = project(r.x, y + 1, r.z - r.length / 2 + 95);
    if (num && num.z < 2400) {
      ctx.fillStyle = "rgba(244,247,249,0.92)"; ctx.textAlign = "center";
      ctx.font = `bold ${clamp(9000 / num.z, 10, 44)}px Verdana`;
      ctx.fillText("36", num.x, num.y);
    }
  }

  function ringBasis(mission, i) {
    const cur = mission.rings[i];
    const prev = i === 0 ? [mission.start.x, mission.start.y, mission.start.z] : mission.rings[i - 1];
    let n = [cur[0] - prev[0], 0, cur[2] - prev[2]];
    const nl = Math.hypot(n[0], n[2]) || 1; n = [n[0] / nl, 0, n[2] / nl];
    const u = [-n[2], 0, n[0]], v = [0, 1, 0];
    return { u, v };
  }
  function drawRings(state, t) {
    const { mission, ringIndex } = state;
    const order = mission.rings.map((_, i) => i)
      .sort((a, b) => Math.hypot(mission.rings[b][0] - cam.x, mission.rings[b][2] - cam.z)
        - Math.hypot(mission.rings[a][0] - cam.x, mission.rings[a][2] - cam.z));
    for (const i of order) {
      const ring = mission.rings[i], { u, v } = ringBasis(mission, i);
      const R = 44, pts = [];
      for (let s = 0; s <= 36; s++) {
        const a = s / 36 * Math.PI * 2;
        pts.push(project(ring[0] + (u[0] * Math.cos(a)) * R, ring[1] + Math.sin(a) * R, ring[2] + (u[2] * Math.cos(a)) * R));
      }
      if (pts.some((q) => !q)) continue;
      const isNext = i === ringIndex, done = i < ringIndex;
      const centre = project(ring[0], ring[1], ring[2]);
      if (isNext && centre) { // light pillar so the goal reads from anywhere
        const groundQ = project(ring[0], terrainHeight(ring[0], ring[2]), ring[2]);
        if (groundQ) {
          const grd = ctx.createLinearGradient(0, centre.y, 0, groundQ.y);
          grd.addColorStop(0, "rgba(255,205,64,0.34)"); grd.addColorStop(1, "rgba(255,205,64,0.02)");
          ctx.strokeStyle = grd; ctx.lineWidth = clamp(2600 / centre.z, 3, 26);
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(groundQ.x, groundQ.y); ctx.stroke();
        }
      }
      ctx.beginPath();
      pts.forEach((q, s) => s === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y));
      ctx.strokeStyle = done ? "rgba(90,220,140,0.35)" : isNext ? "#ffcd40" : "rgba(64,200,220,0.55)";
      ctx.lineWidth = isNext ? clamp(520 / (centre ? centre.z : 900), 3, 11) + Math.sin(t * 5) * 1.2 : 3;
      ctx.shadowColor = isNext ? "#ffae00" : "transparent"; ctx.shadowBlur = isNext ? 18 : 0;
      ctx.stroke(); ctx.shadowBlur = 0;
      if (centre && centre.z < 2600) {
        ctx.fillStyle = isNext ? "#fff2c0" : "rgba(220,245,255,0.85)";
        ctx.font = `bold ${clamp(7600 / centre.z, 11, 30)}px Verdana`; ctx.textAlign = "center";
        ctx.fillText(String(i + 1), centre.x, centre.y - R / centre.z * FOCAL - 8);
      }
    }
  }

  function drawPlane(p, t) {
    // Local axes: right / up / forward, with the plane's full bank and pitch.
    const f = forwardOf(p);
    let right = [-f[2], 0, f[0]]; const rl = Math.hypot(right[0], right[2]) || 1;
    right = [right[0] / rl, 0, right[2] / rl];
    let up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
    const cr = Math.cos(p.roll), sr = -Math.sin(p.roll); // positive roll = right wing down
    const R = right.map((v, i) => v * cr + up[i] * sr);
    const U = up.map((v, i) => v * cr - right[i] * sr);
    const L = (r, u, fw) => project(
      p.x + R[0] * r + U[0] * u + f[0] * fw,
      p.y + R[1] * r + U[1] * u + f[1] * fw,
      p.z + R[2] * r + U[2] * u + f[2] * fw);
    // Soft shadow on the ground sells altitude better than any number.
    const gy = terrainHeight(p.x, p.z);
    const sh = project(p.x + 14, gy + 1, p.z + 8);
    if (sh && p.y - gy < 520) {
      ctx.fillStyle = `rgba(20,40,30,${clamp(0.34 - (p.y - gy) / 1600, 0.05, 0.34)})`;
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y, clamp(2600 / sh.z, 6, 62), clamp(900 / sh.z, 3, 20), 0, 0, 7); ctx.fill();
    }
    const cream = "#f6ead2", red = "#c93a32", darkRed = "#9c2a24", navy = "#24425e";
    // Tailplane + fin first (farthest from the chase camera is the nose; tail is near).
    poly([L(-3.4, 0.7, -5.4), L(3.4, 0.7, -5.4), L(2.6, 0.7, -4.2), L(-2.6, 0.7, -4.2)], red);
    poly([L(-0.24, 0.6, -5.6), L(-0.24, 3.2, -5.2), L(-0.24, 2.8, -3.9), L(-0.24, 0.8, -4.1)], darkRed);
    poly([L(0.24, 0.6, -5.6), L(0.24, 3.2, -5.2), L(0.24, 2.8, -3.9), L(0.24, 0.8, -4.1)], red);
    poly([L(-0.24, 3.2, -5.2), L(0.24, 3.2, -5.2), L(0.24, 2.8, -3.9), L(-0.24, 2.8, -3.9)], cream);
    // Main wing (low-wing courier) with cream tips and navigation lights.
    poly([L(-8.6, -0.25, 0.9), L(-1.1, -0.05, 1.5), L(-1.1, -0.05, -0.7), L(-8.6, -0.25, -0.9)], darkRed);
    poly([L(8.6, -0.25, 0.9), L(1.1, -0.05, 1.5), L(1.1, -0.05, -0.7), L(8.6, -0.25, -0.9)], red);
    poly([L(-8.6, -0.25, 0.9), L(-6.9, -0.2, 1.05), L(-6.9, -0.2, -0.8), L(-8.6, -0.25, -0.9)], cream);
    poly([L(8.6, -0.25, 0.9), L(6.9, -0.2, 1.05), L(6.9, -0.2, -0.8), L(8.6, -0.25, -0.9)], cream);
    // Fuselage: tapered body, spine stripe, belly in shadow.
    poly([L(-1.05, 0.75, 3.4), L(1.05, 0.75, 3.4), L(0.55, 0.85, -4.6), L(-0.55, 0.85, -4.6)], cream);
    poly([L(-1.05, 0.75, 3.4), L(-1.15, -0.7, 2.6), L(-0.5, -0.45, -4.6), L(-0.55, 0.85, -4.6)], "#d9c8a6");
    poly([L(1.05, 0.75, 3.4), L(1.15, -0.7, 2.6), L(0.5, -0.45, -4.6), L(0.55, 0.85, -4.6)], "#e7d8b8");
    poly([L(-0.34, 0.92, 2.2), L(0.34, 0.92, 2.2), L(0.2, 0.95, -4.4), L(-0.2, 0.95, -4.4)], red);
    // Canopy glass with a sky glint.
    poly([L(-0.78, 0.8, 2.5), L(0.78, 0.8, 2.5), L(0.62, 1.55, 0.9), L(-0.62, 1.55, 0.9)], "#7fc4e8");
    poly([L(-0.78, 0.8, 2.5), L(-0.2, 0.85, 2.5), L(-0.25, 1.5, 1.0), L(-0.62, 1.55, 0.9)], "#c9ecff");
    poly([L(-0.62, 1.55, 0.9), L(0.62, 1.55, 0.9), L(0.4, 1.0, -1.3), L(-0.4, 1.0, -1.3)], navy);
    // Engine cowling + spinning prop disc and blades.
    poly([L(-1.0, 0.8, 4.6), L(1.0, 0.8, 4.6), L(1.05, 0.75, 3.4), L(-1.05, 0.75, 3.4)], red);
    const hub = L(0, 0.25, 5.0);
    if (hub) {
      const pr = 2.9 / hub.z * FOCAL;
      ctx.fillStyle = "rgba(40,44,52,0.20)";
      ctx.beginPath(); ctx.ellipse(hub.x, hub.y, pr * 0.92, pr, -p.roll * 0.4, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(30,32,38,0.75)"; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a = p.prop + i * Math.PI * 2 / 3;
        ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * pr * 0.92, hub.y + Math.sin(a) * pr); ctx.stroke();
      }
      ctx.fillStyle = "#f2c14e"; ctx.beginPath(); ctx.arc(hub.x, hub.y, 6, 0, 7); ctx.fill();
    }
    // Fixed gear + wheels, nav lights blinking at the wingtips.
    for (const s of [-1, 1]) {
      const wheel = L(s * 1.7, -1.85, 1.1), strut = L(s * 1.25, -0.55, 1.1);
      if (wheel && strut) {
        ctx.strokeStyle = "#39424c"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(strut.x, strut.y); ctx.lineTo(wheel.x, wheel.y); ctx.stroke();
        ctx.fillStyle = "#1d2126"; ctx.beginPath(); ctx.ellipse(wheel.x, wheel.y, 7, 10, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#cfd8de"; ctx.beginPath(); ctx.arc(wheel.x, wheel.y, 3, 0, 7); ctx.fill();
      }
      const tip = L(s * 8.6, -0.1, 0.1);
      if (tip) {
        ctx.fillStyle = s < 0 ? "#ff4444" : "#33dd77";
        if (Math.sin(t * 4) > -0.2) { ctx.beginPath(); ctx.arc(tip.x, tip.y, 4.5, 0, 7); ctx.fill(); }
      }
    }
    if (p.crashed) { // smoke column reads as what happened
      for (let i = 0; i < 14; i++) {
        const q = project(p.x + Math.sin(i * 2.3 + t) * 3, p.y + 3 + i * 3.4 + (t * 9 + i * 7) % 12, p.z);
        if (q) { ctx.fillStyle = `rgba(52,52,56,${0.42 - i * 0.026})`; ctx.beginPath(); ctx.arc(q.x, q.y, 9 + i * 2.6, 0, 7); ctx.fill(); }
      }
    }
  }

  function panel(x, y, w, h, title) {
    ctx.fillStyle = "rgba(8,24,36,0.72)";
    ctx.strokeStyle = "rgba(120,205,240,0.65)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.stroke();
    if (title) {
      ctx.fillStyle = "#8fd4f2"; ctx.font = "bold 11px Verdana"; ctx.textAlign = "left";
      ctx.fillText(title, x + 10, y + 17);
    }
  }
  function drawHUD(state, t) {
    const p = state.plane;
    const speedKt = p.speed * 1.94, altFt = p.y * 3.28, aglFt = Math.max(0, (p.y - terrainHeight(p.x, p.z)) * 3.28);
    const hdg = compassDeg(p);
    // Compass ribbon across the top.
    panel(W / 2 - 230, 12, 460, 44);
    ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - 222, 14, 444, 40); ctx.clip();
    ctx.textAlign = "center"; ctx.font = "bold 15px Verdana";
    for (let d = -70; d <= 70; d += 5) {
      const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
      const x = W / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * 3.1;
      if (x < W / 2 - 222 || x > W / 2 + 222) continue;
      const label = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : deg % 30 === 0 ? String(deg / 10) : "";
      ctx.fillStyle = deg % 90 === 0 ? "#ffd75e" : "#cfeaf8";
      ctx.fillRect(x - 1, 44, 2, deg % 30 === 0 ? 9 : 5);
      if (label) ctx.fillText(label, x, 38);
    }
    ctx.restore();
    ctx.fillStyle = "#ffcd40";
    ctx.beginPath(); ctx.moveTo(W / 2 - 8, 12); ctx.lineTo(W / 2 + 8, 12); ctx.lineTo(W / 2, 24); ctx.closePath(); ctx.fill();
    ctx.font = "bold 13px Verdana"; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
    ctx.fillText(`${String(Math.round(hdg)).padStart(3, "0")}°`, W / 2, 70);

    // Speed tape (left) and altitude tape (right): instruments, lit.
    tape(18, 196, "SPEED kt", speedKt, 20, (v) => String(Math.round(v)), p.stalled ? "#ff5544" : "#7ee2a8");
    tape(W - 118, 196, "ALT ft", altFt, 200, (v) => String(Math.round(v)), "#8fd4f2");
    ctx.font = "12px Verdana"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe9a8";
    ctx.fillText(`AGL ${Math.round(aglFt)} ft`, W - 68, 478);
    ctx.fillText(`VS ${Math.round(p.vy * 196)} fpm`, W - 68, 496);

    // Artificial horizon + throttle + fuel cluster, bottom centre-left.
    panel(18, H - 158, 196, 140, "ATTITUDE");
    const hx = 116, hy = H - 78, hr = 46;
    ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.clip();
    ctx.translate(hx, hy); ctx.rotate(-p.roll); ctx.translate(0, p.pitch * 62);
    ctx.fillStyle = "#3d8bc2"; ctx.fillRect(-hr - 8, -hr - 60, hr * 2 + 16, hr + 60);
    ctx.fillStyle = "#8a6b42"; ctx.fillRect(-hr - 8, 0, hr * 2 + 16, hr + 60);
    ctx.fillStyle = "#fff"; ctx.fillRect(-hr - 8, -1.5, hr * 2 + 16, 3);
    ctx.restore();
    ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - 30, hy); ctx.lineTo(hx - 9, hy); ctx.lineTo(hx, hy + 7); ctx.lineTo(hx + 9, hy); ctx.lineTo(hx + 30, hy); ctx.stroke();
    ctx.strokeStyle = "rgba(160,220,250,0.8)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.stroke();

    panel(228, H - 158, 210, 140, "ENGINE · FUEL");
    bar(244, H - 112, 178, 17, p.throttle, "#ffb84d", `THR ${Math.round(p.throttle * 100)}%`);
    bar(244, H - 80, 178, 17, p.fuel / 100, p.fuel < 18 ? "#ff5544" : "#37c8e0", `FUEL ${Math.round(p.fuel)}%`);
    ctx.font = "12px Verdana"; ctx.textAlign = "left"; ctx.fillStyle = "#cfeaf8";
    ctx.fillText(`GEAR ${p.gear ? "DOWN" : "UP"}   BRAKE ${p.brake ? "ON" : "off"}`, 244, H - 38);
    if (p.damage > 0) ctx.fillText(`DAMAGE ${Math.round(p.damage)}%`, 244, H - 22);

    // Score / mission / clock, top-left; minimap top-right.
    panel(18, 12, 300, 92, state.mission.name.toUpperCase());
    ctx.fillStyle = "#fff"; ctx.font = "bold 24px Verdana"; ctx.textAlign = "left";
    ctx.fillText(`SCORE ${state.score}`, 30, 62);
    ctx.font = "14px Verdana"; ctx.fillStyle = "#cfeaf8";
    const mm = Math.max(0, Math.floor(state.timeLeft / 60)), ss = Math.max(0, Math.floor(state.timeLeft % 60));
    ctx.fillText(`Ring ${Math.min(state.ringIndex + 1, state.mission.rings.length)}/${state.mission.rings.length}   ⏱ ${mm}:${String(ss).padStart(2, "0")}`, 30, 88);
    drawMinimap(state);

    // Next-ring guide: diamond on the hoop, arrow at the screen edge when behind.
    const ring = state.mission.rings[state.ringIndex];
    if (ring && state.mode === "fly") {
      const q = project(ring[0], ring[1], ring[2]);
      const dist = Math.round(Math.hypot(p.x - ring[0], p.y - ring[1], p.z - ring[2]));
      if (q && q.x > 30 && q.x < W - 30 && q.y > 30 && q.y < H - 30) {
        ctx.strokeStyle = "#ffcd40"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(q.x, q.y - 17); ctx.lineTo(q.x + 13, q.y); ctx.lineTo(q.x, q.y + 17); ctx.lineTo(q.x - 13, q.y); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#fff2c0"; ctx.font = "bold 14px Verdana"; ctx.textAlign = "center";
        ctx.fillText(`${dist} m`, q.x, q.y + 36);
      } else {
        const bearing = Math.atan2(ring[0] - p.x, ring[2] - p.z);
        let rel = bearing - p.heading;
        while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
        const ax = W / 2 + Math.sin(rel) * 330, ay = 128 + (Math.abs(rel) > 2.4 ? 46 : 0);
        ctx.fillStyle = "#ffcd40"; ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
        ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12); ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.font = "bold 13px Verdana"; ctx.textAlign = "center"; ctx.fillText(`ring ${dist} m`, ax, ay + 34);
      }
    } else if (state.mode === "fly") {
      ctx.fillStyle = "#7ee2a8"; ctx.font = "bold 19px Verdana"; ctx.textAlign = "center";
      ctx.fillText("ALL RINGS CLEAR — LAND ON RUNWAY 36", W / 2, 104);
    }

    if (p.stalled && state.mode === "fly" && Math.sin(t * 9) > -0.3) {
      ctx.fillStyle = "rgba(190,30,20,0.88)";
      ctx.beginPath(); ctx.roundRect(W / 2 - 128, 118, 256, 42, 8); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 24px Verdana"; ctx.textAlign = "center";
      ctx.fillText("⚠ STALL — NOSE DOWN", W / 2, 147);
    }
    if (state.message && t < state.messageUntil) {
      ctx.font = "bold 27px Verdana"; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(8,24,36,0.55)";
      const wdt = ctx.measureText(state.message).width + 44;
      ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 168, wdt, 46, 10); ctx.fill();
      ctx.fillStyle = "#ffe9a8"; ctx.fillText(state.message, W / 2, 201);
    }
    // Controls strip, always readable at a glance.
    ctx.fillStyle = "rgba(8,24,36,0.62)";
    ctx.beginPath(); ctx.roundRect(W / 2 - 392, H - 40, 784, 30, 8); ctx.fill();
    ctx.fillStyle = "#d7eefb"; ctx.font = "13px Verdana"; ctx.textAlign = "center";
    ctx.fillText("↑↓/W S pitch · ←→/A D bank · Shift/Ctrl throttle · Space air-brake · G gear · C camera · M mute · P pause · H help", W / 2, H - 20);
  }
  function tape(x, y, title, value, step, fmt, colour) {
    panel(x, y, 100, 262, title);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 24, 92, 230); ctx.clip();
    ctx.font = "bold 14px Verdana"; ctx.textAlign = "center";
    const base = Math.round(value / step) * step;
    for (let i = -5; i <= 5; i++) {
      const v = base + i * step, yy = y + 139 - (v - value) / step * 42;
      ctx.fillStyle = "#9fc9de"; ctx.fillRect(x + 12, yy - 1, 16, 2); ctx.fillRect(x + 72, yy - 1, 16, 2);
      ctx.fillStyle = "#eaf6ff"; ctx.fillText(fmt(v), x + 50, yy + 5);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(6,18,28,0.92)"; ctx.strokeStyle = colour; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x + 14, y + 118, 72, 42, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = colour; ctx.font = "bold 21px Verdana"; ctx.textAlign = "center";
    ctx.fillText(fmt(value), x + 50, y + 147);
  }
  function bar(x, y, w, h, frac, colour, label) {
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
    ctx.fillStyle = colour;
    if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * clamp(frac, 0, 1), h, 5); ctx.fill(); }
    ctx.fillStyle = "#081824"; ctx.font = "bold 12px Verdana"; ctx.textAlign = "left";
    ctx.fillText(label, x + 8, y + 13);
  }
  function drawMinimap(state) {
    const x = W - 196, y = 12, s = 178;
    panel(x, y, s, s + 8, "VALLEY MAP");
    const mx = (wx) => x + s / 2 + wx / WORLD.size * (s - 18);
    const mz = (wz) => y + 26 + (s - 34) / 2 + wz / WORLD.size * (s - 34);
    ctx.fillStyle = "#1d4d33"; ctx.beginPath(); ctx.roundRect(x + 8, y + 24, s - 16, s - 26, 7); ctx.fill();
    ctx.strokeStyle = "#4db2e8"; ctx.lineWidth = 4; ctx.beginPath();
    for (let z = -4200; z <= 4200; z += 300) {
      const px = mx(riverCenterX(z)), py = mz(z);
      z === -4200 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "#2e7ab8";
    ctx.beginPath(); ctx.ellipse(mx(WORLD.lake.x), mz(WORLD.lake.z), 20, 13, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = "#c8b280"; ctx.fillRect(mx(WORLD.city.x) - 13, mz(WORLD.city.z) - 13, 26, 26);
    ctx.fillStyle = "#f4f7f9"; ctx.fillRect(mx(0) - 2, mz(WORLD.runway.z) - 11, 4, 22);
    state.mission.rings.forEach((ring, i) => {
      ctx.fillStyle = i < state.ringIndex ? "#37e08a" : i === state.ringIndex ? "#ffcd40" : "#54c8dc";
      ctx.beginPath(); ctx.arc(mx(ring[0]), mz(ring[2]), i === state.ringIndex ? 5 : 3.4, 0, 7); ctx.fill();
    });
    const p = state.plane;
    ctx.save(); ctx.translate(mx(p.x), mz(p.z)); ctx.rotate(-p.heading + Math.PI);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c93a32"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function bigTitle(lines, sub) {
    ctx.fillStyle = "rgba(6,20,32,0.46)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? "#ffe9a8" : "#ffffff";
      ctx.font = i === 0 ? "bold 64px Verdana" : "bold 30px Verdana";
      ctx.fillText(line, W / 2, 168 + i * 72);
    });
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (sub) { ctx.fillStyle = "#d7eefb"; ctx.font = "19px Verdana"; ctx.fillText(sub, W / 2, 168 + lines.length * 72 + 12); }
  }
  function drawOverlay(state) {
    const p = state.plane;
    if (state.mode === "menu") {
      bigTitle(["SKYLINE COURIER", "Ring Run over the Emerald Valley"],
        "Deliver the valley post by air — thread the rings, mind the fuel, land on runway 36.");
      panel(W / 2 - 430, 352, 860, 218);
      ctx.textAlign = "left"; ctx.font = "bold 21px Verdana";
      state.missions.forEach((m, i) => {
        const y = 398 + i * 58, sel = i === state.missionIndex;
        if (sel) { ctx.fillStyle = "rgba(255,205,64,0.20)"; ctx.beginPath(); ctx.roundRect(W / 2 - 410, y - 30, 820, 50, 8); ctx.fill(); }
        ctx.fillStyle = sel ? "#ffcd40" : "#eaf6ff";
        ctx.fillText(`${sel ? "▶ " : "   "}${m.name}`, W / 2 - 392, y);
        ctx.font = "16px Verdana"; ctx.fillStyle = "#b9d9ea";
        ctx.fillText(m.brief, W / 2 - 392, y + 24);
        ctx.font = "bold 21px Verdana";
      });
      ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "bold 20px Verdana";
      ctx.fillText("Press 1 / 2 / 3 or ↑ ↓ to choose · ENTER to take off", W / 2, 612);
      ctx.font = "15px Verdana"; ctx.fillStyle = "#d7eefb";
      ctx.fillText("Mouse also steers. Every ring is worth more the faster and cleaner you thread it.", W / 2, 642);
    } else if (state.mode === "help" || state.mode === "pause") {
      bigTitle([state.mode === "help" ? "HOW TO FLY" : "PAUSED"], "");
      panel(W / 2 - 400, 250, 800, 330);
      ctx.textAlign = "left"; ctx.font = "19px Verdana"; ctx.fillStyle = "#eaf6ff";
      const rows = [
        "↑ / W pull up      ↓ / S push down      ← → / A D bank to turn",
        "Shift / E more throttle      Ctrl / Q less throttle",
        "Space air-brake (bleed speed before a tight ring or the runway)",
        "G landing gear · C camera height · M mute · P pause · R restart",
        "Mouse: move to steer gently, hold the button for full stick.",
        "",
        "Watch the wing: below ~60 kt she stalls and the nose drops.",
        "Fuel burns fastest at full throttle — a glide home is possible,",
        "a powered climb home is easier. Land slow, flat and on the strip.",
      ];
      rows.forEach((r, i) => ctx.fillText(r, W / 2 - 368, 300 + i * 31));
      ctx.textAlign = "center"; ctx.font = "bold 18px Verdana"; ctx.fillStyle = "#ffcd40";
      ctx.fillText(state.mode === "help" ? "H or ENTER to fly" : "P or ENTER to resume", W / 2, 612);
    } else if (state.mode === "over") {
      bigTitle([state.endTitle, `Score ${state.score}`], state.endText);
      panel(W / 2 - 330, 360, 660, 170);
      ctx.textAlign = "center"; ctx.font = "20px Verdana"; ctx.fillStyle = "#eaf6ff";
      ctx.fillText(`Rings threaded: ${state.ringIndex} / ${state.mission.rings.length}`, W / 2, 410);
      ctx.fillText(`Fuel remaining: ${Math.round(p.fuel)}%    Damage: ${Math.round(p.damage)}%`, W / 2, 446);
      ctx.fillText(`Best score this session: ${state.best}`, W / 2, 482);
      ctx.font = "bold 21px Verdana"; ctx.fillStyle = "#ffcd40";
      ctx.fillText("ENTER fly again · ESC back to the mission board", W / 2, 576);
    }
  }

  return {
    project: (x, y, z) => project(x, y, z),
    draw(state, t) {
      makeCamera(state.plane, t, state.camLift);
      drawSky(state.plane, t);
      drawTerrain(state.plane);
      drawRunway(t);
      drawCity(state.plane, t);
      drawRings(state, t);
      drawPlane(state.plane, t);
      if (state.mode !== "menu") drawHUD(state, t);
      drawOverlay(state);
    },
  };
}
