/**
 * OPS-13 — operator console, version 1: the gate and the five tabs. A plain web page; no framework.
 * It imports nothing from app/ or components/, and from lib/ only the sign-in bot check and the Facebook export reader (plus the pure
 * Where to play rules from constants/wherePlay.ts); and the member build cannot import this folder (metro stops it).
 * Every text goes on the page through textContent: nothing a member typed is ever read as markup.
 */
import { opensLine, reelRank, RUN_STEPS } from '../constants/reelOrder';
import { MIDDAY_RUNS_NEEDED, middayLeft, runLeft, runMinutes } from './reelEta';
import { visitSteps } from './visits';
import { BASE_WEEK, CROSS, contentView, markedAt, money, weekSteps, type Room } from './content';
import { allSaved, HOLD_MB, MB, place, sizeOf, toSave, total as weigh, type GroupId, type Part, type SaveFile } from './saveGroups';
import { briefCaption, briefOpens } from '../lib/social/briefCaption';
import { AREAS, areaOf, type Area, type Section } from './areas';
import MARK from './mark.webp';
import { BOT_CHECK_ELEMENT_ID, loadBotCheck } from '../lib/botCheck';
import { FB_SITE_LINK_LIVE, JOIN_HOST, JOIN_LINK_LIVE } from '../constants/searchSite';
import { parseSubscriberEmailExport } from '../lib/subscriberEmailParser';
import { urlRefusal, wordsRefusal, WHERE_PLAY_COPY, WHERE_PLAY_URL_MAX, WHERE_PLAY_WORDS_MAX } from '../constants/wherePlay';
import { COPY as C } from './copy';
import { Refused, type Alerts, type Gift, type AdjustWhat, type ConsoleApi, type Count, type History, type ListMail, type PressKind, type Reel, type ReelRun, type Teaser, type Workflow, type WorkflowRun, type Brief, type LogRow, type OrderRow, type Overview, type ImportMore, type People, type PeopleFilter, type ProKind, type SupportMessage, type SwitchRow, type TodayMore } from './types';
import { sampleApi } from './sample';
import { faultWords, lastFaults, todayLines, todayStamp, todaySummary } from './today';
import { likelyTypo } from './typo';
import { SLOW_MAIL_MARK, slowMail } from '../constants/slowMail';
import { GIFT_DAYS } from '../supabase/functions/_shared/giftLink';
import { TYPE_ON, TYPE_OPEN } from '../supabase/functions/_shared/switches';
import { MAIL_NAMES, type MailName } from '../supabase/functions/_shared/switches';
import { correctionTouches, previewImport } from '../lib/importPreview';
import * as live from './live';

declare const __SAMPLE__: boolean;
const P = C.pro;
type Kid = Node | string | null | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) e.setAttribute(k, v);
  for (const k of kids) if (k) e.append(k);
  return e;
}
const root = document.getElementById('app')!;
const show = (...kids: Kid[]) => { root.replaceChildren(...kids.filter((k): k is Node | string => !!k)); };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }) : P.openEnded);
const button = (label: string, on: () => void, cls = '') => { const b = h('button', { type: 'button', class: cls }, label); b.addEventListener('click', on); return b; };
const field = (label: string, attrs: Record<string, string>) => { const i = h('input', attrs); return { i, el: h('label', null, h('span', null, label), i) }; };
const table = (head: string[], rows: Kid[][], empty: string) => rows.length === 0 ? h('p', { class: 'empty' }, empty) : h('div', { class: 'scroll' }, h('table', null,
  h('thead', null, h('tr', null, ...head.map(t => h('th', { scope: 'col' }, t)))),
  h('tbody', null, ...rows.map(r => h('tr', null, ...r.map((c, i) => h('td', head[i] ? { 'data-label': head[i] } : null, c)))))));

/** CONSOLE-4: a table of short counts stays a table on a phone: one line a row, the headings once. The words lead, the numbers sit right. */
const tight = (head: string[], rows: string[][], empty: string) => rows.length === 0 ? h('p', { class: 'empty' }, empty) : h('table', { class: 'tight' + (head.length === 2 ? ' two' : ' auto') },
  h('thead', null, h('tr', null, ...head.map(t => h('th', { scope: 'col' }, t)))),
  h('tbody', null, ...rows.map(([name, ...cells]) => h('tr', null, h('th', { scope: 'row' }, name.replace(/^(\d\d)-(\d\d)$/, '$1\u2011$2')), ...cells.map(c => h('td', null, c))))));

/** Every write asks for a reason first, in the page (no browser prompt), and says what it is about to do. */
/** `fresh`: the actions that ask for a code typed for them (SESSION-1). The server refuses them without one. */
function askReason(what: string, run: (reason: string) => Promise<unknown>, after: () => void, prefill = '', fresh?: ConsoleApi, typed?: { word: string; note: string }): HTMLElement {
  const code = fresh ? codeField() : null;
  const r = field(P.reasonFor.replace('{what}', what), { type: 'text', maxlength: '200', autocomplete: 'off' });
  r.i.value = prefill;
  // CONSOLE-2 part B: a one-way step also asks for its word to be typed. The server asks for it again.
  const word = typed ? field(C.switches.typeIt.replace('{word}', typed.word), { type: 'text', maxlength: '12', autocomplete: 'off', autocapitalize: 'characters' }) : null;
  const said = h('p', { class: 'said', role: 'status' });
  const box = h('form', { class: 'reason' }, typed ? h('p', { class: 'said once' }, C.switches.once.replace('{what}', typed.note)) : '', r.el, word ? word.el : '', code ? code.el : '');
  const go = h('button', { type: 'submit', class: 'primary' }, P.confirm);
  box.append(h('div', { class: 'row' }, go, button(P.cancel, () => box.remove())), said);
  box.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (r.i.value.trim().length < 3) { said.textContent = P.needReason; return; }
    if (word && word.i.value.trim().toUpperCase() !== typed!.word) { said.textContent = C.switches.typeWrong.replace('{word}', typed!.word); return; }
    go.disabled = true;
    try { if (fresh) await fresh.freshCode(code!.i.value); await run(r.i.value); after(); } catch (e) { said.textContent = e instanceof Refused ? e.message : 'Try again.'; go.disabled = false; }
  });
  // A pre-filled reason (approve): the focus is on Confirm, so one tap accepts it; the text stays editable.
  // It never takes the cursor from someone already typing in the form.
  setTimeout(() => { if (!box.contains(document.activeElement)) (prefill ? go : r.i).focus(); }, 0);
  return box;
}

async function proTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  let o: Overview;
  try { o = await api.overview(); } catch (e) { if (e instanceof Refused && (e.status === 401 || e.status === 403)) onClosed(); else host.replaceChildren(h('p', { class: 'said' }, 'Could not load. Try again.')); return; }
  const again = () => { void proTab(api, host, onClosed); };
  const slot = h('div', null);
  const ask = (what: string, run: (r: string) => Promise<unknown>, prefill = '') => { slot.replaceChildren(askReason(what, run, again, prefill)); slot.scrollIntoView({ block: 'nearest' }); };

  const totals = h('section', null, h('h2', null, P.totals),
    h('p', { class: 'totals' }, ...Object.entries(o.by_source).map(([s, n]) => h('span', null, h('b', null, String(n)), ' ' + (P.source[s] ?? s)))),
    Object.keys(o.by_source).length === 0 && h('p', { class: 'empty' }, P.noActive),
    h('p', { class: 'fine' }, P.leftOut.replace('{n}', String(o.left_out))));

  const claims = h('section', null, h('h2', null, P.claims), table([P.col.asked, P.col.member, P.col.id, P.col.name, P.col.fits, ''],
    o.claims.map(c => [when(c.created_at), c.email, c.account, c.name ?? '', c.row ? P.fits[c.row] : '', h('div', { class: 'row' },
      button(P.approve, () => ask(`${P.approve} · ${c.account}`, r => api.decide(c.id, true, r), P.approveReason), 'primary'),
      button(P.reject, () => ask(`${P.reject} · ${c.account}`, r => api.decide(c.id, false, r))))]), P.noClaims));

  const acct = field(P.account, { type: 'text', autocomplete: 'off', required: '' });
  const days = field(P.days, { type: 'number', min: '1', max: '366', value: '30', required: '' });
  const why = field(P.reason, { type: 'text', maxlength: '200', autocomplete: 'off', required: '' });
  const gsaid = h('p', { class: 'said', role: 'status' });
  const gform = h('form', { class: 'grant' }, acct.el, days.el, why.el, h('button', { type: 'submit', class: 'primary' }, P.grantBtn), gsaid);
  gform.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (why.i.value.trim().length < 3) { gsaid.textContent = P.needReason; return; }
    try { await api.grant(acct.i.value, Number(days.i.value), why.i.value); again(); } catch (e) { gsaid.textContent = e instanceof Refused ? e.message : 'Try again.'; }
  });

  const active = h('section', null, h('h2', null, P.active), table([P.col.member, P.col.id, P.col.source, P.col.from, P.col.until, P.col.note, ''],
    o.active.map(a => [a.email, a.account, P.source[a.source] ?? a.source, when(a.starts_at), when(a.expires_at),
      a.source === 'facebook' ? (a.linked ? P.linked : P.notLinked) : (a.note ?? ''),
      button(P.end, () => ask(`${P.end} · ${a.account}`, r => api.end(a.id, r)), 'danger')]), P.noActive));

  const q = field(P.account, { type: 'text', autocomplete: 'off', required: '' });
  const hout = h('div', null);
  const hform = h('form', { class: 'find' }, q.el, h('button', { type: 'submit' }, P.find));
  hform.addEventListener('submit', async ev => {
    ev.preventDefault();
    let x: History;
    try { x = await api.history(q.i.value); } catch { hout.replaceChildren(h('p', { class: 'said' }, 'Try again.')); return; }
    hout.replaceChildren(!x.found ? h('p', { class: 'empty' }, P.notFound) : h('div', null,
      h('p', null, h('b', null, x.email), ` · ${x.account} · ${x.pro_now ? P.proNow : P.freeNow}${x.internal ? ' · ' + P.internal : ''}`),
      table([P.col.source, P.col.state, P.col.from, P.col.until, P.col.by, P.col.note], x.rows.map(r => [P.source[r.source] ?? r.source, r.status, when(r.starts_at), when(r.expires_at), r.created_by, r.note ?? '']), P.noActive)));
  });

  host.replaceChildren(totals, claims, slot, h('section', null, h('h2', null, P.grant), gform), active, h('section', null, h('h2', null, P.history), hform, hout));
}

const total = (n: number, word: string) => h('span', null, h('b', null, n.toLocaleString('en-US')), ' ' + word);
const counts = (title: string, rows: Count[], empty: string) => h('section', { class: 'counts' }, h('h2', null, title),
  rows.length ? h('dl', null, ...rows.flatMap(r => [h('dt', null, r.key), h('dd', null, r.n.toLocaleString('en-US'))])) : h('p', { class: 'empty' }, empty));
/** Date and time, Eastern. The year only when it is not this one (Ledger 12/17 3:35 PM). */
const stamp = (iso: string) => { const d = new Date(iso), y = (x: Date) => x.toLocaleString('en-US', { timeZone: 'America/New_York', year: 'numeric' });
  return d.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', ...(y(d) === y(new Date()) ? {} : { year: 'numeric' as const }), hour: 'numeric', minute: '2-digit' }) + ' ET'; };
/** Runs a load; a refused one closes the console, any other failure says so in place. Returns null when it did not load. */
async function load<T>(get: () => Promise<T>, host: HTMLElement, onClosed: () => void): Promise<T | null> {
  try { return await get(); } catch (e) {
    if (e instanceof Refused && (e.status === 401 || e.status === 403)) onClosed(); else host.replaceChildren(h('p', { class: 'said', role: 'alert' }, C.failed));
    return null;
  }
}

/** CONSOLE-3: Members is the list and a member's page, and nothing else: it opens at once, with no count to wait for. */
async function membersTab(api: ConsoleApi, host: HTMLElement, _onClosed: () => void, nav: Nav, arg?: NavArg): Promise<void> {
  host.replaceChildren(giftPart(api, nav), peoplePart(api, nav, arg));
}

/** GIFT-PRO-1: make a link, see every gift, cancel or end one. Folded: the list of members stays the first thing on the page. The link is on the page until it is left, and nowhere else. */
function giftPart(api: ConsoleApi, nav: Nav): HTMLElement {
  const G = C.gift, body = h('div', null, h('p', { class: 'fine' }, C.loading)), fold = h('details', { class: 'fold gift' }, h('summary', null, h('b', null, G.title), h('span', { class: 'fine' }, G.fold)), body);
  const why = (e: unknown) => (e instanceof Refused ? e.message : C.failed);
  const listBox = h('div', null), said = h('p', { class: 'said', role: 'status' });
  const draw = (all: Gift[], every = false): void => {
    const slot = h('div', { class: 'slot' });
    const ask = (title: string, go: string, done: string, run: () => Promise<unknown>) => { slot.replaceChildren(confirmBox({ title, go, danger: true, run: async () => { await run(); return done; } }, () => slot.replaceChildren(), line => { said.textContent = line; void list(every); })); slot.scrollIntoView({ block: 'nearest' }); };
    const line = (t: string, ...kids: Kid[]) => h('span', { class: 'fine' }, t, ...kids);
    const state = (g: Gift): HTMLElement => {
      const who = g.account ? button(g.email ?? g.account, () => nav.go('members', { member: g.account! }), 'link') : G.deleted, [a, b] = G.state.claimed.replace('{date}', g.claimed_at ? when(g.claimed_at) : '').split('{account}');
      return h('span', { class: 'gift-state' }, g.state === 'claimed' ? h('b', null, a, who, b) : h('b', null, G.state[g.state]),
        g.state === 'waiting' && line(G.until.replace('{date}', when(g.expires_at))), g.state === 'waiting' && g.one_address && line(G.oneAddress + (g.mailed_at ? '. ' + G.mailed.replace('{date}', when(g.mailed_at)) : '')),
        g.days_left && line(G.left[g.days_left].replace('{date}', g.ends ? when(g.ends) : '')));
    };
    const rows = every ? all : all.slice(0, 20);
    listBox.replaceChildren(h('h3', null, G.list), table([G.col.days, G.col.note, G.col.made, G.col.state, ''], rows.map(g => [G.day.replace('{n}', String(g.days)), g.note ?? '', when(g.made_at), state(g),
      g.state === 'waiting' ? button(G.cancel, () => ask(G.cancelAsk, G.cancel, G.cancelDone, () => api.giftCancel(g.id))) : g.days_left === 'on' || g.days_left === 'held' ? button(G.end, () => ask(G.endAsk, G.end, G.endDone, () => api.giftEnd(g.id)), 'danger') : '']), G.none),
      ...(all.length > rows.length ? [button(G.all.replace('{n}', String(all.length)), () => draw(all, true))] : []), slot);
  };
  const list = async (every = false): Promise<boolean> => {
    try { const all = await api.gifts(); if (!all) { body.replaceChildren(h('p', { class: 'fine' }, G.off)); return false; } draw(all, every); } catch (e) { listBox.replaceChildren(h('p', { class: 'said', role: 'alert' }, why(e))); }
    return true;
  };
  const make = (): HTMLElement => {
    let days = 0;
    const email = field(G.email, { type: 'email', autocomplete: 'off' }), note = field(G.note, { type: 'text', maxlength: '200', autocomplete: 'off' }), out = h('div', { role: 'status' });
    const picks = GIFT_DAYS.map(n => { const b = button(G.day.replace('{n}', String(n)), () => { days = n; picks.forEach(x => x.setAttribute('aria-pressed', String(x === b))); }); b.setAttribute('aria-pressed', 'false'); return b; });
    const go = h('button', { type: 'submit', class: 'primary' }, G.make);
    const f = h('form', { class: 'find' }, email.el, note.el, go);
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!days) { out.replaceChildren(h('p', { class: 'said' }, G.needDays)); return; }
      const to = email.i.value.trim().toLowerCase(); go.disabled = true; out.replaceChildren(h('p', { class: 'said' }, G.making));
      try {
        const m = await api.giftMake(days, to, note.i.value), line = h('p', { class: 'said' });
        const send = to ? button(G.send, async () => { send!.disabled = true; line.textContent = G.sending; try { const r = await api.giftSend(m.id, m.link, to); line.textContent = r.sent ? G.sent.replace('{email}', to) : G.notSent.replace('{why}', r.why); if (r.sent) void list(); else send!.disabled = false; } catch (e) { line.textContent = why(e); send!.disabled = false; } }) : null;
        out.replaceChildren(h('div', { class: 'gift-made' }, h('p', null, h('b', null, G.made.replace('{n}', String(m.days)).replace('{date}', when(m.expires_at)))), h('p', null, h('code', null, m.link)), h('p', { class: 'fine' }, to ? G.forOne.replace('{email}', to) : G.forAny), h('p', { class: 'fine' }, G.once),
          h('div', { class: 'row' }, button(G.copy, () => { void navigator.clipboard.writeText(m.link).then(() => { line.textContent = G.copied; }, () => { line.textContent = G.copyFailed; }); }, 'primary'), send), to && h('p', { class: 'fine' }, G.switchNote), line));
        email.i.value = note.i.value = ''; void list();
      } catch (e) { out.replaceChildren(h('p', { class: 'said' }, why(e))); }
      go.disabled = false;
    });
    const testSaid = h('p', { class: 'said', role: 'status' });
    const test = button(G.test, async () => { test.disabled = true; testSaid.textContent = ''; try { const t = await api.giftTest(); testSaid.textContent = t.sent ? G.testSent.replace('{subject}', t.subject ?? '') : G.notSent.replace('{why}', t.why); } catch (e) { testSaid.textContent = why(e); } test.disabled = false; }, 'link');
    return h('div', null, h('p', { class: 'fine' }, G.help), h('p', { class: 'gift-label' }, G.days), h('div', { class: 'row chips', role: 'group', 'aria-label': G.days }, ...picks), f, out, test, testSaid);
  };
  let opened = false;
  fold.addEventListener('toggle', () => { if (!fold.open || opened) return; opened = true; body.replaceChildren(make(), said, listBox); void list(); });   // nothing is asked of the server until it is opened
  return fold;
}

