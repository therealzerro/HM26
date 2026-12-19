// list-mail — MAIL-2 (Ledger 12/17 9:50 PM ET). THE ONE server function that may send an email, and only list email:
//   from "HitMaster ZK6" <board@news.…>, reply-to the help address, to ONE address at a time that is on the list and has not
//   said stop, with the foot complete (unsubscribe link, email-settings link, postal address, the 18 and over line) and the
//   one-click unsubscribe headers. Sign-in email is not sent here: the sign-in service sends its own.
// NOT DEPLOYED. Deploying it, and applying 2026_12_18_mail2_list_mail.sql first, are the operator's own word.
//
// NO TIMER (OPS-01). A run is started only at the end of an operator's own action:
//   {action:'run', trigger:'allday_post'|'pro_post'|'evening_import'|'sunday_import'}   today (Eastern) only; a missed day is never sent late.
// L1-DELAY-1: 'allday_post' sends nothing at once. The first one of the day sets the time, ten minutes on, or when the board opens to Free (board_opens_at), whichever is later,
//   and the send follows from here, read afresh at that moment. {action:'teaser'} says how it stands; {action:'teaser_link', ticket} is the wait handing itself on.
// OPEN-TIMES-1 section 4, P1: {action:'run', trigger:'workflow'} at the end of Admin's Daily Workflow (the console's arms it itself) begins the second wait of the
//   day: today's three boards, when they open to Pro, to the Pro members who turned it on. Its switch mail_p1 starts off. Who, when and how many: the database.
// Two more, for the console's list area:
//   {action:'status'}            counts, which kinds are on, whether the stored names are present. Never a value.
//   {action:'press_test'|'press_send'|'press_reset', kind:'R1'|'R2', expect:<for press_send: the number the operator confirmed>}   ROSTER-MAIL-1. Never on a trigger:
//                                the operator's console session only, the list mail switch on, a test of it in the last 7 days, and never more than `expect`.
//   {action:'gift_test'} and {action:'gift_send', gift, token, email}   GIFT-PRO-1, email G1. The operator's console session only, both switches on, one gift link to the
//                                one address it was made for. The database holds only hashes, so the console hands over the link it has just made; nothing of it is logged.
//   PRO7-1, T1: the same two triggers (the All-Day caption copied, the Daily Workflow ended) also send the one email of the 7-day offer, the day before a week ends. No timer.
//   {action:'test', kind:'L1'|'F1'|'P1'|'T1'}   one email to the SIGNED-IN OPERATOR'S OWN address. No other address can be named: none is read from the call.
//
// WHO MAY CALL: the operator's console session (email link + authenticator code, checked as console-pro checks it), or the app's
//   Admin with the operator's stored key (X-Admin-Key). The test needs the console session, because the address comes from it.
// GATES ON A RUN, each of them enough to send nothing: the kind's OWN console switch is on (mail_l1, mail_f1; no other kind has one, so none can send);
//   the console switch list_mail is on; today's board is up; the caps in the database (200 a day, two a day to one address) — at the cap the run STOPS and reports.
// Secrets, by NAME only: LIST_MAIL_KEY (the mail provider's key), LIST_POSTAL_ADDRESS (the foot's address), LEAD_LINK_SECRET
//   (signs each person's links), ADMIN_OPS_KEY. No value is ever logged or answered. No address is ever logged or answered.

import { emailTooOld, readClaims, secondFactorRefusal } from '../_shared/consoleGate.ts';
import { GIFT_TEST_TOKEN, GIFT_TOKEN, giftHash } from '../_shared/giftLink.ts';
import { goLink, leadLink, leadToken, rosterToken, settingsLink, MIN_SECRET, TEST_TOKEN } from '../_shared/leadLink.ts';
import { link, sleep, type Tick, type Went } from '../_shared/teaserClock.ts';
import { armP1 } from '../_shared/mailWake.ts';
// Bundled from lib/listMail.ts (npm run build:list-mail): the email builders, the trigger plan and every gate, as tested.
import { compose, composeGift, composeP1, composeT1, composePress, keyReminder, ALERT_KINDS, alertBody, composeAlert, sampleAlert, PRESS_MAILS, planDaily, sendBody, testPerson, DAILY_SWITCH, P1_SWITCH, T1_SWITCH, LIST_KEY_EXPIRES, LIST_SENDER, TEST_KINDS, TRIGGERS } from '../_shared/listMail.gen.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ADMIN_OPS_KEY = Deno.env.get('ADMIN_OPS_KEY') ?? '';
const CONSOLE_ORIGIN = Deno.env.get('CONSOLE_ORIGIN') ?? '';
const LINK_SECRET = Deno.env.get('LEAD_LINK_SECRET') ?? '';
const MAIL_KEY = Deno.env.get('LIST_MAIL_KEY') ?? '';
const POSTAL = (Deno.env.get('LIST_POSTAL_ADDRESS') ?? '').trim();
// The mail provider's one address. No other file under supabase/functions, app, lib, site or join may name a mail service (__tests__/launch1Links.test.ts).
const PROVIDER_SEND = 'https://api.brevo.com/v3/smtp/email';
const LINK_BASE = `${SUPABASE_URL}/functions/v1/lead-unsubscribe`;

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': CONSOLE_ORIGIN && origin === CONSOLE_ORIGIN ? CONSOLE_ORIGIN : '*', Vary: 'Origin',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-admin-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});
const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0; };

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  }).catch(() => null);
  if (!res || !res.ok) return { ok: false, status: res?.status ?? 0 };
  const text = await res.text();
  return { ok: true, data: (text ? JSON.parse(text) : null) as T };
}

