/**
 * FunnelIntelPanels — the view pieces of Admin → Funnel Intelligence
 * (ENH-FUNNEL-06). Admin-only. Data comes pre-shaped from lib/funnelIntel.
 *
 * Chart rules followed here: one series per chart in the brand hue (validated
 * against the dark surface), columns capped at 24px with a rounded data end
 * and a square baseline, hairline grid, numbers in text colours, a readout
 * that follows the pointer or the last tap, and a table view of every chart.
 */
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/lib/theme';
import { Card, SectionTitle } from './AdminShared';
import {
  METRICS, formatDelta, formatMetric, metricDef, rollup, summarize,
  type Bucket, type Cohort, type DayPoint, type FunnelView, type Grain, type LedgerDay, type MetricKey, type MetricKind, type SourceFreshness,
} from '@/lib/funnelIntel';

const TAB = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] };

export function Segmented<T extends string | number>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
      {label && <Text style={{ fontSize: 9, color: colors.textTertiary, letterSpacing: 1.5, marginRight: 2 }}>{label}</Text>}
      {options.map(o => {
        const on = o.value === value;
        return (
          <TouchableOpacity key={String(o.value)} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryLight : 'transparent' }}>
            <Text style={{ fontSize: 11, fontWeight: on ? '700' : '500', color: on ? colors.text : colors.textSecondary }}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** Up to 30 thin columns; longer windows are averaged into 30 slots. */
function Spark({ values }: { values: number[] }) {
  const { colors } = useTheme();
  const slots = useMemo(() => {
    if (values.length <= 30) return values;
    const out: number[] = [];
    for (let i = 0; i < 30; i++) {
      const a = Math.floor((i * values.length) / 30), b = Math.max(a + 1, Math.floor(((i + 1) * values.length) / 30));
      const seg = values.slice(a, b);
      out.push(seg.reduce((x, y) => x + y, 0) / seg.length);
    }
    return out;
  }, [values]);
  if (slots.length < 2) return <View style={{ height: 22 }} />;
  const max = Math.max(...slots), min = Math.min(...slots, 0);
  const span = max - min || 1;
  return (
    <View style={{ height: 22, flexDirection: 'row', alignItems: 'flex-end', gap: 1, marginTop: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {slots.map((v, i) => (
        <View key={i} style={{ flex: 1, maxWidth: 6, height: Math.max(1, ((v - min) / span) * 22), backgroundColor: colors.primary, opacity: i === slots.length - 1 ? 1 : 0.55, borderTopLeftRadius: 1, borderTopRightRadius: 1 }} />
      ))}
    </View>
  );
}

export function KpiTile({ series, metric, range, upIsGood = true }: { series: DayPoint[]; metric: MetricKey; range: number; upIsGood?: boolean }) {
  const { colors } = useTheme();
  const def = metricDef(metric);
  const s = useMemo(() => summarize(series, metric, range), [series, metric, range]);
  const dir = s.delta === null || s.delta === 0 ? 0 : s.delta > 0 ? 1 : -1;
  const deltaColor = dir === 0 ? colors.textSecondary : (dir > 0) === upIsGood ? colors.success : colors.error;
  return (
    <Card style={{ padding: 12, flexGrow: 1, flexBasis: 150 }}>
      <Text style={{ fontSize: 9, color: colors.textTertiary, letterSpacing: 1.5 }}>{def.label.toUpperCase()}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4, ...TAB }}>{formatMetric(s.value, def.kind)}</Text>
      <Text style={{ fontSize: 10, color: deltaColor, marginTop: 2, ...TAB }}>
        {dir > 0 ? '▲ ' : dir < 0 ? '▼ ' : ''}{formatDelta(s, def.kind)}
      </Text>
      <Spark values={s.spark} />
      <Text style={{ fontSize: 9, color: colors.textTertiary, marginTop: 4 }}>
        {s.end ? `${def.kind === 'level' ? 'as of' : `${s.days} of ${range} days, to`} ${s.end.slice(5)}${def.kind !== 'level' && s.prev !== null && s.prevDays < s.days ? ` · prior period has only ${s.prevDays} days` : ''}` : 'not in the imported exports'}
      </Text>
    </Card>
  );
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/** Single-series column chart with a readout that follows hover / tap. */
export function ColumnChart({ buckets, kind, height = 150 }: { buckets: Bucket[]; kind: MetricKind; height?: number }) {
  const { colors } = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const vals = buckets.map(b => b.value ?? 0);
  // A standing count (members) is read against its own range, not zero — say so on the axis.
  const lo = kind === 'level' ? Math.min(...vals) : 0;
  const base = kind === 'level' ? Math.floor(lo - Math.max(1, (Math.max(...vals) - lo) * 0.25)) : 0;
  const top = kind === 'level' ? Math.max(...vals) + Math.max(1, (Math.max(...vals) - lo) * 0.1) : niceMax(Math.max(...vals));
  const span = top - base || 1;
  const shown = sel !== null && sel < buckets.length ? sel : buckets.length - 1;
  const b = buckets[shown];
  if (!buckets.length) return <Text style={{ fontSize: 11, color: colors.textSecondary }}>No data in this range.</Text>;
  const ticks = [top, base + span / 2, base];
  const labelIdx = new Set([0, Math.floor((buckets.length - 1) / 2), buckets.length - 1]);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, minHeight: 22 }}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, ...TAB }}>{formatMetric(b.value, kind)}</Text>
        <Text style={{ fontSize: 10, color: colors.textSecondary }}>
          {b.from === b.to ? b.from : `${b.from} → ${b.to}`}{b.days > 1 ? ` · ${b.days} days` : ''}{sel === null ? ' · latest' : ''}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', marginTop: 6 }}>
        <View style={{ width: 44, height, justifyContent: 'space-between' }}>
          {ticks.map((t, i) => <Text key={i} style={{ fontSize: 9, color: colors.textTertiary, textAlign: 'right', paddingRight: 6, ...TAB }}>{formatMetric(t, kind)}</Text>)}
        </View>
        <View style={{ flex: 1, height }}>
          {[0, 0.5, 1].map(f => <View key={f} style={{ position: 'absolute', left: 0, right: 0, top: f * (height - 1), height: 1, backgroundColor: colors.border }} />)}
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            {buckets.map((x, i) => {
              const h = x.value === null ? 0 : Math.max(2, (((x.value ?? 0) - base) / span) * height);
              return (
                <Pressable key={x.from} onPress={() => setSel(i === sel ? null : i)} onHoverIn={() => setSel(i)} onHoverOut={() => setSel(null)}
                  accessibilityLabel={`${x.label}: ${formatMetric(x.value, kind)}`}
                  style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' }}>
                  <View style={{ width: '100%', maxWidth: 24, height: h, backgroundColor: colors.primary, opacity: i === shown ? 1 : 0.6, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginLeft: 44, marginTop: 4, justifyContent: 'space-between' }}>
        {buckets.map((x, i) => (labelIdx.has(i) ? <Text key={x.from} style={{ fontSize: 9, color: colors.textTertiary }}>{x.label}</Text> : null))}
      </View>
      {kind === 'level' && <Text style={{ fontSize: 9, color: colors.textTertiary, marginTop: 4 }}>Axis starts at {formatMetric(base, kind)}, not zero — a standing count, shown against its own range.</Text>}
    </View>
  );
}

function Row({ cells, widths, head, colors }: { cells: (string | number)[]; widths: (number | 'flex')[]; head?: boolean; colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 4, gap: 6, borderTopWidth: head ? 0 : 1, borderTopColor: colors.border }}>
      {cells.map((c, i) => (
        <Text key={i} style={[
          { fontSize: head ? 9 : 11, color: head ? colors.textTertiary : i === 0 ? colors.text : colors.textSecondary, letterSpacing: head ? 1 : 0, textAlign: i === 0 ? 'left' : 'right', ...TAB },
          widths[i] === 'flex' ? { flex: 1 } : { width: widths[i] as number },
        ]}>{c}</Text>
      ))}
    </View>
  );
}

