/**
 * The animated background: a night drive down a rainy Tokyo street.
 *
 * Everything is drawn on one <canvas> with plain 2D drawing, so it runs on any
 * phone or computer without extra libraries. The street is a loop of made-up
 * buildings, neon signs, lanterns, power lines and car light trails that is
 * built once from a fixed random seed; each frame only moves the camera
 * forward and redraws what is in view.
 *
 * World units are metres. X runs across the street (0 = centre line, left is
 * negative), Y is height above the road, Z is distance ahead of the camera.
 */

const LOOP = 300; // the street repeats every 300 m
const FAR = 230; // how far ahead is drawn
const NEAR = 0.8;
const ROAD = 7; // centre line to kerb
const FACADE = 10.6; // centre line to shop fronts
const CAM_H = 1.35;
const TRAIL_LOOP = 320;

const NEON = ['#ff4fa3', '#3fe6e0', '#ffb23e', '#a77bff', '#ff5a6e', '#ff4fa3', '#3fe6e0'];
const LIT_BOARDS = ['#fff3d6', '#ffe08a', '#ff9ccc', '#9ff5f1', '#ffd0a0'];
const WINDOW_COLORS = ['#ffcf86', '#ffdca8', '#bfe3ff', '#ff9ccc'];
const SHOP_COLORS = ['#ffd9a0', '#ffe9c8', '#ff8fc8', '#8ff3ef', '#ffc46b'];

type Seg = [number, number, number, number];
const box = (x: number, y: number, w: number, h: number): Seg[] => [
  [x, y, x + w, y],
  [x + w, y, x + w, y + h],
  [x + w, y + h, x, y + h],
  [x, y + h, x, y],
];

/** Made-up shapes on a 12x12 grid that read as Japanese lettering from a distance. */
const GLYPHS: Seg[][] = [
  [...box(1, 0, 10, 12), [1, 6, 11, 6]],
  [
    [1, 2, 11, 2],
    [0, 7, 12, 7],
    [6, 2, 6, 12],
  ],
  [
    [0, 3, 12, 3],
    [0, 9, 12, 9],
    [3, 0, 3, 12],
    [9, 0, 9, 12],
  ],
  [
    [1, 1, 11, 1],
    [6, 1, 6, 11],
    [0, 11, 12, 11],
  ],
  [
    [0, 4, 12, 4],
    [6, 0, 6, 12],
    [6, 4, 1, 11],
    [6, 4, 11, 11],
  ],
  [[0, 3, 12, 3], [6, 0, 6, 6], ...box(2, 6, 8, 6)],
  [[2, 0, 2, 12], [0, 4, 5, 4], ...box(7, 1, 5, 5), [7, 9, 12, 9], [9, 6, 9, 12]],
  [
    [1, 1, 11, 1],
    [2, 6, 10, 6],
    [0, 11, 12, 11],
    [6, 1, 6, 11],
  ],
  [
    [1, 0, 1, 12],
    [11, 0, 11, 12],
    [1, 0, 5, 0],
    [7, 0, 11, 0],
    [1, 4, 5, 4],
    [7, 4, 11, 4],
  ],
  [
    [0, 4, 12, 4],
    [6, 0, 6, 4],
    [6, 4, 1, 12],
    [6, 4, 11, 12],
  ],
  [...box(1, 1, 10, 10), [1, 6, 11, 6], [6, 1, 6, 11]],
  [
    [1, 3, 11, 3],
    [11, 3, 9, 12],
    [5, 0, 2, 12],
  ],
  [
    [2, 1, 10, 1],
    [0, 5, 12, 5],
    [12, 5, 6, 12],
  ],
  [[1, 6, 11, 6]],
  [
    [1, 2, 3, 4],
    [1, 11, 11, 2],
  ],
];

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrap = (v: number, period: number, back: number) => ((((v + back) % period) + period) % period) - back;

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hslRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

