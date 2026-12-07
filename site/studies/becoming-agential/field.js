// Field: a wide landscape scroll as a point cloud. The camera pans left to right with a
// slight turn in and out. Depth is a compositional construction from the painting's ink
// (lower ground forward, pale distance back); it is not measured terrain or plant data.
(() => {
  const stage = document.querySelector('#stage');
  // As a backdrop the landscape is quiet: lighter, untracked, behind whatever is laid over it.
  const backdrop = stage.dataset.mode === 'backdrop';
  const plate = stage.closest('.plate') || stage;
  const img = stage.querySelector('.stage-fallback');
  const overlay = document.querySelector('.overlay');
  const octx = overlay?.getContext('2d');
  const feed = document.querySelector('.feed') || { scrollTop: 0, scrollHeight: 0 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  const motionButton = document.querySelector('#motion');
  const syncMotion = () => {
    document.body.classList.toggle('motion-paused', paused);
    if (!motionButton) return;
    motionButton.textContent = paused ? 'Resume motion' : 'Pause motion';
    motionButton.setAttribute('aria-pressed', String(paused));
  };
  motionButton?.addEventListener('click', () => { paused = !paused; syncMotion(); });
  reduced.addEventListener('change', e => { paused = e.matches; syncMotion(); });
  syncMotion();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) { stage.classList.add('nogl'); return; } // Without WebGL the painting itself is shown.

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
      if (ink < .16 || (v < .3 && ink < .3)) { if (v > .28 && v < .9 && (x * 7 + y * 13) % 16 === 0) pale.push([u, v]); continue; }
      // Foliage: busy local texture (3x3 spread) in dark ink reads as trees.
      let mn = 1, mx = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = lum[i + dy * COLS + dx]; if (l < mn) mn = l; if (l > mx) mx = l; }
      const foliage = Math.min(1, Math.max(0, (mx - mn) / (light - dark) * 3 - .2)) * Math.min(1, tone * 1.6);
      // Lower ground sits forward, pale distance recedes; dense ink and trees stand proud.
      // A shallow relief: deep enough to turn, shallow enough that forms do not smear outward.
      const z = ((v - .55) * .7 + ink * .32 - (1 - ink) * .25 + foliage * .1) * .3;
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
    for (const c2 of cand) { const p = [pos[c2.k * 3], pos[c2.k * 3 + 1], pos[c2.k * 3 + 2]]; if (candidates.every(q => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) > .05)) candidates.push({ p, s: c2.s, id: candidates.length + 1 }); if (candidates.length > 900) break; }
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
    const pts = document.querySelector('#readout-points'); if (pts) pts.textContent = `PTS ${cloud.count.toLocaleString('en-US')}`;
    upload();
  }

  // ---- WebGL ----
  const uintIndex = gl.getExtension('OES_element_index_uint');
  const vs = `attribute vec3 aPos;attribute vec4 aShade;attribute vec4 aColor;uniform float uPan,uYaw,uPitch,uScale,uAspect,uDpr,uPulse,uLift,uTime,uSpan,uSize,uTile,uMir,uSeed;varying vec4 vShade;varying vec4 vColor;varying float vDepth;varying float vRnd;varying float vGl;
  void main(){vec3 p=aPos;vGl=0.;vRnd=fract(sin(dot(aPos.xy,vec2(12.9898,78.233)))*43758.5453);
  if(aColor.w>.5&&aColor.w<1.5){p.x=mod(p.x+uTime*aShade.z+uSpan,2.*uSpan)-uSpan;p.y+=sin(p.x*2.3+aShade.w+uTime*.25)*.035;p.z+=sin(uTime*.3+aShade.w)*.03;}
  else{float drift=(1.-aShade.x)*(1.-aShade.y);p.x+=sin(uTime*.45+aPos.y*14.+aPos.x*3.)*.006*drift;p.y+=cos(uTime*.38+aPos.x*11.)*.004*drift;}
  p.x=uTile+(uMir>.5?-p.x:p.x);
  p.x-=uPan;float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);
  float f=2.6/(2.6-p.z);gl_Position=vec4(p.x*f*uScale/uAspect,p.y*f*uScale+uLift,-p.z*.2,1.);
  // Each band tears on its own clock: now one, then another elsewhere, each jittering through a few positions.
  {float sy=gl_Position.y/gl_Position.w,zone=floor((sy+1.)*5.),cut=3.+floor(fract(sin(zone*41.7)*317.3)*38.),band=zone*97.+floor(fract((sy+1.)*5.)*cut),ph=fract(sin(band*7.13)*913.7);
   // Zones of the screen are cut into slices of different counts, so bands range from slivers to slabs.
   float k=floor(uTime*4.+ph*40.),h=fract(sin(band*12.9898+k*78.233)*43758.5453);
   float on=step(.985-uPulse*.12,h);
   if(on>0.){float d=fract(h*91.7)-.5,from=fract(h*7.31)*2.-1.,sx=gl_Position.x/gl_Position.w;
     float bend=smoothstep(from-.35,from+.35,sx*sign(d));
     float jit=fract(sin(floor(uTime*14.)*3.1+band)*4375.85)-.5;
     gl_Position.x+=(d+sign(d)*.15+jit*.08)*.32*(.3+.7*bend)*gl_Position.w;vGl=1.;}}
  float size=aColor.w>.5?3.2+aShade.z*40.:(.7+aShade.x*1.05)*(1.-aShade.y*.2);gl_PointSize=uDpr*uSize*size*f;vShade=aShade;vColor=aColor;vDepth=p.z;}`;
  const fs = `precision highp float;varying vec4 vShade;varying vec4 vColor;varying float vDepth;varying float vRnd;varying float vGl;uniform float uLines,uO,uBack;
  void main(){float ink=vShade.x;float edge=smoothstep(0.,uO,vShade.z)*smoothstep(0.,uO,1.-vShade.z);if(vRnd>edge)discard;float near=clamp(.8+vDepth*.4,.45,1.);
  if(uLines>.5){gl_FragColor=vec4(.13,.2,.16,.14*near*ink*(1.-uBack*.6));return;}
  float d=distance(gl_PointCoord,vec2(.5));if(d>.5&&vColor.w<.5)discard;if(vColor.w>1.5&&d>.5)discard;
  vec3 src=vColor.rgb;float g=dot(src,vec3(.3,.59,.11));vec3 wash=clamp(mix(vec3(g),src,3.)*1.45,0.,1.);
  if(vColor.w>1.5){gl_FragColor=vec4(wash,(.5-d)*.16*(.4+ink));return;}
  if(vColor.w>.5){vec2 q=(gl_PointCoord-.5)*vec2(1.,4.);float e=length(q);if(e>.5)discard;gl_FragColor=vec4(vColor.rgb,(.5-e)*.55);return;}
  vec3 ink3=mix(vec3(.5,.53,.47),vec3(.06,.09,.07),smoothstep(.1,.7,ink));
  vec3 tree=vec3(.13,.32,.17);ink3=mix(ink3,tree,smoothstep(.1,.5,vShade.y)*.9);
  vec3 col=mix(ink3,wash,(.1+(1.-ink)*.25)*(1.-vShade.y*.7));
  float a=(.2+ink*.7+vShade.y*.15)*near*(1.-.4*smoothstep(.75,1.,vShade.w));
  if(uBack>.5){col=mix(col,vec3(.72,.75,.71),.28);a*=.62*(1.-.4*smoothstep(.35,.8,ink));}
  if(vGl>.5){col*=.75;a=min(1.,a*1.25);}
  gl_FragColor=vec4(col,a);}`;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = name => gl.getUniformLocation(prog, name);
  const u = Object.fromEntries(['Pan', 'Yaw', 'Pitch', 'Scale', 'Aspect', 'Dpr', 'Pulse', 'Lines', 'Lift', 'Time', 'Span', 'Size', 'Tile', 'Mir', 'O', 'Back', 'Seed'].map(n => [n, U('u' + n)]));
  const posBuf = gl.createBuffer(), shadeBuf = gl.createBuffer(), colorBuf = gl.createBuffer(), lineBuf = gl.createBuffer();
  function upload() {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.pos, gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, shadeBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.shade, gl.STATIC_DRAW);
    const aShade = gl.getAttribLocation(prog, 'aShade'); gl.enableVertexAttribArray(aShade); gl.vertexAttribPointer(aShade, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuf); gl.bufferData(gl.ARRAY_BUFFER, cloud.color, gl.STATIC_DRAW);
    const aColor = gl.getAttribLocation(prog, 'aColor'); gl.enableVertexAttribArray(aColor); gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, 0, 0);
    if (uintIndex) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cloud.lines, gl.STATIC_DRAW); }
    stage.prepend(canvas); canvas.after(film); stage.classList.add('live');
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);

  // ---- Motion ----
  // ?t=<ms> starts at a given moment, for reviewing particular stretches of the scroll.
  let clock = Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0), last = 0, pulse = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = (e.clientY - r.top) / r.height * 2 - 1; });
  stage.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  // Now and then a signal burst tears the image into a few horizontal slices that slip sideways,
  // held for a moment in two or three steps, then snap back.
  let glitchUntil = 0, glitchNext = 6000, slices = 0, seedAt = 0;
  window.addEventListener('field-glitch', () => { glitchUntil = clock + 2400; seedAt = 0; }); // for reviewing a glitch on demand
  window.addEventListener('signal-burst', () => {
    feed.scrollTop = feed.scrollHeight;
    if (clock < glitchNext) return;
    glitchUntil = clock + 1200 + Math.random() * 1200; glitchNext = clock + 9000 + Math.random() * 9000; seedAt = 0;
  });
  feed.scrollTop = feed.scrollHeight;

  // One panorama, travelled slowly from end to end and back: no copies, so no joins.
  // The scroll repeats without end. Copies overlap by a wide margin, and across that margin each point
  // belongs to one copy or the other, so the two landscapes dissolve into each other rather than double up.
  const SPEED = .04, OVERLAP = .3; // world units per second; share of the scroll's width shared by neighbours
  function view(w, h) {
    const scale = .78 * (1 + Math.sin(clock / 17000) * .05);
    return {
      pan: clock / 1000 * SPEED + pointer.sx * .15,
      yaw: Math.sin(clock / 14000) * .26 + Math.sin(clock / 3700) * .07 + pointer.sx * .05, // a slow turn, with a small wobble over it, so the depth reads
      pitch: .05 + Math.sin(clock / 17000) * .06 + Math.sin(clock / 4900) * .05 + pointer.sy * .03,
      scale, lift: .02,
    };
  }
  function project(p, v, w, h) {
    const x0 = p[0] - v.pan, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    let x = x0 * cy + p[2] * sy, z = -x0 * sy + p[2] * cy, y = p[1];
    const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
    const f = 2.6 / (2.6 - z);
    return { x: (x * f * v.scale / (w / h) * .5 + .5) * w, y: (.5 - (y * f * v.scale + v.lift) * .5) * h, z };
  }

  // ---- Film surface: grain, and dirt as on a projected print: scratches, grit and hairs that flash for a frame or two ----
  const film = document.createElement('canvas'); film.className = 'film'; film.setAttribute('aria-hidden', 'true');
  film.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  const fctx = film.getContext('2d');
  const grains = Array.from({ length: 4 }, () => {
    const g = document.createElement('canvas'); g.width = g.height = 256; const x = g.getContext('2d'), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const n = Math.random(); d.data[i] = d.data[i + 1] = d.data[i + 2] = n < .5 ? 20 : 250; d.data[i + 3] = Math.random() < .35 ? Math.abs(n - .5) * 34 : 0; }
    x.putImageData(d, 0, 0); return fctx.createPattern(g, 'repeat');
  });
  // Dirt is redrawn on a projector-like beat at new random places; a few long scratches run the full height, hold for seconds and wobble sideways.
  let dirt = [], beat = -1, scratches = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Wear: a tile of abrasion and small scuffs, jumping to a new random offset each beat, never scrolling.
  const wear = (() => {
    const g = document.createElement('canvas'); g.width = g.height = 512; const x = g.getContext('2d');
    for (let i = 0; i < 170; i++) { // short nicks and scuffs in any direction; no runs of parallel lines
      const X = rnd(0, 512), Y = rnd(0, 512), L = rnd(2, 22), t = rnd(0, Math.PI);
      x.strokeStyle = Math.random() < .5 ? `rgba(255,255,250,${rnd(.15, .45)})` : `rgba(16,18,16,${rnd(.08, .28)})`; x.lineWidth = rnd(.3, .8);
      x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(t) * L, Y + Math.sin(t) * L); x.stroke();
    }
    for (let i = 0; i < 1500; i++) { x.fillStyle = Math.random() < .4 ? `rgba(255,255,250,${rnd(.2, .5)})` : `rgba(16,18,16,${rnd(.05, .3)})`; x.fillRect(rnd(0, 512), rnd(0, 512), rnd(.5, 1.8), rnd(.5, 1.8)); } // abrasion
    return fctx.createPattern(g, 'repeat');
  })();
  function grit(w, h) {
    const out = [], n = Math.floor(rnd(4, 16));
    for (let i = 0; i < n; i++) { // an irregular fleck: a few joined points, not a round dot
      const x = rnd(0, w), y = rnd(0, h), r = rnd(.6, 3.2), pts = [];
      for (let k = 0; k < 6; k++) { const t = k / 6 * Math.PI * 2; pts.push([x + Math.cos(t) * r * rnd(.4, 1.4), y + Math.sin(t) * r * rnd(.4, 1.4)]); }
      out.push({ kind: 'fleck', pts, a: rnd(.35, .8), light: Math.random() < .3 });
    }
    for (let m = Math.floor(rnd(0, 4)); m > 0; m--) { const x = rnd(0, w), y = rnd(0, h), L = rnd(8, 30), t = rnd(0, Math.PI); out.push({ kind: 'nick', x, y, x2: x + Math.cos(t) * L, y2: y + Math.sin(t) * L, a: rnd(.3, .6) }); }
    if (Math.random() < .3) { const x = rnd(0, w), y = rnd(0, h), L = rnd(30, 110), t = rnd(0, Math.PI * 2), b = rnd(-25, 25); out.push({ kind: 'hair', x, y, cx: x + Math.cos(t) * L / 2 + b, cy: y + Math.sin(t) * L / 2 - b, x2: x + Math.cos(t) * L, y2: y + Math.sin(t) * L, a: rnd(.4, .7) }); }
    return out;
  }
  // Hairline crosshairs: small registration marks that hold their place and step now and then.
  const crosses = Array.from({ length: 12 }, () => ({ x: Math.random(), y: Math.random(), s: rnd(4, 9), next: 0 }));
  function drawFilm(w, h, dt) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (film.width !== Math.round(w * dpr) || film.height !== Math.round(h * dpr)) { film.width = Math.round(w * dpr); film.height = Math.round(h * dpr); }
    const c = fctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.globalAlpha = backdrop ? .4 : .55; c.fillStyle = grains[Math.floor(clock / 83) % 4]; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    const b = Math.floor(clock / 83);
    const ow = Math.sin(b * 12.9898) * 43758.5453, oh = Math.sin(b * 78.233) * 12345.678;
    c.save(); c.translate((ow - Math.floor(ow)) * 512, (oh - Math.floor(oh)) * 512); c.globalAlpha = backdrop ? .75 : .85; c.fillStyle = wear; c.fillRect(-512, -1024, w + 1024, h + 2048); c.restore(); c.globalAlpha = 1;
    if (b !== beat) {
      beat = b; dirt = grit(w, h);
      scratches = scratches.filter(t => --t.left > 0);
      if (scratches.length < 4 && Math.random() < .07) scratches.push({ x: rnd(.05, .95) * w, a: rnd(.18, .4), light: Math.random() < .6, left: Math.floor(rnd(20, 90)) });
      for (const t of scratches) { t.x += rnd(-1.2, 1.2); t.on = Math.random() < .85; }
    }
    for (const d of dirt) {
      if (d.kind === 'fleck') { c.fillStyle = d.light ? `rgba(250,250,244,${d.a})` : `rgba(16,18,16,${d.a})`; c.beginPath(); d.pts.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); }
      else if (d.kind === 'nick') { c.strokeStyle = `rgba(16,18,16,${d.a})`; c.lineWidth = .6; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x2, d.y2); c.stroke(); }
      else { c.strokeStyle = `rgba(16,18,16,${d.a})`; c.lineWidth = .55; c.beginPath(); c.moveTo(d.x, d.y); c.quadraticCurveTo(d.cx, d.cy, d.x2, d.y2); c.stroke(); }
    }
    for (const t of scratches) if (t.on) { c.strokeStyle = t.light ? `rgba(252,252,246,${t.a + .25})` : `rgba(16,18,16,${t.a})`; c.lineWidth = .6; c.beginPath(); c.moveTo(t.x, 0); c.lineTo(t.x + rnd(-1, 1), h); c.stroke(); }
    c.strokeStyle = 'rgba(16,18,16,.55)'; c.lineWidth = .5; c.beginPath();
    for (const x of crosses) {
      if (clock > x.next) { if (x.next) { x.x = Math.min(.97, Math.max(.03, x.x + rnd(-.04, .04))); x.y = Math.min(.97, Math.max(.03, x.y + rnd(-.04, .04))); } x.next = clock + rnd(1500, 6000); }
      const X = Math.round(x.x * w) + .5, Y = Math.round(x.y * h) + .5;
      c.moveTo(X - x.s, Y); c.lineTo(X + x.s, Y); c.moveTo(X, Y - x.s); c.lineTo(X, Y + x.s);
    }
    c.stroke();
  }


  const yawText = document.querySelector('#readout-yaw'), trkText = document.querySelector('#readout-tracks');
  let readTick = -1;

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!paused && !document.hidden) clock += dt;
    if (typeof signalRows === 'undefined' && clock > glitchNext) { glitchUntil = clock + 1200 + Math.random() * 1200; glitchNext = clock + 12000 + Math.random() * 12000; seedAt = 0; } // pages without the plant signal glitch on their own
    pulse = clock < glitchUntil ? 1 : 0;
    if (pulse && clock > seedAt) { slices = Math.floor(Math.random() * 1000); seedAt = clock + 70 + Math.random() * 260; }
    pointer.sx += (pointer.x - pointer.sx) * .05; pointer.sy += (pointer.y - pointer.sy) * .05;
    if (!cloud) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const v = view(w, h); drawFilm(w, h, paused ? 0 : dt);
    gl.uniform1f(u.Pan, v.pan); gl.uniform1f(u.Yaw, v.yaw); gl.uniform1f(u.Pitch, v.pitch); gl.uniform1f(u.Scale, v.scale); gl.uniform1f(u.Aspect, w / h); gl.uniform1f(u.Dpr, dpr); gl.uniform1f(u.Pulse, pulse); gl.uniform1f(u.Seed, slices); gl.uniform1f(u.Lift, v.lift); gl.uniform1f(u.Time, clock / 1000); gl.uniform1f(u.Span, aspect); gl.uniform1f(u.Size, Math.max(1, h / 700)); gl.uniform1f(u.O, OVERLAP); gl.uniform1f(u.Back, backdrop ? 1 : 0);
    const step = 2 * aspect * (1 - OVERLAP), reach = (w / h) / v.scale * 1.5 + aspect, tiles = [];
    for (let k = Math.round((v.pan - reach) / step); k <= Math.round((v.pan + reach) / step); k++) {
      const t = { k, x: k * step, mir: false }; tiles.push(t);
      gl.uniform1f(u.Tile, t.x); gl.uniform1f(u.Mir, t.mir ? 1 : 0);
      if (uintIndex) { gl.uniform1f(u.Lines, 1); gl.drawElements(gl.LINES, cloud.lines.length, gl.UNSIGNED_INT, 0); }
      gl.uniform1f(u.Lines, 0); gl.drawArrays(gl.POINTS, 0, cloud.count);
    }
    if (overlay) drawTracking(v, w, h, tiles);
    plate.dataset.frame = String(Math.round(clock));
  }

  // As in the reference: hairline boxes of many sizes cluster on the subject in view.
  // Boxes ride with their features, then vanish and new ones appear.
  const boxes = [], marks = []; let nextSpawn = 0;
  // Phrases from the project's own vocabulary, and guqin playing marks: yin, nao, shang, xia, and the pluck strokes gou, tiao.
  const VOCAB = ['REORIENTING AGENCY', 'RESPONSE / ANTICIPATION', 'MULTISPECIES ECOLOGIES', 'PLANT / HUMAN / PROSTHETIC ACTOR', 'MOVEMENT / SOUND', 'CONDITIONS OF ENCOUNTER'];
  const JIANZI = ['吟', '猱', '上', '下', '勾', '挑', '抹', '剔', '打', '摘', '托', '擘', '綽', '注', '散', '泛', '按'];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function drawTracking(v, w, h, tiles) {
    const pr = plate.getBoundingClientRect(), sr = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (overlay.width !== Math.round(pr.width * dpr) || overlay.height !== Math.round(pr.height * dpr)) { overlay.width = Math.round(pr.width * dpr); overlay.height = Math.round(pr.height * dpr); }
    const c = octx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, pr.width, pr.height);
    const ox = sr.left - pr.left, oy = sr.top - pr.top, wide = w > 560;
    // Tracking keeps to the open field, clear of the log column where there is one.
    const logEl = document.querySelector('.log'), reachW = logEl && getComputedStyle(logEl).display !== 'none' ? Math.min(w, logEl.getBoundingClientRect().left - 36 - sr.left) : w;
    c.save(); c.beginPath(); c.rect(ox, oy, reachW, h); c.clip();
    c.font = '8px "Courier New",monospace';
    c.strokeStyle = 'rgba(37,42,36,.25)'; c.lineWidth = .7; c.beginPath();
    for (let i = 1; i < 32; i++) { const x = ox + w * i / 32, L = i % 8 ? 4 : 9; c.moveTo(x, oy); c.lineTo(x, oy + L); c.moveTo(x, oy + h); c.lineTo(x, oy + h - L); }
    c.stroke();

    const onScreen = new Map();
    for (const t of tiles) for (const q of candidates) { const cu = q.p[0] / (2 * aspect) + .5; if (cu < OVERLAP / 2 || cu > 1 - OVERLAP / 2) continue; const p = project([t.x + (t.mir ? -q.p[0] : q.p[0]), q.p[1], q.p[2]], v, w, h); if (p.x > 0 && p.x < reachW - 160 && p.y > 0 && p.y < h) onScreen.set(`${t.k}:${q.id}`, { sx: p.x, sy: p.y, p: q.p }); }
    // The subject: the dense ink nearest the centre of the view.
    const all = [...onScreen.entries()];
    const subject = all.filter(([, q]) => Math.abs(q.sx - reachW / 2) < reachW * .2 && q.sy > h * .12 && q.sy < h * .88);
    const pool = subject.length > 5 ? subject : all;

    for (let i = boxes.length - 1; i >= 0; i--) if (clock - boxes[i].born > boxes[i].life || !onScreen.has(boxes[i].id)) boxes.splice(i, 1);
    const want = wide ? 9 : 4;
    // Boxes hold for several seconds, fading in and out; a new one comes in only now and then.
    if (clock < nextSpawn) { /* wait */ } else
    { nextSpawn = clock + 600 + rand() * 1400;
      if (boxes.length < want && pool.length) {
      const [id] = rand() < .8 ? pool[Math.floor(rand() * pool.length)] : all[Math.floor(rand() * all.length)];
      const W = 22 + Math.pow(rand(), 1.6) * 150, H = W * (.55 + rand() * .9);
      boxes.push({ id, W, H, ax: rand(), ay: rand(), born: clock, life: 4500 + rand() * 5500, tag: rand() < .6 ? `T-${String(100 + Math.floor(rand() * 900))}  ${(.6 + rand() * .39).toFixed(2)}` : null, word: W > 85 && rand() < .35 ? Math.floor(rand() * VOCAB.length) : -1, coords: rand() < .3 });
      if (rand() < .45 && marks.length < 6) marks.push({ id, ch: JIANZI[Math.floor(rand() * JIANZI.length)], born: clock, life: 7000 + rand() * 6000, dx: 8 + rand() * 14, dy: -10 - rand() * 14 });
    } }
    for (const b of boxes) {
      // A detector is never sure: each frame its edges land a pixel or two apart and the box breathes; now and then
      // it loses the feature for a frame or two (a blink), or slips up or down and settles back. On first acquiring
      // it hunts larger and wilder before tightening.
      const age = clock - b.born, hunt = Math.max(0, 1 - age / 900), tick = Math.floor(clock / 70);
      const jr = k => { const v = Math.sin((tick + k * 31.7) * 12.9898 + b.W * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
      const slow = k => { const t = clock / 260 + k * 3.1 + b.W, i = Math.floor(t), f = t - i, n = x => { const v = Math.sin(x * 12.9898 + b.H * 4.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; }; return n(i) + (n(i + 1) - n(i)) * f * f * (3 - 2 * f); };
      const lost = hunt === 0 && jr(9) > .93 - (jr(10) > .6 ? .05 : 0);           // ~4–6% of frames: drops out
      if (lost) continue;
      const slip = jr(11) > .9 ? jr(12) * 9 : 0;                                    // a sudden vertical slip, one frame
      const grow = 1 + hunt * .35 + slow(4) * .04;
      const e = (k, a) => jr(k) * (a + hunt * 8);                                     // independent edge jitter
      const q = onScreen.get(b.id), BW0 = b.W * grow, BH0 = b.H * grow;
      const X0 = ox + q.sx - BW0 * b.ax + e(1, 1.2), Y0 = oy + q.sy - BH0 * b.ay + e(2, 1.2) + slow(5) * 3 + slip;
      const BW = BW0 + e(3, 1.6), BH = BH0 + e(4, 1.6);
      c.strokeStyle = 'rgba(20,24,20,.78)'; c.lineWidth = .6; c.strokeRect(X0, Y0, BW, BH);
      if (jr(13) > .95) { c.strokeStyle = 'rgba(20,24,20,.35)'; c.strokeRect(X0 + jr(14) * 4, Y0 + jr(15) * 6, BW, BH); } // ghost of the last fix
      c.fillStyle = 'rgba(20,24,20,.8)'; c.fillRect(ox + q.sx - 1, oy + q.sy - 1, 2, 2);
      if (b.word >= 0 && wide) {
        // A title bar inside the box with a phrase from the project, and two quieter lines beneath.
        c.save(); c.beginPath(); c.rect(X0, Y0, BW, BH); c.clip();
        c.fillStyle = 'rgba(20,24,20,.7)'; c.fillRect(X0, Y0, BW, 12); c.fillStyle = '#eeeee8'; c.fillText(VOCAB[b.word], X0 + 3, Y0 + 9);
        c.fillStyle = 'rgba(20,24,20,.5)';
        for (let r = 1; r < 3 && 12 + r * 11 < BH; r++) c.fillText(VOCAB[(b.word + r) % VOCAB.length].toLowerCase(), X0 + 4 + (r % 2) * 6, Y0 + 12 + r * 11);
        c.restore();
      } else if (b.tag && wide) { const tw = c.measureText(b.tag).width + 6; c.fillStyle = 'rgba(20,24,20,.85)'; c.fillRect(X0, Y0 - 11, tw, 10); c.fillStyle = '#eeeee8'; c.fillText(b.tag, X0 + 3, Y0 - 3); }
      if (b.coords && wide) { const p = q.p; c.fillStyle = 'rgba(20,24,20,.5)'; c.fillText(`${(p[0] / (2 * aspect) + .5).toFixed(2)} / ${(.5 - p[1] / 2).toFixed(2)}`, ox + q.sx + 5, oy + q.sy + 10); }
    }
    c.globalAlpha = 1;
    // Guqin notation (jianzi) marks drift beside a few tracked features, then fade.
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], q = onScreen.get(m.id), age = clock - m.born;
      if (!q || age > m.life) { marks.splice(i, 1); continue; }
      c.globalAlpha = Math.max(0, Math.min(1, age / 900, (m.life - age) / 1200)) * .55;
      c.font = '13px "Songti SC","Noto Serif CJK SC",serif'; c.fillStyle = '#141614';
      c.fillText(m.ch, ox + q.sx + m.dx + Math.sin(clock / 1700 + i) * 3, oy + q.sy + m.dy + Math.cos(clock / 2100 + i) * 2);
    }
    c.globalAlpha = 1; c.font = '8px "Courier New", monospace';
    const tracks = { length: boxes.length }, squares = 0;
    c.restore();

    const tick = Math.floor(clock / 250);
    if (tick !== readTick) {
      readTick = tick;
      const deg = v.yaw * 180 / Math.PI;
      if (yawText) yawText.textContent = `X ${v.pan.toFixed(2)}  YAW ${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
      if (trkText) trkText.textContent = `TRK ${tracks.length + squares}`;
    }
    plate.dataset.frame = String(Math.round(clock));
  }

  if (img.complete && img.naturalWidth) build(); else img.addEventListener('load', build, { once: true });
  requestAnimationFrame(frame);
})();
