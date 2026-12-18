/** PRO-WEEK-1 in the app: is the launch offer window open now (public.pro_week_window)? Closed on any error. */
import { fetchFromSupabase } from '@/lib/supabase';

export async function fetchProWeek(): Promise<{ open: boolean }> {
  try {
    const w = await fetchFromSupabase<{ open?: boolean; ends_at?: string | null } | null>({ path: '/rest/v1/rpc/pro_week_window', method: 'POST', body: {} });
    return { open: w?.open === true };
  } catch { return { open: false }; }
}
