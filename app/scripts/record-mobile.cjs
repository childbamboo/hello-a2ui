// Records the demo as a 4:5 portrait video for phones (LinkedIn feed).
// The app is laid out at 540x675 (its phone layout) and scaled 2x into 1080x1350.
// Run with the dev server up: node scripts/record-mobile.cjs <out-dir>
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'demo-video-mobile';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1080, height: 1350 },
    recordVideo: { dir: OUT, size: { width: 1080, height: 1350 } },
  });
  await ctx.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = `html,body{overflow:clip;background:#f4f2ed}
        #root{width:540px;height:675px;transform-origin:0 0;transform:scale(2)}`;
      document.head.appendChild(st);
      const c = document.createElement('div');
      c.id = '__tap';
      c.style.cssText = 'position:fixed;left:540px;top:1000px;width:44px;height:44px;border-radius:50%;background:rgba(249,115,22,.3);border:3px solid #f97316;pointer-events:none;z-index:99999;transform:translate(-50%,-50%);transition:transform .12s';
      document.body.appendChild(c);
      document.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => (c.style.transform = 'translate(-50%,-50%) scale(.6)'), true);
      document.addEventListener('mouseup', () => (c.style.transform = 'translate(-50%,-50%)'), true);
    });
  });
  const p = await ctx.newPage();
  await p.goto('http://localhost:5173/');
  await p.waitForTimeout(1200);

  async function tap(loc) {
    const bb = await loc.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 20 });
    await p.waitForTimeout(250);
    await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up();
  }
  /** Scroll the project column so the element sits near its top. */
  async function scrollTo(sel, smooth = true) {
    await p.locator('.main').evaluate(
      (el, { sel, smooth }) => {
        const t = sel ? el.querySelector(sel) : null;
        el.scrollTo({ top: t ? t.offsetTop - 10 : 0, behavior: smooth ? 'smooth' : 'auto' });
      },
      { sel, smooth },
    );
    await p.waitForTimeout(600);
  }
  const card = (id) => p.locator(`[data-task="${id}"]`);

  // Scene 1: one sentence; the companies' screens arrive; power and bank are settled by the agent.
  await tap(p.locator('.suggest'));
  await p.locator('.msg.agent:has-text("いつもの条件")').waitFor({ timeout: 30000 });
  await p.waitForTimeout(2200);

  // Scene 2: the price table is just components; a tap sends back only the value.
  await scrollTo('[data-task="mover"]');
  await tap(card('mover').locator('.peek'));
  await p.waitForTimeout(3200);
  await tap(card('mover').locator('button:has-text("¥118,000")'));
  await p.waitForTimeout(4400);

  // Scene 3: the broker asking for My Number is rejected before rendering.
  await p.locator('.task.st-blocked').waitFor({ timeout: 30000 });
  await scrollTo('.task.st-blocked');
  await p.waitForTimeout(3400);
  await tap(p.locator('.x-close'));
  await p.waitForTimeout(400);
  await scrollTo(null, false);

  // Scene 4: change the date; follow the companies as they re-check, top to bottom.
  const sug = p.locator('.suggest');
  await sug.waitFor({ timeout: 15000 });
  await sug.evaluate((e) => e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  await p.waitForTimeout(500);
  await tap(sug);
  const until = Date.now() + 9000;
  while (Date.now() < until && !(await p.locator('.notice').count())) {
    await p.locator('.main').evaluate((el) => {
      const u = el.querySelector('.st-updating');
      if (u) el.scrollTo({ top: Math.max(0, u.offsetTop - 120), behavior: 'smooth' });
    });
    await p.waitForTimeout(250);
  }
  await p.waitForTimeout(800);
  await scrollTo(null);
  await p.waitForTimeout(1600);
  await tap(card('mover').locator('button:has-text("¥92,000")').first());
  await p.waitForTimeout(4000);

  const v = p.video();
  await ctx.close(); await b.close();
  console.log(await v.path());
})();
