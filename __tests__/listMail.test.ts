/** MAIL-2 (Ledger 12/17 9:50 PM ET): list email built to the gates. Nothing here sends; no test touches the network. */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { buildMail, MAIL1, MAIL_ADULT_LINE, type MailId } from '../lib/mail1';
import { MAIL1_ON, triggersAfterHandoff, triggersAfterImport } from '../lib/mail1Plan';
import {
  compose, consentKind, ctxFor, DAILY_STARTED, DOORS, footRefusal, keyReminder, lateRefusal, LIST_KEY_EXPIRES, LIST_SENDER, LIVE_FEATURES, mayMail,
  planDaily, planFromData, sendBody, testPerson, TEST_KINDS, toRecipient, type Links, type Person, type RunData,
} from '../lib/listMail';
import { LIST_MAIL_HOST, REPLY_TO, SIGN_IN_SENDER } from '../constants/mail';
import { L1_ASKED } from '../lib/mail1';
import { CONSENTS } from '../supabase/functions/_shared/webLead';
import { goLink, goTarget, leadLink, leadToken, readSetting, settingsLink, settingsPage, SETTINGS_COPY, TEST_TOKEN } from '../supabase/functions/_shared/leadLink';
import { lintWords } from '../join/lint';
import { sampleCtx, sampleScores } from '../scripts/mail1-sample';
import { bundle, GEN } from '../scripts/build-list-mail';
import { sampleApi } from '../console/sample';
import { COPY } from '../console/copy';

const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const fn = read('supabase/functions/list-mail/index.ts');
const sql = read('supabase/migrations/2026_12_18_mail2_list_mail.sql');
const code = (s: string) => s.replace(/^\s*(\/\/|--).*$/gm, '');

const BASE = 'https://example.supabase.co/functions/v1/lead-unsubscribe';
const links = (token = '16.' + 'a'.repeat(43)): Links => ({ unsubscribe: leadLink(BASE, token), settings: settingsLink(BASE, token), go: d => goLink(BASE, token, d) });
const POSTAL = '100 Sample Street, Sample City, ST 00000';
const person = (over: Partial<Person> = {}): Person => ({
  lead: 7, email: 'reader@example.com', cadence: 'daily', consent: '2026-12-15a', chosen: false, stream: 'florida', joined: '2026-12-15', last_click: null, ever: 0,
  next_l: 1, farewell_sent: false, next_b: 1, hours_since_benefit: null, sent_today: 0, member: false, home: null, pro: false, week_start: null, week_end: null, week_on: false, plays: 0, tracked: 0, ...over,
});
const data = (over: Partial<RunData> = {}): RunData => ({
  today: '2026-12-18', sent_today: 0, pro_week_open: true, board: ['418', '905', '273', '660', '137', '582'], board_before: true,
  yesterday: ['274', '016', '583', '729', '340', '891'].map((n, i) => ({ n, match: i === 0 ? { j: 'FL', session: 'midday', exact: true } : null })),
  midday_board: ['061', '447', '928', '305', '712', '859'], evening_board: ['230', '674', '519', '088', '946', '127'],
  tiles: { allday: sampleScores(['418', '905', '273', '660', '137', '582']), cover: sampleScores(['418', '905', '273', '660', '137', '582']), midday: sampleScores(['061', '447', '928', '305', '712', '859']), evening: sampleScores(['230', '674', '519', '088', '946', '127']) },
  pro_at: '2026-12-18T13:20:00Z', middays: { FL: { number: '471', date: '2026-12-17' } }, people: [person()], ...over,
});
const ON = { ...MAIL1_ON, L: true, F1: true, W: true, B: true };

