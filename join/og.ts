/** MKT-109 — draws the join host's share image once: npm run join:og → join/assets/og.png (1200x630). */
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { OG_HTML } from './render';

(async () => {
  const dir = path.join(__dirname, 'assets');
  const tmp = path.join(dir, '_og.html');
  fs.writeFileSync(tmp, OG_HTML);
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + tmp);
  await page.screenshot({ path: path.join(dir, 'og.png') });
  await b.close();
  fs.rmSync(tmp);
  console.log('wrote join/assets/og.png', fs.statSync(path.join(dir, 'og.png')).size, 'bytes');
})();