/** CONTENT-LEDGER-1 C: what the week's posts brought, readable in ten seconds: one small table first, the rest under it. Counts only; nothing to press. */
async function contentCard(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const K = C.content, got = await load(() => api.content(null, 14).then(d => ({ d })), host, onClosed); if (!got) return;
  if (!got.d) { host.replaceChildren(h('section', null, h('h2', null, K.title), h('p', { class: 'empty' }, K.off))); return; }
  const v = contentView(got.d), n = (x: number) => x.toLocaleString('en-US'), md = (d: string) => d.slice(5), kind = (k: string) => C.reels.kind[k] ?? k;
  const joined = (m: { n: number; sale: number }) => (m.sale ? K.sale.replace('{n}', n(m.n)).replace('{s}', n(m.sale)) : n(m.n));
  const post = (p: typeof v.posts[number]) => [`${kind(p.kind)}, ${K.room[p.room]}, ${md(p.day)}${p.posted_at ? ', ' + K.postedAt.replace('{at}', whole(p.posted_at)) : ''}`, n(p.signups), n(p.accounts), n(p.weeks)];
  const some = v.posts.filter(p => p.signups + p.accounts + p.weeks > 0), idle = v.posts.filter(p => p.signups + p.accounts + p.weeks === 0);
  const small = (head: readonly string[], rows: string[][]) => tight([...head], rows, C.list.none);
  host.replaceChildren(
    h('section', null, h('h2', null, K.title), h('p', { class: 'fine' }, K.span.replace('{a}', md(v.now.from)).replace('{b}', md(v.now.to))),
      small([K.col.what, K.col.now, K.col.before], [...(['posts', 'signups', 'accounts', 'weeks'] as const).map(x => [K.row[x], n(v.now[x]), n(v.before[x])]),
        [K.row.paying, joined(v.now), joined(v.before)], [K.row.revenue, money(v.now, K), money(v.before, K)]]),
      h('p', { class: 'fine' }, got.d.roster_at ? K.roster.replace('{at}', whole(got.d.roster_at)) : K.rosterNone),
      ...K.labels.map(l => h('p', { class: 'fine' }, l))),
    h('section', null, h('h2', null, K.hands), small([K.col.what, ''], [[K.minutes, CROSS.minutes.join(' to ')], [K.clicks, K.clicksAre.replace('{a}', n(Math.round(CROSS.usual * CROSS.clicks / 10) * 10)).replace('{b}', n(Math.round(CROSS.full * CROSS.clicks / 10) * 10))]])),
    weekFold(api),
    h('details', { class: 'fold' }, h('summary', null, K.rooms), small(K.roomCol, v.rooms.map(r => [K.room[r.room], n(r.posts), n(r.signups), n(r.accounts), n(r.weeks)]))),
    h('details', { class: 'fold' }, h('summary', null, K.days), small(K.dayCol, v.days.map(d => [md(d.day), n(d.posts), n(d.signups), n(d.accounts), joined(d), money(d, K)]))),
    h('details', { class: 'fold' }, h('summary', null, K.posts), some.length ? small(K.postCol, some.map(post)) : h('p', { class: 'empty' }, K.postsNone),
      idle.length ? h('details', null, h('summary', null, K.more.replace('{n}', String(idle.length))), small(K.postCol, idle.map(post))) : null));
}

/** PART D: the baseline week. Read when it is opened and each time it is opened again; nothing is collected for it and no clock runs. */
function weekFold(api: ConsoleApi): HTMLElement {
  const K = C.content, W = K.week, { from, to } = BASE_WEEK, md = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'numeric', day: 'numeric' }).replace(',', '');
  const box = h('div', { class: 'week' }), fold = h('details', { class: 'fold' }, h('summary', null, W.title.replace('{a}', md(from)).replace('{b}', md(to))), box); let asked = 0;
  fold.addEventListener('toggle', () => { if (!fold.open) return; const mine = ++asked; box.replaceChildren(h('p', { class: 'fine' }, C.loading));
    void Promise.all([api.week(from, to), api.content(to, 7)]).then(([w, d]) => {
      if (mine !== asked) return; if (!w || !d) { box.replaceChildren(h('p', { class: 'empty' }, W.off)); return; }
      const v = contentView(d), n = (x: number) => x.toLocaleString('en-US');
      const fact = (a: string, b: string) => b && h('p', { class: 'fine' }, `${a}: ${b}`);
      box.replaceChildren(h('p', { class: 'fine' }, w.today <= to ? W.sofar.replace('{at}', todayStamp(new Date().toISOString())).replace('{b}', md(to)) : W.whole),
        h('h2', null, W.steps), h('p', { class: 'fine' }, W.stepsNote),
        h('ol', { class: 'steps' }, ...weekSteps(w, W).map(s => h('li', { 'data-step': s.id }, h('b', null, W.step[s.id][0]), h('p', null, s.times), fact(W.whoIs, s.who), fact(W.minsIs, s.minutes), fact(W.machineQ, W.step[s.id][1])))),
        h('h2', null, W.rooms), tight([...W.roomCol], v.rooms.map(r => [K.room[r.room], n(r.posts), r.posts ? n(markedAt(w, [r.room as Room])) : '', n(r.signups), n(r.accounts), n(r.weeks)]), C.list.none),
        h('p', { class: 'fine' }, W.roomNote), h('p', { class: 'fine' }, W.money.replace('{n}', n(v.now.n)).replace('{usd}', money(v.now, K))), h('p', { class: 'fine' }, W.read.replace('{at}', clock())));
    }, () => { if (mine === asked) box.replaceChildren(h('p', { class: 'said', role: 'alert' }, C.failed)); }); });
  return fold;
}

/** Growth opens on it: the card first, the counts under it. Each loads by itself, so the card never waits. */
async function growthTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, nav: Nav): Promise<void> {
  const card = h('div', { class: 'stack' }), rest = h('div', { class: 'stack' }); host.replaceChildren(card, rest);
  await Promise.all([contentCard(api, card, onClosed), countsTab(api, rest, onClosed, nav)]);
}

/** The operator's goal for paying Facebook Pro members (Ledger 12/18). */
const PRO_GOAL = 4000;
type WhoCounts = Record<PeopleFilter, number>;
/** One count that opens its own list. */
const whoNum = (w: WhoCounts, k: PeopleFilter, go: (k: PeopleFilter) => void, words: string, big = false) => {
  const b = button('', () => go(k), big ? 'big' : ''); b.replaceChildren(h('b', null, w[k].toLocaleString('en-US')), h('span', null, words)); return b; };
const goalBar = (w: WhoCounts) => h('label', { class: 'goal' }, h('b', null, C.people.who.goal.replace('{n}', w.roster.toLocaleString('en-US')).replace('{of}', PRO_GOAL.toLocaleString('en-US'))), h('progress', { max: String(PRO_GOAL), value: String(w.roster) }));
/** COUNTS-FB-1: the Members card and the Facebook Pro card, from the answer Members itself reads, so the two screens cannot differ. Each number opens its list there. */
function whoCards(p: People & { who: WhoCounts }, nav: Nav): HTMLElement[] {
  const W = C.people.who, N = W.counts, w = p.who, go = (k: PeopleFilter) => nav.go('members', { filter: k });
  const num = (k: PeopleFilter, words: string = W.of[k], big = false) => whoNum(w, k, go, words, big);
  return [
    h('section', { class: 'who-now' }, h('h2', null, C.members.totals), h('p', { class: 'fine' }, N.tap), h('div', { class: 'blocks' },
      h('div', { class: 'block' }, num('all', W.block.all, true), num('signed'), num('never'), num('free')),
      h('div', { class: 'block' }, num('pro', N.proNow, true), num('trial', N.trial), num('paying', N.paying), num('given', N.given), ...(['left', 'invite', 'other'] as const).filter(k => w[k] > 0).map(k => num(k))))),
    h('section', { class: 'who-now fb' }, h('h2', null, N.fb), h('div', { class: 'blocks' }, h('div', { class: 'block' }, num('roster', N.roster, true), num('roster_in', N.roster_in), num('roster_out', N.roster_out),
      w.roster_since !== undefined && (p.r1_at ? num('roster_since', N.since.replace('{at}', stamp(p.r1_at))) : h('p', { class: 'fine' }, N.noMail)))),
      goalBar(w), p.roster_at !== undefined && h('p', { class: 'fine' }, p.roster_at ? N.from.replace('{date}', when(p.roster_at)) : N.never)),
  ];
}

/** CONSOLE-3: Growth, Counts. Every count panel that sat under the member list, unchanged. Counts only. */
async function countsTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, nav: Nav): Promise<void> {
  const M = C.members;
  const got = await load(() => Promise.all([api.members('', 0), api.funnel(30), api.links(), api.boards(), api.plays(), api.invites(), api.people('', 'all', 0)]), host, onClosed); if (!got) return;
  const [m, u, k, b, pl, iv, pp] = got, who = pp?.who;
  host.replaceChildren(...(pp && who ? whoCards({ ...pp, who }, nav) : []),
    h('section', null, !who && h('h2', null, M.totals), h('p', { class: 'totals' }, ...(who ? [] : [total(m.total, M.total), total(m.free, M.free), total(m.pro, M.pro)]), total(m.active_7, M.active7), total(m.active_30, M.active30)),
      h('p', { class: 'fine' }, P.leftOut.replace('{n}', String(m.left_out))), h('p', { class: 'fine' }, M.neverOpened.replace('{n}', String(m.never_opened))), h('p', { class: 'fine' }, M.activeNote)),
    ((k ? h('section', null, h('h2', null, M.links.replace('{n}', String(k.today)).replace('{cap}', String(k.cap))), h('p', { class: 'fine' }, M.linksMore.replace('{n}', String(k.last_24h)).replace('{cap}', String(k.cap))))
      : h('section', null, h('p', { class: 'fine' }, M.linksOff)))) || '',
    ((u ? h('section', null, h('h2', null, M.funnel.replace('{n}', String(u.days))),
      tight([M.step, M.count], (Object.keys(M.steps) as (keyof typeof M.steps)[]).map(k => [M.steps[k], u[k].toLocaleString('en-US')]), ''),
      h('p', { class: 'fine' }, M.also.replace('{a}', String(u.numbers_saved)).replace('{b}', String(u.states_picked))), h('p', { class: 'fine' }, M.funnelNote),
      h('h2', null, M.byOrigin), tight([M.originCol.where, M.originCol.opens, M.originCol.facebook, M.originCol.site, M.originCol.claims],
        u.by_origin.map(o => [M.origin[o.origin] ?? o.origin, String(o.opens), String(o.facebook), String(o.site), String(o.claims)]), C.list.none))
      : h('section', null, h('p', { class: 'fine' }, M.funnelOff)))) || '',
    ((b ? h('section', null, h('h2', null, M.boards), tight([M.boardsCol.kind, M.boardsCol.n], (['on_time', 'after_some', 'after_all'] as const).map(x => [M.boardsRow[x], b[x].toLocaleString('en-US')]), ''),
      h('p', { class: 'fine' }, M.boardsMatches.replace('{a}', String(b.matches_on_time)).replace('{b}', String(b.straight_on_time)).replace('{c}', String(b.matches_late)).replace('{d}', String(b.straight_late))),
      h('p', { class: 'fine' }, M.boardsNote.replace('{from}', b.from).replace('{through}', b.through).replace('{n}', String(b.left_out))),
      h('h2', null, M.boardsDay), tight([M.boardsCol.day, M.boardsCol.on, M.boardsCol.late, M.boardsCol.mOn, M.boardsCol.mLate], b.by_day.map(x => [x.key.slice(5), String(x.on_time), String(x.late), String(x.matches_on_time), String(x.matches_late)]), C.list.none))
      : h('section', null, h('p', { class: 'fine' }, M.boardsOff)))) || '',
    ((pl ? h('section', null, h('h2', null, M.plays), h('p', { class: 'fine' }, M.playsNote.replace('{m}', String(pl.members)).replace('{s}', String(pl.sharing))),
      tight([M.playsCol.day, M.playsCol.logged, M.playsCol.matched, M.playsCol.straight], pl.by_day.filter(x => x.logged > 0).map(x => [x.key.slice(5), String(x.logged), String(x.matched), String(x.straight)]), C.list.none))
      : h('section', null, h('p', { class: 'fine' }, M.playsOff)))) || '',
    ((iv ? h('section', null, h('h2', null, M.invites), tight([M.step, M.count], (Object.keys(M.invitesCol) as (keyof typeof M.invitesCol)[]).map(x => [M.invitesCol[x], iv[x].toLocaleString('en-US')]), ''), h('p', { class: 'fine' }, M.invitesNote))
      : h('section', null, h('p', { class: 'fine' }, M.invitesOff)))) || '',
    pro7Counts(api), proWeekCounts(api),
    h('div', { class: 'grid' }, (k && counts(M.linksByDay, k.by_day, C.list.none)) || '', counts(M.byDay, m.by_day, C.list.none), counts(M.byStream, m.by_stream, C.list.none), counts(M.byTag, m.by_tag, C.list.none)));
}

/** CONSOLE-3 part D, way 3: Growth, Visits. One door to Google's report, then our own steps. Reads what Today reads; sends nothing to Google. */
async function visitsTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const V = C.visits;
  const got = await load(() => api.todayMore().then(m => ({ m })), host, onClosed); if (!got) return;
  const days = got.m?.counts;
  host.replaceChildren(
    // CONSOLE-GA-APP: Google's iPhone app takes web links only to a report page, and iOS hands over only a plain same-tab link. So: the report's own address, no target, no script.
    h('section', null, h('h2', null, V.report), h('p', { class: 'fine' }, V.reportHelp), h('p', null, h('a', { class: 'out', href: 'https://analytics.google.com/analytics/web/#/p570856155/reports/intelligenthome', rel: 'noreferrer' }, V.open))),
    ...(days ? [
      h('section', null, h('h2', null, V.steps.replace('{n}', String(days.length))), h('p', { class: 'fine' }, V.stepsHelp),
        h('table', { class: 'tight' }, h('thead', null, h('tr', null, ...[V.col.step, V.col.n, V.col.share].map(x => h('th', { scope: 'col' }, x)))),
          h('tbody', null, ...visitSteps(days).map(s => h('tr', null, h('th', { scope: 'row' }, V.step[s.key]), h('td', null, s.n.toLocaleString('en-US')), h('td', null, s.share))))),
        h('p', { class: 'fine' }, V.proNote)),
      h('section', null, h('h2', null, V.days), dayTable(days)),
    ] : [h('section', null, h('p', { class: 'empty' }, V.off))]));
}

