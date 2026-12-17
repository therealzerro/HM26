/** PRO-WEEK-1 in the app: is the launch offer window open now (public.pro_week_window)? Closed on any error. */
import { fetchFromSupabase } from '@/lib/supabase';

export async function fetchProWeekOpen(): Promise<boolean> {
  try {
    const w = await fetchFromSupabase<{ open?: boolean } | null>({ path: '/rest/v1/rpc/pro_week_window', method: 'POST', body: {} });
    return w?.open === true;
  } catch { return false; }
}
