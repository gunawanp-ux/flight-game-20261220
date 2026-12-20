// world.js — the Emerald Valley: heightfield, river, lake, city, runway, rings.
// One clear job: describe the place. No drawing, no flight physics here.

export const WORLD = {
  size: 9000,                 // metres, square, centred on origin
  runway: { x: 0, z: 1500, heading: 0, length: 900, width: 60, elev: 42 },
  lake: { x: -1900, z: -700, rx: 950, rz: 620, elev: 18 },
  city: { x: 1150, z: 250, r: 780 },
  village: { x: -850, z: 1750, r: 420 },
};

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function gauss(x, z, cx, cz, sx, sz, amp) {
  const dx = (x - cx) / sx, dz = (z - cz) / sz;
  return amp * Math.exp(-(dx * dx + dz * dz));
}
// Deterministic value-noise so every pilot flies the same valley.
function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function noise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The river S-curves down the valley floor from north-west to the lake.
export function riverCenterX(z) { return -500 + 650 * Math.sin(z / 1500) + 220 * Math.sin(z / 620 + 1.3); }
export function riverDistance(x, z) { return Math.abs(x - riverCenterX(z)); }

export function terrainHeight(x, z) {
  // Rolling farmland base.
  let h = 34 + 46 * noise(x, z, 1400) + 18 * noise(x + 900, z - 400, 520);
  // Two recognisable mountain walls: the Sawtooth Range west, Bald Peak east.
  h += gauss(x, z, -3300, -400, 1500, 3400, 780);
  h += gauss(x, z, -2900, 2600, 1200, 1500, 560);
  h += gauss(x, z, 3300, -1900, 1450, 1900, 860);   // Bald Peak, snow cap
  h += gauss(x, z, 3100, 2100, 1300, 1600, 520);
  h += gauss(x, z, 200, -3900, 2600, 1100, 620);    // northern ridge
  h += 260 * Math.pow(noise(x - 300, z + 700, 900), 3) * smooth(900, 2600, Math.hypot(x, z));
  // Carve the river channel.
  const rd = riverDistance(x, z);
  h = h * (0.25 + 0.75 * smooth(40, 340, rd)) + 16 * (1 - smooth(40, 340, rd));
  // Lake basin.
  const lx = (x - WORLD.lake.x) / WORLD.lake.rx, lz = (z - WORLD.lake.z) / WORLD.lake.rz;
  const lakeD = lx * lx + lz * lz;
  h = h * smooth(0.55, 1.25, lakeD) + 8 * (1 - smooth(0.55, 1.25, lakeD));
  // Flatten the city terrace and the village green.
  const cd = Math.hypot(x - WORLD.city.x, z - WORLD.city.z);
  h = h * smooth(420, 900, cd) + 46 * (1 - smooth(420, 900, cd));
  const vd = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  h = h * smooth(240, 560, vd) + 52 * (1 - smooth(240, 560, vd));
  // Flatten the airfield plateau around the runway.
  const rx = Math.abs(x - WORLD.runway.x), rz = Math.abs(z - WORLD.runway.z);
  const flat = (1 - smooth(180, 520, rx)) * (1 - smooth(620, 1050, rz));
  h = h * (1 - flat) + WORLD.runway.elev * flat;
  return h;
}

export function isWater(x, z) {
  const lx = (x - WORLD.lake.x) / WORLD.lake.rx, lz = (z - WORLD.lake.z) / WORLD.lake.rz;
  if (lx * lx + lz * lz < 0.82) return true;
  return riverDistance(x, z) < 52 && terrainHeight(x, z) < 30;
}

// Seeded city blocks: towers near the centre, houses at the edge.
export function buildCity() {
  const blocks = [];
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 0) / 4294967296); };
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
    const x = WORLD.city.x + gx * 118 + (rnd() - 0.5) * 26;
    const z = WORLD.city.z + gz * 118 + (rnd() - 0.5) * 26;
    const d = Math.hypot(gx, gz);
    if (d > 6.4 || rnd() < 0.16) continue;
    const tall = Math.max(0, 1 - d / 6.5);
    blocks.push({
      x, z, w: 52 + rnd() * 34, d: 52 + rnd() * 34,
      h: 26 + tall * tall * 210 + rnd() * 42,
      hue: 205 + rnd() * 40, lit: 0.35 + rnd() * 0.6, seed: rnd() * 100,
    });
  }
  // Village cottages with pitched roofs (drawn as low warm boxes).
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = 60 + rnd() * 300;
    blocks.push({
      x: WORLD.village.x + Math.cos(a) * r, z: WORLD.village.z + Math.sin(a) * r,
      w: 30 + rnd() * 18, d: 26 + rnd() * 16, h: 14 + rnd() * 10,
      hue: 28 + rnd() * 18, lit: 0.8, seed: rnd() * 100, cottage: true,
    });
  }
  return blocks;
}

export function buildTrees() {
  const trees = [];
  let seed = 987654;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 0) / 4294967296); };
  for (let i = 0; i < 900; i++) {
    const x = (rnd() - 0.5) * 7600, z = (rnd() - 0.5) * 7600;
    const h = terrainHeight(x, z);
    if (h < 26 || h > 330 || isWater(x, z)) continue;
    if (Math.hypot(x - WORLD.city.x, z - WORLD.city.z) < 720) continue;
    if (Math.abs(x) < 260 && Math.abs(z - WORLD.runway.z) < 800) continue;
    trees.push({ x, z, h, s: 13 + rnd() * 15, tone: rnd() });
  }
  return trees;
}

export function buildClouds() {
  const clouds = [];
  let seed = 24680;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 0) / 4294967296); };
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 9000, z: (rnd() - 0.5) * 9000,
      y: 620 + rnd() * 420, r: 150 + rnd() * 260, puffs: 4 + (rnd() * 4 | 0), seed: rnd() * 10,
    });
  }
  return clouds;
}

// Three sorties. Rings are flown in order; the last one always brings you home.
export const MISSIONS = [
  {
    id: "ring-run", name: "1 · Ring Run", brief: "Thread 10 courier rings over river, lake and city, then land.",
    start: { x: 0, y: 300, z: 2900, heading: Math.PI }, fuel: 100, time: 240,
    rings: [
      [0, 300, 1900], [-420, 260, 1150], [-980, 240, 420], [-1650, 300, -350],
      [-1150, 430, -1250], [-150, 520, -1650], [850, 460, -1050], [1450, 380, -80],
      [1050, 330, 780], [260, 300, 1350],
    ],
  },
  {
    id: "canyon-post", name: "2 · Canyon Post", brief: "Low and fast: 8 rings hugging the river under the Sawtooth wall.",
    start: { x: -300, y: 220, z: 3000, heading: Math.PI }, fuel: 78, time: 190,
    rings: [
      [-520, 190, 2150], [-760, 175, 1250], [-350, 180, 420], [-900, 200, -420],
      [-1750, 230, -900], [-2100, 330, -1750], [-1250, 430, -2250], [-250, 380, -2050],
    ],
  },
  {
    id: "dawn-landing", name: "3 · Dawn Landing", brief: "Four rings around Bald Peak, then a gentle touchdown on runway 36.",
    start: { x: 1900, y: 640, z: 2400, heading: Math.PI * 0.92 }, fuel: 88, time: 260,
    rings: [
      [2150, 620, 1100], [2450, 700, -250], [1500, 560, -1350], [420, 420, -250],
    ],
  },
];
