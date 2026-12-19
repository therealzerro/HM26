/** OPS-13 — the shapes the console-pro function answers with (see supabase/migrations/2026_12_15_ops13_console_pro.sql). */
/** `name` = the Facebook name typed on the claim page; `row` = what it fits on the roster. Both missing until the roster migration is applied. */
export interface Claim { id: string; created_at: string; email: string; account: string; name?: string | null; row?: 'email' | 'name' | 'none' }
/** LAUNCH-1 6: counts for the operator's screen only, and the live key of the claim link. */
export interface Roster { on_roster: number; signed_in: number; not_yet: number; claims_no_row: number; in_grace: number; uploaded_at: string | null; key: string | null; key_made_at: string | null; by_day: Count[] }
/** The two emails sent only by the operator's press: R1 roster not in the app, R2 asked for a link and never signed in. */
export type PressKind = 'R1' | 'R2';
/** GIFT-PRO-1. One gift link. The link and the address it is for are not stored, so neither is here. `account` null on a claimed one = deleted since. */
export interface Gift { id: string; days: number; note: string | null; made_at: string; expires_at: string; one_address: boolean; state: 'waiting' | 'claimed' | 'expired' | 'cancelled'; account: string | null; email: string | null; claimed_at: string | null;
  starts: string | null; ends: string | null; days_left: 'on' | 'held' | 'over' | 'ended' | null; mailed_at: string | null }
export interface GiftMade { id: string; days: number; expires_at: string; link: string }
/** One stored reel. `video` null = its file is no longer in storage (a newer day replaced it). */
export interface Reel { id: string; kind: string; date: string; seconds: number | null; status: 'ready' | 'posted' | 'archived'; posted_at: string | null; target: string | null; caption: string; caption_pro: string | null; video: string | null; /** the stored file's size; missing until 2026_12_19_groups_and_week.sql */ bytes?: number | null;
  /** ROUTES-1: one caption per place, when the reel is posted to more than one; the first is `caption`. Missing until its migration is applied. */ places?: PlaceCaption[] | null }
export interface PlaceCaption { room: string; text: string; title?: string }
/** The newest assembly run. `missing` = the lanes today does not have; `minutes` = how long the last whole run took. */
/** The day's board teaser email. `again` = the first try failed and one more follows. `why` with 'none': off, nobody or cap. */
export interface Teaser { state: 'waiting' | 'sending' | 'sent' | 'none' | 'failed'; due_at: string; sent_at: string | null; again: boolean; partly: boolean; why: string | null }
export interface ReelRun { missing: string[]; minutes: number | null; run: { state: 'started' | 'running' | 'done' | 'failed'; pressed_at: string; ended_at: string | null; stage: string | null; outcomes: { kind: string; status: 'built' | 'skipped' | 'failed'; why: string }[]; said: string | null; /** the run's lanes and the reels stored so far (missing until 2026_12_18_console_reels_2.sql) */ lanes?: string[]; made?: { kind: string; at: string }[] } | null;
  /** REEL-MIDDAY-1 (both missing until 2026_12_19_reel_midday.sql): which run is going now; and the same-day Midday reel. `why` null = it can be made. `minutes` = the middle one of the last `runs` good runs. */
  going?: 'day' | 'midday' | null; /** why the morning run cannot start now */ day_why?: 'boards' | 'grades' | null; /** the Daily Workflow is running */ workflow?: boolean; /** false = a key is missing on the server */ gate?: boolean; midday?: { why: MiddayWhy | null; runs: number; minutes: number | null; run: ReelRun['run'] } }
