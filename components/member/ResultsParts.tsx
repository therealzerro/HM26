/**
 * M5-R — the pieces the five Results screens share: the trace (T1), the as-drawn / sorted switch (T2), a number,
 * the breadcrumb, the month grid and the foot line. T3: all of it runs on rows the screen already holds.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { RESULTS_COPY as R } from '@/constants/memberResultsCopy';
import type { MatchRow } from '@/lib/memberData';
import { appPath, appWords } from '@/lib/memberSource';
import { matchLook } from '@/lib/memberMatch';
import { MatchMark, tagged, useOpenMatch } from '@/components/member/Match';
import { DEFAULT_PREFS, loadPrefs, monthWeeks, savePrefs, shown, traced, type ResultsPrefs } from '@/lib/memberResultsView';

export const to = (path: string) => () => router.push(appPath(path) as never);
export const MONO = theme.typography.fontFamily.monoBold;

/** T1: the number the member tapped, and the match it carried, if any. */
export interface Trace { digits: string; match?: MatchRow }
export function useTrace(initial?: string | null) {
  const [trace, setTrace] = useState<Trace | null>(initial && /^\d{3}$/.test(initial) ? { digits: initial } : null);
  const tap = useCallback((digits: string, match?: MatchRow) => setTrace(t => (t && t.digits === digits ? null : { digits, match })), []);
  return { trace, tap, clear: () => setTrace(null) };
}
/** T2 and the R5 checkboxes, remembered on the device. */
export function usePrefs() {
  const [prefs, setPrefs] = useState<ResultsPrefs>(DEFAULT_PREFS);
  useEffect(() => { void loadPrefs().then(setPrefs); }, []);
  const set = useCallback((patch: Partial<ResultsPrefs>) => setPrefs(p => { const n = { ...p, ...patch }; void savePrefs(n); return n; }), []);
  return { prefs, set };
}

/** One drawn number. Tapping it traces it. Matched = a filled pill, gold with a star or green with the target; traced = a ring; tinted = a highlight chip fits. */
export function Num({ digits, size = 15, h = 44, sorted, dashes, trace, match, tint, onTap }: {
  digits: string; size?: number; h?: number; sorted: boolean; dashes?: boolean; trace: Trace | null; match?: MatchRow; tint?: boolean; onTap: (d: string, m?: MatchRow) => void;
}) {
  const { colors, scheme } = useTheme();
  const on = traced(digits, trace?.digits ?? null);
  const look = match ? matchLook(match.match_type, colors, scheme) : null;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={digits.split('').join(' ') + (look ? `, ${look.stamp}` : '')} accessibilityState={{ selected: on }} onPress={() => onTap(digits, match)}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: h, minWidth: 44, borderRadius: 8, borderWidth: 2, borderColor: on ? colors.text : 'transparent', backgroundColor: tint && !look ? colors.purple + '33' : 'transparent' }}>
      <View {...tagged(match?.match_type)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 3, backgroundColor: look ? look.fill : 'transparent' }}>
      <Text style={{ fontSize: size, fontFamily: MONO, fontVariant: ['tabular-nums'], letterSpacing: dashes ? 0 : 1, color: look ? look.ink : colors.text }}>{shown(digits, sorted, dashes)}</Text>
      {match && look ? <MatchMark type={match.match_type} size={Math.round(size * 0.75)} color={look.ink} /> : null}
      </View>
    </TouchableOpacity>
  );
}

/** T1's bottom bar. Sits above the tab bar. */
export function TraceBar({ trace, count, pro, onClose }: { trace: Trace | null; count: number; pro: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const open = useOpenMatch(pro);
  if (!trace) return null;
  const d = trace.digits.split('').join('-');
  return (
    <View accessibilityRole="summary" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface2, borderTopWidth: 1.5, borderTopColor: colors.text, paddingHorizontal: 14, paddingVertical: 8 }}>
      <View style={{ width: '100%', maxWidth: 960, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 14 }}>
        <Text style={{ flexGrow: 1, fontSize: 14, fontWeight: '800', color: colors.text }}>{(count === 1 ? R.traceOne : R.trace).replace('{digits}', d).replace('{n}', String(count))}</Text>
        {trace.match ? <BarLink label={R.replay} onPress={() => open(trace.match!)} /> : null}
        <BarLink label={R.every.replace('{digits}', d)} onPress={to(`/draws?n=${trace.digits}`)} />
        <BarLink label={R.close} onPress={onClose} />
      </View>
    </View>
  );
}
function BarLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 13, fontWeight: '800', color: colors.cyan }}>{label}</Text></TouchableOpacity>;
}

/** T2. */
export function SortSwitch({ sorted, onChange }: { sorted: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  const seg = (label: string, v: boolean) => (
    <TouchableOpacity accessibilityRole="radio" accessibilityState={{ checked: sorted === v }} onPress={() => onChange(v)}
      style={{ minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 9, backgroundColor: sorted === v ? colors.cyan + '22' : 'transparent', borderWidth: 1, borderColor: sorted === v ? colors.cyan + '88' : 'transparent' }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: sorted === v ? colors.cyan : colors.textSecondary }}>{label}</Text>
    </TouchableOpacity>
  );
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignSelf: 'flex-start', gap: 4, padding: 3, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}>{seg(R.asDrawn, false)}{seg(R.sorted, true)}</View>;
}

export function Crumb({ items }: { items: [string, string | null][] }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Breadcrumb" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {items.map(([label, path], i) => (
        <React.Fragment key={label}>
          {i > 0 ? <Text style={{ color: colors.textTertiary, marginHorizontal: 6 }}>{'>'}</Text> : null}
          {path ? <TouchableOpacity accessibilityRole="link" onPress={to(path)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 13, fontWeight: '700', color: colors.cyan }}>{label}</Text></TouchableOpacity>
            : <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textSecondary }}>{label}</Text>}
        </React.Fragment>
      ))}
    </View>
  );
}

export function Foot({ note }: { note?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      {note ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{note}</Text> : null}
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary }}>{appWords(R.foot, R.phone.foot)}</Text>
    </View>
  );
}

/** A month, Sunday to Saturday. The caller draws what a day holds. */
export function MonthGrid({ ym, day }: { ym: string; day: (date: string) => React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row' }}>{R.weekdays.map(w => <Text key={w} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: colors.textTertiary, paddingVertical: 6 }}>{w.toUpperCase()}</Text>)}</View>
      {monthWeeks(ym).map((week, i) => (
        <View key={i} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border }}>
          {week.map((d, j) => <View key={j} style={{ flex: 1, minHeight: 56, borderLeftWidth: j ? 1 : 0, borderLeftColor: colors.border }}>{d ? day(d) : null}</View>)}
        </View>
      ))}
    </View>
  );
}
