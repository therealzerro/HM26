/**
 * listMailRun — MAIL-2: the hook at the end of an operator's own action. NO TIMER (OPS-01): each call below sits at the end of
 * something the operator just did (a logged hand-off, a results import), never on a clock.
 *
 * It only ASKS the list-mail function to run today's plan for one trigger. The function decides everything: who, which email,
 * the caps, and whether list mail is on at all (every kind is off in lib/mail1Plan.ts MAIL1_ON until Ledger and the operator
 * turn one on). Best effort: a failure here never fails the hand-off or the import, and nothing is retried or queued.
 * Auth mirrors sitePublish: the stored ADMIN_OPS_KEY goes out as X-Admin-Key.
 */
import Constants from 'expo-constants';
import { getStoredAdminKey } from './subscriberAdminClient';
import { triggersAfterHandoff, triggersAfterImport, type Trigger } from './mail1Plan';

const extra = Constants.expoConfig?.extra || {};
const SUPABASE_URL = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

async function ask(trigger: Trigger | 'workflow'): Promise<void> {
  const adminKey = await getStoredAdminKey();
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !adminKey) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/list-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'X-Admin-Key': adminKey },
      body: JSON.stringify({ action: 'run', trigger }),
      signal: controller.signal,
    });
    const out = await res.json().catch(() => null) as { report?: string[] } | null;
    console.log(`[list-mail] ${trigger}: ${res.status} ${(out?.report ?? []).join(' ')}`);   // counts only; the function answers no address
  } finally { clearTimeout(timer); }
}
const fire = (ts: readonly Trigger[]) => { for (const t of ts) void ask(t).catch((e: unknown) => { console.log(`[list-mail] ${t} not asked:`, e); }); };

/** After a logged hand-off (the operator's "posted" tap). */
export const listMailAfterHandoff = (tier: number, kind: string): void => fire(triggersAfterHandoff(tier, kind));
/** After a full Daily Workflow: today's boards are stored, so P1's wait may begin (OPEN-TIMES-1 section 4). Off unless its switch is on. */
export const listMailAfterWorkflow = (): void => { void ask('workflow').catch((e: unknown) => { console.log('[list-mail] workflow not asked:', e); }); };
/** After a results import that stored new rows and graded them. */
export const listMailAfterImport = (scopes: readonly string[]): void => fire(triggersAfterImport(scopes));