export type MiddayWhy = 'made' | 'results' | 'partial' | 'evening' | 'none';
/** DAILY-WORKFLOW-1. `boards` = how many of today's three are stored; `state` 'stopped' = it went quiet with steps left. */
export interface WorkflowRun { id: string; day: string; pressed_at: string; ended_at: string | null; step: number; busy: boolean; lines: { ok: boolean; line: string }[]; state: 'going' | 'done' | 'failed' | 'stopped' }
export interface Workflow { boards: number; reels: boolean; reel_run: boolean; run: WorkflowRun | null }
/** One framed daily brief. `url` works for two hours. */
export interface Brief { tier: 'pro' | 'free'; made_at: string; url: string; /** missing until 2026_12_19_groups_and_week.sql */ bytes?: number | null }
/** CONTENT-LEDGER-1 C: what the posts brought, by the stored first source. `tag` '' = none stored. Counts only. */
export interface ContentData {
  from: string; to: string; roster_at: string | null;
  posts: { kind: string; day: string; posted_at: string | null; target: string | null }[];
  tags: { day: string; tag: string; signups: number; accounts: number; weeks: number }[];
  paying: { day: string; n: number; usd: number; unknown: number; sale?: number }[];
}
/** CONTENT-LEDGER-1 D: what is stored about each step of one week. Counts only. `site` is GitHub's own count; null = GitHub was not read. */
export interface WeekData {
  from: string; to: string; today: string; site: number | null;
  imports: { all: number; console: number }; workflow: { all: number; console: number }; runs: { day: number; midday: number; minutes: number | null };
  reels: { made: number; midday: number }; pdfs: number; marks: { admin: number; console: number }; shared: number; posted: { kind: string; n: number }[];
}
export interface ReelDay { day: string; days: string[]; pdf: string | null; briefs?: Brief[]; reels: Reel[] }
export interface RosterRow { email: string; date: string; name: string }
export interface RosterLook { applied: boolean; listed: number; joining: number; staying: number; leaving: number }
export interface ActiveRow { id: string; email: string; account: string; source: string; starts_at: string; expires_at: string | null; linked: boolean; note: string | null }
export interface Overview { claims: Claim[]; active: ActiveRow[]; by_source: Record<string, number>; left_out: number }
export interface HistoryRow { id: string; source: string; status: string; starts_at: string; expires_at: string | null; created_at: string; created_by: string; note: string | null }
export type History = { found: false } | { found: true; account: string; email: string; internal: boolean; pro_now: boolean; rows: HistoryRow[] };

export interface Count { key: string; n: number }
export interface ProWeekCounts {
  window: { open: boolean; starts_at: string | null; ends_at: string | null };
  started: number; running: number; ended: number; /** paying only */ paid: number; /** gifts, invite months and by hand; missing until 2026_12_19_gift_pro.sql */ given?: number;
  by_day: { day: string; started: number; ended: number; paid: number }[];
}
/** PRO7-1. Operator and test accounts left out. `active` and `ended` leave out those now paying, so the last three add up to `started`. */
export interface Pro7Counts { on: boolean; visits: number; started: number; active: number; ended: number; paying: number; by_link: { src: 'pro7' | 'ig' | 'yt' | 'other'; visits: number; started: number; paying: number }[] }
export type MemberPage = { found: false } | {
  found: true; account: string; email: string; internal: boolean; tier: 'free' | 'pro' | 'internal'; source: string | null; state: string | null;
  first_seen: string; last_seen: string | null;
  /** CONSOLE-2. Missing until its migration is applied. `pinned` = Pro follows the account, whatever its email. */
  pro_source?: string | null; pinned?: boolean; last_sign_in?: string | null; never?: boolean; blocked?: boolean; plays?: number; photo?: boolean;
  messages?: { id: number; topic: string; created_at: string; status: 'open' | 'done' }[];
  pro_history: { id?: string; source: string; status: string; starts_at: string | null; expires_at: string | null; created_at: string | null; note: string | null }[];
  list: { id: number; joined: string; unsubscribed_at: string | null; source_page: string } | null;
  stored: Record<string, number>;
};
/** PROFILE-1: one Contact support message from the member app. */
export interface SupportMessage { id: number; created_at: string; topic: 'signin' | 'pro' | 'results' | 'other' | 'email_change' | 'delete_account'; body: string; email: string; account: string; status: 'open' | 'done'; done_at: string | null;
  /** CONSOLE-2 part B. Missing until its migration is applied; null = Free. */ pro_source?: string | null }
