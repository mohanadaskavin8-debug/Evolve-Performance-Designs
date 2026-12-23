import { memo, useMemo } from 'react';

/**
 * Tokyo-at-night backdrop behind every page: a sky lit by the city, three
 * layers of skyline with lit windows, a red lattice tower, glowing signs and
 * a light rain. Everything is drawn once; only the rain, a few flickering
 * signs and the rooftop warning lights move, and they stand still for people
 * who switch motion off. The signs' "letters" are made-up strokes, so no
 * Japanese font is downloaded.
 *
 * The city sits in a box with a fixed 6:1 shape pinned to the bottom of the
 * screen. Wide screens see all of it; phones see the middle.
 */

const W = 2400;
const H = 400;
const TOWER_X = 1360;

const NEON = ['#FF4FA3', '#3FE6E0', '#FFB23E', '#A77BFF', '#FF5A6E'];

/** Small fixed random number generator, so the city looks the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Building {
  x: number;
  w: number;
  top: number;
}

interface LayerSpec {
  seed: number;
  minH: number;
  maxH: number;
  minW: number;
  maxW: number;
  gap: number;
  lit: number;
  windowColors: string[];
  win: { dx: number; dy: number; w: number; h: number };
  beacons: number;
  /** Leave a gap around the tower so it stands clear. */
  clearTower?: boolean;
}

interface Layer {
  body: string;
  windows: { color: string; d: string }[];
  beacons: { x: number; y: number }[];
  buildings: Building[];
}

function skyline(spec: LayerSpec): Layer {
  const r = rng(spec.seed);
  const windows = new Map<string, string>(spec.windowColors.map((c) => [c, '']));
  const beacons: Layer['beacons'] = [];
  const buildings: Building[] = [];
  let body = '';
  let x = -30;
  while (x < W + 30) {
    const w = Math.round(spec.minW + r() * (spec.maxW - spec.minW));
    if (spec.clearTower && x + w > TOWER_X - 70 && x < TOWER_X + 70) {
      x = TOWER_X + 70;
      continue;
    }
    const h = spec.minH + r() * (spec.maxH - spec.minH);
    const top = Math.round(H - h);
    body += `M${x} ${H}V${top}H${x + w}V${H}Z`;
    let roof = top;
    if (r() < 0.35) {
      const iw = Math.round(w * (0.4 + r() * 0.3));
      const ih = Math.round(8 + r() * 26);
      const ix = Math.round(x + (w - iw) / 2);
      body += `M${ix} ${top}V${top - ih}H${ix + iw}V${top}Z`;
      roof = top - ih;
    }
    if (r() < spec.beacons) {
      const ax = Math.round(x + w * (0.3 + r() * 0.4));
      const ah = Math.round(12 + r() * 28);
      body += `M${ax - 1} ${roof}V${roof - ah}H${ax + 1}V${roof}Z`;
      beacons.push({ x: ax, y: roof - ah });
    }
    const { dx, dy, w: ww, h: wh } = spec.win;
    for (let wy = top + 8; wy < H - 8; wy += dy) {
      // Whole floors tend to be lit or dark together.
      const floor = r() < 0.5 ? spec.lit * 1.8 : spec.lit * 0.3;
      for (let wx = x + 5; wx < x + w - ww - 3; wx += dx) {
        if (r() < floor) {
          const c = spec.windowColors[Math.floor(r() * spec.windowColors.length)];
          windows.set(c, windows.get(c) + `M${Math.round(wx)} ${Math.round(wy)}h${ww}v${wh}h-${ww}z`);
        }
      }
    }
    buildings.push({ x, w, top });
    x += w + Math.round(r() * spec.gap);
  }
  return { body, windows: [...windows].map(([color, d]) => ({ color, d })), beacons, buildings };
}

