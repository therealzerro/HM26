/**
 * OPS-15 C: the operator switches (MAIL-SWITCHES-1, 12/18, added the two daily emails), their one line, where they are read, and their launch checks.
 * The server row (operator_switches) is turned on or off only in the console; console-pro runs the check below first and
 * refuses a turn-on while it fails. Turning off is never refused.
 * Pure, except `launchChecks`, which is given its own fetch so tests never touch the network.
 */
/**
 * One plain name per email, the code second (Ledger 12/18 7:15 PM ET, part 3), so one email never has two names. L1, F1, R1 and R2 are
 * Ledger's words; the rest are drafts in the same pattern. The console shows these in Settings, Switches and in Growth, Email list.
 */
export const MAIL_NAMES = {
  L1: 'Board teaser: one number open', L2: "Yesterday's board, graded", L3: "Your state's results", L4: 'Track three numbers', L5: 'A free Pro week',
  L6: 'How a board gets graded', L7: 'Free and Pro, side by side', D1: 'Daily teaser after the first seven',
  F1: 'Daily board for Free members', N1: 'A tracked number was drawn',
  B1: 'Pro: two boards you did not see', B2: 'Pro: track every number', B3: 'Pro: search every state', B4: 'Pro: six states', B5: 'Pro: the whole calendar', B6: 'Pro: the price',
  W1: 'Pro week: started', W3: 'Pro week: a second state', W5: 'Pro week: search every state', W7: 'Pro week: ends tomorrow', W8: 'Pro week: ended',
  P1: "Today's 18 for Pro members", P2: 'Weekly record for Pro members',
  R1: 'Roster: Pro members not in the app yet', R2: 'Asked for a link, never signed in',
  G1: 'Gift Pro: the link by email',
  T1: 'Pro free for 7 days: ends tomorrow',
} as const;
export type MailName = keyof typeof MAIL_NAMES;
/** Ledger's line under L1's name. */
export const L1_LINE = 'To the email list, once per person, after you log the All-Day post';

