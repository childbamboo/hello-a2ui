const { chromium } = require('playwright');
const OUT = process.argv[2] || 'demo-video';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
  });
  await ctx.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div');
      c.id = '__cursor';
      c.style.cssText = 'position:fixed;left:640px;top:600px;width:22px;height:22px;border-radius:50%;background:rgba(249,115,22,.35);border:2px solid #f97316;pointer-events:none;z-index:99999;transform:translate(-50%,-50%);transition:transform .12s';
      document.body.appendChild(c); const st=document.createElement('style'); st.textContent='#root{zoom:1.5}'; document.head.appendChild(st);
      document.addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => c.style.transform = 'translate(-50%,-50%) scale(.6)', true);
      document.addEventListener('mouseup', () => c.style.transform = 'translate(-50%,-50%)', true);
    });
  });
  const p = await ctx.newPage();
  await p.goto('http://localhost:5173/');
  await p.waitForTimeout(1200);
  async function clickEl(loc) {
    await loc.scrollIntoViewIfNeeded();
    const bb = await loc.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 25 });
    await p.waitForTimeout(350);
    await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up();
  }
  await clickEl(p.locator('.cta'));
  await p.waitForFunction(() => document.querySelectorAll('button').length > 0 && [...document.querySelectorAll('button')].filter(b => b.textContent.includes('これにする')).length === 3, null, { timeout: 30000 });
  await p.waitForTimeout(2500);
  await clickEl(p.locator('button:has-text("これにする")').first());
  await p.locator('button:has-text("申請する")').waitFor({ timeout: 30000 });
  await p.waitForTimeout(1500);
  // Edit a bound field: the new value flows into the action context.
  const purpose = p.locator('.surface-wrap input[type="text"], .surface-wrap input:not([type])').first();
  await clickEl(purpose);
  await p.keyboard.press('End');
  await p.keyboard.type(' ＋ 見積提示', { delay: 90 });
  await p.waitForTimeout(800);
  await clickEl(p.locator('button:has-text("申請する")'));
  await p.locator('text=カレンダー').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(3500);
  const v = p.video();
  await ctx.close(); await b.close();
  console.log(await v.path());
})();
