/**
 * OPS-13 — sample data for building the console before anything is deployed. Invented accounts on example.com only.
 * It keeps the same rules the database functions keep (a reason of 3 characters or more; days 1 to 366), so the
 * screens can be exercised. It is compiled into the SAMPLE build only (console/build.ts --sample).
 */
import { COPY } from './copy';
import { urlRefusal, wordsRefusal, WHERE_PLAY_COPY } from '../constants/wherePlay';
import { MAIL_NAMES } from '../supabase/functions/_shared/switches';
import { SWITCHES, TYPE_ON, TYPE_OPEN } from '../supabase/functions/_shared/switches';   // sample only: the real text of each switch
import { Refused, WHO, type Gift, type RosterPerson, type WherePlayRow, type ActiveRow, type AdjustWhat, type Claim, type ConsoleApi, type Count, type HistoryRow, type LogRow, type MemberPage, type MemberRow, type OrderRow, type MiddayWhy, type Teaser, type WorkflowRun, type PeopleFilter, type Person, type ProKind, type Reel, type ReelRun, type SupportMessage } from './types';

const day = 86_400_000;
const iso = (offsetDays: number, now: number) => new Date(now + offsetDays * day).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const member = (n: number) => ({ email: `member${n}@example.com`, account: (0xA1000000 + n * 7919).toString(16).toUpperCase().slice(0, 8) });