describe('MAIL-2: who may be mailed', () => {
  it('every kind is OFF in this build, so a run plans nothing', () => {
    expect(Object.values(MAIL1_ON).every(v => v === false)).toBe(true);
    for (const t of ['allday_post', 'pro_post', 'evening_import', 'sunday_import'] as const) expect(planFromData(t, '2026-12-18', data()).sends).toEqual([]);
  });
  it('only a known consent sentence; "tell me when it starts" is ONE email until the person chooses', () => {
    expect(Object.keys(CONSENTS).map(v => [v, consentKind(v)])).toEqual([
      ['2026-12-15a', 'daily'], ['2026-12-15b', 'daily'], ['login-2026-12-15a', 'daily'], ['join-2026-12-17a', 'notice'], ['site-2026-12-17a', 'notice'], ['login-2026-12-17a', 'notice'], ['site-2026-12-18a', 'notice'], ['join-2026-12-18a', 'notice']]);
    expect(consentKind('made-up')).toBeNull(); expect(consentKind(null)).toBeNull(); expect(consentKind('toString')).toBeNull();
    expect(mayMail(person({ consent: 'made-up' }), 'L1')).toMatch(/no consent/);
    const n = person({ consent: 'site-2026-12-17a' });
    // once a daily series has started (the last argument):
    expect(mayMail(n, 'L1', true)).toBeNull(); expect(mayMail({ ...n, member: true }, 'F1', true)).toBeNull();
    expect(mayMail({ ...n, ever: 1 }, 'L2', true)).toMatch(/one email/); expect(mayMail(n, 'L2', true)).toMatch(/one email/);
    expect(mayMail({ ...n, ever: 1, chosen: true }, 'L2')).toBeNull();
    expect(mayMail(person(), 'L5')).toBeNull();
  });
  it('L1-CONSENT-2 (the operator, 12/18 7:09 PM): with the daily not started, every sentence gets L1 once, and the "we\'ll write" groups nothing else', () => {
    expect(DAILY_STARTED).toBe(false);
    const people = Object.keys(CONSENTS).map((consent, i) => person({ lead: 20 + i, consent }));
    expect(planDaily('allday_post', '2026-12-18', data({ people }), ['L1']).sends.map(s => [s.person.consent, s.id])).toEqual(Object.keys(CONSENTS).map(c => [c, 'L1']));
    for (const consent of Object.keys(CONSENTS).filter(c => consentKind(c) === 'notice')) {
      const p = person({ consent });
      for (const id of ['L2', 'L5', 'L7', 'D1', 'F1', 'B1'] as const) expect(mayMail(p, id)).toMatch(/daily email has not started/);
      expect(mayMail({ ...p, ever: 1 }, 'L1')).toMatch(/daily email has not started/);   // once per person
    }
    // the same plan as an account holder: F1 is a daily email, so it is refused
    expect(planDaily('allday_post', '2026-12-18', data({ people: [person({ consent: 'login-2026-12-17a', member: true })] }), ['L1', 'F1']).sends).toEqual([]);
  });
  it('L1-CONSENT-2: the line that answers them stands above the board for those three sentences only; the way out is at the top right and in the foot', () => {
    for (const consent of Object.keys(CONSENTS)) {
      const l = links(); const made = compose(person({ consent }), 'L1', data(), l, POSTAL); if (!('mail' in made)) throw new Error(made.refusal);
      const { html, text } = made.mail, asked = /^(join|site|login)-2026-12-17a$/.test(consent);
      expect([consent, text.replace(/\s+/g, ' ').includes(L1_ASKED)]).toEqual([consent, asked]);
      if (asked) expect(html.indexOf('You asked us to write')).toBeLessThan(html.indexOf('one number open'));
      const band = html.slice(0, html.indexOf('<h1'));
      for (const w of ['>Unsubscribe</a>', '>Email settings</a>']) expect([band.split(w).length, html.split(w).length]).toEqual([2, 3]);
    }
  });
  it('a plan holds only people the database listed (it lists nobody who said stop), and drops a person with no consent on file', () => {
    expect(sql).toMatch(/FROM web_leads l[\s\S]*?WHERE l\.unsubscribed_at IS NULL AND \(u\.id IS NULL OR NOT public\.is_internal_account\(u\.id\)\)/);
    const d = data({ people: [person(), person({ lead: 8, consent: 'unknown' }), person({ lead: 9, cadence: 'weekly' }), person({ lead: 10, sent_today: 2 })] });
    const p = planFromData('allday_post', '2026-12-18', d, ON);
    expect(p.sends.map(s => [s.person.lead, s.id])).toEqual([[7, 'L1']]);
    expect(p.why).toEqual({ 'no consent sentence on file': 1, 'weekly: Sunday only': 1, 'two emails already today': 1 });
  });
  it('a missed day is never sent late; the Sunday mail only on a Sunday', () => {
    expect(planFromData('allday_post', '2026-12-17', data(), ON)).toMatchObject({ sends: [], stopped: true });
    expect(planFromData('allday_post', '2026-12-18', data({ not_today: true }), ON).stopped).toBe(true);
    expect(planFromData('sunday_import', '2026-12-18', data(), { ...ON, P2: true })).toMatchObject({ sends: [], stopped: true });
  });
  it('a recipient is a lead, a Free member or Pro; the quiet days count from the last click, else from the sign-up', () => {
    expect(toRecipient(person(), '2026-12-18')).toMatchObject({ key: '7', kind: 'lead', daysSinceClick: 3, nextL: 1 });
    expect(toRecipient(person({ member: true, last_click: '2026-12-17' }), '2026-12-18')).toMatchObject({ kind: 'free', daysSinceClick: 1 });
    expect(toRecipient(person({ member: true, pro: true }), '2026-12-18').kind).toBe('pro');
    expect(toRecipient(person({ member: true, week_on: true, week_start: '2026-12-16', week_end: '2026-12-23' }), '2026-12-18')).toMatchObject({ proWeekDay: 3, proWeekLastDay: false });
    expect(toRecipient(person({ member: true, week_on: true, week_start: '2026-12-12', week_end: '2026-12-19' }), '2026-12-18').proWeekLastDay).toBe(true);
    expect(toRecipient(person({ member: true, week_on: false, week_end: '2026-12-17' }), '2026-12-18').proWeekEndedYesterday).toBe(true);
  });
});

