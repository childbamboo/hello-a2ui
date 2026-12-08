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
  const task = (i) => p.locator('.task').nth(i);
  // 1) One sentence to the user's own agent.
  await clickEl(p.locator('.suggest'));
  // Company agents answer with their own UI; one is blocked.
  await p.locator('.suggest').waitFor({ timeout: 30000 });
  await p.waitForTimeout(1500);
  // 2) Peek at what actually arrived: just components, no screens in the app.
  await clickEl(task(1).locator('.peek'));
  await p.waitForTimeout(2600);
  await clickEl(task(1).locator('.peek'));
  await p.waitForTimeout(500);
  // 3) Book / apply directly inside each company's UI.
  await clickEl(task(0).locator('button:has-text("¥118,000")'));
  await p.waitForTimeout(1800);
  await clickEl(task(1).locator('button:has-text("選ぶ")').first());
  await p.waitForTimeout(1100);
  await clickEl(task(3).locator('button:has-text("この内容で予約")'));
  await p.waitForTimeout(1500);
  // 4) Change the move date: every dependent company re-proposes.
  await clickEl(p.locator('.suggest'));
  await p.locator('.msg.agent:has-text("平日割")').waitFor({ timeout: 30000 });
  await p.waitForTimeout(2200);
  await clickEl(task(0).locator('button:has-text("¥92,000")').first());
  await p.waitForTimeout(1300);
  await clickEl(task(4).locator('button:has-text("予約")'));
  await p.waitForTimeout(1100);
  await clickEl(task(2).locator('button:has-text("申し込む")'));
  await p.waitForTimeout(3500);
  const v = p.video();
  await ctx.close(); await b.close();
  console.log(await v.path());
})();