/** CONSOLE-2 part B: the rest of TODAY. Addresses are for the operator's own screen only. */
export interface TodayMore {
  reels: { ready: number; posted: number; last_at: string | null }; accounts: { made: number; came: number };
  waiting: { email: string; account: string; sent_at: string }[]; unread: number;
  counts: { day: string; made: number; came: number; week: number; pro: number }[];
}
export interface ImportMore {
  proven: number; needed: number;
  days: { day: string; proven: boolean; parts: { session: 'midday' | 'evening'; kept: number; stored: number; only_preview: number; only_stored: number }[] }[];
  last: { at: string; day: string; session: 'midday' | 'evening'; kept: number; new_rows: Record<string, number>; held: number } | null;
  held_total: number; held: { at: string; state: string; day: string; session: string; digits: string; detail: string }[];
}
export type ListAddress = { found: false; no_list?: boolean } | { found: true; id: number; email: string; joined: string; unsubscribed_at: string | null; source_page: string; source_tag: string | null };
export interface Grading { ok: boolean; hits: number; errors: number }
export interface ImportWritten { import_id: string | null; written: number; held: number; page_only: number; repeats: number; conflicts?: number; other_holds?: number; grading: Grading & { skipped?: boolean } }
export interface ResultFound {
  write_on: boolean;
  rows: { id: string; jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string; discrepancy: string | null }[];
  day: { id: string; jurisdiction: string; session: string; result_digits: string }[];
  boards: { scope: string; rank: number | null; posted_order: string | null; hit_box: boolean | null; hit_straight: boolean | null }[];
}
/** OPS-15 C: one switch as console-pro reports it. `in_code` = the value in code where the server can see it (null = it cannot). */
export interface SwitchRow {
  key: 'pro7' | 'fb_site_link' | 'join_link' | 'payments' | 'list_mail' | 'mail_p1' | 'mail_l1' | 'mail_f1' | 'mail_g1' | 'mail_t1' | 'import_write'; /** absent until console-pro is deployed with it */ name?: string; code: string; does: string; read: 'build' | 'run'; where: string; once?: string;
  on: boolean; changed_at: string | null; changed_by: string | null; in_code: boolean | null; check: { what: string; ok: boolean; note: string }[];
}
/** OPS-15 B: the TODAY read. Publishes come from GitHub through console-pro; null when it could not read them. */
export interface PubRun { at: string; status: string; conclusion: string | null; sha: string }
export interface TodayFault { at: string; what: 'grading' | 'site' | 'app' | 'console'; date?: string; errors?: number; first?: string }
export interface ConsoleToday {
  today: string; read_at: string; sunday: boolean;
  boards: { scope: 'allday' | 'midday' | 'evening'; set_at: string | null; late: boolean;
    /** ONTIME-1: the draws that had already closed, as stream|session. Absent = the server is from before its migration, so on time or late is not known. */
    late_draws?: string[]; after_draw?: boolean }[];
  imports: { session: 'midday' | 'evening'; rows: number; states: number; expected: number; missing: string[]; odd: { stream: string; n: number; draws: number }[];
             last_at: string | null; graded_at: string | null; graded: boolean; grade_errors: boolean }[];
  links: { today: number; cap: number } | null; claims: number; roster: { on_roster: number; signed_in: number } | null;
  faults: TodayFault[];
  /** `join`, `good` and `behind` (commits on main since the last good site publish) came with CONSOLE-2 part B. */
  publishes: { site: PubRun | null; app: PubRun | null; failed: TodayFault[]; join?: PubRun | null; good?: { site: PubRun | null; join: PubRun | null }; behind?: number | null } | null;
}
/** WEB-2 section 4: the Played log, counts only. */
export interface ConsolePlays { members: number; sharing: number; by_day: { key: string; logged: number; matched: number; straight: number }[] }
/** CONSOLE-2 part A: one line of the MEMBERS list. `source` null = Free. `never` = asked for a link and never opened one. */
export interface Person { email: string; account: string; source: string | null; created: string; last_sign_in: string | null; never: boolean; blocked: boolean; state: string | null; tag: string | null }
/** MEMBERS-VIEW-1: each key is a count and the list it opens. The roster ones list roster rows, the others accounts. */
export const WHO = ['all', 'signed', 'never', 'pro', 'paying', 'left', 'trial', 'ending', 'given', 'invite', 'other', 'free', 'today', 'week', 'blocked', 'test', 'roster', 'roster_in', 'roster_out', 'roster_since'] as const;
export type PeopleFilter = typeof WHO[number];
/** One person on the paid roster. `account` null = no account with that address. */
export interface RosterPerson { email: string; name: string | null; since: string | null; account: string | null; came: boolean }
export interface People { new_today: number; never: number; never_old: number; found: number; page: number; rows: Person[]; /** absent until MEMBERS-VIEW-1's migration is applied */ who?: Record<PeopleFilter, number>; roster_rows?: RosterPerson[]; /** COUNTS-FB-1: the last R1 send and the last roster upload */ r1_at?: string | null; roster_at?: string | null }
export interface Alerts { rows: { kind: string; on: boolean; last: string | null }[]; today: number; by_clock: boolean }
export type ProKind = 'comp' | 'refund' | 'test';
export interface MemberRow { email: string; account: string; joined: string; seen: string | null; stream: string | null; tag: string | null; pro: boolean }
export interface Members { total: number; pro: number; free: number; active_7: number; active_30: number; never_opened: number; left_out: number; by_day: Count[]; by_stream: Count[]; by_tag: Count[]; found: number; page: number; rows: MemberRow[] }
export interface FunnelOrigin { origin: string; opens: number; facebook: number; site: number; claims: number }
export interface Funnel { days: number; leads: number; accounts: number; active: number; block_opens: number; door_taps: number; claims: number; numbers_saved: number; states_picked: number; by_origin: FunnelOrigin[] }
/** LAUNCH-1 2e: sign-in links sent, against the provider's daily number. */
export interface Links { cap: number; today: number; last_24h: number; by_day: Count[] }
/** The on-time and late split (Ledger 2026-12-16): the operator's only. */
export interface BoardDay { key: string; on_time: number; late: number; matches_on_time: number; matches_late: number }
export interface Boards { from: string; through: string; on_time: number; after_some: number; after_all: number; left_out: number; matches_on_time: number; matches_late: number; straight_on_time: number; straight_late: number; by_day: BoardDay[] }
/** MAIL-2: the list email panel. Counts only; `ready` says whether each stored NAME is present, never a value. */
export interface ListMail {
  off?: boolean; today?: string; cap?: number; sent?: number; tests?: number | string[]; failed?: number; refused?: number; stops?: number; on_list?: number; weekly?: number;
  by_kind?: Record<string, number>; days?: { day: string; sent: number; refused: number }[];
  /** ROSTER-MAIL-1. null = its migration is not applied. Counts only. */
  press?: Record<PressKind, { go: number; wait: number; done: number; left_today: number; last_at: string | null; tested: boolean }> | null;
  ready: { key: boolean; postal: boolean; links: boolean }; on: Record<string, boolean>; switch_on?: boolean; sender?: string; key_expires?: string; key_reminder?: { days: number } | null;
}
export interface Leads { total: number; on_list: number; unsubscribed: number; members: number; by_day: Count[]; by_stream: Count[]; by_page: Count[]; by_tag: Count[] }
export interface LogRow { id: number; at: string; by: string; action: string; account: string | null; reason: string | null; meta: Record<string, unknown> }
export interface OrderRow { id: string; account: string; email: string; pass: string; days: number; cents: number; currency: string; state: string; provider: string; created_at: string; paid_at: string | null; internal: boolean }
export interface PassRow { id: string; days: number; cents: number; currency: string }
export interface Orders { by_state: Count[]; rows: OrderRow[]; live: boolean; catalog: readonly PassRow[] }
export type AdjustWhat = 'mark_paid' | 'cancel' | 'refund_mark';
/** LAUNCH-1 7b: the one "Where to play" link, as stored. */
export type { WherePlayRow } from '../constants/wherePlay';
import type { WherePlayRow } from '../constants/wherePlay';

