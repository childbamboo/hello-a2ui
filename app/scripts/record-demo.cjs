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

  /** Zoom so that the given elements fill the frame (none = whole screen). */
  async function camera(locs, maxScale = 2.6) {
    const els = [];
    for (const l of locs ?? []) els.push(await l.elementHandle());
    await p.evaluate(
      ({ els, maxScale, BASE }) => {
        const root = document.getElementById('root');
        const cam = window.__cam;
        let next = { tx: 0, ty: 0, s: BASE };
        if (els.length) {
          // Union of the elements, back in untransformed layout coordinates.
          const rs = els.map((el) => el.getBoundingClientRect());
          const x0 = (Math.min(...rs.map((r) => r.left)) - cam.tx) / cam.s;
          const y0 = (Math.min(...rs.map((r) => r.top)) - cam.ty) / cam.s;
          const x1 = (Math.max(...rs.map((r) => r.right)) - cam.tx) / cam.s;
          const y1 = (Math.max(...rs.map((r) => r.bottom)) - cam.ty) / cam.s;
          const w = x1 - x0, h = y1 - y0;
          const s = Math.min(maxScale, (1920 * 0.94) / w, (1080 * 0.86) / h);
          let tx = 960 - (x0 + w / 2) * s, ty = 560 - (y0 + h / 2) * s;
          tx = Math.min(0, Math.max(1920 - 1280 * s, tx));
          ty = Math.min(0, Math.max(1080 - 720 * s, ty));
          next = { tx, ty, s };
        }
        window.__cam = next;
        root.style.transform = `translate(${next.tx}px,${next.ty}px) scale(${next.s})`;
      },
      { els, maxScale, BASE },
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

  // Close-up on the mover with the explanation panel: the price table is just components.
  const panel = p.locator('.explain');
  await camera([task(0).locator('.peek'), task(0).locator('button:has-text("¥118,000")'), panel.locator('.x-head'), panel.locator('.x-idle')], 2.4);
  await clickEl(task(0).locator('.peek'));
  await p.waitForTimeout(2800);
  // Booking: only the chosen value goes back; the mover answers with a checklist.
  await clickEl(task(0).locator('button:has-text("¥118,000")'));
  await p.waitForTimeout(1300);
  await camera([task(0).locator('.surface'), panel.locator('.x-body')], 2.2);
  await p.waitForTimeout(1800);

  // 2) The broker that asks for My Number is rejected before rendering.
  await p.locator('.task.st-blocked').waitFor({ timeout: 30000 });
  await camera(null);
  await p.waitForTimeout(300);
  await p.locator('.main').evaluate((el) => {
    const card = el.querySelector('.task.st-blocked');
    el.scrollTo({ top: card.offsetTop - 16 });
  });
  await p.waitForTimeout(300);
  await camera([p.locator('.task.st-blocked'), panel.locator('.x-lead')], 2.4);
  await p.waitForTimeout(3200);
  await p.locator('.main').evaluate((el) => el.scrollTo({ top: 0 }));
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
