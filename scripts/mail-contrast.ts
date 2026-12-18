/** Every word of a rendered email must stand out from what is behind it: 4.5 to 1, or 3 to 1 for large type. A dimmed miss (#8F8AB0) must pass too. */
import type { Page } from 'playwright';
export const faint = (page: Page): Promise<string[]> => page.evaluate(`(() => {
  const rgb = c => (c.match(/[\\d.]+/g) || []).map(Number), lum = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const bad = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = walk.nextNode());) {
    const word = t.nodeValue.replace(/[\\s\\u00a0\\u26a1]|\\ud83d\\udd12/g, ''), el = t.parentElement; if (!word || !el.getClientRects().length || el.closest('[style*="max-height:0"]')) continue;
    let b = el, bg = [255, 255, 255]; for (; b; b = b.parentElement) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length === 3 || c[3] === 1) { bg = c; break; } }
    const s = getComputedStyle(el), a = lum(rgb(s.color)), z = lum(bg), r = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05), px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.6 && +s.fontWeight >= 700);
    if (r < (big ? 3 : 4.5)) bad.push(word.slice(0, 30) + ' ' + r.toFixed(1));
  }
  return bad;
})()`);
