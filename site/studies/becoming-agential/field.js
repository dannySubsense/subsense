// Field: the painting as a turning point cloud with computer-vision tracking marks.
// Depth is a compositional construction from the painting (foreground low, peaks far,
// mass inflated from its silhouette); it is not measured terrain or plant data.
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

  // ---- Build the volume from the painting ----
  const COLS = 190;
  let aspect = 1, cloud = null, anchorSets = [], samples = [];
  function build() {
    const rows = Math.round(COLS * img.naturalHeight / img.naturalWidth);
    aspect = img.naturalWidth / img.naturalHeight;
    const c = document.createElement('canvas'); c.width = COLS; c.height = rows;
    const x2 = c.getContext('2d', { willReadFrequently: true });
    x2.drawImage(img, 0, 0, COLS, rows);
    const px = x2.getImageData(0, 0, COLS, rows).data;
    const N = COLS * rows, alpha = new Float32Array(N), lum = new Float32Array(N);
    for (let i = 0; i < N; i++) { alpha[i] = px[i * 4 + 3] / 255; lum[i] = (px[i * 4] * .2126 + px[i * 4 + 1] * .7152 + px[i * 4 + 2] * .0722) / 255; }
    // Chamfer distance from the silhouette edge gives each region its thickness.
    const dist = new Float32Array(N), BIG = 1e6;
    for (let i = 0; i < N; i++) dist[i] = alpha[i] > .3 ? BIG : 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) { const i = y * COLS + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - COLS] + 1); if (x && y) d = Math.min(d, dist[i - COLS - 1] + 1.414); if (y && x < COLS - 1) d = Math.min(d, dist[i - COLS + 1] + 1.414); dist[i] = d; }
    for (let y = rows - 1; y >= 0; y--) for (let x = COLS - 1; x >= 0; x--) { const i = y * COLS + x; if (!dist[i]) continue; let d = dist[i]; if (x < COLS - 1) d = Math.min(d, dist[i + 1] + 1); if (y < rows - 1) d = Math.min(d, dist[i + COLS] + 1); if (x < COLS - 1 && y < rows - 1) d = Math.min(d, dist[i + COLS + 1] + 1.414); if (x && y < rows - 1) d = Math.min(d, dist[i + COLS - 1] + 1.414); dist[i] = d; }
    let dmax = 1; for (let i = 0; i < N; i++) if (dist[i] < BIG && dist[i] > dmax) dmax = dist[i];

    const pos = [], shade = [], lines = [], front = new Int32Array(N).fill(-1);
    const world = (x, y) => [(x / (COLS - 1) - .5) * 2 * aspect, (.5 - y / (rows - 1)) * 2];
    for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x; if (alpha[i] <= .3) continue;
      const l = lum[i], v = y / (rows - 1);
      const edge = Math.min(1, Math.abs(l - lum[Math.min(N - 1, i + 1)]) * 3 + Math.abs(l - lum[Math.min(N - 1, i + COLS)]) * 3);
      // Shanshui distance: the lower ground sits forward, the high peaks recede.
      const base = (v - .45) * .38 + (.5 - l) * .12;
      // Thick enough to hold a full turn: the sides and back read as mass, not a sheet.
      const thick = Math.pow(dist[i] / dmax, .5) * .78 * (0.65 + (1 - l) * .5);
      const [wx, wy] = world(x, y);
      front[i] = pos.length / 3;
      pos.push(wx, wy, base + thick); shade.push(l, edge, alpha[i], 1);
      pos.push(wx, wy, base - thick); shade.push(l, edge, alpha[i], 0);
      // Interior strata and silhouette walls keep the side view readable.
      if (thick > .1 && (x * 7 + y * 3) % 5 === 0) { const k = ((x * 13 + y * 7) % 9) / 8 * 2 - 1; pos.push(wx, wy, base + thick * k); shade.push(l, edge, alpha[i], .5); }
      if (dist[i] <= 2.5) for (let k = -2; k <= 2; k++) { pos.push(wx, wy, base + thick * k / 2.5); shade.push(l, edge, alpha[i], .5); }
    }
    // Scan strips along every third row of the front surface.
    for (let y = 0; y < rows; y += 3) for (let x = 1; x < COLS; x++) { const a = front[y * COLS + x - 1], b = front[y * COLS + x]; if (a >= 0 && b >= 0) lines.push(a, b); }
    // Centre the volume so it turns about its own mass.
    let cx = 0, cz = 0; const n = pos.length / 3; for (let k = 0; k < n; k++) { cx += pos[k * 3]; cz += pos[k * 3 + 2]; } cx /= n; cz /= n;
    for (let k = 0; k < n; k++) { pos[k * 3] -= cx; pos[k * 3 + 2] -= cz; }
    const at = f => [pos[f * 3], pos[f * 3 + 1], pos[f * 3 + 2]];

    // Tracking anchors: strong ink edges, spread across the image. Three sets alternate as it turns.
    const candidates = [];
    for (let y = 4; y < rows - 4; y += 2) for (let x = 4; x < COLS - 4; x += 2) { const i = y * COLS + x, f = front[i]; if (f < 0) continue; const s = shade[f * 4 + 1] * (1 - lum[i]); if (s > .2) candidates.push({ f, s }); }
    candidates.sort((a, b) => b.s - a.s);
    anchorSets = [0, 1, 2].map(set => {
      const chosen = [];
      for (let k = set; k < candidates.length; k += 3) {
        const p = at(candidates[k].f);
        if (chosen.every(a => Math.hypot(a.p[0] - p[0], a.p[1] - p[1]) > .34)) chosen.push({ p, score: candidates[k].s, id: set * 7 + chosen.length + 1 });
        if (chosen.length === 7) break;
      }
      return chosen;
    });
    // A wider sample of surface points carries the fine tracking web.
    samples = [];
    for (let k = 0; k < candidates.length; k += Math.max(1, Math.floor(candidates.length / 700))) samples.push({ p: at(candidates[k].f), u: candidates[k].f });
    cloud = { pos: new Float32Array(pos), shade: new Float32Array(shade), lines: new Uint32Array(lines), count: n };
    document.querySelector('#readout-points').textContent = `PTS ${n.toLocaleString('en-US')}`;
    upload();
  }

  // ---- WebGL ----
  const uintIndex = gl.getExtension('OES_element_index_uint');
  const vs = `attribute vec3 aPos;attribute vec4 aShade;uniform float uYaw,uPitch,uScale,uAspect,uDpr,uPulse,uLift;varying vec4 vShade;varying float vDepth;
  void main(){float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);vec3 p=aPos;p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);
  p.x+=sin(aPos.y*31.+uPulse*9.)*uPulse*.012*aShade.y;float f=3.4/(3.4-p.z);gl_Position=vec4(p.x*f*uScale/uAspect,p.y*f*uScale+uLift,-p.z*.2,1.);
  gl_PointSize=uDpr*(1.15+(1.-aShade.x)*2.3+aShade.y*.9)*f;vShade=aShade;vDepth=p.z;}`;
  const fs = `precision mediump float;varying vec4 vShade;varying float vDepth;uniform float uLines,uLineAlpha;
  void main(){float ink=1.-vShade.x;float near=clamp(.75+vDepth*.45,.45,1.);
  if(uLines>.5){gl_FragColor=vec4(.13,.2,.16,uLineAlpha*near*vShade.z);return;}
  if(distance(gl_PointCoord,vec2(.5))>.5)discard;
  vec3 col=mix(vec3(.42,.45,.4),vec3(.07,.1,.08),smoothstep(.1,.6,ink));col=mix(col,vec3(.14,.3,.22),vShade.y*.3);
  float a=vShade.z*(.32+ink*.9)*near*(vShade.w>.9?1.:vShade.w>.4?.42:.6);gl_FragColor=vec4(col,a);}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = name => gl.getUniformLocation(prog, name);
  const u = { yaw: U('uYaw'), pitch: U('uPitch'), scale: U('uScale'), aspect: U('uAspect'), dpr: U('uDpr'), pulse: U('uPulse'), lines: U('uLines'), lineAlpha: U('uLineAlpha'), lift: U('uLift') };
  const posBuf = gl.createBuffer(), shadeBuf = gl.createBuffer(), lineBuf = gl.createBuffer();
  function upload() {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.pos, gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, shadeBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.shade, gl.STATIC_DRAW);
    const aShade = gl.getAttribLocation(prog, 'aShade'); gl.enableVertexAttribArray(aShade); gl.vertexAttribPointer(aShade, 4, gl.FLOAT, false, 0, 0);
    if (uintIndex) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cloud.lines, gl.STATIC_DRAW); }
    stage.prepend(canvas); stage.classList.add('live');
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);

  // ---- Motion state ----
  // ?t=<ms> starts the turn at a given moment, for reviewing particular angles.
  let clock = Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0), last = 0, pulse = 0, serial = 0, lockUntil = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  window.addEventListener('signal-burst', e => { pulse = 1; serial = e.detail.serial; lockUntil = clock + 650; feed.scrollTop = feed.scrollHeight; });
  feed.scrollTop = feed.scrollHeight;

  const TURN = 72000;   // one full revolution
  const PHASE = TURN / 4; // tracking emphasis changes every quarter turn
  // Camera: full turn, slow rise and fall, breathing zoom. Pointer nudges the view.
  const view = () => ({
    yaw: clock / TURN * Math.PI * 2 + pointer.sx * .3,
    pitch: .12 + Math.sin(clock / 41000) * .15 + pointer.sy * .08,
    zoom: 1 + Math.sin(clock / 23000) * .07,
  });
  const phaseOf = () => Math.floor(clock / PHASE) % 3; // 0 balanced, 1 dense, 2 quiet
  function project(p, v, w, h, scale, lift) {
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    let x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1];
    const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
    const f = 3.4 / (3.4 - z);
    return { x: (x * f * scale / (w / h) * .5 + .5) * w, y: (.5 - (y * f * scale + lift) * .5) * h, z };
  }

  const vocabulary = ['REORIENTING AGENCY', 'RESPONSE / ANTICIPATION', 'MULTISPECIES ECOLOGIES', 'PLANT / HUMAN / PROSTHETIC ACTOR', 'MOVEMENT / SOUND', 'CONDITIONS OF ENCOUNTER'];
  const trackRows = document.querySelector('#track-rows');
  const yawText = document.querySelector('#readout-yaw'), trkText = document.querySelector('#readout-tracks'), lockText = document.querySelector('#lock-state');
  let tableTick = -1;

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!paused && !document.hidden) { clock += dt; pulse = Math.max(0, pulse - dt / 900); }
    pointer.sx += (pointer.x - pointer.sx) * .06; pointer.sy += (pointer.y - pointer.sy) * .06;
    if (!cloud) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const v = view(), phase = phaseOf();
    const scale = Math.min(.82, .74 * (w / h) / aspect) * v.zoom, lift = .06;
    gl.uniform1f(u.yaw, v.yaw); gl.uniform1f(u.pitch, v.pitch); gl.uniform1f(u.scale, scale); gl.uniform1f(u.aspect, w / h); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.pulse, pulse); gl.uniform1f(u.lift, lift);
    if (uintIndex) { gl.uniform1f(u.lines, 1); gl.uniform1f(u.lineAlpha, phase === 2 ? .4 : .2); gl.drawElements(gl.LINES, cloud.lines.length, gl.UNSIGNED_INT, 0); }
    gl.uniform1f(u.lines, 0); gl.drawArrays(gl.POINTS, 0, cloud.count);
    drawTracking(v, w, h, scale, lift, phase);
  }

  function drawTracking(v, w, h, scale, lift, phase) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    const dense = phase === 1, quiet = phase === 2;
    c.save(); c.beginPath(); c.rect(ox, oy, w, h); c.clip();
    c.lineWidth = .7; c.font = '9px "Courier New",monospace';

    // Stage registration: centre cross and edge ticks.
    c.strokeStyle = 'rgba(37,42,36,.28)'; c.beginPath();
    c.moveTo(ox + w / 2 - 9, oy + h / 2); c.lineTo(ox + w / 2 + 9, oy + h / 2); c.moveTo(ox + w / 2, oy + h / 2 - 9); c.lineTo(ox + w / 2, oy + h / 2 + 9);
    for (let i = 1; i < 24; i++) { const x = ox + w * i / 24, y = oy + h * i / 24, L = i % 6 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(ox, y); c.lineTo(ox + L, y); }
    c.stroke();

    // Project the fine sample set once per frame.
    const pts = [];
    for (const s of samples) { const p = project(s.p, v, w, h, scale, lift); if (p.x > 8 && p.x < w - 8 && p.y > 20 && p.y < h - 26) pts.push({ x: ox + p.x, y: oy + p.y, z: p.z }); }
    const step = Math.floor(clock / 140), len = pts.length || 1;

    // Connection web, rebuilt quickly between nearby samples.
    if (!quiet) {
      c.beginPath();
      for (let i = 0; i < pts.length; i += wide ? 2 : 4) { const p = pts[i], q = pts[(i + 1 + (step + i) % 9) % len]; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d > 10 && d < (dense ? 150 : 110)) { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); } }
      c.strokeStyle = `rgba(37,64,47,${dense ? .26 : .16})`; c.lineWidth = .5; c.stroke(); c.lineWidth = .7;
    }

    // Block cells: grid-snapped detections that flicker on and off, more on each signal burst.
    const cell = wide ? 22 : 16, blocks = (dense ? 22 : quiet ? 5 : 12) + Math.round(pulse * 14), bstep = Math.floor(clock / 380);
    for (let k = 0; k < blocks && pts.length; k++) {
      const p = pts[(k * 97 + bstep * 31) % len], gx = Math.floor(p.x / cell) * cell, gy = Math.floor(p.y / cell) * cell, span = 1 + (k + bstep) % 3;
      c.fillStyle = `rgba(37,42,36,${.05 + ((k + bstep) % 4) * .03})`; c.fillRect(gx, gy, cell * span, cell);
      c.strokeStyle = 'rgba(37,42,36,.45)'; c.strokeRect(gx + .5, gy + .5, cell * span - 1, cell - 1);
      if (k % 4 === 0) { c.beginPath(); for (let j = 3; j < cell * span; j += 4) { c.moveTo(gx + j, gy + 2); c.lineTo(gx + j - 3, gy + cell - 2); } c.strokeStyle = 'rgba(37,42,36,.25)'; c.stroke(); }
    }

    // Micro trackers with jitter and sparse coordinate labels.
    const micro = wide ? (dense ? 150 : quiet ? 40 : 90) : (dense ? 60 : 30);
    for (let i = 0, n = 0; i < pts.length && n < micro; i += Math.max(1, Math.floor(pts.length / micro)), n++) {
      const p = pts[i], j = Math.sin(clock * .009 + i) * .8, s = 2 + (i % 4);
      c.strokeStyle = 'rgba(37,42,36,.5)'; c.strokeRect(p.x - s + j, p.y - s - j, s * 2, s * 2);
      c.fillStyle = 'rgba(37,42,36,.8)'; c.fillRect(p.x - .6, p.y - .6, 1.3, 1.3);
      if (wide && n % 7 === 0) { c.fillStyle = 'rgba(37,42,36,.55)'; c.fillText(`${((p.x - ox) / w).toFixed(2)} / ${((p.y - oy) / h).toFixed(2)}`, p.x + 6, p.y - 4); }
    }

    // Registration frames: hold, stretch, subdivide, reassemble. Words are the project's vocabulary.
    const groups = wide ? (dense ? 9 : quiet ? 3 : 6) : 3;
    const cycle = clock / 5100, epoch = Math.floor(cycle), raw = Math.min(1, (cycle % 1) * 4), ease = raw * raw * (3 - 2 * raw);
    // Spread anchors so frames do not pile onto the densest ink.
    const spread = [];
    for (let i = (epoch * 37) % len, n = 0; n < len && spread.length < groups; n++, i = (i + 53) % len) { const p = pts[i]; if (spread.every(q => Math.hypot(q.x - p.x, q.y - p.y) > (wide ? 150 : 90))) spread.push(p); }
    for (let k = 0; k < spread.length; k++) {
      const anchor = spread[k];
      const shape = e => { const seed = (k * 17 + e * 11) % 29; return { x: anchor.x + (seed % 3 - 1) * 24, y: anchor.y - 35 + (seed % 5) * 9, w: (wide ? 72 : 42) + (seed % 4) * (wide ? 24 : 12), h: 26 + (seed % 6) * (wide ? 17 : 10) }; };
      const a = shape(epoch), b = shape(epoch + 1), box = {};
      for (const key of ['x', 'y', 'w', 'h']) box[key] = a[key] + (b[key] - a[key]) * ease;
      box.x = Math.max(ox + 10, Math.min(ox + w - box.w - 10, box.x - box.w / 2)); box.y = Math.max(oy + 26, Math.min(oy + h - box.h - 30, box.y));
      for (let j = 0; j < 3; j++) { const off = j * (3 + ease * 4); c.strokeStyle = `rgba(37,42,36,${.55 - j * .14})`; c.strokeRect(box.x - off, box.y + off, box.w + off * 2, box.h); }
      // Subdivision lines appear while the frame stretches.
      if (ease < 1) { c.beginPath(); const parts = 2 + (k + epoch) % 3; for (let d = 1; d < parts; d++) { const x = box.x + box.w * d / parts; c.moveTo(x, box.y + 15); c.lineTo(x, box.y + box.h); } c.strokeStyle = `rgba(37,42,36,${.35 * (1 - ease)})`; c.stroke(); }
      c.fillStyle = 'rgba(37,42,36,.82)'; c.fillRect(box.x, box.y, box.w, 14);
      c.save(); c.beginPath(); c.rect(box.x + 3, box.y, box.w - 6, box.h); c.clip();
      c.font = `${wide ? 8 : 7}px "Courier New",monospace`; c.fillStyle = '#eeeee8'; c.fillText(vocabulary[(k + epoch) % vocabulary.length], box.x + 4, box.y + 10);
      c.fillStyle = 'rgba(37,42,36,.6)';
      for (let row = 0; row < 1 + k % 3; row++) c.fillText(vocabulary[(k + row + 1) % vocabulary.length].toLowerCase(), box.x + 5 + ease * (row % 2) * 10, box.y + 25 + row * 11);
      c.restore();
      c.strokeStyle = 'rgba(37,42,36,.5)'; c.beginPath(); c.moveTo(box.x + box.w, box.y + box.h / 2); c.lineTo(anchor.x, anchor.y); c.stroke();
      c.fillStyle = 'rgba(37,42,36,.9)'; c.fillRect(anchor.x - 2, anchor.y - 2, 4, 4);
    }

    // Primary trackers: corner brackets, IDs, live coordinates; a set changes each quarter turn.
    const locked = clock < lockUntil;
    const anchors = anchorSets[Math.floor(clock / PHASE) % anchorSets.length] || [];
    const tracks = anchors.map((a, k) => {
      const p = project(a.p, v, w, h, scale, lift), q = project([a.p[0] + .085, a.p[1] + .085, a.p[2]], v, w, h, scale, lift);
      const s = Math.max(16, Math.abs(q.x - p.x) * 1.4) * (1 + (k % 3) * .35);
      return { a, k, x: ox + p.x, y: oy + p.y, z: p.z, s };
    });
    for (const t of tracks) {
      const { x, y, s } = t, hs = s / 2, L = Math.max(5, s * .28);
      c.strokeStyle = 'rgba(37,42,36,.85)'; c.lineWidth = 1; c.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const cx = x + sx * hs, cy = y + sy * hs; c.moveTo(cx, cy - sy * L); c.lineTo(cx, cy); c.lineTo(cx - sx * L, cy); }
      c.stroke(); c.lineWidth = .7;
      if (locked && (t.k + serial) % 3 === 0) { c.fillStyle = 'rgba(37,64,47,.12)'; c.fillRect(x - hs - 3, y - hs - 3, s + 6, s + 6); c.strokeStyle = 'rgba(37,64,47,.9)'; c.strokeRect(x - hs - 3, y - hs - 3, s + 6, s + 6); }
      c.fillStyle = 'rgba(37,42,36,.9)'; c.fillRect(x - 1.5, y - 1.5, 3, 3);
      if (wide) {
        const tag = `T-${String(t.a.id).padStart(2, '0')}  ${((x - ox) / w).toFixed(2)} / ${((y - oy) / h).toFixed(2)}`;
        c.fillStyle = 'rgba(37,42,36,.88)'; c.fillRect(x - hs, y - hs - 14, c.measureText(tag).width + 8, 12);
        c.fillStyle = '#eeeee8'; c.fillText(tag, x - hs + 4, y - hs - 5);
        c.fillStyle = 'rgba(37,42,36,.6)'; c.fillText(`z ${t.z.toFixed(2)}  c ${t.a.score.toFixed(2)}`, x - hs, y + hs + 11);
      }
    }
    c.restore();

    // Text readouts, updated a few times a second.
    const tick = Math.floor(clock / 250);
    if (tick !== tableTick) {
      tableTick = tick;
      const deg = ((v.yaw * 180 / Math.PI) % 360 + 360) % 360;
      yawText.textContent = `YAW ${deg.toFixed(1).padStart(5, '0')}°`;
      trkText.textContent = `TRK ${tracks.length + micro}`;
      lockText.textContent = locked ? 'LOCK' : ['TRACK', 'DENSE', 'HOLD'][phase];
      trackRows.innerHTML = tracks.map(t => `<tr><td>T-${String(t.a.id).padStart(2, '0')}</td><td>${((t.x - ox) / w).toFixed(3)} ${((t.y - oy) / h).toFixed(3)} ${t.z.toFixed(2)}</td></tr>`).join('');
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
  requestAnimationFrame(frame);
})();
