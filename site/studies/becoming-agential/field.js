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
  let aspect = 1, cloud = null, anchors = [];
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
      const base = (v - .42) * 1.05 + (.5 - l) * .16;
      const thick = Math.sqrt(dist[i] / dmax) * .42 * (0.55 + (1 - l) * .6);
      const [wx, wy] = world(x, y);
      front[i] = pos.length / 3;
      pos.push(wx, wy, base + thick); shade.push(l, edge, alpha[i], 1);
      if ((x + y) % 2 === 0) { pos.push(wx, wy, base - thick); shade.push(l, edge, alpha[i], 0); }
      // Interior strata give the mass a readable volume when it turns side-on.
      if (thick > .12 && (x * 7 + y * 3) % 11 === 0) { pos.push(wx, wy, base + thick * .2); shade.push(l, edge, alpha[i], .5); }
    }
    // Scan strips along every third row of the front surface.
    for (let y = 0; y < rows; y += 3) for (let x = 1; x < COLS; x++) { const a = front[y * COLS + x - 1], b = front[y * COLS + x]; if (a >= 0 && b >= 0) lines.push(a, b); }
    // Centre the volume so it turns about its own mass.
    let cx = 0, cz = 0; const n = pos.length / 3; for (let k = 0; k < n; k++) { cx += pos[k * 3]; cz += pos[k * 3 + 2]; } cx /= n; cz /= n;
    for (let k = 0; k < n; k++) { pos[k * 3] -= cx; pos[k * 3 + 2] -= cz; }

    // Tracking anchors: strong ink edges on the front surface, spread across the image.
    const candidates = [];
    for (let y = 4; y < rows - 4; y += 2) for (let x = 4; x < COLS - 4; x += 2) { const i = y * COLS + x, f = front[i]; if (f < 0) continue; const s = shade[f * 4 + 1] * (1 - lum[i]); if (s > .25) candidates.push({ f, s }); }
    candidates.sort((a, b) => b.s - a.s);
    anchors = [];
    for (const cand of candidates) {
      const p = [pos[cand.f * 3], pos[cand.f * 3 + 1], pos[cand.f * 3 + 2]];
      if (anchors.every(a => Math.hypot(a.p[0] - p[0], a.p[1] - p[1]) > .38)) anchors.push({ p, score: cand.s, id: anchors.length + 1 });
      if (anchors.length === 7) break;
    }
    cloud = { pos: new Float32Array(pos), shade: new Float32Array(shade), lines: new Uint32Array(lines), count: n };
    document.querySelector('#readout-points').textContent = `PTS ${n.toLocaleString('en-US')}`;
    upload();
  }

  // ---- WebGL ----
  const uintIndex = gl.getExtension('OES_element_index_uint');
  const vs = `attribute vec3 aPos;attribute vec4 aShade;uniform float uYaw,uPitch,uScale,uAspect,uDpr,uPulse;varying vec4 vShade;varying float vDepth;
  void main(){float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);vec3 p=aPos;p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);
  p.x+=sin(aPos.y*31.+uPulse*9.)*uPulse*.012*aShade.y;float f=3.4/(3.4-p.z);gl_Position=vec4(p.x*f*uScale/uAspect,p.y*f*uScale+.06,-p.z*.2,1.);
  gl_PointSize=uDpr*(1.15+(1.-aShade.x)*2.3+aShade.y*.9)*f;vShade=aShade;vDepth=p.z;}`;
  const fs = `precision mediump float;varying vec4 vShade;varying float vDepth;uniform float uLines;
  void main(){float ink=1.-vShade.x;float near=clamp(.75+vDepth*.45,.45,1.);
  if(uLines>.5){gl_FragColor=vec4(.13,.2,.16,.24*near*vShade.z);return;}
  if(distance(gl_PointCoord,vec2(.5))>.5)discard;
  vec3 col=mix(vec3(.42,.45,.4),vec3(.07,.1,.08),smoothstep(.1,.6,ink));col=mix(col,vec3(.14,.3,.22),vShade.y*.3);
  float a=vShade.z*(.32+ink*.9)*near*(vShade.w>.9?1.:.5);gl_FragColor=vec4(col,a);}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = name => gl.getUniformLocation(prog, name);
  const u = { yaw: U('uYaw'), pitch: U('uPitch'), scale: U('uScale'), aspect: U('uAspect'), dpr: U('uDpr'), pulse: U('uPulse'), lines: U('uLines') };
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
  let clock = 0, last = 0, pulse = 0, serial = 0, lockUntil = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  window.addEventListener('signal-burst', e => { pulse = 1; serial = e.detail.serial; lockUntil = clock + 650; feed.scrollTop = feed.scrollHeight; });
  feed.scrollTop = feed.scrollHeight;

  const PERIOD = 46000; // one slow back-and-forth turn
  const view = () => ({ yaw: Math.sin(clock / PERIOD * Math.PI * 2) * .78 + pointer.sx * .25, pitch: .1 + pointer.sy * .08 });
  function project(p, v, w, h, scale) {
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    let x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1];
    const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
    const f = 3.4 / (3.4 - z);
    return { x: (x * f * scale / (w / h) * .5 + .5) * w, y: (.5 - (y * f * scale + .06) * .5) * h, z };
  }

  const names = ['plant', 'sensor', 'laptop', 'router', 'arm', 'guqin'];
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
    const v = view(), scale = Math.min(.88, .78 * (w / h) / aspect);
    gl.uniform1f(u.yaw, v.yaw); gl.uniform1f(u.pitch, v.pitch); gl.uniform1f(u.scale, scale); gl.uniform1f(u.aspect, w / h); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.pulse, pulse);
    if (uintIndex) { gl.uniform1f(u.lines, 1); gl.drawElements(gl.LINES, cloud.lines.length, gl.UNSIGNED_INT, 0); }
    gl.uniform1f(u.lines, 0); gl.drawArrays(gl.POINTS, 0, cloud.count);
    drawTracking(v, w, h, scale);
  }

  function drawTracking(v, w, h, scale) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    c.lineWidth = .7; c.font = '9px "Courier New",monospace';
    // Stage registration: centre cross and edge ticks.
    c.strokeStyle = 'rgba(37,42,36,.28)'; c.beginPath();
    c.moveTo(ox + w / 2 - 9, oy + h / 2); c.lineTo(ox + w / 2 + 9, oy + h / 2); c.moveTo(ox + w / 2, oy + h / 2 - 9); c.lineTo(ox + w / 2, oy + h / 2 + 9);
    for (let i = 1; i < 24; i++) { const x = ox + w * i / 24, y = oy + h * i / 24, L = i % 6 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(ox, y); c.lineTo(ox + L, y); }
    c.stroke();
    const locked = clock < lockUntil;
    const tracks = anchors.map((a, k) => {
      const p = project(a.p, v, w, h, scale), q = project([a.p[0] + .085, a.p[1] + .085, a.p[2]], v, w, h, scale);
      const s = Math.max(14, Math.abs(q.x - p.x)) * (1 + (k % 3) * .35);
      return { a, k, x: ox + p.x, y: oy + p.y, z: p.z, s };
    });
    for (const t of tracks) {
      const { x, y, s } = t, hs = s / 2, L = Math.max(5, s * .28);
      const facing = Math.max(.25, Math.min(1, .7 + t.z * .5));
      c.strokeStyle = `rgba(37,42,36,${.75 * facing})`; c.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const cx = x + sx * hs, cy = y + sy * hs; c.moveTo(cx, cy - sy * L); c.lineTo(cx, cy); c.lineTo(cx - sx * L, cy); }
      c.stroke();
      if (locked && (t.k + serial) % 3 === 0) { c.strokeStyle = 'rgba(37,64,47,.85)'; c.strokeRect(x - hs - 3, y - hs - 3, s + 6, s + 6); }
      c.fillStyle = 'rgba(37,42,36,.9)'; c.fillRect(x - 1.5, y - 1.5, 3, 3);
      if (wide) {
        const tag = `T-${String(t.a.id).padStart(2, '0')}  ${((t.x - ox) / w).toFixed(2)} / ${((t.y - oy) / h).toFixed(2)}`;
        c.fillStyle = 'rgba(238,238,232,.85)'; c.fillRect(x - hs, y - hs - 14, c.measureText(tag).width + 8, 12);
        c.fillStyle = `rgba(37,42,36,${.9 * facing})`; c.fillText(tag, x - hs + 4, y - hs - 5);
        c.fillStyle = 'rgba(37,42,36,.55)'; c.fillText(`z ${t.z.toFixed(2)}  c ${t.a.score.toFixed(2)}`, x - hs, y + hs + 11);
      }
    }
    // Wires from each apparatus specimen into the tracked landscape, assigned top to bottom so they do not cross.
    if (wide) {
      const ordered = [...tracks].sort((a, b) => a.y - b.y);
      document.querySelectorAll('.apparatus li').forEach((li, i) => {
        const d = li.querySelector('.disc').getBoundingClientRect(), t = ordered[i]; if (!t) return;
        const x0 = d.right - pr.left + 5, y0 = d.top + d.height / 2 - pr.top, x1 = ox + 18, x2 = t.x - t.s / 2;
        c.strokeStyle = 'rgba(37,64,47,.45)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0);
        const bend = Math.max(30, (x2 - x1) * .45);
        c.bezierCurveTo(x1 + bend, y0, x2 - bend, t.y, x2, t.y); c.stroke();
        c.fillStyle = 'rgba(37,42,36,.8)'; c.fillRect(x0 - 2, y0 - 2, 4, 4); c.fillRect(x1 - 1.5, y0 - 1.5, 3, 3);
        t.wired = names[i];
      });
    }
    // Text readouts, updated a few times a second.
    const tick = Math.floor(clock / 250);
    if (tick !== tableTick) {
      tableTick = tick;
      yawText.textContent = `YAW ${(v.yaw * 180 / Math.PI >= 0 ? '+' : '')}${(v.yaw * 180 / Math.PI).toFixed(1)}°`;
      trkText.textContent = `TRK ${tracks.length}`;
      lockText.textContent = locked ? 'LOCK' : 'TRACK';
      trackRows.innerHTML = tracks.map(t => `<tr><td>T-${String(t.a.id).padStart(2, '0')}${t.wired ? ' → ' + t.wired : ''}</td><td>${((t.x - ox) / w).toFixed(3)} ${((t.y - oy) / h).toFixed(3)} ${t.z.toFixed(2)}</td></tr>`).join('');
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
  requestAnimationFrame(frame);
})();
