import { PRO_ROOM_CAPTION_LINE } from './pro-room-config';
import { fetchBare, fetchLate, lateKey } from './reel-late';
import type { CaptionFacts, StraightEvent } from '../lib/social/captionAssembler';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
/**
 * reel-captions — MKT-05: data-driven daily captions for the reel pipeline.
 *
 * Called by scripts/publish-reels.ts before the marketing_reels upsert so the
 * caption drafts in Admin → Reels are pre-customized and rotate creatively
 * day to day.
 *
 * NUMBERS POLICY (operator ruling 2026-07-27, gambling-adjacent safety):
 * real verification numbers (verified counts, state attributions, STRAIGHT
 * MATCH callouts) appear ONLY in the PRO group caption. Free-group and
 * verify captions are qualitative — the video carries the receipts; the
 * caption text stays clean for the classifier. The product noun is always
 * "signals" (§4a content vocab).
 *
 * Data (pro caption only): the same faithful slate∩histories join the in-app
 * report card uses (lib/social/reportCard.ts) — NEVER stored hit flags
 * (BUG-162). Receipts date for the All-Day reels is the day before the reel
 * (today's board isn't resolved when the reel ships).
 *
 * Creativity contract: template pick is (dayOfYear + kind offset) % N —
 * a different caption family every day, deterministic on re-runs (same reel
 * date → same caption, matching the pipeline's re-render semantics).
 *
 * Voice: viewer-friendly tier-2/4 group captions. Only the UNIVERSAL brand
 * rules bind these surfaces (no guarantees, no urgency hype, no "hit(s)"/
 * "partial match", emoji cap) — every template is written clean against
 * them, and the in-app Reels view still runs the full brandLint engine
 * before anything leaves the app. Free All-Day = pure value, no Pro pitch
 * (SOCIAL-13); Pro = never commercial — no pricing, no first-access framing
 * (MKT-82 F4, 2026-10-10).
 */

export interface ReceiptsData {
  date: string;            // the receipts date (ET ISO)
  totalSignals: number;    // signals across all scopes that day
  verifiedCount: number;   // signals with ≥1 observed match
  straightJx: string[];    // jurisdictions with an exact-order match
  boxJx: string[];         // jurisdictions with set-order matches only
  verified30d: number;     // rolling 30-day verified total (window ends at date)
  /**
   * MKT-85 build 2 — the "MKT-84 rule": exact-order matches as DISTINCT DRAW
   * EVENTS keyed on (session, jurisdiction). A draw matched straight by two
   * boards (midday + allday) is ONE event; a jurisdiction straight in both
   * sessions is TWO. Never a row count. Sorted session,jurisdiction.
   */
  straightEvents: StraightEvent[];
  /** every jurisdiction with ANY match (box or straight) — straightJx ∪ boxJx, sorted */
  matchJx: string[];
}

type SbGet = <T = any>(path: string) => Promise<T>;

interface SlateRow { scope: string; slate_date: string; top_k_straights_json: any }
interface HistRow { date_et: string; session: string; jurisdiction: string; comboset_sorted: string; result_digits: string }

function parsePicks(json: any): { comboSet: string; bestOrder: string }[] {
  const arr = typeof json === 'string' ? (() => { try { return JSON.parse(json); } catch { return []; } })() : json;
  if (!Array.isArray(arr)) return [];
  return arr
    .map((p: any) => ({ comboSet: String(p?.comboSet ?? p?.combo_set ?? ''), bestOrder: String(p?.bestOrder ?? p?.best_order ?? '') }))
    .filter(p => p.comboSet);
}

/** allday = ANY draw counts; midday/evening are strict two-bucket sessions. */
function sessionMatches(scope: string, session: string): boolean {
  return scope === 'allday' || session === scope;
}