/** The one send. true with the provider's id, or false. Neither the address nor the key leaves this function. */
async function send(body: unknown): Promise<{ ok: boolean; id: string }> {
  try {
    const res = await fetch(PROVIDER_SEND, { method: 'POST', headers: { 'api-key': MAIL_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const out = await res.json().catch(() => null) as { messageId?: string; code?: string } | null;
    return res.status === 201 && out?.messageId ? { ok: true, id: String(out.messageId) } : { ok: false, id: `${res.status} ${out?.code ?? ''}`.trim() };
  } catch { return { ok: false, id: 'no answer' }; }
}

const rosterLinks = async (send: number) => { const t = await rosterToken(send, LINK_SECRET); return { unsubscribe: leadLink(LINK_BASE, t), settings: settingsLink(LINK_BASE, t), go: (door: string) => goLink(LINK_BASE, t, door) }; };
interface PressRow { who: string; email: string; name: string | null; stand: string; week: boolean }
/** MAIL-DESIGN-1: today's boards with each number's score and four measures. Null until its migration is applied: board emails then refuse, R1 and R2 go without the tiles. */
const tilesFor = async (day: string) => { const r = await rpc<Record<string, unknown>>('list_mail_tiles', { p_day: day }); return (r.ok ? r.data : null) as never; };
/** The daily emails whose own switch is on. A read that fails is off. */
const dailyOn = async (): Promise<string[]> => {
  const on: string[] = [];
  for (const [id, key] of Object.entries(DAILY_SWITCH)) { const r = await rpc<boolean>('switch_on', { p_key: key }); if (r.ok && r.data === true) on.push(id); }
  return on;
};
const linksFor = async (lead: number | null) => {
  const token = lead === null ? TEST_TOKEN : await leadToken(lead, LINK_SECRET);
  return { unsubscribe: leadLink(LINK_BASE, token), settings: settingsLink(LINK_BASE, token), go: (door: string) => goLink(LINK_BASE, token, door) };
};

/** GIFT-PRO-1: email G1. Every rule is in gift_mail_claim, under the lock of all list mail. Never the token or the address in a log or an answer. */
const GIFT_NO: Record<string, string> = { off: 'The email is off. Turn it on in Settings, Switches. Nothing was sent.', gone: 'This link is not waiting any more, or it is for another address. Nothing was sent.', sent: 'This link was already sent.', stopped: 'This address asked for no email. Copy the link and send it yourself.',
  cap: 'The day\'s 200 emails are used. Nothing was sent.', two: 'This address already has two emails from us today. Nothing was sent.' };
async function giftMail(operator: string, b: Record<string, unknown>, day: string, json: (s: number, p: unknown) => Response): Promise<Response> {
  const self = await rpc<string>('console_list_mail_self', { p_operator: operator });   // refuses anyone but the operator
  if (!self.ok || !self.data) return json(403, { error: 'not the operator' });
  const test = b.action === 'gift_test', token = test ? GIFT_TEST_TOKEN : String(b.token ?? ''), to = test ? self.data : String(b.email ?? '').trim().toLowerCase();
  if (!GIFT_TOKEN.test(token) || (!test && (typeof b.gift !== 'string' || !/^[0-9a-f-]{36}$/.test(b.gift) || to.length > 254))) return json(400, { error: 'bad request' });
  const claim = test ? await rpc<string>('list_mail_claim', { p_lead: null, p_mail: 'G1', p_day: day, p_trigger: 'test' })
    : await rpc<string>('gift_mail_claim', { p_operator: operator, p_gift: b.gift, p_token_hash: await giftHash(token), p_email: to, p_day: day });
  const c = claim.ok ? String(claim.data) : 'try again';
  if (!c.startsWith('ok:')) return json(200, { sent: false, why: GIFT_NO[c] ?? 'Try again. Nothing was sent.' });
  const [, id, days] = c.split(':').map(Number), links = test ? await linksFor(null) : await rosterLinks(id);
  const made = composeGift(test ? 30 : days, token, day, links, POSTAL, await tilesFor(day));
  const out = 'refusal' in made ? { ok: false, id: 'not built' } : await send(sendBody(made.mail, to, links, POSTAL, test ? 'test' : 'press'));
  await rpc('list_mail_done', { p_id: id, p_ok: out.ok, p_provider: out.id });
  console.log(`[list-mail] ${test ? 'test ' : ''}G1: ${out.ok ? 'sent' : 'not sent (' + out.id + ')'}`);
  return json(200, { sent: out.ok, why: out.ok ? '' : 'refusal' in made ? made.refusal : `the mail provider answered ${out.id}`, ...('mail' in made ? { subject: made.mail.subject } : {}) });
}

Deno.serve(async (req: Request) => {
  const headers = { ...cors(req.headers.get('origin')), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return json(500, { error: 'not configured' });

  // A link of the teaser's wait. It names nobody and asks for nothing: the ticket, made by the first copy of the day, opens that day's own send and only when it is due.
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const ready = { key: MAIL_KEY.length > 0, postal: POSTAL.length >= 10, links: LINK_SECRET.length >= MIN_SECRET };
  if (body?.action === 'teaser_link') {
    if (typeof body.ticket !== 'string' || !/^[0-9a-f-]{36}$/.test(body.ticket)) return json(400, { error: 'ticket' });
    waitOn(body.ticket); return json(202, {});
  }

  if (body?.action === 'alert_link') {   // OPS-ALERTS-1: the ticket the database has just made; it names nobody and opens only what waits for the operator
    if (typeof body.ticket !== 'string' || !/^[0-9a-f-]{36}$/.test(body.ticket)) return json(400, { error: 'ticket' });
    after(sendAlerts(body.ticket)); return json(202, {});
  }

  // 1. Who is this? The app's Admin key, or the operator's console session.
  let operator: string | null = null;
  const adminKey = req.headers.get('x-admin-key') ?? '';
  const byKey = ADMIN_OPS_KEY.length >= 16 && adminKey.length > 0 && same(adminKey, ADMIN_OPS_KEY);
  if (!byKey) {
    const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!bearer || bearer === ANON_KEY) return json(401, { error: 'sign in first' });
    const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + bearer } });
    const user = who.ok ? await who.json().catch(() => null) as { id?: string } | null : null;
    if (!user?.id) return json(401, { error: 'sign in first' });
    const claims = readClaims(bearer), now = Math.floor(Date.now() / 1000);
    const refusal = secondFactorRefusal(claims, now);
    if (refusal) return json(401, { error: refusal });
    if (emailTooOld(claims, now)) return json(401, { error: 'sign in first' });
    operator = user.id;
  }

  const day = todayET();

  if (body?.action === 'status') {
    // The counts need the operator (the database checks it); the app's Admin key gets the switches and names only.
    const counts = operator ? await rpc<Record<string, unknown>>('console_list_mail', { p_operator: operator }) : null;
    if (counts && !counts.ok) return json(counts.status === 404 ? 200 : 403, counts.status === 404 ? { off: true, ready, on: { P1: false, L1: false, F1: false } } : { error: 'not the operator' });
    const sw = await rpc<boolean>('switch_on', { p_key: 'list_mail' });
    const daily = await dailyOn(), p1 = await rpc<boolean>('switch_on', { p_key: P1_SWITCH });
    const press = operator ? await rpc<Record<string, unknown>>('console_press_mail', { p_operator: operator }) : null;   // null until its migration is applied
    return json(200, { ...(counts?.ok ? counts.data : {}), press: press?.ok ? press.data : null, ready, on: { P1: p1.ok && p1.data === true, ...Object.fromEntries(Object.keys(DAILY_SWITCH).map(k => [k, daily.includes(k)])) }, switch_on: sw.ok && sw.data === true, sender: LIST_SENDER, key_expires: LIST_KEY_EXPIRES, key_reminder: keyReminder(day), tests: TEST_KINDS });
  }

  if (!ready.key || !ready.postal || !ready.links) return json(503, { error: 'not ready', ready });

  if (body?.action === 'test') {
    if (!operator) return json(401, { error: 'sign in first' });
    if (typeof body.kind !== 'string' || !TEST_KINDS.includes(body.kind)) return json(400, { error: 'kind' });
    // The address is the signed-in operator's own, read from the account. Nothing in the call can name another.
    const self = await rpc<string>('console_list_mail_self', { p_operator: operator });
    if (!self.ok || !self.data) return json(403, { error: 'not the operator' });
    const p1 = body.kind === 'P1', t1 = body.kind === 'T1', data = t1 ? await rpc<Record<string, unknown> | null>('ops_roster_days', {}) : p1 ? await rpc<Record<string, unknown> | null>('list_mail_p1_data', { p_day: day }) : await rpc<Record<string, unknown>>('list_mail_run_data', { p_day: day });
    if (!data.ok) return json(502, { error: 'try again' });
    const links = await linksFor(null);
    const made = t1 ? composeT1(day, new Date(Date.now() + 86_400_000).toISOString(), (data.data ?? []) as never, links, POSTAL) : p1 ? composeP1(day, data.data as never, links, POSTAL) : compose(testPerson(self.data, body.kind), body.kind, { ...data.data, tiles: await tilesFor(day) }, links, POSTAL);
    if ('refusal' in made) return json(200, { sent: false, why: made.refusal });
    const claim = await rpc<string>('list_mail_claim', { p_lead: null, p_mail: body.kind, p_day: day, p_trigger: 'test' });
    if (!claim.ok || !String(claim.data).startsWith('ok:')) return json(200, { sent: false, why: claim.ok ? (claim.data === 'cap' ? 'the day\'s 200 are used' : String(claim.data)) : 'try again' });
    const out = await send(sendBody(made.mail, self.data, links, POSTAL, 'test'));
    await rpc('list_mail_done', { p_id: Number(String(claim.data).slice(3)), p_ok: out.ok, p_provider: out.id });
    console.log(`[list-mail] test ${body.kind}: ${out.ok ? 'sent' : 'not sent (' + out.id + ')'}`);   // never the address
    return json(200, { sent: out.ok, why: out.ok ? '' : `the mail provider answered ${out.id}`, subject: made.mail.subject });
  }

  // ── OPS-ALERTS-1: his own test, made-up rows, to his own address ──
  if (body?.action === 'alert_test') {
    if (!operator) return json(401, { error: 'sign in first' });
    const kind = String(body.kind ?? ''); if (!(ALERT_KINDS as readonly string[]).includes(kind)) return json(400, { error: 'kind' });
    const t = await rpc<{ id: number; to: string } | null>('ops_alerts_test', { p_operator: operator, p_kind: kind });
    if (!t.ok || !t.data) return json(200, { sent: false, why: 'Not sent: ten tests today already, or the alerts are not set up.' });
    const s = sampleAlert(kind as never, new Date().toISOString()), m = composeAlert(kind as never, s.items, s.digest, { console: CONSOLE_ORIGIN, test: true, keyDays: null });
    const out = m ? await send(alertBody(m, t.data.to, kind as never)) : { ok: false, id: 'not built' };
    await rpc('ops_alerts_done', { p_mail: t.data.id, p_ok: out.ok, p_again: false, p_provider: out.id });
    console.log(`[list-mail] alert test ${kind}: ${out.ok ? 'sent' : 'not sent (' + out.id + ')'}`);
    return json(200, { sent: out.ok, why: out.ok ? '' : `the mail provider answered ${out.id}` });
  }

  // ── GIFT-PRO-1 ──
  if (body?.action === 'gift_test' || body?.action === 'gift_send') return operator ? giftMail(operator, body, day, json) : json(401, { error: 'sign in first' });   // the Admin key may not

  // ── ROSTER-MAIL-1 ──
  if (body?.action === 'press_test' || body?.action === 'press_send' || body?.action === 'press_reset') {
    if (!operator) return json(401, { error: 'sign in first' });   // the Admin key may not start this one
    const kind = String(body.kind ?? '');
    if (!PRESS_MAILS.includes(kind)) return json(400, { error: 'kind' });
    const self = await rpc<string>('console_list_mail_self', { p_operator: operator });   // refuses anyone but the operator
    if (!self.ok || !self.data) return json(403, { error: 'not the operator' });
    if (body.action === 'press_reset') { const r = await rpc('console_press_mail_reset', { p_operator: operator, p_mail: kind }); return r.ok ? json(200, { done: true }) : json(502, { error: 'try again' }); }
    if (body.action === 'press_test') {
      const links = await linksFor(null);
      const win = await rpc<{ open?: boolean }>('pro_week_window', {});
      const made = composePress(kind, { name: null, week: win.ok && win.data?.open === true }, day, links, POSTAL, await tilesFor(day));
      if ('refusal' in made) return json(200, { sent: false, why: made.refusal });
      const claim = await rpc<string>('list_mail_claim', { p_lead: null, p_mail: kind, p_day: day, p_trigger: 'test' });
      if (!claim.ok || !String(claim.data).startsWith('ok:')) return json(200, { sent: false, why: claim.ok ? (claim.data === 'cap' ? 'the day\'s 200 are used' : String(claim.data)) : 'try again' });
      const out = await send(sendBody(made.mail, self.data, links, POSTAL, 'test'));
      await rpc('list_mail_done', { p_id: Number(String(claim.data).slice(3)), p_ok: out.ok, p_provider: out.id });
      console.log(`[list-mail] test ${kind}: ${out.ok ? 'sent' : 'not sent (' + out.id + ')'}`);
      return json(200, { sent: out.ok, why: out.ok ? '' : `the mail provider answered ${out.id}`, subject: made.mail.subject });
    }
    const expect = body.expect;
    if (typeof expect !== 'number' || !Number.isInteger(expect) || expect < 1) return json(400, { error: 'expect' });
    const no = (why: string) => json(200, { sent: 0, failed: 0, stopped: false, why: {}, report: [why] });
    const sw = await rpc<boolean>('switch_on', { p_key: 'list_mail' });
    if (!sw.ok || sw.data !== true) return no('The list mail switch is off. Nothing was sent.');
    const card = await rpc<Record<string, { tested?: boolean }>>('console_press_mail', { p_operator: operator });
    if (!card.ok) return json(502, { error: 'try again' });
    if (card.data?.[kind]?.tested !== true) return no('Send yourself a test first. Nothing was sent.');
    const people = await rpc<PressRow[]>('press_mail_people', { p_mail: kind });
    if (!people.ok) return json(502, { error: 'try again' });
    const go = (people.data ?? []).filter(p => p.stand === 'go').slice(0, expect);   // never more than the number confirmed
    let sent = 0, failed = 0, stopped = false; const why: Record<string, number> = {};
    const note = (w: string) => { why[w] = (why[w] ?? 0) + 1; };
    const began = Date.now(), tiles = await tilesFor(day);
    for (const p of go) {
      if (Date.now() - began > 110_000) { note('out of time: press again for the rest'); continue; }   // nothing is claimed for these
      const claim = await rpc<string>('press_mail_claim', { p_mail: kind, p_who: p.who, p_day: day });
      const c = claim.ok ? String(claim.data) : 'no answer';
      if (c === 'cap') { stopped = true; note('list cap 200 reached'); break; }
      if (!c.startsWith('ok:')) { note(c === 'two' ? 'two emails already today' : c === 'no' ? 'signed in, stopped or at a limit since the list was read' : c); continue; }
      const id = Number(c.slice(3));
      const links = await rosterLinks(id);
      const made = composePress(kind, p, day, links, POSTAL, tiles);
      if ('refusal' in made) { await rpc('list_mail_done', { p_id: id, p_ok: false, p_provider: 'not built' }); failed++; note(made.refusal); continue; }
      const out = await send(sendBody(made.mail, p.email, links, POSTAL, 'press'));
      await rpc('list_mail_done', { p_id: id, p_ok: out.ok, p_provider: out.id });
      if (out.ok) sent++; else { failed++; note(`the mail provider answered ${out.id}`); }
    }
    const report = [`${kind === 'R1' ? 'Roster email' : 'Finish signing in'} ${day}: ${sent} sent, ${failed} failed.`, ...(stopped ? ['STOPPED at the list cap (200 a day). The rest are not sent, and not queued.'] : [])];
    console.log(`[list-mail] ${report.join(' ')}`);   // counts only
    return json(200, { sent, failed, stopped, why, report });
  }

  if (body?.action === 'run' && body.trigger === 'workflow') {   // today's boards were just stored; nothing is sent in this call
    after(sendT1(day));
    const armed = await armP1(SUPABASE_URL, SERVICE_KEY);
    return armed ? json(200, { sent: 0, report: [armed.why === 'off' ? 'The 18 for Pro by email is off.' : armed.why === 'boards' ? 'The three boards are not all stored: no email to Pro is set.' : 'The 18 for Pro goes when the boards open to Pro.'] }) : json(502, { error: 'try again' });
  }
  if (body?.action === 'run') {
    if (typeof body.trigger !== 'string' || !TRIGGERS.includes(body.trigger)) return json(400, { error: 'trigger' });
    // L1-DELAY-1: the All-Day Free caption was copied. The first copy of the day sets the time; nothing is sent in this call, whoever makes it.
    if (body.trigger === 'allday_post') {
      after(sendT1(day));   // PRO7-1: it holds no board, so it does not wait for one
      const armed = await rpc<{ ticket: string | null; teaser: Teaser | null }>('list_mail_teaser_arm', {});
      if (!armed.ok || !armed.data?.teaser) return json(502, { error: 'try again' });
      if (armed.data.ticket) waitOn(armed.data.ticket); else await takeUp();
      return json(200, { sent: 0, failed: 0, stopped: false, why: {}, report: [teaserWord(armed.data.teaser)], teaser: armed.data.teaser });
    }
    const out = await runDaily(body.trigger, typeof body.day === 'string' ? body.day : day);
    if (!out) return json(502, { error: 'try again' });
    const { off: _off, ...said } = out; return json(200, said);
  }
  if (body?.action === 'teaser') {   // how today's teaser stands. A wait that went quiet is taken up again.
    await takeUp();
    const now = await rpc<Teaser | null>('list_mail_teaser_view', {});
    return now.ok ? json(200, { teaser: now.data }) : json(now.status === 404 ? 200 : 502, now.status === 404 ? { teaser: null, off: true } : { error: 'try again' });
  }

  return json(400, { error: 'action' });
});

