// Field: a generative shan shui landscape drawn as points. Layers of mountains, a river and
// foreground trees and rocks are generated as the camera travels, so the scroll never ends
// and never repeats. Each generated tree, rock, peak and stretch of water is a tracked object.
(() => {
  const stage = document.querySelector('#stage');
  const plate = document.querySelector('.plate');
  const img = stage.querySelector('.stage-fallback');
  const overlay = document.querySelector('.overlay');
  const octx = overlay.getContext('2d');
  const feed = document.querySelector('.feed');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  const motionButton = document.querySelector('#motion');
  const syncMotion = () => {
    document.body.classList.toggle('motion-paused', paused);
    motionButton.textContent = paused ? 'Resume motion' : 'Pause motion';
    motionButton.setAttribute('aria-pressed', String(paused));
  };
  motionButton.addEventListener('click', () => { paused = !paused; syncMotion(); });
  reduced.addEventListener('change', e => { paused = e.matches; syncMotion(); });
  syncMotion();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) return; // The painting itself remains as the fallback.


  // ---- Noise and randomness ----
  const fract = x => x - Math.floor(x);
  const hash = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  const ease = t => t * t * (3 - 2 * t);
  const vn = x => { const i = Math.floor(x); return hash(i) + (hash(i + 1) - hash(i)) * ease(x - i); };
  const fbm = x => vn(x) * .5 + vn(x * 2.03 + 17) * .25 + vn(x * 4.1 + 41) * .125 + vn(x * 8.3 + 73) * .0625;
  const n2 = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = ease(x - ix), fy = ease(y - iy), h = (a, b) => hash(a * 57.13 + b * 131.7);
    const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // ---- Palette (ink and mineral colour on paper) ----
  const INK = [.09, .11, .1], PAPER = [.93, .93, .9], VAPOUR = [.66, .7, .69], BARK = [.36, .31, .25];
  const NEEDLE = [.1, .21, .14], NEEDLE_WASH = [.42, .54, .4], WATER = [.47, .56, .6], EARTH = [.52, .46, .34], STONE = [.6, .56, .46];
  const LEAVES = [[[.12, .22, .14], [.22, .33, .2]], [[.3, .33, .17], [.45, .43, .21]], [[.5, .27, .15], [.64, .42, .22]]];

  // ---- Layers, far to near. Generators work in screen units (s: -1 bottom to 1 top). ----
  const D = 4, S0 = .8, CHUNK = 1, fz = z => D / (D - z);
  const LAYERS = [
    { kind: 'ridge', z: -7, base: -.02, amp: .9, fq: 1.3, off: 0, tint: [.6, .66, .69], alpha: .62, trees: 0 },
    { kind: 'ridge', z: -3.2, base: -.28, amp: .72, fq: 2.1, off: 50, tint: [.52, .58, .55], alpha: .84, trees: .35 },
    { kind: 'ridge', z: -1.2, base: -.5, amp: .42, fq: 3, off: 90, tint: [.5, .5, .42], alpha: 1, trees: 1 },
    { kind: 'river', z: -.3 },
    { kind: 'fore', z: .8 },
  ];
  const ridge = (L, u) => { const x = u * L.fq + L.off, r = 1 - Math.abs(2 * vn(x) - 1); return L.base + L.amp * (.55 * r * r + .35 * fbm(x * .43 + 9) + .1 * vn(x * 7.7)); };
  const ground = u => -.72 + .08 * (fbm(u * 1.1 + 5) - .45);
  const bank = u => -.53 + .02 * fbm(u * 2 + 3);

  function generate(li, ci) {
    const L = LAYERS[li], f = fz(L.z), k = 1 / (f * S0), u0 = ci * CHUNK, u1 = u0 + CHUNK;
    const R = rng(Math.imul(ci + 100003, 7919) ^ Math.imul(li + 1, 104729));
    const out = [], objs = [];
    const P = (u, s, c, a, size, kind = 0) => { out.push(u * k, s * k, L.z, c[0], c[1], c[2], a, size, kind); };
    const track = (label, u0b, u1b, s0b, s1b, weight) => objs.push({ label, x0: u0b * k, x1: u1b * k, y0: s0b * k, y1: s1b * k, z: L.z, weight, id: (Math.abs(ci * 53 + objs.length * 7 + li * 211) % 900) + 100, rank: R(), conf: .72 + R() * .26 });
    const inEllipse = (rx, ry) => { for (;;) { const x = R() * 2 - 1, y = R() * 2 - 1; if (x * x + y * y < 1) return [x * rx, y * ry]; } };

    // A pine needle pad: a pale wash under fans of radiating needle strokes.
    const pad = (cx, cy, pw, ph, r, a = 1) => {
      for (let i = 0, n = pw * ph * 9000; i < n; i++) { const [x, y] = inEllipse(pw / 2, ph / 2); P(cx + x, cy + y - ph * .15, NEEDLE_WASH, .2 * a, 3.4); }
      const fans = Math.max(2, Math.round(pw * ph / (r * r) * 1.6));
      for (let i = 0; i < fans; i++) {
        const [fx, fy] = inEllipse(pw / 2, ph / 2);
        for (let j = 0; j < 9; j++) {
          const ang = Math.PI * (.1 + .8 * j / 8) + (R() - .5) * .15, len = r * (.8 + R() * .35), cs = Math.cos(ang), sn = Math.sin(ang);
          for (let d = .002; d < len; d += .0026) P(cx + fx + cs * d, cy + fy + sn * d, NEEDLE, .85 * a, 1.25);
        }
      }
    };
    const stroke = (x0, y0, cx, cy, x1, y1, w0, w1, edgeColor, fillColor) => {
      const len = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(cx - x0, cy - y0), steps = Math.ceil(len / .0024);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, m = 1 - t;
        const x = m * m * x0 + 2 * m * t * cx + t * t * x1, y = m * m * y0 + 2 * m * t * cy + t * t * y1;
        const dx = 2 * m * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * m * (cy - y0) + 2 * t * (y1 - cy), dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
        const w = w0 + (w1 - w0) * t;
        for (let o = -w; o <= w; o += .003) { const e = Math.abs(o) / w; if (e > .7 || n2(x * 90, y * 30 + o * 200) > .55 || R() < .5) P(x + nx * o, y + ny * o, e > .7 ? edgeColor : fillColor, e > .7 ? .9 : .55, 1.4); }
      }
    };

    function pine(bx, by, H, lean) {
      const p = [[bx, by], [bx + lean * H * .35, by + H * .35], [bx - lean * H * .15, by + H * .68], [bx + lean * H * .3, by + H]];
      const bez = t => { const m = 1 - t; return [0, 1].map(a => m * m * m * p[0][a] + 3 * m * m * t * p[1][a] + 3 * m * t * t * p[2][a] + t * t * t * p[3][a]); };
      const steps = Math.ceil(H / .0024);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, [x, y] = bez(t), [x2, y2] = bez(Math.min(1, t + .002)), dl = Math.hypot(x2 - x, y2 - y) || 1, nx = -(y2 - y) / dl, ny = (x2 - x) / dl;
        const w = .024 * H * (1 - .72 * t) + .004;
        for (let o = -w; o <= w; o += .003) { const e = Math.abs(o) / w; if (e > .72 || n2(x * 80 + o * 300, y * 22) > .55 || R() < .55) P(x + nx * o, y + ny * o, e > .72 ? INK : mix(BARK, INK, n2(x * 60, y * 18) * .6), e > .72 ? .95 : .7, 1.5); }
      }
      let bx0 = bx, bx1 = bx, by1 = by + H;
      const nb = 4 + Math.floor(R() * 4);
      for (let i = 0; i < nb; i++) {
        const t = .4 + .55 * (i + R() * .5) / nb, side = (i % 2 ? 1 : -1) * (R() < .15 ? -1 : 1), len = H * (.16 + R() * .2) * (1.15 - t * .5);
        const [sx, sy] = bez(t), ex = sx + side * len, ey = sy + len * (.05 + R() * .3);
        stroke(sx, sy, sx + side * len * .45, sy + len * (R() * .2 - .1), ex, ey, .007, .0025, INK, BARK);
        const pw = len * (.75 + R() * .4) + .05, ph = pw * (.28 + R() * .1), cx = ex + side * pw * .12, cy = ey + ph * .3;
        pad(cx, cy, pw, ph, .018 + R() * .008);
        track('NEEDLE', cx - pw / 2, cx + pw / 2, cy - ph * .7, cy + ph * .5 + .022, 3);
        bx0 = Math.min(bx0, cx - pw / 2); bx1 = Math.max(bx1, cx + pw / 2); by1 = Math.max(by1, cy + ph);
      }
      const [tx, ty] = bez(1), tw = H * .3;
      pad(tx, ty + .01, tw, tw * .32, .022);
      track('NEEDLE', tx - tw / 2, tx + tw / 2, ty - tw * .12, ty + tw * .2 + .03, 3);
      track('PINE', Math.min(bx0, tx - tw / 2), Math.max(bx1, tx + tw / 2), by, Math.max(by1, ty + tw * .2 + .02), 1);
    }

    function leafy(bx, by, H, lean) {
      const pal = LEAVES[R() < .5 ? 0 : R() < .6 ? 1 : 2];
      const tx = bx + lean * H * .25, ty = by + H * .6;
      stroke(bx, by, bx - lean * H * .1, by + H * .3, tx, ty, .016 * H + .004, .006, INK, BARK);
      const ends = [[tx, ty + H * .1]];
      for (let i = 0, nb = 3 + Math.floor(R() * 3); i < nb; i++) {
        const t = .35 + R() * .5, sx = bx + (tx - bx) * t, sy = by + (ty - by) * t, side = i % 2 ? 1 : -1, len = H * (.2 + R() * .2);
        const ex = sx + side * len * .8, ey = sy + len * .75;
        stroke(sx, sy, sx + side * len * .3, sy + len * .3, ex, ey, .005, .002, INK, BARK);
        ends.push([ex, ey]);
      }
      for (const [ex, ey] of ends) {
        const rc = H * (.11 + R() * .07), n = rc * rc * Math.PI * 22000;
        for (let i = 0; i < n; i++) {
          const [x, y] = inEllipse(rc, rc * .8), c = pal[R() < .6 ? 0 : 1];
          const shade = y < 0 ? .35 : 0, cc = mix(c, INK, shade + (R() < .12 ? .5 : 0)); for (let j = 0, m = 3 + Math.floor(R() * 4); j < m; j++) P(ex + x + (R() - .5) * .008, ey + y + (R() - .5) * .006, cc, .85, 1.6);
        }
        track('FOLIAGE', ex - rc, ex + rc, ey - rc * .8, ey + rc * .8, 3);
      }
    }

    function rock(cx, cy, rx, ry) {
      const sh = R() * 50, rr = a => 1 + .36 * (vn(a * 1.3 + sh) - .5);
      for (let a = 0; a < Math.PI * 2; a += .0035 / Math.max(rx, ry)) {
        const r = rr(a), x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r;
        P(x, y, INK, .9, 1.5); if (R() < .6) P(x + (R() - .5) * .003, y - .002, INK, .6, 1.3);
      }
      for (let x = cx - rx * 1.2; x < cx + rx * 1.2; x += .0035) for (let y = cy - ry * 1.2; y < cy + ry * 1.2; y += .0035) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, d = Math.hypot(dx, dy); if (d >= rr(Math.atan2(dy, dx))) continue;
        const strata = fract(y * 30 + n2(x * 12, y * 12) * 1.6) < .12 ? 1 : 0, low = Math.max(0, -dy) * .5 + Math.max(0, dx) * .2;
        if (R() < .3 + strata * .6 + low * .4) P(x, y, mix(STONE, INK, Math.min(1, strata * .8 + low * .7)), .5 + strata * .4, 1.5);
      }
      track('ROCK', cx - rx * 1.15, cx + rx * 1.15, cy - ry * 1.15, cy + ry * 1.15, 2);
    }

    if (L.kind === 'ridge') {
      const du = .0042, ds = .0046;
      for (let u = u0; u < u1; u += du) {
        const top = ridge(L, u), slope = (ridge(L, u + .01) - ridge(L, u - .01)) / .02;
        for (let j = 0; j < 3; j++) if (R() < .8) P(u + (R() - .5) * du, top - j * .0025 + (R() - .5) * .002, INK, L.alpha * (.95 - j * .25), 1.6);
        for (let s = top - ds; s > L.base - .2; s -= ds) {
          const mist = smoothstep(L.base - .18, L.base + .12, s); if (mist <= 0) break;
          const t = top - s, edge = Math.exp(-t / (L.amp * .2));
          // Texture strokes (cun): wavering fibres running down the slopes, broken into patches.
          const patch = n2(u * 4 + L.off, s * 3.5), warp = n2(u * 1.7, s * 5) * 4 + n2(u * 6, s * 16) * .8;
          // Light falls from the left: slopes that face right sit in shadow.
          const shadow = slope < 0 ? Math.min(1, -slope * .5) * (1 - t / (L.amp * 1.6)) : 0;
          const cun = t < L.amp * .8 && patch > .35 && fract(u * 34 + warp + t * slope * 3) < .12 * (.6 + patch) ? .8 : 0;
          const strata = patch > .66 && fract((s - top * .5) * 22 + warp * .5) < .06 ? .5 : 0;
          const dark = Math.min(1, strata + cun + edge * .6 + shadow * .5);
          if (R() < (.08 + edge * .65 + strata * .5 + cun * .8 + shadow * .35) * mist) P(u + (R() - .5) * du, s + (R() - .5) * ds, mix(L.tint, INK, dark * .85), L.alpha * (.25 + dark * .65) * mist, 1.3 + dark * .5);
        }
        // Small pines along the ridge line.
        if (L.trees && R() < L.trees * du * 9) {
          const h = (.02 + R() * .045) * (L.z > -2 ? 1.6 : 1), lean = (R() - .5) * .3;
          for (let y = 0; y < h; y += .0024) P(u + lean * y, top + y, INK, L.alpha * .9, 1.3);
          for (let j = 0, m = 2 + Math.floor(R() * 2); j < m; j++) pad(u + lean * h * (.5 + j * .25) + (R() - .5) * h * .3, top + h * (.45 + j * .27), h * .7, h * .22, h * .17, L.alpha);
          if (h > .05) track('TREE', u - h * .45, u + h * .45, top - .005, top + h * 1.15, 2);
        }
      }
      // Peaks: local maxima of the ridge.
      for (let u = u0 + .03; u < u1; u += .02) { const t = ridge(L, u); if (t > ridge(L, u - .06) && t > ridge(L, u + .06) && t - L.base > L.amp * .45) { track('PEAK', u - .07, u + .07, t - .13, t + .015, L.z > -4 ? 1.5 : 1); u += .2; } }
      // Mist banks at the foot of the range: paper-coloured veils and faint grey wisps.
      for (let i = 0, n = CHUNK * 900 * L.alpha; i < n; i++) { const u = u0 + R() * CHUNK, s = L.base + (R() - .35) * .18; P(u, s, R() < .6 ? PAPER : VAPOUR, .12 + R() * .3, 4 + R() * 7, 1); }
    } else if (L.kind === 'river') {
      for (let u = u0; u < u1; u += .004) {
        const top = bank(u);
        if (R() < .7) P(u, top, INK, .75, 1.4);
        for (let s = top - .006; s > -.8; s -= .006) {
          if (R() < .2) { const n = 3 + Math.floor(R() * 6), a = .2 + R() * .3; for (let j = 0; j < n; j++) P(u + j * .003, s, WATER, a, 1.3, 2); }
        }
      }
      for (let i = 0, n = CHUNK * 500; i < n; i++) { const u = u0 + R() * CHUNK; P(u, bank(u) + .01 - R() * .05, R() < .7 ? PAPER : VAPOUR, .15 + R() * .25, 4 + R() * 6, 1); }
      const wu = u0 + .2 + R() * .6; track('WATER', wu - .16, wu + .16, -.68, -.56, 1);
    } else {
      for (let u = u0; u < u1; u += .0042) {
        const g = ground(u);
        P(u, g, INK, .9, 1.6); if (R() < .7) P(u, g - .0025, INK, .6, 1.4);
        for (let s = g - .0045; s > -1.2; s -= .0045) { const t = g - s, strata = fract(s * 34 + n2(u * 10, s * 6) * 1.5) < .1 ? 1 : 0; if (R() < .1 + .5 * Math.exp(-t / .03) + strata * .4) P(u + (R() - .5) * .004, s, mix(EARTH, INK, Math.min(1, strata * .7 + Math.exp(-t / .02) * .4)), .35 + strata * .4, 1.4); }
        if (R() < .0042 * 22) { for (let j = 0, m = 3 + Math.floor(R() * 4); j < m; j++) { const h = .015 + R() * .03, bend = (R() - .5) * .02; for (let y = 0; y < h; y += .0022) P(u + j * .003 + bend * (y / h) ** 2, g + y, NEEDLE, .8, 1.2); } }
      }
      let u = u0 + R() * .3;
      while (u < u1) {
        const r = R(), g = ground(u);
        if (r < .5) pine(u, g - .005, .72 + R() * .5, (R() - .5) * 1.2);
        else if (r < .8) leafy(u, g - .005, .45 + R() * .35, (R() - .5) * .8);
        if (r >= .8 || R() < .45) { const rx = .06 + R() * .1; rock(u + (R() - .3) * .2, ground(u) + rx * .25, rx, rx * (.55 + R() * .3)); }
        u += .65 + R() * 1.1;
      }
    }
    return { data: new Float32Array(out), objs };
  }

  // ---- WebGL ----
  const vs = `attribute vec3 aPos;attribute vec4 aCol;attribute vec2 aMeta;uniform float uCam,uYaw,uScale,uAspect,uPx,uTime,uLift;varying vec4 vCol;varying float vKind;
  void main(){vec3 p=aPos;float k=aMeta.y;
  if(k>.5&&k<1.5){p.x+=uTime*.012*(.4+fract(p.y*91.7));p.y+=sin(uTime*.25+p.x*2.)*.01;}
  else if(k>1.5){p.x+=sin(uTime*1.3+p.x*30.+p.y*70.)*.006;}
  p.x-=uCam;float c=cos(uYaw),s=sin(uYaw);vec3 r=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);
  float f=${D.toFixed(1)}/(${D.toFixed(1)}-r.z);gl_Position=vec4(r.x*f*uScale/uAspect,r.y*f*uScale+uLift,0.,1.);
  gl_PointSize=aMeta.x*uPx;vCol=aCol;vKind=k;}`;
  const fs = `precision mediump float;varying vec4 vCol;varying float vKind;
  void main(){vec2 q=gl_PointCoord-.5;
  if(vKind>.5&&vKind<1.5){q.y*=4.;float e=length(q);if(e>.5)discard;gl_FragColor=vec4(vCol.rgb,vCol.a*(1.-e*2.));return;}
  float d=length(q);if(d>.5)discard;gl_FragColor=vec4(vCol.rgb,vCol.a*smoothstep(.5,.28,d));}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const u = Object.fromEntries(['Cam', 'Yaw', 'Scale', 'Aspect', 'Px', 'Time', 'Lift'].map(n => [n, gl.getUniformLocation(prog, 'u' + n)]));
  const aPos = gl.getAttribLocation(prog, 'aPos'), aCol = gl.getAttribLocation(prog, 'aCol'), aMeta = gl.getAttribLocation(prog, 'aMeta');
  [aPos, aCol, aMeta].forEach(a => gl.enableVertexAttribArray(a));
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);

  // ---- Chunks: generated ahead of the camera, dropped behind it ----
  const chunks = new Map();
  let totalPoints = 0;
  function ensure(camX, screenAspect, budget) {
    const need = [], keep = new Set();
    LAYERS.forEach((L, li) => {
      const uc = camX * fz(L.z) * S0, half = screenAspect * 1.15 + .5;
      const a = Math.floor((uc - half) / CHUNK), b = Math.floor((uc + half) / CHUNK);
      for (let ci = a - 1; ci <= b + 1; ci++) keep.add(`${li}:${ci}`);
      for (let ci = a; ci <= b; ci++) if (!chunks.has(`${li}:${ci}`)) need.push({ li, ci, d: Math.abs((ci + .5) * CHUNK - uc) });
    });
    for (const [key, ch] of chunks) if (!keep.has(key)) { gl.deleteBuffer(ch.buf); totalPoints -= ch.count; chunks.delete(key); }
    need.sort((a, b) => a.d - b.d);
    for (const { li, ci } of need.slice(0, budget)) {
      const { data, objs } = generate(li, ci), buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      chunks.set(`${li}:${ci}`, { li, buf, count: data.length / 9, objs });
      totalPoints += data.length / 9;
    }
  }

  // ---- Motion ----
  // ?t=<ms> starts at a given moment.
  let clock = Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0), last = 0, pulse = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  window.addEventListener('signal-burst', () => { pulse = 1; feed.scrollTop = feed.scrollHeight; });
  feed.scrollTop = feed.scrollHeight;

  const SPEED = .11; // world units per second
  const view = () => ({
    x: clock / 1000 * SPEED + pointer.sx * .15,
    yaw: Math.sin(clock / 9000) * .05 + pointer.sx * .03, // the slight turn in and out
    scale: S0 * (1 + Math.sin(clock / 17000) * .03),
    lift: -pointer.sy * .02,
  });
  function project(x, y, z, v, w, h) {
    const px = x - v.x, c = Math.cos(v.yaw), s = Math.sin(v.yaw), rx = px * c + z * s, rz = -px * s + z * c, f = D / (D - rz);
    return [(rx * f * v.scale / (w / h) * .5 + .5) * w, (.5 - (y * f * v.scale + v.lift) * .5) * h];
  }

  const yawText = document.querySelector('#readout-yaw'), trkText = document.querySelector('#readout-tracks'), ptsText = document.querySelector('#readout-points');
  const credit = document.querySelector('.stage-foot span:nth-child(2)');
  let readTick = -1, started = false;

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!paused && !document.hidden) { clock += dt; pulse = Math.max(0, pulse - dt / 900); }
    pointer.sx += (pointer.x - pointer.sx) * .05; pointer.sy += (pointer.y - pointer.sy) * .05;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const v = view();
    ensure(v.x, w / h, started ? 2 : Infinity);
    if (!started) { started = true; stage.prepend(canvas); stage.classList.add('live'); credit.textContent = 'Generative shan shui · drawn live, never the same stretch twice'; }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.Cam, v.x); gl.uniform1f(u.Yaw, v.yaw); gl.uniform1f(u.Scale, v.scale); gl.uniform1f(u.Aspect, w / h); gl.uniform1f(u.Px, dpr * Math.max(1, h / 800)); gl.uniform1f(u.Time, clock / 1000); gl.uniform1f(u.Lift, v.lift);
    const ordered = [...chunks.values()].sort((a, b) => a.li - b.li);
    for (const ch of ordered) {
      gl.bindBuffer(gl.ARRAY_BUFFER, ch.buf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(aMeta, 2, gl.FLOAT, false, 36, 28);
      gl.drawArrays(gl.POINTS, 0, ch.count);
    }
    drawTracking(v, w, h, ordered);
  }

  // Tracking: boxes locked to generated objects. A box keeps its place once acquired.
  const shownIds = new Map();
  function drawTracking(v, w, h, ordered) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    c.save(); c.beginPath(); c.rect(ox, oy, w, h); c.clip();
    c.font = '10px "Courier New",monospace';
    c.strokeStyle = 'rgba(37,42,36,.3)'; c.lineWidth = .7; c.beginPath();
    for (let i = 1; i < 32; i++) { const x = ox + w * i / 32, L = i % 8 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(x, oy + h); c.lineTo(x, oy + h - L); }
    c.stroke();

    const cands = [];
    for (const ch of ordered) for (const o of ch.objs) {
      const a = project(o.x0, o.y0, o.z, v, w, h), b = project(o.x1, o.y1, o.z, v, w, h);
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      const key = `${ch.li}:${o.id}:${o.x0.toFixed(3)}`;
      if (x0 < 6 || x1 > w - 6 || y0 < 16 || y1 > h - 24 || x1 - x0 < 14) { shownIds.delete(key); continue; }
      cands.push({ o, key, x0, x1, y0, y1, held: shownIds.has(key), score: o.weight + o.rank + ch.li * .3 });
    }
    cands.sort((a, b) => (b.held - a.held) || (b.score - a.score));
    const placed = [], max = wide ? 9 : 4, live = new Set(), perLabel = {};
    for (const q of cands) {
      if (placed.length >= max) break;
      if (!q.held && (perLabel[q.o.label] || 0) >= (wide ? 3 : 2)) continue;
      if (placed.some(r => q.x0 < r.x1 + 10 && q.x1 > r.x0 - 10 && q.y0 < r.y1 + 18 && q.y1 > r.y0 - 10)) continue;
      placed.push(q); live.add(q.key); perLabel[q.o.label] = (perLabel[q.o.label] || 0) + 1;
      if (!shownIds.has(q.key)) shownIds.set(q.key, clock);
    }
    for (const key of [...shownIds.keys()]) if (!live.has(key)) shownIds.delete(key);

    for (const q of placed) {
      const age = clock - shownIds.get(q.key), acquire = Math.min(1, age / 400), grow = 1 + (1 - acquire) * .6;
      const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, hw = (q.x1 - q.x0) / 2 * grow, hh = (q.y1 - q.y0) / 2 * grow;
      const X0 = ox + cx - hw, Y0 = oy + cy - hh, W = hw * 2, H = hh * 2, L = Math.min(16, W / 3, H / 3);
      const brackets = () => { c.beginPath(); for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const px = X0 + sx * W, py = Y0 + sy * H, dx = sx ? -1 : 1, dy = sy ? -1 : 1; c.moveTo(px, py + dy * L); c.lineTo(px, py); c.lineTo(px + dx * L, py); } c.stroke(); };
      // A paper under-stroke keeps every mark legible over dark ink and pale paper alike.
      c.strokeStyle = 'rgba(238,238,232,.85)'; c.lineWidth = 3; c.strokeRect(X0, Y0, W, H); c.lineWidth = 5; brackets();
      c.strokeStyle = 'rgba(20,24,20,.9)'; c.lineWidth = 1; c.strokeRect(X0, Y0, W, H); c.lineWidth = 2.2; brackets();
      c.lineWidth = 1; c.beginPath(); c.moveTo(ox + cx - 4, oy + cy); c.lineTo(ox + cx + 4, oy + cy); c.moveTo(ox + cx, oy + cy - 4); c.lineTo(ox + cx, oy + cy + 4); c.stroke();
      if (pulse > .5 && q.o.id % 3 === 0) { c.fillStyle = `rgba(40,80,55,${pulse * .14})`; c.fillRect(X0, Y0, W, H); }
      const tag = acquire < 1 ? `ACQ ${q.o.label}` : `${q.o.label} ${q.o.id}  ${(q.o.conf - Math.sin(clock / 700 + q.o.id) * .01).toFixed(2)}`;
      c.fillStyle = 'rgba(20,24,20,.92)'; c.fillRect(X0, Y0 - 15, c.measureText(tag).width + 10, 14);
      c.fillStyle = '#eeeee8'; c.fillText(tag, X0 + 5, Y0 - 5);
      if (wide) { c.fillStyle = 'rgba(20,24,20,.75)'; c.fillText(`${(cx / w).toFixed(3)} ${(cy / h).toFixed(3)}`, X0, Y0 + H + 12); }
    }
    c.restore();

    const tick = Math.floor(clock / 250);
    if (tick !== readTick) {
      readTick = tick;
      const deg = v.yaw * 180 / Math.PI;
      yawText.textContent = `X ${v.x.toFixed(2)}  YAW ${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
      trkText.textContent = `TRK ${placed.length}`;
      ptsText.textContent = `PTS ${totalPoints.toLocaleString('en-US')}`;
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  requestAnimationFrame(frame);
})();