/** CONSOLE-REELS-1 part A: the reels made on one day. Plays and downloads the stored file, copies the caption as stored, marks it posted. It posts nothing. */
async function reelsTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const R = C.reels; shelf.clear();
  const draw = async (day: string | null): Promise<void> => {
    const got = await load(() => api.reels(day).then(d => ({ d })), host, onClosed); if (!got) return;
    const d = got.d;
    if (!d) { host.replaceChildren(h('section', null, h('h2', null, R.title), h('p', { class: 'empty' }, R.off))); return; }
    const total = h('p', { class: 'totals', role: 'status' });
    const tally = () => { total.textContent = d.reels.length ? R.count.replace('{posted}', String(d.reels.filter(r => r.posted_at).length)).replace('{n}', String(d.reels.length)) : R.none; total.className = d.reels.length ? 'totals' : 'empty'; };
    const pick = field(R.day, { type: 'date', value: d.day, ...(d.days.length ? { min: d.days[d.days.length - 1], max: d.days[0] > d.day ? d.days[0] : d.day } : {}) });
    pick.i.addEventListener('change', () => { if (/^\d{4}-\d{2}-\d{2}$/.test(pick.i.value)) void draw(pick.i.value); });
    // REEL-ORDER-1: one list, in the order he posts them (constants/reelOrder.json).
    const grid = h('div', { class: 'reels' }), list = h('section', null, h('h2', null, R.list), grid);
    // Puts in only what is not on the page yet, each at its own place. A card already here is never touched, so a film that is playing or being saved goes on.
    const fill = () => {
      for (const r of [...d.reels].sort((x, y) => reelRank(x.kind) - reelRank(y.kind))) {
        const here = [...grid.children] as HTMLElement[]; if (here.some(c => c.dataset.id === r.id)) continue;
        const c = reelCard(api, r, tally); c.dataset.id = r.id; grid.insertBefore(c, here.find(x => reelRank(x.dataset.kind!) > reelRank(r.kind)) ?? null);
      }
      list.hidden = !grid.children.length; tally();
    };
    const pdf = h('div', null), briefs = h('section', null), groups = phone() ? saveGroups(api) : null;
    const offer = () => groups?.take([...(d.briefs ?? []).map(b => briefFile(b, d.day)), ...d.reels.flatMap(r => reelFile(api, r) ?? [])]);
    let drawn = -1;   // a brief card that is being saved is not drawn again because a reel or the PDF arrived
    const extras = () => { pdf.replaceChildren(...(d.pdf ? [pdfControl(api, d.pdf, d.day)] : []));
      briefs.hidden = !d.briefs; if (d.briefs && d.briefs.length !== drawn) { drawn = d.briefs.length; briefs.replaceChildren(h('h2', null, R.briefs), d.briefs.length ? h('div', { class: 'briefs' }, ...d.briefs.map(b => briefCard(api, b, d.day))) : h('p', { class: 'empty' }, R.briefNone)); } };
    /** A run stores each reel as it finishes; this shows it. False = the page could not be read, so the next look tries again. */
    const grew = async (): Promise<boolean> => {
      const n = await api.reels(d.day).catch(() => null); if (!n) return false;
      for (const r of n.reels) if (!d.reels.some(x => x.id === r.id)) d.reels.push(r);
      const more = n.pdf !== d.pdf || (n.briefs?.length ?? 0) !== (d.briefs?.length ?? 0); d.pdf = n.pdf; if (more) { d.briefs = n.briefs; extras(); }
      fill(); offer(); return true;
    };
    fill(); extras();
    const run = h('section', null); void reelRunCard(api, run, grew);
    host.replaceChildren(run, h('section', null, h('h2', null, R.title), h('p', { class: 'fine' }, R.help), phone() && h('p', { class: 'fine' }, R.saveHelp), h('form', { class: 'find' }, pick.el), total, pdf), ...(groups ? [groups.box] : []), briefs, list);
    offer();
  };
  await draw(null);
}
/** Part B and REEL-MIDDAY-1: the two buttons, and how the newest run of each stands. Asked again every 30 seconds only while a run is going and this card is on the screen. */
const clock = () => new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', second: '2-digit' });
/** One next look for each card, so a press of "Check again" never leaves two running. */
const nextLook = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
async function reelRunCard(api: ConsoleApi, box: HTMLElement, grew: () => Promise<boolean>, was = -1, asked = false): Promise<void> {
  clearTimeout(nextLook.get(box));
  const R = C.reels, W = R.run, D = R.midday, got = await api.reelRun().catch(() => undefined);
  // The answer to "Check again" always shows, with its time, also when nothing changed or nobody answered.
  const answered = (line: string) => { if (!box.querySelector('.checked')) box.append(h('p', { class: 'fine checked', role: 'status' })); for (const e of box.querySelectorAll('.checked')) e.textContent = line.replace('{time}', clock()); for (const b of box.querySelectorAll<HTMLButtonElement>('.look')) { b.disabled = false; b.textContent = W.again; } };
  const again = () => { if (box.isConnected) void reelRunCard(api, box, grew, was); };
  const look = () => h('div', { class: 'act' }, (() => { const b = button(W.again, () => { b.disabled = true; b.textContent = W.checking; void reelRunCard(api, box, grew, was, true); }, 'look'); return b; })(), h('span', { class: 'fine checked', role: 'status' }));
  if (got === undefined) { if (!box.childElementCount) box.replaceChildren(h('h2', null, W.title), look()); answered(W.noAnswer); if (was >= 0) nextLook.set(box, setTimeout(again, 30_000)); return; }
  if (!got) { box.remove(); return; }
  type Run = NonNullable<ReelRun['run']>; const isGoing = (r: Run | null) => r?.state === 'started' || r?.state === 'running';
  const m = got.midday, going = isGoing(got.run) || isGoing(m?.run ?? null);
  // Reels stored so far by the run that is going (its count, or 0). More than at the last look, or the run just ended: the page takes in the new ones. `was` is -1 when no run was going.
  let stored = [got.run, m?.run ?? null].find(isGoing)?.made?.length ?? 0; if (going ? stored !== Math.max(was, 0) : was >= 0) { if (!(await grew())) stored = Math.max(was, 0); }
  was = going ? stored : -1;
  const et = (d: string) => todayStamp(d).split(',')[0], at = (line: string, d: string) => line.replace('{at}', todayStamp(d));
  const timeLeft = (e: { minutes: number; share: number; over: boolean }) => [h('p', { class: 'totals' }, (e.over ? W.late : W.left).replace('{n}', String(e.minutes)).replace('{at}', new Date(Date.now() + e.minutes * 60_000).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).replace(' ', '\u00a0'))), h('progress', { max: '100', value: String(Math.round(e.share * 100)), 'aria-label': W.leftLabel })];
  // How a run stands, what it did not make, and its own words after a failure. No minutes are counted before the machine has begun.
  const stands = (r: Run | null, done: string, why: Record<string, string>): { line: HTMLElement | null; rest: HTMLElement[] } => {
    if (!r || (!isGoing(r) && et(r.pressed_at) !== et(new Date().toISOString()))) return { line: null, rest: [] };
    const made = r.outcomes.filter(o => o.status === 'built').length, not = r.outcomes.filter(o => o.status !== 'built'), never = ['dispatch', 'key', 'begin'].includes(r.stage ?? '');
    const line = r.state === 'started' ? at(W.started, r.pressed_at) : r.state === 'running' ? at(W.running, r.pressed_at) : r.state === 'done' ? at(done, r.ended_at!).replace('{n}', String(made)) : at(never ? W.notStarted : W.failed, never ? r.pressed_at : r.ended_at ?? r.pressed_at).replace('{why}', why[r.stage ?? ''] ?? W.why.silent) + (made ? ' ' + W.made.replace('{n}', String(made)) : '');
    return { line: h('p', { class: r.state === 'failed' ? 'state bad' : 'state' }, line), rest: [...(not.length ? [h('p', { class: 'fine' }, W.skipped + ':'), h('ul', { class: 'fine' }, ...not.map(o => h('li', null, `${R.kind[o.kind] ?? o.kind}: ${o.why || W.noReason}`)))] : []), ...(r.said ? [h('details', null, h('summary', null, W.said), h('pre', { class: 'msg-body' }, r.said))] : [])] };
  };
  // A run button asks once. Shut = greyed, with the reason in one line under it, and "Check again" where the reason can pass.
  const press = (o: { go: string; first: boolean; title: string; help: string[]; yes: string; start: () => Promise<unknown> }): HTMLElement => {
    const act = h('div', { class: 'act' }), idle = () => act.replaceChildren(button(o.go, ask, o.first ? 'primary' : undefined));
    const ask = () => act.replaceChildren(confirmBox({ title: o.title, help: o.help, go: o.yes, run: async () => { await o.start(); return ''; } }, idle, () => again())); idle(); return act;
  };
  const shut = (go: string, why: string, passes: boolean): HTMLElement[] => { const b = button(go, () => undefined), id = 'why-' + (go === D.go ? 'midday' : 'day'); b.disabled = true; b.setAttribute('aria-describedby', id); return [h('div', { class: 'act' }, b), h('p', { class: 'fine', id }, why), ...(passes ? [look()] : [])]; };
  const both = got.gate === false ? W.shut.gate : got.workflow ? W.workflow : '';

  const r = got.run, day = stands(r, W.done, W.why), eta = r?.state === 'running' && r.lanes ? runLeft({ pressed_at: r.pressed_at, lanes: r.lanes, made: r.made ?? [] }, got.minutes, Date.now()) : null, dayWhy = both || (got.day_why ? W.shut[got.day_why] : '');
  const morning = h('div', { class: 'run-day' }, h('h2', null, W.title), day.line, ...(eta ? [...timeLeft(eta), h('p', { class: 'fine' }, W.soFar.replace('{n}', String(eta.made)).replace('{of}', String(eta.of)))] : []), !isGoing(r) && !got.missing.length && h('p', { class: 'fine' }, W.all), ...day.rest,
    ...(isGoing(r) ? [look()] : !got.missing.length ? [] : got.going === 'midday' ? [h('p', { class: 'fine' }, D.other.midday)] : dayWhy ? shut(W.go, dayWhy, true)
      : [press({ go: W.go, first: true, title: W.ask.replace('{n}', String(runMinutes(got.missing, got.minutes))), help: got.missing.length < 5 ? [W.only.replace('{what}', [...got.missing].sort((a, b) => RUN_STEPS.indexOf(a) - RUN_STEPS.indexOf(b)).map(l => W.lane[l] ?? l).join(', '))] : [], yes: W.yes, start: () => api.reelRunStart() })]));
  let midday: HTMLElement | null = null;
  if (m) {
    const mine = isGoing(m.run), known = m.runs >= MIDDAY_RUNS_NEEDED && m.minutes !== null, now = stands(m.run, D.done, { ...W.why, data: D.data });
    midday = h('div', { class: 'run-midday' }, h('h2', null, D.title), h('p', { class: 'fine' }, D.help), now.line, ...(m.run?.state === 'running' ? known ? timeLeft(middayLeft(m.run.pressed_at, m.minutes!, Date.now())) : [h('p', { class: 'fine' }, D.few)] : []), ...now.rest,
      ...(mine ? [look()] : got.going === 'day' ? shut(D.go, D.other.day, false) : m.why ? shut(D.go, D.why[m.why] ?? W.noReason, ['results', 'partial'].includes(m.why)) : both ? shut(D.go, both, true)
        : [press({ go: D.go, first: !got.missing.length || !!dayWhy, title: D.ask, help: [known ? D.takes.replace('{n}', String(m.minutes)) : D.few], yes: D.yes, start: () => api.reelMiddayStart() })]));
  }
  box.replaceChildren(morning, ...(midday ? [midday] : []));
  if (asked || going) answered(W.checked);
  if (going) nextLook.set(box, setTimeout(again, 30_000));
}

/** A phone that can hand a file to its own share sheet, whose "Save Video" / "Save Image" is the only way a web page reaches the camera roll. */
const phone = (): boolean => { try { return matchMedia('(pointer:coarse)').matches && navigator.canShare({ files: [new File(['x'], 'x.mp4', { type: 'video/mp4' })] }); } catch { return false; } };
const savedFiles = new Set<string>();   // marked until the page is loaded again
/** The files that wait for a group's tap, by id (saveGroups.ts says how much). A single button whose file waits here uses it. */
const shelf = new Map<string, File>();
/** Every save button on the page, so a file saved by one is marked on the other. */
const marks = new Map<HTMLElement, () => void>();
const savedNow = (ids: readonly string[]) => { for (const i of ids) { savedFiles.add(i); shelf.delete(i); } for (const [el, rest] of marks) if (el.isConnected) rest(); else marks.delete(el); };
const reelFile = (api: ConsoleApi, r: Reel): SaveFile | null => (r.video ? { id: r.video, kind: r.kind, src: api.reelFile(r.video), name: r.video.split('/').pop()!, type: 'video/mp4', bytes: r.bytes ?? null } : null);
const briefFile = (b: Brief, day: string): SaveFile => ({ id: `brief|${b.tier}|${b.made_at}`, kind: `brief_${b.tier}`, src: b.url, name: `hitmaster-${b.tier}-brief-${day}.png`, type: 'image/png', bytes: b.bytes ?? null });
/**
 * SAVE-GROUP-1: one button a group, one share sheet a tap (phones only). The files load by themselves from the top, because a sheet opens only straight
 * after a tap. Nothing here sends an email: only Copy caption on the All-Day Free reel does (the operator, 12/19 3:45 AM).
 */
function saveGroups(api: ConsoleApi): { box: HTMLElement; take: (files: SaveFile[]) => void } {
  const R = C.reels, G = R.group, parts: Part[] = [], list = h('div', { class: 'groups' }), box = h('section', { class: 'save-groups' }, h('h2', null, G.title), h('p', { class: 'fine' }, G.help), list);
  interface Row { el: HTMLElement; b: HTMLButtonElement; now: HTMLElement; what: HTMLElement; said: HTMLElement; state: '' | 'loading' | 'asked' | 'tap' | 'missed'; open: boolean }
  const rows = new Map<Part, Row>(), coming = new Map<string, Promise<File>>();
  const get = (f: SaveFile): Promise<File> => { const has = shelf.get(f.id); if (has) return Promise.resolve(has);
    let c = coming.get(f.id); if (!c) coming.set(f.id, c = api.fileAt(f.src).then(b => { const file = new File([b], f.name, { type: f.type }); if (box.isConnected) shelf.set(f.id, file); return file; }).finally(() => coming.delete(f.id))); return c; };
  const ready = (p: Part) => toSave(p, savedFiles).every(f => shelf.has(f.id)), held = () => parts.flatMap(p => p.files).filter(f => shelf.has(f.id)).reduce((n, f) => n + sizeOf(f), 0);
  const word = (p: Part) => { const same = parts.filter(x => x.group === p.group); return G.name[p.group as GroupId] + (same.length > 1 ? G.of.replace('{i}', String(same.indexOf(p) + 1)).replace('{n}', String(same.length)) : ''); };
  const title = (f: SaveFile) => (f.kind.startsWith('brief_') ? R.brief[f.kind.slice(6) as 'pro' | 'free'] : R.kind[f.kind] ?? f.kind);
  const paint = (p: Part) => { const r = rows.get(p)!; if (r.open) return; const done = allSaved(p, savedFiles), files = toSave(p, savedFiles);   // an open sheet is left as it is
    r.b.textContent = (r.state === 'asked' ? G.get : r.state === 'tap' && !done ? G.tap : done ? G.saved : G.save).replace('{g}', word(p)); r.b.classList.toggle('saved', done);
    r.now.textContent = done ? '' : ready(p) ? G.ready : r.state === 'missed' ? G.missed : r.state ? G.comes : G.waits; r.now.classList.toggle('is-ready', !done && ready(p));
    r.what.textContent = files.map(title).join(', ') + (files.every(f => f.bytes !== null) ? ` · ${G.mb.replace('{n}', String(Math.max(1, Math.round(weigh(files) / MB))))}` : ''); };
  const all = () => parts.forEach(paint);
  const load = async (p: Part, as: Row['state']): Promise<boolean> => { const r = rows.get(p)!; r.state = as; paint(p);
    try { for (const f of toSave(p, savedFiles)) { await get(f); if (!box.isConnected) return false; } r.state = ''; return true; } catch { r.state = 'missed'; return false; } finally { paint(p); } };
  let going = false;
  /** From the top: the next group that is neither saved nor ready, while there is room. One file at a time. */
  const pump = async () => { if (going) return; going = true;
    try { for (;;) { const p = parts.find(x => !allSaved(x, savedFiles) && !ready(x) && !rows.get(x)!.state); if (!p || !box.isConnected) break;
      const more = toSave(p, savedFiles).filter(f => !shelf.has(f.id)); if (held() > 0 && held() + weigh(more) > HOLD_MB * MB) break; await load(p, 'loading'); } } finally { going = false; } };
  const tap = (p: Part) => { const r = rows.get(p)!; if (r.open || r.state === 'asked') return; r.said.textContent = ''; const files = toSave(p, savedFiles);
    if (files.every(f => shelf.has(f.id))) { void sheet(p, files); return; }
    for (const x of [...parts].reverse()) if (x !== p && !rows.get(x)!.open && held() + weigh(files) > HOLD_MB * MB) for (const f of x.files) shelf.delete(f.id);   // room for the one he wants: the last in line goes first
    void load(p, 'asked').then(ok => { if (ok) r.state = 'tap'; else r.said.textContent = R.saveNot; all(); }); };
  const sheet = async (p: Part, files: SaveFile[]) => { const r = rows.get(p)!, them = files.map(f => shelf.get(f.id)!); let saved = false; r.open = true;
    try { if (!navigator.canShare({ files: them })) r.said.textContent = G.no; else { await navigator.share({ files: them }); saved = true; r.said.textContent = files.length > 1 ? G.done[files[0].type].replace('{n}', String(files.length)) : R.savedLine[files[0].type]; } }
    catch (e) { if ((e as Error).name === 'NotAllowedError') r.state = 'tap'; else r.said.textContent = R.saveShut; }
    r.open = false; if (saved) { r.state = ''; savedNow(files.map(f => f.id)); } all(); void pump(); };
  const take = (files: SaveFile[]) => {
    place(parts, files);
    parts.forEach((p, i) => { if (rows.has(p)) return;
      const b = button('', () => tap(p)), now = h('span', { class: 'fine now', role: 'status' }), what = h('p', { class: 'fine' }), said = h('p', { class: 'said', role: 'status' }), el = h('div', { class: 'save-group', 'data-group': p.group }, b, now, what, said);
      rows.set(p, { el, b, now, what, said, state: '', open: false }); marks.set(b, () => paint(p)); const next = parts.slice(i + 1).find(x => rows.has(x)); list.insertBefore(el, next ? rows.get(next)!.el : null); });
    box.hidden = !parts.length; all(); void pump(); };
  return { box, take };
}
const heldFiles: { drop(): void }[] = [];   // at most three files wait in memory
/**
 * The one way to keep a file. A computer downloads it. A phone opens its share sheet. The sheet opens only straight after a tap, so the file is
 * fetched once its card has been in view for a moment; if it is still on its way at the tap, the button says when it is ready.
 */
function saveControl(api: ConsoleApi, a: { id: string; src: string; download: string; name: string; type: string; card: () => HTMLElement; say: (line: string) => void }): HTMLElement {
  const R = C.reels, word = R.save[a.type]; if (!phone()) { const link = h('a', { class: 'btn', href: a.download, download: a.name }, R.download); return link; }
  let file: File | null = null, coming: Promise<File> | null = null;
  const get = () => (coming ??= api.fileAt(a.src).then(b => { file = new File([b], a.name, { type: a.type }); heldFiles.push({ drop: () => { file = null; coming = null; } }); if (heldFiles.length > 3) heldFiles.shift()!.drop(); return file; }, e => { coming = null; throw e; }));
  const rest = () => { const done = savedFiles.has(a.id); b2.textContent = done ? R.saved : word; b2.classList.toggle('saved', done); };
  // The phone answers when its sheet is finished with, or says it was closed. It never says which choice was made, so the line does not claim more.
  const sheet = async (f: File) => {
    try { await navigator.share({ files: [f] }); savedNow([a.id]); rest(); a.say(R.savedLine[a.type]); }
    catch (e) { rest(); if ((e as Error).name === 'NotAllowedError') b2.textContent = R.saveReady; else a.say(R.saveShut); }
  };
  const b2 = button(word, () => { a.say(''); const has = file ?? shelf.get(a.id); if (has) { void sheet(has); return; } b2.textContent = R.saving; get().then(sheet, () => { rest(); a.say(R.saveNot); }); });
  let wait: ReturnType<typeof setTimeout> | undefined;
  const seen = new IntersectionObserver(es => { clearTimeout(wait); if (es[es.length - 1].isIntersecting) wait = setTimeout(() => { if (!shelf.has(a.id)) void get().catch(() => undefined); }, 700); }, { threshold: 0.6 });
  queueMicrotask(() => seen.observe(a.card())); rest(); marks.set(b2, rest);
  return b2;
}
/** The day's captions. On a phone the file comes to this page and opens in the phone's own sheet, so the console is never left; a computer opens a new tab. */
function pdfControl(api: ConsoleApi, path: string, day: string): HTMLElement {
  const R = C.reels, src = api.reelFile(path);
  if (!phone()) return h('p', null, h('a', { class: 'out', href: src, target: '_blank', rel: 'noopener noreferrer' }, R.pdf));
  const said = h('p', { class: 'said', role: 'status' }), name = `hitmaster-captions-${day}.pdf`;
  const box: HTMLElement = h('div', { class: 'pdf' }, saveControl(api, { id: path, src, download: api.reelFile(path, name), name, type: 'application/pdf', card: () => box, say: l => { said.textContent = l; } }), said);
  return box;
}
function briefCard(api: ConsoleApi, b: Brief, day: string): HTMLElement {
  const R = C.reels, name = R.brief[b.tier], said = h('p', { class: 'said', role: 'status' }), pic: HTMLElement = h('img', { src: b.url, alt: name, loading: 'lazy' });
  pic.addEventListener('error', () => { pic.replaceWith(h('p', { class: 'nofilm fine' }, R.briefGone)); });
  // BRIEF-CAPTIONS-1: the same block as a reel card. It sends nothing: only the All-Day Free caption starts the teaser email.
  const words = briefCaption(b.tier, day), copy = button(R.copy, () => { void navigator.clipboard.writeText(words).then(() => { copy.textContent = R.copied; setTimeout(() => { copy.textContent = R.copy; }, 2000); }, () => { said.textContent = R.copyFailed; }); });
  const card: HTMLElement = h('article', { class: 'brief', 'data-tier': b.tier }, pic, h('h3', null, name, h('span', { class: 'opens' }, briefOpens(b.tier))), h('p', { class: 'fine' }, R.briefAt.replace('{at}', whole(b.made_at))),
    saveControl(api, { id: briefFile(b, day).id, src: b.url, download: `${b.url}&download=hitmaster-${b.tier}-brief-${day}.png`, name: `hitmaster-${b.tier}-brief-${day}.png`, type: 'image/png', card: () => card, say: l => { said.textContent = l; } }), copy, said,
    h('details', null, h('summary', null, R.words), h('p', { class: 'msg-body' }, words)));
  return card;
}
/**
 * L1-DELAY-1: the teaser email rides the copy he already makes (today's All-Day Free caption; never Save or Download: he saves every reel first and comes
 * back for the captions). The first copy of the day sets the time on the server, which sends it whether or not this page is open. This shows how it stands.
 */