/** OPS-ALERTS-1. The database decides what, to whom and how many; this builds each email and sends it. The log holds the kind and how it went, nothing else. */
async function sendAlerts(ticket: string): Promise<void> {
  if (!MAIL_KEY) return;
  let waited = 0;
  for (let i = 0; i < 40; i++) {
    const n = await rpc<{ do: string; seconds?: number; id?: number; to?: string; kind?: string; items?: unknown[]; digest?: unknown }>('ops_alerts_next', { p_ticket: ticket });
    if (!n.ok || !n.data || n.data.do === 'stop') return;
    if (n.data.do === 'wait') { const s = Math.min(100, n.data.seconds ?? 100); if (waited + s > 110) return; waited += s; await sleep(s * 1000); continue; }
    const m = composeAlert(n.data.kind as never, (n.data.items ?? []) as never, (n.data.digest ?? null) as never, { console: CONSOLE_ORIGIN, keyDays: keyReminder(todayET())?.days ?? null });
    const out = m ? await send(alertBody(m, n.data.to!, n.data.kind as never)) : { ok: false, id: 'not built' };
    await rpc('ops_alerts_done', { p_mail: n.data.id, p_ok: out.ok, p_again: /^\d{3}/.test(out.id), p_provider: out.id });   // an answer that is a refusal: once more. No answer: it may have arrived
    console.log(`[list-mail] alert ${n.data.kind}: ${out.ok ? 'sent' : 'not sent (' + out.id + ')'}`);
  }
}
interface Teaser { state: 'waiting' | 'sending' | 'sent' | 'none' | 'failed'; due_at: string; sent_at: string | null; again: boolean; partly: boolean; why: string | null }
const teaserWord = (t: Teaser) => (t.state === 'waiting' ? `Teaser email goes at ${new Date(t.due_at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET.` : `Teaser email: ${t.state}.`);
/** Work that goes on after the answer. */
const after = (p: Promise<unknown>) => { const q = p.catch(() => undefined); (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(q); };
const takeUp = async () => { const lost = await rpc<string | null>('list_mail_teaser_lost', {}); if (lost.ok && lost.data) waitOn(lost.data); };
const own = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };
/** One link of the wait (_shared/teaserClock.ts). The log says how it stands, with no address and no count. */
function waitOn(ticket: string): void {
  after(link({
    tick: async () => { const t = await rpc<Tick>('list_mail_teaser_tick', { p_ticket: ticket }); return t.ok ? t.data : null; },
    send: (day, mail) => (mail === 'P1' ? sendP1(day) : sendTeaser(day)),
    end: async w => { const e = await rpc<boolean>('list_mail_teaser_end', { p_ticket: ticket, p_result: w.result, p_some: w.some, p_again: w.again, p_why: w.why }); return e.ok ? e.data : null; },
    next: async () => (await fetch(`${SUPABASE_URL}/functions/v1/list-mail`, { method: 'POST', headers: own, body: JSON.stringify({ action: 'teaser_link', ticket }), signal: AbortSignal.timeout(15000) })).status === 202,
    sleep,
  }).then(how => { if (how !== 'handed') console.log(`[list-mail] teaser: ${how}`); }));
}
/** The send itself. The switches, the list and the caps are read now, not when the caption was copied. */
async function sendTeaser(day: string): Promise<Went> {
  if (!MAIL_KEY || POSTAL.length < 10 || LINK_SECRET.length < MIN_SECRET) return { result: 'failed', some: false, again: false, why: 'not ready' };
  const r = await runDaily('allday_post', day, true);
  const w: Went = !r ? { result: 'failed', some: false, again: true, why: 'not read' }                      // nothing was sent yet
    : r.off ? { result: 'none', some: false, again: false, why: 'off' }
    : r.more ? { result: 'more', some: r.sent > 0, again: false, why: '' }
    : r.unsure ? { result: 'failed', some: r.sent > 0, again: false, why: 'no answer' }                     // it may have gone: never sent again
    : r.failed ? { result: 'failed', some: r.sent > 0, again: true, why: 'refused' }
    : r.sent ? { result: 'sent', some: true, again: false, why: '' } : { result: 'none', some: false, again: false, why: r.stopped ? 'cap' : 'nobody' };
  console.log(`[list-mail] teaser ${day}: ${w.result}${w.why ? ` (${w.why})` : ''}`);
  return w;
}