/** A lattice broadcast tower: curved legs, two decks, cross-bracing and a spire. */
function tower() {
  const base = H;
  const bodyTop = H - 250;
  const half = (y: number) => {
    const t = (base - y) / (base - bodyTop);
    return 6 + 52 * Math.pow(1 - t, 2.1);
  };
  const steps = 14;
  const left: string[] = [];
  const right: string[] = [];
  const levels: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = base - ((base - bodyTop) * i) / steps;
    levels.push(y);
    left.push(`${(TOWER_X - half(y)).toFixed(1)} ${y.toFixed(1)}`);
    right.unshift(`${(TOWER_X + half(y)).toFixed(1)} ${y.toFixed(1)}`);
  }
  const archTop = base - 52;
  const arch = `M${TOWER_X - half(base) + 14} ${base}Q${TOWER_X} ${archTop - 18} ${TOWER_X + half(base) - 14} ${base}Z`;
  const outline = `M${left.join('L')}L${right.join('L')}Z`;
  let lattice = '';
  for (let i = 0; i < steps; i++) {
    const y1 = levels[i];
    const y2 = levels[i + 1];
    lattice += `M${TOWER_X - half(y1)} ${y1}L${TOWER_X + half(y2)} ${y2}M${TOWER_X + half(y1)} ${y1}L${TOWER_X - half(y2)} ${y2}`;
    lattice += `M${TOWER_X - half(y2)} ${y2}H${TOWER_X + half(y2)}`;
  }
  const deck = (y: number, extra: number, h: number) =>
    `M${TOWER_X - half(y) - extra} ${y}h${(half(y) + extra) * 2}v${h}h-${(half(y) + extra) * 2}z`;
  const decks = deck(base - 112, 10, 14) + deck(base - 205, 6, 9);
  const spire = { x: TOWER_X, y1: bodyTop, y2: bodyTop - 78 };
  return { outline, arch, lattice, decks, spire };
}

interface Sign {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  glyphs: string;
  flicker: number | null;
}

type Seg = [number, number, number, number];
const box = (x: number, y: number, w: number, h: number): Seg[] => [
  [x, y, x + w, y],
  [x + w, y, x + w, y + h],
  [x + w, y + h, x, y + h],
  [x, y + h, x, y],
];

/**
 * Made-up shapes in a 12x12 cell that read as Japanese signage from far
 * away. They are drawn, not typed, so no Japanese font is needed.
 */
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

function glyph(r: () => number, cx: number, cy: number) {
  const g = GLYPHS[Math.floor(r() * GLYPHS.length)];
  return g.map(([x1, y1, x2, y2]) => `M${cx + x1} ${cy + y1}L${cx + x2} ${cy + y2}`).join('');
}

function signs(buildings: Building[], seed: number): Sign[] {
  const r = rng(seed);
  const out: Sign[] = [];
  let flickers = 0;
  for (const b of buildings) {
    if (b.x + b.w < 0 || b.x > W) continue;
    if (Math.abs(b.x + b.w / 2 - TOWER_X) < 110) continue;
    const roll = r();
    const color = NEON[Math.floor(r() * NEON.length)];
    const flicker = r() < 0.25 && flickers < 5 ? flickers++ : null;
    if (roll < 0.55 && H - b.top > 90) {
      // Vertical sign hanging off one side of the building.
      const chars = Math.min(6, 3 + Math.floor(r() * 4));
      const h = chars * 18 + 8;
      const w = 22;
      const x = r() < 0.5 ? b.x + 4 : b.x + b.w - w - 4;
      const y = Math.min(b.top + 14 + r() * 20, H - h - 10);
      let glyphs = '';
      for (let i = 0; i < chars; i++) glyphs += glyph(r, x + 5, y + 6 + i * 18);
      out.push({ x, y, w, h, color, glyphs, flicker });
    } else if (roll < 0.7 && b.w > 70) {
      // Wide sign on the roof.
      const chars = Math.min(5, Math.floor((b.w - 16) / 18));
      const w = chars * 18 + 8;
      const h = 24;
      const x = b.x + (b.w - w) / 2;
      const y = b.top - h - 8;
      let glyphs = '';
      for (let i = 0; i < chars; i++) glyphs += glyph(r, x + 5 + i * 18, y + 6);
      out.push({ x, y, w, h, color, glyphs, flicker });
    }
  }
  return out;
}

function buildCity() {
  const far = skyline({
    seed: 11,
    minH: 170,
    maxH: 330,
    minW: 40,
    maxW: 105,
    gap: 14,
    lit: 0.08,
    windowColors: ['#b9a8ff', '#ffd9a0'],
    win: { dx: 9, dy: 11, w: 3, h: 4 },
    beacons: 0.3,
  });
  const mid = skyline({
    seed: 23,
    minH: 110,
    maxH: 250,
    minW: 55,
    maxW: 125,
    gap: 10,
    lit: 0.1,
    windowColors: ['#ffd38a', '#ff9ccc', '#f5f1ff'],
    win: { dx: 11, dy: 13, w: 4, h: 5 },
    beacons: 0.2,
    clearTower: true,
  });
  const near = skyline({
    seed: 37,
    minH: 55,
    maxH: 175,
    minW: 75,
    maxW: 175,
    gap: 6,
    lit: 0.09,
    windowColors: ['#ffc56b', '#8ff3ef'],
    win: { dx: 13, dy: 15, w: 5, h: 6 },
    beacons: 0.12,
  });
  return { far, mid, near, tower: tower(), signs: signs(near.buildings, 51) };
}

