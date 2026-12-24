/**
 * The animated background: a night drive down a rainy Tokyo street, drawn the
 * way a film camera would see it. The street is slightly out of focus, so
 * lights melt into soft discs and signs into glowing panels; everything
 * streaks with speed, the wet road mirrors it all, and the picture gets lens
 * glow, widescreen light streaks, rain and film grain.
 *
 * It runs on the graphics chip (WebGL). The street is built once from a fixed
 * random seed and repeats every LOOP metres; each frame only moves the camera.
 * The GPU programs are in neonStreetShaders.ts.
 *
 * World units are metres. X runs across the street (0 = centre line, left is
 * negative), Y is height above the road, Z is distance ahead.
 */
import {
  BG_FRAG,
  BLUR_FRAG,
  DOWN_FRAG,
  EL_FRAG,
  EL_VERT,
  FLARE_FRAG,
  OCC_FRAG,
  POST_FRAG,
  QUAD_VERT,
} from './neonStreetShaders';

const LOOP = 240; // the street repeats every 240 m
const FAR = 190; // how far ahead is drawn
const SEG = 12; // length of one building
const FACADE = 8.6; // centre line to building fronts
const POLE_X = 7.3;
const POLE_SPAN = 30;
const POLE_H = 9.2;
const CAM_H = 1.25;
const LANE = -1.75; // Japan drives on the left
const TIME_WRAP = 1200; // car speeds are multiples of 0.2 m/s, so they line up again after this many seconds

type RGB = [number, number, number];

const NEON: RGB[] = [
  [1.0, 0.24, 0.6],
  [0.2, 0.9, 0.88],
  [1.0, 0.62, 0.2],
  [0.6, 0.4, 1.0],
  [1.0, 0.2, 0.28],
  [1.0, 0.24, 0.6],
  [0.2, 0.9, 0.88],
  [0.3, 1.0, 0.55],
];
const BOARDS: RGB[] = [
  [1.0, 0.92, 0.78],
  [1.0, 0.8, 0.36],
  [1.0, 0.5, 0.74],
  [0.5, 0.95, 1.0],
  [1.0, 0.42, 0.36],
  [0.82, 0.7, 1.0],
];
const WARM: RGB[] = [
  [1.0, 0.78, 0.5],
  [1.0, 0.86, 0.66],
  [1.0, 0.6, 0.72],
  [0.6, 0.92, 1.0],
];
const NIGHT: RGB = [0x12 / 255, 0x0c / 255, 0x2b / 255];
const DEFAULT_HAZE: RGB = [0.13, 0.04, 0.17];

/** Quality steps, from best to lightest: canvas sharpness and the size the street is drawn at. */
const QUALITY = [
  { dpr: 1.25, scene: 0.8 },
  { dpr: 1, scene: 0.65 },
  { dpr: 0.8, scene: 0.5 },
  { dpr: 0.6, scene: 0.4 },
];

interface Light {
  x: number;
  y: number;
  z: number;
  sign?: boolean;
  size: number;
  height?: number;
  vel?: number;
  power: number;
  color: RGB;
  tint?: number;
  soft?: number;
  flicker?: number;
  rows?: number;
  neon?: boolean;
  reflect?: boolean;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function hslRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const FLOATS = 20; // per vertex
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];