export function shiftDate(iso: string, days: number): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function fetchReceiptsData(date: string, sbGet: SbGet): Promise<ReceiptsData> {
  const from30 = shiftDate(date, -29);
  // Every graded board counts; `late` only keeps a match out of the FACTS, which say what stood before a draw.
  const [late, bare] = await Promise.all([fetchLate(sbGet, from30, date), fetchBare(sbGet, from30, date)]);
  const slates = await sbGet<SlateRow[]>(
    `/rest/v1/slate_snapshots?select=scope,slate_date,top_k_straights_json&slate_date=gte.${from30}&slate_date=lte.${date}` +
    `&deleted_at=is.null&or=(mode.is.null,mode.neq.zk30)&order=slate_date.asc,id.asc&limit=400`,
  );
  // Paginated with a unique ,id tiebreaker — PostgREST caps GETs at 1000 rows
  // and unordered pagination silently skips/dupes (BUG-163 lesson).
  const hist: HistRow[] = [];
  for (let offset = 0; offset < 10000; offset += 1000) {
    const page = await sbGet<HistRow[]>(
      `/rest/v1/histories?select=date_et,session,jurisdiction,comboset_sorted,result_digits&date_et=gte.${from30}&date_et=lte.${date}` +
      `&order=date_et.asc,id.asc&limit=1000&offset=${offset}`,
    );
    if (!Array.isArray(page) || page.length === 0) break;
    hist.push(...page);
    if (page.length < 1000) break;
  }

  const histByDate = new Map<string, HistRow[]>();
  for (const h of hist) {
    const arr = histByDate.get(h.date_et) ?? [];
    arr.push(h);
    histByDate.set(h.date_et, arr);
  }

  let totalSignals = 0;
  let verifiedCount = 0;
  let verified30d = 0;
  const jxBest = new Map<string, boolean>(); // jurisdiction → sawExact (receipts date only)

  for (const s of slates) {
    const draws = histByDate.get(s.slate_date) ?? [];
    for (const p of parsePicks(s.top_k_straights_json)) {
      const matched = draws.filter(h => h.comboset_sorted === p.comboSet && sessionMatches(s.scope, h.session) && !bare.has(lateKey(s.slate_date, s.scope)));
      if (matched.length > 0) verified30d++;
      if (s.slate_date !== date) continue;
      totalSignals++;
      if (matched.length > 0) {
        verifiedCount++;
        for (const m of matched) {
          const exact = m.result_digits === p.bestOrder;
          jxBest.set(m.jurisdiction, (jxBest.get(m.jurisdiction) ?? false) || exact);
        }
      }
    }
  }

  const straightJx: string[] = [];
  const boxJx: string[] = [];
  for (const [jx, exact] of [...jxBest.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    (exact ? straightJx : boxJx).push(jx);
  }
  const ev = drawEvents(slates.filter(s => s.slate_date === date), histByDate.get(date) ?? [], late);
  return { date, totalSignals, verifiedCount, straightJx, boxJx, verified30d, straightEvents: ev.straightEvents, matchJx: ev.matchJx };
}

/**
 * MKT-85 build 2 — the distinct-draw-event join (the "MKT-84 rule"). One
 * draw = one (session, jurisdiction) key on the day; a pick on two boards
 * matching the same draw is ONE event, the same jurisdiction straight in two
 * sessions is TWO. Shared by the receipts join above and the same-day reader
 * below so the two cannot count differently. Pure.
 */
export function drawEvents(slates: SlateRow[], draws: HistRow[], late: ReadonlySet<string> = new Set()): { straightEvents: StraightEvent[]; matchJx: string[] } {
  const straight = new Map<string, StraightEvent>();
  const matchJx = new Set<string>();
  for (const s of slates) {
    for (const p of parsePicks(s.top_k_straights_json)) {
      for (const h of draws) {
        const session = String(h.session).toLowerCase();
        if (h.comboset_sorted !== p.comboSet || !sessionMatches(s.scope, session) || late.has(lateKey(s.slate_date, s.scope, h.jurisdiction, session))) continue;
        matchJx.add(h.jurisdiction);
        if (h.result_digits === p.bestOrder) straight.set(`${session}|${h.jurisdiction}`, { session, jurisdiction: h.jurisdiction });
      }
    }
  }
  const straightEvents = [...straight.values()].sort((a, b) => a.session.localeCompare(b.session) || a.jurisdiction.localeCompare(b.jurisdiction));
  return { straightEvents, matchJx: [...matchJx].sort((a, b) => a.localeCompare(b)) };
}

/** The receipts join as the v2 assembler's fact input ("yesterday" frame). null in → null out (silence). */
export function receiptsToFacts(r: ReceiptsData | null): CaptionFacts | null {
  if (!r) return null;
  return { straightEvents: r.straightEvents, matchJurisdictions: r.matchJx, frame: 'yesterday' };
}

/**
 * MKT-85 build 2 — verify_midday's SAME-DAY facts, from `histories` (the
 * ledger — never adaptive_tracking's stored flags, BUG-162): today's
 * midday-session draws against BOTH morning boards (midday + allday; MKT-69),
 * as distinct (session, jurisdiction) events. Frame 'sameday' selects the
 * same-day fact forms. A read failure is the caller's cue for silence.
 */
export async function fetchSamedayFacts(date: string, sbGet: SbGet): Promise<CaptionFacts> {
  const slates = await sbGet<SlateRow[]>(
    `/rest/v1/slate_snapshots?select=scope,slate_date,top_k_straights_json&slate_date=eq.${date}&scope=in.(midday,allday)` +
    `&deleted_at=is.null&or=(mode.is.null,mode.neq.zk30)&order=id.asc&limit=20`,
  );
  const hist = await sbGet<HistRow[]>(
    `/rest/v1/histories?select=date_et,session,jurisdiction,comboset_sorted,result_digits&date_et=eq.${date}&order=id.asc&limit=1000`,
  );
  const midday = (Array.isArray(hist) ? hist : []).filter(h => String(h.session).toLowerCase() === 'midday');
  const ev = drawEvents(Array.isArray(slates) ? slates : [], midday, await fetchLate(sbGet, date, date));
  return { straightEvents: ev.straightEvents, matchJurisdictions: ev.matchJx, frame: 'sameday' };
}

// ── formatting helpers ────────────────────────────────────────────────────────

function md(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${parseInt(m, 10)}/${parseInt(d, 10)}`;
}

function fmtJx(jx: string): string {
  return jx === 'ME,NH,VT' ? 'Tri-State' : jx;
}

/** "GA", "GA and TX", "GA, TX and DE", "GA, TX, DE and 4 more" */
function listJx(arr: string[], max = 3): string {
  const names = arr.map(fmtJx);
  const head = names.slice(0, max);
  const extra = names.length - head.length;
  if (extra > 0) return `${head.join(', ')} and ${extra} more`;
  return head.length <= 1 ? (head[0] ?? '') : `${head.slice(0, -1).join(', ')} and ${head[head.length - 1]}`;
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function dayOfYear(iso: string): number {
  const d = new Date(iso + 'T12:00:00Z');
  const jan1 = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - jan1) / 86_400_000);
}

// ── template registry ─────────────────────────────────────────────────────────
// THE standing caption engine for ALL pipeline content (operator directive
// 2026-07-27: every current and future content type requiring captions uses
// this system — never one-off caption strings in a pipeline script).
//
// HOW TO ADD A NEW CONTENT KIND:
//   1. Add one entry to CAPTION_REGISTRY below:
//      - templates: 8+ viewer-friendly variants, clean against the universal
//        tier-2/4 rules (no guarantees/urgency/"hit(s)"; ≤2 emoji)
//      - offset: unique, so kinds never pair the same style on the same day
//      - realNumbers: true ONLY for pro-audience surfaces (operator ruling:
//        real verification numbers are pro-only; everything else stays
//        qualitative — c.pro is null unless realNumbers is set, so a
//        qualitative template CANNOT leak numbers by construction)
//      - fallback: required when realNumbers (used if the receipts fetch fails)
//   2. Nothing else — buildReelCaption() and the publish flow pick it up.

interface ProCtx {
  reelMd: string;
  rcptMd: string;
  t: number;
  v: number;
  jxAll: string[];
  jxCount: number;
  straightJx: string[];
  v30: number;
}

/**
 * Qualitative match description — the free-surface way to "describe
 * yesterday's matches" (operator 2026-07-27) WITHOUT real numbers or state
 * attributions: scale words, spread words, and STRAIGHT MATCH presence only.
 */
interface QualCtx {
  matchPhrase: string;     // "a verified MATCH" / "multiple verified MATCHES" / "a stack of verified MATCHES"
  spreadPhrase: string;    // "" / " across several state boards" / " from coast to coast"
  straightPhrase: string;  // "" / " — one of them a dead-on STRAIGHT MATCH" / " — including dead-on STRAIGHT MATCHES"
}

function makeQualCtx(r: ReceiptsData): QualCtx {
  const jxCount = r.straightJx.length + r.boxJx.length;
  return {
    matchPhrase: r.verifiedCount === 1 ? 'a verified MATCH'
      : r.verifiedCount <= 3 ? 'multiple verified MATCHES'
      : 'a stack of verified MATCHES',
    spreadPhrase: jxCount <= 1 ? '' : jxCount <= 3 ? ' across several state boards' : ' from coast to coast',
    straightPhrase: r.straightJx.length === 0 ? ''
      : r.straightJx.length === 1 ? ' — one of them a dead-on STRAIGHT MATCH'
      : ' — including dead-on STRAIGHT MATCHES',
  };
}

/**
 * MKT-62 — same-day provenance context for verify_midday, the kind whose
 * caption headline IS the gap. Fed by publish-reels from the SAME join the
 * renderer burns into the summary band (scripts/reel-sameday.ts), so the
 * caption's elapsed figure and the pixels' cannot disagree. `straights` gates
 * the STRAIGHT MATCH clause STRUCTURALLY (the verify-free #12 precedent:
 * a false straight claim cannot render regardless of which day the rotation
 * draws that template). Distinct from ReceiptsData on purpose —
 * fetchReceiptsData is all-day-scoped and would describe the wrong board.
 */
export interface SamedayCtx {
  elapsed: string;    // "8h 13m" — fmtGap(gradedAt − publishedAt)
  straights: number;  // deduped midday-session matched rows with hit_straight, BOTH boards (MKT-69)
  straightBoard: 'midday' | 'allday' | 'both' | null; // where the straight(s) sit — the lead line's board word
}

/**
 * MKT-79 — the record reel's stats context. Fed by publish-reels from the
 * FINAL's own container tags (hm_record_*, written by render-record-body from
 * the one summary object that drove the pixels), so {days} {of} {exact}
 * {juris} {range} in the caption cannot disagree with the strip. Distinct
 * from ReceiptsData on purpose: that is a per-day slate∩histories join; this
 * is the track-record screen's 30-day summary (reel-record-stats.ts).
 */
export interface RecordCtx {
  days: number;   // matched days
  of: number;     // window length (30)
  exact: number;  // exact-order matches
  juris: number;  // states & provinces on the record
  range: string;  // "AUG 12 – SEP 10"
}

interface TemplateCtx {
  reelMd: string;        // the content date label, e.g. "7/27"
  pro: ProCtx | null;    // real-numbers context — ONLY for realNumbers kinds
  q: QualCtx | null;     // qualitative context — ONLY for qualitativeReceipts kinds
  sd: SamedayCtx | null; // same-day gap context — ONLY for samedayProvenance kinds
  rec: RecordCtx | null; // record stats — ONLY for recordStats kinds (MKT-79)
  seed: number;
}

/**
 * MKT-66b (2026-09-02, operator) — the MKT-37 topic tags on the PUBLIC-KIND
 * captions. MKT-37 registered #Shorts #DataAnalysis #PatternAnalysis on the
 * YouTube entry only, and Facebook page handoffs take the stored caption
 * verbatim — so the page never carried a tag while Meta's coaching was asking
 * for "data or technology" tags. #Shorts stays YouTube-only (format tag).
 * Ruling unchanged: no lottery / numbers / draw / winning / luck tags, ever.
 * Appended as a trailing line so platformCaption's tag dedupe still sees them.
 */
export const PUBLIC_TAGS = '#DataAnalysis #PatternAnalysis';
const tagged = <T,>(fns: ((c: T) => string)[]): ((c: T) => string)[] =>
  fns.map(f => (c: T) => `${f(c)}\n\n${PUBLIC_TAGS}`);

/**
 * MKT-74 (2026-09-08) — THE FREE-GROUP LINK IS LINE ONE OF EVERY PUBLIC
 * CAPTION. Content agent's ruling (9/8 response, item 1): line one of all
 * 16 public templates is the ONE utility line below, then a blank line, then
 * the delivered body UNCHANGED — so "40+ states and provinces" stays the first
 * SENTENCE of the body (the hook Meta measured at 8s vs 5–6s; never displace
 * it). The link sits above it as a utility line, not as the hook.
 *
 * Why: the funnel analysis measured 0.25% viewer→follow across ~176.7K 2026
 * viewers, and every delivered public template carried `{free_group_url}` as
 * its LAST sentence — character 149–178 of a 216–245-character caption, below
 * the phone fold on every public reel ever posted. ⚠ This is a VISIBILITY
 * change, not a tap: a Reels-description URL is text on most surfaces. The
 * reel's job is to make the viewer tap the PAGE NAME; the pins + FAQ (9/6–9/8)
 * are what they find. Bundled into the 9/9→~9/23 window with those.
 *
 * Mechanics: structural, the delivered strings are untouched. The body's own
 * closing link clause is a utility tail ("Free to read: {url}") — dropped,
 * since line one now says it; a closing sentence that is real prose (>40
 * chars, or pronoun-led like "They're open in the community" / "Ours does")
 * stays in the body with a period. Runs BEFORE tagged() so the tag line stays
 * last. Tier-1 lint has no URL rule; re-verified across all 16 renders.
 */
const LINK_TOKEN = '{free_group_url}';
export const PUBLIC_LINK_LEAD = 'Free board every morning: ';
const linkFirst = <T,>(fns: ((c: T) => string)[], lead: string = PUBLIC_LINK_LEAD): ((c: T) => string)[] =>
  fns.map(f => (c: T) => {
    const s = f(c);
    const at = s.indexOf(LINK_TOKEN);
    if (at < 0) return s;
    const pre = s.slice(0, at);
    const cut = pre.lastIndexOf('. ');
    const clause = cut >= 0 ? pre.slice(cut + 2) : pre;
    const rest = (cut >= 0 ? pre.slice(0, cut + 1) : '').trim();
    const utility = clause.length <= 40 && !/^(they|ours|it|that)\b/i.test(clause);
    const body = utility ? rest : `${rest ? rest + ' ' : ''}${clause.replace(/[:\s—-]*$/, '')}.`;
    return body ? `${lead}${LINK_TOKEN}\n\n${body}` : `${lead}${LINK_TOKEN}`;
  });

/**
 * MKT-68 (2026-09-02, operator) — the Pro CTA on the same-day midday verify.
 * All eight verify_midday captions describe the cover coming off and none of
 * them said where the UNCOVERED board lives. Free group = tier 2, where the
 * price line is sanctioned (MKT-26). The truthful conversion line: the
 * difference between free and Pro is WHEN you see the board, never a
 * different board — never write "Pro signals vs free signals".
 */
// MKT-69: "this board" → "the session boards" — the caption now describes two
// boards (Midday covered, All-Day in full), and the Pro difference is still
// WHEN, never WHAT.
export const MIDDAY_VERIFY_CTA = `Pro reads the session boards uncovered at 8:30 AM, every day, before the draw. ${PRO_PRICE_DISPLAY} — HitMaster ZK Pro.`;

/**
 * MKT-89 (2026-10-16, operator: "up the captions pdf with extreme cta for
 * viewers to join the pro group") — THE HARD SELL on the same-day verify.
 * Replaces the MKT-68 one-liner as the tail of every verify_midday caption:
 * names the Pro-group link (`{pro_url}`, substituted by publish-reels from
 * app_config.social_pro_url — the MKT-77 token; on a fetch failure the link
 * line is dropped WHOLE, never a literal token) and ESCALATES on a straight
 * day, naming the board the exact order sat on (structural gate on
 * `sd.straights` + `sd.straightBoard`, the same gate as the lead line — a
 * false claim cannot render). The truth it sells is still WHEN, never WHAT:
 * Pro saw the same six uncovered at 8:30, hours before the draw; an All-Day
 * straight went up in full for everyone, so that branch sells the covered
 * session boards instead of pretending free never saw it. Discipline: no
 * urgency-hype phrases (`no-urgency-hype` is universal and blocking), no
 * likelihood words (R-B), NO EMOJI (the lead + body already spend the cap of
 * three), no count-led line (R-A). Tier 2 — the free group, where the price
 * and the Pro word are sanctioned (MKT-26).
 */
export const PRO_URL_TOKEN = '{pro_url}';
export function samedayProCta(sd: SamedayCtx | null): string {
  const close = `Join the Pro room: ${PRO_URL_TOKEN}\n${PRO_PRICE_DISPLAY} — HitMaster ZK Pro. Same six for everyone. Pro just stops waiting.`;
  if (!sd || !sd.straights) {
    return `Pro reads all three boards uncovered at 8:30 AM, every day, before the draw. Free waits for the cover to come off.\n${close}`;
  }
  const n = sd.straights;
  const N = cap(numWord(n));
  let open: string;
  if (n === 1) {
    open = sd.straightBoard === 'allday'
      ? `That exact order went up in full this morning, for everyone. The Midday and Evening boards did not: they went up covered, and Pro read them uncovered at 8:30, hours before the draw.`
      : `That exact order went up COVERED in here this morning. Pro read it uncovered at 8:30, hours before it drew.`;
  } else if (sd.straightBoard === 'both') {
    open = n === 2
      ? `Two exact orders today, one on each board. The Midday one went up COVERED in here this morning; Pro read it uncovered at 8:30, hours before it drew. The All-Day one went up in full, for everyone.`
      : `${N} exact orders today, across both boards. The Midday board went up COVERED in here this morning; Pro read it uncovered at 8:30, hours before the draw. The All-Day board went up in full, for everyone.`;
  } else if (sd.straightBoard === 'allday') {
    open = `${N} exact orders on this morning's All-Day board, in full, for everyone. The Midday and Evening boards did not go up that way: they went up covered, and Pro read them uncovered at 8:30, hours before the draw.`;
  } else {
    open = `${N} exact orders on one board this morning, and the free room saw every one of them COVERED. Pro read them uncovered at 8:30, hours before they drew.`;
  }
  const next = n === 1
    ? `Tomorrow's boards go up at 8:30 AM. Pro reads every one of them before the draw. Free waits for the cover to come off.`
    : `Tomorrow's boards go up at 8:30 AM, same six for everyone. Pro reads every one of them before the draw. Free waits for the cover to come off, again.`;
  return `${open}\n${next}\n${close}`;
}
const withProCta = (fns: ((c: TemplateCtx) => string)[]): ((c: TemplateCtx) => string)[] =>
  fns.map(f => (c: TemplateCtx) => `${f(c)}\n\n${samedayProCta(c.sd)}`);