describe('MAIL-2: the email itself', () => {
  it('the foot is complete on all 23: unsubscribe, email settings, postal address, 18 and over', () => {
    for (const d of MAIL1) {
      const c = sampleCtx(); const l = { unsubscribe: c.urls.unsubscribe, settings: c.urls.settings };
      const m = buildMail(d.id, c);
      expect([d.id, footRefusal(m, l, c.postalAddress)]).toEqual([d.id, null]);
      expect(m.text.trim().endsWith(MAIL_ADULT_LINE)).toBe(true);
    }
  });
  it('the foot check refuses each missing part', () => {
    const l = links(); const made = compose(person(), 'L1', data(), l, POSTAL); if (!('mail' in made)) throw new Error(made.refusal);
    const m = made.mail;
    expect(footRefusal(m, l, POSTAL)).toBeNull();
    expect(footRefusal({ ...m, text: m.text.replace(`Unsubscribe:\n${l.unsubscribe}`, "Unsubscribe:\nhttps://x.example/u") }, l, POSTAL)).toMatch(/unsubscribe/);
    expect(footRefusal({ ...m, html: m.html.replace(/<a href="[^"]*p=settings[^"]*"/g, '<a href="https://x.example/s"') }, l, POSTAL)).toMatch(/settings/);
    expect(footRefusal(m, { ...l, settings: l.unsubscribe }, POSTAL)).toMatch(/settings/);
    expect(footRefusal(m, { ...l, unsubscribe: 'http://plain.example/u' }, POSTAL)).toMatch(/unsubscribe/);
    expect(footRefusal(m, l, 'Another Street 9, Elsewhere')).toMatch(/postal/);
    expect(footRefusal({ ...m, text: m.text.replace(MAIL_ADULT_LINE, '') }, l, POSTAL)).toMatch(/18 and over/);
    expect(() => sendBody({ ...m, html: m.html.replace(MAIL_ADULT_LINE, '') }, 'reader@example.com', l, POSTAL, 'test')).toThrow(/18 and over/);
  });
  it('the one request body: the list sender on news., the help address for replies, one address, both one-click headers', () => {
    const l = links(); const made = compose(person(), 'L1', data(), l, POSTAL); if (!('mail' in made)) throw new Error(made.refusal);
    const b = sendBody(made.mail, 'reader@example.com', l, POSTAL, 'allday_post');
    expect(b.sender).toEqual({ name: 'HitMaster ZK6', email: `board@${LIST_MAIL_HOST}` });
    expect(LIST_SENDER).not.toBe(SIGN_IN_SENDER); expect(LIST_SENDER.endsWith('@news.hitmasterzk.com')).toBe(true);
    expect(b.replyTo.email).toBe(REPLY_TO); expect(b.to).toEqual([{ email: 'reader@example.com' }]);
    expect(b.headers).toEqual({ 'List-Unsubscribe': `<${l.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(b.htmlContent).toContain('Unsubscribe'); expect(b.textContent).toContain(POSTAL);
    for (const bad of ['a@x.com, b@x.com', 'a@x.com;b@x.com', 'no-at-sign', 'a@x.com <b@x.com>', '']) expect(() => sendBody(made.mail, bad, l, POSTAL, 't')).toThrow(/one address/);
    expect(Object.keys(b).sort()).toEqual(['headers', 'htmlContent', 'replyTo', 'sender', 'subject', 'tags', 'textContent', 'to']);   // no cc, no bcc, no template
  });
  it('a lead sees one number of today\'s board; a link never holds the address; every door goes through the person\'s own link', () => {
    const l = links(); const made = compose(person(), 'L1', data(), l, POSTAL); if (!('mail' in made)) throw new Error(made.refusal);
    expect(made.mail.text).toContain('418, ZK6 score 94');
    for (const n of ['905', '273', '660', '137', '582']) expect(made.mail.html + made.mail.text).not.toMatch(new RegExp(`(^|[^0-9#])${n}([^0-9]|$)|${n.split('').join(' ')}`));
    expect(made.mail.html + made.mail.text).not.toContain('reader@example.com');
    const hrefs = [...made.mail.html.matchAll(/href="([^"]+)"/g)].map(x => x[1].replace(/&amp;/g, '&'));
    expect(hrefs.length).toBeGreaterThan(4);
    for (const h of hrefs) expect(h.startsWith(BASE + '?t=') || /^https:\/\/(www\.)?(facebook|youtube|instagram|tiktok|x)\.com\//.test(h) || h.startsWith('https://m.facebook.com/')).toBe(true);
    expect(hrefs.some(h => h.includes('&go=signIn&src=email&m=L1'))).toBe(true);
  });
  it('"before the draw" only on a day today\'s board was up before the first draw; no board, no email', () => {
    const late = compose(person(), 'L1', data({ board_before: false }), links(), POSTAL);
    expect(late).toEqual({ refusal: "today's board was not up before the first draw" });
    expect(compose(person(), 'L1', data({ board: null }), links(), POSTAL)).toEqual({ refusal: "today's board is required" });
    const m = buildMail('L1', sampleCtx());
    expect(lateRefusal(m, true)).toBeNull(); expect(lateRefusal({ ...m, text: 'Your week.' , subject: 'x', preheader: 'y' }, false)).toBeNull();
  });
  it('the Free member email: all six, the state\'s fresh midday number in the subject, "open to Pro now" only when both boards are stored', () => {
    const f = person({ member: true, home: 'FL' });
    const made = compose(f, 'F1', data(), links(), POSTAL); if (!('mail' in made)) throw new Error(made.refusal);
    expect(made.mail.subject).toBe("FL: 471 midday. Today's six are scored.");
    for (const n of data().board!) expect(made.mail.text).toContain(`${n}, ZK6 score`); expect(made.mail.text).toContain('Midday and Evening are open to Pro now.');
    for (const over of [{ pro_at: null }, { evening_board: null }]) { const x = compose(f, 'F1', data(over), links(), POSTAL); if (!('mail' in x)) throw new Error(x.refusal); expect(x.mail.text).not.toContain('open to Pro now'); }
    expect(ctxFor(f, data(), links(), POSTAL).scores).toEqual({ allday: data().tiles!.allday });   // nor do their scores
    expect(compose(f, 'F1', data({ tiles: null }), links(), POSTAL)).toEqual({ refusal: "the scores of today's board are required" });
    expect(ctxFor(f, data(), links(), POSTAL).three).toBeUndefined();   // Midday and Evening never ride in a Free member's email
    expect(ctxFor(person({ member: true, pro: true }), data(), links(), POSTAL).three?.midday).toEqual(data().midday_board);
  });
  it('an email about a tool that is not live still refuses; tracked numbers and the every-state search are live', () => {
    expect([...LIVE_FEATURES]).toEqual(['tracking', 'search_all']);
    const m = person({ member: true, plays: 2, tracked: 1 });
    for (const id of ['B4', 'B5', 'W3', 'W1'] as MailId[]) expect(compose({ ...m, week_on: true, week_end: '2026-12-23' }, id, data(), links(), POSTAL)).toMatchObject({ refusal: expect.stringMatching(/not live/) });
    for (const id of ['L4', 'B2', 'B3', 'W5'] as MailId[]) expect('mail' in compose({ ...m, week_on: true, week_end: '2026-12-23' }, id, data(), links(), POSTAL)).toBe(true);
  });
  it('the doors: real pages of the web app and the site, https, and nothing else', () => {
    expect(Object.keys(DOORS).sort()).toEqual(['app', 'freeGroup', 'gift', 'proFacebook', 'proSheet', 'record', 'search', 'signIn', 'states', 'track']);
    for (const u of Object.values(DOORS)) expect(u).toMatch(/^https:\/\/(app\.hitmasterzk\.com\/|hitmasterzk\.com\/|www\.facebook\.com\/|m\.facebook\.com\/|facebook\.com\/)/);
    for (const [door, file] of [['signIn', 'app/sign-in.tsx'], ['app', 'app/(member)/home.tsx'], ['track', 'app/(member)/numbers.tsx'], ['search', 'app/(member)/check.tsx'], ['proSheet', 'app/paywall.tsx']] as const) {
      expect(statSync(join(root, file)).isFile()).toBe(true);
      expect(DOORS[door].endsWith('/' + file.replace(/^app\/(\(member\)\/)?/, '').replace('.tsx', ''))).toBe(true);
    }
  });
});

describe('MAIL-2: the settings page and the click note', () => {
  it('daily, Sundays only or stop; any other word is refused', () => {
    for (const s of ['daily', 'weekly', 'stop']) expect(readSetting(new URLSearchParams({ setting: s }))).toBe(s);
    for (const s of ['hourly', '', 'DAILY']) expect(readSetting(new URLSearchParams({ setting: s }))).toBeNull();
    const page = settingsPage('ask', 'tok', 'weekly');
    expect(page).toContain('Now: Sundays only.'); expect(page.match(/<form method="post" action="\?t=tok&amp;p=settings">/g)).toHaveLength(3);
    expect(page).not.toMatch(/<script|<img|href=/);
    expect(settingsPage('done', 'tok', 'stop')).toContain('No more email will be sent to this address.');
    const words = [SETTINGS_COPY.title, SETTINGS_COPY.ask, ...Object.values(SETTINGS_COPY.now), SETTINGS_COPY.daily, SETTINGS_COPY.weekly, SETTINGS_COPY.stop, ...Object.values(SETTINGS_COPY.done), SETTINGS_COPY.test];
    for (const w of words) expect([w, lintWords('settings page', w)]).toEqual([w, []]);
  });
  it('a click can only go on to a door on the list, never to an address in the link', () => {
    expect(goTarget(DOORS, 'signIn', 'L1')).toBe('https://app.hitmasterzk.com/sign-in?src=email&m=L1');
    expect(goTarget(DOORS, 'record', 'zz')).toBe('https://hitmasterzk.com/record/?src=email');
    for (const bad of ['https://evil.example', 'constructor', '__proto__', '', null]) expect(goTarget(DOORS, bad, 'L1')).toBeNull();
  });
  it('the function: a GET changes no setting; stop goes to the same database stop as the unsubscribe link', () => {
    const u = code(read('supabase/functions/lead-unsubscribe/index.ts'));
    expect(u).toMatch(/if \(req\.method === 'GET'\) \{\s*const now = await rpc\('web_lead_setting'/);
    expect(u).toMatch(/rpc\('web_lead_cadence', \{ p_id: id, p_cadence: want \}\)/);
    expect(sql).toMatch(/IF p_cadence = 'stop' THEN RETURN public\.web_lead_unsubscribe\(p_id\); END IF;/);
    expect(u).not.toMatch(/console\.(log|error|warn)\([^)]*(email|address\b)/i);
    expect(u).toMatch(/token === TEST_TOKEN/); expect(TEST_TOKEN).toBe('test');
  });
  it('a real token still signs one row and nothing else', async () => {
    const t = await leadToken(42, 's'.repeat(40));
    expect(settingsLink(BASE, t)).toBe(`${BASE}?t=${t}&p=settings`); expect(goLink(BASE, t, 'app')).toBe(`${BASE}?t=${t}&go=app`);
  });
});

describe('MAIL-2: the database holds stop and the caps', () => {
  it('stop is kept: the hash is written on unsubscribe, kept on delete, and a new sign-up of that address is stored stopped', () => {
    expect(sql).toMatch(/FUNCTION public\.web_lead_unsubscribe[\s\S]*?INSERT INTO list_mail_stops \(email_hash\) SELECT public\.address_hash\(l\.email\)/);
    expect(sql).toMatch(/FUNCTION public\.web_lead_delete[\s\S]*?l\.unsubscribed_at IS NOT NULL AND public\.address_hash\(l\.email\) IS NOT NULL ON CONFLICT DO NOTHING;\s*DELETE FROM web_leads/);
    expect(sql).toMatch(/CASE WHEN EXISTS \(SELECT 1 FROM list_mail_stops s WHERE s\.email_hash = public\.address_hash\(lower\(p_email\)\)\) THEN now\(\) END/);
    expect(sql).not.toMatch(/list_mail_stops[^;]*\bemail text/i);   // a hash, never the address
  });
  it('the caps: 200 a day under one lock, two a day to one address, one of a kind a day, today only; past the cap a refusal is recorded', () => {
    const claim = /FUNCTION public\.list_mail_claim[\s\S]*?END \$\$;/.exec(sql)![0];
    expect(claim).toMatch(/IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'/);
    expect(claim).toMatch(/pg_advisory_xact_lock/);
    expect(claim).toMatch(/status IN \('claimed', 'sent', 'test'\)\) >= 200 THEN\s*INSERT INTO list_mail_sends[^;]*'refused'\);\s*RETURN 'cap';/);
    expect(claim).toMatch(/status IN \('claimed', 'sent'\)\) >= 2 THEN RETURN 'two'/);
    expect(claim).toMatch(/l\.unsubscribed_at IS NULL\) THEN RETURN 'stopped'/);
    expect(claim.indexOf("RETURN 'stopped'; END IF;\n  IF (SELECT count(*)")).toBeGreaterThan(0);
  });
  it('no browser role can read or run any of it', () => {
    expect(sql.match(/^GRANT .*$/gm)!.every(g => /TO service_role;$/.test(g) || /^GRANT EXECUTE ON FUNCTION/.test(g))).toBe(true);
    expect(sql).not.toMatch(/TO (anon|authenticated|PUBLIC)\b/);
    expect(sql).toMatch(/REVOKE ALL ON public\.list_mail_stops, public\.list_mail_sends FROM PUBLIC, anon, authenticated;/);
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY; ALTER TABLE public\.list_mail_sends ENABLE ROW LEVEL SECURITY;/);
    expect(sql).not.toMatch(/CREATE POLICY/);
    for (const f of ['console_list_mail', 'console_list_mail_self']) expect(sql).toMatch(new RegExp(`FUNCTION public\\.${f}\\(p_operator uuid\\)[\\s\\S]*?BEGIN\\n  PERFORM public\\.console_require_operator\\(p_operator\\);`));
  });
  it('boards in an email come from the public views, under the site\'s own release clock', () => {
    expect(sql).toMatch(/'board', \(SELECT jsonb_agg\(b\.posted_order ORDER BY b\.rank\) FROM site_public_boards b WHERE b\.slate_date = v_today AND b\.scope = 'allday'\)/);
    expect(read('lib/listMail.ts')).toMatch(/\(p\.pro \|\| p\.week_on\) \? \{ allday: d\.board, midday: d\.midday_board, evening: d\.evening_board \}/);
  });
});

describe('MAIL-2: only this one function can send, and only list mail', () => {
  it('no other file under the server functions, the app, lib, the site or the join page names a mail service', () => {
    const files: string[] = []; const walk = (d: string) => { for (const n of readdirSync(join(root, d))) { const p = `${d}/${n}`; if (n === 'node_modules' || n === 'dist') continue; if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.(ts|tsx|js|sql|toml)$/.test(n)) files.push(p); } };
    ['supabase/functions', 'join', 'app', 'lib', 'site', 'console', 'constants', 'hooks', 'components'].forEach(walk);
    const sender = /api\.(brevo|sendinblue|resend|sendgrid|mailgun|postmarkapp)\b|smtp-relay|email\.[a-z0-9-]+\.amazonaws|nodemailer|SendEmailCommand|smtps?:\/\//i;
    expect(files.filter(f => sender.test(read(f)))).toEqual(['supabase/functions/list-mail/index.ts']);
  });
  it('one send call, fed only by the checked request body', () => {
    const c = code(fn);
    expect(c.match(/fetch\(PROVIDER_SEND/g)).toHaveLength(1);
    expect(c.match(/await send\(/g)).toHaveLength(8);
    // OPS-ALERTS-1: the other two are the operator's own alerts. The address is the one the database read from the operator's account; no request can name one.
    expect([...c.matchAll(/await send\(alertBody\(\w+, ([\w.]+)!?,/g)].map(m => m[1]).sort()).toEqual(["n.data.to", "t.data.to"]);
    expect(c).not.toMatch(/alertBody\([^)]*body\./);
    expect(c.match(/await send\(sendBody\(/g)).toHaveLength(6);   // the test and the run, ROSTER-MAIL-1's two and GIFT-PRO-1's one and P1, all through sendBody
    expect(c).toMatch(/const PROVIDER_SEND = 'https:\/\/api\.brevo\.com\/v3\/smtp\/email';/);
    expect(c).not.toMatch(/\b(cc|bcc)\b\s*:/);
  });
  it('the test goes to the signed-in operator\'s own address: the call cannot name one', () => {
    const t = /if \(body\?\.action === 'test'\) \{[\s\S]*?\n  \}\n/.exec(code(fn))![0];
    expect(t).toMatch(/if \(!operator\) return json\(401/);
    expect(t).toMatch(/rpc<string>\('console_list_mail_self', \{ p_operator: operator \}\)/);
    expect(t).toMatch(/sendBody\(made\.mail, self\.data, links, POSTAL, 'test'\)/);
    expect(t).not.toMatch(/body\.(email|to|address)/);
    expect(code(fn)).not.toMatch(/body\.(email|to|address)\b/);
    expect([...TEST_KINDS]).toEqual(['L1', 'F1', 'P1']);
    expect(testPerson('me@example.com', 'L1')).toMatchObject({ member: false, lead: 0 }); expect(testPerson('me@example.com', 'F1').member).toBe(true);
  });
  it('a run sends nothing while every kind is off, or the console switch is off; the caller is the operator or the Admin key', () => {
    const c = code(fn);
    expect(c).toMatch(/if \(!daily\.length\) return \{ sent: 0/);
    expect(c).toMatch(/rpc<boolean>\('switch_on', \{ p_key: 'list_mail' \}\);\s*if \(timed && !sw\.ok\) return null;\s*if \(!sw\.ok \|\| sw\.data !== true\) return \{ sent: 0/);
    expect(c.indexOf("if (!daily.length)")).toBeLessThan(c.indexOf("'list_mail_run_data', { p_day: asked }"));
    expect(c).toMatch(/secondFactorRefusal\(claims, now\)/); expect(c).toMatch(/emailTooOld\(claims, now\)/);
    expect(c).toMatch(/ADMIN_OPS_KEY\.length >= 16 && adminKey\.length > 0 && same\(adminKey, ADMIN_OPS_KEY\)/);
    expect(c).not.toMatch(/MAIL1_ON\s*=|body\.on\b/);
  });
  it('no address and no secret in a log line or an answer', () => {
    const c = code(fn);
    for (const said of c.split('\n').flatMap(l => l.match(/(console\.(log|warn|error)|json)\(.*$/g) ?? [])) expect(said).not.toMatch(/\.email|self\.data|MAIL_KEY|POSTAL\b(?!\.length)|LINK_SECRET(?!\.length)|ADMIN_OPS_KEY/);
    expect(c).toMatch(/ready = \{ key: MAIL_KEY\.length > 0, postal: POSTAL\.length >= 10, links: LINK_SECRET\.length >= MIN_SECRET \}/);
  });
  it('the bundle the functions load is the tested code, to the byte', () => {
    expect(read(GEN)).toBe(bundle());
    expect(read('supabase/config.toml')).toMatch(/\[functions\.list-mail\]\nverify_jwt = true/);
  });
});

describe('MAIL-2: the hooks and the console', () => {
  it('a hook is the end of an operator action, never a clock', () => {
    expect(triggersAfterHandoff(2, 'reel allday_free')).toEqual(['allday_post']); expect(triggersAfterHandoff(2, 'reel midday_free')).toEqual([]);
    expect(triggersAfterHandoff(4, 'reel midday_pro')).toEqual(['pro_post']); expect(triggersAfterHandoff(1, 'reel allday_public')).toEqual([]);
    expect(triggersAfterImport(['evening', 'allday'])).toEqual(['evening_import', 'sunday_import']); expect(triggersAfterImport(['midday', 'allday'])).toEqual(['sunday_import']); expect(triggersAfterImport([])).toEqual([]);
    for (const f of ['lib/listMailRun.ts', 'supabase/functions/list-mail/index.ts', 'lib/listMail.ts']) expect(code(read(f))).not.toMatch(/setInterval|setTimeout\((?!\(\) => controller\.abort)|cron|schedule/i);
    // L1-DELAY-1: the one wait there is, at most 90 seconds a call, begun by the copy and ended by the day's send
    expect(code(read('supabase/functions/_shared/teaserClock.ts'))).not.toMatch(/setInterval|cron|schedule/i); expect(code(read('supabase/migrations/2026_12_19_l1_delay.sql').replace(/--.*/g, ''))).not.toMatch(/cron|schedule|pg_net|http_post/i);
    expect(read('lib/social/fbPublishClient.ts')).toContain('listMailAfterHandoff(p.tier,');
    expect(read('hooks/useDataIngestion.tsx')).toContain('listMailAfterImport(targets.map(t => t.scope));');
    const app = read('console/app.ts');
    expect(app).toContain("if (r.written > 0 && !corr.checked) for (const t of importTriggers(p.draw.session)) void api.listMailRun(t)");
    // the console keeps its own two-line copy (it imports nothing from the app): the same answers as the plan's
    const own = /export const importTriggers = \(session: 'midday' \| 'evening'\): string\[\] => \((.*)\);/.exec(app)![1];
    expect(own).toBe("session === 'evening' ? ['evening_import', 'sunday_import'] : ['sunday_import']");
    expect(triggersAfterImport(['evening'])).toEqual(['evening_import', 'sunday_import']); expect(triggersAfterImport(['midday'])).toEqual(['sunday_import']);
  });
  it('the key reminder shows from 30 days before Dec 18, 2027, and keeps showing after', () => {
    expect(LIST_KEY_EXPIRES).toBe('2027-12-18');
    expect(keyReminder('2026-12-18')).toBeNull(); expect(keyReminder('2027-11-17')).toBeNull();
    expect(keyReminder('2027-11-18')).toEqual({ days: 30 }); expect(keyReminder('2027-12-17')).toEqual({ days: 1 }); expect(keyReminder('2027-12-25')).toEqual({ days: -7 });
    expect(COPY.list.mail.keyEnds).toContain('{date}'); expect(COPY.list.mail.keyEnded).toContain('No list email can be sent');
  });
  it('the console panel: counts only, every kind off as shipped, and the test names no address', async () => {
    const m = (await sampleApi(Date.parse('2026-12-18T15:00:00Z')).listMail())!;
    expect(Object.values(m.on).some(Boolean)).toBe(false); expect(m.cap).toBe(200); expect(m.ready).toEqual({ key: true, postal: true, links: true });
    expect(JSON.stringify(m)).not.toContain('@');
    expect(COPY.list.mail.testNote).toBe('One email, to the address you are signed in with. It cannot go anywhere else.');
    expect(read('console/live.ts')).toMatch(/listMailTest: kind => mail\(\{ action: 'test', kind \}\)/);
  });
});