const rgb = (c: [number, number, number], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/* ── Sprites (drawn once) ─────────────────────────────────────────────────── */

const PX = 44; // sprite pixels per metre
const PAD = 0.7; // glow room around a sign, in metres

interface Sprite {
  img: HTMLCanvasElement;
  refl: HTMLCanvasElement;
}

/** A vertical sign that sticks out from a building and faces down the street. */
function signSprite(r: () => number, w: number, h: number): Sprite {
  const img = canvas((w + PAD * 2) * PX, (h + PAD * 2) * PX);
  const g = img.getContext('2d')!;
  g.translate(PAD * PX, PAD * PX);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const lit = r() < 0.38;
  const color = lit ? LIT_BOARDS[Math.floor(r() * LIT_BOARDS.length)] : NEON[Math.floor(r() * NEON.length)];
  const W = w * PX;
  const H = h * PX;
  const radius = Math.min(W, H) * 0.12;
  g.shadowColor = color;
  g.shadowBlur = PX * (lit ? 0.7 : 0.45);
  g.beginPath();
  g.roundRect(0, 0, W, H, radius);
  if (lit) {
    g.fillStyle = color;
    g.fill();
  } else {
    g.fillStyle = '#0b0619';
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = PX * 0.07;
    g.stroke();
  }
  // Lettering, stacked top to bottom.
  const cell = W * 0.62;
  const step = cell * 1.28;
  const count = Math.max(1, Math.floor((H - cell * 0.5) / step));
  const top = (H - (count - 1) * step - cell) / 2;
  g.strokeStyle = lit ? '#1d0c33' : color;
  g.shadowBlur = lit ? 0 : PX * 0.3;
  g.lineWidth = Math.max(1.5, cell * (lit ? 0.11 : 0.085));
  g.beginPath();
  for (let i = 0; i < count; i++) {
    const glyph = GLYPHS[Math.floor(r() * GLYPHS.length)];
    const ox = (W - cell) / 2;
    const oy = top + i * step;
    for (const [x1, y1, x2, y2] of glyph) {
      g.moveTo(ox + (x1 / 12) * cell, oy + (y1 / 12) * cell);
      g.lineTo(ox + (x2 / 12) * cell, oy + (y2 / 12) * cell);
    }
  }
  g.stroke();
  return { img, refl: reflection(img) };
}

/** Paper lantern. */
function lanternSprite(color: string): Sprite {
  const w = 0.55;
  const h = 0.75;
  const img = canvas((w + PAD * 2) * PX, (h + PAD * 2) * PX);
  const g = img.getContext('2d')!;
  const cx = img.width / 2;
  const cy = img.height / 2;
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, img.width / 2);
  glow.addColorStop(0, color);
  glow.addColorStop(0.35, color + 'aa');
  glow.addColorStop(1, color + '00');
  g.fillStyle = glow;
  g.fillRect(0, 0, img.width, img.height);
  g.fillStyle = '#ffe6c4';
  g.beginPath();
  g.ellipse(cx, cy, (w * PX) / 2.6, (h * PX) / 2.4, 0, 0, Math.PI * 2);
  g.globalAlpha = 0.55;
  g.fill();
  return { img, refl: reflection(img) };
}

/** Blurred, flipped copy used for reflections on the wet road. */
function reflection(src: HTMLCanvasElement) {
  const small = canvas(src.width / 7, src.height / 7);
  const g = small.getContext('2d')!;
  g.translate(0, small.height);
  g.scale(1, -1);
  g.drawImage(src, 0, 0, small.width, small.height);
  return small;
}