const teaserLine = (t: Teaser): string => {
  const W = C.reels.teaser, at = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', '\u00a0');   // his own clock
  const line = t.state === 'waiting' ? (t.again ? (t.sent_at ? W.partly : W.again) : W.goes) : t.state === 'sending' ? W.now : t.state === 'sent' ? (t.partly ? W.partly : W.sent) : t.state === 'none' ? W[t.why ?? ''] ?? W.nobody : W.failed;
  return line.replace('{at}', at(t.sent_at ?? t.due_at));
};
const todayFree = (r: Reel): boolean => r.kind === 'allday_free' && r.status !== 'archived' && r.date === new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
async function teaser(api: ConsoleApi, r: Reel, say: (line: string) => void, box: HTMLElement, copied: boolean): Promise<void> {
  if (!todayFree(r)) return;
  clearTimeout(nextLook.get(box));
  const t = await (copied ? api.boardTeaser() : api.teaserState()).catch(() => null);
  if (t) say(teaserLine(t)); else if (copied) say(C.reels.teaser.noAnswer);
  if (!t || (t.state !== 'waiting' && t.state !== 'sending')) return;
  // Looked at again just after its time, then every 20 seconds until it has gone; at least every 5 minutes before that.
  const left = Date.parse(t.due_at) - Date.now(); clearTimeout(nextLook.get(box));
  nextLook.set(box, setTimeout(() => { if (box.isConnected) void teaser(api, r, say, box, false); }, left > 0 ? Math.min(left + 8_000, 300_000) : 20_000));
}
/** A stamp whose "6:41 AM" never breaks over two lines. */
const whole = (iso: string): string => todayStamp(iso).replace(/\s([AP]M)/, '\u00a0$1');
function reelCard(api: ConsoleApi, r: Reel, tally: () => void): HTMLElement {
  const opens = opensLine(r.kind);
  const R = C.reels, said = h('p', { class: 'said', role: 'status' }), mailed = h('p', { class: 'said mailed', role: 'status' }), mailSaid = (l: string) => { mailed.textContent = l; }, state = h('p', { class: 'state' }), act = h('div', { class: 'act' });
  const at = whole;
  const copy = (label: string, text: string) => { const b = button(label, () => { void navigator.clipboard.writeText(text).then(() => { b.textContent = R.copied; setTimeout(() => { b.textContent = label; }, 2000); void teaser(api, r, mailSaid, mailed, true); }, () => { said.textContent = R.copyFailed; }); }); return b; };
  const paint = () => {
    state.textContent = r.status === 'archived' ? (r.posted_at ? R.oldPosted.replace('{at}', at(r.posted_at)) : R.old) : r.posted_at ? R.posted.replace('{at}', at(r.posted_at)) : R.ready;
    state.className = 'state' + (r.posted_at ? ' done' : '');
    act.replaceChildren(...(r.status === 'archived' ? [] : [r.status === 'posted' ? button(R.undo, undo) : mark()]));
    tally();
  };
  const mark = () => { const b = button(R.mark, async () => {
    b.disabled = true; said.textContent = R.marking;
    try { Object.assign(r, await api.reelPosted(r.id, true)); said.textContent = ''; paint(); } catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; b.disabled = false; }
  }, 'primary'); return b; };
  const undo = () => act.replaceChildren(confirmBox({ title: R.undoAsk, help: [R.undoHelp], go: R.undoGo, run: async () => { Object.assign(r, await api.reelPosted(r.id, false)); return R.undone; } }, paint, line => { said.textContent = line; paint(); }));
  // ROUTES-1: one caption per place. A caption changed after the run no longer fits the others, so then only the stored one is offered.
  const spots = r.places && r.places.length > 1 && r.places[0].text === r.caption ? r.places : null, to = (p: { room: string }) => R.place[p.room] ?? p.room;
  const name = R.kind[r.kind] ?? r.kind, file = r.video && r.video.split('/').pop()!, src = r.video ? api.reelFile(r.video) : '';
  const film = src ? h('video', { src: src + '#t=0.1', controls: '', playsinline: '', preload: 'metadata', 'aria-label': name }) : h('p', { class: 'nofilm fine' }, R.gone);
  film.addEventListener('error', () => { film.replaceWith(h('p', { class: 'nofilm fine' }, R.noPlay)); });
  paint();
  const card: HTMLElement = h('article', { class: 'reel', 'data-kind': r.kind }, film, h('div', { class: 'reel-side' },
    h('h3', null, name, opens && h('span', { class: 'opens' }, ` ·\u00a0${opens}`)), h('p', { class: 'fine' }, `${when(r.date + 'T12:00:00Z')}${r.seconds ? ` · ${Math.round(r.seconds)} s` : ''}`), state,
    src && saveControl(api, { id: r.video!, src, download: api.reelFile(r.video!, file!), name: file!, type: 'video/mp4', card: () => card, say: l => { said.textContent = l; } }),
    ...(spots ? spots.map(p => copy(R.copyAt.replace('{place}', to(p)), p.text)) : [copy(r.caption_pro !== null ? R.copyFree : R.copy, r.caption)]), r.caption_pro !== null && copy(R.copyPro, r.caption_pro), act, said, mailed), r.kind === 'allday_free' && r.status !== 'archived' && h('p', { class: 'fine wide' }, R.teaserHelp),
    h('details', null, h('summary', null, R.words), ...(spots ? spots.flatMap(p => [h('h4', null, to(p)), ...(p.title ? [h('p', { class: 'msg-body' }, p.title), copy(R.copyTitle, p.title)] : []), h('p', { class: 'msg-body' }, p.text)]) : [h('p', { class: 'msg-body' }, r.caption)]), r.caption_pro !== null && h('p', { class: 'msg-body' }, R.proRoom + ':\n' + r.caption_pro)));
  void teaser(api, r, mailSaid, mailed, false);
  return card;
}

/** PRO-WEEK-1: Pro weeks started, ended, still running and become paid Pro (roster match), by day. Counts only. */
/** PRO7-1: the offer, one row for all of it and one for each link. */
function pro7Counts(api: ConsoleApi): HTMLElement {
  const W = C.pro7, box = h('section', { class: 'pro7' }, h('h2', null, W.title), h('p', { class: 'fine' }, C.loading));
  void api.pro7().then(c => {
    if (!c) { box.replaceChildren(h('h2', null, W.title), h('p', { class: 'empty' }, W.off)); return; }
    const K = W.col;
    box.replaceChildren(h('h2', null, W.title), h('p', null, c.on ? W.on : W.offNow),
      h('p', { class: 'totals' }, total(c.visits, K.visits), total(c.started, K.started), total(c.active, K.active), total(c.ended, K.ended), total(c.paying, K.paying)),
      tight([K.link, K.visits, K.started, K.paying], c.by_link.filter(r => r.src !== 'other' || r.visits > 0).map(r => [W.src[r.src], String(r.visits), String(r.started), String(r.paying)]), ''), h('p', { class: 'fine' }, W.note));
  }).catch(() => box.replaceChildren(h('h2', null, W.title), h('p', { class: 'said' }, C.failed)));
  return box;
}
function proWeekCounts(api: ConsoleApi): HTMLElement {
  const W = C.proWeek, box = h('section', null, h('h2', null, W.countsTitle), h('p', { class: 'fine' }, C.loading));
  void api.proWeek().then(c => {
    if (!c) { box.replaceChildren(h('h2', null, W.countsTitle), h('p', { class: 'empty' }, W.off)); return; }
    box.replaceChildren(h('h2', null, W.countsTitle),
      h('p', { class: 'totals' }, W.totals.replace('{s}', String(c.started)).replace('{r}', String(c.running)).replace('{e}', String(c.ended)).replace('{p}', String(c.paid)) + (c.given === undefined ? '' : ` · ${W.given.replace('{g}', String(c.given))}`)),
      tight([W.col.day, W.col.started, W.col.ended, W.col.paid], c.by_day.map(d => [d.day.slice(5), String(d.started), String(d.ended), String(d.paid)]), W.none));
  }).catch(() => box.replaceChildren(h('h2', null, W.countsTitle), h('p', { class: 'said' }, C.failed)));
  return box;
}

/** Moving between tabs: a message opens its member, a member opens its message, and REQUESTS wears its count. */
type NavArg = { card?: PressKind; member?: string; del?: boolean; message?: number; q?: string; filter?: PeopleFilter };
interface Nav { go(tab: string, arg?: NavArg): void; unread(n: number): void }

/** CONSOLE-2 part B. REQUESTS: the member app's Contact support messages, newest first. Done and Undo are logged by the server. The console sends no mail: replies are copied. */
async function requestsTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, nav: Nav, arg?: NavArg): Promise<void> {
  const S = C.support, M = C.people;
  const got = await load(() => api.supportList().then(v => ({ v })), host, onClosed); if (!got) return;
  if (!got.v) { host.replaceChildren(h('section', null, h('h2', null, S.title), h('p', { class: 'empty' }, S.off))); return; }
  const list = [...got.v].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
  let topic = 'all';
  const said = h('p', { class: 'said', role: 'status' });
  const copy = (text: string) => { void navigator.clipboard.writeText(text).then(() => { said.textContent = S.copied; }, () => { said.textContent = C.failed; }); };
  const plan = (m: SupportMessage) => (m.pro_source === undefined ? '' : !m.pro_source ? M.plan.free : `${m.pro_source === 'trial' ? M.plan.trial : M.plan.pro} (${M.from[m.pro_source] ?? m.pro_source})`);
  const card = (m: SupportMessage): HTMLElement => {
    const act = async (run: () => Promise<unknown>) => { said.textContent = ''; try { await run(); m.status = m.status === 'open' ? 'done' : 'open'; m.done_at = m.status === 'done' ? new Date().toISOString() : null; draw(); } catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; } };
    return h('article', { class: 'msg ' + m.status, id: 'message-' + m.id, tabindex: '-1' },
      h('p', { class: 'msg-top' }, h('b', null, S.topic[m.topic] ?? m.topic), h('span', { class: 'at' }, stamp(m.created_at)), h('span', { class: 'state' }, m.status === 'open' ? S.open : S.doneAt.replace('{date}', m.done_at ? when(m.done_at) : ''))),
      h('p', { class: 'from' }, button(m.email, () => nav.go('members', { member: m.account }), 'link'), plan(m) && h('span', { class: 'plan' }, `${S.plan}: ${plan(m)}`)),
      h('p', { class: 'msg-body' }, m.body),
      h('div', { class: 'row' }, m.status === 'open' ? button(S.done, () => void act(() => api.supportDone(m.id)), 'primary') : button(S.undo, () => void act(() => api.supportUndo(m.id))),
        button(S.copyTo, () => copy(m.email)), m.topic === 'delete_account' && m.status === 'open' && button(M.del, () => nav.go('members', { member: m.account, del: true }), 'danger')),
      h('details', null, h('summary', null, S.replies), ...(S.reply[m.topic] ?? S.reply.other).map(([name, text]) => h('div', { class: 'reply' }, h('b', null, name), h('p', { class: 'msg-body' }, text), button(S.copy, () => copy(text))))));
  };
  const rows = h('div', { class: 'msgs' }), chips = h('div', { class: 'row chips', role: 'group', 'aria-label': S.filter }), waiting = h('p', { class: 'totals' });
  const draw = () => {
    const open = list.filter(m => m.status === 'open').length;
    nav.unread(open); waiting.textContent = S.unread.replace('{n}', String(open));
    chips.replaceChildren(...['all', ...Object.keys(S.topic).filter(t => list.some(m => m.topic === t))].map(t => {
      const b = button(t === 'all' ? S.all : S.topic[t], () => { topic = t; draw(); }); b.setAttribute('aria-pressed', String(t === topic)); return b; }));
    const mine = list.filter(m => topic === 'all' || m.topic === topic);
    rows.replaceChildren(...(mine.length ? mine.map(card) : [h('p', { class: 'empty' }, S.none)]));
  };
  draw();
  host.replaceChildren(h('section', null, h('h2', null, S.title), waiting, h('p', { class: 'fine' }, S.help), chips, said, rows));
  if (arg?.message) { const row = document.getElementById('message-' + arg.message); row?.scrollIntoView({ block: 'center' }); row?.focus(); }
}

/** A step that changes something: a plain confirm in the page, what it does, then what happened. */
type Ask = { title: string; help?: readonly string[]; extra?: HTMLElement[]; go: string; danger?: boolean; ready?: () => string | null; run: () => Promise<string>; busy?: string };
function confirmBox(a: Ask, close: () => void, done: (said: string) => void): HTMLElement {
  const said = h('p', { class: 'said', role: 'status' });
  const go = h('button', { type: 'submit', class: a.danger ? 'danger' : 'primary' }, a.go), no = button(P.cancel, close);
  const f = h('form', { class: 'reason act' + (a.danger ? ' danger' : '') }, h('h4', null, a.title), ...(a.help ?? []).map(t => h('p', { class: 'fine' }, t)), ...(a.extra ?? []), h('div', { class: 'row' }, go, no), said);
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bad = a.ready?.(); if (bad) { said.textContent = bad; return; }
    go.disabled = no.disabled = true; said.textContent = a.busy ?? C.loading;
    try { done(await a.run()); } catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; go.disabled = no.disabled = false; }
  });
  setTimeout(() => { if (!f.contains(document.activeElement)) f.querySelector<HTMLElement>('input,select,button')?.focus(); }, 0);
  return f;
}
const reasonField = (label: string = P.reason) => field(label, { type: 'text', maxlength: '180', autocomplete: 'off' });
const needReason = (i: HTMLInputElement) => (i.value.trim().length < 3 ? P.needReason : null);
const codeField = () => field(C.people.code, { type: 'text', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: '6', autocomplete: 'one-time-code', required: '' });

/** CONSOLE-2 part A: the list, one member's page and its actions. `arg` opens one member at once: a message's or an address's shortcut. */

