/**
 * GPU programs for the street background (see neonStreet.ts).
 *
 * The look is a night drive filmed with a real camera: the street is slightly
 * out of focus, so lights melt into soft discs, signs into glowing panels,
 * and everything streaks outwards with speed. Pixel coordinates in these
 * programs count from the bottom-left corner, with y pointing up.
 */

/** One triangle that covers the whole screen. */
export const QUAD_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

/** Camera uniforms and helpers shared by the full-screen street programs. */
const CAMERA = `
precision highp float;
uniform vec2 u_res;   // target size in pixels
uniform vec2 u_vp;    // vanishing point in pixels
uniform float u_f;    // focal length in pixels
uniform vec4 u_cam;   // camera x, camera height, distance driven, roll
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Pixel -> direction of the ray through it (x/z, y/z), with the camera roll undone.
vec2 viewDir(vec2 px) {
  vec2 d = (px - u_vp) / u_f;
  float c = cos(u_cam.w), s = sin(u_cam.w);
  return vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
}
`;

/**
 * The street itself: hazy night sky, dark building fronts with a stepped
 * roof line, and a wet road that mirrors it all.
 */
export const BG_FRAG = `${CAMERA}
uniform vec3 u_haze;
uniform sampler2D u_heights;  // building heights, one row per side of the street
uniform vec4 u_street;        // facade x, building length, buildings per side, far
uniform vec2 u_blur;          // blur at infinity in pixels, focus distance in metres
uniform float u_mblur;        // metres driven while the shutter is open
uniform float u_out;
uniform float u_loop;

float coc(float z) { return max(0.7, u_blur.x * abs(u_blur.y / z - 1.0)); }

// Value noise that repeats every 'period' cells along y, so the street loops seamlessly.
float vnoise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, period);
  float y1 = mod(i.y + 1.0, period);
  float a = hash2(vec2(i.x, y0));
  float b = hash2(vec2(i.x + 1.0, y0));
  float c = hash2(vec2(i.x, y1));
  float d = hash2(vec2(i.x + 1.0, y1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float buildingIndex(float zw) { return mod(floor(zw / u_street.y), u_street.z); }

float buildingH(float side, float zw) {
  float i = buildingIndex(zw);
  return texture2D(u_heights, vec2((i + 0.5) / u_street.z, side * 0.5 + 0.25)).r * 48.0;
}

// Roof line with softened steps between buildings.
float roofAt(float side, float zw, float soft) {
  float seg = u_street.y;
  float fr = fract(zw / seg);
  float s = clamp(soft / seg, 0.002, 0.5);
  float h = mix(buildingH(side, zw - seg), buildingH(side, zw), smoothstep(-s, s, fr));
  return mix(h, buildingH(side, zw + seg), smoothstep(1.0 - s, 1.0 + s, fr));
}

vec3 sky(vec2 q) {
  float up = max(q.y, 0.0);
  float r = length(q * vec2(0.55, 1.5));
  vec3 base = vec3(0.010, 0.007, 0.026) + vec3(0.016, 0.010, 0.040) * (1.0 - smoothstep(0.0, 0.9, up));
  return base + u_haze * (1.0 * exp(-r * 4.2) + 0.30 * exp(-up * 3.2));
}

// What a ray from height ch sees on the street's sides: building fronts or sky.
// Returns the colour and, in w, how much of it is building.
vec4 sides(vec2 q, float ch, out float zf) {
  float left = q.x < 0.0 ? 1.0 : 0.0;
  float X = (left > 0.5 ? -u_street.x : u_street.x) - u_cam.x;
  vec3 col = sky(q);
  zf = 1e5;
  float z = X / q.x;
  float cover = 0.0;
  if (z > 0.0 && z < u_street.w) {
    zf = z;
    float y = ch + q.y * z;
    float zw = z + u_cam.z;
    float blurM = coc(z) * z / u_f;
    float soft = blurM * z / abs(X) + u_mblur;
    float side = 1.0 - left;
    float roof = roofAt(side, zw, soft);
    cover = 1.0 - smoothstep(roof - blurM, roof + blurM, y);
    // building fronts: nearly black, lit faintly from the shops below
    float shade = 0.65 + 0.7 * hash1(buildingIndex(zw) + side * 31.0);
    vec3 face = vec3(0.012, 0.009, 0.024) * shade + u_haze * 0.12 * exp(-max(y, 0.0) * 0.22);
    float fog = pow(clamp(z / u_street.w, 0.0, 1.0), 0.65);
    face = mix(face, sky(vec2(q.x, 0.015)) * 0.85, fog);
    col = mix(col, face, cover);
  }
  return vec4(col, cover);
}

void main() {
  vec2 q = viewDir(gl_FragCoord.xy);
  float zf;
  vec4 s = sides(q, u_cam.y, zf);
  vec3 col = s.rgb;
  if (q.y < 0.0) {
    float zg = u_cam.y / -q.y;
    vec2 g = vec2(u_cam.x + q.x * zg, zg + u_cam.z);   // where the ray meets the road
    float rip = vnoise(vec2(g.x * 1.6, g.y * 0.4), u_loop * 0.4) - 0.5;
    float wet = smoothstep(0.3, 0.75, vnoise(vec2(g.x * 0.25, g.y * 0.05), u_loop * 0.05));
    float zr;
    vec4 rs = sides(vec2(q.x + rip * 0.012 * (0.4 + wet), -q.y), -u_cam.y, zr);
    float graze = 1.0 - clamp(-q.y * 3.5, 0.0, 1.0);
    float fres = 0.04 + 0.96 * graze * graze * graze * graze;
    vec3 road = vec3(0.008, 0.006, 0.014) + rs.rgb * fres * mix(0.3, 0.9, wet);
    // worn paint, blurred by speed
    float px = zg / u_f;
    float cw = max(0.08, px * 1.5);
    float ml = max(u_mblur, px * zg * 0.02) / 10.0 + 0.01;
    float dz = fract(g.y / 10.0);
    float dash = smoothstep(0.0, ml, dz) * (1.0 - smoothstep(0.45, 0.45 + ml, dz));
    float centre = 1.0 - smoothstep(cw * 0.5, cw, abs(g.x));
    float lanes = (1.0 - smoothstep(cw * 0.5, cw, abs(abs(g.x) - 3.5))) * dash;
    float kerb = 1.0 - smoothstep(cw * 0.5, cw * 1.6, abs(abs(g.x) - 7.0));
    float paint = (centre * 0.8 + lanes * 0.6 + kerb * 0.35) * (1.0 - wet * 0.6);
    road += paint * (u_haze * 0.10 + vec3(0.010, 0.009, 0.014)) * (0.5 + 0.5 * fres);
    // pavement beyond the kerb is rougher and mirrors less
    float pave = smoothstep(7.0, 7.3, abs(g.x));
    road = mix(road, vec3(0.012, 0.009, 0.020) + rs.rgb * fres * 0.22, pave);
    float fog = pow(clamp(zg / u_street.w, 0.0, 1.0), 0.65);
    road = mix(road, sky(vec2(q.x, 0.0)) * 0.75, fog);
    // soft edge where the road meets the building fronts
    float k = coc(zg) * zg * zg / (u_f * abs(u_street.x)) + 0.3;
    col = mix(s.rgb, road, smoothstep(-k, k, zf - zg));
  }
  gl_FragColor = vec4(col * u_out, 1.0);
}`;

