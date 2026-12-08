// Renders diagram.html to a PNG for the LinkedIn post (1080x1350, 4:5).
// Run with the dev server up: node scripts/render-diagram.cjs <out.png>
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  await p.goto('http://localhost:5173/diagram.html');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  const over = await p.evaluate(() => document.querySelector('.sheet').scrollHeight - 1350);
  if (over > 0) console.error(`content overflows by ${over}px`);
  await p.locator('.sheet').screenshot({ path: process.argv[2] || 'diagram.png' });
  await b.close();
})();
