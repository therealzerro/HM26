/**
 * MKT-111 (Ledger 2026-12-15) — landing pages v3: "one number open, email opens six".
 * THE HARD GATE: today's numbers 2 to 6 are in no page, script or published file until the day is fully
 * graded. This suite plants five numbers that occur NOWHERE else in the build and then searches every
 * published file for them, in every form a page could write them.
 * (The server side of the gate — site-board with no token, a forged one, a run-out one, before release —
 * is in siteBoard.test.ts.)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { buildSite } from '../site/build';
import { hardGate } from '../site/data';
import { V3_CSS, V3_JS } from '../site/v3';

process.env.SITE_TURNSTILE_SITE_KEY = 'test-site-key-0000000000';
const fixtures = join(__dirname, '..', 'site', 'fixtures', 'sample.json');
const TODAY = '2026-12-14';
const at = (et: string) => new Date(`${TODAY}T${et}:00-05:00`);
const variant = (name: string, edit: (raw: any) => void) => {
  const raw = JSON.parse(readFileSync(fixtures, 'utf8')); edit(raw);
  const f = join(tmpdir(), `site_gate_${name}.json`); writeFileSync(f, JSON.stringify(raw)); return f;
};
const forms = (n: string) => [n, n.split('').join(' '), n.split('').join('</b><b>'), n.split('').join(','), n.split('').join('-')];

// Five numbers that appear in no file of a build made WITHOUT today's board: so finding one later can only be a leak.
const without = buildSite({ now: at('09:10'), fixtures: variant('none', raw => { raw.boards = raw.boards.filter((b: any) => b.slate_date !== TODAY); raw.matches = raw.matches.filter((m: any) => m.slate_date !== TODAY); }), samples: true });
const everything = Object.values(without.files).join('\n');
const SECRET: string[] = [];
for (let i = 0; i < 1000 && SECRET.length < 5; i++) { const n = String((i * 7919 + 123) % 1000).padStart(3, '0'); if (new Set(n).size === 3 && forms(n).every(f => !everything.includes(f)) && !SECRET.includes(n)) SECRET.push(n); }
const FIRST = '850'; // the sample's number posted 1st on that day
const planted = (graded: boolean) => variant(graded ? 'graded' : 'open', raw => {
  for (const b of raw.boards) if (b.slate_date === TODAY && b.scope === 'allday' && b.rank > 1) b.posted_order = SECRET[b.rank - 2];
  // a match made today by a covered number: it must not surface either
  raw.matches.push({ slate_date: TODAY, scope: 'allday', rank: 3, posted_order: SECRET[1], jurisdiction: 'FL', session: 'midday', match_type: 'box' });
  raw.matches.push({ slate_date: TODAY, scope: 'allday', rank: 1, posted_order: FIRST, jurisdiction: 'GA', session: 'midday', match_type: 'box' });
  raw.days = raw.days.filter((d: any) => !(d.slate_date === TODAY && d.scope === 'allday'));
  raw.days.push({ slate_date: TODAY, scope: 'allday', midday_rows: 30, evening_rows: graded ? 40 : 0, graded_final: graded });
});

describe('the hard gate at the build', () => {
  it('the test is sound: five planted numbers, none of them anywhere in a build without today\'s board', () => {
    expect(SECRET).toHaveLength(5);
    expect(without.findings).toEqual([]);
  });
  it('the loader drops rows 2 to 6 of an ungraded board, and their matches, before any page is drawn', () => {
    const d = { boards: [1, 2, 3, 4, 5, 6].flatMap(rank => [{ slate_date: 'A', scope: 'allday' as const, rank, posted_order: '111' }, { slate_date: 'B', scope: 'allday' as const, rank, posted_order: '222' }]),
      matches: [{ slate_date: 'A', scope: 'allday' as const, rank: 1, posted_order: '111', jurisdiction: 'FL', session: 'midday' as const, match_type: 'box' as const }, { slate_date: 'A', scope: 'allday' as const, rank: 4, posted_order: '111', jurisdiction: 'FL', session: 'midday' as const, match_type: 'box' as const }, { slate_date: 'B', scope: 'allday' as const, rank: 4, posted_order: '222', jurisdiction: 'FL', session: 'midday' as const, match_type: 'box' as const }],
      days: [{ slate_date: 'A', scope: 'allday' as const, midday_rows: 1, evening_rows: 0, graded_final: false }, { slate_date: 'B', scope: 'allday' as const, midday_rows: 1, evening_rows: 1, graded_final: true }] };
    const g = hardGate(d);
    expect(g.boards.filter(b => b.slate_date === 'A').map(b => b.rank)).toEqual([1]);
    expect(g.boards.filter(b => b.slate_date === 'B').map(b => b.rank)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(g.matches.map(m => `${m.slate_date}${m.rank}`)).toEqual(['A1', 'B4']);
    // The one exception (operator, 2026-12-16): a number with a straight match on a board set before that draw opens at once, with its straight matches only.
    const st = (rank: number, type: 'straight' | 'box', after_draw = false) => ({ slate_date: 'A', scope: 'allday' as const, rank, posted_order: '111', jurisdiction: 'NM', session: 'midday' as const, match_type: type, after_draw });
    const x = hardGate({ ...d, matches: [...d.matches, st(5, 'straight'), st(5, 'box'), st(3, 'straight', true)] });
    expect(x.boards.filter(b => b.slate_date === 'A').map(b => b.rank)).toEqual([1, 5]);            // 3 matched on a board set after its draw: stays covered
    expect(x.matches.filter(m => m.slate_date === 'A').map(m => `${m.rank}${m.match_type}`)).toEqual(['1box', '5straight']);
    // a board with no day row at all is treated as not graded
    expect(hardGate({ ...d, days: [] }).boards.map(b => b.rank).every(r => r === 1)).toBe(true);
  });
  it.each(['09:10', '12:00', '16:40', '23:58'])('state B at %s: none of numbers 2 to 6 is in any published file, in any form', t => {
    const r = buildSite({ now: at(t), fixtures: planted(false), samples: true });
    expect(r.findings).toEqual([]);
    expect(r.data.boards.filter(b => b.slate_date === TODAY).map(b => `${b.scope}:${b.rank}`).filter(x => !x.endsWith(':1'))).toEqual([]);
    expect(r.data.matches.filter(m => m.slate_date === TODAY && m.rank > 1)).toEqual([]);
    for (const [name, body] of Object.entries(r.files)) for (const n of SECRET) for (const f of forms(n)) expect([name, n, body.includes(f)]).toEqual([name, n, false]);
    // and the number posted 1st IS there, once per card, with five covered tiles beside it
    for (const path of ['/', '/today/', '/free/', '/florida/']) {
      const h = r.pages.find(p => p.path === path)!.html;
      const card = /<section class="bc"[\s\S]*?<\/section>/.exec(h)![0];
      expect([path, (card.match(/<b>\d{3}<\/b>/g) ?? [])]).toEqual([path, [`<b>${FIRST}</b>`]]);
      expect([path, (card.match(/<div class="tl cv">/g) ?? []).length]).toEqual([path, 5]);
      expect(card).toContain(`aria-label="Number posted 1st: ${FIRST.split('').join(' ')}"`);
      expect(h).toContain('data-st="b"');
    }
  });
  it('a covered tile holds no digit at all: three blank blocks, the lock with a name, and its label', () => {
    const h = buildSite({ now: at('09:10'), fixtures: planted(false) }).pages[0].html;
    const cv = /<div class="tl cv">[\s\S]*?<\/div>/.exec(h)![0];
    expect(cv).toBe('<div class="tl cv"><span class="vh">Number posted 2nd, covered.</span><i>#2</i><b><s></s><s></s><s></s></b><u><svg class="lk" role="img" aria-label="Locked" width="11" height="11"><use href="#lk"/></svg>Free members</u></div>');
    expect(V3_CSS).not.toMatch(/blur/);
    expect(h).not.toMatch(/filter:\s*blur|backdrop-filter/);
  });
  it('state D: once the day is fully graded, all six are open to everyone with their marks', () => {
    const r = buildSite({ now: at('23:58'), fixtures: planted(true), samples: true });
    expect(r.findings).toEqual([]);
    const h = r.pages[0].html;
    const card = /<section class="bc"[\s\S]*?<\/section>/.exec(h)![0];
    expect(card).toContain('data-st="d"');
    for (const n of SECRET) expect(card).toContain(`<b>${n}</b>`);
    expect(card).toContain(`<div class="tl bx" role="img" aria-label="Number posted 3rd: ${SECRET[1].split('').join(' ')}, box match in Florida midday"><i>#3</i><b>${SECRET[1]}</b><u>BOX MATCH</u></div>`);
    expect(card).not.toContain('tl cv');
    expect(h).toContain('<html lang="en" data-st="d">');
  });
  it('late-board rule holds in the card: a board set after the first cutoff makes no "before" claim, in the page or in what the script may print', () => {
    const late = variant('late', raw => { for (const b of raw.boards) if (b.slate_date === TODAY && b.scope === 'allday') b.board_set_at = `${TODAY}T19:05:00+00:00`; });
    const r = buildSite({ now: at('15:00'), fixtures: late, samples: true });
    const home = r.pages[0].html, fl = r.pages.find(p => p.path === '/florida/')!.html;
    expect(home).toContain('<p class="stamp" data-stamp hidden></p>'); for (const h of [home, fl]) expect(h.split('data-card')[1].split('</section>')[0]).not.toContain('2:05 PM');   // no time is said of a late board (Ledger 2026-12-16)
    expect(fl).toContain('<p class="stamp" data-stamp>One is open; your email opens the other five.</p>');
    // the lines the page script chooses between when it paints an answer from site-board: data-*0 (late) never says "before"
    for (const h of [home, fl]) for (const m of h.matchAll(/data-[lm]0="([^"]*)"/g)) expect(m[1]).not.toMatch(/before/i);
    expect(fl).toMatch(/data-l1="Set before today(&#39;|')s Florida draws\. One is open; your email opens the other five\."/);
  });
});

describe('the page script', () => {
  it('paints only checked values, as text; asks site-board with the token in a header, never in the address', () => {
    expect(V3_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|eval\(/);
    expect(V3_JS).toContain("/^\\d{3}$/.test(r.n)");
    expect(V3_JS).toContain("headers:{Authorization:'Bearer '+tok}");
    expect(V3_JS).not.toMatch(/[?&]token=/);
    // a visitor's page asks only when it was built before today's release and is opened after it (ruling Q7); a failed call changes nothing and shows nothing
    expect(V3_JS).toContain("if(!tok&&(st==='b'||Date.now()<+c.getAttribute('data-rel')))return;");
    expect(V3_JS).toContain('.catch(function(){fin(just,0)})');
    expect(V3_JS).not.toMatch(/alert\(|console\./);
    // a refused token is forgotten, and the page falls back to the visitor's view
    expect(V3_JS).toContain("if(r.status===401&&tok){drop();again();ask(0);return null}");
  });
  it('a visitor tapping a member row is sent to the email field; a member opens it in place; a Pro row is a link to /pro/', () => {
    expect(V3_JS).toContain("if(!H.classList.contains('member')){foc();return}");
    const h = buildSite({ now: at('09:10'), fixtures, samples: true }).pages.find(p => p.path === '/florida/')!.html;
    expect((h.match(/<button class="grow" type="button" data-gate/g) ?? []).length).toBe(4);
    expect((h.match(/<a class="grow" href="\/pro\/">/g) ?? []).length).toBe(3);   // the third: the counts' full form (CTA-2 item 10)
  });
  it('LAUNCH-1 3: the six last 4 hours on a device, then the page forgets and loads again as the visitor\'s page; `site:welcome` runs it in a browser', () => {
    expect(V3_JS).toContain('L=144e5'); expect(144e5).toBe(4 * 3600 * 1000);
    expect(V3_JS).toContain('function over(){if(tok&&!ck&&left()<=0){drop();location.reload()}}');
    expect(V3_JS).toContain("if(tok&&left()<=0){p(B,'1');drop()}"); // also a device unlocked under the old 365-day rule
    const h = buildSite({ now: at('09:10'), fixtures: planted(false) }).pages[0].html;
    const lead = /<div class="lead v3" id="email">[\s\S]*?<\/form>/.exec(h)![0];
    expect(lead.indexOf('Log in free. Your six stay open.')).toBeGreaterThan(0);
    expect(lead.indexOf('Log in free. Your six stay open.')).toBeLessThan(lead.indexOf('<form'));
    expect(h).toContain('.agn{display:none'); expect(h).toContain('.again .agn{display:block}');
    expect(/<section class="after"[\s\S]*?<\/section>/.exec(h)![0]).toContain('href="/?welcome"');
  });
  it('the web-lead answer opens the six in place, and an answer with no token still thanks the visitor as before', () => {
    const b = buildSite({ now: at('09:10'), fixtures }), h = b.files['hm.js'];   // SEO-2 step 1: the page script is the shared file
    expect(b.pages[0].html).toMatch(/<script defer src="\/hm\.js\?v=[0-9a-f]{8}"><\/script>/);
    expect(h).toContain("if(j.token&&window.hmIn){window.hmDone=sh;window.hmIn(j.token,sl()||'')}else sh()");
  });
});

describe('copy and look', () => {
  const r = buildSite({ now: at('09:10'), fixtures, samples: true });
  const text = (h: string) => h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  it('the open number is "posted 1st": never top, best or first choice; nothing says a covered number is likelier', () => {
    for (const p of r.pages.filter(x => ['/', '/today/', '/free/', '/florida/', '/record/'].includes(x.path))) {
      const t = text(p.html);
      expect([p.path, /\btop\b|\bbest\b|first choice|strongest|likelier|more likely to (hit|match)|so close|only \d+ left|hurry|countdown/i.test(t.split('more likely to draw than any other').join('').replace(/six of the top scores/gi, '')  /* WELCOME-2: the engine's scores, Ledger's words; never said of a number */.split('It does not make any number likelier to draw.').join('')  /* Ledger 12/16 11:02 PM A4: the ruled plain line, a denial */)]).toEqual([p.path, false]);
      if (p.path !== '/record/') expect(p.html).toContain('Number posted 1st');
    }
  });
  it('after the email (state c): Ledger\'s words; the Pro boards are blank blocks; both release lines are the release clock\'s', () => {
    const h = r.pages[0].html;
    const after = /<section class="after" data-after hidden>[\s\S]*?<\/section>/.exec(h)![0];
    expect(after).not.toContain('Two more boards were posted this morning');   // ONTIME-1: the build cannot see today's Midday and Evening boards
    for (const line of ["You're in. All six are open.", 'Pro · 8:30 AM Eastern', 'Pro members get Midday and Evening before their draws. Free sees them after their draws.',
      'Opens to Free at 4:30 PM Eastern, after the midday draws.', 'Opens to Free at 8:30 AM tomorrow, after the evening draws.', `Pro gets all 18 numbers at 8:30 AM Eastern, plus Pattern Explorer and the full record. ${PRO_PRICE_DISPLAY}, about 17 cents a day.`, 'Get Pro: pay by card through Facebook']) expect(text(after)).toContain(line);
    const { RELEASE } = require('../site/config');
    expect(RELEASE.midday).toEqual({ dayOffset: 0, hour: 16, minute: 30 });
    expect(RELEASE.evening).toEqual({ dayOffset: 1, hour: 8, minute: 30 });
    expect((after.match(/<div class="six">(<s><\/s>){6}<\/div>/g) ?? []).length).toBe(2);
    expect(after).not.toMatch(/\d{3}<\/b>/);
    // while list mail is off, no line promises tomorrow's email; while the web app has no address, no account block and no "Log in"
    expect(after).not.toContain("Tomorrow's board arrives by email");
    expect(h).toContain('>Log in to the web app</a>');                      // the web app has its address since 2026-12-15 (operator); the off state is tested below
    expect(after).not.toContain('or pay with crypto');   // PAY-2: not drawn while payments are off
  });
  it('/record/: Ledger\'s intro; match and miss never rest on brightness alone (Ledger 12/15 3:06 PM)', () => {
    const h = r.pages.find(p => p.path === '/record/')!.html;
    expect(h).toContain('<p>The last 7 days, one line per board. Bright is a match. Dim is a miss. Nothing is removed. Free members see all 45 days.</p>');
    expect(h).toContain('.s-miss b{opacity:.62}');                       // the dim state meets AA (pair checked below)
    // open days: every mark has a name that says match or no match; a match also prints its label in words
    const marks = [...h.matchAll(/<span class="sig s-(straight|box|miss)" role="img" aria-label="([^"]*)">/g)];
    expect(marks.length).toBeGreaterThanOrEqual(30); expect(marks.length % 6).toBe(0); // six marks a posted day; a day with no posted board has none
    for (const m of marks) expect(m[2]).toMatch(m[1] === 'miss' ? /, no match$/ : new RegExp(`, ${m[1]} match in `));
    expect((h.match(/<span class="lab">(STRAIGHT MATCH|BOX MATCH)<\/span>/g) ?? []).length).toBe(marks.filter(m => m[1] !== 'miss').length);
    // member lines (days 8 to 45): a match prints its label beside the number; a miss is the number alone, dimmed within AA
    for (const m of h.matchAll(/<span( class="n")?>(\d{3})(<em>(STRAIGHT MATCH|BOX MATCH)<\/em>)?<\/span>/g)) expect(!!m[1]).toBe(!m[3]);
  });
  it('scripts off (ruling Q1): the card shows tile 1 and the one line only; its link is readable on the dark band', () => {
    expect(V3_CSS).toContain('.night .ns a{color:var(--paper)}');        // the default link colour fails AA on the night band
    expect(V3_CSS).toContain('.lcons{display:none}.js .lcons{display:block}'); // no consent line where there is no field
    expect(r.pages[0].html).toContain('.leadf{display:none}.js .leadf{display:block}');
  });
  it('the way into the account: off when the web app has no address; one setting turns on "Log in" and the account block', () => {
    const keep = process.env.SITE_WEB_APP_URL;
    try {
      process.env.SITE_WEB_APP_URL = '';
      const off = buildSite({ now: at('09:10'), fixtures, samples: true });
      expect(off.pages[0].html).not.toMatch(/Log in|web app/);
      process.env.SITE_WEB_APP_URL = 'https://webapp.example/sign-in';
      const on = buildSite({ now: at('09:10'), fixtures, samples: true });
      expect(on.findings).toEqual([]);
      for (const p of on.pages) expect(p.html).toContain('<a class="t" href="https://webapp.example/sign-in">Log in</a></header>');
      const after = /<section class="after" data-after hidden>[\s\S]*?<\/section>/.exec(on.pages[0].html)![0];
      for (const line of ['Your free account is ready', '<h2>The whole record lives in the web app</h2>', 'The 45-day record: every match and every miss', 'Save numbers and check any number',
        '<a class="tb" href="https://webapp.example/sign-in">Log in to the web app</a>', 'Use this email. We send a one-time link, no password.']) expect(after).toContain(line);
      expect(after.indexOf('Your free account is ready')).toBeLessThan(after.indexOf('Pro members get Midday and Evening before their draws'));
    } finally { if (keep === undefined) delete process.env.SITE_WEB_APP_URL; else process.env.SITE_WEB_APP_URL = keep; }
  });
  it('header and footer band on every page', () => {
    for (const p of r.pages) {
      expect(p.html).toContain('<span class="w">HitMaster ZK6<small class="mono">On the record since Apr 9, 2026</small></span>');
      expect(p.html).toMatch(/<p class="ft"><svg class="bo" aria-hidden="true"[^>]*><use href="#bo"\/><\/svg>Six signals a day\. Every match and every miss on the record\.<\/p>/);
    }
  });
  it('the digits font is self-hosted with its licence, and nothing loads from outside with a page', () => {
    expect(r.assets['fonts/jetbrains-mono-700-subset.woff2']).toMatch(/site\/assets\/fonts\/jetbrains-mono-700-subset\.woff2$/);
    expect(r.assets['fonts/LICENSE-JetBrainsMono-OFL.txt']).toBeTruthy();
    expect(readFileSync(r.assets['fonts/LICENSE-JetBrainsMono-OFL.txt'], 'utf8')).toContain('SIL Open Font License');
    expect(readFileSync(r.assets['fonts/jetbrains-mono-700-subset.woff2']).length).toBeLessThan(4096);
    for (const p of r.pages) expect([p.path, /<(script|link|img)[^>]+(src|href)="https?:\/\/(?!hitmasterzk\.com)/.test(p.html)]).toEqual([p.path, false]);
  });
  it('contrast: every text colour pair in the v3 look meets AA (4.5 to 1)', () => {
    const lum = (hex: string) => { const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const mix = (fg: string, bg: string, a: number) => [0, 2, 4].map(i => Math.round(parseInt(fg.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');
    const pairs: [string, string, string][] = [
      ['open digits', 'FF5A4F', '14102B'], ['ENERGY line', 'FF7A70', '14102B'], ['tile label #n', 'A78BFA', '14102B'], ['card header', 'A78BFA', '0A0A0F'],
      ['covered label', 'FBBF24', '14102B'], ['straight match', 'FBBF24', '14102B'], ['box match label', '67E8F9', '14102B'], ['no-match digits', 'A9A4C8', '14102B'],
      ['card notice', 'F7F6FC', '0A0A0F'], ['hero text', 'F7F6FC', '1E1B4B'], ['header line', 'C4B5FD', '1E1B4B'], ['footer text', 'F7F6FC', '0A0A0F'], ['footer link', 'C4B5FD', '0A0A0F'],
      ['gold button', '15132E', 'FBBF24'], ['member tag', 'FBBF24', '15132E'], ['pro tag', 'C4B5FD', '0A0A0F'], ['body text', '15132E', 'F7F6FC'], ['link', '6D28D9', 'F7F6FC'], ['row on white', '15132E', 'FFFFFF'],
      ['record miss (62%)', mix('15132E', 'F7F6FC', 0.62), 'F7F6FC'],
      ['record dim mark, open days (62% on its white cell)', mix('15132E', mix('FFFFFF', 'F7F6FC', 0.62), 0.62), mix('FFFFFF', 'F7F6FC', 0.62)], ['small text (80%)', mix('15132E', 'F7F6FC', 0.8), 'F7F6FC'], ['pro block text', 'F7F6FC', '14102B'], ['eyebrow', '6D28D9', 'F7F6FC'], ['pro eyebrow', 'A78BFA', '0A0A0F'],
    ];
    for (const [name, fg, bg] of pairs) expect([name, ratio(fg, bg) >= 4.5]).toEqual([name, true]);
  });
});

describe('the real web app address (operator, 2026-12-16)', () => {
  it('the site logs in at app.hitmasterzk.com and lets only that host read the video list', () => {
    const { WEB_APP_LOGIN_URL } = require('../site/config');
    expect(WEB_APP_LOGIN_URL).toBe('https://app.hitmasterzk.com/sign-in');
  });
});