/**
 * Every light in the street (signs, lanterns, lamps, windows, car lights and
 * their reflections in the wet road) is one rectangle drawn here. The shape
 * is a parallelogram (the light swept along its own motion during the
 * shutter) grown by the blur radius.
 */
export const EL_VERT = `
precision highp float;
attribute vec4 a_p;   // x, y, z, kind (0 light, 1 sign panel)
attribute vec4 a_s;   // radius or half width, height, own speed, power
attribute vec4 a_c;   // colour, how much it takes the page colour
attribute vec4 a_m;   // corner, seed, reflection
attribute vec4 a_x;   // softness, flicker, rows of letters, neon tubes
uniform vec2 u_res;
uniform vec2 u_vp;
uniform float u_f;
uniform vec4 u_cam;
uniform vec4 u_motion;  // time, speed, shutter, loop length
uniform vec4 u_lens;    // blur at infinity, focus distance, far, minimum brightness
uniform vec4 u_tint;    // page colour, amount
uniform float u_out;
varying vec4 v_shape;   // origin, first edge
varying vec4 v_shape2;  // second edge, radius, edge softness
varying vec4 v_col;     // colour times brightness, seed
varying vec4 v_info;    // kind, rows, neon, rim

float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec2 rot(vec2 v) { float c = cos(u_cam.w), s = sin(u_cam.w); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 proj(vec3 p) { return u_vp + rot(u_f * p.xy / p.z); }

void hide() {
  gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
  v_shape = vec4(0.0); v_shape2 = vec4(0.0); v_col = vec4(0.0); v_info = vec4(0.0);
}

void main() {
  float kind = a_p.w;
  float refl = a_m.w;
  float z = mod(a_p.z + a_s.z * u_motion.x - u_cam.z, u_motion.w);
  float far = u_lens.z;
  // windows (panels without letters) only light up further away, so close ones don't become grey blocks
  float nearStart = kind > 0.5 && a_x.z < 0.5 ? 14.0 : 0.9;
  float fade = smoothstep(nearStart, nearStart * 2.2 + 4.0, z) * (1.0 - smoothstep(far * 0.5, far, z));
  if (fade < 0.002) { hide(); return; }
  float zp = max(z + (u_motion.y - a_s.z) * u_motion.z, 0.4);
  float x = a_p.x - u_cam.x;
  float sy = refl > 0.5 ? -1.0 : 1.0;
  float yb = sy * a_p.y - u_cam.y;
  float yt = sy * (a_p.y + a_s.y) - u_cam.y;
  float focR = a_s.x * u_f / z;
  float c = max(0.7, u_lens.x * abs(u_lens.y / z - 1.0));
  c = min(c, u_res.y * 0.12);
  if (refl > 0.5) c = c * 1.15 + 1.0;
  vec2 o; vec2 e1; vec2 e2;
  float rad; float edge;
  if (kind < 0.5) {
    o = proj(vec3(x, yb, z));
    e1 = vec2(0.0);
    e2 = proj(vec3(x, yb, zp)) - o;
    rad = max(focR, c);
    edge = 0.6 + min(focR, c) + a_x.x * focR * 0.7;
  } else {
    o = proj(vec3(x, yt, z));
    e1 = proj(vec3(x, yb, z)) - o;
    e2 = proj(vec3(x, yt, zp)) - o;
    rad = focR;
    edge = 0.6 + c;
  }
  if (refl > 0.5) {
    // wet roads smear reflections into long vertical streaks
    vec2 A = o; vec2 B = o + e1;
    if (A.y > B.y) { vec2 T = A; A = B; B = T; }
    float L = rad * 4.0 + 2.0 * c;
    A.y -= L; B.y += L * 0.15;
    o = A; e1 = B - A;
    rad *= 0.85;
  }
  float l1 = length(e1);
  float l2 = length(e2);
  float area0 = 3.1416 * focR * focR + 2.0 * focR * (kind > 0.5 && refl < 0.5 ? l1 : 0.0) + 1.0;
  float rr = rad + edge * 0.5;
  float area1 = 3.1416 * rr * rr + 2.0 * rr * (l1 + l2) + abs(e1.x * e2.y - e1.y * e2.x) + 1.0;
  float bright = clamp(area0 / area1, u_lens.w, 1.0);
  float fl = 1.0;
  if (a_x.y > 0.0) {
    float h = hash1(a_m.z * 91.7 + floor(u_motion.x * 9.0));
    fl = h < 0.08 * a_x.y ? 0.2 : 1.0;
  }
  vec3 col = a_c.rgb;
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, u_tint.rgb * (0.55 + lum * 0.7), a_c.w * u_tint.w);
  float gain = refl > 0.5 ? 0.62 : 1.0;
  v_col = vec4(col * a_s.w * bright * fade * fl * gain * u_out, a_m.z);

  vec2 p1 = o + e1; vec2 p2 = o + e2; vec2 p3 = o + e1 + e2;
  float grow = rad + edge + 1.5;
  vec2 lo = min(min(o, p1), min(p2, p3)) - grow;
  vec2 hi = max(max(o, p1), max(p2, p3)) + grow;
  lo = max(lo, vec2(-4.0));
  hi = min(hi, u_res + 4.0);
  if (lo.x >= hi.x || lo.y >= hi.y) { hide(); return; }
  vec2 pos = mix(lo, hi, a_m.xy * 0.5 + 0.5);
  gl_Position = vec4(pos / u_res * 2.0 - 1.0, 0.0, 1.0);
  v_shape = vec4(o, e1);
  v_shape2 = vec4(e2, rad, edge);
  v_info = vec4(kind + refl * 2.0, a_x.z, a_x.w, (1.0 - a_x.x) * (1.0 - smoothstep(rad * 0.2, rad * 0.6, l2)));
}`;

