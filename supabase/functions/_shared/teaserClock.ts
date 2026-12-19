/**
 * L1-DELAY-1 and OPEN-TIMES-1: the wait between the first copy of the day's All-Day Free caption and the board teaser: ten minutes, or until the board opens to Free.
 * Not a timer (OPS-01): it exists only because the operator pressed Copy, once a day, and it ends with that day's send.
 * One function call may live about two and a half minutes, so the wait is a chain: a link asks the database, sleeps 90 seconds at most and hands on to a
 * new call. The database decides everything (list_mail_teaser_tick): when, and that a send is handed out once. Two chains at once can therefore not send twice.
 * A caption copied early in the morning means a long chain. If a link is lost, the next look at the Reels page, or the next visitor's page call to site-board
 * (_shared/mailWake.ts), takes the wait up again. With neither within an hour after its time, the email does not go that day, and the card says so.
 */
export const LINK_SECONDS = 90;
export type Tick = { do: 'wait'; seconds: number } | { do: 'send'; day: string; mail?: string } | { do: 'stop' };
/** How a send went. `again` = those left out certainly got nothing, so they may be tried once more. */
export interface Went { result: 'sent' | 'none' | 'more' | 'failed'; some: boolean; again: boolean; why: string }
export interface Clock {
  tick(): Promise<Tick | null>;                 // null = the database did not answer
  send(day: string, mail: string): Promise<Went>;   // mail: L1, or P1 (OPEN-TIMES-1 section 4)
  end(w: Went): Promise<boolean | null>;        // true = go on: one more try, or the rest
  next(): Promise<boolean>;                     // a new call takes over
  sleep(ms: number): Promise<void>;
}
export const sleep = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
/** Asks again when nobody answers. Asking is not sending: the database hands a send out once. */
async function until<T>(c: Clock, ask: () => Promise<T | null>, ok: (v: T) => boolean = () => true): Promise<T | null> {
  for (let i = 0; i < 3; i++) { if (i) await c.sleep(3000); const v = await ask().catch(() => null); if (v !== null && ok(v)) return v; }
  return null;
}
export async function link(c: Clock): Promise<'stop' | 'handed' | 'lost' | 'ended'> {
  const t = await until(c, c.tick); if (!t) return 'lost';
  if (t.do === 'stop') return 'stop';
  if (t.do === 'send') {
    const went = await c.send(t.day, t.mail ?? 'L1').catch((): Went => ({ result: 'failed', some: false, again: false, why: 'broke off' }));   // it may have sent some: never again
    if (!(await until(c, () => c.end(went)))) return 'ended';
  } else await c.sleep(Math.min(Math.max(1, t.seconds), LINK_SECONDS) * 1000);
  return (await until(c, c.next, v => v)) ? 'handed' : 'lost';
}