function peoplePart(api: ConsoleApi, nav: Nav, arg?: NavArg): HTMLElement {
  const M = C.people, R = C.requests;
  const el = h('section', { class: 'people' }, h('h2', null, M.title), h('p', { class: 'fine' }, C.loading));
  const put = (...kids: (Kid | undefined)[]) => el.replaceChildren(...kids.filter((k): k is Node | string => !!k));
  let q = arg?.q ?? '', filter: PeopleFilter = arg?.filter ?? 'all', turn = 0;   // a slow answer never replaces a newer one
  const plan = (src: string | null | undefined) => (!src ? M.plan.free : src === 'trial' ? M.plan.trial : M.plan.pro);
  const fail = (e: unknown) => h('p', { class: 'said', role: 'alert' }, e instanceof Refused ? e.message : C.failed);

  // MEMBERS-VIEW-1: every number is a button, and the list under it is exactly that many people. Both come from one answer.
  const W = M.who;
  const pick = (k: PeopleFilter) => { q = ''; filter = k; void list().then(() => document.getElementById('who-list')?.scrollIntoView({ block: 'start' })); };
  const whoPart = (w: Record<PeopleFilter, number>): HTMLElement => {
    const num = (k: PeopleFilter, big = '') => { const b = whoNum(w, k, pick, big || W.of[k], !!big); b.setAttribute('aria-pressed', String(k === filter)); return b; };
    // Pro from anywhere else is shown when there is any, so the split always adds up to the number over it.
    const block = (title: string, head: PeopleFilter, ...rest: PeopleFilter[]) => h('div', { class: 'block' }, num(head, title), ...rest.map(k => num(k)));
    return h('div', { class: 'who-now' }, h('p', { class: 'fine' }, W.help), h('div', { class: 'blocks' },
        block(W.block.all, 'all', 'signed', 'never'),
        block(W.block.pro, 'pro', 'paying', 'trial', 'ending', 'given', ...(['left', 'invite', 'other'] as const).filter(k => w[k] > 0)),
        block(W.block.roster, 'roster', 'roster_out', 'roster_in', ...(w.roster_since === undefined ? [] : ['roster_since' as const])),
        block(W.block.free, 'free'),
        block(W.block.new, 'today', 'week')),
      goalBar(w),
      h('p', { class: 'fine' }, W.goalNote),
      h('div', { class: 'row aside' }, num('test'), num('blocked')));
  };

  const list = async (page = 0, note = ''): Promise<void> => {
    const mine = ++turn;
    let p: People | null; try { p = await api.people(q, filter, page); } catch (e) { if (mine === turn) el.replaceChildren(h('h2', null, M.title), fail(e)); return; }
    if (mine !== turn) return;
    if (!p) { el.replaceChildren(h('h2', null, M.title), h('p', { class: 'empty' }, M.off)); return; }
    const f = field(M.q, { type: 'search', autocomplete: 'off' }); f.i.value = q;
    const form = h('form', { class: 'find' }, f.el, h('button', { type: 'submit' }, M.search));
    form.addEventListener('submit', ev => { ev.preventDefault(); q = f.i.value.trim(); void list(); });
    const chips = p.who ? null : h('div', { class: 'row chips', role: 'group', 'aria-label': M.filters }, ...(Object.keys(M.filter) as (keyof typeof M.filter)[]).map(k => {
      const b = button(M.filter[k], () => { filter = k; void list(); }); b.setAttribute('aria-pressed', String(k === filter)); return b; }));
    const slot = h('div', null), old = p.never_old;
    const clean = button(M.clean, () => {
      if (!old) { slot.replaceChildren(h('p', { class: 'empty', role: 'status' }, M.cleanNone)); return; }
      const c = field(M.cleanConfirm.replace('{n}', String(old)), { type: 'text', autocomplete: 'off', autocapitalize: 'characters' }), why = reasonField(M.delReason), code = codeField();
      slot.replaceChildren(confirmBox({ title: M.cleanCount.replace('{n}', String(old)), help: M.cleanHelp, extra: [c.el, why.el, code.el], go: M.delGo, danger: true, busy: M.working, ready: () => needReason(why.i),
        run: async () => { await api.freshCode(code.i.value); return M.cleanDone.replace('{n}', String((await api.unfinishedErase(old, c.i.value, why.i.value)).deleted)); } }, () => slot.replaceChildren(), said => void list(0, said)));
    }, 'danger');
    // R2 (Ledger 12/18 1:10 PM): from the count to the card that emails them.
    const mailNever = p.never > 0 && h('div', { class: 'row' }, button(C.list.press.open, () => nav.go('list', { card: 'R2' })));
    put(h('h2', null, M.title), note && h('p', { class: 'said', role: 'status' }, note),
      ...(p.who ? [whoPart(p.who), mailNever, h('h3', { id: 'who-list' }, W.list[filter]), filter !== 'all' && h('div', { class: 'row' }, button(W.showAll, () => pick('all')))]
        : [h('p', { class: 'totals' }, total(p.new_today, M.today), total(p.never, M.never)), h('p', { class: 'fine' }, M.neverNote), mailNever]),
      form, chips ?? undefined, h('p', { class: 'fine', role: 'status' }, M.found.replace('{n}', String(p.found))),
      filter.startsWith('roster') ? table([W.col.name, W.col.email, W.col.since, W.col.app], (p.roster_rows ?? []).map(r => [r.name ?? '', r.account ? button(r.email, () => void open(r.account!), 'link') : r.email, r.since ? when(r.since + 'T12:00:00Z') : '', r.came ? W.inApp : W.notIn]), M.none) : table([M.col.email, M.col.plan, M.col.from, M.col.created, M.col.last, M.col.state, M.col.tag], p.rows.map(r => [button(r.email, () => void open(r.account), 'link'),
        h('span', null, plan(r.source), r.blocked && h('b', { class: 'bad' }, ' ' + M.blocked)), r.source ? M.from[r.source] ?? r.source : '', h('span', { class: 'at' }, stamp(r.created)), r.never || !r.last_sign_in ? M.neverIn : h('span', { class: 'at' }, stamp(r.last_sign_in)), r.state ?? '', r.tag ?? '']), M.none),
      (p.page > 0 || (p.page + 1) * 50 < p.found) && h('div', { class: 'row pager' }, p.page > 0 && button(M.newer, () => void list(p!.page - 1)), (p.page + 1) * 50 < p.found && button(M.older, () => void list(p!.page + 1))),
      h('div', { class: 'clean' }, clean, slot));
  };

  const open = async (who: string, del = false, note = ''): Promise<void> => {
    const mine = ++turn;
    let m; try { m = await api.memberPage(who); } catch (e) { if (mine === turn) el.replaceChildren(h('h2', null, M.title), button(M.back, () => void list()), fail(e)); return; }
    if (mine !== turn) return;
    const back = button(M.back, () => void list());
    if (!m || !m.found) { el.replaceChildren(h('h2', null, M.title), back, h('p', { class: 'empty', role: 'status' }, m ? R.notFound : R.off)); return; }
    // CONSOLE-3: the question opens beside the button that asked it: under the actions, under the Pro record, or inside the boxed last section.
    const id = m.account, email = m.email, slot = h('div', { class: 'slot' }), pslot = h('div', { class: 'slot' }), dslot = h('div', { class: 'slot' });
    const ask = (a: Ask, done: (said: string) => void = said => void open(id, false, said), where: HTMLElement = slot) => { where.replaceChildren(confirmBox(a, () => where.replaceChildren(), done)); where.scrollIntoView({ block: 'nearest' }); };
    const withReason = (title: string, help: readonly string[], go: string, run: (why: string) => Promise<string>, danger = false, extra: HTMLElement[] = [], where: HTMLElement = slot) => {
      const why = reasonField(M.delReason); ask({ title, help, extra: [...extra, why.el], go, danger, ready: () => needReason(why.i), run: () => run(why.i.value) }, undefined, where); };
    const erase = () => {
      const e = field(M.delEmail, { type: 'email', autocomplete: 'off', required: '' }), why = reasonField(M.delReason), code = codeField();
      ask({ title: M.delTitle, help: M.delHelp, extra: [e.el, why.el, code.el], go: M.delGo, danger: true, busy: M.working, ready: () => needReason(why.i),
        run: async () => {
          await api.freshCode(code.i.value);
          const r = await api.memberErase(id, e.i.value, why.i.value);
          return M.delDone.replace('{rows}', Object.entries(r.removed).filter(([, n]) => n > 0).map(([k, n]) => `${R.storedNames[k] ?? k} ${n}`).join(', ') || R.none);
        } }, said => void list(0, said), dslot);
    };
    const test = (on: boolean) => button(on ? M.test : M.untest, () => withReason(on ? M.test : M.untest, [on ? M.testHelp : M.untestHelp], on ? M.test : M.untest, async why => ((await api.memberTest(id, on, why)).test ? M.testDone : M.untestDone)));
    const acts = m.internal ? h('div', null, h('p', { class: 'fine' }, M.internal), h('div', { class: 'row acts' }, test(false))) : h('div', { class: 'row acts' },
      button(M.link, () => ask({ title: M.linkAsk.replace('{email}', email), go: M.link, run: async () => { await api.memberLink(id); return M.linkSent.replace('{email}', email); } }), 'primary'),
      button(M.email, () => { const n = field(M.emailNew, { type: 'email', autocomplete: 'off', required: '' }); withReason(M.email, [M.emailHelp], M.email, async why => M.emailDone.replace('{email}', (await api.memberEmail(id, n.i.value, why)).email), false, [n.el]); }),
      button(M.give, () => {
        const until = field(M.giveUntil, { type: 'date', required: '' }), kind = h('select', null, ...(Object.keys(M.kind) as ProKind[]).map(k => h('option', { value: k }, M.kind[k])));
        withReason(M.give, [M.giveHelp], M.give, async why => M.giveDone.replace('{date}', when((await api.memberProGive(id, until.i.value, kind.value as ProKind, why)).until)), false, [until.el, h('label', null, h('span', null, M.giveKind), kind)]);
      }),
      button(M.out, () => withReason(M.out, [M.outHelp], M.out, async why => M.outDone.replace('{n}', String((await api.memberSignout(id, why)).sessions)))), test(true));
    // The two that close a door or remove a member: last on the page, in their own box.
    const zone = m.internal ? null : h('div', { class: 'zone' }, h('h4', null, M.zone), h('p', { class: 'fine' }, M.zoneNote), h('div', { class: 'row' },
      button(m.blocked ? M.unblock : M.block, () => withReason(m.blocked ? M.unblock : M.block, m.blocked ? [] : [M.blockHelp], m.blocked ? M.unblock : M.block, async why => ((await api.memberBlock(id, !m.blocked, why)).blocked ? M.blockDone : M.unblockDone), !m.blocked, [], dslot), m.blocked ? '' : 'danger'),
      button(M.del, erase, 'danger')), dslot);
    const fact = (k: string, v: string) => [h('dt', null, k), h('dd', null, v)];
    const live = (e: { status: string; expires_at: string | null }) => e.status === 'active' && (!e.expires_at || Date.parse(e.expires_at) > Date.now());
    put(h('h2', null, M.title), back, note && h('p', { class: 'said', role: 'status' }, note),
      h('div', { class: 'head' }, h('h3', null, email), h('span', { class: 'plan' }, h('b', null, m.internal ? R.tier.internal : plan(m.pro_source)), m.pro_source ? ' ' + (M.from[m.pro_source] ?? m.pro_source) : ''), m.blocked ? h('span', { class: 'bad' }, h('b', null, M.blocked)) : null),
      h('dl', { class: 'facts' }, ...fact(P.col.id, id), ...fact(M.facts.created, m.first_seen ? stamp(m.first_seen) : R.none), ...fact(M.facts.last, m.never || !m.last_sign_in ? M.neverIn : stamp(m.last_sign_in)), ...fact(M.facts.state, m.state ?? R.none), ...fact(M.facts.tag, m.source ?? R.none),
        ...fact(M.facts.plays, String(m.plays ?? 0)), ...fact(M.facts.tracked, String(m.stored.member_tracked ?? 0)), ...fact(M.facts.photo, m.photo ? M.yes : M.no)),
      m.pinned && h('p', { class: 'fine' }, M.facts.pin + '.'),
      h('h4', null, M.actions), acts, slot,
      h('h4', null, M.messages), m.messages?.length ? h('ul', null, ...m.messages.map(x => h('li', null, `${when(x.created_at)} · ${C.support.topic[x.topic] ?? x.topic} · ${x.status} `, button(M.see, () => nav.go('requests', { message: x.id }), 'link')))) : h('p', { class: 'empty' }, M.noMessages),
      h('h4', null, R.proHistory),
      table([R.proCol.source, R.proCol.status, R.proCol.starts, R.proCol.ends, ''], m.pro_history.map(e => [M.from[e.source] ?? e.source, e.status, e.starts_at ? when(e.starts_at) : '', when(e.expires_at),
        e.id && !m.internal && live(e) ? button(M.end, () => withReason(M.end, [M.endHelp], M.end, async why => { await api.end(e.id!, why); return M.endDone; }, true, [], pslot)) : '']), R.noPro), pslot,
      h('p', { class: 'fine' }, m.list ? R.onList.replace('{date}', when(m.list.joined)) + (m.list.unsubscribed_at ? R.unsubscribed.replace('{date}', when(m.list.unsubscribed_at)) : '') : R.offList),
      h('h4', null, R.stored), h('ul', null, ...Object.entries(m.stored).filter(([, n]) => n > 0).map(([k, n]) => h('li', null, `${R.storedNames[k] ?? k}: ${n}`))),
      zone);
    if (del && !m.internal) erase();
  };
  if (arg?.member) void open(arg.member, arg.del); else void list();
  return el;
}

/** OPS-15 E2: one list address. Each change: a reason, logged by the server. */
function listAddressPart(api: ConsoleApi): HTMLElement {
  const R = C.requests;
  const said = (e: unknown) => h('p', { class: 'said', role: 'status' }, e instanceof Refused ? e.message : C.failed);
  const lf = field(R.listQ, { type: 'email', autocomplete: 'off' });
  const lout = h('div', { role: 'status' });
  const lform = h('form', { class: 'find' }, lf.el, h('button', { type: 'submit' }, R.find));
  lform.addEventListener('submit', async ev => {
    ev.preventDefault();
    let a; try { a = await api.listFind(lf.i.value.trim()); } catch (e) { lout.replaceChildren(said(e)); return; }
    if (!a || ('no_list' in a && a.no_list)) { lout.replaceChildren(h('p', { class: 'empty' }, R.off)); return; }
    if (!a.found) { lout.replaceChildren(h('p', { class: 'empty' }, R.listNone)); return; }
    const id = a.id; const slot = h('div', null);
    const act = (what: 'unsubscribe' | 'delete', label: string, done: string) => button(label, () => slot.replaceChildren(askReason(label, async why => {
      await api.listRemove(id, what, why); lout.replaceChildren(h('p', null, h('b', null, done)));
    }, () => undefined)));
    lout.replaceChildren(h('p', null, a.email), h('p', { class: 'fine' }, R.listLine.replace('{date}', when(a.joined)).replace('{page}', a.source_page) + (a.unsubscribed_at ? R.unsubscribed.replace('{date}', when(a.unsubscribed_at)) : '')),
      h('div', { class: 'row' }, a.unsubscribed_at ? '' : act('unsubscribe', R.unsub, R.unsubDone), act('delete', R.remove, R.removeDone)), slot);
  });
  return h('section', null, h('h2', null, R.list), h('p', { class: 'fine' }, R.listHelp), lform, lout);
}

/** LAUNCH-1 6. The file is read here, in the operator's own browser; its rows go only to the one server call, and are never shown or kept. */
async function rosterTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const R = C.roster;
  const got = await load(async () => ({ r: await api.roster() }), host, onClosed); if (!got) return;
  const r = got.r;
  if (!r) { host.replaceChildren(h('section', null, h('p', { class: 'fine' }, R.off))); return; }
  const again = () => { void rosterTab(api, host, onClosed); };
  const slot = h('div', null), keySlot = h('div', null), said = h('p', { class: 'said', role: 'status' });
  const f = field(R.file, { type: 'file', accept: '.csv,text/csv', required: '' });
  const form = h('form', { class: 'find' }, f.el, h('button', { type: 'submit' }, R.look), said);
  form.addEventListener('submit', async ev => {
    ev.preventDefault(); slot.replaceChildren(); said.textContent = '';
    const file = f.i.files?.[0]; if (!file) return;
    const p = parseSubscriberEmailExport(await file.text());
    const rows = p.subscribers.filter(s => s.email).map(s => ({ email: s.email!, date: s.date_subscribed, name: s.facebook_name ?? '' }));
    if (p.errors.length || !rows.length) { said.textContent = R.bad.replace('{why}', 'no email and date on its lines'); return; }
    const lost = p.subscribers.length - rows.length + p.warnings.filter(w => !w.startsWith('Duplicate email')).length;   // a member listed twice is one member
    if (lost) { said.textContent = R.badRows.replace('{n}', String(lost)); return; }
    try {
      const l = await api.rosterUpload(rows, false, '');
      const line = R.found.replace('{listed}', String(l.listed)).replace('{joining}', String(l.joining)).replace('{staying}', String(l.staying)).replace('{leaving}', String(l.leaving));
      slot.replaceChildren(h('section', null, h('p', null, h('b', null, line)), l.leaving * 5 > l.leaving + l.staying && h('p', { class: 'off', role: 'alert' }, R.many), h('p', { class: 'fine' }, R.foundNote)),
        askReason(R.replace, why => api.rosterUpload(rows, true, why), again, R.reason));
    } catch (e) { said.textContent = e instanceof Refused ? e.message : 'Try again.'; }
  });
  const link = r.key ? `https://${JOIN_HOST}/login/?src=pro_room&k=${r.key}` : '';
  const copied = h('p', { class: 'said', role: 'status' });
  host.replaceChildren(
    h('section', null, h('h2', null, R.title), h('p', { class: 'totals' }, total(r.on_roster, R.on), total(r.signed_in, R.signedIn), total(r.not_yet, R.notYet), total(r.claims_no_row, R.noRow), total(r.in_grace, R.grace)),
      h('p', { class: 'fine' }, R.note), h('p', { class: 'fine' }, r.uploaded_at ? R.last.replace('{at}', stamp(r.uploaded_at)) : R.never)),
    h('section', null, h('h2', null, R.upload), form), slot,
    h('section', null, h('h2', null, R.link), h('p', { class: 'fine' }, R.linkNote), link ? h('p', null, h('code', null, link)) : h('p', { class: 'empty' }, R.none),
      r.key_made_at && h('p', { class: 'fine' }, `${R.made.replace('{at}', stamp(r.key_made_at))} ${R.changeNote}`),
      h('div', { class: 'row pager' }, !!link && button(R.copy, () => { void navigator.clipboard.writeText(link).then(() => { copied.textContent = R.copied; }, () => undefined); }, 'primary'),
        button(link ? R.change : R.make, () => keySlot.replaceChildren(askReason(link ? R.change : R.make, why => api.claimKey(why), again, R.linkReason)))), copied), keySlot,
    h('div', { class: 'grid' }, counts(R.byDay, r.by_day, C.list.none)));
}

