/**
 * The graffiti wall behind every page, in the style of the EP GEAR mailer
 * bags: matte black covered in neon spray-paint swooshes that drip, paint
 * splatters, and scratchy white marker scribbles (zigzags, slashes, crosses,
 * stars, arrows and made-up tags).
 *
 * Everything is drawn by code from a fixed random seed, so the wall looks the
 * same on every visit. It is painted in two layers (spray paint at the back,
 * marker in front) onto tall canvases that repeat top to bottom; scrolling
 * slides the layers at different speeds for depth. On a full page load the
 * wall paints itself in, stroke by stroke, and the drips run down afterwards.
 *
 * Brushes:
 * - Spray paint stamps many soft round dabs along a curve, so the middle
 *   builds up solid and the edges stay fuzzy, with stray "overspray" dots.
 * - Marker strokes are filled ribbons with rough edges, scratched-out streaks
 *   and a dry-brush tail that splits into bristle hairs.
 * Each mark can draw any slice of itself (from a to b of its length), which
 * is what lets the wall paint itself in without redrawing.
 */

export type Pt = { x: number; y: number };
type Rng = () => number;

/** One brush mark. draw() paints the part between progress a and b (0–1). */
export interface Mark {
  layer: 0 | 1;
  /** Seconds after painting starts. */
  start: number;
  /** Seconds to paint; 0 paints it at once. */
  dur: number;
  /** How the paint speeds up and slows down along the mark. */
  ease: (p: number) => number;
  /** Top and bottom of everything the mark can touch, in wall pixels. */
  y0: number;
  y1: number;
  /** Progress painted so far. */
  done: number;
  draw(ctx: CanvasRenderingContext2D, a: number, b: number): void;
}

/* ── Colours (taken from the mailer bag artwork) ──────────────────────────── */

const PAINTS: { c: string; w: number }[] = [
  { c: '#ff2e93', w: 5 }, // hot pink
  { c: '#8b3dff', w: 4 }, // purple
  { c: '#ff6a1a', w: 3.2 }, // orange
  { c: '#2f6bff', w: 3 }, // blue
  { c: '#e23bff', w: 2 }, // magenta
  { c: '#a6ff2e', w: 1.4 }, // lime
  { c: '#ffd23a', w: 1 }, // yellow
  { c: '#2fd2ff', w: 1.4 }, // cyan
  { c: '#ff3b4e', w: 1 }, // red
];
export const MARKER_WHITE = '#f5f1ea';

/* ── Small helpers ────────────────────────────────────────────────────────── */

export function mulberry32(seed: number): Rng {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const range = (r: Rng, a: number, b: number) => a + (b - a) * r();
/** Roughly bell-shaped, mean 0, spread about 1. */
const gauss = (r: Rng) => (r() + r() + r() - 1.5) * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const easeOut = (p: number) => 1 - (1 - p) ** 2;
const easeDrip = (p: number) => 1 - (1 - p) ** 2.4;
const linear = (p: number) => p;

function pickPaint(r: Rng, avoid: string[] = []): string {
  const pool = PAINTS.filter((p) => !avoid.includes(p.c));
  let total = 0;
  for (const p of pool) total += p.w;
  let x = r() * total;
  for (const p of pool) if ((x -= p.w) <= 0) return p.c;
  return pool[0].c;
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex: string, a: number) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function lighten(hex: string, f: number) {
  const [r, g, b] = hexRgb(hex).map((v) => Math.round(v + (255 - v) * f));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Soft round dab, pre-coloured, reused for every spray stroke of that colour. */
const sprites = new Map<string, HTMLCanvasElement>();
function dab(color: string): HTMLCanvasElement {
  let s = sprites.get(color);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = s.height = 64;
  const g = s.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, rgba(color, 1));
  grd.addColorStop(0.5, rgba(color, 0.82));
  grd.addColorStop(0.78, rgba(color, 0.3));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, s);
  return s;
}

/* ── Paths ────────────────────────────────────────────────────────────────── */

/** Smooth curve through the control points, sampled every `step` pixels. */
export function curve(ctrl: Pt[], step = 2): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(i - 1, 0)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(i + 2, ctrl.length - 1)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/** Straight lines between the points (sharp corners), sampled every `step` pixels. */
function lines(ctrl: Pt[], step = 1.6): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const a = ctrl[i];
    const b = ctrl[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let j = 0; j < n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n });
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/** Arc lengths and unit normals along a sampled path. */
function measure(pts: Pt[]) {
  const n = pts.length;
  const cum = new Float32Array(n);
  const nx = new Float32Array(n);
  const ny = new Float32Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)];
    const b = pts[Math.min(i + 1, n - 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    nx[i] = -(b.y - a.y) / len;
    ny[i] = (b.x - a.x) / len;
  }
  return { cum, nx, ny, total: cum[n - 1] || 1 };
}