/** A plain grey 4:5 square with a word: no real brief is in the sample build. */
const BRIEF_PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="100%" height="100%" fill="#2a3142"/><text x="50%" y="50%" fill="#9aa3b5" font-size="90" text-anchor="middle" font-family="sans-serif">SAMPLE BRIEF</text></svg>');
export function sampleApi(now: number = Date.now()): ConsoleApi & { writes: { action: string; target: string; reason: string }[] } {
  const claims: Claim[] = [3, 8].map((n, i) => ({ id: id(100 + n), created_at: iso(-1 - i, now), ...member(n), name: i ? 'Sample Person' : 'Someone Else', row: i ? 'name' as const : 'none' as const }));
  const rows: (HistoryRow & { user: number })[] = [
    { user: 1, id: id(1), source: 'facebook', status: 'active', starts_at: iso(-40, now), expires_at: null, created_at: iso(-40, now), created_by: 'roster', note: null },
    { user: 2, id: id(2), source: 'facebook', status: 'active', starts_at: iso(-12, now), expires_at: null, created_at: iso(-12, now), created_by: 'roster', note: null },
    { user: 4, id: id(3), source: 'admin', status: 'active', starts_at: iso(-3, now), expires_at: iso(27, now), created_at: iso(-3, now), created_by: 'console:SAMPLE00', note: 'support: missed week' },
    { user: 4, id: id(4), source: 'admin', status: 'revoked', starts_at: iso(-60, now), expires_at: iso(-30, now), created_at: iso(-60, now), created_by: 'console:SAMPLE00', note: 'trial | revoked by console:SAMPLE00: asked to stop' },
    { user: 5, id: id(5), source: 'pass', status: 'active', starts_at: iso(-10, now), expires_at: iso(20, now), created_at: iso(-10, now), created_by: 'order', note: null },
  ];
  const writes: { action: string; target: string; reason: string }[] = [];
  const live = (r: HistoryRow) => r.status === 'active' && (r.expires_at === null || Date.parse(r.expires_at) > now);
  const need = (reason: string) => { if (reason.trim().length < 3) throw new Refused('A reason is required.', 422); };
  const find = (q: string) => [1, 2, 3, 4, 5, 8].find(n => { const m = member(n); return m.email === q.trim().toLowerCase() || m.account === q.trim().toUpperCase(); });
  let next = 50;
  // Every write leaves one row, as in the database.
  const full: LogRow[] = [];
  const write = (action: string, target: string, reason: string, account: string | null, meta: Record<string, unknown> = {}) => {
    writes.push({ action, target, reason: reason.trim() });
    full.push({ id: full.length + 1, at: new Date(now).toISOString(), by: 'SAMPLE00', action, account, reason: reason.trim(), meta });
  };
  for (let i = 0; i < 53; i++) full.push({ id: i + 1, at: iso(-60 + i, now), by: 'SAMPLE00', action: ['claim_approved', 'pro_granted', 'pro_ended'][i % 3], account: member(1 + (i % 5)).account, reason: ['Facebook subscription confirmed', 'support: missed week', 'asked to stop'][i % 3], meta: {} });
  const STATES = ['FL', 'TX', 'NY', 'GA', 'PA', null], TAGS = ['fb_group', 'fb_page', 'email', null];
  const everyone = (): MemberRow[] => Array.from({ length: 64 }, (_, i) => i + 1).map(n => ({ ...member(n), joined: iso(-n * 0.9, now), seen: n % 6 === 0 ? iso(-20 - n, now) : iso(-(n % 9), now), stream: STATES[n % 6], tag: TAGS[n % 4], pro: rows.some(x => x.user === n && live(x)) }));
  const gone = new Set<string>(), shut = new Set<string>(), tests = new Set<string>([member(60).account]);
  const folk = (): Person[] => everyone().map((m, i) => ({ email: m.email, account: m.account, source: m.pro ? (rows.find(r => r.user === i + 1)?.source ?? 'facebook') : i % 7 === 5 ? 'trial' : null, created: m.joined,
    last_sign_in: i % 8 === 6 ? null : m.seen, never: i % 8 === 6, blocked: shut.has(m.account), state: i % 8 === 6 ? null : m.stream, tag: m.tag }));
  const count = (xs: (string | null)[], none: string): Count[] => [...xs.reduce((m, x) => m.set(x ?? none, (m.get(x ?? none) ?? 0) + 1), new Map<string, number>())].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
  const byDay = (xs: string[]) => count(xs.filter(x => Date.parse(x) > now - 30 * day).map(x => new Date(x).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })), '').sort((a, b) => b.key.localeCompare(a.key));
  // Invented passes, so the screen can be exercised. The real catalog is empty.
  const passes = [{ id: 'sample-30', days: 30, cents: 1000, currency: 'USD' }, { id: 'sample-90', days: 90, cents: 2500, currency: 'USD' }];
  const orders: OrderRow[] = (['underpaid', 'late', 'paid', 'pending', 'expired'] as const).map((state, i) => { const p = passes[i % 2]; return { id: id(200 + i), ...member(i + 1), pass: p.id, days: p.days, cents: p.cents, currency: p.currency, state, provider: 'test', created_at: iso(-i - 1, now), paid_at: state === 'paid' ? iso(-2, now) : null, internal: false }; });
  const grantPass = (o: OrderRow) => { const n = find(o.account); if (n !== undefined) rows.push({ user: n, id: id(next++), source: 'pass', status: 'active', starts_at: iso(0, now), expires_at: iso(o.days, now), created_at: iso(0, now), created_by: 'console:SAMPLE00', note: 'pass ' + o.pass }); };
  // Invented roster counts. Nothing here is the real roster.
  let key: { key: string; at: string } | null = null, uploaded: string | null = null, listed = 8;
  // LAUNCH-1 7b: off and empty, as the migration leaves it. The same rules as console-pro and the database.
  let where: WherePlayRow = { url: null, words: WHERE_PLAY_COPY.wordsDefault, on: false, paid: false, changed_at: null, changed_by: null };
  const switchesOn = new Set<string>();   // OPS-15 C
  const alertsOff = new Set<string>(), alertRows = () => ({ rows: Object.keys(COPY.alerts.kind).map((kind, i) => ({ kind, on: !alertsOff.has(kind), last: i < 2 ? new Date(now).toISOString() : null })), today: 4, by_clock: !alertsOff.has('clock') });   // OPS-ALERTS-1
  const TYPO = 'sample.typo@gmial.com';   // invented: the one mistyped address, so the screen can point at it
  // CONSOLE-REELS-1: invented reels; the caption words are placeholders and there is no film.
  const heavy = typeof location !== 'undefined' && new URLSearchParams(location.search).has('heavy');   // ?heavy: results & record past the split line
  const reels: Reel[] = (['allday_free', 'allday_pro', 'midday_free', 'midday_pro', 'verify', 'record_public', 'evening_free', 'evening_pro', 'allday_public', 'verify_public'] as const).map((kind, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, kind,
    places: kind === 'record_public' ? [{ room: 'free_group', text: `Sample caption for ${kind}.\n\nSecond line.` }, { room: 'youtube', title: 'Sample title', text: 'Sample YouTube words.' }, { room: 'instagram', text: 'Sample Instagram words.' }] : null,
    date: iso(kind.startsWith('verify') ? -1 : 0, now).slice(0, 10), seconds: 39.2, status: i < 2 ? 'posted' as const : 'ready' as const, posted_at: i < 2 ? iso(-0.1, now) : null, target: i < 2 ? 'sample' : null,
    caption: `Sample caption for ${kind}.\n\nSecond line.`, caption_pro: kind === 'verify' ? 'Sample Pro caption.' : null, video: kind === 'verify_public' ? null : `${kind}/sample.mp4`, bytes: (kind === 'verify' ? 13 : kind === 'record_public' && heavy ? 30 : 6) * 1_048_576 }));
  let run: ReelRun['run'] = null, midRun: ReelRun['run'] = null;
  let flow: WorkflowRun | null = null, looks = 0, runLooks = 0;
  const word = (k: string) => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(k)), at = word('midday');
  if (at === 'made') reels.unshift({ ...reels[0], id: '00000000-0000-4000-8000-0000000000aa', kind: 'verify_midday', status: 'ready', posted_at: null, target: null, caption: 'Sample Page caption.', caption_pro: null, places: [{ room: 'public_page', text: 'Sample Page caption.' }, { room: 'free_group', text: 'Sample Free group caption.' }] });
  // ?teaser=waiting|sent|partly|again|failed|off|nobody|cap: how the day's teaser email stands.
  const tw = word('teaser'), ago = new Date(now - 6 * 60e3).toISOString();
  let teaserNow: Teaser | null = tw ? { state: tw === 'waiting' || tw === 'again' ? 'waiting' : tw === 'sent' || tw === 'partly' ? 'sent' : tw === 'failed' ? 'failed' : 'none', due_at: tw === 'waiting' ? new Date(now + 6 * 60e3).toISOString() : ago, sent_at: tw === 'sent' || tw === 'partly' ? ago : null, again: tw === 'again', partly: tw === 'partly', why: tw } : null;
  const messages: SupportMessage[] = [
      { id: 4, created_at: '2026-12-17T14:20:00Z', topic: 'delete_account' as const, body: 'Please delete my account.', email: member(12).email, account: member(12).account, status: 'open' as const, done_at: null, pro_source: null },
      { id: 3, created_at: '2026-12-17T13:05:00Z', topic: 'signin' as const, body: 'The link opens but I am not signed in.', email: member(1).email, account: 'B2C3D4E5', status: 'open' as const, done_at: null, pro_source: null },
      { id: 2, created_at: '2026-12-17T12:40:00Z', topic: 'email_change' as const, body: 'Please change my email to the new address I use now.', email: member(0).email, account: 'A1B2C3D4', status: 'open' as const, done_at: null, pro_source: null },
      { id: 1, created_at: '2026-12-16T20:10:00Z', topic: 'results' as const, body: 'Ohio evening is missing.', email: member(2).email, account: 'C3D4E5F6', status: 'done' as const, done_at: '2026-12-16T21:00:00Z', pro_source: null },
  ];
  const blankGift: Gift = { id: '', days: 30, note: null, made_at: '', expires_at: '', one_address: false, state: 'waiting', account: null, email: null, claimed_at: null, starts: null, ends: null, days_left: null, mailed_at: null };
  const gift = (n: number, days: number, made: number, note: string | null, more: Partial<Gift>): Gift => ({ ...blankGift, id: id(900 + n), days, note, made_at: iso(made, now), expires_at: iso(made + 14, now), ...more });
  const taken = (n: number, at: number, left: Gift['days_left'], from: number | null, days: number): Partial<Gift> => ({ state: 'claimed', ...member(n), claimed_at: iso(at, now), days_left: left, starts: from === null ? null : iso(from, now), ends: from === null ? null : iso(from + days, now) });
  const gifts: Gift[] = [
    gift(1, 30, -1, 'Sample: thanks for the help', { one_address: true, mailed_at: iso(-1, now) }), gift(2, 7, -3, null, {}), gift(3, 60, -5, 'Sample: a birthday', taken(5, -4, 'on', -4, 60)),
    gift(4, 90, -6, null, taken(2, -5, 'held', null, 90)), gift(5, 30, -20, 'Sample: not opened', { state: 'expired' }), gift(6, 7, -8, 'Sample: wrong length', { state: 'cancelled' }), gift(7, 7, -22, null, taken(7, -21, 'over', -21, 7)),
  ];
  const sampleWeek: { open: boolean; starts_at: string | null; ends_at: string | null } = { open: false, starts_at: null, ends_at: null };   // PRO-WEEK-1
  return {
    writes,
    whoami: async () => ({ operator: true, account: 'SAMPLE00' }),
    overview: async () => {
      const active: ActiveRow[] = rows.filter(live).map(r => ({ id: r.id, ...member(r.user), source: r.source, starts_at: r.starts_at, expires_at: r.expires_at, linked: r.source === 'facebook', note: r.note }));
      const by_source: Record<string, number> = {};
      for (const a of active) by_source[a.source] = (by_source[a.source] ?? 0) + 1;
      return { claims: [...claims], active, by_source, left_out: 1 };
    },
    history: async q => {
      const n = find(q);
      if (n === undefined) return { found: false };
      const mine = rows.filter(r => r.user === n).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { found: true, ...member(n), internal: false, pro_now: mine.some(live), rows: mine.map(({ user: _u, ...r }) => r) };
    },
    decide: async (claim, approve, reason) => {
      need(reason);
      const i = claims.findIndex(c => c.id === claim);
      if (i < 0) throw new Refused('That claim is not open.', 422);
      const [c] = claims.splice(i, 1);
      const n = [3, 8].find(x => member(x).account === c.account)!;
      if (approve) rows.push({ user: n, id: id(next++), source: 'facebook', status: 'active', starts_at: iso(0, now), expires_at: null, created_at: iso(0, now), created_by: 'console:SAMPLE00', note: 'claim approved by hand' });
      write(approve ? 'claim_approved' : 'claim_rejected', claim, reason, c.account);
      return approve ? 'granted' : 'declined';
    },
    grant: async (account, days, reason) => {
      const n = find(account);
      if (n === undefined) throw new Refused('No single account matches that email or account id.', 422);
      need(reason);
      if (!Number.isInteger(days) || days < 1 || days > 366) throw new Refused('Days must be 1 to 366.', 422);
      rows.push({ user: n, id: id(next++), source: 'admin', status: 'active', starts_at: iso(0, now), expires_at: iso(days, now), created_at: iso(0, now), created_by: 'console:SAMPLE00', note: reason.trim() });
      write('pro_granted', member(n).account, reason, member(n).account, { days });
      return iso(days, now);
    },
    end: async (entitlement, reason) => {
      need(reason);
      const r = rows.find(x => x.id === entitlement && x.status === 'active');
      if (!r) throw new Refused('That Pro grant is not active.', 422);
      r.status = 'revoked';
      write('pro_ended', entitlement, reason, member(r.user).account);
      return null;
    },
    members: async (q, page) => {
      const all = everyone(), s = q.trim().toLowerCase();
      const hit = all.filter(m => !s || m.email.includes(s) || m.account.toLowerCase() === s);
      const since = (d: number) => all.filter(m => m.seen && Date.parse(m.seen) > now - d * day).length;
      const pro = all.filter(m => m.pro).length;
      return { total: all.length, pro, free: all.length - pro, active_7: since(7), active_30: since(30), never_opened: 5, left_out: 1, by_day: byDay(all.map(m => m.joined)), by_stream: count(all.map(m => m.stream), 'none chosen'), by_tag: count(all.map(m => m.tag), 'no tag'), found: hit.length, page, rows: hit.slice(page * 50, page * 50 + 50) };
    },
    funnel: async days => {
      const by_origin = [['board', 61, 9, 2], ['pill', 34, 6, 1], ['patterns', 22, 3, 0], ['account', 18, 4, 2], ['record', 9, 0, 0], ['check', 7, 1, 0]].map(([origin, opens, facebook, claims]) => ({ origin: String(origin), opens: Number(opens), facebook: Number(facebook), site: 0, claims: Number(claims) }));
      const sum = (k: 'opens' | 'facebook' | 'claims') => by_origin.reduce((n, o) => n + o[k], 0);
      return { days, leads: 41, accounts: 23, active: 38, block_opens: sum('opens'), door_taps: sum('facebook'), claims: sum('claims'), numbers_saved: 57, states_picked: 21, by_origin };
    },
    links: async () => ({ cap: 300, today: 34, last_24h: 41, by_day: [34, 29, 18, 22, 11, 9, 4].map((n, i) => ({ key: iso(-i, now).slice(0, 10), n })) }),
    boards: async () => ({ from: '2026-04-09', through: iso(-1, now).slice(0, 10), on_time: 494, after_some: 14, after_all: 92, left_out: 3, matches_on_time: 851, matches_late: 175, straight_on_time: 142, straight_late: 30,
      by_day: [0, 0, 1, 0, 3, 0, 0].map((late, i) => ({ key: iso(-1 - i, now).slice(0, 10), on_time: 3 - late, late, matches_on_time: (3 - late) * 2, matches_late: late })) }),
    roster: async () => ({ on_roster: listed, signed_in: Math.min(3, listed), not_yet: Math.max(0, listed - 3), claims_no_row: claims.filter(c => c.row === 'none').length, in_grace: 1, uploaded_at: uploaded, key: key?.key ?? null, key_made_at: key?.at ?? null,
      by_day: [4, 2, 5, 0, 1, 3, 2].map((n, i) => ({ key: iso(-i, now).slice(0, 10), n })) }),
    rosterUpload: async (rows, apply, reason) => {
      if (!rows.length) throw new Refused('The file has no subscriber rows. Nothing was changed.', 422);
      if (apply) { need(reason); write('roster_uploaded', '', reason, null); }
      const l = { applied: apply, listed: rows.length, joining: Math.max(0, rows.length - listed), staying: Math.min(rows.length, listed), leaving: Math.max(0, listed - rows.length) };
      if (apply) { listed = rows.length; uploaded = new Date(now).toISOString(); }
      return l;
    },
    claimKey: async reason => { need(reason); key = { key: String(full.length).padStart(24, '0'), at: new Date(now).toISOString() }; write('claim_link_changed', '', reason, null); return { key: key.key }; },
    // PRO-WEEK-1, sample: invented counts; opening sets a 7-day window in the sample only.
    proWeek: async () => ({ window: { ...sampleWeek }, started: 41, running: 38, ended: 3, paid: 2, given: 1,
      by_day: [{ day: '2026-12-18', started: 29, ended: 0, paid: 1 }, { day: '2026-12-17', started: 12, ended: 0, paid: 1 }] }),
    // PRO7-1, sample: invented counts.
    pro7: async () => ({ on: switchesOn.has('pro7'), visits: 412, started: 37, active: 29, ended: 5, paying: 3, by_link: [{ src: 'pro7' as const, visits: 301, started: 26, paying: 2 }, { src: 'ig' as const, visits: 64, started: 6, paying: 1 }, { src: 'yt' as const, visits: 41, started: 5, paying: 0 }, { src: 'other' as const, visits: 6, started: 0, paying: 0 }] }),
    proWeekSet: async (on: boolean, reason: string, confirm: string) => {
      need(reason); if (on && confirm !== TYPE_OPEN) throw new Refused(`Type ${TYPE_OPEN} to confirm. Nothing was changed.`, 422);
      if (on === sampleWeek.open) throw new Refused(on ? 'The Pro week offer is already open.' : 'The Pro week offer is already closed.', 422);
      const now = new Date();
      sampleWeek.open = on; sampleWeek.starts_at = on ? now.toISOString() : sampleWeek.starts_at;
      sampleWeek.ends_at = on ? new Date(now.getTime() + 7 * 86400000).toISOString() : now.toISOString();
      return { ...sampleWeek };
    },
    // OPS-15 E, sample: one made-up member; nothing is deleted.
    // CONSOLE-2 part A: 64 invented people. The numbers follow from the rows, as on the server.
    people: async (q: string, filter: PeopleFilter, page: number) => {
      const s = q.trim().toLowerCase(), all = folk().filter(p => !gone.has(p.account));
      const et = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      // As on the server: each account gets its keys once; a count and its list read the same keys.
      const keys = (p: Person): PeopleFilter[] => tests.has(p.account) ? ['test'] : (['all', p.never ? 'never' : 'signed', p.source ? 'pro' : p.never ? null : 'free',
        p.source && (({ facebook: 'paying', trial: 'trial', admin: 'given', invite: 'invite' } as Record<string, PeopleFilter>)[p.source] ?? 'other'), p.source === 'trial' && Number.parseInt(p.account, 16) % 2 === 0 && 'ending',
        et(Date.parse(p.created)) === et(now) && 'today', Date.parse(p.created) > now - 7 * day && 'week', p.blocked && 'blocked'] as (PeopleFilter | null | false)[]).filter((k): k is PeopleFilter => !!k);
      const paid: RosterPerson[] = Array.from({ length: listed }, (_, i) => ({ email: i < 3 ? member(i + 1).email : `subscriber${i + 1}@example.com`, name: `Sample Person ${i + 1}`, since: iso(-30 - i * 3, now).slice(0, 10), account: i < 3 ? member(i + 1).account : null, came: i < 3 }));
      const r1 = now - 2 * day, first = [now - 9 * day, now - day, now - 3600e3];   // invented: one was in before the roster email, two came after it
      const has = new Map(all.map(p => [p.account, keys(p)]));
      const on = (r: RosterPerson): PeopleFilter[] => ['roster', r.came ? 'roster_in' : 'roster_out', ...(r.came && first[paid.indexOf(r)] > r1 ? ['roster_since' as const] : [])];
      const who = Object.fromEntries(WHO.map(k => [k, all.filter(p => has.get(p.account)!.includes(k)).length + paid.filter(r => on(r).includes(k)).length])) as Record<PeopleFilter, number>;
      const hit = all.filter(p => has.get(p.account)!.includes(filter) && (!s || p.email.includes(s) || p.account.toLowerCase() === s)), rhit = paid.filter(r => on(r).includes(filter) && (!s || r.email.includes(s) || (r.name ?? '').toLowerCase().includes(s)));
      return { who, r1_at: new Date(r1).toISOString(), roster_at: uploaded ?? iso(-1, now), new_today: who.today, never: who.never, never_old: all.filter(p => has.get(p.account)!.includes('never') && Date.parse(p.created) < now - 7 * day).length, found: hit.length + rhit.length, page,
        rows: hit.slice(page * 50, page * 50 + 50), roster_rows: rhit.slice(page * 50, page * 50 + 50) };
    },
    memberPage: async (q: string): Promise<MemberPage> => {
      const s = q.trim().toLowerCase(), p = folk().find(x => !gone.has(x.account) && (x.email === s || x.account.toLowerCase() === s)); if (!p) return { found: false as const };
      const trial = p.source === 'trial';
      return { found: true as const, account: p.account, email: p.email, internal: tests.has(p.account), tier: tests.has(p.account) ? 'internal' as const : p.source ? 'pro' as const : 'free' as const, pro_source: p.source, pinned: false, source: p.tag, state: p.state,
        first_seen: p.created, last_seen: p.last_sign_in, last_sign_in: p.last_sign_in, never: p.never, blocked: p.blocked, plays: p.never ? 0 : 12, photo: !p.never,
        messages: p.never ? [] : [{ id: 2, topic: 'email_change', created_at: '2026-12-17T12:40:00Z', status: 'open' as const }],
        pro_history: p.source ? [{ id: id(900), source: p.source, status: 'active', starts_at: p.created, expires_at: trial ? iso(4, now) : null, created_at: p.created, note: null }] : [],
        list: p.never ? null : { id: 41, joined: p.created, unsubscribed_at: null, source_page: 'join' },
        stored: p.never ? { profiles: 0 } : { profiles: 1, pro_entitlements: p.source ? 1 : 0, member_plays: 12, member_tracked: 3, member_support: 1, web_leads: 1 } };
    },
    memberLink: async () => ({ ok: true }),
    memberSignout: async (_q: string, reason: string) => { need(reason); return { sessions: 2 }; },
    memberEmail: async (_q: string, next: string, reason: string) => { need(reason); if (!/@/.test(next)) throw new Refused('Type one full email address.', 422); return { email: next.trim().toLowerCase(), pinned: true }; },
    memberProGive: async (_q: string, until: string, _kind: ProKind, reason: string) => { need(reason); return { until: until + 'T04:59:00Z' }; },
    memberBlock: async (q: string, on: boolean, reason: string) => { need(reason); if (on) shut.add(q.toUpperCase()); else shut.delete(q.toUpperCase()); return { blocked: on }; },
    freshCode: async (code: string) => { if (!/^\d{6}$/.test(code.trim())) throw new Refused('That code was not accepted. Nothing was changed.', 422); },
    memberErase: async (q: string, email: string, reason: string) => {
      need(reason); const p = folk().find(x => x.account === q.toUpperCase());
      if (!p || p.email !== email.trim().toLowerCase()) throw new Refused("That is not this member's email. Nothing was deleted.", 422);
      gone.add(p.account); return { removed: { profiles: 1, member_plays: 12, member_tracked: 3, member_support: 1, web_leads: 1 } };
    },
    unfinishedErase: async (count: number, confirm: string, reason: string) => {
      need(reason); const old = folk().filter(p => !gone.has(p.account) && p.never && Date.parse(p.created) < now - 7 * day);
      if (count !== old.length || confirm.trim().toUpperCase() !== `DELETE ${old.length}`) throw new Refused(`Type DELETE ${old.length} to confirm. Nothing was deleted.`, 422);
      old.forEach(p => gone.add(p.account)); return { deleted: old.length };
    },
    listFind: async (email: string) => (/@/.test(email) ? { found: true as const, id: 41, email: email.trim().toLowerCase(), joined: '2026-11-19T12:00:00Z', unsubscribed_at: null, source_page: 'join', source_tag: null } : { found: false as const }),
    supportList: async () => messages.map(m => ({ ...m })),
    // CONTENT-LEDGER-1 C, sample: invented counts.
    // PART D, sample: invented counts. `?week=off` = the step is not applied.
    week: async (from: string, to: string) => (word('week') === 'off' ? null : { from, to, today: '2026-12-22', site: 9, imports: { all: 9, console: 6 }, workflow: { all: 4, console: 3 }, runs: { day: 3, midday: 1, minutes: 171 }, reels: { made: 41, midday: 1 }, pdfs: 4, marks: { admin: 14, console: 9 }, shared: 0,
      posted: [{ kind: 'allday_free', n: 4 }, { kind: 'allday_pro', n: 4 }, { kind: 'midday_free', n: 3 }, { kind: 'midday_pro', n: 4 }, { kind: 'verify', n: 4 }, { kind: 'record_public', n: 3 }, { kind: 'verify_midday', n: 1 }] }),
    content: async (to: string | null) => {
      const end = to ?? iso(0, now).slice(0, 10), day = (n: number) => new Date(Date.parse(end + 'T12:00:00Z') - n * 86400e3).toISOString().slice(0, 10), code = (c: string, n: number) => c + day(n).slice(5).replace('-', '');
      const kinds = ['verify', 'allday_pro', 'midday_pro', 'evening_pro', 'allday_free', 'midday_free', 'evening_free', 'allday_public', 'verify_public', 'record_public'];
      const t = (n: number, tag: string, signups: number, accounts: number, weeks: number) => ({ day: day(n), tag, signups, accounts, weeks });
      return { from: day(13), to: end, roster_at: iso(-1, now),
        posts: Array.from({ length: 14 }, (_, n) => kinds.filter((_, i) => i !== 8 || n % 3 > 0).map((kind, i) => ({ kind, day: day(n), posted_at: i < 6 ? day(n) + 'T13:0' + i + ':00Z' : null, target: null }))).flat(),
        tags: [t(0, code('afw', 0), 4, 3, 1), t(1, code('afw', 1), 3, 2, 1), t(1, 'yt', 2, 1, 0), t(2, 'ig', 1, 0, 0), t(2, code('rxy', 2), 1, 0, 0), t(1, code('vf', 1), 2, 1, 0), t(2, code('rx', 2), 5, 2, 1), t(2, code('af', 2), 1, 1, 0), t(3, code('awy', 3), 1, 0, 0), t(3, code('ap', 4), 0, 2, 0), t(4, 'record', 2, 1, 0), t(0, 'invite', 0, 1, 1), t(5, '', 3, 2, 1), t(9, '', 6, 4, 1), t(10, code('af', 10), 1, 1, 0)],
        paying: [{ day: day(0), n: 2, usd: 4.98, unknown: 0, sale: 2 }, { day: day(3), n: 1, usd: 4.99, unknown: 0 }, { day: day(8), n: 1, usd: 4.99, unknown: 0 }] };
    },
    reels: async (d: string | null) => ({ day: d ?? iso(0, now).slice(0, 10), days: [0, 1, 2].map(n => iso(-n, now).slice(0, 10)), pdf: 'captions/sample.pdf', briefs: d && d !== iso(0, now).slice(0, 10) ? [] : (['pro', 'free'] as const).map(tier => ({ tier, made_at: iso(-0.1, now), url: BRIEF_PIC, bytes: 800_000 })), reels: d && d !== iso(0, now).slice(0, 10) ? [] : [...reels] }),
    reelPosted: async (rid: string, on: boolean) => { const r = reels.find(x => x.id === rid); if (!r || (r.status === 'posted') === on) throw new Refused('That reel has changed since this page was read. Nothing was changed.', 422);
      Object.assign(r, { status: on ? 'posted' : 'ready', posted_at: on ? new Date().toISOString() : null, target: on ? 'sample' : null }); return { status: r.status, posted_at: r.posted_at, target: r.target }; },
    // REEL-MIDDAY-1 and DAILY-WORKFLOW-1: an address word picks the state for the pictures and the walk.
    // `?midday=` results, none, made, ready, few, running · `?run=` boards, grades, gate, waiting (then: it did not start) · `?flow=` stored, failed, drop.
    reelRun: async () => { looks++; const r = midRun ? 'running' : at, w = word('run'); const morning = run || (at && at !== 'results') ? [] : ['allday', 'midday', 'verify', 'record', 'evening'];
      if (w === 'waiting' && !run) run = { state: 'started', pressed_at: new Date(Date.now() - 4 * 60e3).toISOString(), ended_at: null, stage: null, outcomes: [], said: null, lanes: morning, made: [] };
      if (w === 'waiting' && looks > 2 && run?.state === 'started') run = { ...run, state: 'failed', stage: 'key', ended_at: new Date().toISOString() };
      // The third look at a running run finds one more reel stored; the fourth finds the run ended.
      if (run?.state === 'running' && ++runLooks === 3) { run = { ...run, made: [...run.made!, { kind: 'midday_public', at: new Date().toISOString() }] }; reels.push({ ...reels[8], id: '00000000-0000-4000-8000-000000000099', video: 'allday_public/late.mp4', status: 'ready', posted_at: null }); }
      else if (run?.state === 'running' && runLooks === 4) run = { ...run, state: 'done', ended_at: new Date().toISOString(), outcomes: [{ kind: 'verify', status: 'built', why: '' }] };
      const live = run?.state === 'running' || run?.state === 'started';
      return { missing: w === 'waiting' ? ['allday', 'midday', 'verify', 'record', 'evening'] : morning, minutes: 58, run, going: midRun ? 'midday' as const : live ? 'day' as const : null, day_why: w === 'boards' || w === 'grades' ? w : null, gate: w !== 'gate',
        midday: { why: r === 'ready' || r === 'few' || r === 'running' ? null : (r || 'results') as MiddayWhy, runs: at === 'few' ? 0 : 4, minutes: at === 'few' ? null : 22, run: midRun } }; },
    reelMiddayStart: async () => { midRun = { state: 'running', pressed_at: new Date(Date.now() - 9 * 60e3).toISOString(), ended_at: null, stage: null, outcomes: [], said: null, lanes: ['verify_midday'], made: [] }; return {}; },
    reelRunStart: async () => { const t = Date.now(); run = { state: 'running', pressed_at: new Date(t - 24 * 60e3).toISOString(), ended_at: null, stage: null, outcomes: [], said: null, lanes: ['allday', 'midday', 'verify', 'record', 'evening'], made: [{ kind: 'verify', at: new Date(t - 3 * 60e3).toISOString() }] }; return {}; },
    workflow: async () => ({ boards: word('flow') === 'stored' || flow?.state === 'done' ? 3 : 0, reels: word('flow') === 'stored', reel_run: false, run: flow }),
    workflowStart: async () => (flow = { id: id(99), day: iso(0, now).slice(0, 10), pressed_at: new Date().toISOString(), ended_at: null, step: 0, busy: false, lines: [], state: 'going' }),
    workflowStep: async (_: string, n: number) => {
      const bad = word('flow') === 'failed' && n === 3, line = ['Box data: 840 of 1650 rows changed. Pair data: 512 rows changed.', 'Signals refreshed: 12 rows.', bad ? 'Grading failed for the sample day. No board was made.' : 'Graded yesterday and today: 4 new matches.', 'Midday: made. Evening: made. All-Day: made.', 'Daily report saved. The site is rebuilding.'][n - 1];
      await new Promise(r => setTimeout(r, 700));
      flow = { ...flow!, step: n, lines: [...flow!.lines, { ok: !bad, line }], ...(bad || n === 5 ? { state: bad ? 'failed' as const : 'done' as const, ended_at: new Date().toISOString() } : {}) };
      if (word('flow') === 'drop' && n === 2) throw new Error('the line dropped');
      return flow; },
    fileAt: async () => new Blob(['sample'], { type: 'video/mp4' }),
    boardTeaser: async () => (teaserNow ??= { state: 'waiting', due_at: new Date(Date.now() + 10 * 60e3).toISOString(), sent_at: null, again: false, partly: false, why: null }),
    teaserState: async () => teaserNow,
    reelFile: (path: string) => 'data:video/mp4;base64,' + path.length,
    supportDone: async (id: number) => { const m = messages.find(x => x.id === id && x.status === 'open'); if (!m) throw new Refused('That message is not open. Nothing was changed.', 422); m.status = 'done'; m.done_at = new Date(now).toISOString(); return { done: id }; },
    supportUndo: async (id: number) => { const m = messages.find(x => x.id === id && x.status === 'done'); if (!m) throw new Refused('That message is not done. Nothing was changed.', 422); m.status = 'open'; m.done_at = null; return { open: id }; },
    memberTest: async (q: string, on: boolean, reason: string) => { need(reason); const a = q.toUpperCase(); if (tests.has(a) === on) throw new Refused('It is already set that way. Nothing was changed.', 422); if (on) tests.add(a); else tests.delete(a); write(on ? 'test_account_on' : 'test_account_off', a, reason, a); return { test: on }; },
    // CONSOLE-2 part B, sample: invented counts and addresses.
    todayMore: async () => ({ reels: { ready: 6, posted: 4, last_at: new Date(now - 2 * 3600e3).toISOString() }, accounts: { made: 6, came: 21 },
      waiting: [{ email: TYPO, account: member(3).account, sent_at: new Date(now - 1800e3).toISOString() }, { email: 'member4@example.com', account: member(4).account, sent_at: new Date(now - 5400e3).toISOString() }],
      unread: messages.filter(m => m.status === 'open').length,
      counts: [6, 9, 4, 7, 5, 3, 8, 2, 4, 1, 3, 2, 0, 1].map((made, i) => ({ day: iso(-i, now).slice(0, 10), made, came: Math.max(0, made - 1 - (i % 2)), week: Math.max(0, made - 2 - (i % 2)), pro: made > 5 ? 1 : 0 })) }),
    importMore: async () => ({ proven: 1, needed: 3, days: [
        { day: iso(-1, now).slice(0, 10), proven: true, parts: [{ session: 'midday' as const, kept: 35, stored: 35, only_preview: 0, only_stored: 0 }, { session: 'evening' as const, kept: 41, stored: 41, only_preview: 0, only_stored: 0 }] },
        { day: iso(-2, now).slice(0, 10), proven: false, parts: [{ session: 'midday' as const, kept: 34, stored: 35, only_preview: 0, only_stored: 1 }] }],
      last: { at: new Date(now - 3600e3).toISOString(), day: iso(0, now).slice(0, 10), session: 'midday' as const, kept: 34, new_rows: { AR: 1, WI: 1 }, held: 1 },
      held_total: 2, held: [{ at: iso(0, now), state: 'GA', day: iso(0, now).slice(0, 10), session: 'midday', digits: '654', detail: 'stored value is 456' }, { at: iso(-1, now), state: 'OH', day: iso(-1, now).slice(0, 10), session: 'evening', digits: '118', detail: 'stored value is 181' }] }),
    importPreviewLog: async () => ({ kept: true }),
    codeUntil: () => now + (23 * 60 + 10) * 60e3,
    listRemove: async (id: number, what: 'unsubscribe' | 'delete', reason: string) => { need(reason); return { done: what, id }; },
    // MAIL-2, invented: every kind off, as shipped.
    listMail: async () => ({ today: iso(0, now), cap: 200, sent: 0, tests: 1, failed: 0, refused: 0, stops: 3, on_list: 38, weekly: 2, by_kind: {}, days: [],
      ready: { key: true, postal: true, links: true }, on: { P1: switchesOn.has('mail_p1'), L1: switchesOn.has('mail_l1'), F1: switchesOn.has('mail_f1') }, switch_on: switchesOn.has('list_mail'),
      press: { R1: { go: 24, wait: 0, done: 0, left_today: 200, last_at: null, tested: true }, R2: { go: 7, wait: 2, done: 1, left_today: 200, last_at: iso(-2, now), tested: true } },
      key_expires: '2027-12-18', key_reminder: null }),
    pressTest: async k => ({ sent: true, why: '', subject: k === 'R1' ? 'Your HitMaster Pro now works in the app' : 'Finish signing in to HitMaster' }),
    pressSend: async (_k, n: number) => ({ sent: n, failed: 0, stopped: false, why: {}, report: [`${n} sent, 0 failed.`] }),
    pressReset: async () => undefined,
    listMailTest: async (kind: string) => ({ sent: true, why: '', subject: kind === 'L1' ? "Today's six are scored. One is open." : kind === 'P1' ? "Today's 18, each with its ZK6 score" : "Today's six, scored and ranked" }),
    listMailRun: async () => ['Both daily emails are off. Nothing was sent.'],
    list: async () => {
      const n = Array.from({ length: 41 }, (_, i) => i);
      return { total: 41, on_list: 38, unsubscribed: 3, members: 12, by_day: byDay(n.map(i => iso(-i * 0.6, now))), by_stream: count(n.map(i => ['florida', 'texas', 'georgia', null][i % 4]), 'none given'), by_page: count(n.map(i => ['site_home', 'join', 'site_stream'][i % 3]), ''), by_tag: count(n.map(i => TAGS[i % 4]), 'no tag') };
    },
    // Invented counts, so the screen can be exercised.
    // OPS-15 C. All off, as shipped; the checks as they read before the real domains exist.
    switches: async () => ({ rows: SWITCHES.map(s => ({ ...s, on: switchesOn.has(s.key), changed_at: switchesOn.has(s.key) ? new Date(now).toISOString() : null, changed_by: switchesOn.has(s.key) ? 'console:SAMPLE00' : null,
      in_code: s.key === 'payments' ? false : null,
      check: s.key === 'pro7' ? [{ what: 'the offer page is on the real domain', ok: true, note: '' }] : s.key === 'join_link' ? [{ what: 'the join page is on the real domain', ok: true, note: '' }]
        : s.key === 'fb_site_link' ? [{ what: 'the site is on the real domain', ok: false, note: 'no answer' }, { what: 'a sign-in link arrives', ok: false, note: 'ask for one on the join page, open it on your phone, then tick the box' }]
        : s.key === 'list_mail' ? ['R1', 'R2'].map(k => ({ what: `your own test of "${MAIL_NAMES[k as 'R1' | 'R2']}" went out in the last 7 days`, ok: true, note: '' }))
        : s.key === 'mail_p1' || s.key === 'mail_l1' || s.key === 'mail_f1' || s.key === 'mail_g1' || s.key === 'mail_t1' ? [{ what: `your own test of "${MAIL_NAMES[s.key === 'mail_p1' ? 'P1' : s.key === 'mail_l1' ? 'L1' : s.key === 'mail_f1' ? 'F1' : s.key === 'mail_t1' ? 'T1' : 'G1']}" went out in the last 7 days`, ok: true, note: '' }, { what: 'the main switch for list email is on', ok: switchesOn.has('list_mail'), note: switchesOn.has('list_mail') ? '' : 'turn it on first' }]
        : [{ what: 'the launch check', ok: false, note: 'not ruled yet' }] })) }),
    switchSet: async (key: string, on: boolean, reason: string, _arrived: boolean, confirm: string) => {
      if (on && SWITCHES.find(x => x.key === key)?.once && confirm !== TYPE_ON) throw new Refused(`Type ${TYPE_ON} to confirm. Nothing was changed.`, 422);
      if (reason.trim().length < 3) throw new Refused('A reason is required.', 422);
      if (on && !(['pro7', 'join_link', 'list_mail'].includes(key) || (/^mail_/.test(key) && switchesOn.has('list_mail')))) throw new Refused('The switch stays off: its launch check did not pass.', 422);
      if (on) switchesOn.add(key); else switchesOn.delete(key); return { ok: true };
    },
    // OPS-15 D1. Two invented stored rows, so a paste shows a repeat.
    importStored: async (date: string) => ({ guard_on: true, write_on: switchesOn.has('import_write'), rows: [{ jurisdiction: 'FL', game: 'Pick 3', date_et: date, session: 'midday' as const, result_digits: '123' }, { jurisdiction: 'GA', game: 'Cash 3', date_et: date, session: 'midday' as const, result_digits: '456' }] }),
    // OPS-15 D2/D3, sample: refused unless the sample's import_write switch is on; nothing real is written.
    importWrite: async (a: { rows: unknown[]; count: number; correction: boolean; reason: string }) => {
      if (!switchesOn.has('import_write')) throw new Refused('The import write switch is off. Nothing was written.', 422);
      // IMPORT-INC-1: the paste carries repeats too; the server writes only the new ones (a.count). Nothing new → nothing graded.
      return { import_id: a.count ? 'sample' : null, written: a.count, held: 0, page_only: 1, repeats: a.rows.length - a.count, conflicts: 0, other_holds: 0,
        grading: a.count ? { ok: true, hits: 1, errors: 0 } : { ok: true, hits: 0, errors: 0, skipped: true } };
    },
    resultFind: async (stream: string, date: string) => ({ write_on: switchesOn.has('import_write'),
      rows: [{ id: 'r1', jurisdiction: stream.toUpperCase(), game: 'Pick 3', date_et: date, session: 'midday' as const, result_digits: '123', discrepancy: null }],
      day: [{ id: 'r1', jurisdiction: stream.toUpperCase(), session: 'midday', result_digits: '123' }, { id: 'r2', jurisdiction: 'GA', session: 'midday', result_digits: '456' }],
      boards: [{ scope: 'midday', rank: 1, posted_order: '312', hit_box: true, hit_straight: false }, { scope: 'allday', rank: 4, posted_order: '987', hit_box: false, hit_straight: false }] }),
    resultCorrect: async (_id: string, _old: string, _next: string, reason: string) => {
      if (!switchesOn.has('import_write')) throw new Refused('The import write switch is off. Nothing was changed.', 422);
      need(reason); return { date: 'sample', session: 'midday', grading: { ok: true, hits: 0, errors: 0 } };
    },
    // OPS-15 B. An invented afternoon: boards set, midday in with two states missing, evening not yet, one failed site run.
    today: async () => {
      const t = (h: number) => new Date(now - h * 3600e3).toISOString();
      return {
        today: new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), read_at: t(0), sunday: false,
        boards: [{ scope: 'allday' as const, set_at: t(7), late: false, late_draws: [], after_draw: false }, { scope: 'midday' as const, set_at: t(0.1), late: true, late_draws: ['TN|midday'], after_draw: false }, { scope: 'evening' as const, set_at: t(1), late: false, late_draws: [], after_draw: false }],
        imports: [
          { session: 'midday' as const, rows: 34, states: 31, expected: 33, missing: ['AR', 'WI'], odd: [], last_at: t(2), graded_at: t(1.5), graded: true, grade_errors: false },
          { session: 'evening' as const, rows: 0, states: 0, expected: 38, missing: [], odd: [], last_at: null, graded_at: t(1.5), graded: false, grade_errors: false },
        ],
        links: { today: 41, cap: 300 }, claims: 2, roster: { on_roster: listed, signed_in: Math.min(3, listed) },
        faults: [{ at: t(50), what: 'grading' as const, date: '2026-12-15', errors: 1, first: 'scope evening: timeout' }],
        publishes: { site: { at: t(3), status: 'completed', conclusion: 'success', sha: 'c0ffee1' }, app: { at: t(20), status: 'completed', conclusion: 'success', sha: '328746a' }, join: { at: t(20), status: 'completed', conclusion: 'success', sha: '328746a' }, behind: 3,
          good: { site: { at: t(3), status: 'completed', conclusion: 'success', sha: 'c0ffee1' }, join: { at: t(20), status: 'completed', conclusion: 'success', sha: '328746a' } },
                     failed: [{ at: t(30), what: 'site' as const }] },
      };
    },
    // GIFT-PRO-1, sample: made-up gifts, one of each state; a new link opens nothing.
    gifts: async () => [...gifts],
    giftMake: async (days: number, email: string, note: string) => {
      if (email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim())) throw new Refused('Type one full email address, or leave it empty.', 422);
      const g: Gift = { ...blankGift, id: id(next++), days, note: note.trim() || null, made_at: iso(0, now), expires_at: iso(14, now), one_address: !!email.trim() };
      gifts.unshift(g); write('gift_made', g.id, `${days} days`, null);
      return { id: g.id, days, expires_at: g.expires_at, link: `https://app.hitmasterzk.com/gift#g=SAMPLE-${String(gifts.length).padStart(2, '0')}-this-link-opens-nothing-at-all-000` };
    },
    alerts: async () => alertRows(),
    alertSet: async (kind: string, on: boolean) => { if (on) alertsOff.delete(kind); else alertsOff.add(kind); return alertRows(); },
    alertTest: async () => ({ sent: true, why: '' }),
    giftCancel: async (gift: string) => { const g = gifts.find(x => x.id === gift && x.state === 'waiting'); if (!g) throw new Refused('That link is not waiting any more. Nothing was changed.', 422); g.state = 'cancelled'; write('gift_cancelled', gift, 'from the gift list', null); },
    giftEnd: async (gift: string) => { const g = gifts.find(x => x.id === gift && (x.days_left === 'on' || x.days_left === 'held')); if (!g) throw new Refused('That gift is not running. Nothing was changed.', 422); g.days_left = 'ended'; write('gift_ended', gift, 'from the gift list', null); },
    giftSend: async () => ({ sent: false, why: 'The email is off. Turn it on in Settings, Switches. Nothing was sent.' }),
    giftTest: async () => ({ sent: true, why: '', subject: "You've been given 30 days of HitMaster Pro" }),
    plays: async () => ({ members: 3, sharing: 1, by_day: Array.from({ length: 31 }, (_, i) => ({ key: new Date(now + (1 - i) * day).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), logged: i < 1 ? 0 : (i * 7) % 5, matched: i % 9 === 3 ? 1 : 0, straight: 0 })) }),
    invites: async () => ({ links: 9, joined: 4, finished: 2, months: 3, waiting: 1 }),
    wherePlay: async () => ({ ...where }),
    wherePlaySet: async (v, reason) => {
      need(reason);
      const url = v.url.trim();
      const no = (url || v.on ? urlRefusal(url) : null) ?? wordsRefusal(v.words);
      if (no) throw new Refused(no, 422);
      where = { url: url || null, words: v.words.trim(), on: v.on, paid: v.paid, changed_at: new Date(now).toISOString(), changed_by: 'SAMPLE00' };
      write('where_to_play_changed', '', reason, null, { url: where.url, words: where.words, on: where.on, paid: where.paid });
      return { ...where };
    },
    log: async before => [...full].sort((a, b) => b.id - a.id).filter(x => before === null || x.id < before).slice(0, 50),
    orders: async () => ({ live: false, catalog: passes, by_state: count(orders.map(o => o.state), ''), rows: [...orders].sort((a, b) => Number(['underpaid', 'late'].includes(b.state)) - Number(['underpaid', 'late'].includes(a.state)) || b.created_at.localeCompare(a.created_at)) }),
    orderCreate: async (account, pass) => {
      const n = find(account), p = passes.find(x => x.id === pass);
      if (n === undefined) throw new Refused('No single account matches that email or account id.', 422);
      if (!p) throw new Refused('No such pass. The catalog is empty until lengths and prices are ruled.', 422);
      orders.push({ id: id(next++), ...member(n), pass: p.id, days: p.days, cents: p.cents, currency: p.currency, state: 'created', provider: 'test', created_at: iso(0, now), paid_at: null, internal: false });
      write('order_created', member(n).account, 'test order', member(n).account);
      return null;
    },
    orderAdjust: async (order, what, reason) => {
      need(reason);
      const o = orders.find(x => x.id === order);
      const may: Record<AdjustWhat, [string[], string]> = { mark_paid: [['created', 'pending', 'underpaid', 'late', 'expired', 'failed'], 'paid'], cancel: [['created', 'pending', 'underpaid', 'late'], 'cancelled'], refund_mark: [['paid', 'underpaid', 'late'], 'refunded'] };
      if (!o || !may[what][0].includes(o.state)) throw new Refused('That cannot be done to this order.', 422);
      o.state = may[what][1];
      if (o.state === 'paid') grantPass(o);
      write('order_' + o.state, o.account, reason, o.account, { order });
      return o.state;
    },
  };
}