/**
 * P1. The boards come from the database only when all three are open to Pro; each member is asked for again at the moment of sending. Nobody is sent it twice:
 * an answer that did not come keeps its place taken. A clear refusal frees it, and the one more try picks up only those.
 */
async function sendP1(day: string): Promise<Went> {
  const went = (w: Went): Went => { console.log(`[list-mail] P1 ${day}: ${w.result}${w.why ? ` (${w.why})` : ''}`); return w; };   // never a count, never an address
  if (!MAIL_KEY || POSTAL.length < 10 || LINK_SECRET.length < MIN_SECRET) return went({ result: 'failed', some: false, again: false, why: 'not ready' });
  for (const key of ['list_mail', P1_SWITCH]) {
    const sw = await rpc<boolean>('switch_on', { p_key: key });
    if (!sw.ok) return went({ result: 'failed', some: false, again: true, why: 'not read' });
    if (sw.data !== true) return went({ result: 'none', some: false, again: false, why: 'off' });
  }
  const tiles = await rpc<Record<string, unknown> | null>('list_mail_p1_data', { p_day: day }), people = await rpc<{ who: string; email: string }[]>('list_mail_p1_people', { p_day: day });
  if (!tiles.ok || !people.ok || !tiles.data) return went({ result: 'failed', some: false, again: true, why: 'not read' });
  let sent = 0, failed = 0, unsure = 0; const began = Date.now();
  for (const p of people.data ?? []) {
    if (Date.now() - began > 60_000) return went({ result: 'more', some: sent > 0, again: false, why: '' });   // a new call goes on with the rest
    const claim = await rpc<string>('list_mail_p1_claim', { p_who: p.who, p_day: day }), c = claim.ok ? String(claim.data) : '';
    if (c === 'cap') return went({ result: sent ? 'failed' : 'none', some: sent > 0, again: false, why: 'cap' });
    if (c === 'off') return went({ result: 'none', some: sent > 0, again: false, why: 'off' });
    if (!claim.ok) { failed++; continue; }
    if (!c.startsWith('ok:')) continue;   // turned off, not Pro any more, or two emails already: since the list was read
    const id = Number(c.slice(3)), links = await rosterLinks(id), made = composeP1(day, tiles.data as never, links, POSTAL);
    if ('refusal' in made) { await rpc('list_mail_done', { p_id: id, p_ok: false, p_provider: 'not built' }); return went({ result: 'failed', some: sent > 0, again: false, why: 'not built' }); }
    const out = await send(sendBody(made.mail, p.email, links, POSTAL, 'workflow'));
    if (!out.ok && !/^4\d\d\b/.test(out.id)) { unsure++; continue; }
    await rpc('list_mail_done', { p_id: id, p_ok: out.ok, p_provider: out.id });
    if (out.ok) sent++; else failed++;
  }
  return went(failed ? { result: 'failed', some: sent > 0, again: !unsure, why: 'refused' } : unsure ? { result: 'failed', some: sent > 0, again: false, why: 'no answer' }
    : sent ? { result: 'sent', some: true, again: false, why: '' } : { result: 'none', some: false, again: false, why: 'nobody' });
}

