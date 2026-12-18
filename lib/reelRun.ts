/**
 * reelRun — client for the reel-run Edge Function (OPS-09, 2026-11-25).
 *
 * Starts the daily reel run on a GitHub runner and reads the newest run's
 * state. Operator-triggered only: these are called from the Admin → Reels
 * button and its status poll, never from a timer that starts work.
 *
 * Auth mirrors adminOps: the stored ADMIN_OPS_KEY goes out as X-Admin-Key.
 */

import Constants from 'expo-constants';
import {
  getStoredAdminKey,
  AdminKeyMissingError,
  AdminKeyInvalidError,
} from './subscriberAdminClient';

const extra = Constants.expoConfig?.extra || {};
const SUPABASE_URL = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * OFF (Ledger 2026-12-18): the old runner workflow committed finished reels to the public repo and printed the board in its
 * public log. It is deleted. The console's "Assemble today's reels" replaces it; nothing can be started from here.
 */
export const REEL_RUN_BUTTON_ON: boolean = false;

/** Order the run walks; `verify` = the full run. Mirrors scripts/run-daily-reels.sh ORDER. */
export const REEL_RUN_KINDS = ['verify', 'allday', 'midday', 'evening', 'record'] as const;
export type ReelRunKind = typeof REEL_RUN_KINDS[number];

export interface ReelRun {
  id: number;
  run_number: number;
  /** queued | in_progress | completed (GitHub also uses waiting / requested / pending before a runner picks it up) */
  status: string;
  /** success | failure | cancelled | timed_out … — null until completed */
  conclusion: string | null;
  created_at: string;
  updated_at: string;
  html_url: string;
}

export interface ReelRunStatus {
  /** false = the GitHub token secret is not set on the edge function yet */
  configured: boolean;
  run: ReelRun | null;
  /** Run modes the deployed function understands. Absent on a deployment older than MKT-97. */
  modes?: string[];
}

export type ReelRunMode = 'full' | 'minimum';

/** True only when the deployed reel-run function knows mode=minimum (an older one would start a FULL run). */
export const supportsMinimumDay = (s: ReelRunStatus | null | undefined): boolean =>
  !!s && Array.isArray(s.modes) && s.modes.includes('minimum');

export const isReelRunActive = (run: ReelRun | null | undefined): boolean =>
  !!run && run.status !== 'completed';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase configuration missing');
  const adminKey = await getStoredAdminKey();
  if (!adminKey) throw new AdminKeyMissingError();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/reel-run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        'X-Admin-Key': adminKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw new AdminKeyInvalidError();

  const text = await res.text();
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { parsed = { error: text }; }
  if (!res.ok || parsed?.error) throw new Error(parsed?.error || `reel-run error ${res.status}`);
  return parsed as T;
}

export const fetchReelRunStatus = (): Promise<ReelRunStatus> => call<ReelRunStatus>({ action: 'status' });

export const startReelRun = (from: ReelRunKind = 'verify', mode: ReelRunMode = 'full'): Promise<{ started: true; from: ReelRunKind; mode?: ReelRunMode }> =>
  REEL_RUN_BUTTON_ON ? call({ action: 'start', from, mode }) : Promise.reject(new Error('The old reel runner is switched off.'));
