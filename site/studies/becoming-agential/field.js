// Field: a wide landscape scroll as a point cloud. The camera pans left to right with a
// slight turn in and out. Depth is a compositional construction from the painting's ink
// (lower ground forward, pale distance back); it is not measured terrain or plant data.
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
  const MASKS = (img.dataset.masks || '').split(';').filter(Boolean).map(r => r.split(',').map(Number));
  const COLS = 1200;
  let aspect = 1, cloud = null, candidates = [], blobs = [];

  function build() {
    const rows = Math.round(COLS * img.naturalHeight / img.naturalWidth);
    aspect = img.naturalWidth / img.naturalHeight;
    const c = document.createElement('canvas'); c.width = COLS; c.height = rows;
    const x2 = c.getContext('2d', { willReadFrequently: true });
    x2.drawImage(img, 0, 0, COLS, rows);
    const px = x2.getImageData(0, 0, COLS, rows).data;
    const N = COLS * rows, lum = new Float32Array(N), skip = new Uint8Array(N);
    for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x, r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      lum[i] = (r * .2126 + g * .7152 + b * .0722) / 255;
      const u = x / (COLS - 1), v = y / (rows - 1);
      // Red seals and masked regions are not part of the landscape.
      if (r > g * 1.25 && r > b * 1.45) skip[i] = 1;
      if (MASKS.some(([u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1)) skip[i] = 1;
    }
    // Local silk tone: a wide box blur. Ink is measured as darkness below it.
    const R = 14, bg = new Float32Array(N), tmp = new Float32Array(N);
    for (let y = 0; y < rows; y++) { let s = 0, n = 0; for (let x = -R; x < COLS; x++) { if (x + R < COLS) { s += lum[y * COLS + x + R]; n++; } if (x - R - 1 >= 0) { s -= lum[y * COLS + x - R - 1]; n--; } if (x >= 0) tmp[y * COLS + x] = s / n; } }
    for (let x = 0; x < COLS; x++) { let s = 0, n = 0; for (let y = -R; y < rows; y++) { if (y + R < rows) { s += tmp[(y + R) * COLS + x]; n++; } if (y - R - 1 >= 0) { s -= tmp[(y - R - 1) * COLS + x]; n--; } if (y >= 0) bg[y * COLS + x] = s / n; } }
    // Stretch between the painting's own darkest and lightest tones (2nd and 98th percentiles).
    const sorted = Float32Array.from(lum).sort(), dark = sorted[Math.floor(N * .02)], light = sorted[Math.floor(N * .98)];

    const pos = [], shade = [], color = [], lines = [], idx = new Int32Array(N).fill(-1), pale = [];
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < COLS - 1; x++) {
      const i = y * COLS + x; if (skip[i]) continue;
      // Ink against the overall silk, sharpened by local contrast.
      const tone = Math.min(1, Math.max(0, (light - lum[i]) / (light - dark)));
      const ink = Math.min(1, Math.pow(tone, 2) * 1.05 + Math.max(0, bg[i] - lum[i]) * 2.5);
      const u = x / (COLS - 1), v = y / (rows - 1);
      if (ink < .16) { if (v > .28 && v < .9 && (x * 7 + y * 13) % 16 === 0) pale.push([u, v]); continue; }
      // Foliage: busy local texture (3x3 spread) in dark ink reads as trees.
      let mn = 1, mx = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = lum[i + dy * COLS + dx]; if (l < mn) mn = l; if (l > mx) mx = l; }
      const foliage = Math.min(1, Math.max(0, (mx - mn) / (light - dark) * 3 - .2)) * Math.min(1, tone * 1.6);
      // Lower ground sits forward, pale distance recedes; dense ink and trees stand proud.
      const z = (v - .55) * .7 + ink * .32 - (1 - ink) * .25 + foliage * .1;
      idx[i] = pos.length / 3;
      pos.push((u - .5) * 2 * aspect, (.5 - v) * 2, z); shade.push(ink, foliage, u, v);
      color.push(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, 0);
    }
    const landscape = pos.length / 3;
    // Mist: fine pale points from the open silk between forms, drifting sideways at their own speeds.
    for (let k = 0; k < pale.length; k++) {
      const [u, v] = pale[k], seed = (k * 9301 + 49297) % 233280 / 233280;
      pos.push((u - .5) * 2 * aspect, (.5 - v) * 2, (v - .55) * .7 - .1 + seed * .25);
      shade.push(.12 + seed * .1, 0, .015 + seed * .035, seed * 6.283);
      color.push(.42, .48, .47, 1);
    }
    // Scan strips along every fourth row.
    for (let y = 0; y < rows; y += 8) for (let x = 1; x < COLS; x++) { const a = idx[y * COLS + x - 1], b = idx[y * COLS + x]; if (a >= 0 && b >= 0) lines.push(a, b); }
    // Tracking candidates: strong, edged ink, kept spread out.
    const cand = [];
    for (let k = 0; k < landscape; k++) { const s = shade[k * 4] * (.4 + shade[k * 4 + 1]); if (s > .3) cand.push({ k, s }); }
    cand.sort((a, b) => b.s - a.s);
    candidates = [];
    for (const c2 of cand) { const p = [pos[c2.k * 3], pos[c2.k * 3 + 1], pos[c2.k * 3 + 2]]; if (candidates.every(q => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) > .16)) candidates.push({ p, s: c2.s, id: candidates.length + 1 }); if (candidates.length > 160) break; }
    // Blobs: dense clusters of foliage and dark ink, found on a coarse grid and merged by adjacency.
    const GX = 96, GY = 36, cellCount = new Float32Array(GX * GY);
    for (let k = 0; k < landscape; k++) { const w = shade[k * 4 + 1] > .3 ? 1 : shade[k * 4] > .6 ? .5 : 0; if (!w) continue; const gx = Math.min(GX - 1, Math.floor(shade[k * 4 + 2] * GX)), gy = Math.min(GY - 1, Math.floor(shade[k * 4 + 3] * GY)); cellCount[gy * GX + gx] += w; }
    const perCell = landscape / (GX * GY), hot = cellCount.map(n => n > perCell * .8 ? 1 : 0), label = new Int32Array(GX * GY).fill(-1), groups = [];
    for (let g = 0; g < GX * GY; g++) {
      if (!hot[g] || label[g] >= 0) continue;
      const stack = [g], cells = []; label[g] = groups.length;
      while (stack.length) { const q = stack.pop(); cells.push(q); const qx = q % GX, qy = (q / GX) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= GX || ny >= GY) continue; const n = ny * GX + nx; if (hot[n] && label[n] < 0 && cells.length < 7) { label[n] = groups.length; stack.push(n); } } }
      groups.push(cells);
    }
    blobs = groups.filter(cells => cells.length >= 2).map((cells, b) => {
      let u0 = 1, v0 = 1, u1 = 0, v1 = 0, mass = 0;
      for (const q of cells) { const qx = q % GX, qy = (q / GX) | 0; u0 = Math.min(u0, qx / GX); u1 = Math.max(u1, (qx + 1) / GX); v0 = Math.min(v0, qy / GY); v1 = Math.max(v1, (qy + 1) / GY); mass += cellCount[q]; }
      const z = ((v0 + v1) / 2 - .55) * .7 + .2;
      return { id: b + 1, x0: (u0 - .5) * 2 * aspect, x1: (u1 - .5) * 2 * aspect, y0: (.5 - v1) * 2, y1: (.5 - v0) * 2, z, conf: Math.min(.99, .55 + mass / (perCell * cells.length) * .2), cells: cells.length, mass };
    }).sort((a, b) => b.mass - a.mass).map((b, k) => ({ ...b, id: k + 1 }));
    cloud = { pos: new Float32Array(pos), shade: new Float32Array(shade), color: new Float32Array(color), lines: new Uint32Array(lines), count: pos.length / 3 };
    document.querySelector('#readout-points').textContent = `PTS ${cloud.count.toLocaleString('en-US')}`;
    upload();
  }

  // ---- WebGL ----
  const uintIndex = gl.getExtension('OES_element_index_uint');
  const vs = `attribute vec3 aPos;attribute vec4 aShade;attribute vec4 aColor;uniform float uPan,uYaw,uPitch,uScale,uAspect,uDpr,uPulse,uLift,uTime,uSpan,uSize;varying vec4 vShade;varying vec4 vColor;varying float vDepth;
  void main(){vec3 p=aPos;
  if(aColor.w>.5&&aColor.w<1.5){p.x=mod(p.x+uTime*aShade.z+uSpan,2.*uSpan)-uSpan;p.y+=sin(p.x*2.3+aShade.w+uTime*.25)*.035;p.z+=sin(uTime*.3+aShade.w)*.03;}
  else{float drift=(1.-aShade.x)*(1.-aShade.y);p.x+=sin(uTime*.45+aPos.y*14.+aPos.x*3.)*.006*drift;p.y+=cos(uTime*.38+aPos.x*11.)*.004*drift;}
  p.x-=uPan;float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);
  p.x+=sin(aPos.y*37.+uPulse*9.)*uPulse*.008*aShade.y;float f=3.2/(3.2-p.z);gl_Position=vec4(p.x*f*uScale/uAspect,p.y*f*uScale+uLift,-p.z*.2,1.);
  float size=aColor.w>.5?3.2+aShade.z*40.:(.7+aShade.x*1.05)*(1.-aShade.y*.2);gl_PointSize=uDpr*uSize*size*f;vShade=aShade;vColor=aColor;vDepth=p.z;}`;
  const fs = `precision mediump float;varying vec4 vShade;varying vec4 vColor;varying float vDepth;uniform float uLines;
  void main(){float ink=vShade.x;float near=clamp(.8+vDepth*.4,.45,1.);
  if(uLines>.5){gl_FragColor=vec4(.13,.2,.16,.14*near*ink);return;}
  float d=distance(gl_PointCoord,vec2(.5));if(d>.5&&vColor.w<.5)discard;if(vColor.w>1.5&&d>.5)discard;
  vec3 src=vColor.rgb;float g=dot(src,vec3(.3,.59,.11));vec3 wash=clamp(mix(vec3(g),src,3.)*1.45,0.,1.);
  if(vColor.w>1.5){gl_FragColor=vec4(wash,(.5-d)*.16*(.4+ink));return;}
  if(vColor.w>.5){vec2 q=(gl_PointCoord-.5)*vec2(1.,4.);float e=length(q);if(e>.5)discard;gl_FragColor=vec4(vColor.rgb,(.5-e)*.55);return;}
  vec3 ink3=mix(vec3(.5,.53,.47),vec3(.06,.09,.07),smoothstep(.1,.7,ink));
  vec3 tree=vec3(.13,.32,.17);ink3=mix(ink3,tree,smoothstep(.1,.5,vShade.y)*.9);
  vec3 col=mix(ink3,wash,(.1+(1.-ink)*.25)*(1.-vShade.y*.7));
  gl_FragColor=vec4(col,(.2+ink*.7+vShade.y*.15)*near);}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = name => gl.getUniformLocation(prog, name);
  const u = Object.fromEntries(['Pan', 'Yaw', 'Pitch', 'Scale', 'Aspect', 'Dpr', 'Pulse', 'Lines', 'Lift', 'Time', 'Span', 'Size'].map(n => [n, U('u' + n)]));
  const posBuf = gl.createBuffer(), shadeBuf = gl.createBuffer(), colorBuf = gl.createBuffer(), lineBuf = gl.createBuffer();
  function upload() {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.pos, gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, shadeBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.shade, gl.STATIC_DRAW);
    const aShade = gl.getAttribLocation(prog, 'aShade'); gl.enableVertexAttribArray(aShade); gl.vertexAttribPointer(aShade, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.color, gl.STATIC_DRAW);
    const aColor = gl.getAttribLocation(prog, 'aColor'); gl.enableVertexAttribArray(aColor); gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, 0, 0);
    if (uintIndex) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cloud.lines, gl.STATIC_DRAW); }
    stage.prepend(canvas); stage.classList.add('live');
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);

  // ---- Motion ----
  // ?t=<ms> starts at a given moment, for reviewing particular stretches of the scroll.
  let clock = Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0), last = 0, pulse = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  window.addEventListener('signal-burst', () => { pulse = 1; feed.scrollTop = feed.scrollHeight; });
  feed.scrollTop = feed.scrollHeight;

  const CROSSING = 80000; // one left-to-right pass, then back
  function view(w, h) {
    const scale = .78 * (1 + Math.sin(clock / 17000) * .05);
    const half = (w / h) / scale * .92; // visible world half-width
    const span = Math.max(0, aspect - half);
    const s = (clock % (CROSSING * 2)) / CROSSING, travel = s < 1 ? s : 2 - s;
    const eased = travel * travel * (3 - 2 * travel);
    return {
      pan: -span + eased * span * 2 + pointer.sx * .15,
      yaw: Math.sin(clock / 9500) * .2 + pointer.sx * .08, // the slight turn in and out
      pitch: .08 + Math.sin(clock / 13000) * .06 + pointer.sy * .05,
      scale, lift: .02,
    };
  }
  function project(p, v, w, h) {
    const x0 = p[0] - v.pan, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    let x = x0 * cy + p[2] * sy, z = -x0 * sy + p[2] * cy, y = p[1];
    const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
    const f = 3.2 / (3.2 - z);
    return { x: (x * f * v.scale / (w / h) * .5 + .5) * w, y: (.5 - (y * f * v.scale + v.lift) * .5) * h, z };
  }

  const yawText = document.querySelector('#readout-yaw'), trkText = document.querySelector('#readout-tracks');
  let readTick = -1;

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!paused && !document.hidden) { clock += dt; pulse = Math.max(0, pulse - dt / 900); }
    pointer.sx += (pointer.x - pointer.sx) * .05; pointer.sy += (pointer.y - pointer.sy) * .05;
    if (!cloud) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const v = view(w, h);
    gl.uniform1f(u.Pan, v.pan); gl.uniform1f(u.Yaw, v.yaw); gl.uniform1f(u.Pitch, v.pitch); gl.uniform1f(u.Scale, v.scale); gl.uniform1f(u.Aspect, w / h); gl.uniform1f(u.Dpr, dpr); gl.uniform1f(u.Pulse, pulse); gl.uniform1f(u.Lift, v.lift); gl.uniform1f(u.Time, clock / 1000); gl.uniform1f(u.Span, aspect); gl.uniform1f(u.Size, Math.max(1, h / 700));
    if (uintIndex) { gl.uniform1f(u.Lines, 1); gl.drawElements(gl.LINES, cloud.lines.length, gl.UNSIGNED_INT, 0); }
    gl.uniform1f(u.Lines, 0); gl.drawArrays(gl.POINTS, 0, cloud.count);
    drawTracking(v, w, h);
  }

  // Sparse, like the reference: a few cables, a handful of small squares, three bracketed trackers.
  function drawTracking(v, w, h) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    c.save(); c.beginPath(); c.rect(ox, oy, w, h); c.clip();
    c.font = '9px "Courier New",monospace';

    // Edge ticks only.
    c.strokeStyle = 'rgba(37,42,36,.25)'; c.lineWidth = .7; c.beginPath();
    for (let i = 1; i < 32; i++) { const x = ox + w * i / 32, L = i % 8 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(x, oy + h); c.lineTo(x, oy + h - L); }
    c.stroke();

    // Keypoints: fixed to features, so they travel with the landscape.
    let keypoints = 0;
    for (const q of candidates) {
      const p = project(q.p, v, w, h); if (p.x < 20 || p.x > w - 20 || p.y < 20 || p.y > h - 30 || q.id % 5) continue;
      c.strokeStyle = 'rgba(37,42,36,.5)'; c.lineWidth = .7; c.beginPath(); c.moveTo(ox + p.x - 4, oy + p.y); c.lineTo(ox + p.x + 4, oy + p.y); c.moveTo(ox + p.x, oy + p.y - 4); c.lineTo(ox + p.x, oy + p.y + 4); c.stroke();
      keypoints++;
    }

    // Blob tracking: each box stays locked to its cluster as the view moves; acquired on entry.
    let shown = 0; const placed = [];
    for (const b of blobs) {
      const corners = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([x, y]) => project([x, y, b.z], v, w, h));
      let x0 = Math.min(...corners.map(p => p.x)), x1 = Math.max(...corners.map(p => p.x)), y0 = Math.min(...corners.map(p => p.y)), y1 = Math.max(...corners.map(p => p.y));
      if (x1 < 0 || x0 > w || x1 - x0 < 10) { b.seen = 0; continue; }
      const inside = Math.max(0, Math.min(1, Math.min(x0, w - x1) / 40 + 1));
      if (x0 < 0 || x1 > w) { b.seen = 0; continue; } // only fully visible clusters are tracked
      if (shown >= (wide ? 11 : 5)) continue;
      if (placed.some(r => x0 < r[2] + 24 && x1 > r[0] - 24 && y0 < r[3] + 24 && y1 > r[1] - 24)) { b.seen = 0; continue; }
      placed.push([x0, y0, x1, y1]); shown++;
      b.seen = b.seen || clock;
      const age = clock - b.seen, acquire = Math.min(1, age / 450), grow = 1 + (1 - acquire) * .5;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 * grow + 3, hh = (y1 - y0) / 2 * grow + 3;
      const X0 = ox + cx - hw, Y0 = oy + cy - hh, W = hw * 2, H = hh * 2, L = Math.min(10, W / 4, H / 4);
      c.globalAlpha = inside * (acquire < 1 ? .5 + acquire * .5 : 1);
      c.strokeStyle = 'rgba(37,42,36,.22)'; c.lineWidth = .6; c.strokeRect(X0, Y0, W, H);
      c.strokeStyle = 'rgba(37,42,36,.9)'; c.lineWidth = 1.1; c.beginPath();
      for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const px2 = X0 + sx * W, py2 = Y0 + sy * H, dx = sx ? -1 : 1, dy = sy ? -1 : 1; c.moveTo(px2, py2 + dy * L); c.lineTo(px2, py2); c.lineTo(px2 + dx * L, py2); }
      c.stroke();
      c.strokeStyle = 'rgba(37,42,36,.7)'; c.lineWidth = .7; c.beginPath(); c.moveTo(ox + cx - 3, oy + cy); c.lineTo(ox + cx + 3, oy + cy); c.moveTo(ox + cx, oy + cy - 3); c.lineTo(ox + cx, oy + cy + 3); c.stroke();
      if (pulse > .6 && (b.id + Math.round(clock / 1000)) % 4 === 0) { c.fillStyle = 'rgba(37,64,47,.08)'; c.fillRect(X0, Y0, W, H); }
      if (wide) {
        const tag = acquire < 1 ? `ACQ ${String(b.id).padStart(3, '0')}` : `BLOB ${String(b.id).padStart(3, '0')}  ${b.conf.toFixed(2)}`;
        c.fillStyle = 'rgba(37,42,36,.88)'; c.fillRect(X0, Y0 - 13, c.measureText(tag).width + 8, 12);
        c.fillStyle = '#eeeee8'; c.fillText(tag, X0 + 4, Y0 - 4);
        c.fillStyle = 'rgba(37,42,36,.55)'; c.fillText(`${(cx / w).toFixed(3)} ${(cy / h).toFixed(3)}`, X0, Y0 + H + 10);
      }
      c.globalAlpha = 1;
    }
    const tracks = { length: shown }, squares = keypoints;
    c.restore();

    const tick = Math.floor(clock / 250);
    if (tick !== readTick) {
      readTick = tick;
      const deg = v.yaw * 180 / Math.PI;
      yawText.textContent = `PAN ${((v.pan / aspect + 1) / 2).toFixed(2)}  YAW ${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
      trkText.textContent = `TRK ${tracks.length + squares}`;
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
  requestAnimationFrame(frame);
})();