/**
 * T1 (PRO7-1). Who and whether is the database's: the day before the week ends, once ever, both switches, the stop list, the 200 a day, two a day, not before 8 AM ET.
 * An answer that did not come keeps its place taken, so nobody can be sent it twice. The log never holds a count or an address.
 */
async function sendT1(day: string): Promise<string> {
  const went = (w: string) => { if (w !== 'off' && w !== 'nobody') console.log(`[list-mail] T1 ${day}: ${w}`); return w; };
  if (!MAIL_KEY || POSTAL.length < 10 || LINK_SECRET.length < MIN_SECRET) return went('not ready');
  for (const key of ['list_mail', T1_SWITCH]) { const sw = await rpc<boolean>('switch_on', { p_key: key }); if (!sw.ok || sw.data !== true) return went('off'); }
  const people = await rpc<{ who: string; email: string; ends_at: string }[]>('list_mail_t1_people', { p_day: day }), joined = await rpc<unknown[]>('ops_roster_days', {});
  if (!people.ok || !joined.ok) return went('not read');
  if (!people.data?.length) return went('nobody');
  const began = Date.now(); let bad = '';
  for (const p of people.data) {
    if (Date.now() - began > 60_000) return went('the rest at the next press');
    const claim = await rpc<string>('list_mail_t1_claim', { p_who: p.who, p_day: day }), c = claim.ok ? String(claim.data) : '';
    if (c === 'off' || c === 'early' || c === 'cap') return went(c);
    if (!c.startsWith('ok:')) continue;   // paying by now, stopped, two emails already, or sent
    const id = Number(c.slice(3)), links = await rosterLinks(id), made = composeT1(day, p.ends_at, (joined.data ?? []) as never, links, POSTAL);
    if ('refusal' in made) { await rpc('list_mail_done', { p_id: id, p_ok: false, p_provider: 'not built' }); return went('not built'); }
    const out = await send(sendBody(made.mail, p.email, links, POSTAL, 'workflow'));
    if (!out.ok && !/^4\d\d\b/.test(out.id)) { bad = 'no answer'; continue; }
    await rpc('list_mail_done', { p_id: id, p_ok: out.ok, p_provider: out.id });
    if (!out.ok) bad = 'refused';
  }
  return went(bad || 'sent');
}