/** Metric picker + grain + chart/table — the free-form data view. */
export function TrendExplorer({ series, range }: { series: DayPoint[]; range: number }) {
  const { colors } = useTheme();
  const [metric, setMetric] = useState<MetricKey>('views');
  const [grain, setGrain] = useState<Grain>('day');
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  const def = metricDef(metric);
  const buckets = useMemo(() => rollup(series, metric, range, grain), [series, metric, range, grain]);
  const s = useMemo(() => summarize(series, metric, range), [series, metric, range]);
  // Only metrics the imports actually carry (the free-group export has no member total, for one).
  const available = useMemo(() => METRICS.filter(m => series.some(p => p[m.key] !== null)), [series]);
  const groups = useMemo(() => [...new Set(available.map(m => m.group))], [available]);
  const short = (l: string) => { const s = l.replace(/^(Page|Free group|Pro group) /, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`${def.label} · last ${range} days`}</SectionTitle>
      {groups.map(g => (
        <View key={g} style={{ marginBottom: 6 }}>
          <Segmented label={g.toUpperCase()} value={metric} onChange={setMetric}
            options={available.filter(m => m.group === g).map(m => ({ value: m.key, label: short(m.label) }))} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginVertical: 8 }}>
        <Segmented label="BY" value={grain} onChange={setGrain} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        <Segmented label="SHOW" value={mode} onChange={setMode} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />
      </View>
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginBottom: 8, ...TAB }}>
        {def.kind === 'level' ? 'Latest' : 'Total'} {formatMetric(s.value, def.kind)} · {formatDelta(s, def.kind)}{s.prev !== null ? ` (${formatMetric(s.prev, def.kind)})` : ''}
      </Text>
      {mode === 'chart'
        ? <ColumnChart buckets={buckets} kind={def.kind} />
        : (
          <View>
            <Row head colors={colors} widths={['flex', 90, 50]} cells={[grain.toUpperCase(), def.kind === 'level' ? 'LAST VALUE' : 'TOTAL', 'DAYS']} />
            {buckets.slice().reverse().map(b => <Row key={b.from} colors={colors} widths={['flex', 90, 50]} cells={[b.from === b.to ? b.from : `${b.from} → ${b.to}`, formatMetric(b.value, def.kind, true), b.days]} />)}
          </View>
        )}
    </Card>
  );
}