export const EL_FRAG = `
precision highp float;
varying vec4 v_shape;
varying vec4 v_shape2;
varying vec4 v_col;
varying vec4 v_info;

float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a; vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  return length(pa - ba * h);
}
float box(vec2 g, vec2 c, vec2 hs, float s) {
  vec2 d = abs(g - c) - hs;
  return 1.0 - smoothstep(-s, s, max(d.x, d.y));
}
float bit(float h, float k) { return mod(floor(h / k), 2.0); }

// Strokes inside the box r (x0, y0, x1, y1); y runs down the sign.
const float T = 0.055;
float hs(vec2 g, vec4 r, float y, float a, float b, float s) {
  return box(g, vec2(mix(r.x, r.z, (a + b) * 0.5), mix(r.y, r.w, y)), vec2((r.z - r.x) * (b - a) * 0.5, T), s);
}
float vs(vec2 g, vec4 r, float x, float a, float b, float s) {
  return box(g, vec2(mix(r.x, r.z, x), mix(r.y, r.w, (a + b) * 0.5)), vec2(T, (r.w - r.y) * (b - a) * 0.5), s);
}
// Building blocks of made-up characters, shaped like common kanji parts.
float part(vec2 g, vec4 r, float id, float s) {
  float frame = max(max(hs(g, r, 0.0, 0.0, 1.0, s), hs(g, r, 1.0, 0.0, 1.0, s)), max(vs(g, r, 0.0, 0.0, 1.0, s), vs(g, r, 1.0, 0.0, 1.0, s)));
  if (id < 1.0) return frame;
  if (id < 2.0) return max(frame, hs(g, r, 0.5, 0.0, 1.0, s));
  if (id < 3.0) return max(max(hs(g, r, 0.0, 0.05, 0.95, s), hs(g, r, 0.5, 0.15, 0.85, s)), max(hs(g, r, 1.0, 0.0, 1.0, s), vs(g, r, 0.5, 0.0, 1.0, s)));
  if (id < 4.0) return max(max(hs(g, r, 0.35, 0.1, 0.9, s), hs(g, r, 1.0, 0.0, 1.0, s)), vs(g, r, 0.5, 0.0, 1.0, s));
  if (id < 5.0) return max(max(frame, hs(g, r, 0.5, 0.0, 1.0, s)), vs(g, r, 0.5, 0.0, 1.0, s));
  if (id < 6.0) return max(max(hs(g, r, 0.0, 0.0, 1.0, s), vs(g, r, 0.0, 0.0, 1.0, s)), max(vs(g, r, 1.0, 0.0, 1.0, s), hs(g, r, 0.55, 0.25, 0.75, s)));
  if (id < 7.0) return max(vs(g, r, 0.6, 0.12, 1.0, s), max(hs(g, r, 0.15, 0.05, 0.95, s), hs(g, r, 0.62, 0.6, 1.0, s)));
  return max(max(hs(g, r, 0.05, 0.1, 0.9, s), hs(g, r, 0.5, 0.2, 0.8, s)), hs(g, r, 0.95, 0.0, 1.0, s));
}

// Made-up lettering: one, two side-by-side or two stacked parts per character.
float glyph(vec2 g, float seed, float s) {
  float h = floor(fract(sin(seed * 78.233) * 43758.5453) * 512.0);
  float layout = mod(h, 4.0);
  float a = mod(floor(h / 4.0), 8.0);
  float b = mod(floor(h / 32.0), 8.0);
  if (layout < 1.5) return part(g, vec4(0.2, 0.16, 0.8, 0.84), a, s);
  if (layout < 2.5) return max(part(g, vec4(0.16, 0.18, 0.4, 0.82), a, s), part(g, vec4(0.5, 0.14, 0.84, 0.86), b, s));
  return max(part(g, vec4(0.2, 0.12, 0.8, 0.42), a, s), part(g, vec4(0.16, 0.54, 0.84, 0.88), b, s));
}

// Distance to a rectangle from o along e1 with half width rad, slightly rounded corners.
float boxDist(vec2 p, vec2 o, vec2 e1, float rad) {
  float L = max(length(e1), 1e-3);
  vec2 ax = e1 / L;
  vec2 q = p - o;
  float c = min(rad * 0.3, 3.0);
  vec2 d = abs(vec2(ax.x * q.y - ax.y * q.x, dot(q, ax) - L * 0.5)) - vec2(rad, L * 0.5) + c;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - c;
}
// The rectangle swept along e2 (its motion while the shutter is open). The distance
// along the sweep is convex, so a short golden-section search finds the nearest copy.
float sweptBox(vec2 p, vec2 o, vec2 e1, vec2 e2, float rad) {
  if (dot(e2, e2) < 0.25) return boxDist(p, o, e1, rad);
  float a = 0.0;
  float b = 1.0;
  for (int i = 0; i < 8; i++) {
    float m1 = mix(a, b, 0.382);
    float m2 = mix(a, b, 0.618);
    if (boxDist(p - e2 * m1, o, e1, rad) < boxDist(p - e2 * m2, o, e1, rad)) b = m2;
    else a = m1;
  }
  return boxDist(p - e2 * ((a + b) * 0.5), o, e1, rad);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 o = v_shape.xy; vec2 e1 = v_shape.zw; vec2 e2 = v_shape2.xy;
  float rad = v_shape2.z; float edge = v_shape2.w;
  float det = e1.x * e2.y - e1.y * e2.x;
  float b = 0.0;
  if (abs(det) > 0.5) {
    vec2 r = p - o;
    b = (e1.x * r.y - e1.y * r.x) / det;
  }
  float d;
  bool panel = mod(v_info.x, 2.0) > 0.5;
  if (panel) {
    d = sweptBox(p, o, e1, e2, rad);
  } else {
    // round lights: a disc swept along its motion
    d = seg(p, o, o + e2) - rad;
  }
  float cov = 1.0 - smoothstep(-edge, edge, d);
  if (cov <= 0.001) discard;
  // real bokeh discs are a little brighter at the rim
  if (v_info.w > 0.0) cov *= mix(1.0, 0.82 + 0.4 * smoothstep(rad * 0.3, rad, d + rad), v_info.w);
  vec3 col = v_col.rgb;
  if (v_info.x > 0.5 && v_info.x < 1.5 && v_info.y > 0.5) {
    // signs: undo the motion smear so each letter streaks instead of vanishing
    vec2 q = p - o - e2 * clamp(b, 0.0, 1.0);
    float L = max(length(e1), 1.0);
    vec2 ax = e1 / L;
    float along = clamp(dot(q, ax) / L, 0.0, 0.9999);
    float across = (ax.x * q.y - ax.y * q.x) / max(rad, 0.5);
    float rows = v_info.y;
    float cell = along * rows;
    float s = clamp(edge / max(rad, 0.5), 0.03, 2.0) * 0.45;
    vec2 g = vec2(across * 0.5 + 0.5, fract(cell));
    float ink = glyph(g, v_col.a * 17.0 + floor(cell), s) * (1.0 - smoothstep(0.35, 0.9, s));
    col *= v_info.z > 0.5 ? 0.16 + 1.3 * ink : 1.0 - 0.75 * ink;
  }
  gl_FragColor = vec4(col * cov, 1.0);
}`;

