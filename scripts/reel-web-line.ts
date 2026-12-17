/**
 * LAUNCH-1 section 5b: "WEB APP OPEN" in the first three seconds of every reel. Typed text.
 * REEL-WEB-02 (Ledger 12/17 2:35 AM): the reel then ENDS on two new beats, appended by webTail() after the assembler's encode:
 *   2.5 s of the real web app (Results, every state: scripts/reel-web-tail.ts films the built web app with the day's rows)
 *   2.5 s last card: the site address large, "SIGN IN FREE", and "7 DAYS OF PRO FREE" while the launch offer is open.
 * The three lines that used to sit on each reel's own end card are gone: the new last card says it.
 * Built by every assembler; null / no-op while FB_SITE_LINK_LIVE is off, and then the reel is made exactly as before.
 *   --web-line-preview on an assembler   builds one with the lines into a file of its own name, whatever the switch says
 *   npx tsx scripts/reel-web-line.ts <open.png>   draws the opening plate
 */
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FB_SITE_LINK_LIVE, REEL_OPEN_LINE } from '../constants/searchSite';

export const OPEN_UNTIL = 3.0;
/** The two appended beats, seconds each. */
export const TAIL_BEAT = 2.5;
export const WEB_LINE_PREVIEW = process.argv.includes('--web-line-preview');
export const webLineSuffix = WEB_LINE_PREVIEW ? '_webline_preview' : '';
export const webLineOn = (): boolean => FB_SITE_LINK_LIVE || WEB_LINE_PREVIEW;

/** The opening overlay as a graph: `video` in, `out` out. Pure: tested. */
export function webLineGraph(first: number, video: string, out: string): string {
  return `[${first}:v]format=rgba,fade=t=out:st=${(OPEN_UNTIL - 0.25).toFixed(2)}:d=0.25:alpha=1[wlo];` +
    `[${video}][wlo]overlay=0:0:enable='lt(t,${OPEN_UNTIL})',format=yuv420p[${out}];`;
}

/** Null while the switch is off. `first` is the number of inputs the assembler already has: this one comes after them.
 *  `total` and `cardAt` are kept for the callers; the end card is no longer drawn over. */
export function webLine(total: number, _cardAt: number, first: number, video: string, dir: string): { inputs: string; graph: string; out: string } | null {
  if (!webLineOn()) return null;
  const open = join(dir, '_webline_open.png');
  execSync(`npx tsx scripts/reel-web-line.ts "${open}"`, { stdio: 'inherit' });
  return { inputs: `-loop 1 -framerate 60 -t ${total} -i "${open}" `, graph: webLineGraph(first, video, 'wlv'), out: 'wlv' };
}

/** REEL-WEB-02: append the web app beat and the last card to a finished reel, in place (tags kept). No-op while the switch is off. */
export function webTail(out: string, isoDate: string): void {
  if (!webLineOn()) return;
  execSync(`npx tsx scripts/reel-web-tail.ts "${out}" ${isoDate}`, { stdio: 'inherit' });
}

/** PRO-WEEK-1: is the launch offer window open now (public.pro_week_window, the app's public key)? Closed on any error. */
export async function proWeekOpenNow(): Promise<boolean> { return (await proWeekNow())?.open === true; }
/** The window itself: open, and when it ends. null on any error. */
export async function proWeekNow(): Promise<{ open?: boolean; ends_at?: string | null } | null> {
  try {
    const env = readFileSync(resolve('.env'), 'utf8');
    const url = env.match(/EXPO_PUBLIC_SUPABASE_URL=(\S+)/)?.[1], key = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)?.[1];
    if (!url || !key) return null;
    const r = await fetch(`${url}/rest/v1/rpc/pro_week_window`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok ? ((await r.json()) as { open?: boolean; ends_at?: string | null } | null) : null;
  } catch { return null; }
}

async function draw(open: string): Promise<void> {
  const font = resolve('node_modules/@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf');
  if (!existsSync(font)) throw new Error('ABORT: JetBrains Mono is missing.');
  const page = (body: string) => `<!doctype html><html><head><style>@font-face{font-family:JBM;src:url('file://${font}');font-weight:700}
    html,body{margin:0;width:1080px;height:1920px;background:transparent;font-family:JBM;font-weight:700;color:#fff;text-align:center}
    .p{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;background:rgba(8,10,22,.86);border-radius:16px}</style></head><body>${body}</body></html>`;
  const sheets: [string, string][] = [
    // Lower third, above the place Facebook prints the caption.
    [open, `<div class="p" style="top:1462px;padding:22px 34px;border:2px solid #2BFFD0;font-size:38px;letter-spacing:2px">${REEL_OPEN_LINE}</div>`],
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
if (require.main === module) void draw(process.argv[2]).catch(e => { console.error(String(e)); process.exit(1); });