async function listTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, _nav?: Nav, arg?: NavArg): Promise<void> {
  const L = C.list;
  const l = await load(() => api.list(), host, onClosed); if (!l) return;
  host.replaceChildren(listAddressPart(api),
    h('section', null, h('h2', null, L.totals), h('p', { class: 'totals' }, total(l.on_list, L.onList), total(l.unsubscribed, L.unsubscribed), total(l.members, L.members), total(l.total, L.all)), h('p', { class: 'fine' }, L.note)),
    h('div', { class: 'grid' }, counts(L.byDay, l.by_day, L.none), counts(L.byStream, l.by_stream, L.none), counts(L.byPage, l.by_page, L.none), counts(L.byTag, l.by_tag, L.none)),
    ...(await listMailPanel(api)));
  if (arg?.card) host.querySelector(`[data-press="${arg.card}"]`)?.scrollIntoView({ block: 'start' });
}
/** One name per email, the code after it in small grey text (Ledger 12/18 7:15 PM). */
const codeTag = (code: string) => h('small', { class: 'kcode' }, ' ' + code);
const mailName = (k: MailName) => h('span', null, MAIL_NAMES[k], codeTag(k));
/** MAIL-2: which list-mail trigger a results import is. The Sunday mail rides any import; the function refuses it on every day but Sunday. */
export const importTriggers = (session: 'midday' | 'evening'): string[] => (session === 'evening' ? ['evening_import', 'sunday_import'] : ['sunday_import']);
/** MAIL-2: sent today, refused by the cap, stops, the key's end date from 30 days before, and a test to the operator's own address. Counts only. */
async function listMailPanel(api: ConsoleApi): Promise<HTMLElement[]> {
  const M = C.list.mail;
  const m = await api.listMail().catch(() => null);
  if (!m || m.off) return [h('section', null, h('h2', null, M.title), h('p', { class: 'fine' }, M.off), ...(m ? [h('p', { class: 'fine' }, storedLine(m))] : [])), ...pressCards(api, null)];
  const on = Object.entries(m.on).filter(([, v]) => v).map(([k]) => k);
  const key = m.key_reminder && m.key_expires ? h('p', { class: 'said', role: 'status' }, (m.key_reminder.days < 0 ? M.keyEnded : M.keyEnds).replace('{date}', m.key_expires).replace('{days}', String(m.key_reminder.days))) : null;
  const said = h('p', { class: 'said', role: 'status' });
  const tests = M.testKinds.map(k => { const b = button(MAIL_NAMES[k], async () => {
    b.disabled = true; said.textContent = '';
    try { const r = await api.listMailTest(k); said.textContent = r.sent ? M.testSent.replace('{subject}', r.subject ?? '') : M.testNot.replace('{why}', r.why); }
    catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; }
    b.disabled = false;
  }); b.append(codeTag(k)); return b; });
  return [h('section', null, h('h2', null, M.title), ...(key ? [key] : []),
    h('p', { class: 'totals' }, total(m.sent ?? 0, M.sent.replace('{cap}', String(m.cap ?? 200))), total(m.refused ?? 0, M.refused), total(m.stops ?? 0, M.stops), total(typeof m.tests === 'number' ? m.tests : 0, M.tests), total(m.failed ?? 0, M.failed)),
    h('p', null, on.length ? M.kindsOn.replace('{kinds}', on.map(k => MAIL_NAMES[k as MailName] ?? k).join('; ')) : M.allOff, ' ', m.switch_on ? M.switchOn : M.switchOff),
    ...('P1' in m.on ? [h('p', { class: 'fine' }, M.p1Sent.replace('{name}', MAIL_NAMES.P1).replace('{n}', String(m.by_kind?.P1 ?? 0)))] : []),
    h('p', { class: 'fine' }, M.from.replace('{sender}', m.sender ?? M.listSender)), h('p', { class: 'fine' }, storedLine(m)),
    h('h3', null, M.test), h('p', { class: 'fine' }, `${MAIL_NAMES.L1}: ${M.l1Line}.`), h('p', { class: 'fine' }, M.testNote), h('div', { class: 'row' }, ...tests), said), ...pressCards(api, m)];
}
const pressCards = (api: ConsoleApi, m: ListMail | null) => [pressCard(api, m, 'R1'), pressCard(api, m, 'R2')];
/** ROSTER-MAIL-1 and R2: the two emails sent only from here. Counts only; the second button asks once, with the number. */
function pressCard(api: ConsoleApi, m: ListMail | null, kind: PressKind): HTMLElement {
  const R = C.list.press, r = m?.press?.[kind] ?? null;
  if (!m || !r) return h('section', { 'data-press': kind }, h('h2', null, mailName(kind)), h('p', { class: 'fine' }, R.off));
  const said = h('p', { class: 'said', role: 'status' }), ask = h('div', { class: 'row' });
  const n = Math.min(r.go, r.left_today);
  const again = async (line: string) => { const fresh = pressCard(api, await api.listMail().catch(() => m), kind); fresh.querySelector('.said')!.textContent = line; box.replaceWith(fresh); };
  const test = button(R.test, async () => {
    test.disabled = true; said.textContent = '';
    try { const t = await api.pressTest(kind); await again(t.sent ? C.list.mail.testSent.replace('{subject}', t.subject ?? '') : C.list.mail.testNot.replace('{why}', t.why)); }
    catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; test.disabled = false; }
  });
  const confirm = (line: string, yes: string, act: () => Promise<string>) => {
    const go = button(yes, async () => { go.disabled = true; no.disabled = true; said.textContent = R.sending; try { await again(await act()); } catch (e) { ask.replaceChildren(); said.textContent = e instanceof Refused ? e.message : C.failed; } });
    const no = button(R.no, () => { ask.replaceChildren(); said.textContent = ''; });
    said.textContent = line; ask.replaceChildren(go, no);
  };
  const send = button(R.send, () => confirm(R.sure.replace('{n}', String(n)), R.yes.replace('{n}', String(n)), async () => {
    const o = await api.pressSend(kind, n); return [...o.report, ...Object.entries(o.why).map(([w, k]) => `${w}: ${k}.`)].join(' ');
  }));
  const block = !m.switch_on ? R.switchOff : !r.tested ? R.testFirst : n < 1 ? R.none : '';
  send.disabled = block !== '';
  const reset = r.done > 0 ? button(R.reset, () => confirm(R.resetSure, R.resetYes, async () => { await api.pressReset(kind); return ''; })) : null;
  const box: HTMLElement = h('section', { 'data-press': kind }, h('h2', null, mailName(kind)),
    h('p', { class: 'totals' }, total(r.go, R.go), total(r.wait, R.wait), total(r.done, R.done)),
    h('p', null, r.last_at ? R.last.replace('{when}', new Date(r.last_at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET') : R.never),
    h('p', { class: 'fine' }, R.who[kind]), h('p', { class: 'fine' }, R.rule), h('p', { class: 'fine' }, R.cap.replace('{n}', String(r.left_today))),
    h('div', { class: 'row' }, test, send, ...(reset ? [reset] : [])), ...(block ? [h('p', { class: 'fine' }, block)] : []), said, ask);
  return box;
}
const storedLine = (m: { ready: { key: boolean; postal: boolean; links: boolean } }) => { const M = C.list.mail, w = (b: boolean) => (b ? M.yes : M.no); return M.stored.replace('{key}', w(m.ready.key)).replace('{postal}', w(m.ready.postal)).replace('{links}', w(m.ready.links)); };

async function logTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, seen: LogRow[] = []): Promise<void> {
  const G = C.log;
  const more = await load(() => api.log(seen.length ? seen[seen.length - 1].id : null), host, onClosed); if (!more) return;
  const rows = [...seen, ...more];
  host.replaceChildren(h('section', null, h('h2', null, G.title),
    table([G.col.at, G.col.by, G.col.action, G.col.id, G.col.reason], rows.map(r => [stamp(r.at), r.by, G.action[r.action] ?? r.action, r.account ?? '', r.reason ?? '']), G.none),
    more.length === 50 && h('div', { class: 'row pager' }, button(G.older, () => { void logTab(api, host, onClosed, rows); }))));
}

const MAY: Record<AdjustWhat, string[]> = { mark_paid: ['created', 'pending', 'underpaid', 'late', 'expired', 'failed'], cancel: ['created', 'pending', 'underpaid', 'late'], refund_mark: ['paid', 'underpaid', 'late'] };
async function paymentsTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const Y = C.payments;
  const o = await load(() => api.orders(), host, onClosed); if (!o) return;
  const again = () => { void paymentsTab(api, host, onClosed); };
  const slot = h('div', null);
  const money = (cents: number, cur: string) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: cur });
  const acts = (r: OrderRow) => h('div', { class: 'row' }, ...(Object.keys(MAY) as AdjustWhat[]).filter(w => MAY[w].includes(r.state)).map(w => button(Y.what[w], () => {
    slot.replaceChildren(askReason(`${Y.what[w]} · ${r.account}`, why => api.orderAdjust(r.id, w, why), again)); slot.scrollIntoView({ block: 'nearest' });
  })));
  let make: Kid = null;
  if (o.catalog.length) {
    const acct = field(P.account, { type: 'text', autocomplete: 'off', required: '' }), said = h('p', { class: 'said', role: 'status' });
    const pick = h('select', null, ...o.catalog.map(p => h('option', { value: p.id }, `${Y.days.replace('{n}', String(p.days))}, ${money(p.cents, p.currency)}`)));
    const f = h('form', { class: 'grant' }, acct.el, h('label', null, h('span', null, Y.pass), pick), h('button', { type: 'submit' }, Y.makeBtn), said);
    f.addEventListener('submit', async ev => { ev.preventDefault(); try { await api.orderCreate(acct.i.value, pick.value); again(); } catch (e) { said.textContent = e instanceof Refused ? e.message : 'Try again.'; } });
    make = h('section', null, h('h2', null, Y.make), f);
  }
  host.replaceChildren(
    h('p', { class: o.live ? 'fine' : 'off', role: 'note' }, o.live ? Y.on : Y.off),
    h('section', null, h('h2', null, Y.catalog), o.catalog.length ? h('ul', null, ...o.catalog.map(p => h('li', null, `${p.id}: ${Y.days.replace('{n}', String(p.days))}, ${money(p.cents, p.currency)}`))) : h('p', { class: 'empty' }, Y.noCatalog)),
    h('section', null, h('h2', null, Y.orders), o.by_state.length > 0 && h('p', { class: 'totals' }, ...o.by_state.map(s => total(s.n, s.key))), h('p', { class: 'fine' }, Y.waits), h('p', { class: 'fine' }, Y.refundNote),
      table([Y.col.made, Y.col.member, Y.col.id, Y.col.pass, Y.col.amount, Y.col.state, ''], o.rows.map(r => [when(r.created_at), r.email, r.account, r.pass, money(r.cents, r.currency), r.state, acts(r)]), Y.noOrders)),
    slot, ...(make ? [make] : []));
}

/** LAUNCH-1 7b (Ledger 12/16 7:07 PM): the one "Where to play" link. One card; every save asks a reason and writes operator_log. */
async function howtoTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const W = C.howto;
  const got = await load(async () => ({ r: await api.wherePlay() }), host, onClosed); if (!got) return;
  const r = got.r;
  if (!r) { host.replaceChildren(h('section', null, h('p', { class: 'fine' }, W.off))); return; }
  const again = () => { void howtoTab(api, host, onClosed); };
  const url = field(W.url, { type: 'url', inputmode: 'url', autocomplete: 'off', maxlength: String(WHERE_PLAY_URL_MAX), placeholder: 'https://' });
  url.i.value = r.url ?? '';
  const words = field(W.words, { type: 'text', autocomplete: 'off', maxlength: String(WHERE_PLAY_WORDS_MAX) });
  words.i.value = r.words;
  const box = (label: string, on: boolean) => { const i = h('input', { type: 'checkbox' }); i.checked = on; return { i, el: h('label', { class: 'check' }, i, h('span', null, label)) }; };
  const on = box(W.on, r.on), paid = box(W.paid, r.paid);
  const said = h('p', { class: 'said', role: 'status' }), slot = h('div', null);
  const preview = h('div', { class: 'preview' });
  /** Exactly what a member gets: no button at all while it is off. */
  const look = (v: { on: boolean; words: string; paid: boolean }): HTMLElement[] => (v.on ? [h('p', { class: 'button-look' }, v.words.trim() || WHERE_PLAY_COPY.wordsDefault), h('p', { class: 'fine' }, WHERE_PLAY_COPY.availability), ...(v.paid ? [h('p', { class: 'fine' }, WHERE_PLAY_COPY.paidLine)] : [])] : []);
  const live = r.on && !!r.url;
  const draw = () => {
    const bad = (url.i.value.trim() || on.i.checked ? urlRefusal(url.i.value) : null) ?? wordsRefusal(words.i.value);
    said.textContent = bad ?? '';
    preview.replaceChildren(h('p', null, h('b', null, on.i.checked ? W.stateOn : W.stateOff)),
      ...look({ on: on.i.checked, words: words.i.value, paid: paid.i.checked }));
    return bad;
  };
  for (const x of [url.i, words.i, on.i, paid.i]) x.addEventListener('input', () => { draw(); });
  const test = button(W.test, () => { const u = url.i.value.trim(); const bad = urlRefusal(u); if (bad) { said.textContent = bad; return; } window.open(u, '_blank', 'noopener,noreferrer'); });
  const form = h('form', { class: 'grant' }, url.el, words.el, on.el, paid.el, h('div', { class: 'row' }, h('button', { type: 'submit', class: 'primary' }, W.save), test), said);
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    if (draw()) return;
    const v = { url: url.i.value.trim(), words: words.i.value.trim(), on: on.i.checked, paid: paid.i.checked };
    slot.replaceChildren(askReason(W.title, why => api.wherePlaySet(v, why), again, W.reason)); slot.scrollIntoView({ block: 'nearest' });
  });
  draw();
  host.replaceChildren(h('section', { class: 'switches' }, h('h2', null, W.now), h('article', { class: 'switch ' + (live ? 'on' : 'off') }, h('h3', null, h('span', { class: 'state' }, live ? W.live : W.notLive)), h('p', null, live ? W.liveSaid.replace('{url}', r.url!) : W.notLiveSaid), ...look({ on: live, words: r.words, paid: r.paid }))),
    h('section', null, h('h2', null, W.title), h('p', { class: 'fine' }, W.note),
    h('p', { class: 'fine' }, r.changed_at ? W.changed.replace('{at}', stamp(r.changed_at)).replace('{by}', r.changed_by ?? '') : W.never), form, slot,
    h('h2', null, W.preview), preview,
    h('p', { class: 'fine' }, W.always.replace('{line}', WHERE_PLAY_COPY.availability)), h('p', { class: 'fine' }, W.paidNote.replace('{line}', WHERE_PLAY_COPY.paidLine))));
}

/** OPS-15 B: one read when opened and on Refresh. No timer. Read-only: no control here changes anything. */
async function todayTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void, nav: Nav): Promise<void> {
  const T = C.today, W = C.people.who;
  // The two reads are apart on purpose: if the second one fails, the first is still shown.
  const got = await load(() => Promise.all([api.today(), api.todayMore().catch(() => undefined), api.people('', 'all', 0).catch(() => null)]).then(([v, more, p]) => ({ v, more, who: p?.who })), host, onClosed); if (!got) return;   // failed: load has said so
  const t = got.v, more = got.more;
  if (more) nav.unread(more.unread);
  // Refresh reads again into this same panel (the tab bar owns the panel; switching tabs detaches it, so a late answer lands nowhere).
  const again = button(T.refresh, () => { host.replaceChildren(h('p', { class: 'fine', role: 'status' }, T.reading)); void todayTab(api, host, onClosed, nav); });
  if (!t) { host.replaceChildren(h('section', null, h('h2', null, T.title), h('p', { class: 'empty' }, T.off), again)); return; }
  const lines = todayLines(t, Date.now(), more), sum = todaySummary(lines);
  const faults = lastFaults(t);
  // CONSOLE-3: what he does every day, one tap from the first screen. A path with nothing waiting is not shown; the import always is.
  const path = (label: string, n: number | null, on: () => void) => { const b = button('', on, n ? 'need' : ''); b.replaceChildren(h('span', null, label), n ? h('span', { class: 'count' }, String(n)) : ''); return b; };
  const fast = h('div', { class: 'fast' }, !!more?.unread && path(T.fast.requests, more.unread, () => nav.go('requests')), !!t.claims && path(T.fast.claims, t.claims, () => nav.go('pro')),
    !!more?.waiting.length && path(T.fast.waiting, more.waiting.length, () => nav.go('list', { card: 'R2' })), path(T.fast.import, null, () => nav.go('import')), path(T.fast.reels, null, () => nav.go('reels')));
  host.replaceChildren(h('section', { class: 'today' }, h('h2', null, T.title), h('p', { class: 'answer ' + (sum.fine ? 'fine-day' : 'needs'), role: 'status' }, sum.said),
    // MEMBERS-VIEW-1: who we have, in one line; each opens its list. Left out until the count is there.
    !!got.who && h('div', { class: 'who-line' }, ...(Object.keys(W.today) as (keyof typeof W.today)[]).map(k => { const b = button('', () => nav.go('members', { filter: k }), 'link'); b.replaceChildren(h('b', null, got.who![k].toLocaleString('en-US')), ' ' + W.today[k]); return b; })), fast, more === undefined && h('p', { class: 'said' }, T.moreFailed),
    // CONSOLE-4: what needs him comes first; the rest keeps the ruled order (todayLines).
    h('ul', { class: 'lines' }, ...[...lines.filter(l => l.state === 'check'), ...lines.filter(l => l.state !== 'check')].map(l => h('li', { class: 'line ' + l.state },
      h('span', { class: 'state' }, T.state[l.state]), h('span', { class: 'what' }, h('b', null, l.label), h('span', null, l.said))))),
    h('h2', null, T.lastFive),
    faults.length ? h('ul', { class: 'faults' }, ...faults.map(f => h('li', null, h('b', null, todayStamp(f.at)), ' ', faultWords(f)))) : h('p', { class: 'empty' }, T.noFaults),
    h('p', { class: 'fine' }, T.read.replace('{at}', todayStamp(t.read_at))), again), ...(more ? todayMoreParts(more, api, nav) : []));
}

/** Accounts by day of sign-up, the sum first: Today and Growth, Visits. */
function dayTable(days: TodayMore['counts']): HTMLElement {
  const T = C.today, sum = (k: 'made' | 'came' | 'week' | 'pro') => days.reduce((n, d) => n + d[k], 0);
  const line = (a: string, d: { made: number; came: number; week: number; pro: number }) => h('tr', null, h('th', { scope: 'row' }, a), ...[d.made, d.came, d.week, d.pro].map(n => h('td', null, String(n))));
  return h('table', { class: 'tight' },
    h('thead', null, h('tr', null, ...[T.countsCol.day, T.countsCol.made, T.countsCol.came, T.countsCol.week, T.countsCol.pro].map(x => h('th', { scope: 'col' }, x)))),
    h('tbody', null, line(T.countsTotal, { made: sum('made'), came: sum('came'), week: sum('week'), pro: sum('pro') }), ...days.map(d => line(d.day.slice(5), d))));
}

