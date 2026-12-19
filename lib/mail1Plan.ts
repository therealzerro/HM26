/**
 * MAIL-1 trigger plan (Ledger 12/15 8:16 PM ET + OPS-14 (e)), as PURE functions. Nothing here sends; nothing calls these yet.
 * No timer (OPS-01): each send is fired by an operator action that already exists.
 *   Daily Workflow's end      -> P1, when the boards open to Pro (its own path: list_mail_p1_arm)
 *   morning post, All-Day     -> F1 and the lead email (group L)
 *   evening results import    -> benefit mail (B) or Pro-week mail (W)
 *   Sunday import             -> P2
 * A trigger is for TODAY (Eastern) only: a missed day is skipped, never sent late.
 * One shared cap with sign-in mail: 300 a day, 100 kept for sign-in, so list mail stops at 200: the run stops and reports;
 * nothing is queued to the next day. At most two emails a day to one address. Every sequence is OFF until Ledger says.
 */
import { LIST_DAY_CAP } from '../constants/mail';
import type { MailId } from './mail1';

export type Trigger = 'pro_post' | 'allday_post' | 'evening_import' | 'sunday_import';
/** OFF until Ledger says (OPS-14 (e)): "Sequences (L, B, W, P2) stay off". F1 and P1 are off too until the first list send is approved. */
export const MAIL1_ON: Record<'L' | 'N1' | 'F1' | 'B' | 'W' | 'P1' | 'P2', boolean> = { L: false, N1: false, F1: false, B: false, W: false, P1: false, P2: false };

/**
 * MAIL-SWITCHES-1 (Ledger 12/18 4:25 PM ET): the only emails a trigger may send, each behind its own console switch, off by default. Every
 * other kind stays off in code, whatever is switched on. R1 and R2 are never on a trigger. MAIL1_ON above stays all false.
 */
export const DAILY_SWITCH = { L1: 'mail_l1', F1: 'mail_f1' } as const;
export type DailyId = keyof typeof DAILY_SWITCH;
/** P1 (OPEN-TIMES-1 section 4) is planned in the database, from the members who turned it on (list_mail_p1_people), never from the list: no trigger above can pick it. */
export const P1_SWITCH = 'mail_p1';

export interface Recipient {
  /** An opaque key, never an address. */
  key: string;
  kind: 'lead' | 'free' | 'pro';
  /** Email settings: daily | weekly | stop. Weekly gets only P2 / the Sunday mail; stop gets nothing. */
  cadence: 'daily' | 'weekly' | 'stop';
  sentToday: number;
  /** Lead: days since the last click (null = never sent yet); the next L in rotation (1..7, then 8 = the first seven are sent); L7 already sent as the farewell. */
  daysSinceClick?: number | null; nextL?: number; farewellSent?: boolean;
  /** Free: the day (1..) of the member's Pro week, or null; when it ended; hours since the last benefit email; the next B (1..6); whether they logged a play or track a number this week; a tracked number drawn today. */
  proWeekDay?: number | null; proWeekLastDay?: boolean; proWeekEndedYesterday?: boolean; hoursSinceBenefit?: number; nextB?: number; didSomething?: boolean; trackedDrawn?: boolean;
}
export interface PlannedSend { key: string; id: MailId }
export interface DayPlan { sends: PlannedSend[]; skipped: { key: string; why: string }[]; stopped: boolean; report: string[] }

const dowET = (dayISO: string) => new Date(dayISO + 'T12:00:00Z').getUTCDay();