/** Power poles and overhead wires, drawn over the street as dark silhouettes. */
export const OCC_FRAG = `${CAMERA}
uniform vec4 u_poles;   // pole x, distance between poles, height, far
uniform float u_mblur;

float wires(vec2 q, float side) {
  float X = side * u_poles.x - u_cam.x;
  float z = X / q.x;
  if (z < 0.6 || z > u_poles.w) return 1.0;
  float y = u_cam.y + q.y * z;
  float u = fract((z + u_cam.z + (side > 0.0 ? u_poles.y * 0.5 : 0.0)) / u_poles.y);
  float m = 1.0;
  float fog = 1.0 - pow(z / u_poles.w, 0.7);
  for (int j = 0; j < 3; j++) {
    float yw = u_poles.z - 0.35 - float(j) * 0.5 - (0.55 + float(j) * 0.15) * 4.0 * u * (1.0 - u);
    float dpx = abs(y - yw) * u_f / z;
    float th = max(0.5, 0.025 * u_f / z);
    m *= 1.0 - 0.8 * fog * (1.0 - smoothstep(th, th + 1.2, dpx));
  }
  return m;
}

float poles(vec2 c, float side) {
  float X = side * u_poles.x - u_cam.x;
  float span = u_poles.y;
  float ph = mod(u_cam.z + (side > 0.0 ? span * 0.5 : 0.0), span);
  float m = 1.0;
  for (int i = 0; i < 7; i++) {
    float z = (float(i) + 1.0) * span - ph;
    if (z < 0.8 || z > u_poles.w) continue;
    float sx = X * u_f / z;
    float sxp = X * u_f / (z + u_mblur);
    float hw = 0.14 * u_f / z;
    float top = (u_poles.z - u_cam.y) * u_f / z;
    float bot = -u_cam.y * u_f / z;
    float lo = min(sx, sxp) - hw;
    float hi = max(sx, sxp) + hw;
    float inX = smoothstep(lo - 1.0, lo + 1.0, c.x) * (1.0 - smoothstep(hi - 1.0, hi + 1.0, c.x));
    float inY = smoothstep(bot - 1.0, bot + 1.0, c.y) * (1.0 - smoothstep(top - 1.0, top + 1.0, c.y));
    float fog = 1.0 - pow(z / u_poles.w, 0.7);
    m *= 1.0 - 0.88 * inX * inY * fog * (2.0 * hw) / (hi - lo);
  }
  return m;
}

void main() {
  vec2 q = viewDir(gl_FragCoord.xy);
  float m = wires(q, -1.0) * wires(q, 1.0) * poles(q * u_f, -1.0) * poles(q * u_f, 1.0);
  gl_FragColor = vec4(vec3(m), 1.0);
}`;