/** CONSOLE-2 part B: under the lines, the addresses to help and 14 days of counts. One action: a new sign-in link, asked first and logged by the server as on the member's page. */
function todayMoreParts(m: TodayMore, api: ConsoleApi, nav: Nav): HTMLElement[] {
  const T = C.today, K = T.whoCol;
  const out: HTMLElement[] = [];
  const send = (w: TodayMore['waiting'][number]) => {
    const slot = h('div', { class: 'send' }), rest = () => slot.replaceChildren(button(T.sendLink, ask));
    const ask = () => slot.replaceChildren(confirmBox({ title: T.sendAsk.replace('{email}', w.email), go: T.sendGo, run: async () => { await api.memberLink(w.account); return C.people.linkSent.replace('{email}', w.email); } }, rest, said => slot.replaceChildren(h('p', { class: 'said', role: 'status' }, said))));
    rest(); return slot;
  };
  if (m.waiting.length) out.push(h('section', { id: 'waiting' }, h('h2', null, T.waitingTitle), h('p', { class: 'fine' }, T.waitingHelp), table([K.email, K.at, K.typo, K.slow, ''], m.waiting.map(w => [button(w.email, () => nav.go('members', { member: w.account }), 'link'), todayStamp(w.sent_at), likelyTypo(w.email) ?? '', slowMail(w.email) ? h('b', null, SLOW_MAIL_MARK) : '', send(w)]), '')));
  out.push(h('section', null, h('h2', null, T.countsTitle), h('p', { class: 'fine' }, T.countsHelp), dayTable(m.counts)));
  return out;
}

/** DAILY-WORKFLOW-1: Admin's five steps, asked for one at a time from here, as Admin's own page does. The server hands out each step once and keeps its answer. */
function workflowCard(api: ConsoleApi): HTMLElement {
  const F = C.importer.flow, box = h('section', { class: 'flow' }), say = h('p', { class: 'state', role: 'status' }), wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  const list = (run: WorkflowRun | null, now: number) => h('ol', { class: 'steps' }, ...F.steps.map((s, i) => { const l = run?.lines[i]; return h('li', { class: l ? (l.ok ? 'ok' : 'bad') : i + 1 === now ? 'now' : '' }, h('b', null, `${l ? (l.ok ? '\u2713 ' : '\u2717 ') : ''}${s}`), l ? h('span', { class: 'fine' }, l.line) : null); }));
  const paint = (act: (HTMLElement | false | null)[], run: WorkflowRun | null, now = 0, line = '') => { say.textContent = line; box.replaceChildren(h('h2', null, F.title), h('p', { class: 'fine' }, F.help), ...act.filter((x): x is HTMLElement => !!x), say, ...(run ? [list(run, now)] : [])); };
  const read = async () => { const w = await api.workflow().catch(() => undefined); if (w === null) { box.remove(); return; } if (!w) { paint([button(F.again, () => void read())], null, 0, C.failed); return; } rest(w); };
  // Follow a step this page is not itself waiting for: the line dropped, or another device pressed the button.
  const follow = async (run: WorkflowRun, words: string): Promise<WorkflowRun> => {
    for (let i = 0; i < 40 && run.state === 'going' && run.busy && box.isConnected; i++) { paint([], run, run.step + 1, words.replace('{n}', String(run.step + 1))); await wait(5000); run = (await api.workflow().catch(() => null))?.run ?? run; }
    return run;
  };
  const drive = async (run: WorkflowRun) => {
    while (run.state === 'going' && box.isConnected) {
      const n = run.step + 1; paint([], run, n, F.running.replace('{n}', String(n)));
      try { run = await api.workflowStep(run.id, n); }
      catch (e) { if (e instanceof Refused && (e.status === 401 || e.status === 403)) break; const seen = (await api.workflow().catch(() => null))?.run; run = await follow(seen?.id === run.id ? seen : { ...run, busy: true }, F.waiting); if (run.step < n && run.state === 'going' && !run.busy) await wait(3000); }
    }
    await read();
  };
  const start = async (again: boolean) => { const run = await api.workflowStart(again); void drive(run); };
  const rest = (w: Workflow) => {
    const run = w.run, go = button(F.go, () => {
      if (w.boards) { act.replaceChildren(confirmBox({ title: F.ask, help: [F.askHelp, ...(w.reels ? [F.askReels] : [])], go: F.yes, run: async () => { await start(true); return ''; } }, () => act.replaceChildren(go), () => undefined)); return; }
      go.disabled = true; start(false).catch(e => { go.disabled = false; say.textContent = e instanceof Refused ? e.message : C.failed; });
    }, w.boards ? undefined : 'primary'), act = h('div', { class: 'act' }, go);
    if (run?.state === 'going') { if (run.busy) void follow(run, F.elsewhere).then(r => (r.state === 'going' && !r.busy ? drive(r) : read())); else void drive(run); return; }
    go.disabled = w.reel_run;
    paint([act, w.reel_run && h('p', { class: 'fine' }, F.reels), w.reel_run && h('div', { class: 'act' }, button(F.again, () => void read()))], run, 0, !run ? '' : run.state === 'done' ? F.done.replace('{at}', todayStamp(run.ended_at!)) : run.state === 'failed' ? F.failed.replace('{at}', todayStamp(run.ended_at!)) : F.stopped.replace('{n}', String(run.step)));
  };
  paint([], null, 0, C.loading); void read(); return box;
}

/** OPS-15 D1. Preview: the paste is parsed here with the app's parser and typo guard; only the date is sent to read, and after it the parsed rows (never the text), to count the days the preview matched. D2/D3 write only behind the import_write switch. No generate control. */
async function importTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const I = C.importer;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const text = h('textarea', { rows: '10', spellcheck: 'false', autocomplete: 'off', 'aria-label': I.paste });
  const date = field(I.date, { type: 'date', max: today });
  date.i.value = today;
  const ses = h('select', { 'aria-label': I.session }, h('option', { value: 'midday' }, I.midday), h('option', { value: 'evening' }, I.evening));
  const out = h('div', { role: 'status', class: 'answer-at' });
  const form = h('form', { class: 'import' }, h('label', null, h('span', null, I.paste), text), date.el, h('label', null, h('span', null, I.session), ses),
    h('button', { type: 'submit', class: 'primary' }, I.preview));
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!text.value.trim()) { out.replaceChildren(h('p', { class: 'said' }, I.empty)); return; }
    const got = await load(() => api.importStored(date.i.value).then(v => ({ v })), out, onClosed); if (!got) return;
    if (!got.v) { out.replaceChildren(h('p', { class: 'empty' }, I.off)); return; }
    const session = ses.value as 'midday' | 'evening';
    const p = previewImport(text.value, { date: date.i.value, session }, got.v.rows, got.v.guard_on, today);
    if (p.keep.length) void api.importPreviewLog({ date: p.draw.date, session, rows: p.keep.map(r => `${r.jurisdiction}|${r.game}|${r.result_digits}`), new_rows: Object.fromEntries(p.byState.filter(r => r.new).map(r => [r.state, r.new])), held: p.held.length }).then(readMore).catch(() => undefined);
    const S = session === 'midday' ? I.midday : I.evening;
    const list = (title: string, items: string[]) => h('section', null, h('h3', null, title), items.length ? h('ul', null, ...items.map(x => h('li', null, x))) : h('p', { class: 'empty' }, I.none));
    out.replaceChildren(
      h('p', null, h('b', null, I.summary.replace('{rows}', String(p.keep.length)).replace('{date}', p.draw.date).replace('{session}', S)
        .replace('{new}', String(p.newRows)).replace('{repeat}', String(p.repeatRows)).replace('{states}', String(p.byState.length)))),
      list(I.missing.replace('{session}', S), p.missing.length ? [p.missing.join(', ')] : []),
      // IMPORT-INC-1: held rows are listed with the typo guard on or off (off, a conflict is still held).
      list(I.held, p.held.map(x => I.heldLine.replace('{state}', x.state).replace('{digits}', x.digits).replace('{detail}', x.detail))),
      p.guardOn ? '' : h('p', { class: 'said' }, I.guardOff),
      writePart(p, got.v.write_on === true, got.v.rows.filter(r => r.session === session).length, S),
      h('section', null, h('h3', null, I.byState), tight([I.col.state, I.col.rows, I.col.new, I.col.repeat], p.byState.map(r => [r.state, String(r.rows), String(r.new), String(r.repeat)]), I.none)),
      list(I.warnings, p.warnings),
      list(I.dropped, p.dropped),
      list(I.other, p.otherDraw.map(o => I.otherLine.replace('{date}', o.date).replace('{session}', o.session).replace('{rows}', String(o.rows)))),
      list(I.pageOnly, p.pageOnly.map(o => I.pageLine.replace('{state}', o.state).replace('{rows}', String(o.rows)))));
    out.scrollIntoView({ block: 'start' });   // CONSOLE-4: the answer opens below the form; bring it to the top of the screen
  });
  // OPS-15 D2: one confirm with the count; a draw that already has rows needs "This is a correction" and a reason.
  const writePart = (p: ReturnType<typeof previewImport>, on: boolean, had: number, S: string): HTMLElement => {
    if (!on) return h('p', { class: 'fine' }, I.writeOff);
    // IMPORT-INC-1: nothing new and nothing held → nothing to do. Holds alone are still recorded (for Admin's list).
    if (!p.newRows && !p.held.length) return h('p', { class: 'fine' }, I.nothingNew);
    const slot = h('div', null);
    const go = button(p.newRows ? I.write.replace('{n}', String(p.newRows)) : I.writeHeld.replace('{n}', String(p.held.length)), () => {
      const corr = h('input', { type: 'checkbox' }); const why = field(I.reasonLabel, { type: 'text', maxlength: '200', autocomplete: 'off' }); const code = codeField();
      const said = h('p', { class: 'said', role: 'status' });
      const ok = button(P.confirm, async () => {
        ok.disabled = true;
        try {
          await api.freshCode(code.i.value);
          const page = p.pageRows;
          const r = await api.importWrite({ date: p.draw.date, session: p.draw.session, rows: p.keep, page_only: page, count: p.newRows, correction: corr.checked, reason: why.i.value });
          // MAIL-2: the import is the evening and Sunday trigger. The function sends nothing while every kind is off; a failure never touches the import.
          // The same two names as lib/mail1Plan.ts triggersAfterImport (held equal by a test); the console imports nothing from the app.
          if (r.written > 0 && !corr.checked) for (const t of importTriggers(p.draw.session)) void api.listMailRun(t).catch(() => undefined);
          slot.replaceChildren(h('p', null, h('b', null, I.written.replace('{n}', String(r.written)).replace('{repeats}', String(r.repeats))
              .replace('{conflicts}', String(r.conflicts ?? 0)).replace('{other}', String(r.other_holds ?? 0)).replace('{page}', String(r.page_only)))),
            h('p', null, I.missing.replace('{session}', S) + ': ' + (p.missing.length ? `${p.missing.length} (${p.missing.join(', ')})` : I.none)),
            h('p', { class: r.grading.ok ? 'fine' : 'said' }, r.grading.skipped ? I.nothingNew : r.grading.ok ? I.graded.replace('{hits}', String(r.grading.hits)) : I.gradeFailed));
        } catch (e) { said.textContent = e instanceof Refused ? e.message : C.failed; ok.disabled = false; }
      }, 'primary');
      slot.replaceChildren(h('div', { class: 'reason' }, h('p', null, I.confirmWrite.replace('{n}', String(p.newRows)).replace('{date}', p.draw.date).replace('{session}', S)),
        // IMPORT-INC-1: an increment is not a correction. Say what is stored; no correction box, no reason needed.
        had ? h('p', { class: 'fine' }, I.already.replace('{n}', String(had))) : '',
        code.el, h('div', { class: 'row' }, ok, button(P.cancel, () => slot.replaceChildren())), said));
    }, 'primary');
    return h('section', null, go, slot);
  };
  // OPS-15 D3: one state, one date, one result; then grading again for that part of the day and All-Day only.
  const st = field(I.stream, { type: 'text', maxlength: '12', autocomplete: 'off', autocapitalize: 'characters' });
  const fd = field(I.date, { type: 'date', max: today }); fd.i.value = today;
  const fixOut = h('div', { role: 'status' });
  const fixForm = h('form', { class: 'import' }, st.el, fd.el, h('button', { type: 'submit' }, I.find));
  fixForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    const got = await load(() => api.resultFind(st.i.value.trim(), fd.i.value).then(v => ({ v })), fixOut, onClosed); if (!got) return;
    const f = got.v;
    if (!f) { fixOut.replaceChildren(h('p', { class: 'empty' }, I.off)); return; }
    if (!f.rows.length) { fixOut.replaceChildren(h('p', { class: 'empty' }, I.noRow)); return; }
    fixOut.replaceChildren(...f.rows.map(r => {
      const slot = h('div', null);
      const pick = button(`${r.session === 'midday' ? I.midday : I.evening} · ${r.game} · ${r.result_digits}`, () => {
        if (!f.write_on) { slot.replaceChildren(h('p', { class: 'fine' }, I.writeOff)); return; }
        const nv = field(I.newValue.replace('{session}', r.session === 'midday' ? I.midday : I.evening).replace('{old}', r.result_digits), { type: 'text', inputmode: 'numeric', maxlength: '3', autocomplete: 'off' });
        const touch = h('div', null);
        nv.i.addEventListener('input', () => {
          if (!/^[0-9]{3}$/.test(nv.i.value) || nv.i.value === r.result_digits) { touch.replaceChildren(); return; }
          const t = correctionTouches(r, nv.i.value, f.day, f.boards);
          touch.replaceChildren(h('h4', null, I.touches), t.touched.length ? h('ul', null, ...t.touched.map(x => h('li', null, I.touchLine.replace('{scope}', x.scope).replace('{rank}', String(x.rank ?? '')).replace('{posted}', x.posted_order ?? '').replace('{stored}', x.stored).replace('{after}', x.after)))) : h('p', { class: 'empty' }, I.noTouch),
            t.touched.some(x => x.stored !== 'none' && x.after === 'none') ? h('p', { class: 'said' }, I.staleWarn) : '');
        });
        slot.replaceChildren(nv.el, touch, askReason(I.fix, async why => {
          const c = await api.resultCorrect(r.id, r.result_digits, nv.i.value, why);
          slot.replaceChildren(h('p', null, h('b', null, I.corrected.replace('{old}', r.result_digits).replace('{new}', nv.i.value).replace('{session}', r.session === 'midday' ? I.midday : I.evening))),
            h('p', { class: c.grading.ok ? 'fine' : 'said' }, c.grading.ok ? I.graded.replace('{hits}', String(c.grading.hits)) : I.gradeFailed));
        }, () => undefined, '', api));
      });
      return h('div', null, pick, slot);
    }));
  });
  const more = h('div', null);
  const readMore = () => api.importMore().then(m => { more.replaceChildren(...importMoreParts(m)); }).catch(() => { more.replaceChildren(h('section', null, h('p', { class: 'said' }, C.failed))); });
  host.replaceChildren(workflowCard(api), h('section', null, h('h2', null, I.title), h('p', { class: 'said' }, I.previewOnly), h('p', { class: 'fine' }, I.noBoards), form, out), more,
    h('section', null, h('h2', null, I.fix), h('p', { class: 'fine' }, I.fixHelp), fixForm, fixOut));
  void readMore();
}

/** CONSOLE-2 part B: days proven toward three, the last preview, and every held row still open, in one list. Read only. */
function importMoreParts(m: ImportMore | null): HTMLElement[] {
  const I = C.importer;
  if (!m) return [h('section', null, h('h2', null, I.proof), h('p', { class: 'empty' }, I.proofOff))];
  const name = (s: string) => (s === 'midday' ? I.midday : I.evening);
  const part = (d: ImportMore['days'][number], s: string) => { const p = d.parts.find(x => x.session === s); return !p ? I.proofNoPart : !p.only_preview && !p.only_stored && p.stored ? I.proofSame.replace('{n}', String(p.stored)) : I.proofDiff.replace('{n}', String(p.kept)).replace('{of}', String(p.stored)).replace('{a}', String(p.only_preview)).replace('{b}', String(p.only_stored)); };
  const l = m.last, made = Object.entries(l?.new_rows ?? {}), n = made.reduce((t, [, x]) => t + x, 0);
  return [h('section', null, h('h2', null, I.proof), h('p', { class: 'totals' }, h('b', null, I.proofCount.replace('{n}', String(Math.min(m.proven, m.needed))).replace('{of}', String(m.needed)))), h('p', { class: 'fine' }, I.proofHelp.replace('{of}', String(m.needed))),
      table([I.proofCol.day, I.proofCol.midday, I.proofCol.evening, I.proofCol.proven], m.days.map(d => [d.day, part(d, 'midday'), part(d, 'evening'), d.proven ? I.yes : I.no]), I.proofNone)),
    h('section', null, h('h2', null, I.last), ...(l ? [h('p', null, I.lastSaid.replace('{at}', stamp(l.at)).replace('{date}', l.day).replace('{session}', name(l.session)).replace('{rows}', String(l.kept)).replace('{held}', String(l.held))),
      h('p', null, n ? I.lastNew.replace('{n}', String(n)).replace('{list}', made.map(([s, x]) => (x > 1 ? `${s} ${x}` : s)).join(', ')) : I.lastNothing)] : [h('p', { class: 'empty' }, I.lastNone)])),
    h('section', null, h('h2', null, I.heldAll), ...(m.held.length ? [h('ul', null, ...m.held.map(x => h('li', null, I.heldAllLine.replace('{date}', x.day).replace('{session}', name(x.session)).replace('{state}', x.state).replace('{digits}', x.digits).replace('{detail}', x.detail)))),
      m.held_total > m.held.length && h('p', { class: 'fine' }, I.heldMore.replace('{n}', String(m.held.length)).replace('{of}', String(m.held_total))), h('p', { class: 'fine' }, I.heldWhere)] : [h('p', { class: 'empty' }, I.heldNone)]))];
}