/** Horizontal bars, one hue, value at the tip, step rate in the row label. */
export function StageFunnel({ view }: { view: FunnelView | null }) {
  const { colors } = useTheme();
  if (!view) return null;
  const max = Math.max(...view.stages.map(s => s.value ?? 0), 1);
  const rate = (r: number | null) => (r === null ? '' : r >= 0.1 ? `${(r * 100).toFixed(0)}%` : r >= 0.001 ? `${(r * 100).toFixed(2)}%` : `${(r * 100).toFixed(3)}%`);
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`Funnel · ${view.from} → ${view.to}`}</SectionTitle>
      {view.stages.map((s, i) => (
        <View key={s.key} style={{ marginTop: i ? 10 : 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ fontSize: 11, color: colors.text, fontWeight: '600' }}>{s.label}{s.note ? <Text style={{ color: colors.textTertiary, fontWeight: '400' }}>{`  ${s.note}`}</Text> : null}</Text>
            <Text style={{ fontSize: 10, color: colors.textSecondary, ...TAB }}>{i > 0 && s.stepRate !== null ? `${rate(s.stepRate)} of the step above` : ''}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1, height: 16, justifyContent: 'center' }}>
              <View style={{ width: `${Math.max(0.4, ((s.value ?? 0) / max) * 100)}%`, minWidth: 2, height: 16, backgroundColor: colors.primary, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
            </View>
            <Text style={{ width: 64, fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'right', ...TAB }}>{s.value === null ? '—' : Math.round(s.value).toLocaleString('en-US')}</Text>
          </View>
        </View>
      ))}
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 10, lineHeight: 14 }}>
        Counts from the imported Meta exports over the same days. Bars share one scale, so the lower steps are thin on purpose — read the numbers.
        Each step is a count of that step, not the same people followed through.
      </Text>
    </Card>
  );
}

