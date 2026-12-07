// Layout inspection for the Becoming Agential page: at several desktop screen sizes, open every chapter and
// report any text or picture that overlaps another, or runs past the page's own area.
// Usage: node scripts/inspect-layout.mjs [base URL]   (default: the local preview server)
import { chromium } from '@playwright/test';

const base = process.argv[2] || 'http://127.0.0.1:4173/subsense/becoming-agential/';
const sizes = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [2560, 1080], [3054, 1263], [3054, 1207]];
// The point cloud is switched off (no WebGL): it does not affect the layout and would only slow the check.
const browser = await chromium.launch({ args: ['--disable-3d-apis'] });
let problems = 0;
for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  await page.goto(base); await page.waitForSelector('body[data-ready="true"]', { state: 'attached' });
  const count = await page.locator('.chapter').count();
  for (let k = 0; k < count; k++) {
    if (k) await page.locator('.thumb').nth(k - 1).click(); else await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    // Wait for pictures in this chapter to have their real size (a video's poster sizes it until a frame arrives).
    await page.waitForFunction(() => [...document.querySelectorAll('.chapter.in img')].every(i => i.complete && i.naturalWidth), null, { timeout: 8000 }).catch(() => {});
    // A plate taller than the page scrolls: check it scrolled to its end.
    await page.evaluate(() => { const c = document.querySelector('.chapter.in'); if (c.classList.contains('tall')) c.scrollTop = c.scrollHeight; });
    const found = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.chapter.in .block, .chapter.in .focus img, .chapter.in .focus video, .chapter.in .mark, .chapter.in figcaption')]
        .filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
        .map(e => {
          const r = e.getBoundingClientRect();
          const name = e.tagName === 'IMG' ? `image ${e.getAttribute('src').split('/').pop()}` : e.tagName === 'VIDEO' ? `video ${e.getAttribute('src').split('/').pop()}`
            : `text “${e.textContent.trim().slice(0, 28)}”`;
          return { name, l: r.left, t: r.top, r: r.right, b: r.bottom };
        }).filter(r => r.r - r.l > 2 && r.b - r.t > 2);
      const area = document.querySelector('.canvas').getBoundingClientRect(), out = [];
      // A grain or ground layer wider or taller than its picture shows as a grey bar beside it.
      for (const shot of document.querySelectorAll('.chapter.in .shot')) {
        const m = shot.querySelector('img, video'); if (!m) continue;
        const a = shot.getBoundingClientRect(), b = m.getBoundingClientRect(), pad = shot.querySelector('img[src$=".svg"]') ? 20 : 3;
        if (a.width - b.width > pad || a.height - b.height > pad) out.push(`bar beside ${m.getAttribute('src').split('/').pop()} (${Math.round(a.width - b.width)}×${Math.round(a.height - b.height)} px)`);
      }
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        if (a.b > innerHeight - 48 || a.r > area.right + 2 || a.t + document.querySelector('.chapter.in').scrollTop < 0) out.push(`${a.name} runs past the page area`);
        for (let j = i + 1; j < items.length; j++) {
          const b = items[j], w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
          if (w > 3 && h > 3) out.push(`${a.name} overlaps ${b.name}`);
        }
      }
      return out;
    });
    for (const f of found) { problems++; console.log(`${width}×${height}  ${String(k).padStart(2, '0')}  ${f}`); }
  }
  await page.close();
}
await browser.close();
console.log(problems ? `${problems} layout problems.` : 'No overlaps at any size.');
process.exit(problems ? 1 : 0);