/** A wandering stroke path: starts at (x, y), heads along angle `th`. */
function wander(r: Rng, x: number, y: number, th: number, len: number, bend = 0.35, parts = 3): Pt[] {
  const ctrl: Pt[] = [{ x, y }];
  for (let i = 0; i < parts; i++) {
    th += range(r, -bend, bend);
    x += (Math.cos(th) * len) / parts;
    y += (Math.sin(th) * len) / parts;
    ctrl.push({ x, y });
  }
  return ctrl;
}

/* ── Spray paint ──────────────────────────────────────────────────────────── */

export type Profile = (t: number) => number;
/** Thick where the can starts, thinning out as it flicks away. */
export const FLICK: Profile = (t) => (0.55 + 0.45 * Math.min(1, t / 0.12)) * Math.pow(1 - t, 0.5);
/** Thin – thick – thin. */
export const SWELL: Profile = (t) => 0.18 + 0.82 * Math.pow(Math.sin(Math.PI * t), 0.6);

/**
 * A spray-paint stroke along `pts`: soft dabs, a brighter core, stray
 * overspray dots, and (if asked) drips that run down once the paint is on.
 */
export function sprayMarks(
  r: Rng,
  pts: Pt[],
  color: string,
  width: number,
  o: { profile?: Profile; layer?: 0 | 1; start?: number; dur?: number; drips?: number; k?: number } = {},
): Mark[] {
  const profile = o.profile ?? FLICK;
  const k = o.k ?? 1;
  const start = o.start ?? 0;
  const { cum, nx, ny, total } = measure(pts);
  const dur = o.dur ?? 0.14 + total / 2400;
  const phase = r() * 10;

  const at = (s: number) => {
    // Binary search for the segment that holds arc length s
    let lo = 0;
    let hi = pts.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const seg = cum[i + 1] - cum[i] || 1;
    const f = clamp((s - cum[i]) / seg, 0, 1);
    return {
      x: pts[i].x + (pts[i + 1].x - pts[i].x) * f,
      y: pts[i].y + (pts[i + 1].y - pts[i].y) * f,
      nx: nx[i],
      ny: ny[i],
    };
  };
  const radius = (s: number) => (width / 2) * profile(s / total) * (1 + 0.1 * Math.sin(s * 0.045 + phase));

  // Dabs, packed as x, y, radius
  const dabs: number[] = [];
  for (let s = 0; s <= total;) {
    const p = at(s);
    const rad = Math.max(0.6, radius(s));
    dabs.push(p.x, p.y, rad);
    s += Math.max(0.7, rad * 0.16);
  }
  const nd = dabs.length / 3;

  // Overspray dots, packed as t, x, y, size, alpha
  const dots: number[] = [];
  const count = Math.round(total * (0.4 + width / 40));
  for (let i = 0; i < count; i++) {
    const s = r() * total;
    const p = at(s);
    const rad = Math.max(1.5, radius(s));
    const side = r() < 0.5 ? -1 : 1;
    const off = rad * (0.85 + Math.abs(gauss(r)) * 0.95) * side;
    const along = gauss(r) * rad * 0.4;
    dots.push(
      s / total,
      p.x + p.nx * off - p.ny * along,
      p.y + p.ny * off + p.nx * along,
      range(r, 0.35, 1.5) * Math.sqrt(k),
      range(r, 0.3, 0.9),
    );
  }
  // Order dots by position so each slice draws its own
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => dots[a * 5] - dots[b * 5]);
  const sorted = new Float32Array(count * 5);
  order.forEach((src, i) => sorted.set(dots.slice(src * 5, src * 5 + 5), i * 5));

  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < nd; i++) {
    y0 = Math.min(y0, dabs[i * 3 + 1] - dabs[i * 3 + 2] * 3);
    y1 = Math.max(y1, dabs[i * 3 + 1] + dabs[i * 3 + 2] * 3);
  }

  const core = dab(color);
  const hot = dab(lighten(color, 0.5));
  const alpha = 0.3;
  const marks: Mark[] = [
    {
      layer: o.layer ?? 0,
      start,
      dur,
      ease: easeInOut,
      y0,
      y1,
      done: 0,
      draw(ctx, a, b) {
        const i0 = Math.floor(a * nd);
        const i1 = b >= 1 ? nd : Math.floor(b * nd);
        ctx.globalAlpha = alpha;
        for (let i = i0; i < i1; i++) {
          const rad = dabs[i * 3 + 2];
          ctx.drawImage(core, dabs[i * 3] - rad, dabs[i * 3 + 1] - rad, rad * 2, rad * 2);
        }
        ctx.globalAlpha = 0.085;
        for (let i = i0; i < i1; i++) {
          const rad = dabs[i * 3 + 2] * 0.45;
          ctx.drawImage(hot, dabs[i * 3] - rad, dabs[i * 3 + 1] - rad, rad * 2, rad * 2);
        }
        ctx.fillStyle = color;
        for (let i = 0; i < count; i++) {
          const t = sorted[i * 5];
          if (t < a || t >= b) continue;
          const sz = sorted[i * 5 + 3];
          ctx.globalAlpha = sorted[i * 5 + 4];
          ctx.fillRect(sorted[i * 5 + 1] - sz, sorted[i * 5 + 2] - sz, sz * 2, sz * 2);
        }
        ctx.globalAlpha = 1;
      },
    },
  ];

  // Drips: they hang from the lower edge and run down after the paint lands
  const drips = o.drips ?? 0;
  for (let d = 0; d < drips; d++) {
    const t = range(r, 0.1, 0.7);
    const s = t * total;
    const p = at(s);
    const rad = radius(s);
    if (rad < 3) continue;
    const x = p.x + range(r, -0.35, 0.35) * rad;
    const top = p.y + rad * 0.4;
    const w = clamp(rad * range(r, 0.16, 0.26), 1.3, 6 * k);
    const len = (14 + 150 * r() ** 2) * k * Math.sqrt(rad / (12 * k));
    marks.push(
      dripMark(x, top, len, w, color, o.layer ?? 0, start + dur * t + range(r, 0.05, 0.25), range(r, 0.8, 1.9)),
    );
  }
  return marks;
}

