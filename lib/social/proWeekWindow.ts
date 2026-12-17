/** PRO-WEEK-1 in the app: is the launch offer window open now (public.pro_week_window)? Closed on any error. */
import { fetchFromSupabase } from '@/lib/supabase';
import { weekCloses } from './commentPrompts';

/** Open now, and the line that says when it closes ('' when it is closed or unknown). */
export async function fetchProWeek(): Promise<{ open: boolean; closes: string }> {
  try {
    const w = await fetchFromSupabase<{ open?: boolean; ends_at?: string | null } | null>({ path: '/rest/v1/rpc/pro_week_window', method: 'POST', body: {} });
    return { open: w?.open === true, closes: weekCloses(w) };
  } catch { return { open: false, closes: '' }; }
}
