/**
 * ReelRunSummaryBanner — MKT-94 (Ledger ruling 2026-12-12).
 *
 * The daily reel run no longer stops at the first failure, and a public cut
 * that cannot build is skipped instead of taking the Pro and Free cuts down
 * with it. This banner is the other half of that rule: nothing is skipped
 * silently. It reads `app_config.reel_last_run_summary` (written by
 * scripts/reel-run-summary.ts at the end of every run) and, when TODAY'S run
 * skipped or failed anything, lists each reel and the reason above every
 * Admin view.
 *
 * Admin-only surface. Read-only; a failed read shows nothing.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { fetchFromSupabase } from '@/lib/supabase';
import { getTodayET } from '@/lib/dateUtils';
import { Card } from './AdminShared';

const POLL_MS = 5 * 60 * 1000;

interface RunOutcome { kind: string; status: 'built' | 'skipped' | 'failed'; why: string }
interface RunSummary { v: number; run: string; day_et: string; finished_at: string; from: string; outcomes: RunOutcome[] }

function parseSummary(value: unknown): RunSummary | null {
  try {
    const v = typeof value === 'string' ? JSON.parse(value) : value;
    if (!v || typeof v !== 'object' || !Array.isArray((v as RunSummary).outcomes)) return null;
    return v as RunSummary;
  } catch { return null; }
}

export function ReelRunSummaryBanner({ onOpenReels }: { onOpenReels: () => void }) {
  const { colors } = useTheme();
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [hiddenRun, setHiddenRun] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await fetchFromSupabase<{ key: string; value: unknown }[]>({
        path: '/rest/v1/app_config?key=eq.reel_last_run_summary&select=key,value',
        method: 'GET',
      });
      setSummary(parseSummary(rows?.[0]?.value));
    } catch { setSummary(null); }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => { if (alive) load(); };
    run();
    const id = setInterval(run, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [load]);

  if (!summary || summary.day_et !== getTodayET() || hiddenRun === summary.run) return null;
  const failed = summary.outcomes.filter(o => o.status === 'failed');
  const skipped = summary.outcomes.filter(o => o.status === 'skipped');
  if (failed.length === 0 && skipped.length === 0) return null;
  const built = summary.outcomes.filter(o => o.status === 'built').length;
  const tone = failed.length > 0 ? colors.error : colors.orange;
  const time = new Date(summary.finished_at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10, borderColor: tone, borderWidth: 1.5, backgroundColor: tone + '14' }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: tone }}>
        {failed.length > 0 ? '⛔' : '⚠️'} Today&apos;s reel run ({time} ET{summary.from !== 'verify' ? `, resumed from ${summary.from}` : ''}): {built} built
        {failed.length > 0 ? ` · ${failed.length} failed` : ''}{skipped.length > 0 ? ` · ${skipped.length} skipped` : ''}
      </Text>
      {[...failed, ...skipped].map(o => (
        <Text key={o.kind} style={{ fontSize: 10, color: colors.textSecondary, marginTop: 4 }}>
          <Text style={{ fontWeight: '800', color: o.status === 'failed' ? colors.error : colors.orange }}>{o.status === 'failed' ? 'FAILED' : 'SKIPPED'} </Text>
          {o.kind}{o.why ? ` — ${o.why}` : ''}
        </Text>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <TouchableOpacity
          onPress={onOpenReels}
          accessibilityRole="button"
          accessibilityLabel="Open Reels"
          style={{ backgroundColor: tone, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>🎬 Open Reels</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setHiddenRun(summary.run)} accessibilityRole="button" accessibilityLabel="Hide this run summary">
          <Text style={{ fontSize: 11, color: colors.textSecondary, textDecorationLine: 'underline' }}>Hide</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

export default ReelRunSummaryBanner;
