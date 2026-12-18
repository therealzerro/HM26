/** CONSOLE-3 (Ledger 12/17 9:45 PM): five areas, nothing lost, four type sizes, one accent, and layout only. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { AREAS, MOVED, OLD_TABS, areaOf, type Section } from '../console/areas';
import { COPY as C } from '../console/copy';
import { visitSteps } from '../console/visits';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const app = read('console/app.ts'), css = read('console/console.css').replace(/\/\*[\s\S]*?\*\//g, '');
const sections = Object.values(AREAS).flat() as Section[];

describe('CONSOLE-3: five areas', () => {
  it('there are five, in the ruled order, each with a name; every section has a name and one area', () => {
    expect(Object.keys(AREAS)).toEqual(['today', 'members', 'results', 'growth', 'settings']);
    expect(Object.keys(C.areas)).toEqual(Object.keys(AREAS));
    expect(new Set(sections).size).toBe(sections.length);
    for (const s of sections) { expect([s, typeof C.sections[s]]).toEqual([s, 'string']); expect(AREAS[areaOf(s)]).toContain(s); }
    for (const a of Object.values(AREAS)) expect(a.length).toBeLessThanOrEqual(4);   // a short row, never a second scrolling strip
  });
  it('nothing lost: each of the eleven tabs and the header sign-out has a home, and every section runs code', () => {
    for (const t of [...OLD_TABS, 'sign out']) { expect([t, !!MOVED[t]]).toEqual([t, true]); for (const s of MOVED[t].to) expect(sections).toContain(s); }
    const tabs = app.slice(app.indexOf('const TABS:'), app.indexOf('\n', app.indexOf('const TABS:')));
    for (const s of sections) if (s !== 'session') expect([s, new RegExp(`\\b${s}: [\\w(), =>]*\\w+Tab\\b`).test(tabs)]).toEqual([s, true]);
    expect(app).toContain("if (at === 'session') next.replaceChildren(session())");
    // every call the old screens made is still made
    for (const call of ['api.members(', 'api.funnel(', 'api.links(', 'api.boards(', 'api.plays(', 'api.invites(', 'api.people(', 'api.memberPage(', 'api.list(', 'api.today(', 'api.todayMore(']) expect([call, app.includes(call)]).toEqual([call, true]);
    expect(app).toContain('onSignOut(false)'); expect(app).toContain('onSignOut(true)');
  });
  it('the shell changes layout only: it calls the server for nothing but the time left on this device', () => {
    const shell = app.slice(app.indexOf('function shell('), app.indexOf('\n}\n', app.indexOf('function shell(')));
    expect([...shell.matchAll(/\bapi\.(\w+)/g)].map(m => m[1]).filter(x => x !== 'codeUntil')).toEqual([]);
    expect(shell).not.toMatch(/freshCode|fetch\(/);
  });
  it('a member is found from any screen: the header box hands its words to the member list', () => {
    expect(app).toContain("go('members', { q: said })"); expect(app).toContain("let q = arg?.q ?? ''");
  });
  it('a member page ends with the boxed section, and a question opens beside what asked it', () => {
    const page = app.slice(app.indexOf('const open = async (who: string'), app.indexOf('if (del && !m.internal) erase();'));
    expect(page.indexOf("class: 'facts'")).toBeLessThan(page.indexOf("h('h4', null, M.actions), acts, slot"));
    expect(page.indexOf("h('h4', null, M.actions), acts, slot")).toBeLessThan(page.lastIndexOf('zone);'));
    const acts = page.slice(page.indexOf('const acts ='), page.indexOf('const zone ='));
    expect(acts).not.toMatch(/M\.del\b|M\.block\b/);
    expect(page.slice(page.indexOf('const zone ='))).toMatch(/M\.block[\s\S]*button\(M\.del, erase, 'danger'\)\), dslot\)/);
  });
});

describe('CONSOLE-3: the sheet', () => {
  it('four type sizes and no other', () => {
    const sizes = [...css.matchAll(/font(?:-size)?\s*:\s*([^;}]+)/g)].map(m => m[1].trim()).filter(v => v !== 'inherit');
    for (const v of sizes) expect([v, /^(var\(--t[1-4]\)|16px)/.test(v)]).toEqual([v, true]);
    expect(css).toMatch(/--t1:13px;--t2:16px;--t3:20px;--t4:28px/);
  });
  it('every button and field is at least 44 px tall', () => {
    for (const k of ['button', 'input', 'select']) expect(css).toMatch(new RegExp(`(^|\\})${k}\\{min-height:44px`, 'm'));
    expect(css).not.toMatch(/min-height:(?:[1-3]?\d|4[0-3])px/);
  });
  it('one accent for "needs you"; red only on what removes or blocks; teal on no member screen', () => {
    const need = [...css.matchAll(/([^{}]+)\{[^{}]*var\(--need\)[^{}]*\}/g)].map(m => m[1].trim());
    expect(need.sort()).toEqual(['.count', '.fast button.need', '.msg.open', '.switches li.fail b', '.today .answer', '.today li.check', '.today li.check .state'].sort());
    const red = [...css.matchAll(/([^{}]+)\{[^{}]*var\(--red\)[^{}]*\}/g)].map(m => m[1].trim());
    expect(red.sort()).toEqual(['.bad,.bad b', '.zone', '.zone h4', 'button.danger', 'form.reason.danger'].sort());
    for (const f of ['constants/theme.ts']) expect(read(f)).not.toMatch(/14b8a6|0f766e/i);
  });
  it('the places are a bar at the bottom of a phone and a rail from 820 px', () => {
    expect(css).toMatch(/\.rail\{position:fixed;left:0;right:0;bottom:0/);
    expect(css).toMatch(/@media \(min-width:820px\)\{\s*\.frame\{display:grid;grid-template-columns:var\(--rail\) minmax\(0,1fr\)/);
    expect(css).not.toMatch(/nav[^{]*\{[^}]*overflow-x:auto/);
  });
  it('the bar clears the home-bar area, and a new page cannot run with an older style sheet or script', () => {
    expect(css).toMatch(/\.rail\{[^}]*padding-bottom:var\(--safe\)/); expect(css).toContain('--safe:env(safe-area-inset-bottom,0px)');
    const build = read('console/build.ts');
    expect(build).toContain('href="console.css?v=${v(css)}"'); expect(build).toContain('src="console.js?v=${v(js)}"'); expect(build).toContain('Cache-Control: no-store');
  });
  it('the console still carries no analytics tag (part D is a plan)', () => {
    expect(app).not.toMatch(/gtag|googletagmanager|google-analytics/); expect(read('console/build.ts')).toContain("'googletagmanager', 'google-analytics'");
  });
});

describe('Growth, Visits (part D, way 3)', () => {
  const day = (made: number, came: number, week: number, pro: number) => ({ day: '2026-12-18', made, came, week, pro });
  it('each step with its share of the step it comes from; nothing to divide by shows no share', () => {
    expect(visitSteps([day(10, 8, 4, 1), day(10, 4, 2, 2)])).toEqual([{ key: 'made', n: 20, share: '' }, { key: 'came', n: 12, share: '60%' }, { key: 'week', n: 6, share: '50%' }, { key: 'pro', n: 3, share: '25%' }]);
    expect(visitSteps([]).map(s => s.share)).toEqual(['', '', '', '']);
  });
  it('one door to the report, told nothing about where it was opened; it reads what Today reads and nothing else', () => {
    const tab = app.slice(app.indexOf('async function visitsTab('), app.indexOf('/** PRO-WEEK-1: Pro weeks started, ended,'));
    expect(tab).toContain("href: 'https://analytics.google.com/analytics/web/#/p570856155/reports/intelligenthome', rel: 'noreferrer' }, V.open)");   // same tab: iOS gives a new-tab or scripted link to the browser, never to the app
    // Google's own list (analytics.google.com/.well-known/apple-app-site-association, read 12/18): /analytics/web/* with #*/reports/*
    const u = new URL(/href: '(https:\/\/analytics[^']+)'/.exec(tab)![1]); expect(u.pathname).toMatch(/^\/analytics\/web\//); expect(u.hash.slice(1)).toMatch(/^.*\/reports\/.+/);
    expect([...tab.matchAll(/\bapi\.(\w+)/g)].map(m => m[1])).toEqual(['todayMore']);
    expect(app.match(/https?:\/\/[a-z.]*google[a-z.]*/g)).toEqual(['https://analytics.google.com']);
  });
});

