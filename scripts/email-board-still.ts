/**
 * MKT-110 — the board picture for the sign-up email: a still of the SAME screen capture the
 * All-Day reel uses (ui_allday_<date>.mp4, made by the daily reel run), cut to the six-number grid.
 *   npm run email:board                 (today, Eastern)
 *   npm run email:board -- --date 2026-12-15
 * Writes assets/marketing/email/board_allday_<date>.jpg (1080 wide). It reads one finished file
 * and writes one picture: no capture, no encode of a reel, no send, no upload.
 */
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..');
/** The grid sits still for the first seconds of the capture; 1.5s is past the fade-in and before the first number sheet. */
export const STILL_AT_SECONDS = 1.5;
/**
 * Crop of the 1080x1920 capture (Ledger A5, 2026-12-15): from just UNDER the "GENERATED · ET" label
 * down to the bottom of the sixth tile. Kept: the time line and each tile's label, to match the reels.
 * Left out: that label, the board switch above it and the tab bar below.
 */
export const CROP = { w: 1080, h: 794, x: 0, y: 166 } as const;
export const stillPath = (date: string) => join('assets', 'marketing', 'email', `board_allday_${date}.jpg`);
export const sourcePath = (date: string) => join('assets', 'marketing', 'allday_reels', `ui_allday_${date.replace(/-/g, '')}.mp4`);
const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

if (require.main === module) {
  const i = process.argv.indexOf('--date');
  const date = i > 0 ? process.argv[i + 1] : todayET();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { console.error('Give --date as YYYY-MM-DD.'); process.exit(2); }
  const src = join(ROOT, sourcePath(date));
  if (!existsSync(src)) { console.error(`No All-Day capture for ${date} (${sourcePath(date)}). The daily reel run makes it. Nothing written.`); process.exit(1); }
  mkdirSync(join(ROOT, 'assets', 'marketing', 'email'), { recursive: true });
  const out = join(ROOT, stillPath(date));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(STILL_AT_SECONDS), '-i', src, '-frames:v', '1', '-vf', `crop=${CROP.w}:${CROP.h}:${CROP.x}:${CROP.y}`, '-q:v', '3', out]);
  console.log(`wrote ${stillPath(date)} (${Math.round(statSync(out).size / 1024)} KB) from ${sourcePath(date)} at ${STILL_AT_SECONDS}s`);
}
