/**
 * minimumDay — MKT-97 (Ledger rulings R12 / R27, 2026-12-12).
 *
 * The minimum day is three things and only three: the framed Pro brief, the
 * framed Free brief, and the Free All-Day reel. The runner (scripts/
 * run-minimum-day.sh) builds them and writes one row,
 * `app_config.minimum_day_last`, that Admin → Reels reads to show what is
 * ready to share. Shared shape + parsing, pure, used by the script, the card
 * and the tests.
 */
export const MINIMUM_DAY_KEY = 'minimum_day_last';
export const MINIMUM_DAY_ITEMS = ['pro_brief', 'free_brief', 'allday_free'] as const;
export type MinimumDayItemKind = typeof MINIMUM_DAY_ITEMS[number];
export type MinimumDayStatus = 'built' | 'skipped' | 'failed';

export interface MinimumDayItem {
  kind: MinimumDayItemKind;
  status: MinimumDayStatus;
  why: string;
  /** Public storage URL of a brief image; reels are opened from the reel list instead. */
  url?: string;
}

export interface MinimumDaySummary {
  v: 1;
  day_et: string; // YYYY-MM-DD
  finished_at: string; // ISO
  items: MinimumDayItem[];
}

export const MINIMUM_DAY_LABEL: Record<MinimumDayItemKind, string> = {
  pro_brief: '💎 Pro brief',
  free_brief: '👥 Free brief',
  allday_free: '🎬 Free All-Day reel',
};

/** Where each piece goes (R12). */
export const MINIMUM_DAY_DESTINATION: Record<MinimumDayItemKind, string> = {
  pro_brief: 'Pro group',
  free_brief: 'Free group',
  allday_free: 'Free group + Page',
};

/** `kind|status|why` lines (the runner's outcome format) → items; unknown kinds and statuses are dropped. */
export function parseMinimumOutcomes(text: string): MinimumDayItem[] {
  return text.split('\n').map(l => l.trim()).filter(Boolean).flatMap((l) => {
    const [kind, status, ...rest] = l.split('|');
    if (!(MINIMUM_DAY_ITEMS as readonly string[]).includes(kind)) return [];
    if (status !== 'built' && status !== 'skipped' && status !== 'failed') return [];
    return [{ kind: kind as MinimumDayItemKind, status, why: rest.join('|').trim() }];
  });
}

export function parseMinimumSummary(value: unknown): MinimumDaySummary | null {
  try {
    const v = typeof value === 'string' ? JSON.parse(value) : value;
    if (!v || typeof v !== 'object') return null;
    const s = v as MinimumDaySummary;
    if (typeof s.day_et !== 'string' || !Array.isArray(s.items)) return null;
    return { v: 1, day_et: s.day_et, finished_at: String(s.finished_at ?? ''), items: s.items.filter(i => (MINIMUM_DAY_ITEMS as readonly string[]).includes(i?.kind)) };
  } catch { return null; }
}

/** Storage path of a brief image inside the marketing-reels bucket. */
export function briefStoragePath(kind: 'pro_brief' | 'free_brief', dayET: string): string {
  return `briefs/${dayET}/hm-${kind.replace('_', '-')}-${dayET}.png`;
}