/**
 * MKT-69 (2026-09-02, operator: "the straight hit is always what's
 * important") — THE STRAIGHT LEAD on the same-day family. When either morning
 * board holds a STRAIGHT MATCH, every verify_midday caption OPENS on it,
 * naming the board it landed on; with none, nothing is prepended. Structural
 * gate on `c.sd.straights` (the verify-free #12 precedent) — a false straight
 * claim cannot render whichever template the rotation draws. Tier-2 vocab:
 * STRAIGHT MATCH / exact order; board names are group-legal.
 */
// MKT-89b (2026-10-16, operator: "creatively account for multiple midday verify
// straight matches also in the captions cta") — `straights` counts the deduped
// (board, combo, state) straight rows across BOTH boards (reel-sameday.ts), so
// one exact order drawn in one state that sits on both boards counts TWO: one
// per board. The lead and the CTA read that count: number WORDS, never digits
// (tier 2 has no three-digit rule, but a bare "2" beside "exact order" reads
// like a result); the count is a day's record of what happened, inside the
// line, never a hook or a running total (R-A).
export const NUM_WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six'] as const;
export const numWord = (n: number): string => NUM_WORD[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function samedayStraightLead(sd: SamedayCtx | null): string {
  if (!sd || !sd.straights) return '';
  const n = sd.straights;
  if (n === 1) {
    const where = sd.straightBoard === 'both' ? "both of this morning's boards"
      : sd.straightBoard === 'allday' ? "this morning's All-Day board"
      : "this morning's Midday board";
    return `STRAIGHT MATCH ⚡ Exact order, on ${where} — graded the same afternoon.\n`;
  }
  const where = sd.straightBoard === 'both'
    ? (n === 2 ? "one on each of this morning's boards" : "across both of this morning's boards")
    : sd.straightBoard === 'allday' ? "on this morning's All-Day board"
    : "on this morning's Midday board";
  return `STRAIGHT MATCH ×${n} ⚡ ${cap(numWord(n))} exact orders, ${where} — graded the same afternoon.\n`;
}
const straightLed = (fns: ((c: TemplateCtx) => string)[]): ((c: TemplateCtx) => string)[] =>
  fns.map(f => (c: TemplateCtx) => `${samedayStraightLead(c.sd)}${f(c)}`);

interface KindSpec {
  offset: number;
  realNumbers: boolean;            // templates see counts/states (PRO surfaces only)
  qualitativeReceipts?: boolean;   // templates see descriptor words, never numbers
  samedayProvenance?: boolean;     // templates see the same-day gap (verify_midday only)
  recordStats?: boolean;           // templates see the 30-day record stats (record_public only, MKT-79)
  templates: ((c: TemplateCtx) => string)[];
  fallback?: (reelMd: string) => string;   // used when receipts are needed but unavailable
}

/** "— including a STRAIGHT MATCH in GA" / "…MATCHES in GA and TX" / "" */
function straightLine(c: ProCtx): string {
  if (c.straightJx.length === 0) return '';
  return c.straightJx.length === 1
    ? ` — including a STRAIGHT MATCH in ${fmtJx(c.straightJx[0])}`
    : ` — including STRAIGHT MATCHES in ${listJx(c.straightJx, 2)}`;
}

/** Yesterday-credibility line, real numbers (pro only). Handles 0-match days. */
function credLine(c: ProCtx, seed: number): string {
  if (c.v > 0) {
    const opts = [
      `Yesterday's receipts: ${c.v} of ${c.t} signals verified across ${c.jxCount} ${plural(c.jxCount, 'state', 'states')}${straightLine(c)}.`,
      `Yesterday the board verified ${c.v} ${plural(c.v, 'signal', 'signals')} in ${listJx(c.jxAll)}${straightLine(c)}.`,
      `${c.rcptMd} closed with ${c.v} verified ${plural(c.v, 'match', 'matches')}${straightLine(c)}.`,
    ];
    return opts[seed % opts.length];
  }
  // STAT-01 Phase 6 (2026-09-21, R-A): the zero-match day no longer reaches
  // for the 30-day total — a miss day says so and points at the record.
  return `Yesterday's board went on the record with no match — the misses stay on it, same as the matches.`;
}

/**
 * MKT-13 — session-wave (Midday / Evening) PRO captions.
 *
 * Built from one factory rather than two hand-written blocks: the two sessions
 * differ only in the board's name and when it lands, and 16 near-identical
 * templates would drift apart on the first edit. Offsets stay UNIQUE per kind,
 * so the same day never draws the same template family for midday, evening and
 * all-day — the three pro posts read as three different messages.
 *
 * Pro-only by content strategy (see scripts/reel-scopes.ts): the free group gets
 * session drops REDACTED, so there is no free session caption kind to write.
 *
 * Session words ("Midday"/"Evening") are safe here — brandLint treats session
 * labels as strict-tier only (public page / cross-posts), and these are group
 * captions. Real numbers are allowed because this is a pro surface.
 */
/**
 * MKT-90 (2026-10-16, operator: "the pro reels need to explicitly represent
 * that they can only be seen daily by being a member of the facebook pro
 * group") — THE ROOM'S LINE closes every SESSION Pro caption (midday_pro,
 * evening_pro; never allday_pro — its board is the free room's full board
 * too). Identity, not a sale: no price, no upgrade word, no first-access
 * phrase (tier 4, MKT-82 F4). The same cut sometimes lands in the free room
 * on loan; the line still reads true there, which is the point. Appended
 * after the credLine so the delivered bodies stay verbatim.
 */
const withProRoomLine = (fns: ((c: TemplateCtx) => string)[]): ((c: TemplateCtx) => string)[] =>
  fns.map(f => (c: TemplateCtx) => `${f(c)}\n\n${PRO_ROOM_CAPTION_LINE}`);

function sessionProKind(label: string, when: string, offset: number): KindSpec {
  return {
    offset,
    realNumbers: true,
    fallback: m => `The ${m} ${label} board, posted before the draw. Six signals straight from the engine, in full detail. 📊` + `\n\n${PRO_ROOM_CAPTION_LINE}`,
    templates: withProRoomLine([
      c => `Pro first look 💎 The ${label} board for ${c.reelMd} is on your screen before ${when}. ${credLine(c.pro!, c.seed)}`,
      c => `${c.reelMd} ${label}: six signals, full detail, posted early as always. ${credLine(c.pro!, c.seed)}`,
      c => `Your ${label} board is live — all six signals for ${c.reelMd}, nothing held back. ${credLine(c.pro!, c.seed)}`,
      c => `Ahead of ${when}: the complete ${label} six for ${c.reelMd} 💎 ${credLine(c.pro!, c.seed)}`,
      c => `${label} intelligence for ${c.reelMd} just landed — six signals built from national pattern data. ${credLine(c.pro!, c.seed)}`,
      c => `First in, as always: ${c.reelMd}'s ${label} board, all six signals in full. ${credLine(c.pro!, c.seed)}`,
      c => `The ${label} session board for ${c.reelMd} is yours now, in complete detail 💎 ${credLine(c.pro!, c.seed)}`,
      c => `Six ${label} signals for ${c.reelMd}, straight from the engine and graded in the open tomorrow. ${credLine(c.pro!, c.seed)}`,
      // MKT-37 — templates 9-12, delivered 2026-07-31 ({scope} → label).
      () => `${label} board is set. Six signals ranked and stamped ahead of the draw.`,
      () => `${label}: six signals, four measures behind each. First look, same as always.`,
      () => `Published before the ${label} draw, graded at sunup. That order is the whole method. ⚡`,
      () => `${label} board's live — ranked, explained, on the record.`,
    ]),
  };
}

/**
 * MKT-26 — free-group session (Midday / Evening) captions.
 *
 * THE INVERSE CASE TO `allday_free`, and they must not inherit from it.
 * `allday_free` is bound by SOCIAL-13's no-Pro-pitch rule because it IS the
 * value gift — the free group gets that board in full. These two are the
 * opposite: the free group gets the session boards REDACTED, so these captions
 * exist to name the withholding and sell the gap. A redacted reel whose caption
 * does not say why it is redacted reads as broken, not as a teaser.
 *
 * PRICING IS SANCTIONED HERE, and this is the only caption kind where that is
 * true. brandLint §6 bars pricing on tier 1/3 (public/cross-post) and on tier 4
 * (Pro — they already bought); the free group is tier 2, "the only surface where
 * pricing is allowed". Carried in half the set rather than all eight so the room
 * is not read the same price eight days running.
 *
 * QUALITATIVE, with no receipts dependency — matching `allday_free` rather than
 * `verify`. These are slate reels that ship in the morning against an ungraded
 * board, and the numbers-are-pro-only ruling (2026-07-27) rules out the real
 * counts regardless. No receipts read means no fallback path to get wrong.
 *
 * "DIGITS", never "numbers": §5 bars *numbers* as a product noun — the product
 * noun is signals, always — so the withheld values are digits, which is the
 * system's own term for them. Same correction the Phase 1 endcard copy carries.
 */
/**
 * MKT-77 addendum (operator, 2026-09-09): "the free midday and evening reels
 * captions should have the correct funnel link." Inside the FREE room the
 * funnel is Pro, so line one of every free SESSION caption is the Pro-group
 * link, in the endcard's own delivered words ("PRO READS THESE DIGITS BEFORE
 * THE DRAW"), then a blank line, then the delivered body verbatim — the
 * MKT-74 shape (a link below the fold is invisible). `{pro_url}` is
 * substituted at PUBLISH from app_config.social_pro_url (publish-reels), so a
 * URL change never touches a template. Tier 2: the price stays legal here.
 * ⛔ FREE SESSION KINDS ONLY — allday_free is PURE VALUE (SOCIAL-13, no Pro
 * pitch) and must never take this lead; verify's free draft is not a drop.
 */
export const PRO_LINK_TOKEN = '{pro_url}';
export const FREE_SESSION_LINK_LEAD = 'Pro reads these digits before the draw: ';
const proLinkFirst = <T,>(fns: ((c: T) => string)[]): ((c: T) => string)[] =>
  fns.map(f => (c: T) => `${FREE_SESSION_LINK_LEAD}${PRO_LINK_TOKEN}\n\n${f(c)}`);

function sessionFreeKind(label: string, when: string, offset: number): KindSpec {
  return {
    offset,
    realNumbers: false,
    templates: proLinkFirst([
      c => `The ${label} board for ${c.reelMd} is up 🔆 You get the whole breakdown — signal strength, confidence, the reasoning behind each one. The digits stay covered here.`,
      c => `Six ${label} signals for ${c.reelMd}, methodology wide open and digits covered. Pro reads the same board in full at ${PRO_PRICE_DISPLAY}.`,
      c => `Here's how the ${label} board reads for ${c.reelMd}: every signal's pattern breakdown, in the open. The digits themselves are the Pro side of the line 💎`,
      c => `${c.reelMd} ${label}: the reasoning is yours, the digits are covered. Pro sees all six in full detail — ${PRO_PRICE_DISPLAY}, same board, nothing masked.`,
      c => `The ${label} board lands before ${when} 📊 This room sees the structure — signal strength, confidence, state coverage. Pro sees the digits.`,
      c => `Watch the ${label} six get built for ${c.reelMd} — pair analysis, co-occurrence, draw-gap consistency, all of it. Digits covered; Pro reads them straight through at ${PRO_PRICE_DISPLAY}.`,
      c => `Every ${label} signal for ${c.reelMd} shows its work. What's covered is the digits — that's the line between this room and Pro 💎 ${PRO_PRICE_DISPLAY}.`,
      c => `${label} intelligence for ${c.reelMd}, posted before ${when}. Full methodology in the open, digits covered. The complete six live in Pro.`,
      // MKT-37 — templates 9-12, delivered 2026-07-31 ({scope} → label; pricing
      // sanctioned at tier 2, carried in 9 and 12 per the delivered set).
      () => `${label} board is up — ranked, explained, digits covered. Pro reads them before the draw. ${PRO_PRICE_DISPLAY}.`,
      () => `You're seeing the whole method here: six signals, four measures each. The digits stay covered on this one — Pro has them now.`,
      () => `Everything but the digits. Cover comes off in the morning for everyone; Pro isn't waiting.`,
      () => `${label} signals ranked and explained. The values are the gap — that's what Pro closes. ${PRO_PRICE_DISPLAY}.`,
    ]),
  };
}

const CAPTION_REGISTRY = {
  // FREE verify draft — describes yesterday's matches CREATIVELY but
  // qualitatively (scale/spread/straight-presence words, never counts or
  // states — the numbers-pro-only ruling holds).
  verify: {
    offset: 0,
    realNumbers: false,
    qualitativeReceipts: true,
    fallback: m => `Receipts are in 🧾 ${m}'s signals, graded against the real results in the open. Watch the tape, then check your own state.`,
    templates: [
      c => `Receipts are in 🧾 ${c.reelMd} put ${c.q!.matchPhrase} on the record${c.q!.spreadPhrase}${c.q!.straightPhrase}. Watch the tape, then check your state.`,
      c => `The tape doesn't lie: ${c.q!.matchPhrase} verified${c.q!.spreadPhrase} on ${c.reelMd}${c.q!.straightPhrase}. The reel is the receipt. 📊`,
      c => `${c.reelMd}, graded: ${c.q!.matchPhrase}${c.q!.spreadPhrase}${c.q!.straightPhrase}. Posted before the results, checked after — always in the open.`,
      c => `Last night's board came back with ${c.q!.matchPhrase}${c.q!.spreadPhrase}${c.q!.straightPhrase} 🧾 Breakdown's in the reel.`,
      c => `Grade day: ${c.reelMd} closed with ${c.q!.matchPhrase}${c.q!.spreadPhrase}${c.q!.straightPhrase}. Pull your state's results and compare.`,
      c => `Scoreboard check 📊 ${c.q!.matchPhrase} on ${c.reelMd}'s board${c.q!.spreadPhrase}${c.q!.straightPhrase}. Tomorrow's signals drop in the morning.`,
      c => `The record grew again: ${c.q!.matchPhrase} from ${c.reelMd}${c.q!.spreadPhrase}${c.q!.straightPhrase}. Watch it verified, board by board. 🧾`,
      c => `Signals in, results in, ${c.q!.matchPhrase} out${c.q!.spreadPhrase}${c.q!.straightPhrase} — that's ${c.reelMd} on the record. 📊`,
      // MKT-37 — delivered 2026-07-31. The originally-delivered #9 ("Grade
      // day: {date} closed with…") duplicated shipped template 5 verbatim
      // once its scale words went through makeQualCtx and was NOT
      // registered; the REPLACEMENT below arrived same day and completes
      // the set at 12. Scale words wired to QualCtx so no line can
      // overclaim on a 1-match day.
      c => {
        const m = c.q!.matchPhrase;
        return `Every signal on yesterday's board went up before the draw and got checked after. ${m.charAt(0).toUpperCase()}${m.slice(1)}${c.q!.spreadPhrase}. That's the whole method, in public.`;
      },
      c => `Yesterday's board, checked in the open — ${c.q!.matchPhrase}${c.q!.spreadPhrase}. The record's public for a reason. 🧾`,
      () => `We published these before the draw. Here's how they graded, every row.`,
      // Delivered #12 is CONDITIONAL on a straight by order — gated
      // STRUCTURALLY: straightPhrase is non-empty ONLY when the verified
      // record contains one (makeQualCtx), so a false straight claim cannot
      // render regardless of which day the rotation draws this.
      c => `Receipts for ${c.reelMd}: ${c.q!.matchPhrase}${c.q!.spreadPhrase}${c.q!.straightPhrase}. Check it yourself.`,
    ],
  },
  // PRO verify draft — the same reel, full precision: counts, states,
  // STRAIGHT MATCH attributions. (30-day totals RETIRED 9/21 — STAT-01 Phase 6 R-A.)
  verify_pro: {
    offset: 2,
    realNumbers: true,
    fallback: m => `Pro receipts for ${m}: every signal graded against observed outcomes, board by board, in the reel. 🧾`,
    templates: [
      c => `Pro receipts, full detail: ${c.pro!.v} of ${c.pro!.t} signals verified on ${c.pro!.rcptMd} across ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')}${straightLine(c.pro!)}. 🧾`,
      c => `${c.pro!.rcptMd}, graded: ${c.pro!.v} verified ${plural(c.pro!.v, 'MATCH', 'MATCHES')} — ${listJx(c.pro!.jxAll)}${straightLine(c.pro!)}. The tape's in the reel.`,
      c => `Numbers on the table: ${c.pro!.v}/${c.pro!.t} verified in ${listJx(c.pro!.jxAll)}${straightLine(c.pro!)}. Graded the same way every day, misses included. 💎`,
      c => `${c.pro!.rcptMd} closed at ${c.pro!.v} verified across ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')}${straightLine(c.pro!)}. Full breakdown, board by board.`,
      c => `Your receipts: ${c.pro!.v} of ${c.pro!.t} signals matched on ${c.pro!.rcptMd}${straightLine(c.pro!)}. Every day goes on the record, match or miss. 💎`,
      c => `On the record for ${c.pro!.rcptMd}: ${c.pro!.v} verified in ${listJx(c.pro!.jxAll)}${straightLine(c.pro!)}. Watch it graded in the open.`,
      c => `Graded in full: ${c.pro!.v} ${plural(c.pro!.v, 'MATCH', 'MATCHES')} across ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')} on ${c.pro!.rcptMd}${straightLine(c.pro!)}. 🧾`,
      c => `${c.pro!.v} verified, ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')}, zero spin${straightLine(c.pro!)} — ${c.pro!.rcptMd}'s tape inside.`,
      // MKT-37 — templates 9-12, delivered 2026-07-31. {n_straight} clauses
      // render ONLY when a straight exists — "including 0 STRAIGHT" is a
      // sentence no receipts caption should ever say.
      c => `Graded in full: ${c.pro!.v} ${plural(c.pro!.v, 'MATCH', 'MATCHES')} across ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')} on ${c.pro!.rcptMd}${c.pro!.straightJx.length ? `, including ${c.pro!.straightJx.length} STRAIGHT` : ''}. Draw by draw below. 🧾`,
      c => `${c.pro!.rcptMd} receipts: ${c.pro!.v} ${plural(c.pro!.v, 'MATCH', 'MATCHES')} on the board we published the morning before. Every row checked against the draw results.`,
      c => `Yesterday's record — ${c.pro!.v} ${plural(c.pro!.v, 'MATCH', 'MATCHES')} across ${c.pro!.jxCount} ${plural(c.pro!.jxCount, 'state', 'states')}${c.pro!.straightJx.length ? `, ${c.pro!.straightJx.length} of them dead-on` : ''}. On the record, like every day.`,
      c => `Published first, graded after. ${c.pro!.rcptMd}: ${c.pro!.v} ${plural(c.pro!.v, 'MATCH', 'MATCHES')}${c.pro!.straightJx.length ? `, ${c.pro!.straightJx.length} STRAIGHT` : ''}, all attributed. ⚡`,
    ],
  },
  // Qualitative by ruling; pure value, no Pro pitch (SOCIAL-13).
  allday_free: {
    offset: 3,
    realNumbers: false,
    templates: [
      c => `Today's All-Day board is live 🔆 Six signals, every session, coast to coast. Run your state against the reel.`,
      c => `Fresh six for ${c.reelMd} — one board covering day and night sessions. Full breakdown above ⬆️`,
      c => `The engine doesn't sleep 📊 ${c.reelMd}'s six All-Day signals are posted. Grade us yourself tomorrow — every outcome goes on the record.`,
      c => `New day, new board: six pattern signals for ${c.reelMd}, live now. Yesterday's tape is already graded in the open.`,
      c => `All-Day intelligence for ${c.reelMd} just dropped — six signals built from national pattern data, verified in the open every morning after.`,
      c => `Six signals. 40+ states & provinces. One reel 🎬 ${c.reelMd}'s All-Day board is up — watch the signal-by-signal breakdown.`,
      c => `${c.reelMd}'s All-Day drop is in. Watch all six signals, find your state, and check the receipts tomorrow.`,
      c => `Board's set for ${c.reelMd} ☀️🌙 Six All-Day signals covering both sessions — the breakdown's in the reel.`,
      // MKT-37 — templates 9-12, delivered 2026-07-31 (pure value, SOCIAL-13).
      () => `Full board, free: six signals ranked, with the reasoning behind every one. Grade it against tomorrow's receipts.`,
      () => `Six signals, four measures each, nothing held back. This is the whole method.`,
      () => `Today's board is yours — ranked, explained, published before the draw. Come back in the morning and check the work.`,
      () => `Every signal shows why it ranked where it did. That's the part most methods never show. ⚡`,
    ],
  },
  // The ONLY realNumbers kind: never commercial — no pricing, no first-access
  // framing (MKT-82 F4, 2026-10-10; brandLint tier-4 rule is BLOCKING).
  allday_pro: {
    offset: 5,
    realNumbers: true,
    fallback: m => `The ${m} All-Day board, posted before the draw. Six signals straight from the engine, in full detail. 📊`,
    templates: [
      c => `Pro first look 💎 ${c.reelMd}'s All-Day six are on your board before anywhere else. ${credLine(c.pro!, c.seed)}`,
      c => `You see it first: the ${c.reelMd} All-Day board, all six signals in full detail. ${credLine(c.pro!, c.seed)}`,
      c => `Early access delivered — six All-Day signals for ${c.reelMd}, straight from the engine. ${credLine(c.pro!, c.seed)}`,
      c => `The ${c.reelMd} board is yours before the crowd 💎 Six signals, both sessions covered. ${credLine(c.pro!, c.seed)}`,
      c => `First in, as always: ${c.reelMd}'s All-Day intelligence, all six signals in full. ${credLine(c.pro!, c.seed)}`,
      c => `Pro drop for ${c.reelMd} is live — six signals, complete detail, zero waiting. ${credLine(c.pro!, c.seed)}`,
      c => `Your head start for ${c.reelMd} 💎 The full All-Day six, posted here first. ${credLine(c.pro!, c.seed)}`,
      c => `Before the rest of the room sees the board: ${c.reelMd}'s six All-Day signals, full breakdown inside. ${credLine(c.pro!, c.seed)}`,
      // MKT-37 — templates 9-12, delivered 2026-07-31.
      () => `Board's up. Six signals ranked, every one time-stamped before the first draw. Reasoning included, as always. ⚡`,
      () => `Today's six are live — energy, momentum, pattern and consistency scored across 40+ states & provinces. You see them first.`,
      () => `Ranked, explained, locked. Nothing changes after the stamp — that's the whole point of publishing early.`,
      () => `The engine ran overnight. Six signals out, first look yours. 🤠`,
    ],
  },
  // MKT-13 session wave — offsets 7 and 11 keep all three pro kinds (5/7/11) on
  // different templates the same day.
  midday_pro: sessionProKind('Midday', 'the daytime boards run', 7),
  evening_pro: sessionProKind('Evening', 'tonight’s boards run', 11),
  // MKT-26 free-group session wave.
  //
  // ⚠ WHAT ACTUALLY HAS TO BE DISTINCT IS `offset % templates.length`, not the
  // offset — the index is `(dayOfYear + offset) % N`.
  //
  // ⚠ RE-VERIFIED AT 12 (MKT-37 grew the sets 8 → 12; verify-free reached 12
  // on 2026-07-31 when the #9 replacement arrived — its first delivery
  // duplicated a shipped line; allday_public stays 8). The sets that share a
  // FAMILY, mod their length 12:
  //   pro trio     — allday_pro 5, midday_pro 7, evening_pro 11: pairwise
  //                  distinct, so the three pro posts never read as the same
  //                  message on one day. HOLDS with no re-spacing.
  //   free sessions — midday_free 17→5, evening_free 22→10: distinct. HOLDS.
  // New harmless cross-FAMILY coincidence at 12: midday_free (5) lands beside
  // allday_pro (5) — different template arrays, same class as the documented
  // evening_pro/allday_free collision at 8 below.
  //
  // (Historical, at 8: evening_pro's 11 landed on 3 alongside allday_free —
  // harmless, different arrays — which is why the rule is stated properly here
  // rather than left as "offsets are unique".)
  midday_free: sessionFreeKind('Midday', 'the daytime boards run', 17),
  evening_free: sessionFreeKind('Evening', 'tonight’s boards run', 22),
  /**
   * MKT-16 / MKT-24 Phase 2 — the PUBLIC kind. The eight templates are the
   * DELIVERED set (content agent, MKT-24 work order 2026-07-29), registered
   * verbatim now that the kind exists — writing them was safe then, registering
   * them waited for this change.
   *
   * ⚠ TIER 1 DISCIPLINE, not the group rules every other kind is written to:
   * these go to public platforms, so the full strict lint applies — no digits,
   * no state names, no match counts, no session words, no pricing, no Pro CTA.
   * Funnel-to-Free only; methodology-forward because TikTok and YouTube both
   * penalise prediction framing and education framing is the reach strategy.
   * All eight verified through the real lintCaption(…, 1) — MKT-24 recorded it,
   * re-run at registration.
   *
   * MKT-67 (2026-09-02): content agent's REPLACEMENT family ("the concrete
   * number goes in the first eight words") — supersedes MKT-16's set and the
   * MKT-66 rewrite wholesale; {free_group_url} substituted at publish like
   * verify_public. PUBLIC_TAGS still appended via tagged().
   * MKT-66 (2026-09-02): every template now LEADS with the scale line — Meta's
   * page analytics measured "40+ states" holding attention 3s longer than the
   * "Analysis published before" opener, which was retired. Still eight, still
   * static, still tier-1 (re-linted at registration).
   *
   * STATIC BY DESIGN: no template renders the date or any receipt datum, so
   * there is no receipts dependency and no fallback path to get wrong. Rotation
   * still applies (dayOfYear + offset).
   *
   * Offset 4 — the ONE free residue mod 8: verify 0, verify_pro 2,
   * allday_free 3, allday_pro 5, midday_pro 7, evening_pro 11→3,
   * midday_free 17→1, evening_free 22→6. What must be distinct is
   * `offset % templates.length` (see the MKT-26 note above).
   */
  allday_public: {
    offset: 4,
    realNumbers: false,
    templates: tagged(linkFirst([
      () => `Six signals. 40+ states and provinces. Scored overnight, published before the first draw. Every one shows its reasoning — energy, momentum, pattern, consistency. The full board is free: {free_group_url}`,
      () => `40+ states and provinces, scored every night. Six signals come out ranked, stamped before the draw. Nothing gets edited after. That's the whole discipline. Free to read: {free_group_url}`,
      () => `Four measures. Six signals. Published before the draw, every single morning. Energy, momentum, pattern and consistency — scored across 40+ states and provinces. The full board is free: {free_group_url}`,
      () => `Six ranked signals, out before the first draw of the day. Scored across 40+ states and provinces overnight, with the reasoning shown on every one. Free in our community: {free_group_url}`,
      () => `Scored across 40+ states and provinces. Six signals, ranked, before anyone draws anything. Then graded against the draw results the next morning, in public. Read it free: {free_group_url}`,
      () => `Six signals a day. Four measures behind each one. 40+ states and provinces. Published before the draw and checked after it — that order is the method. Free: {free_group_url}`,
      () => `This is what pattern analysis looks like at scale: 40+ states and provinces, scored nightly, six signals published before the draw. The full board is free: {free_group_url}`,
      () => `Every night the engine reads 40+ states and provinces. Every morning six signals go up, ranked and stamped. The reasoning is shown on all six. Nothing is edited after. Free to check: {free_group_url}`,
    ])),
  },
  /**
   * MKT-40 — verify_public: the grading half of the public pair. The eight
   * DELIVERED templates (content agent 2026-07-31,
   * docs/verify_public_copy_delivery_2026-07-31.md), registered verbatim.
   * Tier-1 discipline, stricter than the free verify draft: NO match counts,
   * NO state names, NO digits, NO match-type vocabulary — these describe the
   * RITUAL and invite the audit. #5 is the ONE that names the masking (the
   * deliberate 1-in-8 dose — more and the cut reads as withholding).
   *
   * `{free_group_url}` is substituted at PUBLISH time from
   * app_config.social_free_group_url (publish-reels), so the stored drafts
   * are final text everywhere they surface. STATIC otherwise: no receipts
   * dependency, no fallback path to get wrong.
   *
   * Offset 6 — free residue mod 8 among the 8-length sets (allday_public
   * holds 4); distinct from verify (0) and verify_pro (2) mod 12 is not the
   * binding rule (different families), but 6 avoids those too.
   */
  /**
   * MKT-62 — verify_midday: the SAME-DAY MIDDAY VERIFY (free group only by
   * ruling; manual trigger; rare). The EIGHT DELIVERED templates (2026-08-19,
   * written against the built 8/19 reel per work order item 11), registered
   * verbatim — they REPLACE the three provisional operator lines. The
   * headline datum is the ELAPSED GAP (`c.sd.elapsed`, "8h 13m"), fed by
   * publish-reels from the renderer's own provenance join (reel-sameday.ts).
   *
   * FACTUAL GATES: #3's "dead-on STRAIGHT MATCH" clause renders ONLY when the
   * graded board holds one (c.sd.straights — the structural-gate precedent
   * from verify-free #12); every other match line is qualitative. The kind
   * itself guarantees ≥1 match (renderer precondition 6), so "Verified MATCH"
   * can stand unconditionally. No counts, no states: numbers stay pro-only
   * and this kind has no pro caption.
   *
   * PRICING IS SANCTIONED (free group = tier 2, the one surface where it is)
   * and carried in five of eight, matching the endcard's price line. Session
   * word "Midday" is group-legal (strict tiers only bar it). Receipts are NOT
   * consumed — fetchReceiptsData is all-day-scoped and would describe the
   * wrong board; sd is this kind's whole data need.
   *
   * FALLBACK (sd unavailable — e.g. --captions-only after the window moved):
   * the gap-less line below; never a literal "{elapsed}".
   *
   * Offset 9 → residue 1 mod 8: distinct within the 8-length family
   * (allday_public 4, verify_public 6) — the rule is offset % templates.length
   * (MKT-26 note above).
   */
  verify_midday: {
    offset: 9,
    realNumbers: false,
    samedayProvenance: true,
    // MKT-69 (2026-09-02, operator): the family REWRITTEN for TWO boards —
    // the Midday board (went up COVERED) and the All-Day board (went up IN
    // FULL), both graded against the midday draws the same afternoon — and
    // every template OPENS on the STRAIGHT MATCH when one exists
    // (`straightLed`, structurally gated). Same eight slots, same offset,
    // same voice as the delivered 8/19 set; copy PROVISIONAL pending the
    // content agent's pass (handoff v5.6 §G.10(c)). "Pro vs free signals"
    // stays FALSE and unwritten: the difference is WHEN, never WHAT.
    fallback: () => `Same-day receipts 🧾 This morning's boards — Midday covered, All-Day in full — graded against today's midday results before the evening session. The reel is the receipt.` + `\n\n${samedayProCta(null)}`,
    templates: withProCta(straightLed([
      c => `Posted this morning. Graded this afternoon. 🧾⚡\n${c.sd!.elapsed} between the boards going up and the midday results coming in — and we checked them in the open, same day.\nThe Midday board goes up covered in here; the All-Day board goes up in full. Those covered digits come off the next morning for everybody. ZK Pro reads them before the draw, all three sessions. ${PRO_PRICE_DISPLAY}.`,
      c => `Same-day receipts 🧾\nYou saw this morning's boards go up — All-Day in full, Midday covered. Here they are, graded against the midday draws ${c.sd!.elapsed} later — before the evening draw, not tomorrow.\nThat gap is the whole thing. ZK Pro closes it on every session. ${PRO_PRICE_DISPLAY}.`,
      c => `We didn't wait until tomorrow ⚡\nThis morning's boards, checked against the midday draw results and posted back to you the same day. ${c.sd!.elapsed}, start to finish.\nVerified MATCH on the boards${c.sd!.straights > 1 ? ` — with ${numWord(c.sd!.straights)} dead-on STRAIGHT MATCHES in there` : c.sd!.straights ? ' — with a dead-on STRAIGHT MATCH in there' : ''}. Check the timestamps yourself.`,
      c => `The cover comes off early today 🧾⚡\nMidday board published covered this morning, All-Day board in full — both graded this afternoon, ${c.sd!.elapsed} apart. Same six signals per board, same stamp, nothing edited in between.\nFree sees the Midday digits now because it already drew. Pro saw them before it did. ${PRO_PRICE_DISPLAY}.`,
      c => `This is a rare one 🤠\nMost days you get yesterday's receipts. Today you get this morning's — both boards graded ${c.sd!.elapsed} after they published, in the open, same as always.\nAnalysis first. Receipts after. Just faster.`,
      c => `Timestamps don't lie 🧾\nPUBLISHED this morning · GRADED this afternoon · ${c.sd!.elapsed} between them. Every signal on both boards went up before the draw and got checked after it.\nThe full method's free in here. The timing is what Pro buys. ${PRO_PRICE_DISPLAY}.`,
      c => `Extended receipts — midday draws, same day ⚡\nBoth boards went up this morning. The midday draws happened. Here's the grading, ${c.sd!.elapsed} later, before the evening boards even land.\nVerified MATCH, checked against the draw results.`,
      // #8 keeps the 8/20 content-agent headline (echoes the sameday
      // carrier's closing VO line; the repetition is design).
      c => `Same day. Not tomorrow. 🧾⚡\nThis morning's boards, graded and posted back ${c.sd!.elapsed} later. You watched the Midday board go up covered — now you can see how both landed.\nZK Pro doesn't wait for the cover to come off. ${PRO_PRICE_DISPLAY}.`,
    ])),
  },
  verify_public: {
    offset: 6,
    realNumbers: false,
    templates: tagged(linkFirst([
      () => `40+ states and provinces, checked draw by draw. Yesterday's six signals, graded against the draw results. Published before. Verified after. The full record is free: {free_group_url}`,
      () => `Six signals published yesterday. Every one checked this morning against the draw results, in public. Across 40+ states and provinces. Read the record free: {free_group_url}`,
      () => `Scored across 40+ states and provinces. Published before the draw, graded the next morning where anyone can see it. That order is the only thing that makes a record worth reading: {free_group_url}`,
      () => `Yesterday's board, checked draw by draw across 40+ states and provinces. Every signal we published, graded against what actually drew — including the ones that missed. Free to read: {free_group_url}`,
      () => `Four measures, six signals, 40+ states and provinces — and a record checked every single morning. The values are covered here. They're open in the community: {free_group_url}`,
      () => `We grade our own analysis in public, across 40+ states and provinces, every morning. No edits, no retroactive claims, misses included. See the full record free: {free_group_url}`,
      () => `40+ states and provinces. Six signals a day. Every one checked the next morning against the draw results. Most methods never show what happened next. Ours does: {free_group_url}`,
      () => `Yesterday's six, graded. Scored across 40+ states and provinces, published before the draw, checked after it. The whole record is free: {free_group_url}`,
    ])),
  },
  /**
   * MKT-79 — record_public: THE DAILY TRACK RECORD REEL (public, tier 1).
   *
   * ⚠ PROVISIONAL FAMILY. The work order says the eight delivered captions
   * are to be registered UNCHANGED — but the message that carried them did
   * not reach the build session (the order was pasted twice, without them),
   * and no copy of them exists in the repo or the handoff. These eight are
   * the build session's own, written to the order's slot spec and tier-1
   * discipline, so the kind can ship 9/12 with a lint-clean caption; the
   * delivered eight REPLACE them verbatim the moment they are pasted (one
   * array edit, re-lint at registration). Recorded in MASTER_AUDIT MKT-79
   * and handoff §G as OWED.
   *
   * Slots: {days} {of} {exact} {juris} {range} — wired from the FINAL's own
   * container tags (the SAME source as the render), never re-computed here.
   * Tier 1: no digits-as-values (every figure is a two-digit count in
   * statistical context), no state names, no session words, no "straight"/
   * "box" — EXACT-ORDER is the shipped tier-1 relabel. {free_group_url} via
   * linkFirst (line one) + PUBLIC_TAGS via tagged(), like the other publics.
   *
   * FALLBACK (tags unavailable — e.g. --preview before assembly): a static
   * line with no figures; never a literal "{days}".
   *
   * Offset 3 → residue 3 mod 8: distinct within the 8-length family
   * (allday_public 4, verify_public 6, verify_midday 9→1). Coincides with
   * allday_free (3 mod 12) — different family, the documented harmless class.
   */
  // STAT-01 Phase 6 (content agent, 2026-09-21) — THE RECORD FAMILY, re-ruled
  // after the NULL result. The "{days} of {of} days matched" family is
  // RETIRED: no aggregate match count is ever a hook, headline or selling
  // line (R-A), and no line implies the six are likelier to draw (R-B). What
  // 2026-12-16 (operator): "posted before the draw" is off this family: the thirty days may hold a board completed late.
  // stands (R-C): graded the same day · 42 states &
  // provinces · every match and every miss on the record · same six for
  // everyone. Template 1 is the agent's line verbatim; the rest vary it
  // under the same rule. No figures, no range — the strip carries the record.
  // recordStats stays true so the caption step still asserts the FINAL's
  // hm_record_* tags exist (the same source as the pixels), even though no
  // template prints them.
  record_public: {
    offset: 3,
    realNumbers: false,
    recordStats: true,
    fallback: () => `Thirty days on the record. Six signals a day, graded the same day across 42 states and provinces. Every match and every miss is on the strip. The full record is free: {free_group_url}`,
    templates: tagged(linkFirst([
      () => `30 days on the record. Six signals a day, graded the same day across 42 states and provinces. Every match and every miss is on the strip. The full record is free: {free_group_url}`,
      () => `Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record. Read it free: {free_group_url}`,
      () => `The last thirty days, one strip. Gold is a day with a match; dim is a miss, and the misses stay. Six signals a day, graded the same day. The full record is free: {free_group_url}`,
      () => `We post six signals a day and grade them the same day, across 42 states and provinces. This is the last thirty days of that record, misses included: {free_group_url}`,
      () => `A record is only worth reading if the misses are on it. Thirty days, six signals a day, graded the same day across 42 states and provinces — every match and every miss on the strip. Free to read: {free_group_url}`,
      () => `Same six for everyone. Graded the same day, 42 states and provinces. Thirty days of it in one strip, the dim days left exactly where they fell. The full record is free: {free_group_url}`,
      () => `Graded the same day. Thirty days on the record across 42 states and provinces, every match and every miss on the strip: {free_group_url}`,
      () => `Thirty days, six signals each, graded the same day across 42 states and provinces. The strip shows what happened — matches and misses alike. Grade us yourself, free: {free_group_url}`,
    ])),
  },
} satisfies Record<string, KindSpec>;

export type ReelCaptionKind = keyof typeof CAPTION_REGISTRY;

/**
 * Does this kind's caption need the receipts join? Asked by publish-reels so it
 * fetches once per run and only when something will actually read it. Derived
 * from the registry rather than an enumerated list — a new kind added above is
 * picked up here automatically instead of silently losing its numbers.
 */
export function kindNeedsReceipts(kind: ReelCaptionKind): boolean {
  const spec: KindSpec = CAPTION_REGISTRY[kind];
  return Boolean(spec.realNumbers || spec.qualitativeReceipts);
}

export function buildReelCaption(kind: ReelCaptionKind, reelDate: string, receipts: ReceiptsData | null, sameday: SamedayCtx | null = null, record: RecordCtx | null = null): string {
  const spec: KindSpec = CAPTION_REGISTRY[kind];
  const seed = dayOfYear(reelDate) + spec.offset;
  const reelMd = md(reelDate);
  const needsReceipts = spec.realNumbers || spec.qualitativeReceipts;
  // No data, or a zero-match day (the verify assembler aborts on those, but a
  // stray --captions-only run must not fabricate match language) → fallback.
  if (needsReceipts && (!receipts || receipts.verifiedCount === 0)) {
    return (spec.fallback ?? (m => m))(reelMd);
  }
  // MKT-62: the same-day family headlines the elapsed gap — no gap, no
  // template; degrade to the gap-less fallback, never a literal "{elapsed}".
  if (spec.samedayProvenance && !sameday) {
    return (spec.fallback ?? (m => m))(reelMd);
  }
  // MKT-79: the record family renders the strip's own figures — no tags, no
  // template; degrade to the figure-less fallback, never a literal "{days}".
  if (spec.recordStats && !record) {
    return (spec.fallback ?? (m => m))(reelMd);
  }
  const pro: ProCtx | null = spec.realNumbers && receipts
    ? {
        reelMd,
        rcptMd: md(receipts.date),
        t: receipts.totalSignals,
        v: receipts.verifiedCount,
        jxAll: [...receipts.straightJx, ...receipts.boxJx],
        jxCount: receipts.straightJx.length + receipts.boxJx.length,
        straightJx: receipts.straightJx,
        v30: receipts.verified30d,
      }
    : null;
  const q: QualCtx | null = spec.qualitativeReceipts && receipts ? makeQualCtx(receipts) : null;
  const sd: SamedayCtx | null = spec.samedayProvenance ? sameday : null;
  const rec: RecordCtx | null = spec.recordStats ? record : null;
  return spec.templates[seed % spec.templates.length]({ reelMd, pro, q, sd, rec, seed });
}
