// Field: an endless landscape point cloud built from the shan shui studies. Strips of the
// paintings' mountains are laid down in a seeded, ever-changing order (some mirrored, their
// peaks slowly breathing), with trees sampled at full resolution passing in front. Depth is a
// compositional construction from the ink; it is not measured terrain or plant data.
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

  // Regions of the source that are not landscape, e.g. an inscription panel: "u0,v0,u1,v1;…" normalised.
  const SW = .8, SF = .14; // world width of one strip, and of the cross-fade at its edges
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  let bgs = [], pool = [], mist = null, fgs = [], ready = 0;

  function sample(image, crop, cols) {
    const [cu0, cv0, cu1, cv1] = crop, sw = image.naturalWidth * (cu1 - cu0), sh = image.naturalHeight * (cv1 - cv0);
    const rows = Math.round(cols * sh / sw), c = document.createElement('canvas'); c.width = cols; c.height = rows;
    const x2 = c.getContext('2d', { willReadFrequently: true });
    x2.fillStyle = '#eeeee8'; x2.fillRect(0, 0, cols, rows); // transparent margins read as paper
    x2.drawImage(image, image.naturalWidth * cu0, image.naturalHeight * cv0, sw, sh, 0, 0, cols, rows);
    const px = x2.getImageData(0, 0, cols, rows).data, N = cols * rows, lum = new Float32Array(N);
    for (let i = 0; i < N; i++) lum[i] = (px[i * 4] * .2126 + px[i * 4 + 1] * .7152 + px[i * 4 + 2] * .0722) / 255;
    return { px, lum, cols, rows, N };
  }
  function blur(lum, cols, rows, R) {
    const out = new Float32Array(lum.length), tmp = new Float32Array(lum.length);
    for (let y = 0; y < rows; y++) { let s = 0, n = 0; for (let x = -R; x < cols; x++) { if (x + R < cols) { s += lum[y * cols + x + R]; n++; } if (x - R - 1 >= 0) { s -= lum[y * cols + x - R - 1]; n--; } if (x >= 0) tmp[y * cols + x] = s / n; } }
    for (let x = 0; x < cols; x++) { let s = 0, n = 0; for (let y = -R; y < rows; y++) { if (y + R < rows) { s += tmp[(y + R) * cols + x]; n++; } if (y - R - 1 >= 0) { s -= tmp[(y - R - 1) * cols + x]; n--; } if (y >= 0) out[y * cols + x] = s / n; } }
    return out;
  }

  // Background: mountains from a painting, stored column by column so any strip is one contiguous range.
  function buildBackground(image, spec, si) {
    const { px, lum, cols, rows, N } = sample(image, spec.crop, spec.cols);
    const Wd = spec.height * cols / rows, stripU = SW / Wd;
    const bgl = blur(lum, cols, rows, 14), sorted = Float32Array.from(lum).sort(), dark = sorted[Math.floor(N * .02)], light = sorted[Math.floor(N * .98)];
    const pos = [], shade = [], color = [], colStart = new Int32Array(cols + 1), pale = [], cand = [];
    for (let x = 1; x < cols - 1; x++) {
      colStart[x] = pos.length / 3;
      for (let y = 1; y < rows - 1; y++) {
        const i = y * cols + x, u = x / (cols - 1), v = y / (rows - 1);
        if (spec.masks?.some(([u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1)) continue;
        if (spec.seals && px[i * 4] > px[i * 4 + 1] * 1.25 && px[i * 4] > px[i * 4 + 2] * 1.45) continue;
        const contrast = Math.max(0, bgl[i] - lum[i]);
        const tone = spec.contrastOnly ? Math.min(1, contrast * 6) : Math.min(1, Math.max(0, (light - lum[i]) / (light - dark)));
        const ink = Math.min(1, Math.pow(tone, 2) * 1.05 + contrast * 2.5);
        if (ink < .16 || (v < .12 && ink < .3)) { if (si === 0 && v > .3 && (x * 7 + y * 13) % 16 === 0) pale.push([u, v]); continue; }
        let mn = 1, mx = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = lum[i + dy * cols + dx]; if (l < mn) mn = l; if (l > mx) mx = l; }
        const foliage = Math.min(1, Math.max(0, (mx - mn) / (light - dark) * 3 - .2)) * Math.min(1, tone * 1.6);
        const y3 = -1 + (1 - v) * spec.height, z = (v - .55) * .7 + ink * .32 - (1 - ink) * .25 + foliage * .1 - .25;
        pos.push(u, y3, z); shade.push(ink, foliage, u, v);
        color.push(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, 0);
        const sc = ink * (.4 + foliage); if (sc > .35 && (x * 31 + y * 17) % 7 === 0) cand.push({ u, y: y3, z, s: sc });
      }
    }
    colStart[cols - 1] = colStart[cols] = pos.length / 3;
    cand.sort((a, b) => b.s - a.s);
    const feats = [];
    for (const q of cand) { if (feats.every(f => Math.abs(f.u - q.u) * Wd > .05 || Math.abs(f.y - q.y) > .06)) feats.push({ ...q, size: hash(feats.length + 3 + si * 50) }); if (feats.length > 500) break; }
    if (si === 0) {
      const m = { pos: [], shade: [], color: [] };
      for (let k = 0; k < pale.length; k++) {
        const [u, v] = pale[k], seed = (k * 9301 + 49297) % 233280 / 233280;
        m.pos.push((u - .5) * 6, -1 + (1 - v) * spec.height, (v - .55) * .7 - .3 + seed * .25);
        m.shade.push(.12 + seed * .1, 0, .015 + seed * .035, seed * 6.283);
        m.color.push(.42, .48, .47, 1);
      }
      mist = { buf: upload(m.pos, m.shade, m.color), count: m.pos.length / 3 };
    }
    bgs[si] = { buf: upload(pos, shade, color), count: pos.length / 3, colStart, cols, feats, Wd, stripU };
    for (let a = 0; a + stripU <= 1.0001; a += stripU * .5) pool.push({ si, a });
    done();
  }

  // Foreground: trees sampled at full resolution. Ink edges stay dark; the body of trunks, rocks
  // and foliage is filled with shaded points in its own colour, lighter parts standing forward.
  function buildForeground(image, spec, fi) {
    const { px, lum, cols, rows } = sample(image, spec.crop, spec.cols), bgl = blur(lum, cols, rows, 9);
    const pos = [], shade = [], color = [], cand = [], H = spec.height, W = H * cols / rows;
    let r = fi * 977 + 13; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x, cu = x / (cols - 1), cv = y / (rows - 1);
      if (spec.skip?.(cu, cv)) continue;
      const contrast = bgl[i] - lum[i], ink = Math.min(1, Math.max(0, (contrast - .045) * 7));
      const [lo, hi] = spec.fill, fill = lum[i] > lo && lum[i] < hi ? Math.min(1, (lum[i] - lo) / .08, (hi - lum[i]) / .08) : 0;
      const edge = Math.min(1, cu / .1, (1 - cu) / .1, cv / .18);
      const lx = (cu - .5) * W, ly = -1.02 + (1 - cv) * H;
      if (ink >= .12) {
        const z = spec.z + ink * .03;
        pos.push(lx, ly, z); shade.push(ink, edge, cu, cv); color.push(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, 2);
        if (ink > .55 && (x * 13 + y * 7) % 5 === 0) cand.push({ lx, y: ly, z, s: ink });
      } else if (fill > 0 && rnd() < .6 * fill) {
        const relief = Math.max(-.15, Math.min(.15, lum[i] - bgl[i])); // brighter than its surroundings: nearer
        pos.push(lx, ly, spec.z + relief * .5); shade.push(Math.max(0, .5 - lum[i]) * .6 + .08, edge, cu, cv);
        color.push(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, 3);
      }
    }
    cand.sort((a, b) => b.s - a.s);
    const feats = [];
    for (const q of cand) { if (feats.every(f => Math.abs(f.lx - q.lx) > .05 || Math.abs(f.y - q.y) > .05)) feats.push({ ...q, size: hash(feats.length + 11 + fi * 40) }); if (feats.length > 160) break; }
    fgs[fi] = { buf: upload(pos, shade, color), count: pos.length / 3, feats, width: W, tint: spec.tint };
    done();
  }
  const BACKGROUND = [
    // Peaks, pines and mist banks of the mountain field.
    { src: 'assets/shanshui-mountain-field-v4.png', crop: [.08, .03, .92, .6], cols: 900, height: 2.3 },
    // The tall cliffs above the player, read by local contrast against their dark ground.
    { src: 'assets/shanshui-open-ink-v3.png', crop: [.3, .02, 1, .62], cols: 760, height: 2.3, contrastOnly: true },
    // Summer Mountains, without its inscription panel and seals.
    { src: 'assets/qu-ding-summer-mountains.jpg', crop: [0, 0, 1, 1], cols: 1400, height: 2.2, masks: [[.7, 0, 1, .38]], seals: true },
  ];
  const playerZone = (u, v) => u > .44 && u < .8 && v > .55 && v < .82; // the seated player and his guqin, in crop coordinates
  const FOREGROUND = [
    // The pine above the stream, without the player.
    { src: 'assets/shanshui-open-ink-v3.png', crop: [0, .4, .6, .985], cols: 560, height: 1.25, z: .9, tint: .2, fill: [.5, .8], skip: (u, v) => (u > .66 && v < .5) || playerZone(u, v), weight: 1 },
    // The same pine with the player: a rare passage.
    { src: 'assets/shanshui-open-ink-v3.png', crop: [0, .4, .6, .985], cols: 560, height: 1.25, z: .9, tint: .2, fill: [.5, .8], skip: (u, v) => u > .66 && v < .5, rare: true },
  ];

  // ---- WebGL ----
  const vs = `attribute vec3 aPos;attribute vec4 aShade;attribute vec4 aColor;
  uniform float uPan,uYaw,uPitch,uScale,uAspect,uDpr,uPulse,uLift,uTime,uSpan,uSize,uMode,uX,uA,uMir,uWU,uStretch,uS,uF,uEl;
  varying vec4 vShade;varying vec4 vColor;varying float vDepth;varying float vFade;
  void main(){vec3 p=aPos;vFade=1.;
  if(uMode<.5){float lu=uMir>.5?(uA+uS-aPos.x):(aPos.x-uA);vFade=smoothstep(-uF,uF,lu)*smoothstep(-uF,uF,uS-lu);
    p.x=uX+lu*uWU;p.y=-1.+(p.y+1.)*uStretch;
    float drift=(1.-aShade.x)*(1.-aShade.y);p.x+=sin(uTime*.45+aPos.y*14.+aPos.x*9.)*.006*drift;p.y+=cos(uTime*.38+aPos.x*33.)*.004*drift;}
  else if(uMode<1.5){p.x=mod(p.x+uTime*aShade.z-uPan+uSpan,2.*uSpan)-uSpan+uPan;p.y+=sin(p.x*2.3+aShade.w+uTime*.25)*.035;p.z+=sin(uTime*.3+aShade.w)*.03;}
  else{p.x=uX+(uMir>.5?-p.x:p.x)*uEl;p.y=-1.02+(p.y+1.02)*uEl;}
  p.x-=uPan;float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);
  p.x+=sin(aPos.y*37.+uPulse*9.)*uPulse*.008*aShade.y;float f=3.2/(3.2-p.z);gl_Position=vec4(p.x*f*uScale/uAspect,p.y*f*uScale+uLift,0.,1.);
  float size=uMode<.5?(.7+aShade.x*1.05)*(1.-aShade.y*.2):uMode<1.5?3.2+aShade.z*40.:.95+aShade.x*.7;
  gl_PointSize=uDpr*uSize*size*f;vShade=aShade;vColor=aColor;vDepth=p.z;}`;
  const fs = `precision highp float;varying vec4 vShade;varying vec4 vColor;varying float vDepth;varying float vFade;uniform float uMode,uTint;
  void main(){float ink=vShade.x;float near=clamp(.8+vDepth*.4,.45,1.);
  float d=distance(gl_PointCoord,vec2(.5));
  vec3 src=vColor.rgb;float g=dot(src,vec3(.3,.59,.11));vec3 wash=clamp(mix(vec3(g),src,3.)*1.45,0.,1.);
  if(uMode>1.5){if(d>.5)discard;if(vColor.w>2.5){gl_FragColor=vec4(src*.82,(.3+ink*.6)*smoothstep(.5,.3,d)*vShade.y);return;}vec3 c=mix(vec3(.05,.07,.06),src*.75,uTint*(1.-ink*.5));gl_FragColor=vec4(c,(.5+ink*.5)*smoothstep(.5,.35,d)*vShade.y);return;}
  if(uMode>.5){vec2 q=(gl_PointCoord-.5)*vec2(1.,4.);float e=length(q);if(e>.5)discard;gl_FragColor=vec4(vColor.rgb,(.5-e)*.55);return;}
  if(d>.5)discard;
  vec3 ink3=mix(vec3(.5,.53,.47),vec3(.06,.09,.07),smoothstep(.1,.7,ink));
  vec3 tree=vec3(.13,.32,.17);ink3=mix(ink3,tree,smoothstep(.1,.5,vShade.y)*.9);
  vec3 col=mix(ink3,wash,(.1+(1.-ink)*.25)*(1.-vShade.y*.7));
  float a=(.2+ink*.7+vShade.y*.15)*near;
  gl_FragColor=vec4(col,a*vFade);}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
  const u = Object.fromEntries(['Pan', 'Yaw', 'Pitch', 'Scale', 'Aspect', 'Dpr', 'Pulse', 'Lift', 'Time', 'Span', 'Size', 'Mode', 'X', 'A', 'Mir', 'WU', 'Stretch', 'Tint', 'S', 'F', 'El'].map(n => [n, gl.getUniformLocation(prog, 'u' + n)]));
  const attrs = ['aPos', 'aShade', 'aColor'].map(n => gl.getAttribLocation(prog, n));
  attrs.forEach(a => gl.enableVertexAttribArray(a));
  function upload(pos, shade, color) {
    const bufs = [pos, shade, color].map(d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b; });
    return bufs;
  }
  function bind(bufs) { bufs.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(attrs[i], i ? 4 : 3, gl.FLOAT, false, 0, 0); }); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
  function done() {
    ready++;
    if (ready === BACKGROUND.length + FOREGROUND.length) {
      stage.prepend(canvas); stage.classList.add('live');
      document.querySelector('#readout-points').textContent = `PTS ${([...bgs, ...fgs].reduce((n, f) => n + f.count, 0) + mist.count).toLocaleString('en-US')}`;
    }
  }

  // ---- The endless sequence ----
  // Strip k of the world shows strip id(k) of the scroll, sometimes mirrored, its peaks breathing slowly.
  const stripOf = k => { let id = Math.floor(hash(k) * pool.length); if (id === Math.floor(hash(k - 1) * pool.length)) id = (id + 1) % pool.length; return { ...pool[id], mir: hash(k + .5) < .5 }; };
  const stretchOf = (k, t) => .9 + hash(k + .3) * .2 + Math.sin(t * .09 + k * 1.7) * .05;
  const common = FOREGROUND.map((f, i) => [i, f.weight || 0]).filter(([, w]) => w), total = common.reduce((n, [, w]) => n + w, 0);
  const rareAt = k => hash(k * 2.9 + 5) < .1;
  const foregroundAt = k => {
    if (hash(k * 1.7 + 9) >= .45) return null;
    let e = FOREGROUND.findIndex(f => f.rare);
    let clear = rareAt(k); for (let j = 1; j <= 14 && clear; j++) if (rareAt(k - j)) clear = false;
    if (!clear) { let t = hash(k + .7) * total; e = common.find(([, w]) => (t -= w) < 0)[0]; }
    return { e, mir: hash(k + 2.1) < .5, at: .25 + hash(k + 3.3) * .5, scale: .8 + hash(k + 4.4) * .35 };
  };

  // ---- Motion ----
  // ?t=<ms> starts at a given moment.
  let clock = Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0), last = 0, pulse = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  window.addEventListener('signal-burst', () => { pulse = 1; feed.scrollTop = feed.scrollHeight; });
  feed.scrollTop = feed.scrollHeight;

  const SPEED = .045; // world units per second
  function view() {
    return {
      pan: clock / 1000 * SPEED + pointer.sx * .15,
      yaw: Math.sin(clock / 9500) * .2 + pointer.sx * .08, // the slight turn in and out
      pitch: .08 + Math.sin(clock / 13000) * .06 + pointer.sy * .05,
      scale: .78 * (1 + Math.sin(clock / 17000) * .05), lift: .02,
    };
  }
  function project(x, y, z, v, w, h) {
    const x0 = x - v.pan, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    let rx = x0 * cy + z * sy, rz = -x0 * sy + z * cy, ry = y;
    const y2 = ry * cp - rz * sp; rz = ry * sp + rz * cp; ry = y2;
    const f = 3.2 / (3.2 - rz);
    return [(rx * f * v.scale / (w / h) * .5 + .5) * w, (.5 - (ry * f * v.scale + v.lift) * .5) * h];
  }

  const yawText = document.querySelector('#readout-yaw'), trkText = document.querySelector('#readout-tracks');
  let readTick = -1;

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!paused && !document.hidden) { clock += dt; pulse = Math.max(0, pulse - dt / 900); }
    pointer.sx += (pointer.x - pointer.sx) * .05; pointer.sy += (pointer.y - pointer.sy) * .05;
    if (ready < BACKGROUND.length + FOREGROUND.length) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const v = view(), time = clock / 1000;
    gl.uniform1f(u.Pan, v.pan); gl.uniform1f(u.Yaw, v.yaw); gl.uniform1f(u.Pitch, v.pitch); gl.uniform1f(u.Scale, v.scale); gl.uniform1f(u.Aspect, w / h); gl.uniform1f(u.Dpr, dpr); gl.uniform1f(u.Pulse, pulse); gl.uniform1f(u.Lift, v.lift); gl.uniform1f(u.Time, time); gl.uniform1f(u.Span, 3); gl.uniform1f(u.Size, Math.max(1, h / 700));
    const half = (w / h) / v.scale * 1.6 + 1, k0 = Math.floor((v.pan - half) / SW), k1 = Math.floor((v.pan + half) / SW);
    const visible = [];
    // Scroll strips.
    gl.uniform1f(u.Mode, 0);
    for (let k = k0; k <= k1; k++) {
      const s = stripOf(k), bg = bgs[s.si], F = SF / bg.Wd, stretch = stretchOf(k, time);
      const c0 = Math.max(1, Math.floor((s.a - F) * (bg.cols - 1))), c1 = Math.min(bg.cols, Math.ceil((s.a + bg.stripU + F) * (bg.cols - 1)) + 1);
      bind(bg.buf);
      gl.uniform1f(u.X, k * SW); gl.uniform1f(u.A, s.a); gl.uniform1f(u.Mir, s.mir ? 1 : 0); gl.uniform1f(u.Stretch, stretch); gl.uniform1f(u.WU, bg.Wd); gl.uniform1f(u.S, bg.stripU); gl.uniform1f(u.F, F);
      const first = bg.colStart[c0], count = bg.colStart[c1] - first; if (count > 0) gl.drawArrays(gl.POINTS, first, count);
      for (let i = 0; i < bg.feats.length; i++) { const q = bg.feats[i], lu = s.mir ? s.a + bg.stripU - q.u : q.u - s.a; if (lu < F || lu > bg.stripU - F) continue; visible.push({ key: `b${k}:${i}`, x: k * SW + lu * bg.Wd, y: -1 + (q.y + 1) * stretch, z: q.z, size: q.size }); }
    }
    // Mist.
    gl.uniform1f(u.Mode, 1); bind(mist.buf); gl.drawArrays(gl.POINTS, 0, mist.count);
    // Foreground trees.
    gl.uniform1f(u.Mode, 2);
    for (let k = k0; k <= k1; k++) {
      const fgAt = foregroundAt(k); if (!fgAt) continue;
      const el = fgs[fgAt.e], X = k * SW + fgAt.at * SW;
      gl.uniform1f(u.X, X); gl.uniform1f(u.Mir, fgAt.mir ? 1 : 0); gl.uniform1f(u.Tint, el.tint); gl.uniform1f(u.El, fgAt.scale); bind(el.buf); gl.drawArrays(gl.POINTS, 0, el.count);
      el.feats.forEach((q, i) => visible.push({ key: `f${k}:${i}`, x: X + (fgAt.mir ? -q.lx : q.lx) * fgAt.scale, y: -1.02 + (q.y + 1.02) * fgAt.scale, z: q.z, size: q.size, fg: true }));
    }
    drawTracking(v, w, h, visible);
  }

  // ---- Tracking ----
  // As in the reference: hairline boxes of many sizes cluster on the subject in view, with one
  // large box around it. Boxes ride with their features, then vanish and new ones appear.
  const boxes = [];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function drawTracking(v, w, h, visible) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    c.save(); c.beginPath(); c.rect(ox, oy, w, h); c.clip();
    c.font = '8px "Courier New",monospace';
    c.strokeStyle = 'rgba(37,42,36,.25)'; c.lineWidth = .7; c.beginPath();
    for (let i = 1; i < 32; i++) { const x = ox + w * i / 32, L = i % 8 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(x, oy + h); c.lineTo(x, oy + h - L); }
    c.stroke();

    const onScreen = new Map();
    for (const q of visible) { const [x, y] = project(q.x, q.y, q.z, v, w, h); if (x > 0 && x < w && y > 0 && y < h) onScreen.set(q.key, { ...q, sx: x, sy: y }); }
    // The subject: the foreground tree nearest the centre, or else the densest stretch around the centre.
    const fgPts = [...onScreen.values()].filter(q => q.fg);
    const groups = {}; for (const q of fgPts) (groups[q.key.split(':')[0]] ||= []).push(q);
    let subject = Object.values(groups).sort((a, b) => Math.abs(a[0].sx - w / 2) - Math.abs(b[0].sx - w / 2))[0];
    if (!subject || subject.length < 6) subject = [...onScreen.values()].filter(q => Math.abs(q.sx - w / 2) < w * .22 && q.sy > h * .15 && q.sy < h * .85);
    const pool = subject.length ? subject : [...onScreen.values()];

    for (let i = boxes.length - 1; i >= 0; i--) if (clock - boxes[i].born > boxes[i].life || !onScreen.has(boxes[i].key)) boxes.splice(i, 1);
    const want = wide ? 16 : 7;
    for (let n = 0; boxes.length < want && pool.length && n < 3; n++) {
      if (rand() > .35) break; // appear a few at a time
      const q = rand() < .8 ? pool[Math.floor(rand() * pool.length)] : [...onScreen.values()][Math.floor(rand() * onScreen.size)];
      if (!q) break;
      const W = 22 + Math.pow(rand(), 1.6) * 150, H = W * (.55 + rand() * .9);
      boxes.push({ key: q.key, W, H, ax: rand(), ay: rand(), born: clock, life: 500 + rand() * 2600, tag: rand() < .3 ? (.6 + rand() * .39).toFixed(2) : null });
    }
    const line = (x, y, W, H) => {
      c.strokeStyle = 'rgba(238,238,232,.8)'; c.lineWidth = 2.2; c.strokeRect(x, y, W, H);
      c.strokeStyle = 'rgba(20,24,20,.85)'; c.lineWidth = .8; c.strokeRect(x, y, W, H);
    };
    for (const b of boxes) {
      const q = onScreen.get(b.key), X0 = ox + q.sx - b.W * b.ax, Y0 = oy + q.sy - b.H * b.ay;
      line(X0, Y0, b.W, b.H);
      c.fillStyle = 'rgba(20,24,20,.9)'; c.fillRect(ox + q.sx - 1.5, oy + q.sy - 1.5, 3, 3);
      if (b.tag && wide) { c.fillStyle = 'rgba(20,24,20,.85)'; c.fillText(b.tag, X0 + 2, Y0 - 3); }
    }
    // One large box around the subject.
    if (subject.length > 5) {
      const xs = subject.map(q => q.sx), ys = subject.map(q => q.sy);
      const X0 = ox + Math.max(4, Math.min(...xs) - 14), Y0 = oy + Math.max(4, Math.min(...ys) - 14), X1 = ox + Math.min(w - 4, Math.max(...xs) + 14), Y1 = oy + Math.min(h - 4, Math.max(...ys) + 14);
      line(X0, Y0, X1 - X0, Y1 - Y0);
      if (wide) { c.fillStyle = 'rgba(20,24,20,.85)'; c.fillText(`SUBJ ${String(subject.length).padStart(3, '0')}  ${((X0 + X1) / 2 / w).toFixed(3)} ${((Y0 + Y1) / 2 / h).toFixed(3)}`, X0 + 2, Y0 - 3); }
    }
    const shown = boxes.length;
    c.restore();

    const tick = Math.floor(clock / 250);
    if (tick !== readTick) {
      readTick = tick;
      const deg = v.yaw * 180 / Math.PI;
      yawText.textContent = `X ${v.pan.toFixed(2)}  YAW ${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
      trkText.textContent = `TRK ${shown}`;
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  BACKGROUND.forEach((spec, si) => { const im = new Image(); im.onload = () => buildBackground(im, spec, si); im.src = spec.src; });
  FOREGROUND.forEach((spec, fi) => { const im = new Image(); im.onload = () => buildForeground(im, spec, fi); im.src = spec.src; });
  requestAnimationFrame(frame);
})();