/** Far-off skyline and a red lattice tower at the end of the street. */
function skylineSprite(): HTMLCanvasElement {
  const W = 1800;
  const H = 300;
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const r = rng(91);
  const layer = (fill: string, minH: number, maxH: number, lit: string) => {
    let x = 0;
    g.fillStyle = fill;
    const lights: [number, number][] = [];
    while (x < W) {
      const w = 18 + r() * 46;
      const h = minH + r() * r() * (maxH - minH);
      g.fillRect(x, H - h, w + 1, h);
      for (let y = H - h + 6; y < H - 4; y += 7) {
        for (let wx = x + 3; wx < x + w - 3; wx += 6) if (r() < 0.07) lights.push([wx, y]);
      }
      x += w;
    }
    g.fillStyle = lit;
    for (const [lx, ly] of lights) g.fillRect(lx, ly, 2, 2);
  };
  layer('#24184d', 60, 220, 'rgba(200,180,255,0.55)');
  // Tower in the middle.
  const tx = W / 2;
  const base = H;
  const top = H - 270;
  const half = (y: number) => 3 + 34 * Math.pow((y - top) / (base - top), 2.1);
  const glow = g.createRadialGradient(tx, H - 120, 0, tx, H - 120, 170);
  glow.addColorStop(0, 'rgba(255,106,61,0.4)');
  glow.addColorStop(1, 'rgba(255,106,61,0)');
  g.fillStyle = glow;
  g.fillRect(tx - 200, 0, 400, H);
  g.strokeStyle = '#ff7a45';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(tx - half(base), base);
  for (let y = base; y >= top; y -= 6) g.lineTo(tx - half(y), y);
  g.lineTo(tx, top - 40);
  for (let y = top; y <= base; y += 6) g.lineTo(tx + half(y), y);
  g.stroke();
  g.globalAlpha = 0.55;
  g.beginPath();
  for (let y = base; y > top + 10; y -= 14) {
    g.moveTo(tx - half(y), y);
    g.lineTo(tx + half(y - 14), y - 14);
    g.moveTo(tx + half(y), y);
    g.lineTo(tx - half(y - 14), y - 14);
  }
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = '#ffb27a';
  g.fillRect(tx - half(base - 110) - 6, base - 110, (half(base - 110) + 6) * 2, 8);
  g.fillRect(tx - half(base - 200) - 4, base - 200, (half(base - 200) + 4) * 2, 5);
  layer('#160e33', 20, 110, 'rgba(255,214,150,0.6)');
  return c;
}

/* ── The street (built once) ──────────────────────────────────────────────── */

interface Building {
  side: number;
  z: number;
  len: number;
  x: number;
  h: number;
  color: [number, number, number];
  windows: { color: string; cells: number[] }[];
  shop: string | null;
  strip: { y: number; color: string } | null;
}

interface Sign {
  side: number;
  z: number;
  x: number;
  y: number;
  w: number;
  h: number;
  sprite: Sprite;
  flicker: number;
  lantern: boolean;
}

interface Trail {
  x: number;
  z: number;
  len: number;
  rel: number;
  color: [number, number, number];
}

function buildStreet() {
  const r = rng(7);
  const buildings: Building[] = [];
  const signs: Sign[] = [];
  const lanterns = {
    red: lanternSprite('#ff3b30'),
    white: lanternSprite('#ffd9a0'),
  };
  for (const side of [-1, 1]) {
    let z = 0;
    while (z < LOOP - 4) {
      const len = Math.min(5 + r() * 17, LOOP - 1 - z);
      const h = 8 + r() * r() * 48 + r() * 6;
      const x = FACADE + (r() < 0.28 ? 0.6 + r() * 1.4 : 0);
      const shade = 0.75 + r() * 0.5;
      const color: [number, number, number] = [16 * shade, 10 * shade, 38 * shade];
      const lit = 0.08 + r() * 0.35;
      const windows = WINDOW_COLORS.map((c) => ({ color: c, cells: [] as number[] }));
      for (let y = 4.4; y < h - 1.8; y += 3.3) {
        const floorLit = r() < 0.6 ? lit * 1.6 : lit * 0.25;
        for (let dz = 0.9; dz < len - 1.6; dz += 2.4) {
          if (r() < floorLit) {
            const k = r();
            windows[k < 0.55 ? 0 : k < 0.75 ? 1 : k < 0.92 ? 2 : 3].cells.push(dz, y);
          }
        }
      }
      const shop = r() < 0.62 ? SHOP_COLORS[Math.floor(r() * SHOP_COLORS.length)] : null;
      const strip = r() < 0.4 ? { y: 3.7 + r() * 2.4, color: NEON[Math.floor(r() * NEON.length)] } : null;
      buildings.push({ side, z, len, x, h, color, windows, shop, strip });

      const signCount = r() < 0.7 ? 1 + Math.floor(r() * 2) : 0;
      for (let i = 0; i < signCount; i++) {
        const w = 0.75 + r() * 0.45;
        const y = 3.6 + r() * 3;
        const sh = Math.min(2.6 + r() * 5.5, h - y - 0.5);
        if (sh < 1.6) continue;
        signs.push({
          side,
          z: z + 0.8 + r() * Math.max(0.1, len - 1.6),
          x: x - (0.7 + r() * 0.8),
          y,
          w,
          h: sh,
          sprite: signSprite(r, w, sh),
          flicker: r() < 0.22 ? r() * 100 : -1,
          lantern: false,
        });
      }
      if (shop && r() < 0.45) {
        const sprite = r() < 0.65 ? lanterns.red : lanterns.white;
        for (let dz = 1; dz < Math.min(len - 0.5, 9); dz += 1.5) {
          signs.push({ side, z: z + dz, x: x - 0.45, y: 2.55, w: 0.55, h: 0.75, sprite, flicker: -1, lantern: true });
        }
      }
      z += len + (r() < 0.3 ? 1.2 + r() * 2 : 0.15);
    }
  }
  const trails: Trail[] = [];
  const lanes: [number, number, [number, number, number]][] = [
    [-5.2, 0.62, [255, 50, 70]],
    [-1.75, 0.55, [255, 70, 90]],
    [1.75, 1.75, [255, 236, 200]],
    [5.2, 1.6, [255, 214, 150]],
  ];
  for (const [x, rel, color] of lanes) {
    for (let i = 0; i < 4; i++) {
      trails.push({ x, rel, color, z: (TRAIL_LOOP / 4) * i + r() * 40, len: 18 + r() * 40 });
    }
  }
  return { buildings, signs, trails, skyline: skylineSprite() };
}