/** Builds the street once: building heights and every light in it. */
function buildStreet() {
  const r = mulberry32(20261224);
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const n = LOOP / SEG;
  const heights = new Uint8Array(n * 2);
  const lights: Light[] = [];

  for (let side = 0; side < 2; side++) {
    const s = side ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const H = r() < 0.14 ? 30 + r() * 14 : 9 + r() * 19;
      heights[side * n + i] = Math.round((H / 48) * 255);
      const z0 = i * SEG;

      // Vertical signs sticking out from the building
      const signs = r() < 0.85 ? (r() < 0.5 ? 2 : 1) : 0;
      for (let k = 0; k < signs; k++) {
        const y = 2.5 + r() * 2.6;
        const height = Math.min(2.6 + r() * 5.8, H - y - 0.8);
        if (height < 1.6) continue;
        const half = 0.3 + r() * 0.16;
        const neon = r() < 0.55;
        lights.push({
          x: s * (FACADE - 0.7 - r() * 0.6),
          y,
          z: z0 + SEG * ((k + 0.2 + r() * 0.6) / signs),
          sign: true,
          size: half,
          height,
          power: neon ? 2.2 + r() * 1.0 : 0.95 + r() * 0.5,
          color: neon ? pick(NEON) : pick(BOARDS),
          tint: r() < 0.55 ? 1 : 0,
          flicker: neon && r() < 0.3 ? 1 : 0,
          rows: Math.max(1, Math.floor(height / (half * 2 * 1.12))),
          neon,
          reflect: true,
        });
      }

      // Lit shop fronts at street level: big soft glows
      const shops = 1 + Math.floor(r() * 2.2);
      for (let k = 0; k < shops; k++) {
        lights.push({
          x: s * (FACADE - 0.1),
          y: 1.3 + r() * 0.5,
          z: z0 + SEG * ((k + 0.5) / shops) + (r() - 0.5) * 2,
          size: 1.3 + r() * 0.8,
          power: 0.18 + r() * 0.22,
          color: pick(WARM),
          tint: 0.5,
          soft: 1,
          reflect: true,
        });
      }

      // Rows of paper lanterns
      if (r() < 0.38) {
        const red = r() < 0.65;
        const count = 4 + Math.floor(r() * 5);
        const start = z0 + 1 + r() * (SEG - count * 1.0 - 1);
        for (let k = 0; k < count; k++) {
          lights.push({
            x: s * (FACADE - 0.45),
            y: 2.85 + (r() - 0.5) * 0.08,
            z: start + k * 1.0,
            size: 0.24,
            power: red ? 1.7 : 1.3,
            color: red ? [1.0, 0.22, 0.14] : [1.0, 0.82, 0.58],
            soft: 0.35,
            reflect: true,
          });
        }
      }

      // Vending machines glowing on the pavement
      if (r() < 0.2) {
        lights.push({
          x: s * (FACADE - 0.35),
          y: 0.95,
          z: z0 + r() * SEG,
          size: 0.5,
          power: 0.9,
          color: [0.72, 0.9, 1.0],
          soft: 0.6,
          reflect: true,
        });
      }

      // Office and flat windows on the upper floors
      for (let y = 5; y < H - 1.5; y += 3.3) {
        for (let zz = z0 + 1.2; zz < z0 + SEG - 0.8; zz += 2.4) {
          if (r() > 0.24) continue;
          lights.push({
            x: s * (FACADE + 0.05),
            y,
            z: zz,
            sign: true,
            size: 0.42,
            height: 1.25,
            power: 0.08 + r() * 0.16,
            color: r() < 0.7 ? [1.0, 0.86, 0.66] : [0.75, 0.88, 1.0],
            tint: 0.25,
            soft: 0.5,
          });
        }
      }
    }
  }

  // Street lamps
  for (let z = 0; z < LOOP; z += 24) {
    for (const s of [-1, 1]) {
      lights.push({
        x: s * 6.7,
        y: 6.4,
        z: z + (s > 0 ? 12 : 0),
        size: 0.26,
        power: 2.6,
        color: [1.0, 0.76, 0.48],
        soft: 0.1,
        reflect: true,
      });
    }
  }

  // Traffic signals hanging over the road
  for (const z of [55, 175]) {
    const green = z < 100;
    for (const x of [-3.2, 3.2]) {
      lights.push({
        x,
        y: 5.6,
        z,
        size: 0.17,
        power: 2.6,
        color: green ? [0.2, 1.0, 0.72] : [1.0, 0.16, 0.1],
        reflect: true,
      });
    }
  }

  // Cars. Oncoming headlights on the right, tail lights of traffic on the left.
  const speed = (lo: number, hi: number) => Math.round((lo + r() * (hi - lo)) * 5) / 5;
  for (let i = 0; i < 9; i++) {
    const x = r() < 0.5 ? 1.8 : 5.2;
    const z = r() * LOOP;
    const vel = -speed(8, 16);
    for (const dx of [-0.72, 0.72]) {
      lights.push({ x: x + dx, y: 0.68, z, size: 0.15, vel, power: 6, color: [0.9, 0.94, 1.0], reflect: true });
    }
  }
  for (let i = 0; i < 7; i++) {
    const z = r() * LOOP;
    const vel = speed(18, 46);
    for (const dx of [-0.7, 0.7]) {
      lights.push({ x: -5.2 + dx, y: 0.85, z, size: 0.13, vel, power: 3.4, color: [1.0, 0.1, 0.12], reflect: true });
    }
  }

  const verts: number[] = [];
  const push = (L: Light, refl: boolean, seed: number) => {
    for (const [cx, cy] of CORNERS) {
      verts.push(
        L.x,
        L.y,
        L.z,
        L.sign ? 1 : 0,
        L.size,
        L.height ?? 0,
        L.vel ?? 0,
        L.power,
        L.color[0],
        L.color[1],
        L.color[2],
        L.tint ?? 0,
        cx,
        cy,
        seed,
        refl ? 1 : 0,
        L.soft ?? 0,
        L.flicker ?? 0,
        L.rows ?? 0,
        L.neon ? 1 : 0,
      );
    }
  };
  for (const L of lights) {
    const seed = Math.floor(r() * 997) + 1;
    push(L, false, seed);
    if (L.reflect) push(L, true, seed);
  }
  return { verts: new Float32Array(verts), count: verts.length / FLOATS, heights, perSide: n };
}

