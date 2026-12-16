/**
 * LAUNCH-1 5e: the launch check for FB_SITE_LINK_LIVE (constants/searchSite.ts). The switch is the operator's; this only refuses.
 *   npm run launch:check -- --link-arrived --sent=<today's count>       looks, changes nothing
 *   npm run launch:check -- --link-arrived --sent=<n> --turn-on         turns the switch on, only if every line passes
 * --link-arrived  the operator has just asked for a sign-in link on the join page and opened it on his phone
 * --sent          "Sign-in links sent today" from the console, MEMBERS tab
 * A test (facebookDoor.test.ts) fails if the switch is on without the record this writes.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { JOIN_HOST, SEARCH_SITE_HOST } from '../constants/searchSite';

export const SENT_LIMIT = 150;
export const RECORD = join(__dirname, '..', 'constants', 'launchCheck.json');
export interface Line { what: string; ok: boolean; note: string }
/** Each address, and something only our own page has. */
export const DOORS = [
  { what: 'the site', url: `https://${SEARCH_SITE_HOST}/`, has: 'HitMaster' },
  { what: 'the web app', url: `https://app.${SEARCH_SITE_HOST}/sign-in`, has: 'id="root"' },
  { what: 'the join page', url: `https://${JOIN_HOST}/login/`, has: 'data-ep="/login-link"' },
] as const;

export async function doors(get: typeof fetch = fetch): Promise<Line[]> {
  return Promise.all(DOORS.map(async d => {
    try {
      const r = await get(d.url, { signal: AbortSignal.timeout(15000) });
      const body = await r.text();
      const same = !r.url || new URL(r.url).host === new URL(d.url).host;
      const ok = r.status === 200 && same && body.includes(d.has);
      return { what: `${d.what} is on the real domain`, ok, note: ok ? '' : !same ? 'it sends the visitor to another address' : r.status !== 200 ? `it answered ${r.status}` : 'the page there is not ours' };
    } catch { return { what: `${d.what} is on the real domain`, ok: false, note: 'no answer' }; }
  }));
}
export function said(args: readonly string[]): Line[] {
  const raw = args.find(a => a.startsWith('--sent='))?.slice(7), n = raw && /^\d+$/.test(raw) ? Number(raw) : null;
  const link = args.includes('--link-arrived');
  return [
    { what: 'a sign-in link arrives', ok: link, note: link ? '' : 'ask for one on the join page, open it, then add --link-arrived' },
    { what: `links sent today are on record and under ${SENT_LIMIT}`, ok: n !== null && n < SENT_LIMIT, note: n === null ? 'read the count in the console, then add --sent=<count>' : n < SENT_LIMIT ? `${n}` : `${n} is too many` },
  ];
}
export function turnOn(source: string, lines: readonly Line[]): string {
  if (lines.length !== DOORS.length + 2 || lines.some(l => !l.ok)) throw new Error('The switch stays off: a line above did not pass.');
  const off = 'export const FB_SITE_LINK_LIVE: boolean = false;';
  if (!source.includes(off)) throw new Error('The switch is already on, or its line has changed.');
  return source.replace(off, off.replace('false', 'true'));
}

if (require.main === module) void (async () => {
  const lines = [...await doors(), ...said(process.argv)];
  for (const l of lines) console.log(`${l.ok ? 'PASS' : 'FAIL'}  ${l.what}${l.note ? ': ' + l.note : ''}`);
  if (process.argv.includes('--turn-on')) {
    const file = join(__dirname, '..', 'constants', 'searchSite.ts');
    writeFileSync(file, turnOn(readFileSync(file, 'utf8'), lines));
    writeFileSync(RECORD, JSON.stringify({ at: new Date().toISOString(), lines }, null, 2) + '\n');
    console.log('The switch is ON in the code. It reaches the captions and reels on the next run, and the join page on its next publish.');
  } else if (lines.some(l => !l.ok)) process.exitCode = 1;
})().catch(e => { console.error((e as Error).message); process.exit(1); });