export function CohortTable({ rows }: { rows: Cohort[] }) {
  const { colors } = useTheme();
  if (!rows.length) return null;
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>Roster by subscribe month</SectionTitle>
      <Row head colors={colors} widths={['flex', 56, 56, 60, 64]} cells={['MONTH', 'JOINED', 'ACTIVE', 'CHURNED', 'STILL IN']} />
      {rows.map(c => <Row key={c.month} colors={colors} widths={['flex', 56, 56, 60, 64]} cells={[c.month, c.joined, c.active, c.churned, `${(c.retained * 100).toFixed(0)}%`]} />)}
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6, lineHeight: 14 }}>
        Roster rows only — members Meta counts but the roster does not name are not here. A member who rejoined carries their latest subscribe date.
      </Text>
    </Card>
  );
}

export function RenewalLedgerTable({ rows, today }: { rows: LedgerDay[]; today: string }) {
  const { colors } = useTheme();
  const withBill = rows.filter(r => r.billings > 0 || r.metaNet !== null);
  if (!withBill.length) return null;
  const done = rows.filter(r => r.metaNet !== null);
  const sum = (k: 'billings' | 'listGross') => done.reduce((a, r) => a + r[k], 0);
  const net = done.reduce((a, r) => a + (r.metaNet ?? 0), 0);
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>Billing days vs Meta payouts</SectionTitle>
      <Row head colors={colors} widths={['flex', 54, 62, 64, 64]} cells={['DAY', 'BILLINGS', `AT NEW`, 'LIST $', 'META NET']} />
      {withBill.slice().reverse().map(r => (
        <Row key={r.day} colors={colors} widths={['flex', 54, 62, 64, 64]}
          cells={[`${r.day.slice(5)}${r.day === today ? ' · today' : ''}`, r.billings, r.billings ? r.onNewPrice : '', r.billings ? `$${r.listGross.toFixed(2)}` : '', r.metaNet === null ? 'not imported' : `$${r.metaNet.toFixed(2)}`]} />
      ))}
      {done.length > 0 && (
        <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 8, lineHeight: 14, ...TAB }}>
          Imported days: {sum('billings')} roster billings, ${sum('listGross').toFixed(2)} at list price, ${net.toFixed(2)} paid by Meta
          {sum('listGross') > 0 ? ` (${((net / sum('listGross')) * 100).toFixed(0)}% of list)` : ''}.
        </Text>
      )}
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 4, lineHeight: 14 }}>
        BILLINGS = active roster members whose billing day it is. AT NEW = how many of them are expected to pay the current price that day —
        expected, not confirmed. Meta posts a day either side of the billing date and also pays for members the roster does not name, so compare
        several days together, never one.
      </Text>
    </Card>
  );
}

export function FreshnessTable({ rows }: { rows: SourceFreshness[] }) {
  const { colors } = useTheme();
  const word = { fresh: '✓ current', aging: '• getting old', stale: '⚠ stale', empty: '⚠ nothing imported' } as const;
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>What is imported</SectionTitle>
      <Row head colors={colors} widths={['flex', 74, 44, 96]} cells={['SOURCE', 'THROUGH', 'DAYS', 'STATE']} />
      {rows.map(r => (
        <View key={r.source}>
          <Row colors={colors} widths={['flex', 74, 44, 96]} cells={[r.label, r.last ?? '—', r.days, r.ageDays === null ? word.empty : `${word[r.state]} (${r.ageDays}d)`]} />
          {r.state !== 'fresh' && <Text style={{ fontSize: 10, color: colors.textSecondary, marginBottom: 4 }}>Refresh: paste the newest export in {r.where}.</Text>}
        </View>
      ))}
    </Card>
  );
}

/** Web: downloads a file. Native: copies the text to the clipboard. */
export function ExportCsvButton({ csv, filename }: { csv: string; filename: string }) {
  const { colors } = useTheme();
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMsg(`Saved ${filename}`);
      } else {
        await Clipboard.setStringAsync(csv);
        setMsg('Copied to the clipboard');
      }
    } catch (e) { setMsg(`Could not export: ${e instanceof Error ? e.message : String(e)}`); }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <TouchableOpacity onPress={run} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }}>⬇ Export daily series (CSV)</Text>
      </TouchableOpacity>
      {msg && <Text style={{ fontSize: 10, color: colors.textSecondary }}>{msg}</Text>}
    </View>
  );
}