export interface NeonStreet {
  setHue(hue: number | null): void;
  setCalm(calm: boolean): void;
  stop(): void;
}

interface Target {
  tex: WebGLTexture;
  fb: WebGLFramebuffer;
  w: number;
  h: number;
}

interface Program {
  prog: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

export function startNeonStreet(cv: HTMLCanvasElement, reducedMotion: boolean): NeonStreet {
  const noop: NeonStreet = { setHue() {}, setCalm() {}, stop() {} };
  const opts: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  };
  const gl2 = cv.getContext('webgl2', opts);
  const ctx = (gl2 ?? cv.getContext('webgl', opts)) as WebGLRenderingContext | null;
  if (!ctx) {
    cv.classList.add('neon-street--flat');
    return noop;
  }
  const gl: WebGLRenderingContext = ctx;
  const street = buildStreet();

  // ── GPU set-up ──
  let progs: Record<string, Program> = {};
  let quadBuf: WebGLBuffer | null = null;
  let elBuf: WebGLBuffer | null = null;
  let heightTex: WebGLTexture | null = null;
  let targets: Target[] = [];
  let hdr = true;
  let halfType = 0;
  let ok = false;

  function compile(vs: string, fs: string, attribs: string[]): Program {
    const make = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, fs));
    attribs.forEach((a, i) => gl.bindAttribLocation(prog, i, a));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    const u: Program['u'] = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (info) u[info.name] = gl.getUniformLocation(prog, info.name);
    }
    return { prog, u };
  }

  function setFilter(filter: number) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function init() {
    const quadAttr = ['a_pos'];
    progs = {
      bg: compile(QUAD_VERT, BG_FRAG, quadAttr),
      el: compile(EL_VERT, EL_FRAG, ['a_p', 'a_s', 'a_c', 'a_m', 'a_x']),
      occ: compile(QUAD_VERT, OCC_FRAG, quadAttr),
      down: compile(QUAD_VERT, DOWN_FRAG, quadAttr),
      blur: compile(QUAD_VERT, BLUR_FRAG, quadAttr),
      flare: compile(QUAD_VERT, FLARE_FRAG, quadAttr),
      post: compile(QUAD_VERT, POST_FRAG, quadAttr),
    };
    quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    elBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, elBuf);
    gl.bufferData(gl.ARRAY_BUFFER, street.verts, gl.STATIC_DRAW);

    heightTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, heightTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, street.perSide, 2, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, street.heights);
    setFilter(gl.NEAREST);

    // Lights add up past white, so the street is drawn in half-float colour where the device allows it.
    hdr = false;
    if (gl2) {
      if (gl2.getExtension('EXT_color_buffer_float') || gl2.getExtension('EXT_color_buffer_half_float')) {
        hdr = true;
        halfType = gl2.HALF_FLOAT;
      }
    } else {
      const half = gl.getExtension('OES_texture_half_float');
      if (half && gl.getExtension('OES_texture_half_float_linear')) {
        gl.getExtension('EXT_color_buffer_half_float');
        hdr = true;
        halfType = half.HALF_FLOAT_OES;
      }
    }
    ok = true;
  }

  function makeTarget(w: number, h: number): Target | null {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    setFilter(gl.LINEAR);
    if (hdr && gl2) gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA16F, w, h, 0, gl2.RGBA, halfType, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, hdr ? halfType : gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      return null;
    }
    return { tex, fb, w, h };
  }

  function makeTargets(sw: number, sh: number): void {
    for (const t of targets) {
      gl.deleteFramebuffer(t.fb);
      gl.deleteTexture(t.tex);
    }
    targets = [];
    const q4: [number, number] = [Math.ceil(sw / 4), Math.ceil(sh / 4)];
    const q8: [number, number] = [Math.ceil(sw / 8), Math.ceil(sh / 8)];
    for (const [w, h] of [[sw, sh], q4, q4, q8, q8]) {
      const t = makeTarget(w, h);
      if (!t && hdr) {
        hdr = false; // half-float can't be drawn into here after all: start again in plain colour
        return makeTargets(sw, sh);
      }
      if (!t) throw new Error('framebuffer');
      targets.push(t);
    }
  }

  // ── view and motion state ──
  let W = 0; // CSS pixels
  let H = 0;
  let quality = 0;
  let sceneScale = 1;
  let outScale = 1;
  let f = 1;
  let vpX = 0;
  let vpY = 0;

  let targetHue: number | null = null;
  let hue = 322;
  let tintAmt = 0;
  let calm = false;
  let camZ = 52;
  let speed = 30;
  let boost = 0;
  let dim = 0;
  let clock = 3; // seconds since start (for the camera sway)
  let time = 3; // wraps every TIME_WRAP seconds (for car positions)
  let rainPhase = 0;
  let mouse = 0;
  let mouseTarget = 0;
  let lastCamX = LANE;
  let lastScroll = window.scrollY;
  let raf = 0;
  let last = 0;
  let slow = 0;
  let frames = 0;
  // Automated test browsers draw without a graphics chip; don't let that lower the quality.
  const tune = !navigator.webdriver;

  function resize() {
    if (!ok) return;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const q = QUALITY[quality];
    let out = Math.min(window.devicePixelRatio || 1, q.dpr);
    out = Math.min(out, Math.sqrt(2_200_000 / (w * h)));
    cv.width = Math.round(w * out);
    cv.height = Math.round(h * out);
    sceneScale = Math.min(q.scene, Math.sqrt(1_000_000 / (w * h)));
    outScale = cv.width / w;
    makeTargets(Math.max(8, Math.round(w * sceneScale)), Math.max(8, Math.round(h * sceneScale)));
    W = w;
    H = h;
    f = Math.max(w * 0.78, h * 0.45);
    vpX = w / 2;
    vpY = h * (1 - (w < 700 ? 0.5 : 0.53));
    if (reducedMotion) render(0);
  }

  const onScroll = () => {
    const y = window.scrollY;
    boost = Math.min(65, boost + Math.abs(y - lastScroll) * 0.065);
    lastScroll = y;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseTarget = e.clientX / window.innerWidth - 0.5;
  };

  function useQuad(p: Program) {
    gl.useProgram(p.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 1; i < 5; i++) gl.disableVertexAttribArray(i);
  }
  function bindTex(unit: number, tex: WebGLTexture | null) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }
  function into(t: Target | null) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    if (t) gl.viewport(0, 0, t.w, t.h);
    else gl.viewport(0, 0, cv.width, cv.height);
  }
  function pass(p: Program, src: Target, dst: Target, set: (u: Program['u']) => void) {
    into(dst);
    useQuad(p);
    bindTex(0, src.tex);
    gl.uniform1i(p.u.u_tex, 0);
    set(p.u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Camera uniforms shared by the street programs. */
  function camera(p: Program, w: number, h: number, k: number, cam: [number, number, number, number], pan: number) {
    gl.uniform2f(p.u.u_res, w, h);
    gl.uniform2f(p.u.u_vp, (vpX + pan) * k, vpY * k);
    gl.uniform1f(p.u.u_f, f * k);
    gl.uniform4f(p.u.u_cam, cam[0], cam[1], cam[2], cam[3]);
  }

  function step(dt: number) {
    const scrolled = clamp(window.scrollY / (window.innerHeight * 0.9), 0, 1);
    const cruise = calm ? 13 : 30 - 15 * scrolled;
    boost *= Math.exp(-dt * 2.2);
    speed += (cruise + boost - speed) * (1 - Math.exp(-dt * 2.5));
    camZ = (camZ + speed * dt) % LOOP;
    clock += dt;
    time = (time + dt) % TIME_WRAP;
    rainPhase = (rainPhase + dt * (0.45 + speed * 0.05)) % 1000;
    dim += ((calm ? 0.55 : 0.6 * scrolled) - dim) * (1 - Math.exp(-dt * 4));
    if (targetHue != null) {
      const dh = ((targetHue - hue + 540) % 360) - 180;
      hue = (hue + dh * (1 - Math.exp(-dt * 2.5)) + 360) % 360;
    }
    tintAmt += ((targetHue != null ? 1 : 0) - tintAmt) * (1 - Math.exp(-dt * 2.5));
    mouse += (mouseTarget - mouse) * (1 - Math.exp(-dt * 3));
  }

  function render(dt: number) {
    if (!ok || !W || gl.isContextLost()) return;
    const [S, A1, A2, B1, B2] = targets;
    const k = sceneScale;
    const still = reducedMotion;

    // camera: drifts gently between lanes, leans into the drift, follows the mouse a little
    // phones see a narrow slice, so their camera drives nearer the middle of the road
    const lane = W < 700 ? LANE * 0.45 : LANE;
    const camX = lane + Math.sin(clock * 0.31) * 0.35 + Math.sin(clock * 0.13) * 0.25 + mouse * 0.9;
    const drift = dt > 0 ? (camX - lastCamX) / dt : 0;
    lastCamX = camX;
    const roll = clamp(-drift * 0.02 + Math.sin(clock * 0.23) * 0.006, -0.03, 0.03);
    const camH = CAM_H + Math.sin(clock * 1.7) * 0.012 * (speed / 30);
    const pan = Math.sin(clock * 0.17) * 0.02 * f + mouse * 0.035 * f;
    const shutter = still ? 0 : 1 / 40;
    const blurM = speed * shutter;
    const cam: [number, number, number, number] = [camX, camH, camZ, roll];
    const blur = Math.min(W * 0.6, H) * k * 0.009;

    const tint = hslRgb(hue, 1, 0.6);
    const haze = DEFAULT_HAZE.map((d, i) => d + (tint[i] * 0.16 - d) * tintAmt * 0.85);
    const out = hdr ? 1 : 0.4;

    // 1. street: sky, buildings, wet road
    into(S);
    gl.disable(gl.BLEND);
    const bg = progs.bg;
    useQuad(bg);
    bindTex(0, heightTex);
    gl.uniform1i(bg.u.u_heights, 0);
    camera(bg, S.w, S.h, k, cam, pan);
    gl.uniform3f(bg.u.u_haze, haze[0], haze[1], haze[2]);
    gl.uniform4f(bg.u.u_street, FACADE, SEG, street.perSide, FAR);
    gl.uniform2f(bg.u.u_blur, blur, 24);
    gl.uniform1f(bg.u.u_mblur, blurM);
    gl.uniform1f(bg.u.u_out, out);
    gl.uniform1f(bg.u.u_loop, LOOP);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. every light, added on top
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const el = progs.el;
    gl.useProgram(el.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, elBuf);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
    }
    camera(el, S.w, S.h, k, cam, pan);
    gl.uniform4f(el.u.u_motion, time, speed, shutter, LOOP);
    gl.uniform4f(el.u.u_lens, blur, 24, FAR, 0.035);
    gl.uniform4f(el.u.u_tint, tint[0], tint[1], tint[2], tintAmt);
    gl.uniform1f(el.u.u_out, out);
    gl.drawArrays(gl.TRIANGLES, 0, street.count);

    // 3. poles and wires in front, as silhouettes
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    const occ = progs.occ;
    useQuad(occ);
    camera(occ, S.w, S.h, k, cam, pan);
    gl.uniform4f(occ.u.u_poles, POLE_X, POLE_SPAN, POLE_H, FAR * 0.8);
    gl.uniform1f(occ.u.u_mblur, blurM);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);

    // 4. glow: bright parts blurred at two sizes, plus sideways lens streaks
    pass(progs.down, S, A1, (u) => {
      gl.uniform2f(u.u_texel, 1 / S.w, 1 / S.h);
      gl.uniform1f(u.u_thresh, 1.0 * out);
    });
    pass(progs.blur, A1, A2, (u) => gl.uniform2f(u.u_dir, 1 / A1.w, 0));
    pass(progs.blur, A2, A1, (u) => gl.uniform2f(u.u_dir, 0, 1 / A1.h));
    pass(progs.down, A1, B1, (u) => {
      gl.uniform2f(u.u_texel, 1 / A1.w, 1 / A1.h);
      gl.uniform1f(u.u_thresh, 0);
    });
    pass(progs.blur, B1, B2, (u) => gl.uniform2f(u.u_dir, 1 / B1.w, 0));
    pass(progs.blur, B2, B1, (u) => gl.uniform2f(u.u_dir, 0, 1 / B1.h));
    pass(progs.flare, A1, A2, (u) => gl.uniform2f(u.u_texel, 1 / A1.w, 1 / A1.h));

    // 5. final picture
    into(null);
    const post = progs.post;
    useQuad(post);
    bindTex(0, S.tex);
    bindTex(1, A1.tex);
    bindTex(2, B1.tex);
    bindTex(3, A2.tex);
    gl.uniform1i(post.u.u_scene, 0);
    gl.uniform1i(post.u.u_bloom, 1);
    gl.uniform1i(post.u.u_bloom2, 2);
    gl.uniform1i(post.u.u_flare, 3);
    gl.uniform2f(post.u.u_res, cv.width, cv.height);
    gl.uniform2f(post.u.u_vp, (vpX + pan) * outScale, vpY * outScale);
    gl.uniform1f(post.u.u_inv, 1 / out);
    gl.uniform1f(post.u.u_time, time);
    gl.uniform3f(post.u.u_rain, rainPhase, clamp(0.12 + speed / 110, 0.12, 0.75), still ? 0 : 1);
    gl.uniform1f(post.u.u_dim, dim);
    gl.uniform1f(post.u.u_exposure, 1.1);
    gl.uniform3f(post.u.u_night, NIGHT[0], NIGHT[1], NIGHT[2]);
    gl.uniform3f(post.u.u_flareTint, 0.22, 0.28, 0.6);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now: number) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    step(dt);
    render(dt);
    // Step the quality down on devices that can't keep up
    if (tune && dt > 0) {
      frames++;
      if (dt > 1 / 40) slow++;
      if (frames >= 90) {
        if (slow > 45 && quality < QUALITY.length - 1) {
          quality++;
          resize();
        }
        frames = 0;
        slow = 0;
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    try {
      init();
      resize();
    } catch (err) {
      console.warn('Street background unavailable:', err);
      ok = false;
      cv.classList.add('neon-street--flat');
      return false;
    }
    if (!reducedMotion) raf = requestAnimationFrame(frame);
    return true;
  }

  const onLost = (e: Event) => {
    e.preventDefault();
    ok = false;
    cancelAnimationFrame(raf);
  };
  const onRestored = () => {
    targets = [];
    last = 0;
    start();
  };

  if (!start()) return noop;
  const ro = new ResizeObserver(resize);
  ro.observe(cv);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  cv.addEventListener('webglcontextlost', onLost);
  cv.addEventListener('webglcontextrestored', onRestored);

  return {
    setHue(h) {
      targetHue = h;
      if (reducedMotion) {
        if (h != null) hue = h;
        tintAmt = h != null ? 1 : 0;
        render(0);
      }
    },
    setCalm(c) {
      calm = c;
      if (reducedMotion) {
        dim = c ? 0.55 : 0;
        render(0);
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onMove);
      cv.removeEventListener('webglcontextlost', onLost);
      cv.removeEventListener('webglcontextrestored', onRestored);
    },
  };
}