/** A paint drip running straight down from (x, top), ending in a small bulb. */
export function dripMark(
  x: number,
  top: number,
  len: number,
  w: number,
  color: string,
  layer: 0 | 1,
  start: number,
  dur: number,
): Mark {
  const bulb = w * 0.72;
  return {
    layer,
    start,
    dur,
    ease: easeDrip,
    y0: top - 2,
    y1: top + len + bulb * 2,
    done: 0,
    draw(ctx, a, b) {
      const ya = top + len * a;
      const yb = top + len * b;
      const wa = w * (1 - 0.28 * a);
      const wb = w * (1 - 0.28 * b);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(x - wa / 2, ya - 0.5);
      ctx.lineTo(x + wa / 2, ya - 0.5);
      ctx.lineTo(x + wb / 2, yb);
      ctx.lineTo(x - wb / 2, yb);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, yb, wb / 2, 0, Math.PI * 2);
      ctx.fill();
      if (b >= 1) {
        ctx.beginPath();
        ctx.ellipse(x, yb + bulb * 0.35, bulb * 0.9, bulb, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

/** A splat of paint: an uneven blob with spikes and flung droplets. */
function splatMark(r: Rng, x: number, y: number, rad: number, color: string, layer: 0 | 1, start: number): Mark {
  const blob: Pt[] = [];
  const nb = 15;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2;
    const d = rad * range(r, 0.7, 1.1);
    blob.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  }
  const spikes: number[] = []; // angle, length, base width
  const ns = 3 + Math.floor(r() * 5);
  for (let i = 0; i < ns; i++) spikes.push(r() * Math.PI * 2, rad * range(r, 0.8, 2.1), rad * range(r, 0.22, 0.45));
  const drops: number[] = []; // distance, angle, size, stretch
  const nd = 14 + Math.floor(r() * 30);
  for (let i = 0; i < nd; i++) {
    const dist = rad * (1.25 + 4.2 * r() ** 1.6);
    const size = Math.max(0.5, rad * 0.3 * (1 - dist / (rad * 6.5)) * range(r, 0.3, 1));
    drops.push(dist, r() * Math.PI * 2, size, r() < 0.25 ? range(r, 1.8, 3.4) : 1);
  }
  const order = Array.from({ length: nd }, (_, i) => i).sort((a, b) => drops[a * 4] - drops[b * 4]);
  return {
    layer,
    start,
    dur: 0.12,
    ease: linear,
    y0: y - rad * 6,
    y1: y + rad * 6,
    done: 0,
    draw(ctx, a, b) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.95;
      if (a === 0) {
        ctx.beginPath();
        for (let i = 0; i <= nb; i++) {
          const p = blob[i % nb];
          const q = blob[(i + 1) % nb];
          const mx = (p.x + q.x) / 2;
          const my = (p.y + q.y) / 2;
          if (i === 0) ctx.moveTo(mx, my);
          else ctx.quadraticCurveTo(p.x, p.y, mx, my);
        }
        ctx.fill();
        for (let i = 0; i < ns; i++) {
          const ang = spikes[i * 3];
          const len = spikes[i * 3 + 1];
          const bw = spikes[i * 3 + 2];
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          ctx.beginPath();
          ctx.moveTo(x - s * bw, y + c * bw);
          ctx.lineTo(x + c * (rad + len), y + s * (rad + len));
          ctx.lineTo(x + s * bw, y - c * bw);
          ctx.fill();
        }
      }
      const i0 = Math.floor(a * nd);
      const i1 = b >= 1 ? nd : Math.floor(b * nd);
      for (let j = i0; j < i1; j++) {
        const i = order[j];
        const dist = drops[i * 4];
        const ang = drops[i * 4 + 1];
        const size = drops[i * 4 + 2];
        const stretch = drops[i * 4 + 3];
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, size * stretch, size, ang, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

/* ── Marker ───────────────────────────────────────────────────────────────── */

/**
 * A marker stroke along `pts`: a filled ribbon with rough edges and
 * scratched-out streaks. With `bristle`, the end splits into dry-brush hairs.
 */
function markerMark(
  r: Rng,
  pts: Pt[],
  color: string,
  width: number,
  k: number,
  start: number,
  o: { bristle?: boolean; taper?: boolean; dur?: number; layer?: 0 | 1 } = {},
): Mark {
  const n = pts.length;
  const { cum, nx, ny, total } = measure(pts);
  const bristle = o.bristle ?? true;
  const tb = bristle ? range(r, 0.72, 0.88) : 1;
  const lx = new Float32Array(n);
  const ly = new Float32Array(n);
  const rx = new Float32Array(n);
  const ry = new Float32Array(n);
  const w = new Float32Array(n);
  let ib = n - 1;
  for (let i = 0; i < n; i++) {
    const t = cum[i] / total;
    if (t >= tb && ib === n - 1 && bristle) ib = i;
    const taper = o.taper === false ? 1 : 1 - (bristle ? 0.2 : 0.7) * smooth(0.6, 1, t);
    w[i] = width * (0.55 + 0.45 * smooth(0, 0.07, t)) * taper * (1 + (r() - 0.5) * 0.2);
    const hl = w[i] / 2 + (r() - 0.5) * 0.6 * k;
    const hr = w[i] / 2 + (r() - 0.5) * 0.6 * k;
    lx[i] = pts[i].x + nx[i] * hl;
    ly[i] = pts[i].y + ny[i] * hl;
    rx[i] = pts[i].x - nx[i] * hr;
    ry[i] = pts[i].y - ny[i] * hr;
  }
  const wb = w[ib];
  const hairs: { o: number; end: number; w: number; splay: number }[] = [];
  if (bristle) {
    const m = 3 + Math.floor(r() * 4);
    for (let j = 0; j < m; j++) {
      const endT = range(r, tb + (1 - tb) * 0.3, 1);
      let end = ib;
      while (end < n - 1 && cum[end] / total < endT) end++;
      hairs.push({ o: range(r, -0.5, 0.5), end, w: range(r, 0.55, 1.3) * k, splay: range(r, 0.2, 1.1) });
    }
  }
  const scratches: { o: number; w: number; dash: number[] }[] = [];
  const ns = width > 3 * k ? 1 + Math.floor(r() * 2.6) : 0;
  for (let j = 0; j < ns; j++)
    scratches.push({
      o: range(r, -0.32, 0.32),
      w: range(r, 0.4, 0.95) * k,
      dash: [range(r, 5, 18) * k, range(r, 2, 7) * k],
    });

  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    y0 = Math.min(y0, p.y - width * 1.5);
    y1 = Math.max(y1, p.y + width * 1.5);
  }

  return {
    layer: o.layer ?? 1,
    start,
    dur: o.dur ?? 0.07 + total / 3200,
    ease: easeOut,
    y0,
    y1,
    done: 0,
    draw(ctx, a, b) {
      const i0 = Math.max(0, Math.floor(a * (n - 1)) - 1);
      const i1 = Math.min(n - 1, Math.ceil(b * (n - 1)));
      if (i1 <= i0) return;
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      const j1 = Math.min(i1, ib);
      if (j1 > i0) {
        ctx.globalAlpha = 0.97;
        ctx.beginPath();
        ctx.moveTo(lx[i0], ly[i0]);
        for (let i = i0 + 1; i <= j1; i++) ctx.lineTo(lx[i], ly[i]);
        for (let i = j1; i >= i0; i--) ctx.lineTo(rx[i], ry[i]);
        ctx.closePath();
        ctx.fill();
        // Streaks where the marker skipped
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 0.85;
        for (const s of scratches) {
          ctx.lineWidth = s.w;
          ctx.setLineDash(s.dash);
          ctx.lineDashOffset = cum[i0];
          ctx.beginPath();
          for (let i = i0; i <= j1; i++) {
            const off = s.o * w[i];
            const px = pts[i].x + nx[i] * off;
            const py = pts[i].y + ny[i] * off;
            if (i === i0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalCompositeOperation = 'source-over';
      }
      // Dry-brush hairs at the end of the stroke
      if (hairs.length && i1 > ib) {
        ctx.globalAlpha = 0.95;
        ctx.lineCap = 'round';
        for (const h of hairs) {
          const from = Math.max(i0, ib - 1);
          const to = Math.min(i1, h.end);
          if (to <= from) continue;
          ctx.lineWidth = h.w;
          ctx.beginPath();
          for (let i = from; i <= to; i++) {
            const t = (cum[i] / total - tb) / (1 - tb || 1);
            const off = h.o * wb * (1 + h.splay * Math.max(0, t));
            const px = pts[i].x + nx[i] * off;
            const py = pts[i].y + ny[i] * off;
            if (i === from) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

/* ── Marker shapes ────────────────────────────────────────────────────────── */

type MarkerKind = 'zigzag' | 'hatch' | 'flick' | 'cross' | 'star' | 'arrow' | 'tag' | 'ring';
const KINDS: [MarkerKind, number][] = [
  ['zigzag', 26],
  ['hatch', 18],
  ['flick', 14],
  ['cross', 12],
  ['star', 8],
  ['arrow', 7],
  ['tag', 10],
  ['ring', 5],
];
function pickKind(r: Rng): MarkerKind {
  let x = r() * 100;
  for (const [kind, w] of KINDS) if ((x -= w) <= 0) return kind;
  return 'zigzag';
}

/** Sharp back-and-forth lightning line. */
function zigzagPts(r: Rng, x: number, y: number, th: number, len: number, amp: number, steps: number): Pt[] {
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  const v: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const along = (i / steps) * len + range(r, -0.15, 0.15) * (len / steps);
    const side = (i % 2 ? 1 : -1) * amp * range(r, 0.55, 1.2);
    v.push({ x: x + dx * along - dy * side, y: y + dy * along + dx * side });
  }
  return lines(v);
}

/** A quick slightly curved slash. */
function flickPts(r: Rng, x: number, y: number, th: number, len: number): Pt[] {
  const bow = range(r, -0.18, 0.18) * len;
  const dx = Math.cos(th);
  const dy = Math.sin(th);
  return curve(
    [
      { x, y },
      { x: x + (dx * len) / 2 - dy * bow, y: y + (dy * len) / 2 + dx * bow },
      { x: x + dx * len, y: y + dy * len },
    ],
    1.5,
  );
}

/** A made-up handstyle tag: looping cursive with a few tall strokes. */
function tagPts(r: Rng, x: number, y: number, len: number, h: number, slant: number): Pt[] {
  const loops = 3 + Math.floor(r() * 4);
  const U = loops * Math.PI * 2;
  const adv = len / U;
  const loop = adv * range(r, 1.4, 2.3);
  const heights = Array.from({ length: loops + 2 }, () => (r() < 0.25 ? range(r, 1.5, 2.1) : range(r, 0.6, 1.1)));
  const c = Math.cos(slant);
  const s = Math.sin(slant);
  const pts: Pt[] = [];
  for (let u = 0; u <= U; u += 0.1) {
    const li = u / (Math.PI * 2);
    const hh = heights[Math.floor(li)] + (heights[Math.floor(li) + 1] - heights[Math.floor(li)]) * (li % 1);
    const px = adv * u - loop * Math.sin(u);
    const py = -(h / 2) * hh * (1 - Math.cos(u));
    pts.push({ x: x + px * c - py * s, y: y + px * s + py * c });
  }
  return pts;
}

/** An open, slightly spiralling ring, like a quick circle round something. */
function ringPts(r: Rng, x: number, y: number, rx: number, ry: number, rot: number): Pt[] {
  const a0 = r() * Math.PI * 2;
  const sweep = Math.PI * 2 * range(r, 0.85, 1.05);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pts: Pt[] = [];
  const n = Math.ceil((sweep * Math.max(rx, ry)) / 2);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + sweep * t;
    const g = 1 + 0.08 * t;
    const px = Math.cos(a) * rx * g;
    const py = Math.sin(a) * ry * g;
    pts.push({ x: x + px * c - py * s, y: y + px * s + py * c });
  }
  return pts;
}

/** Marker scribble of the given kind centred near (x, y). */
function markerShape(
  r: Rng,
  kind: MarkerKind,
  x: number,
  y: number,
  sz: number,
  k: number,
  color: string,
  start: number,
): Mark[] {
  const w = range(r, 4.5, 9) * sz;
  const th = r() < 0.6 ? range(r, -1.1, -0.35) : range(r, -0.3, 0.5);
  const out: Mark[] = [];
  const add = (pts: Pt[], o: { bristle?: boolean; width?: number; delay?: number } = {}) =>
    out.push(markerMark(r, pts, color, o.width ?? w, k, start + (o.delay ?? 0), { bristle: o.bristle }));

  switch (kind) {
    case 'zigzag': {
      const len = range(r, 90, 220) * sz;
      add(
        zigzagPts(
          r,
          x - (Math.cos(th) * len) / 2,
          y - (Math.sin(th) * len) / 2,
          th,
          len,
          range(r, 9, 22) * sz,
          4 + Math.floor(r() * 5),
        ),
      );
      break;
    }
    case 'hatch': {
      const m = 3 + Math.floor(r() * 4);
      const len = range(r, 26, 70) * sz;
      const a = range(r, -1.4, -0.6);
      const gap = range(r, 7, 13) * sz;
      for (let i = 0; i < m; i++) {
        const l = len * range(r, 0.7, 1.15);
        const ox = x + Math.cos(a + Math.PI / 2) * gap * (i - m / 2) + range(r, -3, 3) * sz;
        const oy = y + Math.sin(a + Math.PI / 2) * gap * (i - m / 2);
        add(flickPts(r, ox, oy + l / 2, a + range(r, -0.12, 0.12), l), { width: w * 0.85, delay: i * 0.035 });
      }
      break;
    }
    case 'flick': {
      const len = range(r, 60, 160) * sz;
      add(flickPts(r, x - (Math.cos(th) * len) / 2, y - (Math.sin(th) * len) / 2, th, len), { width: w * 1.15 });
      break;
    }
    case 'cross': {
      const len = range(r, 22, 46) * sz;
      const a = range(r, 0.55, 1.0);
      add(flickPts(r, x - (Math.cos(a) * len) / 2, y - (Math.sin(a) * len) / 2, a, len));
      add(flickPts(r, x - (Math.cos(-a) * len) / 2, y + (Math.sin(a) * len) / 2, -a, len), { delay: 0.05 });
      break;
    }
    case 'star': {
      const len = range(r, 26, 54) * sz;
      const m = 3 + Math.floor(r() * 2);
      const a0 = r() * Math.PI;
      for (let i = 0; i < m; i++) {
        const a = a0 + (i / m) * Math.PI + range(r, -0.12, 0.12);
        add(flickPts(r, x - (Math.cos(a) * len) / 2, y - (Math.sin(a) * len) / 2, a, len), {
          width: w * 0.8,
          delay: i * 0.04,
          bristle: false,
        });
      }
      break;
    }
    case 'arrow': {
      const len = range(r, 60, 130) * sz;
      const sx = x - (Math.cos(th) * len) / 2;
      const sy = y - (Math.sin(th) * len) / 2;
      const tx = sx + Math.cos(th) * len;
      const ty = sy + Math.sin(th) * len;
      add(flickPts(r, sx, sy, th, len), { bristle: false });
      const head = len * range(r, 0.22, 0.32);
      for (const side of [-1, 1])
        add(flickPts(r, tx, ty, th + Math.PI + side * range(r, 0.45, 0.65), head), { delay: 0.06, bristle: false });
      break;
    }
    case 'tag': {
      const len = range(r, 90, 200) * sz;
      const h = range(r, 18, 34) * sz;
      const slant = range(r, -0.45, -0.1);
      add(tagPts(r, x - len / 2, y + h / 2, len, h, slant), { width: w * 0.65, bristle: false });
      add(flickPts(r, x - len * 0.55, y + h * 0.9, slant + range(r, -0.08, 0.05), len * 1.15), {
        width: w * 0.8,
        delay: 0.12,
      });
      break;
    }
    case 'ring': {
      const rx = range(r, 30, 70) * sz;
      add(ringPts(r, x, y, rx, rx * range(r, 0.45, 0.8), range(r, -0.6, 0.6)), { width: w * 0.8, bristle: false });
      break;
    }
  }
  return out;
}

/* ── The whole wall ───────────────────────────────────────────────────────── */

/**
 * Plans every mark on a wall W wide and H tall (it repeats every H pixels).
 * Marks inside the first `firstScreen` pixels are timed to paint in from the
 * top down; the rest are painted at once.
 */
export function planWall(W: number, H: number, firstScreen: number): Mark[] {
  const r = mulberry32(20261224 + Math.round(W));
  const k = clamp(W / 1440, 0.44, 1.2);
  const marks: Mark[] = [];
  // Always draws one random number, so the wall looks the same at any screen height
  const timeFor = (y: number) => {
    const jitter = r() * 0.45;
    return y < firstScreen ? clamp(y / firstScreen, 0, 1) * 0.85 + jitter : -1;
  };

  // Faint coloured haze, like light catching the paint
  const glows = Math.round((W * H) / (700 * 700)) + 2;
  for (let i = 0; i < glows; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = range(r, 220, 460) * k;
    const color = pickPaint(r);
    const alpha = range(r, 0.03, 0.06);
    marks.push({
      layer: 0,
      start: 0,
      dur: 0,
      ease: linear,
      y0: y - rad,
      y1: y + rad,
      done: 0,
      draw(ctx) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, rgba(color, alpha));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      },
    });
  }

  // Clusters of paint, thicker towards the sides of the page
  const cell = 215 * k;
  const cols = Math.max(2, Math.round(W / cell));
  const rows = Math.max(3, Math.round(H / cell));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = (col + 0.5 + (r() - 0.5) * 0.85) * (W / cols);
      const cy = (row + 0.5 + (r() - 0.5) * 0.85) * (H / rows);
      const edge = Math.min(1, Math.abs(cx / W - 0.5) * 2);
      const keep = 0.22 + 0.78 * edge ** 1.2;
      // Phones: the whole first screen is content, so keep it lighter there
      const hero = cy >= firstScreen ? 1 : W < 700 ? (cy < firstScreen * 0.45 ? 0.6 : 0.3) : edge < 0.5 ? 0.12 : 1;
      if (r() > keep * hero) continue;
      const sz = k * (0.72 + 0.45 * edge) * range(r, 0.85, 1.15);
      const t = timeFor(cy);
      const timed = (dt: number) => (t < 0 ? 0 : t + dt);

      // Spray swooshes
      const th0 = r() < 0.6 ? range(r, -1.1, -0.45) : r() < 0.6 ? range(r, 0.4, 0.95) : range(r, -1.75, -1.4);
      const nSpray = 1 + Math.floor(r() * 2.4);
      const used: string[] = [];
      for (let i = 0; i < nSpray; i++) {
        const color = pickPaint(r, used);
        used.push(color);
        const len = range(r, 110, 270) * sz;
        const width = range(r, 20, 44) * sz;
        const th = th0 + range(r, -0.35, 0.35);
        const sx = cx + (r() - 0.5) * 90 * sz - (Math.cos(th) * len) / 2;
        const sy = cy + (r() - 0.5) * 90 * sz - (Math.sin(th) * len) / 2;
        marks.push(
          ...sprayMarks(r, curve(wander(r, sx, sy, th, len), 2), color, width, {
            profile: r() < 0.7 ? FLICK : SWELL,
            start: timed(i * 0.11),
            drips: width > 26 * sz ? 1 + Math.floor(r() * 4.5) : Math.floor(r() * 2.6),
            k,
          }),
        );
      }
      if (r() < 0.45) {
        const color = r() < 0.2 ? MARKER_WHITE : pickPaint(r);
        marks.push(
          splatMark(
            r,
            cx + (r() - 0.5) * 140 * sz,
            cy + (r() - 0.5) * 140 * sz,
            range(r, 5, 14) * sz,
            color,
            0,
            timed(range(r, 0.05, 0.35)),
          ),
        );
      }

      // Lightning stacks in several colours, as on the side of the bag
      if (edge > 0.55 && r() < 0.4) {
        const th = range(r, -0.5, 0.3);
        const len = range(r, 120, 230) * sz;
        const amp = range(r, 12, 24) * sz;
        const steps = 4 + Math.floor(r() * 4);
        const gap = range(r, 10, 16) * sz;
        const m = 3 + Math.floor(r() * 2);
        const seed = r() * 1e9;
        for (let i = 0; i < m; i++) {
          const rr = mulberry32(seed);
          const color = i % 2 === 0 ? MARKER_WHITE : pickPaint(r);
          const ox = cx - Math.sin(th) * gap * (i - m / 2) - (Math.cos(th) * len) / 2;
          const oy = cy + Math.cos(th) * gap * (i - m / 2) - (Math.sin(th) * len) / 2;
          marks.push(
            markerMark(
              r,
              zigzagPts(rr, ox, oy, th, len, amp, steps),
              color,
              range(r, 3, 5.5) * sz,
              k,
              timed(0.2 + i * 0.07),
            ),
          );
        }
      }

      // White marker scribbles on top
      const nMarker = 2 + Math.floor(r() * 3);
      for (let i = 0; i < nMarker; i++) {
        const color = r() < 0.82 ? MARKER_WHITE : pickPaint(r);
        marks.push(
          ...markerShape(
            r,
            pickKind(r),
            cx + (r() - 0.5) * 170 * sz,
            cy + (r() - 0.5) * 170 * sz,
            sz,
            k,
            color,
            timed(0.22 + i * 0.09),
          ),
        );
      }
    }
  }

  // Little extras scattered everywhere: crosses, dots, small splats
  const extras = Math.round(((W * H) / (150 * 150)) * 0.22);
  for (let i = 0; i < extras; i++) {
    const x = r() * W;
    const y = r() * H;
    const t = timeFor(y);
    const start = t < 0 ? 0 : t + 0.3;
    const color = r() < 0.5 ? MARKER_WHITE : pickPaint(r);
    const roll = r();
    if (roll < 0.4) marks.push(...markerShape(r, 'cross', x, y, k * range(r, 0.45, 0.75), k, color, start));
    else if (roll < 0.75) marks.push(splatMark(r, x, y, range(r, 1.6, 4.5) * k, color, roll < 0.6 ? 0 : 1, start));
    else marks.push(...markerShape(r, 'star', x, y, k * range(r, 0.4, 0.6), k, color, start));
  }

  for (const m of marks) if (m.start === 0 && m.y0 > firstScreen) m.dur = 0;
  return marks;
}

/* ── Running it ───────────────────────────────────────────────────────────── */

/**
 * Paints whatever each mark has reached by time T (seconds) since the last
 * call; `paint` draws one slice. Returns true while any mark is unfinished.
 */
export function stepMarks(marks: Mark[], T: number, paint: (m: Mark, a: number, b: number) => void): boolean {
  let pending = false;
  for (const m of marks) {
    if (m.done >= 1) continue;
    const p = m.dur <= 0 ? (T >= m.start || m.start === 0 ? 1 : 0) : clamp((T - m.start) / m.dur, 0, 1);
    if (p > m.done) {
      paint(m, m.ease(m.done), p >= 1 ? 1 : m.ease(p));
      m.done = p;
    }
    if (m.done < 1) pending = true;
  }
  return pending;
}

export interface GraffitiWall {
  /** Calm pages show the wall dimmer and still. */
  setCalm(calm: boolean): void;
  stop(): void;
}

/** Each layer canvas is capped at this many pixels (memory on phones). */
const MAX_PIXELS = 7_000_000;
/** The wall repeats every this many CSS pixels. */
const TILE = 1400;
/** How far each layer moves per pixel scrolled (back, front). */
const RATES = [0.1, 0.22];

/**
 * Paints the wall into `root` and keeps it in step with scrolling.
 * `delay` (seconds) holds the paint-in back, e.g. while the logo intro plays.
 */
export function startGraffitiWall(root: HTMLElement, o: { reducedMotion: boolean; delay: number }): GraffitiWall {
  const layers = [document.createElement('canvas'), document.createElement('canvas')];
  root.append(...layers);
  let ctxs: CanvasRenderingContext2D[] = [];
  let marks: Mark[] = [];
  let W = 0;
  let V = 0;
  let t0 = 0;
  let painting = false;
  let calm = false;
  let raf = 0;
  let stopped = false;
  let resizeTimer = 0;

  function build(animate: boolean) {
    W = root.clientWidth || window.innerWidth;
    V = Math.max(window.innerHeight, window.screen?.height || 0) + 40;
    const css = W * (TILE + V);
    const px = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / css));
    ctxs = layers.map((c) => {
      c.width = Math.round(W * px);
      c.height = Math.round((TILE + V) * px);
      c.style.width = `${W}px`;
      c.style.height = `${TILE + V}px`;
      const g = c.getContext('2d')!;
      g.setTransform(px, 0, 0, px, 0, 0);
      return g;
    });
    marks = planWall(W, TILE, window.innerHeight + 80);
    if (!animate) for (const m of marks) ((m.start = 0), (m.dur = 0));
    t0 = performance.now() + (animate ? o.delay * 1000 : 0);
    painting = true;
    paint(performance.now());
    place();
    schedule();
  }

  /** Paint whatever each mark has reached since the last frame. */
  function paint(now: number) {
    painting = stepMarks(marks, (now - t0) / 1000, (m, a, b) => {
      const ctx = ctxs[m.layer];
      // Draw again one tile up or down where the mark crosses the repeat line
      for (const shift of [-TILE, 0, TILE]) {
        if (m.y1 + shift < 0 || m.y0 + shift > TILE + V) continue;
        ctx.save();
        ctx.translate(0, shift);
        m.draw(ctx, a, b);
        ctx.restore();
      }
    });
  }

  /** Slide the layers with the scroll and dim the wall behind content. */
  function place() {
    const y = o.reducedMotion ? 0 : window.scrollY;
    layers.forEach((c, i) => {
      const off = (((y * RATES[i]) % TILE) + TILE) % TILE;
      c.style.transform = `translate3d(0, ${-off.toFixed(1)}px, 0)`;
    });
    const scrolled = Math.min(1, window.scrollY / (window.innerHeight * 0.9));
    root.style.opacity = String(calm ? 0.36 : 1 - 0.6 * scrolled);
  }

  function frame(now: number) {
    raf = 0;
    if (painting) paint(now);
    place();
    if (painting) schedule();
  }
  function schedule() {
    if (!raf && !stopped) raf = requestAnimationFrame(frame);
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const w = root.clientWidth || window.innerWidth;
      if (Math.abs(w - W) > 1 || window.innerHeight + 40 > V) build(false);
    }, 200);
  }

  build(!o.reducedMotion);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', onResize);

  return {
    setCalm(c) {
      calm = c;
      place();
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', onResize);
      layers.forEach((c) => c.remove());
    },
  };
}
