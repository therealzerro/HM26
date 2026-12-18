/** MAIL-DELAY-1 (Ledger 12/17 11:05 PM ET) and LEDGER CHECK 3 of WTP-RULE-1. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { SLOW_MAIL_DOMAIN, SLOW_MAIL_LINE, SLOW_MAIL_MARK, slowMail } from '../constants/slowMail';
import { MEMBER_COPY } from '../constants/memberCopy';
import { PRO_LADDER_LINES, PRO_WHERE_LINE, proSheetLines } from '../constants/ladder';
import { buildJoin } from '../join/build';

const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');

describe('MAIL-DELAY-1: the slow-mail line', () => {
  it('Yahoo, AOL and the mail they run; nobody else', () => {
    for (const e of ['a@yahoo.com', 'A@Yahoo.COM ', 'a@ymail.com', 'a@rocketmail.com', 'a@aol.com', 'a@aim.com', 'a@yahoo.co.uk', 'a@yahoo.ca', 'a@yahoo.com.mx', 'a@verizon.net', 'a@att.net', 'a@sbcglobal.net', 'a@bellsouth.net']) expect([e, slowMail(e)]).toEqual([e, true]);
    for (const e of ['a@gmail.com', 'a@icloud.com', 'a@outlook.com', 'a@hotmail.com', 'a@notyahoo.com', 'a@yahoo.com.evil.example', 'a@myaol.com', 'yahoo.com', 'a@', '', null, undefined]) expect([e, slowMail(e)]).toEqual([e, false]);
    expect(SLOW_MAIL_DOMAIN.flags).toBe('');
  });
  it('Ledger\'s line, word for word, and no time on the link', () => {
    expect(SLOW_MAIL_LINE).toBe('Yahoo and AOL mail can be slow. If it has not arrived in two minutes, tap Send it again.');
    expect(MEMBER_COPY.slowMail).toBe(SLOW_MAIL_LINE);
    expect(MEMBER_COPY.sentHelp).toBe("Didn't get it? Check your spam folder. The link works once.");
    expect(SLOW_MAIL_LINE).toContain(MEMBER_COPY.sendAgain);
    // no screen names how long the link lives: that is the operator's setting in the sign-in service
    for (const f of ['constants/memberCopy.ts', 'app/sign-in.tsx', 'app/auth-callback.tsx', 'join/config.ts', 'join/render.ts', 'docs/signin_email_template.html', 'docs/signin_email_template.txt', 'docs/signup_email_template.html', 'docs/signup_email_template.txt']) expect([f, /expires? in|one hour|60 minutes/i.test(read(f))]).toEqual([f, false]);
  });
  it('the web app shows it only for those addresses, above "Send it again"', () => {
    const s = read('app/sign-in.tsx');
    expect(s).toContain('{slowMail(sent) ? <Text style={[m.p, { fontWeight: \'700\' }]}>{C.slowMail}</Text> : null}');
    expect(s.indexOf('{C.slowMail}')).toBeLessThan(s.indexOf('{C.sendAgain}'));
  });
  it('the join page carries the line hidden, and its script shows it by the same pattern', () => {
    const files = buildJoin().files as unknown as Record<string, string | Uint8Array> | Map<string, string | Uint8Array>;
    const login = String(files instanceof Map ? files.get('login/index.html') : files['login/index.html']);
    expect(login).toContain(`<p data-slow="${SLOW_MAIL_DOMAIN.source.replace(/&/g, '&amp;')}" hidden><b>${SLOW_MAIL_LINE}</b></p>`);
    expect(login.indexOf('data-slow=')).toBeLessThan(login.indexOf('data-again'));
    expect(login).toContain("var sl=d.querySelector('[data-slow]');if(sl)sl.hidden=!new RegExp(sl.getAttribute('data-slow')).test((inp.value.trim().split('@').pop()||'').toLowerCase());");
    expect(login).toContain("Didn't get it? Check your spam folder. The link works once.");
    expect(login).not.toMatch(/one hour/);
  });
  it('the console marks those rows in the unfinished sign-ins', () => {
    expect(SLOW_MAIL_MARK).toBe('mail may be delayed');
    expect(read('console/app.ts')).toContain("slowMail(w.email) ? h('b', null, SLOW_MAIL_MARK) : ''");
  });
});

describe('MAIL-DELAY-1: a used or expired link, one tap to a new one', () => {
  const store = new Map<string, string>();
  beforeAll(() => { (globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } }; });
  afterAll(() => { delete (globalThis as unknown as { window?: unknown }).window; });
  it('the address asked with is kept on this browser for three days, longer than the 24 hours a link lives, and cleared at sign-in', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { askedAddress, forgetAsked, rememberAsked } = require('../lib/webMember') as typeof import('../lib/webMember');
    expect(askedAddress()).toBeNull();
    rememberAsked('reader@yahoo.com', 1_000_000);
    expect(askedAddress(1_000_000 + 3_600_000)).toBe('reader@yahoo.com');
    expect(askedAddress(1_000_000 + 25 * 3_600_000)).toBe('reader@yahoo.com'); expect(askedAddress(1_000_000 + 73 * 3_600_000)).toBeNull();
    store.set('hm:asked-email', JSON.stringify({ e: '<script>', at: Date.now() })); expect(askedAddress()).toBeNull();
    store.set('hm:asked-email', 'not json'); expect(askedAddress()).toBeNull();
    rememberAsked('reader@yahoo.com'); forgetAsked(); expect(askedAddress()).toBeNull();
    expect(read('lib/memberSignedIn.ts')).toContain('forgetAsked();');
  });
  it('the expired page names the address and sends the reader on; the sign-in page then sends the link without retyping', () => {
    const cb = read('app/auth-callback.tsx'), s = read('app/sign-in.tsx');
    expect(cb).toContain("router.replace((askedTo ? '/sign-in?again=1' : '/sign-in') as never)");
    expect(cb).toContain("{askedTo ? <Text style={m.p}>{C.expiredTo.replace('{email}', askedTo)}</Text> : null}");
    expect(s).toContain("const back = WEB_MEMBER && again === '1' && !first?.send ? askedAddress() : null;");
    expect(s).toContain("if (back) { setMode('signin'); setEmail(back); void send(back); return; }");
    expect(s).toContain('if (WEB_MEMBER) rememberAsked(cleanEmail(to));');
    expect(MEMBER_COPY.expiredTo).toBe('We will send it to {email}.');
    // the address is never put in a link
    expect(cb + s).not.toMatch(/again=1&|[?&]email=/);
  });
});

describe('WTP-RULE-1, LEDGER CHECK 3: where to play, in the Pro block only, only while the link is live', () => {
  it('Ledger\'s line; the ladder is untouched while the link is off', () => {
    expect(PRO_WHERE_LINE).toBe('How to play in every state, and where to play online');
    expect(proSheetLines(false)).toBe(PRO_LADDER_LINES);
    expect(proSheetLines(false).join(' ')).not.toMatch(/where to play/i);
    const on = proSheetLines(true);
    expect(on.slice(0, 4)).toEqual(PRO_LADDER_LINES.slice(0, 4));
    expect(on.slice(4)).toEqual(['Pattern Explorer and the Budget Planner', PRO_WHERE_LINE]);
    expect(on.join(' ').match(/how to play/gi)).toHaveLength(1);
  });
  it('the Pro block asks the server once and shows the line only on a link that passes every rule', () => {
    const c = read('components/member/ProCovered.tsx');
    expect(c).toContain('{proSheetLines(where).map(l => (');
    expect(c).toContain('.then(x => wherePlayShown(x) !== null).catch(() => { whereLive = null; return false; })');
    expect(c).toContain('const [where, setWhere] = useState(false);');
  });
  it('it is said nowhere public: the constant is read by the Pro block and nothing else', () => {
    const { execSync } = require('child_process') as typeof import('child_process');   // eslint-disable-line @typescript-eslint/no-require-imports
    const used = execSync("git grep -l 'PRO_WHERE_LINE\\|proSheetLines' -- '*.ts' '*.tsx'", { cwd: root, encoding: 'utf8' }).trim().split('\n').sort();
    expect(used).toEqual(['__tests__/mailDelay1.test.ts', 'components/member/ProCovered.tsx', 'constants/ladder.ts']);
  });
});
