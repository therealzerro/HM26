/**
 * REEL-WEB-02 (Ledger 12/17 2:35 AM ET): the two beats every reel now ends on, appended in place to a finished reel.
 *
 *   1. 2.5 s of the REAL web app: its Results screen, every state, filmed from the built member web app served on this machine
 *      with the day's own rows (scripts/reel-web-board.ts: public key, reads only, no account). Nothing on it is drawn here.
 *   2. 2.5 s last card: the site address large, "SIGN IN FREE", and "7 DAYS OF PRO FREE" while the launch offer window is open
 *      (public.pro_week_window, the window the site reads). One covered tile. No figure, no claim.
 *
 * The reel's tags are kept. The film stops if the screen shows the reel's stand-in account, a pages.dev address or no results.
 *
 *   npx tsx scripts/reel-web-tail.ts <reel.mp4> <YYYY-MM-DD>            append in place
 *   npx tsx scripts/reel-web-tail.ts --plates <dir> <YYYY-MM-DD>        only draw the two plates (pictures for review)
 * REEL_PRO_WEEK=1|0 forces the offer line on or off (for samples); otherwise it is read from the server.
 */
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { OWN_TEST_HOST_RE, REEL_APP_BEAT, REEL_END_CARD } from '../constants/searchSite';
import { TAIL_BEAT, proWeekOpenNow } from './reel-web-line';
import { asMember, filmWords, loadDay, serveWeb, webBuildDir } from './reel-web-board';

const W = 1080, H = 1920;
const FONT = resolve('node_modules/@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The last card's lines, in order. Pure: tested. */
export function endCardLines(proWeek: boolean): string[] {
  return [REEL_END_CARD.eyebrow, REEL_END_CARD.host, REEL_END_CARD.signIn, ...(proWeek ? [REEL_END_CARD.proWeek] : [])];
}

/** A Pro room cut, by its file name (allday_pro_…, midday_pro_…, evening_pro_…). Pure: tested. */
export const isProRoomReel = (file: string): boolean => /^(?:allday|midday|evening)_pro_/.test(file.split('/').pop() ?? '');

/** The end of the day after the reel's day (Eastern), or now if that is earlier: a reel is posted by then, and results are often
 *  imported the morning after their draws. The film never knows a row entered later than that. */
function filmNow(isoDate: string): number {
  const end = Date.parse(`${isoDate}T23:59:00-05:00`) + 86_400_000;
  return Math.min(end, Date.now());
}

async function filmApp(isoDate: string, png: string): Promise<void> {
  const now = filmNow(isoDate);
  const day = await loadDay(isoDate, now);
  const web = await serveWeb(webBuildDir());
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark' });
    await asMember(ctx, day, isoDate, now);
    // The stand-in session's expiry is set from the film time; the app checks it against the real clock. Renew it, nothing else.
    await ctx.addInitScript(() => { try { const k = 'hm:member-session', v = JSON.parse(localStorage.getItem(k) ?? 'null'); if (v) { v.expires_at = Math.floor(Date.now() / 1000) + 86400; localStorage.setItem(k, JSON.stringify(v)); } } catch { /* the check below stops the run */ } });
    const page = await ctx.newPage();
    await page.goto(`${web.base}/results`, { waitUntil: 'networkidle' });
    await filmWords(page);
    await page.waitForTimeout(1500);
    const text = await page.evaluate(() => document.body.innerText);
    if (/reel@example\.com/i.test(text)) throw new Error('ABORT: the web app beat shows the stand-in account.');
    if (OWN_TEST_HOST_RE.test(text)) throw new Error('ABORT: the web app beat shows a test address.');
    if (!/\b\d-\d-\d\b/.test(text)) throw new Error('ABORT: the web app beat shows no results.');   // the screen writes a result 1-6-5
    // The rows only: the screen's title, day picker, match strip and column heads sit above them (their words are the app's,
    // not a reel's: "Pick 3", "lottery", "exact order"). A crop of the real screen, never a rewrite of it.
    const top = await page.evaluate(() => {
      const head = Array.from(document.querySelectorAll('*')).find(e => !e.children.length && /^lottery$/i.test((e.textContent ?? '').trim()));
      let el = head?.parentElement ?? null;
      while (el && el.getBoundingClientRect().width < 300) el = el.parentElement;
      return el ? Math.ceil(el.getBoundingClientRect().bottom) + 2 : -1;
    });
    if (top < 0 || top > 500) throw new Error('ABORT: the Results screen lost its column heads; the crop has no anchor.');
    const below = await page.evaluate((y: number) => document.elementsFromPoint(30, y + 40).map(e => e.textContent ?? '').join(' '), top);
    if (/lottery|pick 3|exact/i.test(below.slice(0, 200))) throw new Error('ABORT: the crop still shows a word a reel may not carry.');
    await page.screenshot({ path: png, clip: { x: 0, y: top, width: 390, height: 844 - top } });
  } finally { await browser.close(); web.close(); }
}

