// Records the demo video. Run with the dev server up: node scripts/record-demo.cjs <out-dir>
// The app is laid out at 1280x720 and scaled 1.5x into a 1920x1080 frame. A "camera"
// (a transform on #root) zooms in on one card at a time and back out to the whole screen.
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'demo-video';
const BASE = 1.5;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
  });
  await ctx.addInitScript((BASE) => {
    window.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = `html,body{overflow:clip;background:#f6f6f4}
        #root{width:1280px;height:720px;transform-origin:0 0;transform:translate(0px,0px) scale(${BASE});
        transition:transform .9s cubic-bezier(.65,0,.35,1)}`;
      document.head.appendChild(st);
      const c = document.createElement('div');
      c.id = '__cursor';
      c.style.cssText = 'position:fixed;left:900px;top:700px;width:22px;height:22px;border-radius:50%;background:rgba(249,115,22,.35);border:2px solid #f97316;pointer-events:none;z-index:99999;transform:translate(-50%,-50%);transition:transform .12s';
      document.body.appendChild(c);
      document.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => (c.style.transform = 'translate(-50%,-50%) scale(.6)'), true);
      document.addEventListener('mouseup', () => (c.style.transform = 'translate(-50%,-50%)'), true);
      window.__cam = { tx: 0, ty: 0, s: BASE };
    });
  }, BASE);
  const p = await ctx.newPage();
  await p.goto('http://localhost:5173/');
  await p.waitForTimeout(1200);

  /** Zoom so that the element fills the frame (null = whole screen). */
  async function camera(loc, maxScale = 2.6) {
    if (loc) await reveal(loc);
    await p.evaluate(
      ({ el, maxScale, BASE }) => {
        const root = document.getElementById('root');
        const cam = window.__cam;
        let next = { tx: 0, ty: 0, s: BASE };
        if (el) {
          const r = el.getBoundingClientRect();
          // Back to untransformed layout coordinates.
          const x = (r.left - cam.tx) / cam.s, y = (r.top - cam.ty) / cam.s;
          const w = r.width / cam.s, h = r.height / cam.s;
          const s = Math.min(maxScale, (1920 * 0.9) / w, (1080 * 0.82) / h);
          let tx = 960 - (x + w / 2) * s, ty = 560 - (y + h / 2) * s;
          tx = Math.min(0, Math.max(1920 - 1280 * s, tx));
          ty = Math.min(0, Math.max(1080 - 720 * s, ty));
          next = { tx, ty, s };
        }
        window.__cam = next;
        root.style.transform = `translate(${next.tx}px,${next.ty}px) scale(${next.s})`;
      },
      { el: loc ? await loc.elementHandle() : null, maxScale, BASE },
    );
    await p.waitForTimeout(1000);
  }
  /** Scroll only the project column (scrollIntoView would also scroll the scaled page). */
  async function reveal(loc) {
    await loc.evaluate((el) => {
      const main = document.querySelector('.main');
      const s = window.__cam.s;
      const r = el.getBoundingClientRect(), m = main.getBoundingClientRect();
      const top = (r.top - m.top) / s, bottom = (r.bottom - m.top) / s, h = m.height / s;
      if (bottom > h) main.scrollTop += Math.min(top, bottom - h + 12);
      else if (top < 0) main.scrollTop += top - 12;
    });
    await p.waitForTimeout(150);
  }
  async function clickEl(loc) {
    const bb = await loc.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 25 });
    await p.waitForTimeout(300);
    await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up();
  }
  const task = (i) => p.locator('.task').nth(i);

  // 1) One sentence to the user's own agent. Company UIs arrive (whole screen).
  await clickEl(p.locator('.suggest'));
  await task(4).locator('button:has-text("予約")').waitFor({ timeout: 30000 });
  await p.waitForTimeout(700);

  // Close-up: what arrived is just components.
  await camera(task(1));
  await clickEl(task(1).locator('.peek'));
  await p.waitForTimeout(1900);
  await clickEl(task(1).locator('.peek'));
  await p.waitForTimeout(300);
  if (await p.locator('.json').count()) throw new Error('JSON peek did not close');

  // Close-up: book on the mover's price matrix; it becomes a checklist.
  await camera(task(0), 2.2);
  await clickEl(task(0).locator('button:has-text("¥118,000")'));
  await p.waitForTimeout(1700);

  // 2) The broker that asks for My Number is rejected before rendering.
  await p.locator('.task.st-blocked').waitFor({ timeout: 30000 });
  await camera(null);
  await p.waitForTimeout(400);
  await camera(p.locator('.task.st-blocked'));
  await p.waitForTimeout(2400);
  await camera(null);

  // Settle two more from the overview.
  await clickEl(task(1).locator('button:has-text("選ぶ")').first());
  await p.waitForTimeout(700);
  await reveal(task(3));
  await clickEl(task(3).locator('button:has-text("この内容で予約")'));
  await p.waitForTimeout(1000);

  // 3) Change the move date: every dependent company re-proposes (whole screen).
  await p.locator('.main').evaluate((el) => el.scrollTo({ top: 0 }));
  await clickEl(p.locator('.suggest'));
  await p.locator('.msg.agent:has-text("平日割")').waitFor({ timeout: 30000 });
  await p.waitForTimeout(1200);
  await clickEl(task(0).locator('button:has-text("¥92,000")').first());
  await p.waitForTimeout(900);
  await clickEl(task(2).locator('button:has-text("申し込む")'));
  await p.waitForTimeout(700);
  await reveal(task(4));
  await clickEl(task(4).locator('button:has-text("予約")'));
  await p.waitForTimeout(800);
  await p.locator('.main').evaluate((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
  await p.waitForTimeout(2500);
  const v = p.video();
  await ctx.close(); await b.close();
  console.log(await v.path());
})();