/** Which email, if any, one recipient gets from one trigger. Null with a reason otherwise. */
export function pickFor(r: Recipient, trigger: Trigger, day: string, on = MAIL1_ON): { id: MailId | null; why?: string } {
  if (r.cadence === 'stop') return { id: null, why: 'email settings: stop' };
  if (r.sentToday >= 2) return { id: null, why: 'two emails already today' };
  if (r.cadence === 'weekly' && trigger !== 'sunday_import') return { id: null, why: 'weekly: Sunday only' };
  if (trigger === 'pro_post') return r.kind === 'pro' && on.P1 ? { id: 'P1' } : { id: null, why: 'P1: Pro only, or off' };
  if (trigger === 'sunday_import') return r.kind === 'pro' && on.P2 ? { id: 'P2' } : { id: null, why: 'P2: Pro only, or off' };
  if (trigger === 'allday_post') {
    if (r.kind === 'free') return on.F1 ? { id: 'F1' } : { id: null, why: 'F1 off' };
    if (r.kind !== 'lead' || !on.L) return { id: null, why: 'L off' };
    // Taper: 30 days with no click -> L7 once, then stop; 14 days -> Tuesday and Friday only.
    const quiet = r.daysSinceClick ?? 0;
    if (quiet >= 30) return r.farewellSent ? { id: null, why: 'taper: stopped after L7' } : { id: 'L7' };
    if (quiet >= 14 && ![2, 5].includes(dowET(day))) return { id: null, why: 'taper: Tuesday and Friday only' };
    // CTA-2 item 7: one a day for the first seven, then twice a week.
    if ((r.nextL ?? 1) > 7) return [2, 5].includes(dowET(day)) ? { id: 'D1' } : { id: null, why: 'after the first seven: Tuesday and Friday only' };
    const n = Math.max(1, r.nextL ?? 1);
    return { id: `L${n}` as MailId };
  }
  // evening_import: a tracked number drawn comes first, Free or Pro. It sells nothing.
  if (r.trackedDrawn && r.kind !== 'lead' && on.N1) return { id: 'N1' };
  // Pro-week mail replaces benefit mail while the week runs (and the day after it ends).
  if (r.kind !== 'free') return { id: null, why: 'evening mail: Free only' };
  if (r.proWeekEndedYesterday) return on.W ? { id: 'W8' } : { id: null, why: 'W off' };
  if (r.proWeekDay != null) {
    if (!on.W) return { id: null, why: 'W off' };
    if (r.proWeekLastDay) return { id: 'W7' };
    const w = ({ 1: 'W1', 3: 'W3', 5: 'W5' } as Record<number, MailId>)[r.proWeekDay];
    return w ? { id: w } : { id: null, why: 'Pro week: no mail today (benefit mail suppressed)' };
  }
  if (!on.B) return { id: null, why: 'B off' };
  if ((r.hoursSinceBenefit ?? 72) < 72) return { id: null, why: 'benefit mail: at most every 72 hours' };
  if (!r.didSomething) return { id: null, why: 'benefit mail: only after something the member did' };
  return { id: `B${Math.min(6, Math.max(1, r.nextB ?? 1))}` as MailId };
}

/**
 * One trigger's run. `listSentToday` = list emails already sent today (all kinds). Refuses a trigger for any day but today,
 * and stops at LIST_DAY_CAP: the rest are reported, never queued.
 */
export function planRun(trigger: Trigger, day: string, todayET: string, people: readonly Recipient[], listSentToday: number, on = MAIL1_ON): DayPlan {
  if (day !== todayET) return { sends: [], skipped: [], stopped: true, report: [`${trigger} for ${day} is not today (${todayET}): skipped, never sent late.`] };
  if (trigger === 'sunday_import' && dowET(day) !== 0) return { sends: [], skipped: [], stopped: true, report: ['sunday_import on a day that is not Sunday: nothing.'] };
  const sends: PlannedSend[] = [], skipped: { key: string; why: string }[] = [];
  let used = listSentToday, stopped = false;
  for (const r of people) {
    const p = pickFor(r, trigger, day, on);
    if (!p.id) { skipped.push({ key: r.key, why: p.why ?? '' }); continue; }
    if (used >= LIST_DAY_CAP) { stopped = true; skipped.push({ key: r.key, why: `list cap ${LIST_DAY_CAP} reached` }); continue; }
    sends.push({ key: r.key, id: p.id }); used++;
  }
  const report = [`${trigger} ${day}: ${sends.length} planned, ${skipped.length} not sent.`];
  if (stopped) report.push(`STOPPED at the list cap (${LIST_DAY_CAP} a day; 100 kept for sign-in). ${skipped.filter(s => s.why.startsWith('list cap')).length} not sent, and not queued to tomorrow.`);
  return { sends, skipped, stopped, report };
}

// ── MAIL-2: which trigger an operator action is. Pure; the hooks (lib/listMailRun.ts, the console import) only pass these on. ──
/** A logged hand-off: the All-Day board to the Free group is the morning All-Day post; any Pro hand-off is the morning Pro post. */
export function triggersAfterHandoff(tier: number, kind: string): Trigger[] {
  if (tier === 2 && /allday/i.test(kind)) return ['allday_post'];
  return tier === 4 ? ['pro_post'] : [];
}
/** A results import that stored new rows. An evening draw among them is the evening import; the Sunday mail rides any import, and the function refuses it on every day but Sunday. */
export function triggersAfterImport(scopes: readonly string[]): Trigger[] {
  return scopes.includes('evening') ? ['evening_import', 'sunday_import'] : scopes.length ? ['sunday_import'] : [];
}