/** Bright parts only, shrunk to a smaller picture (first step of the glow). */
export const DOWN_FRAG = `
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_texel;
uniform float u_thresh;
varying vec2 v_uv;
void main() {
  vec3 c = texture2D(u_tex, v_uv + u_texel * vec2(-1.0, -1.0)).rgb
    + texture2D(u_tex, v_uv + u_texel * vec2(1.0, -1.0)).rgb
    + texture2D(u_tex, v_uv + u_texel * vec2(-1.0, 1.0)).rgb
    + texture2D(u_tex, v_uv + u_texel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * (max(l - u_thresh, 0.0) / max(l, 1e-4)), 1.0);
}`;

/** Gaussian blur along one direction. */
export const BLUR_FRAG = `
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_dir;
varying vec2 v_uv;
void main() {
  vec3 c = texture2D(u_tex, v_uv).rgb * 0.227;
  c += (texture2D(u_tex, v_uv + u_dir * 1.385).rgb + texture2D(u_tex, v_uv - u_dir * 1.385).rgb) * 0.316;
  c += (texture2D(u_tex, v_uv + u_dir * 3.231).rgb + texture2D(u_tex, v_uv - u_dir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}`;

/** Long sideways streaks from the brightest lights, like a widescreen film lens. */
export const FLARE_FRAG = `
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_texel;
varying vec2 v_uv;
void main() {
  vec3 c = vec3(0.0);
  float sum = 0.0;
  for (int i = -14; i <= 14; i++) {
    float fi = float(i);
    float w = exp(-abs(fi) * 0.2);
    c += texture2D(u_tex, v_uv + vec2(fi * u_texel.x * 3.5, 0.0)).rgb * w;
    sum += w;
  }
  gl_FragColor = vec4(c / sum, 1.0);
}`;