async function plates(dir: string, isoDate: string, proWeek: boolean): Promise<{ beat: string; card: string }> {
  if (!existsSync(FONT)) throw new Error('ABORT: JetBrains Mono is missing.');
  mkdirSync(dir, { recursive: true });
  const shot = join(dir, '_webtail_screen.png'), beat = join(dir, '_webtail_beat.png'), card = join(dir, '_webtail_card.png');
  // The reel's day first; if no result of it was on file by then (an import came late), the day before, up to two days back.
  for (let back = 0; ; back++) {
    const day = new Date(Date.parse(isoDate + 'T12:00:00Z') - back * 86_400_000).toISOString().slice(0, 10);
    try { await filmApp(day, shot); if (back) console.log(`web app beat: ${isoDate} had no results on file; filmed ${day}`); break; }
    catch (e) { if (back >= 2 || !/shows no results/.test(String(e))) throw e; }
  }
  const css = `@font-face{font-family:JBM;src:url('file://${FONT}');font-weight:700}
    html,body{margin:0;width:${W}px;height:${H}px;background:#0b0d1a;font-family:JBM;font-weight:700;color:#fff;text-align:center;overflow:hidden}
    .c{position:absolute;left:0;right:0}`;
  const sheets: [string, string][] = [
    [beat, `<div class="c" style="top:200px;font-size:40px;letter-spacing:5px;color:#2BFFD0"><span>${esc(REEL_APP_BEAT.top)}</span></div>
      <div class="c" style="top:300px"><img src="file://${shot}" style="width:700px;border-radius:56px;border:14px solid #1d2140;box-shadow:0 30px 90px rgba(0,0,0,.6)"></div>
      <div class="c" style="top:1560px;font-size:44px;letter-spacing:4px"><span>${esc(REEL_APP_BEAT.bottom)}</span></div>`],
    [card, (() => {
      const [eyebrow, host, signIn, pw] = endCardLines(proWeek);
      return `<div class="c" style="top:470px"><div style="display:inline-block;width:260px;height:300px;border-radius:36px;border:4px solid #7c5cff;background:#16123a;position:relative">
          <div style="position:absolute;inset:40px 30px;border-radius:22px;background:repeating-linear-gradient(45deg,#2a2160 0 18px,#221a52 18px 36px)"></div>
          <div style="position:absolute;left:0;right:0;bottom:-70px;font-size:30px;letter-spacing:4px;color:#a99bff">COVERED</div></div></div>
        <div class="c" style="top:930px;font-size:38px;letter-spacing:6px;color:#2BFFD0"><span>${esc(eyebrow)}</span></div>
        <div class="c" style="top:1010px;font-size:96px;letter-spacing:1px"><span>${esc(host)}</span></div>
        <div class="c" style="top:1180px"><span style="display:inline-block;padding:26px 60px;border-radius:24px;background:#FBBF24;color:#141414;font-size:52px;letter-spacing:3px">${esc(signIn)}</span></div>
        ${pw ? `<div class="c" style="top:1360px;font-size:46px;letter-spacing:4px;color:#FBBF24"><span>${esc(pw)}</span></div>` : ''}`;
    })()],
  ];
  const browser = await chromium.launch();
  try {
    for (const [file, body] of sheets) {
      const tmp = join(tmpdir(), `webtail-${process.pid}.html`);
      writeFileSync(tmp, `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`);
      const p = await browser.newPage({ viewport: { width: W, height: H } });
      await p.goto(`file://${tmp}`); await p.evaluate(() => document.fonts.ready);
      const fits = await p.evaluate(() => Array.from(document.querySelectorAll('.c > *')).every(e => { const r = e.getBoundingClientRect(); return r.left >= 30 && r.right <= 1050 && r.bottom <= 1880; }));
      const font = await p.evaluate(() => document.fonts.check('700 30px JBM'));
      await p.screenshot({ path: file }); await p.close(); rmSync(tmp, { force: true });
      if (!fits || !font) throw new Error(`ABORT: ${file} lost its font or runs off the frame.`);
    }
  } finally { await browser.close(); }
  return { beat, card };
}