export type SwitchKey = 'pro7' | 'fb_site_link' | 'join_link' | 'payments' | 'list_mail' | 'mail_p1' | 'mail_l1' | 'mail_f1' | 'mail_g1' | 'mail_t1' | 'import_write';
/** `once` (CONSOLE-2 part B): what turning it ON sends out that turning it off does not take back. These ask for TURN ON to be typed. */
/** `name` = the plain name shown first; `code` = the small grey text after it. */
export interface SwitchDef { key: SwitchKey; name: string; code: string; does: string; read: 'build' | 'run'; where: string; once?: string }
export const TYPE_ON = 'TURN ON';
export const TYPE_OPEN = 'OPEN';
export const SWITCHES: readonly SwitchDef[] = [
  { key: 'pro7', name: 'PRO7 offer: Pro free for 7 days', code: 'PRO7', read: 'run', where: 'the offer page and the app, on every visit; the site, at its next publish, for where /ig and /yt lead',
    does: 'On: /pro7, /ig and /yt on the site open the offer, and each new or Free person can start 7 days of Pro once. Off: the page says the offer has ended and shows the Free sign-up. Weeks already running finish.' },
  { key: 'fb_site_link', name: 'Web app link on Facebook', code: 'FB_SITE_LINK_LIVE', read: 'build', where: 'reels, captions and the join page',
    does: 'Opens the web app on Facebook: the reel line and end card, the web app line as first comment, the join address as a link.',
    once: 'Posts already made with the link stay out.' },
  { key: 'join_link', name: 'Join page link on Facebook and YouTube', code: 'JOIN_LINK_LIVE', read: 'build', where: 'the join page and captions',
    does: 'Allows the join page address as a link on Facebook and YouTube text. Nothing else.',
    once: 'Posts already made with the link stay out.' },
  { key: 'payments', name: 'Payments for Pro', code: 'PAYMENTS_LIVE', read: 'run', where: 'order-confirm, on every call',
    does: 'Lets order-confirm accept payment confirmations and grant Pro. Off: it answers every caller "not found".',
    once: 'Money taken and Pro given while it was on stay so.' },
  { key: 'list_mail', name: 'All list email: the main switch', code: 'list_mail', read: 'run', where: 'list-mail, on every press',
    does: 'Every email below needs this on. It also opens the "Send to them" button on two cards in Growth, Email list: ' + `"${MAIL_NAMES.R1}" and "${MAIL_NAMES.R2}". It sends nothing by itself.`,
    once: 'A sent email cannot be called back.' },
  { key: 'mail_p1', name: MAIL_NAMES.P1, code: 'P1', read: 'run', where: 'list-mail, when the Daily Workflow has ended and again at the send',
    does: 'Sends all three boards to the Pro members who turned it on in their profile, once a day, when the boards open to Pro. Turn it on before you run the workflow: the workflow sets the day\'s send. The main switch must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'mail_l1', name: MAIL_NAMES.L1, code: 'L1', read: 'run', where: "list-mail, when you copy today's All-Day caption for the Free group in Reels, or log that post in the app's Admin",
    does: `${L1_LINE}. People who have an account do not get it. The main switch must be on too.`,
    once: 'A sent email cannot be called back.' },
  { key: 'mail_f1', name: MAIL_NAMES.F1, code: 'F1', read: 'run', where: "list-mail, at the same press as L1",
    does: 'Sends today\'s six to Free members on the list, each day you log that post. The main switch must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'mail_g1', name: MAIL_NAMES.G1, code: 'G1', read: 'run', where: 'list-mail, on every press of "Send it to them"',
    does: 'Opens "Send it to them" on the Gift Pro card in Members: one gift link to the one address it was made for. It sends nothing by itself. The main switch must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'mail_t1', name: MAIL_NAMES.T1, code: 'T1', read: 'run', where: "list-mail, when you copy today's All-Day caption for the Free group, and when the Daily Workflow ends after 8 AM ET",
    does: 'One email to each person on the 7-day offer, the day before it ends: how to keep Pro, and the flash sale while spots are left. Once per person. The main switch must be on too.',
    once: 'A sent email cannot be called back.' },
  { key: 'import_write', name: 'Results import in the console', code: 'import_write', read: 'run', where: 'the console results import, on every write',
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
export interface CheckFacts { linksToday: number | null; linkArrived: boolean; catalogSize: number; importProofDays: number; listMailOn?: boolean; mailTested?: Partial<Record<'P1' | 'L1' | 'F1' | 'R1' | 'R2' | 'G1' | 'T1', boolean>> }

async function door(get: typeof fetch, d: { what: string; url: string; has: string }): Promise<CheckLine> {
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
  const tested = (id: 'P1' | 'L1' | 'F1' | 'R1' | 'R2' | 'G1' | 'T1'): CheckLine => ({ what: `your own test of "${MAIL_NAMES[id]}" went out in the last 7 days`, ok: f.mailTested?.[id] === true, note: f.mailTested?.[id] === true ? '' : id === 'G1' ? 'press Send me a test on the Gift Pro card in Members' : 'press its Send me a test button in Growth, Email list' });
  const listOn: CheckLine = { what: 'the main switch for list email is on', ok: f.listMailOn === true, note: f.listMailOn === true ? '' : 'turn it on first' };
  switch (key) {
    case 'fb_site_link': return [...await Promise.all(DOORS.map(d => door(get, d))),
      { what: 'a sign-in link arrives', ok: f.linkArrived, note: f.linkArrived ? '' : 'ask for one on the join page, open it on your phone, then tick the box' },
      { what: `links sent today are under ${SENT_LIMIT}`, ok: f.linksToday !== null && f.linksToday < SENT_LIMIT, note: f.linksToday === null ? 'not counted yet: its migration is not applied' : `${f.linksToday} today` }];
    case 'join_link': return [await door(get, DOORS[2])];
    case 'pro7': return [await door(get, { what: 'the offer page', url: `https://join.${SITE_HOST}/pro7/`, has: 'data-pro7' })];
    case 'payments': return [{ what: 'the pass catalog has lengths and prices', ok: f.catalogSize > 0, note: f.catalogSize > 0 ? '' : 'the catalog is empty until lengths and prices are ruled' }];
    case 'list_mail': return [tested('R1'), tested('R2')];
    case 'mail_p1': return [tested('P1'), listOn];
    case 'mail_l1': return [tested('L1'), listOn];
    case 'mail_f1': return [tested('F1'), listOn];
    case 'mail_g1': return [tested('G1'), listOn];
    case 'mail_t1': return [tested('T1'), listOn];
    case 'import_write': return [{ what: 'the import preview matched three real days, row for row', ok: f.importProofDays >= 3, note: `${f.importProofDays} of 3 on record` }];
  }
}