/* ── Running it ───────────────────────────────────────────────────────────── */

export interface NeonStreet {
  setHue(hue: number | null): void;
  setCalm(calm: boolean): void;
  stop(): void;
}

interface Drop {
  x: number;
  y: number;
  d: number;
}

export function startNeonStreet(cv: HTMLCanvasElement, reducedMotion: boolean): NeonStreet {
  const ctx = cv.getContext('2d', { alpha: false });
  if (!ctx) return { setHue() {}, setCalm() {}, stop() {} };
  const street = buildStreet();

  let W = 0;
  let H = 0;
  let f = 1;
  let cx = 0;
  let hy = 0;
  let vignette: CanvasGradient | null = null;

  let targetHue = 322;
  let hue = 322;
  let calm = false;
  let camZ = 40;
  let speed = 30;
  let boost = 0;
  let dim = 0;
  let t = 3;
  let mouse = 0;
  let mouseTarget = 0;
  let camX = 0;
  let lastCamX = 0;
  let lastScroll = window.scrollY;
  let raf = 0;
  let last = 0;
  const drops: Drop[] = [];

  function resize() {
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const budget = 2_400_000;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (w * h)));
    cv.width = Math.round(w * scale);
    cv.height = Math.round(h * scale);
    ctx!.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
    W = w;
    H = h;
    f = Math.max(w * 0.78, h * 0.62);
    cx = w / 2;
    hy = h * (w < 700 ? 0.5 : 0.53);
    vignette = ctx!.createRadialGradient(cx, h * 0.5, Math.min(w, h) * 0.35, cx, h * 0.5, Math.hypot(w, h) * 0.62);
    vignette.addColorStop(0, 'rgba(3,2,10,0)');
    vignette.addColorStop(1, 'rgba(3,2,10,0.72)');
    const count = w < 700 ? 90 : 170;
    drops.length = 0;
    const r = rng(5);
    for (let i = 0; i < count; i++) drops.push({ x: r() * w, y: r() * h, d: 0.4 + r() * 0.6 });
    if (reducedMotion) draw(0);
  }

  const onScroll = () => {
    const y = window.scrollY;
    boost = Math.min(70, boost + Math.abs(y - lastScroll) * 0.07);
    lastScroll = y;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseTarget = e.clientX / window.innerWidth - 0.5;
  };

  function draw(dt: number) {
    if (!W) return;
    const g = ctx!;
    // ── motion ──
    const scrolled = clamp(window.scrollY / (window.innerHeight * 0.9), 0, 1);
    const cruise = calm ? 17 : 36 - 18 * scrolled;
    boost *= Math.exp(-dt * 2.2);
    speed += (cruise + boost - speed) * (1 - Math.exp(-dt * 2.5));
    camZ += speed * dt;
    t += dt;
    dim += ((calm ? 0.55 : 0.6 * scrolled) - dim) * (1 - Math.exp(-dt * 4));
    const dh = ((targetHue - hue + 540) % 360) - 180;
    hue = (hue + dh * (1 - Math.exp(-dt * 2.5)) + 360) % 360;
    mouse += (mouseTarget - mouse) * (1 - Math.exp(-dt * 3));
    camX = -0.5 + Math.sin(t * 0.31) * 0.9 + Math.sin(t * 0.13) * 0.5 + mouse * 1.4;
    const drift = dt > 0 ? (camX - lastCamX) / dt : 0;
    lastCamX = camX;
    const roll = clamp(-drift * 0.018 + Math.sin(t * 0.23) * 0.008, -0.035, 0.035);
    const pan = Math.sin(t * 0.17) * 0.035 * f + mouse * 0.04 * f;
    const vx = cx + pan;

    const haze = hslRgb(hue, 0.5, 0.15);
    const glow = hslRgb(hue, 0.95, 0.6);
    const X = (x: number, z: number) => vx + (f * (x - camX)) / z;
    const Y = (y: number, z: number) => hy + (f * (CAM_H - y)) / z;
    const fog = (z: number) => clamp((z - 30) / (FAR - 30), 0, 1) ** 0.9;

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    // ── sky ──
    const sky = g.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, '#04020b');
    sky.addColorStop(0.6, rgb(mix([4, 2, 11], haze, 0.45)));
    sky.addColorStop(1, rgb(mix(haze, glow, 0.25)));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    g.save();
    g.translate(vx, hy);
    g.rotate(roll);
    g.translate(-vx, -hy);

    const big = Math.max(W, H) * 1.6;
    const halo = g.createRadialGradient(vx, hy, 0, vx, hy, big * 0.45);
    halo.addColorStop(0, rgb(glow, 0.5));
    halo.addColorStop(0.3, rgb(glow, 0.16));
    halo.addColorStop(1, rgb(glow, 0));
    g.fillStyle = halo;
    g.fillRect(vx - big, hy - big, big * 2, big);

    // Distant skyline at the end of the street.
    const sw = Math.max(W, H) * 0.75;
    const sh = (sw * street.skyline.height) / street.skyline.width;
    g.globalAlpha = 0.95;
    g.drawImage(street.skyline, vx - sw / 2, hy - sh + 1, sw, sh);
    g.globalAlpha = 1;

    // ── road ──
    const road = g.createLinearGradient(0, hy, 0, H);
    road.addColorStop(0, rgb(mix(haze, [6, 4, 16], 0.3)));
    road.addColorStop(0.25, '#0a0618');
    road.addColorStop(1, '#06040f');
    g.fillStyle = road;
    g.fillRect(vx - big, hy, big * 2, big);

    // Sidewalks.
    g.fillStyle = 'rgba(28,18,58,0.85)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(X(s * ROAD, NEAR), Y(0, NEAR));
      g.lineTo(X(s * ROAD, FAR), Y(0, FAR));
      g.lineTo(X(s * FACADE, FAR), Y(0, FAR));
      g.lineTo(X(s * FACADE, NEAR), Y(0, NEAR));
      g.fill();
    }

    // Wet road: the sky glow and every light reflect in it.
    g.globalCompositeOperation = 'lighter';
    const sheen = g.createRadialGradient(vx, hy, 0, vx, hy, (H - hy) * 1.3);
    sheen.addColorStop(0, rgb(glow, 0.35));
    sheen.addColorStop(1, rgb(glow, 0));
    g.save();
    g.translate(vx, hy);
    g.scale(0.35, 1);
    g.translate(-vx, -hy);
    g.fillStyle = sheen;
    g.fillRect(vx - big, hy, big * 2, big);
    g.restore();

    // Road markings.
    const quad = (x1: number, x2: number, z1: number, z2: number) => {
      g.moveTo(X(x1, z1), Y(0, z1));
      g.lineTo(X(x2, z1), Y(0, z1));
      g.lineTo(X(x2, z2), Y(0, z2));
      g.lineTo(X(x1, z2), Y(0, z2));
      g.closePath();
    };
    g.fillStyle = 'rgba(255,240,220,0.32)';
    g.beginPath();
    quad(-0.2, -0.08, NEAR, FAR);
    quad(0.08, 0.2, NEAR, FAR);
    quad(-ROAD - 0.12, -ROAD, NEAR, FAR);
    quad(ROAD, ROAD + 0.12, NEAR, FAR);
    for (const lx of [-3.5, 3.5]) {
      for (let zw = Math.floor((camZ + NEAR) / 14) * 14; zw < camZ + FAR; zw += 14) {
        const z1 = Math.max(zw - camZ, NEAR);
        const z2 = zw - camZ + 6;
        if (z2 > z1) quad(lx - 0.08, lx + 0.08, z1, z2);
      }
    }
    for (let zw = Math.ceil((camZ + NEAR) / 160) * 160; zw < camZ + FAR; zw += 160) {
      const z1 = Math.max(zw - camZ, NEAR);
      const z2 = zw - camZ + 4.5;
      for (let sx = -ROAD + 0.6; sx < ROAD - 0.5; sx += 1.1) if (z2 > z1) quad(sx, sx + 0.55, z1, z2);
    }
    g.fill();

    // Visible signs and buildings, nearest last.
    const signs: { s: Sign; z: number }[] = [];
    for (const s of street.signs) {
      const z = wrap(s.z - camZ, LOOP, 2);
      if (z > NEAR + 0.3 && z < FAR) signs.push({ s, z });
    }
    signs.sort((a, b) => b.z - a.z);

    const flick = (s: Sign) => {
      if (s.flicker < 0) return 1;
      const n = Math.sin(Math.floor(t * 14 + s.flicker) * 12.9898) * 43758.5453;
      return n - Math.floor(n) > 0.93 ? 0.3 : 1;
    };

    // Reflections of signs and lanterns on the wet road.
    for (const { s, z } of signs) {
      // Fainter close to the camera, so the foreground stays clean.
      const a = (1 - fog(z)) * (s.lantern ? 0.4 : 0.3) * clamp(z / 18, 0.25, 1) * flick(s);
      if (a <= 0.01) continue;
      const k = f / z;
      const pad = PAD * k;
      const top = Y(-s.y + 0.2, z);
      const height = (s.h + PAD * 2) * k * 1.5;
      g.globalAlpha = a;
      g.drawImage(s.sprite.refl, X(s.side * s.x, z) - (s.w * k) / 2 - pad, top - pad, s.w * k + pad * 2, height);
    }

    // Shop fronts reflected on the pavement.
    for (const b of street.buildings) {
      if (!b.shop) continue;
      const z1 = Math.max(wrap(b.z - camZ, LOOP, 25), NEAR);
      const z2 = Math.min(wrap(b.z - camZ, LOOP, 25) + b.len, FAR);
      if (z2 <= z1) continue;
      g.globalAlpha = (1 - fog(z1)) * 0.14;
      g.fillStyle = b.shop;
      const x = b.side * (b.x - 0.05);
      g.beginPath();
      g.moveTo(X(x, z1), Y(0, z1));
      g.lineTo(X(x, z2), Y(0, z2));
      g.lineTo(X(x * 0.82, z2), Y(-1.6, z2));
      g.lineTo(X(x * 0.82, z1), Y(-1.6, z1));
      g.fill();
    }

    // Light trails from traffic, with their reflections.
    for (const tr of street.trails) {
      const zHead = wrap(tr.z - camZ * tr.rel, TRAIL_LOOP, 70);
      const z1 = Math.max(zHead, NEAR);
      const z2 = Math.min(zHead + tr.len, FAR);
      if (z2 <= z1) continue;
      const fade = (1 - fog(z1)) * clamp((z1 - 4) / 14, 0, 1);
      for (const off of [-0.72, 0.72]) {
        const x = tr.x + off;
        for (const [y, thick, alpha] of [
          [0.7, 0.07, 1],
          [0.7, 0.24, 0.16],
          [-0.7, 0.1, 0.32],
        ] as const) {
          const grad = g.createLinearGradient(X(x, z1), Y(y, z1), X(x, z2), Y(y, z2));
          grad.addColorStop(0, rgb(tr.color, alpha * fade));
          grad.addColorStop(1, rgb(tr.color, 0));
          g.globalAlpha = 1;
          g.fillStyle = grad;
          g.beginPath();
          g.moveTo(X(x, z1), Y(y + thick, z1));
          g.lineTo(X(x, z2), Y(y + thick * 0.3, z2));
          g.lineTo(X(x, z2), Y(y - thick * 0.3, z2));
          g.lineTo(X(x, z1), Y(y - thick, z1));
          g.fill();
        }
      }
    }

    // ── buildings ──
    g.globalCompositeOperation = 'source-over';
    const visible: { b: Building; z: number }[] = [];
    for (const b of street.buildings) {
      const z = wrap(b.z - camZ, LOOP, 25);
      if (z + b.len > NEAR && z < FAR) visible.push({ b, z });
    }
    visible.sort((a, b) => b.z - a.z);
    for (const { b, z } of visible) {
      const z1 = Math.max(z, NEAR);
      const z2 = Math.min(z + b.len, FAR);
      const x = b.side * b.x;
      const fogNear = fog(z1);
      const body = mix(b.color, haze, fog((z1 + z2) / 2) * 0.85);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      // End wall facing the camera.
      if (z >= NEAR) {
        g.fillStyle = rgb(mix(body, [0, 0, 0], 0.25));
        g.fillRect(X(x, z), Y(b.h, z), X(x + b.side * 30, z) - X(x, z), Y(0, z) - Y(b.h, z));
      }
      // Front of the building along the street.
      g.fillStyle = rgb(body);
      g.beginPath();
      g.moveTo(X(x, z1), Y(0, z1));
      g.lineTo(X(x, z2), Y(0, z2));
      g.lineTo(X(x, z2), Y(b.h, z2));
      g.lineTo(X(x, z1), Y(b.h, z1));
      g.fill();
      if (fogNear > 0.97) continue;
      // Lit windows.
      g.globalAlpha = (1 - fogNear) * 0.85;
      for (const win of b.windows) {
        if (!win.cells.length) continue;
        g.fillStyle = win.color;
        g.beginPath();
        for (let i = 0; i < win.cells.length; i += 2) {
          const w1 = z + win.cells[i];
          const w2 = w1 + 1.25;
          if (w1 < NEAR || w2 > FAR) continue;
          const y = win.cells[i + 1];
          g.moveTo(X(x, w1), Y(y, w1));
          g.lineTo(X(x, w2), Y(y, w2));
          g.lineTo(X(x, w2), Y(y + 1.5, w2));
          g.lineTo(X(x, w1), Y(y + 1.5, w1));
          g.closePath();
        }
        g.fill();
      }
      // Glowing shop front and a neon strip above it.
      g.globalCompositeOperation = 'lighter';
      if (b.shop) {
        const s1 = Math.max(z + 0.4, NEAR);
        const s2 = Math.min(z + b.len - 0.4, FAR);
        if (s2 > s1) {
          g.globalAlpha = (1 - fogNear) * 0.38;
          g.fillStyle = b.shop;
          g.beginPath();
          g.moveTo(X(x, s1), Y(0, s1));
          g.lineTo(X(x, s2), Y(0, s2));
          g.lineTo(X(x, s2), Y(3.1, s2));
          g.lineTo(X(x, s1), Y(3.1, s1));
          g.fill();
        }
      }
      if (b.strip) {
        const { y, color } = b.strip;
        for (const [thick, alpha] of [
          [0.08, 1],
          [0.5, 0.2],
        ] as const) {
          g.globalAlpha = (1 - fogNear) * alpha;
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(X(x, z1), Y(y - thick, z1));
          g.lineTo(X(x, z2), Y(y - thick, z2));
          g.lineTo(X(x, z2), Y(y + thick, z2));
          g.lineTo(X(x, z1), Y(y + thick, z1));
          g.fill();
        }
      }
    }

    // ── signs and lanterns ──
    g.globalCompositeOperation = 'source-over';
    for (const { s, z } of signs) {
      const a = (1 - fog(z)) * flick(s);
      if (a <= 0.01) continue;
      const k = f / z;
      const pad = PAD * k;
      g.globalAlpha = a;
      g.drawImage(
        s.sprite.img,
        X(s.side * s.x, z) - (s.w * k) / 2 - pad,
        Y(s.y + s.h, z) - pad,
        s.w * k + pad * 2,
        s.h * k + pad * 2,
      );
    }

    // ── power poles and overhead wires ──
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(4,2,10,0.9)';
    g.lineCap = 'round';
    const poleX = ROAD + 0.45;
    const poles: number[] = [];
    for (let zw = Math.ceil((camZ + NEAR) / 36) * 36 - 36; zw < camZ + FAR; zw += 36) poles.push(zw - camZ);
    for (const s of [-1, 1]) {
      for (const pz of poles) {
        if (pz < NEAR + 0.5) continue;
        g.lineWidth = Math.max(1, (f * 0.26) / pz);
        g.beginPath();
        g.moveTo(X(s * poleX, pz), Y(0, pz));
        g.lineTo(X(s * poleX, pz), Y(10.6, pz));
        g.stroke();
      }
    }
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i < poles.length - 1; i++) {
      const a = Math.max(poles[i], NEAR + 0.3);
      const b = poles[i + 1];
      if (b <= a) continue;
      const m = (a + b) / 2;
      for (const s of [-1, 1]) {
        for (const wy of [10.2, 9.5]) {
          g.moveTo(X(s * poleX, a), Y(wy, a));
          g.quadraticCurveTo(X(s * poleX, m), Y(wy - 1.6, m), X(s * poleX, b), Y(wy, b));
        }
      }
      if (i % 2 === 1 && poles[i + 1] > 2) {
        const pz = poles[i + 1];
        g.moveTo(X(-poleX, pz), Y(10.2, pz));
        g.quadraticCurveTo(X(0, pz), Y(7.9, pz), X(poleX, pz), Y(10.2, pz));
      }
    }
    g.stroke();

    g.restore();

    // ── rain, streaking outwards with speed ──
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(205,195,255,0.28)';
    g.lineWidth = 1;
    g.beginPath();
    const warp = speed * 0.028;
    for (const d of drops) {
      const vxD = (d.x - vx) * warp * d.d;
      const vyD = (d.y - hy) * warp * d.d + 420 * d.d;
      d.x += vxD * dt;
      d.y += vyD * dt;
      if (d.y > H + 20 || d.x < -20 || d.x > W + 20) {
        d.x = vx + (Math.random() - 0.5) * W * 0.9;
        d.y = Math.random() * H * 0.7;
      }
      const len = 0.035;
      g.moveTo(d.x, d.y);
      g.lineTo(d.x - vxD * len, d.y - vyD * len);
    }
    g.stroke();

    // ── finishing ──
    g.globalCompositeOperation = 'source-over';
    if (vignette) {
      g.fillStyle = vignette;
      g.fillRect(0, 0, W, H);
    }
    if (dim > 0.005) {
      g.fillStyle = `rgba(8,5,20,${dim})`;
      g.fillRect(0, 0, W, H);
    }
  }

  function frame(now: number) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    draw(dt);
    raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(cv);
  resize();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  if (!reducedMotion) raf = requestAnimationFrame(frame);

  return {
    setHue(h) {
      targetHue = h ?? 322;
      if (reducedMotion) {
        hue = targetHue;
        draw(0);
      }
    },
    setCalm(c) {
      calm = c;
      if (reducedMotion) {
        dim = c ? 0.55 : 0;
        draw(0);
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onMove);
    },
  };
}
