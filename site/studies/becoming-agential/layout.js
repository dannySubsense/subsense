// The narrative one chapter at a time, in order, changing in place. Wheel, arrow keys, the rail and the
// walkthrough move through it; on a phone the chapters stack and scroll. The rail is the index. Content lives in narrative.json.
(async () => {
  const canvas = document.querySelector('#canvas'), rail = document.querySelector('#rail'), count = document.querySelector('#count');
  const data = await (await fetch('narrative.json')).json();
  const chapters = data.chapters, pad = n => String(n).padStart(2, '0'), total = pad(chapters.length);
  const place = (el, p) => { el.style.setProperty('--c', p.c); el.style.setProperty('--s', p.s); el.style.setProperty('--t', p.t); };
  const blocks = list => list.map((b, i) => {
    const el = document.createElement('p');
    el.className = `block ${b.kind || 'head'}${b.flip ? ' flip' : ''}`; el.textContent = b.text; place(el, b); if (b.measure) el.style.maxWidth = b.measure; if (b.narrow) { el.classList.add('narrow-shift'); el.style.setProperty('--cn', b.narrow.c); el.style.setProperty('--sn', b.narrow.s); }
    el.style.setProperty('--d', `${260 + i * 140}ms`);
    return el;
  });
  // A picture in its grain wrapper, or a silent looping screen recording that plays while its chapter is open.
  function media(it) {
    const shot = document.createElement('span'); shot.className = 'shot';
    if (it.loop) {
      const v = document.createElement('video');
      Object.assign(v, { src: `assets/${it.loop}.mp4`, poster: `assets/rail/${it.loop}.jpg`, muted: true, loop: true, playsInline: true, preload: 'metadata' });
      v.setAttribute('aria-label', it.alt); v.dataset.loop = ''; shot.append(v);
    } else { const im = new Image(); im.src = `assets/rail/${it.img.includes('.') ? it.img : it.img + '.jpg'}`; im.alt = it.alt || ''; im.loading = 'lazy'; shot.append(im); }
    return shot;
  }
  function section(blockList, ch) {
    const s = document.createElement('section'); s.className = 'chapter'; if (ch?.center) s.dataset.center = 'true';
    const inner = document.createElement('div'); inner.className = 'inner'; s.append(inner);
    if (ch) {
      s.setAttribute('aria-label', ch.label);
      const fig = document.createElement('figure'); fig.className = 'focus'; if (ch.focus) place(fig, ch.focus);
      if (ch.stack) {
        // Rows of pictures and silent screen-recording loops, one above another, each row kept to its share of the height.
        fig.classList.add('stack'); fig.style.setProperty('--rows', ch.stack.length);
        ch.stack.forEach(items => { const row = document.createElement('div'); row.className = 'row'; items.forEach(it => row.append(media(it))); fig.append(row); });
      } else if (ch.video) {
        const v = document.createElement('video');
        Object.assign(v, { src: ch.video.src, poster: ch.video.poster, controls: true, preload: 'metadata', playsInline: true, loop: !!ch.video.loop }); v.dataset.main = ''; v.setAttribute('aria-label', ch.alt[0]);
        fig.append(v);
      } else if (ch.stop) {
        // Stop motion: one frame, the positions cut in turn; the programmed joint values beside it follow along.
        // All frames sit in the page from the start, one over another; only the current one is visible.
        fig.classList.add('stop'); fig.innerHTML = `<span class="shot">${ch.stop.frames.map(n => `<img src="assets/rail/${n}.jpg" alt="">`).join('')}</span><span class="mark"></span>`;
        fig.querySelector('img').alt = ch.alt[0];
        const code = document.createElement('div'); code.className = 'block code'; place(code, ch.code); code.style.setProperty('--d', '200ms');
        code.innerHTML = `<p class="code-k"></p><pre class="code-cols"></pre>${ch.code.rows.map(() => '<pre class="code-row"></pre>').join('')}`;
        code.querySelector('.code-k').textContent = ch.code.head; code.querySelector('.code-cols').textContent = ch.code.cols;
        code.querySelectorAll('.code-row').forEach((r, k) => { r.textContent = ch.code.rows[k]; });
        inner.append(code);
        s.stop = { fig, code, frames: ch.stop.frames, marks: ch.stop.marks };
      } else {
        const row = document.createElement('div'); row.className = 'imgs';
        ch.images.forEach((name, k) => {
          const cell = document.createElement('div'); cell.className = 'cell';
          cell.innerHTML = `<span class="shot"><img src="assets/rail/${name}.jpg" alt="" loading="lazy"></span>${ch.marks ? `<span class="mark">${ch.marks[k]}</span>` : ''}`;
          cell.querySelector('img').alt = ch.alt[k] || '';
          // A diagram read element by element: all but one element dimmed, the lit one stepping along.
          if (ch.steps && k === 0) {
            const st = document.createElement('span'); st.className = 'steps'; st.setAttribute('aria-hidden', 'true');
            ch.steps.forEach(([a, b]) => { const m = document.createElement('span'); m.style.left = `${a}%`; m.style.width = `${b - a}%`; st.append(m); });
            cell.querySelector('.shot').append(st); s.steps = st;
          }
          row.append(cell);
        });
        fig.append(row);
      }
      if (ch.focus?.match) fig.classList.add('match');
      if (ch.focus) inner.append(fig);
    }
    // The apparatus as separate elements set on the grid, each named beneath in small type.
    // With a row, they stand side by side on one ground line, all at one scale: `w` is the element's real width in centimetres.
    const row = ch?.row && Object.assign(document.createElement('div'), { className: 'focus lineup' });
    if (row) { place(row, ch.row); inner.append(row); }
    (ch?.parts || []).forEach(x => {
      const f = document.createElement('figure'); f.className = row ? 'part' : 'focus part';
      if (row) f.style.width = `calc(${x.w} * var(--u))`; else { place(f, x); f.style.setProperty('--h', `${x.h}svh`); }
      const im = new Image(); im.src = x.part; im.alt = x.alt; f.append(im);
      const k = document.createElement('figcaption'); k.textContent = x.label; f.append(k); (row || inner).append(f);
    });
    if (ch?.stepParts) s.parts = [...inner.querySelectorAll('.part')];
    // A further picture set on the grid by itself.
    (ch?.extras || []).forEach(x => { const f = document.createElement('figure'); f.className = 'focus extra'; place(f, x); f.append(media(x)); inner.append(f); });
    inner.append(...blocks(blockList));
    canvas.append(s); return s;
  }
  const sections = [section(data.opening), ...chapters.map(ch => section(ch.blocks, ch))];
  let stepper = 0, tick = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => matchMedia('(max-width: 760px)').matches;
  const go = k => { k = Math.max(0, Math.min(sections.length - 1, k)); if (phone()) sections[k].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); else setCurrent(k); };

  const thumbs = chapters.map((ch, i) => {
    const b = document.createElement('button');
    b.className = 'thumb'; b.type = 'button'; b.setAttribute('aria-label', `${pad(i + 1)}: ${ch.label}`);
    b.innerHTML = `<span class="n" aria-hidden="true">${pad(i + 1)}</span><img src="${ch.thumb || 'assets/rail/' + (n => n.includes('.') ? n : n + '.jpg')(ch.video ? ch.video.thumb : ch.images[0])}" alt="" loading="lazy">`;
    b.addEventListener('click', () => { stopWalk(); go(i + 1); });
    rail.append(b); return b;
  });

  // Sound: on unless the visitor turns it off. A browser plays sound only after a click or key on the page, so the
  // first one anywhere brings the film's sound in; the button says what is actually heard.
  let sound = true;
  const soundButton = document.querySelector('#sound');
  const mainVideo = () => sections[current]?.querySelector('video[data-main]');
  const syncSound = () => { if (!soundButton) return; const v = mainVideo();
    soundButton.textContent = !sound ? 'Sound off' : v && v.muted ? 'Sound ▸ click to hear' : 'Sound on'; soundButton.setAttribute('aria-pressed', String(sound)); };
  const unmute = () => { const v = mainVideo(); if (v && sound) { v.muted = false; v.play().catch(() => {}); } syncSound(); };
  soundButton?.addEventListener('click', e => { e.stopPropagation(); const v = mainVideo(); sound = !(sound && v && !v.muted); if (v) { v.muted = !sound; if (sound) v.play().catch(() => {}); } syncSound(); });
  ['pointerdown', 'keydown', 'touchend'].forEach(t => addEventListener(t, e => { if (e.target !== soundButton) unmute(); }, { capture: true }));

  // The current chapter is shown; the rail follows. On a phone, the chapter filling most of the screen is current.
  let current = -1, railTouched = 0;
  function setCurrent(k) {
    if (k === current) return;
    // The chapter being left: its text goes at once, its picture slides left, off the frame.
    const prev = sections[current];
    if (prev && !phone() && !reduced) { prev.classList.add('out'); clearTimeout(prev._out); prev._out = setTimeout(() => prev.classList.remove('out'), 520); }
    current = k; tune(k);
    sections.forEach((s, j) => { s.classList.toggle('in', j === k); s.toggleAttribute('inert', !phone() && j !== k); });
    sections[k].scrollTop = 0;
    sections.forEach((s, j) => s.querySelectorAll('video[data-loop]').forEach(v => { if (j === k && !reduced) v.play().catch(() => {}); else v.pause(); }));
    // The performance film starts by itself with its sound; where the browser refuses sound without a click, it starts muted.
    sections.forEach((s, j) => s.querySelectorAll('video[data-main]').forEach(v => {
      if (j !== k) { v.pause(); return; }
      v.muted = !sound; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }).finally(syncSound);
    }));
    rail.classList.add('selecting');
    thumbs.forEach((t, j) => { const on = j === k - 1; t.classList.toggle('on', on); if (on) t.setAttribute('aria-current', 'step'); else t.removeAttribute('aria-current'); });
    if (k > 0 && performance.now() - railTouched > 1500) { const t = thumbs[k - 1]; rail.scrollTo({ top: t.offsetTop - rail.clientHeight / 2 + t.offsetHeight / 2, behavior: reduced ? 'auto' : 'smooth' }); }
    stepper = 0; sections[k]?.querySelectorAll('.cell').forEach((c, j) => c.classList.toggle('lit', j === 0));
    if (sections[k]?.stop) showStop(sections[k], 0);
    if (sections[k]?.parts) sections[k].parts.forEach((e, j) => e.classList.toggle('lit', j === 0));
    if (sections[k]?.steps) [...sections[k].steps.children].forEach((e, j) => e.classList.toggle('lit', j === 0));
    count.textContent = k > 0 ? `${pad(k)} / ${total}  ${chapters[k - 1].label}` : '';
  }
  const ratios = new Map();
  const io = new IntersectionObserver(entries => {
    if (!phone()) return;
    entries.forEach(e => ratios.set(e.target, e.intersectionRatio));
    let best = 0, bestR = -1; sections.forEach((s, j) => { const r = ratios.get(s) || 0; if (r > bestR) { bestR = r; best = j; } });
    setCurrent(best);
  }, { threshold: [0, .25, .5, .75, 1] });
  sections.forEach(s => io.observe(s));

  // A sequence of pictures (the pluck: start, down, finish) steps through its frames while its chapter is open.
  function showStop(sec, j) {
    const st = sec.stop; if (!st) return;
    st.fig.querySelectorAll('.shot img').forEach((im, k) => im.classList.toggle('on', k === j)); st.fig.querySelector('.mark').textContent = st.marks[j];
    st.code.querySelectorAll('.code-row').forEach((r, k) => r.classList.toggle('lit', k === j));
  }
  setInterval(() => {
    const cur = sections[current]; if (!cur) return;
    if (cur.stop) { stepper = (stepper + 1) % cur.stop.frames.length; showStop(cur, stepper); return; }
    if (cur.parts) { if (++tick % 3) return; stepper = (stepper + 1) % cur.parts.length; cur.parts.forEach((e, j) => e.classList.toggle('lit', j === stepper)); return; }
    if (cur.steps) { if (++tick % 2) return; const m = cur.steps.children; stepper = (stepper + 1) % m.length; [...m].forEach((e, j) => e.classList.toggle('lit', j === stepper)); return; }
    const cells = cur.querySelectorAll('.cell'); if (cells.length < 2) return;
    stepper = (stepper + 1) % cells.length; cells.forEach((c, j) => c.classList.toggle('lit', j === stepper));
  }, 700);

  // Walkthrough: the story plays itself, a chapter at a time, until the reader takes over.
  const walk = document.querySelector('#walk');
  let walking = !reduced, timer = 0;
  const dwell = k => { const words = (k ? chapters[k - 1].blocks : data.opening).reduce((n, b) => n + b.text.split(/\s+/).length, 0); return Math.min(22000, 6000 + words * 170); };
  function schedule(k = current) { clearTimeout(timer); if (walking && k < sections.length - 1) timer = setTimeout(() => { go(k + 1); schedule(k + 1); }, dwell(k)); }
  function setWalk(on) { walking = on; walk.setAttribute('aria-pressed', String(on)); walk.textContent = on ? 'Walkthrough ■ stop' : 'Walkthrough ▶ play'; schedule(); }
  function stopWalk() { if (walking) setWalk(false); }
  walk.addEventListener('click', () => setWalk(!walking));
  // The wheel over the rail scrolls the rail only. Over the page, one wheel gesture moves one plate: a step is taken
  // only after the wheel has been still for a moment, however long the gesture's tail runs. A plate taller than the
  // page scrolls first; the wheel moves on to the next plate only from its end.
  let wheelQuiet = 0;
  // Chrome scrolls a plate before the page's own wheel listener runs; a listener on the plate itself runs first and
  // keeps where the plate stood when the wheel turned.
  sections.forEach(s => s.addEventListener('wheel', () => { s.wheelTop = s.scrollTop; }, { passive: false }));
  const scrolls = (dir, top) => { const s = sections[current]; top ??= s.scrollTop; return s.classList.contains('tall') && (dir > 0 ? top + s.clientHeight < s.scrollHeight - 1 : top > 0); };
  addEventListener('wheel', e => {
    stopWalk(); if (phone()) return;
    if (rail.contains(e.target)) { railTouched = performance.now(); return; }
    const now = performance.now(), fresh = now > wheelQuiet; wheelQuiet = now + 260;
    if (fresh && Math.abs(e.deltaY) >= 4 && !scrolls(e.deltaY > 0 ? 1 : -1, sections[current].wheelTop)) go(current + (e.deltaY > 0 ? 1 : -1));
  }, { passive: true });
  addEventListener('touchstart', stopWalk, { passive: true });
  addEventListener('keydown', e => {
    if (e.target === walk) return; stopWalk(); if (phone()) return;
    const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ' ': 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (step) { e.preventDefault(); if (scrolls(step)) sections[current].scrollBy({ top: step * sections[current].clientHeight * .8, behavior: reduced ? 'auto' : 'smooth' }); else go(current + step); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(sections.length - 1);
  });
  // Text never runs into what is below it: where a block wraps longer than its place allows, the text and pictures
  // under it in the same columns move down just enough.
  function settle() {
    if (phone()) { document.querySelectorAll('.focus.match').forEach(f => { f.classList.remove('below'); f.closest('.chapter').classList.remove('tall'); f.style.left = f.style.top = f.style.width = f.style.paddingBottom = ''; }); return; }
    sections.forEach(sec => {
      const bl = [...sec.querySelectorAll('.block, .focus.extra')]; bl.forEach(b => { b.style.marginTop = '0px'; });
      const placed = [];
      bl.sort((a, b) => a.offsetTop - b.offsetTop).forEach(b => {
        let r = b.getBoundingClientRect();
        for (let moved = true; moved;) {
          moved = false;
          for (const p of placed) {
            if (Math.min(r.right, p.right) - Math.max(r.left, p.left) > 4 && r.top < p.bottom + 12 && r.bottom > p.top) {
              b.style.marginTop = `${parseFloat(b.style.marginTop) + p.bottom + 12 - r.top}px`; r = b.getBoundingClientRect(); moved = true;
            }
          }
        }
        placed.push(r);
      });
      // A film marked to match runs from the top of the text to the bottom of the text, as far as its column allows,
      // and is never narrower than the text block. It keeps at least --gap from the text. When it does not fit beside
      // the text, it slides left, as far as the page's left edge, and then shrinks, down to the text block's width.
      // Narrower than that, it moves below the text, --gap under it, exactly as wide as the text block; where that runs
      // past the page, the plate scrolls.
      sec.querySelectorAll('.focus.match').forEach(f => {
        const v = f.querySelector('video'); if (!v) return;
        f.classList.remove('below'); sec.classList.remove('tall'); f.style.left = f.style.top = f.style.width = f.style.paddingBottom = '';
        const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap')) || 0;
        const blocks = bl.filter(b => b.classList.contains('block')), end = Math.max(...blocks.map(b => b.offsetTop + b.offsetHeight)), room = f.clientWidth - 22;
        const beside = blocks.filter(b => b.offsetLeft > f.offsetLeft); if (!beside.length) return;
        const textLeft = Math.min(...beside.map(b => b.offsetLeft)), min = Math.max(...beside.map(b => b.offsetLeft + b.offsetWidth)) - textLeft;
        const clear = textLeft - gap - f.offsetLeft - v.offsetLeft, want = Math.max(min, Math.min(end - f.offsetTop, room * 9 / 16) * 16 / 9);
        const width = Math.min(want, clear + f.offsetLeft);
        v.style.maxHeight = 'none';
        if (width >= min) {
          if (width > clear) f.style.left = `${f.offsetLeft - (width - clear)}px`;
          if (width > room) f.style.width = `${width + 22}px`;
          v.style.height = `${width * 9 / 16}px`; return;
        }
        f.classList.add('below'); Object.assign(f.style, { left: `${textLeft}px`, top: `${end + gap}px`, width: `${min + 22}px` });
        v.style.height = `${min * 9 / 16}px`;
        if (f.offsetTop + f.offsetHeight > f.parentElement.clientHeight) { sec.classList.add('tall'); f.style.paddingBottom = '48px'; }
      });
      // A plate marked to centre moves its whole group down so the group's middle sits just above the page's middle.
      // When its film sits below the text, text and film make one column, which moves left to the page's middle.
      const inner = sec.querySelector('.inner');
      if (inner && sec.dataset.center) {
        inner.style.translate = '';
        const kids = [...inner.children].filter(e => e.offsetHeight), top = Math.min(...kids.map(e => e.offsetTop)), bottom = Math.max(...kids.map(e => e.offsetTop + e.offsetHeight));
        const shift = Math.max(0, Math.min(inner.clientHeight * .46 - (top + bottom) / 2, inner.clientHeight - 8 - bottom));
        const col = inner.querySelector('.focus.match.below'), across = col ? Math.min(0, inner.clientWidth / 2 - (col.offsetLeft + (col.offsetWidth - 22) / 2)) : 0;
        inner.style.translate = `${Math.round(across)}px ${Math.round(shift)}px`;
      }
    });
  }
  // Adjust mode (?tune in the address): the open plate's pieces with their column, span and top as numbers.
  // Changing a number moves the piece at once; the box below lists the values to copy back.
  function tune(k) {
    if (!/[?&]tune\b/.test(location.search) || phone()) return;
    let panel = document.querySelector('#tune');
    if (!panel) { panel = Object.assign(document.createElement('div'), { id: 'tune' }); document.body.append(panel); }
    const items = [...sections[k].querySelectorAll('.inner > .focus, .inner > .block')];
    const name = el => el.classList.contains('block') ? `text “${el.textContent.trim().slice(0, 18)}”` : el.querySelector('video') ? 'video' : el.classList.contains('lineup') ? 'row' : 'picture';
    const out = Object.assign(document.createElement('textarea'), { readOnly: true, rows: 6 });
    const write = () => { out.value = `plate ${pad(k)}\n` + items.map(el => `${name(el)}  c ${el.style.getPropertyValue('--c')}  s ${el.style.getPropertyValue('--s')}  t ${el.style.getPropertyValue('--t')}`).join('\n'); };
    panel.replaceChildren(Object.assign(document.createElement('b'), { textContent: `PLATE ${pad(k)} · column 1–12, span, top %` }));
    items.forEach(el => {
      const row = document.createElement('label'); row.append(name(el));
      [['c', 1, 12], ['s', 1, 12], ['t', 0, 95]].forEach(([key, lo, hi]) => {
        const v = parseFloat(el.style.getPropertyValue(`--${key}`)) || 0;
        const inp = Object.assign(document.createElement('input'), { type: 'number', min: lo, max: hi, value: v, title: key });
        inp.addEventListener('input', () => { el.style.setProperty(`--${key}`, key === 't' ? `${inp.value}%` : inp.value); el.classList.remove('narrow-shift'); settle(); write(); });
        row.append(` ${key} `, inp);
      });
      panel.append(row);
    });
    panel.append(out); write();
  }
  settle(); document.fonts?.ready.then(settle); addEventListener('resize', settle);
  setCurrent(0); setWalk(walking);
  document.body.dataset.ready = 'true';
})();
