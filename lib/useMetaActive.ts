/**
 * useMetaActive — reads app_config.pro_meta_active (Meta's own active Pro
 * subscriber count, entered with `npm run roster:reconcile -- --meta-active
 * <n> --as-of <date>`). Admin surfaces only. A failed read returns null.
 */
import { useEffect, useState } from 'react';
import { fetchFromSupabase } from '@/lib/supabase';
import { META_ACTIVE_KEY, parseMetaActive, type MetaActive } from '@/lib/proPricing';

export function useMetaActive(): MetaActive | null {
  const [meta, setMeta] = useState<MetaActive | null>(null);
  useEffect(() => {
    let alive = true;
    fetchFromSupabase<{ key: string; value: unknown }[]>({ path: `/rest/v1/app_config?key=eq.${META_ACTIVE_KEY}&select=key,value`, method: 'GET' })
      .then(rows => { if (alive) setMeta(parseMetaActive(rows?.[0]?.value)); })
      .catch(() => { if (alive) setMeta(null); });
    return () => { alive = false; };
  }, []);
  return meta;
}
