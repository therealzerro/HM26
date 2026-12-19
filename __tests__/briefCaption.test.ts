/** BRIEF-CAPTIONS-1 and the captions PDF (Ledger 12/19 6:10 AM ET). The browser half is scripts/console-reels-check.ts and scripts/console-stay-check.ts. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { HELPLINE } from '../constants/helpline';
import { FREE_TIME, PRO_TIME } from '../constants/openTimes';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { BRIEF_DENIAL, BRIEF_STANDING, BRIEF_TIER_LINT, briefCaption, briefOpens } from '../lib/social/briefCaption';
import { lintStrings } from '../lib/social/briefLint';
import { VERBATIM } from '../site/lint';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8'), DAY = '2026-12-20', app = read('console/app.ts');
const pro = briefCaption('pro', DAY), free = briefCaption('free', DAY);

it('each says what Ledger ordered, with its own code and the clock file\'s times', () => {
  for (const x of [`Today's three boards are in the app at ${PRO_TIME}.`, 'All 18 in the app → hitmasterzk.com/bp1220', 'Subscribed on Facebook? Sign in with the same email. Pro turns on by itself.']) expect(pro).toContain(x);
  for (const x of ['ZK6 score', 'across past draws in 42 states & provinces', `Today's six open ${FREE_TIME.allday} in the app → hitmasterzk.com/bf1220`, `All 18 with Pro · ${PRO_PRICE_DISPLAY} · Pro opens ${PRO_TIME}.`]) expect(free).toContain(x);
  for (const t of [pro, free]) { for (const x of [BRIEF_STANDING, BRIEF_DENIAL, HELPLINE]) expect(t).toContain(x); expect(t.match(/hitmasterzk\.com/g)).toHaveLength(1); }
  expect(VERBATIM.claim).toBe(BRIEF_STANDING);
  expect([briefOpens('pro'), briefOpens('free')].map(x => x.replace(/\u00a0/g, ' '))).toEqual([`opens ${PRO_TIME}`, `opens ${FREE_TIME.allday}`]);
});
it('both pass the word check of their room', () => {
  for (const t of ['pro', 'free'] as const) expect(lintStrings(BRIEF_TIER_LINT[t], [{ where: t, text: briefCaption(t, DAY) }], { webApp: true, brief: true }).violations).toEqual([]);
});
it('the console card and the PDF print the same text, and copying it starts no teaser email', () => {
  const card = app.slice(app.indexOf('function briefCard'), app.indexOf('L1-DELAY-1: the teaser email rides'));
  expect(card).toContain('briefCaption(b.tier, day)'); expect(card).toContain('R.words'); expect(card).not.toMatch(/teaser\(|boardTeaser/);
  expect(read('scripts/render-captions-pdf.ts')).toContain('briefCaption(t.surface, dayISO)');
});
it('the PDF never leaves the console: the phone\'s sheet, or a new tab; and a dropped line is never a sign-out', () => {
  const pdf = app.slice(app.indexOf('function pdfControl'), app.indexOf('function briefCard'));
  expect(pdf).toContain("type: 'application/pdf'"); expect(pdf).toContain("target: '_blank'"); expect(pdf).not.toMatch(/location\s*[.=]/);
  expect(app.match(/d\.pdf\)/g) ?? []).toEqual([]); expect(app).toContain('C.gate.stillIn'); expect(app).toContain('e.status > 0 && e.status < 500');
});