/** One door to the server. The live one calls console-pro; the sample one is in console/sample.ts. */
export interface ConsoleApi {
  whoami(): Promise<{ operator: boolean; account: string }>;
  overview(): Promise<Overview>;
  history(q: string): Promise<History>;
  decide(claim: string, approve: boolean, reason: string): Promise<unknown>;
  grant(account: string, days: number, reason: string): Promise<unknown>;
  end(entitlement: string, reason: string): Promise<unknown>;
  members(q: string, page: number): Promise<Members>;
  /** PRO-WEEK-1. null = migration not applied. */
  proWeek(): Promise<ProWeekCounts | null>;
  /** Null until its migration is applied. */
  pro7(): Promise<Pro7Counts | null>;
  proWeekSet(on: boolean, reason: string, confirm: string): Promise<{ open: boolean; starts_at: string | null; ends_at: string | null }>;
  /** OPS-15 E. null = migration not applied. */
  memberPage(q: string): Promise<MemberPage | null>;
  /** CONSOLE-2 part A. people: null = migration not applied. Every other one is refused in plain words until then. */
  people(q: string, filter: PeopleFilter, page: number): Promise<People | null>;
  memberLink(q: string): Promise<unknown>;
  memberSignout(q: string, reason: string): Promise<{ sessions: number }>;
  memberEmail(q: string, next: string, reason: string): Promise<{ email: string; pinned: boolean }>;
  memberProGive(q: string, until: string, kind: ProKind, reason: string): Promise<{ until: string }>;
  memberBlock(q: string, on: boolean, reason: string): Promise<{ blocked: boolean }>;
  /** MEMBERS-VIEW-1: a test account is in no count but its own. */
  memberTest(q: string, on: boolean, reason: string): Promise<{ test: boolean }>;
  /** Proves the authenticator again, now. The two deletes below are refused without it. */
  freshCode(code: string): Promise<void>;
  memberErase(q: string, email: string, reason: string): Promise<{ removed: Record<string, number> }>;
  unfinishedErase(count: number, confirm: string, reason: string): Promise<{ deleted: number }>;
  /** GIFT-PRO-1. gifts: null = migration not applied. The link is in giftMake's answer only. */
  gifts(): Promise<Gift[] | null>;
  giftMake(days: number, email: string, note: string): Promise<GiftMade>;
  /** OPS-ALERTS-1: emails to the operator. null until its migration is applied. */
  alerts(): Promise<Alerts | null>;
  alertSet(kind: string, on: boolean): Promise<Alerts | null>;
  alertTest(kind: string): Promise<{ sent: boolean; why: string }>;
  giftCancel(id: string): Promise<unknown>;
  giftEnd(id: string): Promise<unknown>;
  giftSend(id: string, link: string, email: string): Promise<{ sent: boolean; why: string }>;
  giftTest(): Promise<{ sent: boolean; why: string; subject?: string }>;
  listFind(email: string): Promise<ListAddress | null>;
  listRemove(id: number, what: 'unsubscribe' | 'delete', reason: string): Promise<{ done: string; id: number }>;
  /** PROFILE-1. Null until its migration is applied. */
  supportList(): Promise<SupportMessage[] | null>;
  supportDone(id: number): Promise<{ done: number }>;
  /** CONSOLE-2 part B. */
  supportUndo(id: number): Promise<{ open: number }>;
  todayMore(): Promise<TodayMore | null>;
  /** CONSOLE-REELS-1 A. null day = today. Null answer = its migration is not applied. */
  reels(day: string | null): Promise<ReelDay | null>;
  content(to: string | null, days: number): Promise<ContentData | null>;
  /** Part D. Null = its database step is not applied. */
  week(from: string, to: string): Promise<WeekData | null>;
  reelPosted(id: string, on: boolean): Promise<Pick<Reel, 'status' | 'posted_at' | 'target'>>;
  /** Part B. Null = not set up yet. */
  reelRun(): Promise<ReelRun | null>;
  reelRunStart(): Promise<unknown>;
  reelMiddayStart(): Promise<unknown>;
  workflow(): Promise<Workflow | null>;
  workflowStart(again: boolean): Promise<WorkflowRun>;
  workflowStep(id: string, step: number): Promise<WorkflowRun>;
  /** The stored file's address; with a name, the address that downloads it under that name. */
  reelFile(path: string, name?: string): string;
  /** The file itself, for the phone's share sheet. */
  fileAt(url: string): Promise<Blob>;
  /** L1-DELAY-1: the All-Day Free caption was copied. The first copy of the day sets when the teaser goes; later ones change nothing. Null = no answer. */
  boardTeaser(): Promise<Teaser | null>;
  /** How today's teaser stands. Null = not set yet today, or no answer. */
  teaserState(): Promise<Teaser | null>;
  importMore(): Promise<ImportMore | null>;
  /** Keeps the parsed rows of one preview ('state|game|digits'), so the days it matched can be counted. Never the pasted text. */
  importPreviewLog(a: { date: string; session: 'midday' | 'evening'; rows: string[]; new_rows: Record<string, number>; held: number }): Promise<unknown>;
  /** When the authenticator code will be asked for again, ms; null = not known. */
  codeUntil(): number | null;
  /** P4. Null until its migration is applied. */
  funnel(days: number): Promise<Funnel | null>;
  /** LAUNCH-1 2e. Null until its migration is applied. */
  links(): Promise<Links | null>;
  /** Null until its migration is applied. */
  boards(): Promise<Boards | null>;
  /** Null until its migration is applied. */
  roster(): Promise<Roster | null>;
  rosterUpload(rows: RosterRow[], apply: boolean, reason: string): Promise<RosterLook>;
  claimKey(reason: string): Promise<{ key: string }>;
  list(): Promise<Leads>;
  /** MAIL-2. null = the list-mail function is not deployed, or its migration is not applied. */
  listMail(): Promise<ListMail | null>;
  /** One email to the signed-in operator's own address. The call names no address. */
  listMailTest(kind: string): Promise<{ sent: boolean; why: string; subject?: string }>;
  /** ROSTER-MAIL-1. `expect` = the number the operator confirmed; the server never sends to more. */
  pressTest(kind: PressKind): Promise<{ sent: boolean; why: string; subject?: string }>;
  pressSend(kind: PressKind, expect: number): Promise<{ sent: number; failed: number; stopped: boolean; why: Record<string, number>; report: string[] }>;
  pressReset(kind: PressKind): Promise<void>;
  /** The hook at the end of a results import. Best effort; answers the function's own report lines. */
  listMailRun(trigger: string): Promise<string[]>;
  log(before: number | null): Promise<LogRow[]>;
  orders(): Promise<Orders>;
  orderCreate(account: string, pass: string): Promise<unknown>;
  orderAdjust(order: string, what: AdjustWhat, reason: string): Promise<unknown>;
  /** OPS-15 D1. Results already stored for a date and whether the typo guard is on. Null until its migration is applied. */
  importStored(date: string): Promise<{ rows: { jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string }[]; guard_on: boolean; write_on?: boolean } | null>;
  /** OPS-15 D2. Refused while the import_write switch is off. */
  importWrite(a: { date: string; session: 'midday' | 'evening'; rows: unknown[]; page_only: unknown[]; count: number; correction: boolean; reason: string }): Promise<ImportWritten>;
  /** OPS-15 D3. */
  resultFind(stream: string, date: string): Promise<ResultFound | null>;
  resultCorrect(id: string, old: string, next: string, reason: string): Promise<{ date: string; session: string; grading: Grading }>;
  /** OPS-15 C. Null until its migration is applied. */
  switches(): Promise<{ rows: SwitchRow[] } | null>;
  switchSet(key: SwitchRow['key'], on: boolean, reason: string, linkArrived: boolean, confirm: string): Promise<unknown>;
  /** OPS-15 B. Null until its migration is applied. */
  today(): Promise<ConsoleToday | null>;
  /** WEB-2 section 4: plays logged and matched per day. Null until its migration is applied. */
  plays(): Promise<ConsolePlays | null>;
  /** CTA-2 item 9. Counts only. Null until its migration is applied. */
  invites(): Promise<{ links: number; joined: number; finished: number; months: number; waiting: number } | null>;
  /** LAUNCH-1 7b. Null until its migration is applied. */
  wherePlay(): Promise<WherePlayRow | null>;
  wherePlaySet(v: { url: string; words: string; on: boolean; paid: boolean }, reason: string): Promise<WherePlayRow>;
}
/** A refusal the operator may read as written ("A reason is required."). */
export class Refused extends Error { constructor(message: string, readonly status: number) { super(message); } }