interface Ran { sent: number; failed?: number; stopped: boolean; why?: Record<string, number>; report: string[]; off?: boolean; more?: boolean; unsure?: number }
/** One trigger's emails. Null = the day's data or a switch could not be read; nothing was sent. `timed` = the teaser: its log line and its retry rules are its own. */
export async function runDaily(trigger: string, asked: string, timed = false): Promise<Ran | null> {
    const sw = await rpc<boolean>('switch_on', { p_key: 'list_mail' });
    if (timed && !sw.ok) return null;
    if (!sw.ok || sw.data !== true) return { sent: 0, stopped: false, off: true, report: ['The list mail switch is off. Nothing was sent.'] };
    if (timed && !(await rpc<boolean>('switch_on', { p_key: DAILY_SWITCH.L1 })).ok) return null;   // a switch that cannot be read sends nothing, and is not called off
    const daily = await dailyOn();
    if (!daily.length) return { sent: 0, stopped: false, off: true, report: ['Both daily emails are off. Nothing was sent.'] };
    const data = await rpc<Record<string, unknown>>('list_mail_run_data', { p_day: asked });
    if (!data.ok) return null;
    data.data.tiles = await tilesFor(asked);
    const plan = planDaily(trigger, asked, data.data, daily);
    if (plan.stopped) return { sent: 0, failed: 0, stopped: false, why: {}, report: plan.report };   // not today, or the Sunday mail on another day
    let sent = 0, failed = 0, stopped = false, unsure = 0;   // the cap: the database decides, under a lock
    const began = Date.now(), why: Record<string, number> = { ...plan.why };
    const note = (w: string) => { why[w] = (why[w] ?? 0) + 1; };
    for (const s of plan.sends) {
      if (timed && Date.now() - began > 60_000) return { sent, failed, stopped, why, report: [], more: true };   // a new call goes on with the rest; nobody is claimed for it yet
      // Past the cap nothing more is built or sent today; each one left is put on record as refused, so the console can count them.
      if (stopped) { await rpc('list_mail_claim', { p_lead: s.person.lead, p_mail: s.id, p_day: asked, p_trigger: trigger }); note('list cap 200 reached'); continue; }
      const links = await linksFor(s.person.lead);
      const made = compose(s.person, s.id, data.data, links, POSTAL);
      if ('refusal' in made) { note(made.refusal); continue; }
      const claim = await rpc<string>('list_mail_claim', { p_lead: s.person.lead, p_mail: s.id, p_day: asked, p_trigger: trigger });
      const c = claim.ok ? String(claim.data) : 'no answer';
      if (c === 'cap') { stopped = true; note('list cap 200 reached'); continue; }   // STOP: nothing more today, nothing queued
      if (!c.startsWith('ok:')) { note(c === 'two' ? 'two emails already today' : c === 'dup' ? 'this email already sent today' : c === 'stopped' ? 'email settings: stop' : c); continue; }
      const out = await send(sendBody(made.mail, s.person.email, links, POSTAL, trigger));
      // No clear answer: it may be on its way. The teaser keeps the place taken, so the one more try can never send it a second time.
      if (timed && !out.ok && !/^4\d\d\b/.test(out.id)) { unsure++; note(`the mail provider answered ${out.id}`); continue; }
      await rpc('list_mail_done', { p_id: Number(c.slice(3)), p_ok: out.ok, p_provider: out.id });
      if (out.ok) sent++; else { failed++; note(`the mail provider answered ${out.id}`); }
    }
    const report = [...plan.report, `${trigger} ${asked}: ${sent} sent, ${failed} failed.`, ...(stopped ? ['STOPPED at the list cap (200 a day). The rest are not sent, and not queued to tomorrow.'] : [])];
    if (!timed) console.log(`[list-mail] ${report.join(' ')}`);   // counts only
    return { sent, failed, stopped, why, report, ...(unsure ? { unsure } : {}) };
}
