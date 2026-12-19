/** MKT-109 — draws the join host's two share images: npm run join:og → join/assets/og.png and og-login.png (1200x630). */
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { OG_HTML, OG_LOGIN_HTML, OG_PRO7_HTML } from './render';

(async () => {
  const dir = path.join(__dirname, 'assets');
  const tmp = path.join(dir, '_og.html');
  const b = await chromium.launch();
  for (const [file, html] of [['og.png', OG_HTML], ['og-login.png', OG_LOGIN_HTML], ['og-pro7.png', OG_PRO7_HTML]] as const) {
    fs.writeFileSync(tmp, html);
    const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto('file://' + tmp);
    await page.screenshot({ path: path.join(dir, file) });
    await page.close();
    console.log(`wrote join/assets/${file}`, fs.statSync(path.join(dir, file)).size, 'bytes');
  }
  await b.close();
  fs.rmSync(tmp);
})();