const probe = (f: string, q: string) => execSync(`ffprobe -v error ${q} -of csv=p=0 "${f}"`).toString().trim();

async function append(reel: string, isoDate: string): Promise<void> {
  if (!existsSync(reel)) throw new Error(`ABORT: no reel at ${reel}.`);
  // The Pro room cuts are watched by Pro members: no offer line on their card (as in their caption).
  const proRoom = isProRoomReel(reel);
  const proWeek = !proRoom && (process.env.REEL_PRO_WEEK === '1' || (process.env.REEL_PRO_WEEK !== '0' && await proWeekOpenNow()));
  const dir = join(tmpdir(), `webtail-${process.pid}`);
  const { beat, card } = await plates(dir, isoDate, proWeek);
  const before = parseFloat(probe(reel, '-show_entries format=duration'));
  const hasAudio = probe(reel, '-select_streams a:0 -show_entries stream=index') !== '';
  const tmpOut = reel.replace(/\.mp4$/, '._webtail.mp4');
  const T = TAIL_BEAT, X = 0.25;
  const graph =
    `[1:v]fps=60,scale=${W}:${H},format=yuv420p,setsar=1[b];[2:v]fps=60,scale=${W}:${H},format=yuv420p,setsar=1[c];` +
    `[b][c]xfade=transition=fade:duration=${X}:offset=${(T - X).toFixed(2)},trim=0:${(2 * T - X).toFixed(2)},setpts=PTS-STARTPTS[tail];` +
    `[0:v]fps=60,format=yuv420p,setsar=1[r];` +
    (hasAudio
      ? `[0:a]aresample=48000,aformat=channel_layouts=stereo[ra];anullsrc=r=48000:cl=stereo,atrim=0:${(2 * T - X).toFixed(2)}[sa];[r][ra][tail][sa]concat=n=2:v=1:a=1[v][a]`
      : `[r][tail]concat=n=2:v=1:a=0[v]`);
  execSync(`ffmpeg -nostdin -y -loglevel error -i "${reel}" -loop 1 -framerate 60 -t ${T} -i "${beat}" -loop 1 -framerate 60 -t ${T} -i "${card}" ` +
    `-filter_complex "${graph}" -map "[v]" ${hasAudio ? '-map "[a]" -c:a aac -ar 48000' : ''} -map_metadata 0 ` +
    `-r 60 -c:v libx264 -profile:v high -crf 18 -pix_fmt yuv420p -movflags +faststart+use_metadata_tags -metadata hm_web_tail="REEL-WEB-02${proWeek ? ' pro_week' : ''}" "${tmpOut}"`, { stdio: 'inherit' });
  const after = parseFloat(probe(tmpOut, '-show_entries format=duration'));
  const want = before + 2 * T - X;
  if (!(Math.abs(after - want) < 0.35)) { rmSync(tmpOut, { force: true }); throw new Error(`ABORT: the reel with its tail is ${after}s, not ${want.toFixed(2)}s. The reel is unchanged.`); }
  renameSync(tmpOut, reel);
  rmSync(dir, { recursive: true, force: true });
  console.log(`web app tail: ${reel} ${before.toFixed(2)}s → ${after.toFixed(2)}s (app beat + last card${proWeek ? ', 7 days of Pro free' : ''})`);
}

if (require.main === module) {
  const [a, b, c] = process.argv.slice(2);
  const run = a === '--plates'
    ? plates(resolve(b), c, process.env.REEL_PRO_WEEK === '1').then(p => console.log(`plates: ${p.beat} ${p.card}`))
    : append(resolve(a), b);
  run.catch(e => { console.error(String(e)); process.exit(1); });
}
