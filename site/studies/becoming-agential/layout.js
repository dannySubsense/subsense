// Layout: the narrative of the slide deck told through its images. A rail of photographs scrolls on
// the right; choosing one (by click, scroll or arrow keys) brings it into the field and sets that
// chapter's text on the grid around it. Chapter content and placement live in narrative.json.
(async () => {
  const rail = document.querySelector('#rail'), focus = document.querySelector('#focus'), blocks = document.querySelector('#blocks'), count = document.querySelector('#count');
  const focusImg = focus.querySelector('img'), focusCap = focus.querySelector('figcaption');
  const data = await (await fetch('narrative.json')).json();
  const chapters = data.chapters, total = String(chapters.length).padStart(2, '0');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = null, busy = false; // null until the opening is first set

  const thumbs = chapters.map((ch, i) => {
    const b = document.createElement('button');
    b.className = 'thumb'; b.type = 'button'; b.setAttribute('aria-label', `${String(i + 1).padStart(2, '0')}: ${ch.caption}`);
    b.innerHTML = `<span class="n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><img src="assets/rail/${ch.image}.jpg" alt="" loading="lazy">`;
    b.addEventListener('click', () => go(i === current ? -1 : i));
    rail.append(b);
    return b;
  });

  const place = (el, p) => { el.style.setProperty('--c', p.c); el.style.setProperty('--s', p.s); el.style.setProperty('--t', p.t); };
  function setBlocks(list) {
    blocks.replaceChildren(...list.map((b, i) => {
      const el = document.createElement('p');
      el.className = `block ${b.kind || 'head'}${b.flip ? ' flip' : ''}`;
      el.textContent = b.text; place(el, b);
      setTimeout(() => el.classList.add('in'), reduced ? 0 : 260 + i * 140);
      return el;
    }));
  }

  function go(i) {
    if (busy || i === current) return;
    current = i;
    rail.classList.toggle('selecting', i >= 0);
    thumbs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-pressed', String(k === i)); });
    count.textContent = `${i >= 0 ? String(i + 1).padStart(2, '0') : '00'} / ${total}`;
    if (i < 0) { focus.hidden = true; setBlocks(data.intro); return; }
    const ch = chapters[i], thumb = thumbs[i];
    thumb.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    // The image travels out of the rail into its place on the grid.
    const from = thumb.getBoundingClientRect();
    focusImg.src = `assets/rail/${ch.image}.jpg`; focusImg.alt = ch.alt; focusCap.textContent = `${String(i + 1).padStart(2, '0')} / ${ch.caption}`;
    focus.hidden = false; place(focus, ch.focus);
    if (!reduced && matchMedia('(min-width: 761px)').matches) {
      busy = true;
      const to = focus.getBoundingClientRect(), sx = from.width / to.width;
      focus.classList.add('flying');
      focus.style.transformOrigin = '0 0';
      focus.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx})`;
      focus.style.opacity = '.4';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        focus.classList.remove('flying');
        focus.style.transition = 'transform .75s cubic-bezier(.2,.7,.1,1), opacity .5s ease';
        focus.style.transform = ''; focus.style.opacity = '';
        setTimeout(() => { focus.style.transition = ''; busy = false; }, 780);
      }));
    }
    setBlocks(ch.blocks);
  }

  // Moving through the work: wheel or arrow keys step through the chapters in the deck's order.
  let wheelLock = 0;
  document.querySelector('.canvas').addEventListener('wheel', e => {
    if (matchMedia('(max-width: 760px)').matches) return;
    e.preventDefault();
    const now = performance.now(); if (now < wheelLock || Math.abs(e.deltaY) < 8) return;
    wheelLock = now + 700;
    go(Math.max(-1, Math.min(chapters.length - 1, (current ?? -1) + (e.deltaY > 0 ? 1 : -1))));
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(chapters.length - 1, (current ?? -1) + 1)); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(-1, (current ?? -1) - 1)); }
    if (e.key === 'Escape') go(-1);
  });

  go(-1);
  document.body.dataset.ready = 'true';
})();