/** Final picture: glow, lens streaks, rain lit by the signs, film grain. */
export const POST_FRAG = `
precision highp float;
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform sampler2D u_bloom2;
uniform sampler2D u_flare;
uniform vec2 u_res;
uniform vec2 u_vp;
uniform float u_inv;
uniform float u_time;
uniform vec3 u_rain;      // phase, streak length, amount
uniform float u_dim;
uniform float u_exposure;
uniform vec3 u_night;
uniform vec3 u_flareTint;
varying vec2 v_uv;

float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

// Rain rushing past the camera, in thin streaks pointing away from the vanishing point.
float rain(vec2 px) {
  vec2 rel = (px - u_vp) / u_res.y;
  float rr = length(rel);
  float n = 300.0;
  float a = (atan(rel.y, rel.x) / 6.2831853 + 0.5) * n;
  float ci = floor(a);
  float h = hash1(ci);
  float cellPx = rr * u_res.y * 6.2831853 / n;
  float w = 0.55 / max(cellPx, 0.3);
  float line = 1.0 - smoothstep(w * 0.4, w * 1.4, abs(fract(a) - 0.2 - h * 0.6));
  float s = log(rr + 0.03) * 2.6 - u_rain.x * (0.75 + h * 0.5) + h * 9.0;
  float fs = fract(s);
  float len = u_rain.y;
  float streak = smoothstep(0.0, 0.03, fs) * (1.0 - smoothstep(len * 0.5, len, fs));
  float on = step(0.55, hash1(ci * 1.37 + floor(s) * 7.1));
  return line * streak * on * smoothstep(0.08, 0.45, rr);
}

void main() {
  vec2 uv = v_uv;
  vec2 dc = uv - 0.5;
  vec2 ca = dc * dot(dc, dc) * 0.02;
  vec3 col = vec3(texture2D(u_scene, uv - ca).r, texture2D(u_scene, uv).g, texture2D(u_scene, uv + ca).b) * u_inv;
  vec3 b1 = texture2D(u_bloom, uv).rgb * u_inv;
  vec3 b2 = texture2D(u_bloom2, uv).rgb * u_inv;
  vec3 fl = texture2D(u_flare, uv).rgb * u_inv;
  col += b1 * 0.3 + b2 * 0.35 + fl * u_flareTint;
  if (u_rain.z > 0.0) col += rain(gl_FragCoord.xy) * u_rain.z * (b2 * 3.0 + b1 * 1.2 + vec3(0.012, 0.010, 0.024));
  col = aces(col * u_exposure);
  col = u_night * 0.5 + col * (1.0 - u_night * 0.5);
  col *= 1.0 - 0.6 * smoothstep(0.35, 1.25, length(dc * vec2(1.2, 1.0)) * 1.4);
  col = mix(col, u_night, u_dim);
  float g = hash2(gl_FragCoord.xy + fract(u_time * 7.13) * 431.0) - 0.5;
  col += g * 0.04 * (0.4 + 0.6 * (1.0 - max(col.r, max(col.g, col.b))));
  gl_FragColor = vec4(col, 1.0);
}`;
