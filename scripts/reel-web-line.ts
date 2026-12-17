/**
 * LAUNCH-1 section 5b: "WEB APP OPEN" in the first three seconds of every reel, and the three lines on its end card. Typed text.
 * Built by every assembler through webLine(); null while FB_SITE_LINK_LIVE is off, and then the reel is made exactly as before.
 *   --web-line-preview on an assembler   builds one with the lines into a file of its own name, whatever the switch says
 *   npx tsx scripts/reel-web-line.ts <open.png> <card.png>   draws the two plates
 */
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FB_SITE_LINK_LIVE, REEL_CARD_LINES, REEL_CARD_PRO_WEEK, REEL_OPEN_LINE } from '../constants/searchSite';

export const OPEN_UNTIL = 3.0;
/** The end card's own words have settled this long after it arrives; the three lines come in then. */
export const CARD_AFTER = 2.6;
export const WEB_LINE_PREVIEW = process.argv.includes('--web-line-preview');
export const webLineSuffix = WEB_LINE_PREVIEW ? '_webline_preview' : '';

/** The two overlays as a graph: `video` in, `out` out. Pure: tested. */
export function webLineGraph(first: number, video: string, out: string, total: number, cardAt: number): string {
  const at = +(cardAt + CARD_AFTER).toFixed(2);
  if (at > total - 1.5) throw new Error(`ABORT: the end card is too short for the web app lines (card at ${cardAt}s of ${total}s).`);
  return `[${first}:v]format=rgba,fade=t=out:st=${(OPEN_UNTIL - 0.25).toFixed(2)}:d=0.25:alpha=1[wlo];` +
    `[${first + 1}:v]format=rgba,fade=t=in:st=${at}:d=0.35:alpha=1[wlc];` +
    `[${video}][wlo]overlay=0:0:enable='lt(t,${OPEN_UNTIL})'[wl1];[wl1][wlc]overlay=0:0:enable='gte(t,${at})',format=yuv420p[${out}];`;
}

/** Null while the switch is off. `first` is the number of inputs the assembler already has: these two come after them. */
export function webLine(total: number, cardAt: number, first: number, video: string, dir: string): { inputs: string; graph: string; out: string } | null {
  if (!FB_SITE_LINK_LIVE && !WEB_LINE_PREVIEW) return null;
  const open = join(dir, '_webline_open.png'), card = join(dir, '_webline_card.png');
  execSync(`npx tsx scripts/reel-web-line.ts "${open}" "${card}"`, { stdio: 'inherit' });
  return { inputs: [open, card].map(f => `-loop 1 -framerate 60 -t ${total} -i "${f}" `).join(''), graph: webLineGraph(first, video, 'wlv', total, cardAt), out: 'wlv' };
}

/** PRO-WEEK-1: is the launch offer window open now (public.pro_week_window, the app's public key)? Closed on any error. */
export async function proWeekOpenNow(): Promise<boolean> {
  try {
    const env = readFileSync(resolve('.env'), 'utf8');
    const url = env.match(/EXPO_PUBLIC_SUPABASE_URL=(\S+)/)?.[1], key = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)?.[1];
    if (!url || !key) return false;
    const r = await fetch(`${url}/rest/v1/rpc/pro_week_window`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok && ((await r.json()) as { open?: boolean } | null)?.open === true;
  } catch { return false; }
}

async function draw(open: string, card: string): Promise<void> {
  const font = resolve('node_modules/@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf');
  if (!existsSync(font)) throw new Error('ABORT: JetBrains Mono is missing.');
  const page = (body: string) => `<!doctype html><html><head><style>@font-face{font-family:JBM;src:url('file://${font}');font-weight:700}
    html,body{margin:0;width:1080px;height:1920px;background:transparent;font-family:JBM;font-weight:700;color:#fff;text-align:center}
    .p{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;background:rgba(8,10,22,.86);border-radius:16px}</style></head><body>${body}</body></html>`;
  const [a, b] = REEL_CARD_LINES;
  const c = process.env.REEL_PRO_WEEK === '1' || (process.env.REEL_PRO_WEEK !== '0' && await proWeekOpenNow()) ? REEL_CARD_PRO_WEEK : REEL_CARD_LINES[2];
  console.log(`web app line: end card "${c}"`);
  const sheets: [string, string][] = [
    // Lower third, above the place Facebook prints the caption.
    [open, `<div class="p" style="top:1462px;padding:22px 34px;border:2px solid #2BFFD0;font-size:38px;letter-spacing:2px">${REEL_OPEN_LINE}</div>`],
    [card, `<div class="p" style="top:1496px;padding:22px 44px"><div style="font-size:32px;letter-spacing:4px;color:#2BFFD0">${a}</div><div style="font-size:50px;letter-spacing:3px;margin:10px 0">${b}</div><div style="font-size:32px;letter-spacing:4px;color:#FBBF24">${c}</div></div>`],
  ];
  const browser = await chromium.launch();
  for (const [file, html] of sheets) {
    const tmp = join(tmpdir(), `webline-${process.pid}.html`); writeFileSync(tmp, page(html));
    const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.goto(`file://${tmp}`); await p.evaluate(() => document.fonts.ready);
    const ok = await p.evaluate(() => { const r = document.querySelector('.p')!.getBoundingClientRect(); return document.fonts.check('700 30px JBM') && r.left >= 40 && r.right <= 1040; });
    await p.screenshot({ path: file, omitBackground: true }); await p.close(); rmSync(tmp, { force: true });
    if (!ok) throw new Error('ABORT: the web app line lost its font or runs off the frame.');
  }
  await browser.close();
}
if (require.main === module) void draw(process.argv[2], process.argv[3]).catch(e => { console.error(String(e)); process.exit(1); });