function Beacons({ list, delay }: { list: Layer['beacons']; delay: number }) {
  return (
    <g className="tokyo-beacon" style={{ animationDelay: `${delay}s` }}>
      {list.map((b, i) => (
        <circle key={i} cx={b.x} cy={b.y} r={2.2} fill="#ff4d5e" />
      ))}
    </g>
  );
}

function TokyoNight() {
  const city = useMemo(buildCity, []);
  const t = city.tower;
  return (
    <div aria-hidden="true" className="tokyo-night">
      <div className="tokyo-sky" />
      <div className="tokyo-rain-wrap">
        <div className="tokyo-rain" />
      </div>
      <div className="tokyo-city">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" width="100%" height="100%">
          <defs>
            <linearGradient id="tokyo-fog" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.35" stopColor="#2a1660" stopOpacity="0" />
              <stop offset="1" stopColor="#3a1a6e" stopOpacity="0.75" />
            </linearGradient>
            <linearGradient id="tokyo-street" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ff4fa3" stopOpacity="0" />
              <stop offset="1" stopColor="#ff4fa3" stopOpacity="0.28" />
            </linearGradient>
            <radialGradient id="tokyo-tower-glow">
              <stop offset="0" stopColor="#ff6a3d" stopOpacity="0.45" />
              <stop offset="1" stopColor="#ff6a3d" stopOpacity="0" />
            </radialGradient>
            {NEON.map((c) => (
              <radialGradient key={c} id={`tokyo-glow-${c.slice(1)}`}>
                <stop offset="0" stopColor={c} stopOpacity="0.55" />
                <stop offset="1" stopColor={c} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          {/* Far towers, hazy */}
          <path d={city.far.body} fill="#221548" />
          {city.far.windows.map((w) => (
            <path key={w.color} d={w.d} fill={w.color} opacity={0.32} />
          ))}
          <Beacons list={city.far.beacons} delay={0} />
          <rect x="0" y="0" width={W} height={H} fill="url(#tokyo-fog)" />

          {/* Lattice tower */}
          <ellipse cx={TOWER_X} cy={H - 150} rx="150" ry="230" fill="url(#tokyo-tower-glow)" />
          <path d={t.outline + t.arch} fill="#1a0f3a" fillRule="evenodd" />
          <path d={t.lattice} stroke="#ff6a3d" strokeWidth="1.1" opacity="0.45" fill="none" />
          <path d={t.outline} stroke="#ff7a45" strokeWidth="1.6" opacity="0.6" fill="none" />
          <path d={t.decks} fill="#ffb27a" opacity="0.7" />
          <line x1={t.spire.x} y1={t.spire.y1} x2={t.spire.x} y2={t.spire.y2} stroke="#ff7a45" strokeWidth="2.5" />
          <g className="tokyo-beacon" style={{ animationDelay: '-0.8s' }}>
            <circle cx={t.spire.x} cy={t.spire.y2} r="3" fill="#ff4d5e" />
          </g>

          {/* Middle blocks */}
          <path d={city.mid.body} fill="#170e36" />
          {city.mid.windows.map((w) => (
            <path key={w.color} d={w.d} fill={w.color} opacity={0.42} />
          ))}
          <Beacons list={city.mid.beacons} delay={-1.3} />

          {/* Street-level blocks with signs */}
          <path d={city.near.body} fill="#0d0823" />
          {city.near.windows.map((w) => (
            <path key={w.color} d={w.d} fill={w.color} opacity={0.4} />
          ))}
          {city.signs.map((s, i) => (
            <g
              key={i}
              className={s.flicker != null ? 'tokyo-flicker' : undefined}
              style={s.flicker != null ? { animationDelay: `${-s.flicker * 2.3}s` } : undefined}
            >
              <ellipse
                cx={s.x + s.w / 2}
                cy={s.y + s.h / 2}
                rx={s.w * 1.6 + 20}
                ry={s.h * 1.1 + 18}
                fill={`url(#tokyo-glow-${s.color.slice(1)})`}
              />
              <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="3" fill="#0b0620" />
              <rect
                x={s.x}
                y={s.y}
                width={s.w}
                height={s.h}
                rx="3"
                fill="none"
                stroke={s.color}
                strokeWidth="5"
                opacity="0.22"
              />
              <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="3" fill="none" stroke={s.color} strokeWidth="1.6" />
              <path d={s.glyphs} fill="none" stroke={s.color} strokeWidth="1.7" strokeLinecap="round" />
            </g>
          ))}
          <Beacons list={city.near.beacons} delay={-0.4} />
          <rect x="0" y={H - 90} width={W} height="90" fill="url(#tokyo-street)" />
        </svg>
      </div>
    </div>
  );
}

export default memo(TokyoNight);
