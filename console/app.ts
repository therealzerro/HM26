/**
 * OPS-13 — operator console, version 1: the gate and the PRO tab. A plain web page; no framework.
 * It imports nothing from app/, components/ or lib/, and the member build cannot import this folder (metro stops it).
 * Every text goes on the page through textContent: nothing a member typed is ever read as markup.
 */
import { COPY as C } from './copy';
import { Refused, type ConsoleApi, type History, type Overview } from './types';
import { sampleApi } from './sample';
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

/** Every write asks for a reason first, in the page (no browser prompt), and says what it is about to do. */
function askReason(what: string, run: (reason: string) => Promise<unknown>, after: () => void, prefill = ''): HTMLElement {
  const r = field(P.reasonFor.replace('{what}', what), { type: 'text', maxlength: '200', autocomplete: 'off' });
  r.i.value = prefill;
  const said = h('p', { class: 'said', role: 'status' });
  const box = h('form', { class: 'reason' }, r.el);
  const go = h('button', { type: 'submit', class: 'primary' }, P.confirm);
  box.append(h('div', { class: 'row' }, go, button(P.cancel, () => box.remove())), said);
  box.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (r.i.value.trim().length < 3) { said.textContent = P.needReason; return; }
    go.disabled = true;
    try { await run(r.i.value); after(); } catch (e) { said.textContent = e instanceof Refused ? e.message : 'Try again.'; go.disabled = false; }
  });
  // A pre-filled reason (approve): the focus is on Confirm, so one tap accepts it; the text stays editable.
  setTimeout(() => (prefill ? go : r.i).focus(), 0);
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

  const claims = h('section', null, h('h2', null, P.claims), table([P.col.asked, P.col.member, P.col.id, ''],
    o.claims.map(c => [when(c.created_at), c.email, c.account, h('div', { class: 'row' },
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

function shell(api: ConsoleApi, account: string, onSignOut: () => void, onClosed: () => void): void {
  const body = h('main', null);
  const tabs = Object.entries(C.tabs).map(([k, label]) => {
    const b = button(label, () => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t === b)));
      if (k === 'pro') void proTab(api, body, onClosed); else body.replaceChildren(h('p', { class: 'empty' }, C.notBuilt));
    });
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === 'pro'));
    return b;
  });
  show(__SAMPLE__ && h('p', { class: 'sample', role: 'note' }, C.sample),
    h('header', null, h('h1', null, C.title), h('span', { class: 'who' }, account), button(C.gate.signOut, onSignOut)),
    h('nav', { role: 'tablist' }, ...tabs), body);
  void proTab(api, body, onClosed);
}

const closed = () => show(h('div', { class: 'gate' }, h('h1', null, C.gate.closed), h('p', null, C.gate.closedHelp)));

async function start(): Promise<void> {
  if (__SAMPLE__) { const api = sampleApi(); shell(api, (await api.whoami()).account, () => location.reload(), closed); return; }
  let ses = live.takeSessionFromAddress() ?? live.loadSession();
  const out = async () => { await live.signOut(ses); ses = null; closed(); };
  const api = live.liveApi(() => ses);
  if (!ses) {
    const e = field(C.gate.email, { type: 'email', autocomplete: 'username', required: '' });
    const said = h('p', { class: 'said', role: 'status' });
    const f = h('form', { class: 'gate' }, h('h1', null, C.gate.signIn), e.el, h('button', { type: 'submit', class: 'primary' }, C.gate.send), said);
    f.addEventListener('submit', async ev => { ev.preventDefault(); await live.sendLink(e.i.value); said.textContent = C.gate.sent; });
    show(f); return;
  }
  // Signed in by email link. No console data is asked for until the authenticator code is accepted.
  const codeStep = async (note = '') => {
    const s0 = ses!;
    let factors: live.Factor[];
    try { factors = await live.listFactors(s0); } catch { await out(); return; }
    let factor = factors.find(x => x.status === 'verified')?.id;
    const extra: Kid[] = [];
    if (!factor) {
      const en = await live.enrol(s0).catch(() => null);
      if (!en) { await out(); return; }
      factor = en.id;
      extra.push(h('p', null, C.gate.enrolHelp), h('img', { alt: '', width: '180', height: '180', src: 'data:image/svg+xml;utf8,' + encodeURIComponent(en.totp.qr_code) }), h('code', null, en.totp.secret));
    }
    const c = field(C.gate.code, { type: 'text', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: '6', autocomplete: 'one-time-code', required: '' });
    const said = h('p', { class: 'said', role: 'status' }, note);
    const f = h('form', { class: 'gate' }, h('h1', null, extra.length ? C.gate.enrol : C.gate.code), ...extra, h('p', null, C.gate.codeHelp), c.el, h('button', { type: 'submit', class: 'primary' }, C.gate.verify), said);
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      try { ses = await live.verifyCode(s0, factor!, c.i.value); } catch { said.textContent = 'That code was not accepted.'; return; }
      try { const w = await api.whoami(); shell(api, w.account, () => { void out(); }, onClosed); } catch { await out(); }
    });
    show(f);
  };
  // A refused call later: an old second factor asks for a new code; anything else closes the page and signs out.
  const onClosed = () => { void api.whoami().then(() => undefined, e => (e instanceof Refused && e.message === 'second_factor_too_old' ? codeStep(C.gate.expired) : out())); };
  await codeStep();
}
void start();
