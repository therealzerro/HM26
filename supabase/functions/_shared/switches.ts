/**
 * OPS-15 C: the operator switches (MAIL-SWITCHES-1, 12/18, added the two daily emails), their one line, where they are read, and their launch checks.
 * The server row (operator_switches) is turned on or off only in the console; console-pro runs the check below first and
 * refuses a turn-on while it fails. Turning off is never refused.
 * Pure, except `launchChecks`, which is given its own fetch so tests never touch the network.
 */
export type SwitchKey = 'fb_site_link' | 'join_link' | 'payments' | 'list_mail' | 'mail_l1' | 'mail_f1' | 'import_write';
/** `once` (CONSOLE-2 part B): what turning it ON sends out that turning it off does not take back. These ask for TURN ON to be typed. */
export interface SwitchDef { key: SwitchKey; code: string; does: string; read: 'build' | 'run'; where: string; once?: string }
export const TYPE_ON = 'TURN ON';
export const TYPE_OPEN = 'OPEN';
export const SWITCHES: readonly SwitchDef[] = [
  { key: 'fb_site_link', code: 'FB_SITE_LINK_LIVE', read: 'build', where: 'reels, captions and the join page',
    does: 'Opens the web app on Facebook: the reel line and end card, the web app line as first comment, the join address as a link.',
    once: 'Posts already made with the link stay out.' },
  { key: 'join_link', code: 'JOIN_LINK_LIVE', read: 'build', where: 'the join page and captions',
    does: 'Allows the join page address as a link on Facebook and YouTube text. Nothing else.',
    once: 'Posts already made with the link stay out.' },
  { key: 'payments', code: 'PAYMENTS_LIVE', read: 'run', where: 'order-confirm, on every call',
    does: 'Lets order-confirm accept payment confirmations and grant Pro. Off: it answers every caller "not found".',
    once: 'Money taken and Pro given while it was on stay so.' },
  { key: 'list_mail', code: 'List mail (R1 and R2)', read: 'run', where: 'list-mail, on every press',
    does: 'Opens the "Send to them" button on the two cards in Growth, Email list: Pro members not in the app yet (R1), and people who asked for a link and never signed in (R2). It sends nothing by itself.',
    once: 'A sent email cannot be called back.' },
  { key: 'mail_l1', code: 'List email (L1)', read: 'run', where: 'list-mail, when you log the All-Day board as posted to the Free group',
    does: 'Sends the list email, one number open, to people on the list without an account. Each gets it once: the emails that follow it are not approved yet. List mail must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'mail_f1', code: 'Free member email (F1)', read: 'run', where: 'list-mail, when you log the All-Day board as posted to the Free group',
    does: 'Sends today\'s six to Free members on the list, each day you log that post. List mail must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'import_write', code: 'import write (OPS-15 D2)', read: 'run', where: 'the console results import, on every write',
    does: 'Lets the console results import write rows and run grading. Off: the import only previews.' },
] as const;

/** The doors the fb_site_link and join_link checks open (the same three as `npm run launch:check`). Server allow-list, never a caption. */
export const SITE_HOST = 'hitmasterzk.com';
/** CONSOLE-2: where a sign-in link sent from the console returns. */
export const APP_ADDRESS = `https://app.${SITE_HOST}`;
export const DOORS = [
  { what: 'the site', url: `https://${SITE_HOST}/`, has: 'HitMaster' },
  { what: 'the web app', url: `https://app.${SITE_HOST}/sign-in`, has: 'id="root"' },
  { what: 'the join page', url: `https://join.${SITE_HOST}/login/`, has: 'data-ep="/login-link"' },
] as const;
/** The floor only. Since CONSOLE-2 part B the proven days are counted in the database (console_import_more), from real previews and real rows. */
export const IMPORT_PROOF_DAYS = 0;
/** The same limit as launch:check: fewer sign-in links than this sent today. */
export const SENT_LIMIT = 150;

export interface CheckLine { what: string; ok: boolean; note: string }
export interface CheckFacts { linksToday: number | null; linkArrived: boolean; catalogSize: number; importProofDays: number; listMailOn?: boolean; mailTested?: Partial<Record<'L1' | 'F1' | 'R1' | 'R2', boolean>> }

async function door(get: typeof fetch, d: (typeof DOORS)[number]): Promise<CheckLine> {
  try {
    const r = await get(d.url, { signal: AbortSignal.timeout(10000), redirect: 'follow' });
    const body = await r.text();
    const same = !r.url || new URL(r.url).host === new URL(d.url).host;
    const ok = r.status === 200 && same && body.includes(d.has);
    return { what: `${d.what} is on the real domain`, ok, note: ok ? '' : !same ? 'it sends the visitor to another address' : r.status !== 200 ? `it answered ${r.status}` : 'the page there is not ours' };
  } catch { return { what: `${d.what} is on the real domain`, ok: false, note: 'no answer' }; }
}

/** Every line must pass for a turn-on. `want` limits the door fetches to the switch asked about. */
export async function launchChecks(key: SwitchKey, f: CheckFacts, get: typeof fetch): Promise<CheckLine[]> {
  const tested = (id: 'L1' | 'F1' | 'R1' | 'R2'): CheckLine => ({ what: `your own test of ${id} went out in the last 7 days`, ok: f.mailTested?.[id] === true, note: f.mailTested?.[id] === true ? '' : 'press its Send me a test button in Growth, Email list' });
  const listOn: CheckLine = { what: 'list mail is on', ok: f.listMailOn === true, note: f.listMailOn === true ? '' : 'turn on list mail first' };
  switch (key) {
    case 'fb_site_link': return [...await Promise.all(DOORS.map(d => door(get, d))),
      { what: 'a sign-in link arrives', ok: f.linkArrived, note: f.linkArrived ? '' : 'ask for one on the join page, open it on your phone, then tick the box' },
      { what: `links sent today are under ${SENT_LIMIT}`, ok: f.linksToday !== null && f.linksToday < SENT_LIMIT, note: f.linksToday === null ? 'not counted yet: its migration is not applied' : `${f.linksToday} today` }];
    case 'join_link': return [await door(get, DOORS[2])];
    case 'payments': return [{ what: 'the pass catalog has lengths and prices', ok: f.catalogSize > 0, note: f.catalogSize > 0 ? '' : 'the catalog is empty until lengths and prices are ruled' }];
    case 'list_mail': return [tested('R1'), tested('R2')];
    case 'mail_l1': return [tested('L1'), listOn];
    case 'mail_f1': return [tested('F1'), listOn];
    case 'import_write': return [{ what: 'the import preview matched three real days, row for row', ok: f.importProofDays >= 3, note: `${f.importProofDays} of 3 on record` }];
  }
}
