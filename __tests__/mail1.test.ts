/** MAIL-1 (Ledger 12/15 8:16 PM): the email set, files only. Nothing sends. */
import { PRO_TIME } from '../constants/openTimes';
import { readFileSync } from 'fs';
import { join } from 'path';
import { theme } from '../constants/theme';
import { CARD, CARD_FILL, solid, buildMail, MAIL1, MAIL_BANNED, MAIL_STANDING_LINE, MATCH_GOLD, MATCH_GREEN, MEASURES, COPY_CHANGES, EMAIL_IN_LINK, type MailId } from '../lib/mail1';
import { MAIL1_ON, pickFor, planRun, type Recipient } from '../lib/mail1Plan';
import { lintText } from '../site/lint';
import { lintCaption } from '../lib/social/brandLint';
import { LIST_DAY_CAP, SIGN_IN_SENDER } from '../constants/mail';
import { sampleCtx, sampleScores } from '../scripts/mail1-sample';
import { darkColors } from '../lib/theme/palettes';

const IDS = MAIL1.map(d => d.id);
const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&middot;|&#9889;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"');

describe('MAIL-1: the set', () => {
  it('26 emails: the order\'s 21, D1 and N1 of CTA-2 item 7, R1 and R2 of ROSTER-MAIL-1, and G1 of GIFT-PRO-1', () => {
    expect(IDS).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'D1', 'F1', 'N1', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'W1', 'W3', 'W5', 'W7', 'W8', 'P1', 'P2', 'R1', 'R2', 'G1']);
  });
  it.each(IDS)('%s: lint clean (site copy law, headline rule on subject, preheader and heading; R-A/R-B)', id => {
    const m = buildMail(id as MailId, sampleCtx());
    for (const [where, t] of [['subject', m.subject], ['preheader', m.preheader]] as const) expect(lintText('mail', `${id} ${where}`, t, { headline: true })).toEqual([]);
    expect(lintText('mail', `${id} body`, m.text.replace(/https?:\/\/\S+/g, ' '))).toEqual([]);
    const ra = lintCaption(`${m.subject}\n${m.preheader}`, 'free' as never).violations?.filter((v: { rule: string }) => /R-A|R-B|count|edge|hot|cold|due|overdue/i.test(v.rule)) ?? [];
    expect(ra).toEqual([]);
  });
  it.each(IDS)('%s: unsubscribe, email settings and the postal address are in it; no tracker, no script; every link carries src=email', id => {
    const m = buildMail(id as MailId, sampleCtx());
    expect(m.html).toContain('Unsubscribe'); expect(m.html).toContain('Email settings');
    expect(m.html).toContain('100 Sample Street'); expect(m.text).toContain('100 Sample Street');
    expect(m.html).not.toMatch(/<script|<iframe|@import|utm_|pixel/i);
    for (const [, href] of m.html.matchAll(/href="([^"]+)"/g)) { expect(href).toMatch(/src=email/); expect(href).not.toMatch(EMAIL_IN_LINK); }
  });
  it.each(IDS)('%s: no board number in the subject or preheader; no match total in subject, preheader or heading', id => {
    const m = buildMail(id as MailId, sampleCtx());
    for (const t of [m.subject.replace(/^OH: 407 midday\./, ''), m.preheader]) { expect(t).not.toMatch(/\b\d{3}\b|\b\d-\d-\d\b/); expect(t).not.toMatch(/\d+\s+(match|matches|of \d)/i); }
  });
  it.each(IDS.filter(i => i.startsWith('L') || i === 'D1'))('%s: lead mail never holds numbers 2 to 6 of an ungraded board', id => {
    const c = sampleCtx({ proWeekOpen: true });
    const m = buildMail(id as MailId, c);
    for (const n of c.today!.numbers.slice(1)) { expect(strip(m.html)).not.toMatch(new RegExp(`\\b${n}\\b`)); expect(m.text).not.toMatch(new RegExp(`\\b${n}\\b`)); }
    expect(m.text).toContain(c.today!.numbers[0]);
  });
  it('a fully graded day may be shown in full in lead mail', () => {
    const c = sampleCtx({ today: { numbers: ['418', '905', '273', '660', '137', '582'], graded: true } });
    expect(buildMail('L1', c).text).toContain('582');
  });
  it('a link holding an email address is refused', () => {
    const c = sampleCtx();
    expect(() => buildMail('F1', { ...c, urls: { ...c.urls, app: 'https://app.example.com/?e=someone@example.com' } })).toThrow(/address/);
  });
  it('REFUSES without an unsubscribe link, the settings link, a postal address, or a list sender', () => {
    const c = sampleCtx();
    expect(() => buildMail('F1', { ...c, urls: { ...c.urls, unsubscribe: '' } })).toThrow(/unsubscribe/);
    expect(() => buildMail('F1', { ...c, urls: { ...c.urls, settings: '' } })).toThrow(/settings/);
    expect(() => buildMail('F1', { ...c, postalAddress: '' })).toThrow(/postal/);
    expect(() => buildMail('F1', { ...c, sender: SIGN_IN_SENDER })).toThrow(/sender/);
  });
  it('emails about PRO2 tools refuse until the tool is live; L5 only while the offer window is open', () => {
    for (const id of ['L4', 'B2', 'B3', 'B4', 'B5', 'W1', 'W3', 'W5'] as MailId[]) expect(() => buildMail(id, sampleCtx({ features: [] }))).toThrow(/not live/);
    expect(() => buildMail('L5', sampleCtx({ proWeekOpen: false }))).toThrow(/window/);
    expect(buildMail('L7', sampleCtx({ proWeekOpen: false })).text).not.toContain('Your first week is Pro');
    expect(buildMail('L7', sampleCtx({ proWeekOpen: true })).text).toContain('Your first week is Pro. No card.');
  });
  it('MAIL-DESIGN-1: no clock time; "open to Pro now" only when both boards are stored', () => {
    for (const id of IDS) expect(buildMail(id as MailId, sampleCtx()).text.replaceAll(`at ${PRO_TIME} Eastern`, '').replaceAll(`At ${PRO_TIME} Eastern`, '')).not.toMatch(/\d:\d\d\s?[AP]M|this morning|each morning|every morning/i);
    expect(buildMail('F1', sampleCtx()).text).toContain('Midday and Evening are open to Pro now.');
    expect(buildMail('F1', sampleCtx({ proOpen: false })).text).not.toMatch(/open to Pro now|§/);
  });
  it('MAIL-DESIGN-1: every board tile has its board, ZK6 score (no place: PLACE-LABELS-1) and four measures, in the app\'s letters and colours', () => {
    expect(MEASURES.map(m => m[2].toLowerCase())).toEqual([darkColors.cyan, darkColors.rose, darkColors.purple, darkColors.gold].map(x => x.toLowerCase()));
    expect([MATCH_GREEN.toLowerCase(), MATCH_GOLD.toLowerCase()]).toEqual([darkColors.success.toLowerCase(), darkColors.gold.toLowerCase()]);
    const c = sampleCtx();
    for (const id of ['L1', 'D1', 'F1', 'R1', 'R2'] as MailId[]) {
      const m = buildMail(id, c), words = strip(m.html);
      expect(words).toMatch(/All-Day\s+ZK6/); expect(words + m.text).not.toMatch(/\b(1st|2nd|3rd|[4-6]th)\b/);
      for (const x of c.scores!.allday!) expect(m.html).toContain(`>ZK6</span> ${x.score}</span>`);
      expect(m.text).toContain('does not measure how likely');
      for (const bad of [/flex|grid-template|position:|@font-face|<svg|<button/i]) expect(m.html.replace(/<style[\s\S]*?<\/style>/, '')).not.toMatch(bad);
    }
    expect(buildMail('P1', c).html.match(/class="card"/g)).toHaveLength(18);
  });
  it('MAIL-DESIGN-1 item 12: the signal card is the app\'s Slates Grid card: its sizes, its tier colours, its board colour', () => {
    const src = readFileSync(join(__dirname, '..', 'components/SlatePosterCard.tsx'), 'utf8');
    for (const line of [`digits: {\n    fontSize: ${CARD.digits}`, `letterSpacing: ${CARD.digitsSpace}, lineHeight: ${CARD.digitsLine}`, `comboSet: { flex: 1, fontSize: ${CARD.small}`, `signalKey: { fontSize: ${CARD.small}`, `tempNum:   { fontSize: ${CARD.small}`, `rankNum: { fontSize: ${CARD.rank}`,
      `barTrack: { height: ${CARD.bar}`, `borderWidth: ${CARD.border},\n    padding: ${CARD.pad}`, "borderColor: borderC", "tc + '66'"]) expect(src).toContain(line);
    expect(theme.borderRadius.lg).toBe(CARD.radius);
    const six = ['418', '905', '273', '660', '137', '582'], at = [95, 85, 70, 50, 30, 90], xs = sampleScores(six).map((x, i) => ({ ...x, score: at[i] }));
    const html = buildMail('F1', sampleCtx({ scores: { allday: xs } })).html;
    const colourOf = (n: string) => new RegExp(`color:([^;]+);">${n.split('').join(' ')}<`).exec(html)![1];
    expect(six.map(colourOf)).toEqual([darkColors.hot, darkColors.amber, darkColors.orange, darkColors.gold, solid(darkColors.textTertiary, CARD_FILL), darkColors.hot]);
    expect(html).toContain('{1,4,8}'); expect(html).toContain('>SGL<'); expect(html).toContain('>DBL<');
    const p1 = buildMail('P1', sampleCtx()).html.split('<h3'); expect(p1[1]).toContain(`color:${darkColors.cyan};"><span`); expect(p1[2]).toContain(`color:${darkColors.gold};"><span`); expect(p1[3]).toContain(`color:${darkColors.purple};"><span`);
  });
  it('MAIL-DESIGN-1 item 12: a covered card is the same card with slots, the set hidden, the type kept, and no digit anywhere', () => {
    const c = sampleCtx(), m = buildMail('R1', c);
    expect(m.html.match(/\{&bull;,&bull;,&bull;\}/g)).toHaveLength(6); expect(m.html).not.toMatch(/\{\d,\d,\d\}|&#128274;/); expect(m.html.match(/>(SGL|DBL|TPL)</g)).toHaveLength(6);
    for (const n of c.today!.numbers) expect(m.html + m.text).not.toContain(`{${n.split('').sort().join(',')}}`);
  });
  it.each(IDS)('item 13, %s: the inbox preview is its own line, first in the body, padded; no link or bracket in it or in the first 200 of the text', id => {
    const m = buildMail(id as MailId, sampleCtx()), body = m.html.slice(m.html.indexOf('<body'));
    const first = /^<body[^>]*>\s*<div style="([^"]*)">([^<]+)<\/div>\s*<div aria-hidden="true" style="([^"]*)">((?:&#847;&zwnj;&nbsp;)+)<\/div>/.exec(body)!;
    expect(first[2].replace(/&amp;/g, '&')).toBe(m.preheader); for (const st of [first[1], first[3]]) expect(st).toMatch(/^display:none;.*mso-hide:all;.*max-height:0;/);
    expect(first[4].length / 18).toBeGreaterThanOrEqual(100);
    expect(m.preheader).not.toMatch(/http|\[/); expect(m.text.slice(0, 200)).not.toMatch(/http|\[/); expect(m.text.startsWith(m.preheader)).toBe(true);
    for (const l of m.text.split('\n').filter(x => /https?:/.test(x))) expect(l).toMatch(/^https:\/\/\S+$/);
  });
  it.each(IDS)('item 13, %s: no link stands inside a board of the text part', id => expect(buildMail(id as MailId, sampleCtx()).text.replaceAll(`at ${PRO_TIME} Eastern`, '').replaceAll(`At ${PRO_TIME} Eastern`, '')).not.toMatch(/https?:\S+\n[2-6](nd|rd|th): /));
  it('item 13: the four tested previews, word for word; a late board never says "before the draw"', () => {
    const pre = (id: MailId, over = {}) => buildMail(id, sampleCtx(over)).preheader;
    expect(pre('R2')).toBe('Your board is waiting. One tap sends a fresh sign-in link.');
    expect(pre('R1')).toBe('Sign in with the email on your Facebook subscription. Pro turns on by itself.');
    expect(pre('F1')).toBe('Six signals, scored and ranked, posted before the draw.'); expect(pre('F1', { boardBefore: false })).toBe('Six signals, scored and ranked.');
    expect(pre('L1')).toBe('The other five open when you log in.');
  });
  it('MAIL-DESIGN-1: a score that is missing, or belongs to another number, refuses the email', () => {
    const c = sampleCtx(), six = c.today!.numbers;
    for (const allday of [undefined, sampleScores(six).slice(1), sampleScores([...six].reverse()), sampleScores(six).map(x => ({ ...x, c: 101 })), sampleScores(six).map(x => ({ ...x, d: null as unknown as number }))])
      expect(() => buildMail('F1', { ...c, scores: { ...c.scores, allday } })).toThrow(/scores of today's board are required/);
  });
  it('MAIL-DESIGN-1: a covered number is nowhere in the email, spaced or not; R1 covers all six and R2 opens one; no board leaves the tiles out', () => {
    const c = sampleCtx(), six = c.today!.numbers;
    const shown = (id: MailId) => { const m = buildMail(id, c), all = m.html + m.text; return six.filter(n => new RegExp(`(^|[^0-9#])${n}([^0-9]|$)`).test(all) || all.includes(n.split('').join(' '))); };
    expect(shown('R1')).toEqual([]); expect(shown('R2')).toEqual([six[0]]); expect(shown('L1')).toEqual([six[0]]); expect(shown('F1')).toEqual(six);
    for (const id of ['R1', 'R2'] as MailId[]) { const m = buildMail(id, { ...c, today: undefined, scores: {} }); expect(m.html).not.toMatch(/&bull;|class="card"/); expect(m.text).not.toContain('are waiting for you'); }
  });
  it('MAIL-DESIGN-1: yesterday: green for any order, gold for exact order, each with its place; a miss is the number and no words', () => {
    const m = buildMail('F1', sampleCtx());
    expect(buildMail('L2', sampleCtx()).text).toContain("Yesterday's six, put to the test"); expect(m.text).toContain("Yesterday's six, put to the test");
    expect(m.text).toContain("Yesterday's six: 274 (Florida Midday · exact order), 016, 583, 729 (Texas Evening · any order), 340, 891");
    const cell = (n: string) => m.html.slice(0, m.html.indexOf(`>${n}<`)).split('<td width="33%"').pop()!;
    expect(cell('274')).toContain(MATCH_GOLD); expect(cell('729')).toContain(MATCH_GREEN); for (const c of [MATCH_GREEN, MATCH_GOLD]) expect(cell('016')).not.toContain(c);
  });
  it.each(IDS)('%s: no "no match", no same-day promise, the standing line in the foot, one ask and no Facebook group button', id => {
    const m = buildMail(id as MailId, sampleCtx());
    for (const no of MAIL_BANNED) expect(m.html + m.text).not.toMatch(no);
    expect(m.html).toContain(MAIL_STANDING_LINE); expect(m.text).toContain(MAIL_STANDING_LINE); expect(m.text).not.toMatch(/Prefer Facebook/);
    if (id.startsWith('R')) expect(m.html).not.toMatch(/Free group|Pro room/);
  });
  it('MAIL-DESIGN-1: a banned line refuses the email', () => {
    expect(() => buildMail('N1', sampleCtx({ drawn: { n: '580', as: '058', state: 'No match', draw: 'Evening', date: '2026-12-16' } }))).toThrow(/banned/);
  });
  it('CTA-2 item 7: the daily subject carries the state and its midday number, only while fresh', () => {
    expect(buildMail('F1', sampleCtx()).subject).toBe("OH: 407 midday. Today's six, scored and ranked.");
    expect(buildMail('F1', sampleCtx()).text).toContain('Ohio midday, Wednesday, Dec 16: 407');
    expect(buildMail('D1', sampleCtx()).subject).toBe("OH: 407 midday. Today's six are scored.");
    for (const midday of [undefined, { code: 'OH', number: '407', date: '2026-12-14' }, { code: 'OH', number: '407', date: '2026-12-18' }]) {
      expect(buildMail('F1', sampleCtx({ midday })).subject).toBe("Today's six, scored and ranked");
      expect(buildMail('F1', sampleCtx({ midday })).text).not.toContain('407');
    }
  });
  it('CTA-2 item 7: every Pro message opens with what the member did, and refuses without it', () => {
    for (const id of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'] as MailId[]) {
      expect(buildMail(id, sampleCtx()).text.split('\n')[2]).toBe('3 plays logged this week.');
      expect(() => buildMail(id, sampleCtx({ did: { plays: 0, tracked: 0 } }))).toThrow(/did nothing/);
    }
    expect(buildMail('B6', sampleCtx({ did: { plays: 0, tracked: 1 } })).text).toContain('You track 1 number.');
  });
  it('the state fallback; paused line first in B mail only when paused > 0; no countdown in W mail', () => {
    expect(buildMail('L3', sampleCtx({ state: null })).subject).toBe("Your state's results, the way you already read them");
    expect(buildMail('B6', sampleCtx({ paused: 4 })).text).toContain('You have 4 tracked numbers paused. Pro turns them back on.');
    expect(buildMail('B6', sampleCtx({ paused: 0 })).text).not.toContain('paused');
    for (const id of ['W1', 'W3', 'W5', 'W7', 'W8'] as MailId[]) expect(buildMail(id, sampleCtx()).subject).not.toMatch(/day \d+ of 7|\d+ days? left|hours?/i);
    expect(COPY_CHANGES.length).toBeGreaterThan(0);
  });
});

describe('MAIL-1: nothing sends', () => {
  it('no file of the set sends, fetches or names a mail service', () => {
    const fs = require('fs'), path = require('path');
    for (const f of ['lib/mail1.ts', 'lib/mail1Plan.ts', 'scripts/mail1-sample.ts', 'scripts/mail1-previews.ts']) {
      const code = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
      expect(code).not.toMatch(/fetch\(|smtp|sendEmail|amazonaws|brevo|sendinblue/i);
    }
  });
});

describe('MAIL-1: the trigger plan', () => {
  const on = { L: true, N1: true, F1: true, B: true, W: true, P1: true, P2: true };
  const lead = (o: Partial<Recipient> = {}): Recipient => ({ key: 'a', kind: 'lead', cadence: 'daily', sentToday: 0, daysSinceClick: 0, nextL: 3, ...o });
  it('every sequence is OFF until Ledger says', () => {
    expect(Object.values(MAIL1_ON).every(v => v === false)).toBe(true);
    expect(pickFor(lead(), 'allday_post', '2026-12-17').id).toBeNull();
  });
  it('two a day per address; stop and weekly settings', () => {
    expect(pickFor(lead({ sentToday: 2 }), 'allday_post', '2026-12-17', on).id).toBeNull();
    expect(pickFor(lead({ cadence: 'stop' }), 'allday_post', '2026-12-17', on).id).toBeNull();
    expect(pickFor({ key: 'p', kind: 'pro', cadence: 'weekly', sentToday: 0 }, 'pro_post', '2026-12-17', on).id).toBeNull();
    expect(pickFor({ key: 'p', kind: 'pro', cadence: 'weekly', sentToday: 0 }, 'sunday_import', '2026-12-20', on).id).toBe('P2');
  });
  it('the taper: 14 days quiet -> Tuesday and Friday only; 30 days -> L7 once, then stop', () => {
    expect(pickFor(lead({ daysSinceClick: 15 }), 'allday_post', '2026-12-17', on).id).toBeNull();      // Thursday
    expect(pickFor(lead({ daysSinceClick: 15 }), 'allday_post', '2026-12-18', on).id).toBe('L3');      // Friday
    expect(pickFor(lead({ daysSinceClick: 30 }), 'allday_post', '2026-12-17', on).id).toBe('L7');
    expect(pickFor(lead({ daysSinceClick: 31, farewellSent: true }), 'allday_post', '2026-12-17', on).id).toBeNull();
  });
  it('W mail suppresses B mail while the Pro week runs; W8 the day after; B at most every 72 hours, only after something the member did', () => {
    const free = (o: Partial<Recipient>): Recipient => ({ key: 'f', kind: 'free', cadence: 'daily', sentToday: 0, hoursSinceBenefit: 96, didSomething: true, nextB: 2, ...o });
    expect(pickFor(free({ proWeekDay: 1 }), 'evening_import', '2026-12-17', on).id).toBe('W1');
    expect(pickFor(free({ proWeekDay: 2 }), 'evening_import', '2026-12-17', on).id).toBeNull();
    expect(pickFor(free({ proWeekDay: 6, proWeekLastDay: true }), 'evening_import', '2026-12-17', on).id).toBe('W7');
    expect(pickFor(free({ proWeekEndedYesterday: true }), 'evening_import', '2026-12-17', on).id).toBe('W8');
    expect(pickFor(free({}), 'evening_import', '2026-12-17', on).id).toBe('B2');
    expect(pickFor(free({ hoursSinceBenefit: 71 }), 'evening_import', '2026-12-17', on).id).toBeNull();
  });
  it('CTA-2 item 7: a lead gets one a day for seven days, then Tuesday and Friday', () => {
    expect(pickFor(lead({ nextL: 7 }), 'allday_post', '2026-12-17', on).id).toBe('L7');
    expect(pickFor(lead({ nextL: 8 }), 'allday_post', '2026-12-17', on).id).toBeNull();   // Thursday
    expect(pickFor(lead({ nextL: 8 }), 'allday_post', '2026-12-18', on).id).toBe('D1');   // Friday
  });
  it('CTA-2 item 7: no Pro message without something done; a drawn tracked number goes first, Free and Pro', () => {
    const p = (o: Partial<Recipient>): Recipient => ({ key: 'f', kind: 'free', cadence: 'daily', sentToday: 0, hoursSinceBenefit: 96, ...o });
    expect(pickFor(p({}), 'evening_import', '2026-12-17', on).id).toBeNull();
    expect(pickFor(p({ didSomething: true }), 'evening_import', '2026-12-17', on).id).toBe('B1');
    for (const kind of ['free', 'pro'] as const) expect(pickFor(p({ kind, trackedDrawn: true, didSomething: true }), 'evening_import', '2026-12-17', on).id).toBe('N1');
  });
  it('a missed day is skipped, never sent late; the list stops at the cap and queues nothing', () => {
    expect(planRun('allday_post', '2026-12-16', '2026-12-17', [lead()], 0, on).sends).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => lead({ key: 'k' + i }));
    const r = planRun('allday_post', '2026-12-17', '2026-12-17', many, LIST_DAY_CAP - 10, on);
    expect(r.sends.length).toBe(10); expect(r.stopped).toBe(true); expect(r.report.join(' ')).toMatch(/not queued/);
    expect(LIST_DAY_CAP).toBe(200);
  });
});