/** OPS-15 C. One card per switch: what it does, where it is read, on or off, its launch check, and one change control. */
async function switchesTab(api: ConsoleApi, host: HTMLElement, onClosed: () => void): Promise<void> {
  const S = C.switches;
  const got = await load(() => api.switches().then(v => ({ v })), host, onClosed); if (!got) return;
  if (!got.v) { host.replaceChildren(h('section', null, h('h2', null, S.title), h('p', { class: 'empty' }, S.off))); return; }
  const again = () => { void switchesTab(api, host, onClosed); };
  const codeValue = (r: SwitchRow) => r.key === 'fb_site_link' ? FB_SITE_LINK_LIVE : r.key === 'join_link' ? JOIN_LINK_LIVE : r.in_code;
  host.replaceChildren(h('section', { class: 'switches' }, h('h2', null, S.title), h('p', { class: 'fine' }, S.intro),
    await proWeekCard(api, again), await alertsCard(api),
    ...got.v.rows.map(r => {
      const slot = h('div', null);
      const arrived = h('input', { type: 'checkbox' });
      const name = r.name ?? r.code;
      const change = button(r.on ? S.turnOff : S.turnOn, () => slot.replaceChildren(
        askReason(S.what[r.on ? 'off' : 'on'].replace('{name}', name), why => api.switchSet(r.key, !r.on, why, arrived.checked, !r.on && r.once ? TYPE_ON : ''), again, '', api, !r.on && r.once ? { word: TYPE_ON, note: r.once } : undefined)), r.on ? '' : 'primary');
      const cv = codeValue(r);
      return h('article', { class: 'switch ' + (r.on ? 'on' : 'off') },
        h('h3', null, h('span', { class: 'state' }, S.state[r.on ? 'on' : 'off']), ' ', name, r.name ? codeTag(r.code) : ''),
        h('p', null, r.does), r.once ? h('p', { class: 'fine' }, S.once.replace('{what}', r.once)) : '',
        h('p', { class: 'fine' }, S[r.read].replace('{where}', r.where)),
        cv === null ? '' : h('p', { class: 'fine' }, (r.read === 'run' ? S.codeLid : S.codeSays).replace('{v}', cv ? S.state.on : S.state.off)),
        h('h4', null, S.check),
        h('ul', { class: 'check' }, ...r.check.map(l => h('li', { class: l.ok ? 'pass' : 'fail' }, h('b', null, l.ok ? S.pass : S.fail), ' ' + l.what + (l.note ? ': ' + l.note : '')))),
        r.key === 'fb_site_link' && !r.on ? h('label', { class: 'check' }, arrived, h('span', null, S.arrived)) : '',
        h('p', { class: 'fine' }, r.changed_at ? S.changed.replace('{at}', stamp(r.changed_at)).replace('{by}', r.changed_by ?? '') : S.never),
        change, slot);
    })));
}

/** OPS-ALERTS-1: one switch a kind. On and off at once, no reason asked: they reach nobody but him. */
async function alertsCard(api: ConsoleApi): Promise<HTMLElement | string> {
  const W = C.alerts, box = h('article', { class: 'switch on alerts' });
  const draw = (a: Alerts | null, said = '') => box.replaceChildren(...(!a ? [h('h3', null, W.title), h('p', { class: 'empty' }, W.none)] : [
    h('h3', null, W.title), h('p', null, W.does), h('p', { class: 'fine' }, W.today.replace('{n}', String(a.today))), h('p', { class: 'said', role: 'status' }, said),
    ...[{ kind: 'clock', on: a.by_clock, last: null }, ...a.rows].map(r => {
      const act = async (b: HTMLButtonElement, run: () => Promise<[Alerts | null, string]>) => { b.disabled = true; try { const [next, s] = await run(); draw(next, s); } catch (e) { draw(a, e instanceof Refused ? e.message : W.again); } };
      const turn = button(r.on ? W.off : W.on, () => void act(turn, async () => [await api.alertSet(r.kind, !r.on), ''])), test = button(W.test, () => { test.textContent = W.sending; void act(test, async () => { const t = await api.alertTest(r.kind); return [a, (W.kind[r.kind] ?? r.kind) + ': ' + (t.sent ? W.sent : t.why)]; }); });
      if (r.kind === 'clock') return h('div', { class: 'alert-row' }, h('p', null, h('b', null, C.switches.state[r.on ? 'on' : 'off']), ' ' + W.byClock), h('p', { class: 'fine' }, W.clock), h('div', { class: 'row' }, turn));
      return h('div', { class: 'alert-row' }, h('p', null, h('b', null, C.switches.state[r.on ? 'on' : 'off']), ' ' + (W.kind[r.kind] ?? r.kind) + ' ', h('span', { class: 'fine' }, r.last ? W.last.replace('{at}', stamp(r.last)) : W.never)), h('div', { class: 'row' }, turn, test));
    })]));
  try { draw(await api.alerts()); } catch { return ''; }
  return box;
}

/** PRO-WEEK-1: the offer card on SWITCHES. Open (7 days, closes 11:59 PM ET) or close early, each with a reason; logged by the server. */
async function proWeekCard(api: ConsoleApi, again: () => void): Promise<HTMLElement | string> {
  const W = C.proWeek;
  let c; try { c = await api.proWeek(); } catch { return ''; }
  if (!c) return h('article', { class: 'switch off' }, h('h3', null, W.title), h('p', { class: 'empty' }, W.off));
  const w = c.window, slot = h('div', null);
  const change = button(w.open ? W.close : W.open, () => slot.replaceChildren(askReason(W.what[w.open ? 'off' : 'on'], why => api.proWeekSet(!w.open, why, w.open ? '' : TYPE_OPEN), again, '', undefined, w.open ? undefined : { word: TYPE_OPEN, note: W.once })), w.open ? '' : 'primary');
  // CONSOLE-2 part B: the site and the join page read the offer when they are built, so each owes one publish after it closes.
  const pub = w.ends_at ? await api.today().then(t => t?.publishes?.good ?? null, () => null) : null;
  const owed = (k: 'site' | 'join') => { const at = pub?.[k]?.at; return Date.now() < Date.parse(w.ends_at!) ? W.owedWait : !pub ? W.owedUnknown : at && Date.parse(at) > Date.parse(w.ends_at!) ? W.owedDone.replace('{at}', stamp(at)) : W.owedNow; };
  return h('article', { class: 'switch ' + (w.open ? 'on' : 'off') },
    h('h3', null, h('span', { class: 'state' }, C.switches.state[w.open ? 'on' : 'off']), ' ', W.title),
    h('p', null, W.does),
    h('p', null, h('b', null, w.starts_at && w.ends_at ? (w.open ? W.window : W.closedSince).replace('{from}', stamp(w.starts_at)).replace('{to}', stamp(w.ends_at)) : W.never)),
    w.ends_at ? h('div', null, h('p', { class: 'fine' }, W.owedTitle + ':'), h('ul', { class: 'check' }, ...(['site', 'join'] as const).map(k => h('li', { class: owed(k) === W.owedNow ? 'fail' : '' }, h('b', null, owed(k)), ' ' + W.owed[k])))) : '',
    h('p', { class: 'fine' }, W.reads), change, slot);
}

const TABS: Record<string, (api: ConsoleApi, host: HTMLElement, onClosed: () => void, nav: Nav, arg?: NavArg) => Promise<void>> = { today: todayTab, requests: requestsTab, import: importTab, switches: switchesTab, pro: proTab, members: membersTab, counts: growthTab, visits: visitsTab, reels: reelsTab, roster: rosterTab, list: listTab, log: (a, b, c) => logTab(a, b, c), payments: paymentsTab, howto: howtoTab };
/** CONSOLE-3: the five places. Line pictures drawn here: the page may load no picture file but its own mark. */
const ICON: Record<Area, string> = {
  today: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  members: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-3.3 3.6-5 8-5s8 1.7 8 5',
  results: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  growth: 'M4 19h16M6 15l4-4 3 3 5-6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
};
const icon = (a: Area): SVGElement => {
  const NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'), d = document.createElementNS(NS, 'path');
  v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('aria-hidden', 'true'); d.setAttribute('d', ICON[a]); v.append(d); return v;
};

/**
 * CONSOLE-3: five areas in a bar at the bottom of a phone and a rail on the left from 820 px; an area's sections in one short row.
 * Layout only: each section runs what its tab ran (TABS), and the second step, the fresh code and every server check are untouched.
 */
function shell(api: ConsoleApi, account: string, onSignOut: (everywhere: boolean) => void, onClosed: () => void): void {
  let body = h('main', null), at: Section = 'today', unread = 0;
  const areas = Object.keys(AREAS) as Area[];
  const title = h('h1', null, C.areas.today), seg = h('div', { class: 'seg', role: 'tablist' });
  const badge = (n: number) => (n ? h('span', { class: 'count' }, String(n)) : '');
  const q = h('input', { type: 'search', 'aria-label': C.seek.label, placeholder: C.seek.hint, autocomplete: 'off' });
  const seek = h('form', { class: 'seek', role: 'search' }, q, h('button', { type: 'submit' }, C.seek.go));
  seek.addEventListener('submit', ev => { ev.preventDefault(); const said = q.value.trim(); if (!said) return; q.value = ''; go('members', { q: said }); });
  const place = areas.map(a => { const b = button('', () => go(AREAS[a][0])); return b; });
  const paint = () => {
    const a = areaOf(at), parts = AREAS[a] as readonly Section[];
    place.forEach((b, i) => {
      b.replaceChildren(icon(areas[i]), h('span', null, C.areas[areas[i]]), areas[i] === 'members' ? badge(unread) : '');
      if (areas[i] === a) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    title.textContent = C.areas[a];
    seek.hidden = at === 'members';   // the member list has the same box, with its filters
    seg.hidden = parts.length < 2;
    seg.replaceChildren(...parts.map(k => { const b = button('', () => go(k)); b.replaceChildren(C.sections[k], k === 'requests' ? badge(unread) : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === at)); return b; }));
  };
  const go = (k: string, arg?: NavArg) => {
    at = k as Section; paint();
    // A fresh panel each time, so a slow answer for one section can never land in another.
    shelf.clear();   // leaving a section lets its waiting files go
    const next = h('main', null); body.replaceWith(next); body = next;
    window.scrollTo(0, 0);
    if (at === 'session') next.replaceChildren(session()); else void TABS[at](api, next, onClosed, nav, arg);
  };
  const nav: Nav = { go, unread: n => { unread = n; paint(); } };
  // CONSOLE-2 part B: who is signed in, and when the second step is asked again. Read from the token on this device; no call to the server.
  const left = h('span', { class: 'left' });
  const tick = () => { const ms = (api.codeUntil() ?? 0) - Date.now(), m = Math.floor(ms / 60000);
    left.textContent = api.codeUntil() === null ? '' : m < 1 ? C.gate.codeSoon : C.gate.codeIn.replace('{t}', C.gate.hm.replace('{h}', String(Math.floor(m / 60))).replace('{m}', String(m % 60))); };
  tick(); const timer = setInterval(() => { if (left.isConnected) tick(); else clearInterval(timer); }, 30_000);
  show(h('div', { class: 'opbar' }, h('b', null, C.gate.asOperator), h('span', { class: 'who' }, account), left), __SAMPLE__ && h('p', { class: 'sample', role: 'note' }, C.sample),
    h('div', { class: 'frame' },
      h('div', { class: 'rail' }, h('p', { class: 'brand' }, C.title), h('nav', { class: 'areas', 'aria-label': C.areasLabel }, ...place)),
      h('div', { class: 'page' }, h('header', null, title, seek), seg, body)));
  /** Settings, Session: the two sign-out buttons that sat in the header, with who is signed in and when the next code is asked. */
  const session = () => h('section', { class: 'session' }, h('h2', null, C.session.title),
    h('dl', { class: 'facts' }, h('dt', null, C.session.who), h('dd', null, account), h('dt', null, C.session.code), h('dd', null, left.textContent || C.session.noCode)),
    h('div', { class: 'row' }, button(C.gate.signOut, () => onSignOut(false)), button(C.gate.signOutAll, () => onSignOut(true))), h('p', { class: 'fine' }, C.session.note));
  paint();
  void todayTab(api, body, onClosed, nav);
}

const closed = () => gate(h('div', { class: 'gate' }, h('h1', null, C.gate.closed), h('p', null, C.gate.closedHelp)));

/** AUTH-ID-1: every screen before the console opens wears the operator band, so it can't be taken for a member screen. */
const gate = (...kids: Kid[]) => show(h('div', { class: 'opband' }, h('img', { alt: '', width: '36', height: '36', src: MARK }), h('b', null, C.gate.brand), h('span', { class: 'optag' }, C.gate.tag)), ...kids);

async function start(): Promise<void> {
  if (__SAMPLE__) { const api = sampleApi(); shell(api, (await api.whoami()).account, () => location.reload(), closed); return; }
  const tapHash = live.takeTokenHashFromAddress();   // 8c: read and cleared before anything else; spent only by the tap
  let ses = live.takeSessionFromAddress() ?? live.loadSession();
  const out = async (everywhere = false) => { await live.signOut(ses, everywhere); ses = null; closed(); };
  /** Only a plain refusal ends the session on this device. A busy server or a dropped line keeps it: signing out would cost an email. */
  const ended = (e: unknown) => e instanceof Refused && (e.status === 401 || e.status === 403);
  /** Says first that he is still signed in, and goes back in by itself when the line or the page comes back. */
  const later = () => {
    const box = h('div', { class: 'gate' }, h('h1', null, C.gate.stillIn), h('p', { role: 'alert' }, C.gate.later), button(C.gate.again, () => { void enter(); }, 'primary')); gate(box);
    const back = () => { if (document.hidden) return; window.removeEventListener('online', back); document.removeEventListener('visibilitychange', back); if (box.isConnected) void enter(); };
    window.addEventListener('online', back); document.addEventListener('visibilitychange', back);
  };
  /** A phone that has just woken the page often drops the first request: asked three times before the page says so. A plain refusal is never asked again. */
  const who = async (tries = 3): Promise<{ account: string }> => { try { return await api.whoami(); } catch (e) { if (tries <= 1 || (e instanceof Refused && e.status > 0 && e.status < 500)) throw e; await new Promise(r => setTimeout(r, 700)); return who(tries - 1); } };
  /** Straight in while the last code is under 24 hours old; else the code. */
  const enter = async (): Promise<void> => {
    try { const w = await who(); shell(api, w.account, all => { void out(all); }, onClosed); } catch (e) {
      if (e instanceof Refused && e.message === 'second_factor_too_old') return codeStep(C.gate.expired);
      if (e instanceof Refused && e.message === 'no_second_factor') return codeStep();
      if (ended(e)) return out();
      later();
    }
  };
  const api = live.liveApi(() => ses, next => { ses = next; });
  if (!ses && !tapHash) {
    const e = field(C.gate.email, { type: 'email', autocomplete: 'username', required: '' });
    const said = h('p', { class: 'said', role: 'status' });
    const f = h('form', { class: 'gate' }, h('h1', null, C.gate.signIn), h('p', null, C.gate.staff), e.el, h('div', { id: BOT_CHECK_ELEMENT_ID }), h('button', { type: 'submit', class: 'primary' }, C.gate.send), said);
    e.i.addEventListener('focus', () => { void loadBotCheck()?.catch(() => undefined); }, { once: true });
    f.addEventListener('submit', async ev => { ev.preventDefault(); said.textContent = C.gate.sending; said.textContent = await live.sendLink(e.i.value) ? C.gate.sent : C.gate.botCheck; });
    gate(f); return;
  }
  // Signed in by email link. No console data is asked for until the authenticator code is accepted.
  const codeStep = async (note = '') => {
    let s0: live.Session;
    try { s0 = await live.fresh(ses!); ses = s0; } catch (e) { if (ended(e)) await out(); else later(); return; }
    let factors: live.Factor[];
    try { factors = await live.listFactors(s0); } catch (e) { if (ended(e)) await out(); else later(); return; }
    let factor = factors.find(x => x.status === 'verified')?.id;
    const extra: Kid[] = [];
    if (!factor) {
      const en = await live.dropUnfinished(s0, factors).then(() => live.enrol(s0)).catch(() => null);
      if (!en) { await out(); return; }
      factor = en.id;
      extra.push(h('p', null, C.gate.enrolHelp), h('img', { alt: '', width: '180', height: '180', src: 'data:image/svg+xml;utf8,' + encodeURIComponent(en.totp.qr_code) }), h('code', null, en.totp.secret));
    }
    const c = field(C.gate.code, { type: 'text', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: '6', autocomplete: 'one-time-code', required: '' });
    const said = h('p', { class: 'said', role: 'status' }, note);
    const f = h('form', { class: 'gate' }, h('h1', null, extra.length ? C.gate.enrol : C.gate.codeTitle), ...extra, h('p', null, C.gate.codeHelp), c.el, h('button', { type: 'submit', class: 'primary' }, C.gate.verify), said);
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      try { ses = await live.verifyCode(s0, factor!, c.i.value); } catch { said.textContent = 'That code was not accepted.'; return; }
      await enter();
    });
    gate(f);
  };
  // A refused call later: an old second factor asks for a new code; anything else closes the page and signs out.
  const onClosed = () => { void who().then(() => undefined, e => (e instanceof Refused && e.message === 'second_factor_too_old' ? codeStep(C.gate.expired) : ended(e) ? out() : later())); };
  // 8c: the tap page, after codeStep exists (the tap leads straight into it).
  if (!ses && tapHash) {
    const said = h('p', { class: 'said', role: 'status' });
    const go = h('button', { type: 'submit', class: 'primary' }, C.gate.tapButton);
    const f = h('form', { class: 'gate' }, h('h1', null, C.gate.tapTitle), go, said);
    f.addEventListener('submit', async ev => {
      ev.preventDefault(); (go as HTMLButtonElement).disabled = true; said.textContent = '';
      try { ses = await live.spendTokenHash(tapHash); }
      catch (e) { (go as HTMLButtonElement).disabled = false; said.textContent = e instanceof Refused && e.status >= 400 && e.status < 500 && e.status !== 429 ? C.gate.tapUsed : C.gate.tapRetry; return; }
      await codeStep();
    });
    gate(f); return;
  }
  await enter();
}
void start();