describe('CONSOLE-4: friction only', () => {
  it('Today: what needs him first, the rest in the ruled order, and no line lost', () => {
    expect(app).toContain("[...lines.filter(l => l.state === 'check'), ...lines.filter(l => l.state !== 'check')]");
  });
  it('a table of counts stays a table on a phone; the member list and the log stay cards with their labels', () => {
    const counts = app.slice(app.indexOf('async function countsTab('), app.indexOf('/** CONSOLE-3 part D, way 3'));
    expect(counts).not.toMatch(/(?<!\w)table\(/); expect(counts.match(/tight\(/g)!.length).toBe(6);
    expect(app).toContain('table([M.col.email, M.col.plan'); expect(app).toContain('table([G.col.at, G.col.by');
  });
  it('the import answer comes to the top of the screen: the count, what is missing, what is held, then the write button', () => {
    const tab = app.slice(app.indexOf('async function importTab('), app.indexOf('// OPS-15 D2: one confirm with the count'));
    const at = ['I.summary', 'I.missing.replace', 'list(I.held', 'I.guardOff', 'writePart(p,', 'I.byState', 'list(I.warnings', 'list(I.dropped', 'list(I.other,', 'list(I.pageOnly', "out.scrollIntoView({ block: 'start' })"].map(x => tab.indexOf(x));
    expect(at.every(i => i > 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});
