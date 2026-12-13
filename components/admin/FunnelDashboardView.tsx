import { PRO_PRICE_DISPLAY } from '@/constants/proOffer';
import { expectedGrossForMonth, grossWithHeadcount, headcountLine } from '@/lib/proPricing';
import { useMetaActive } from '@/lib/useMetaActive';
import { getTodayET } from '@/lib/dateUtils';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { alertAsync } from '@/lib/confirm';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { Card, SectionTitle, useSt } from './AdminShared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildDailySeries, cohorts, freshness, funnelStages, renewalLedger, seriesToCsv, shiftDay, RANGE_OPTIONS, type RangeDays } from '@/lib/funnelIntel';
import { CohortTable, ExportCsvButton, FreshnessTable, KpiTile, RenewalLedgerTable, Segmented, StageFunnel, TrendExplorer } from './FunnelIntelPanels';

type FunnelTab = 'overview' | 'funnel' | 'trends' | 'revenue' | 'subscribers' | 'data';
const FUNNEL_TABS: { value: FunnelTab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'funnel', label: 'Funnel' },
  { value: 'trends', label: 'Trends' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'subscribers', label: 'Subscribers' },
  { value: 'data', label: 'Data' },
];
const VIEW_PREF_KEY = 'hm:funnel-view';
import { AdminKeyGate } from './AdminKeyGate';
import {
  subscriberAdmin,
  maskEmail,
  type FunnelSnapshot,
  type ProSubscriber,
  type EarningsDay,
  type GroupDailyRow,
  type PageDailyRow,
} from '@/lib/subscriberAdminClient';

const DAY_MS = 86400000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const shiftDays = (day: string, n: number) => isoDay(new Date(new Date(day + 'T00:00:00Z').getTime() + n * DAY_MS));
const money = (v: number) => `$${v.toFixed(2)}`;
const signed = (v: number) => `${v >= 0 ? '+' : ''}${v}`;

/**
 * Pro-group headcount + engagement pulse from the Group Insights daily series
 * (fb_group_daily, newest first). The roster counts paying emails; Insights
 * counts who is actually in the group — once members churn the roster
 * overstates Pro until the next email export is imported, so both are shown.
 */
function groupPulse(rows: GroupDailyRow[]) {
  const withMembers = rows.filter(r => r.total_members != null);
  const latest = withMembers[0];
  if (!latest) return null;
  const end = latest.day;
  const inWindow = (r: GroupDailyRow, from: string, to: string) => r.day > from && r.day <= to;
  const w1 = rows.filter(r => inWindow(r, shiftDays(end, -7), end));
  const w0 = rows.filter(r => inWindow(r, shiftDays(end, -14), shiftDays(end, -7)));
  const mean = (xs: GroupDailyRow[], k: 'posts' | 'comments' | 'reactions' | 'active_members') =>
    xs.length ? xs.reduce((a, r) => a + (Number(r[k]) || 0), 0) / xs.length : 0;
  const stat = (xs: GroupDailyRow[]) => ({
    days: xs.length,
    posts: mean(xs, 'posts'),
    comments: mean(xs, 'comments'),
    reactions: mean(xs, 'reactions'),
    active: mean(xs, 'active_members'),
  });
  const weekAgo = withMembers.find(r => r.day <= shiftDays(end, -7));
  const zeroCommentDays = w1.filter(r => (Number(r.comments) || 0) === 0).length;
  return {
    asOf: end,
    members: Number(latest.total_members),
    membersWeekAgo: weekAgo ? Number(weekAgo.total_members) : null,
    now: stat(w1),
    prev: stat(w0),
    zeroCommentDays,
  };
}

function MetricTile({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ padding: 12, flexGrow: 1, flexBasis: 140 }}>
      <Text style={{ fontSize: 9, color: colors.textTertiary, letterSpacing: 1.5 }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: color ?? colors.text, marginTop: 4 }}>{value}</Text>
      {sub && <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 2 }}>{sub}</Text>}
    </Card>
  );
}

function SnapshotForm({ onSaved, latestActive }: { onSaved: () => void; latestActive: number }) {
  const { colors } = useTheme();
  const st = useSt();
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [pageFollowers, setPageFollowers] = useState('');
  const [freeGroup, setFreeGroup] = useState('');
  const [reelViews, setReelViews] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = useCallback(async () => {
    const pf = parseInt(pageFollowers, 10);
    const fg = parseInt(freeGroup, 10);
    if (!date || isNaN(pf) || isNaN(fg)) return;
    setBusy(true);
    try {
      await subscriberAdmin.upsertSnapshot({
        snapshot_date: date,
        page_followers: pf,
        free_group_members: fg,
        reel_views_today: reelViews ? parseInt(reelViews, 10) : null,
        content_interactions_today: null,
        notes: notes || null,
      });
      await subscriberAdmin.recordImport({
        import_type: 'snapshot',
        source_filename: `funnel_${date}`,
        records_processed: 1,
        records_created: 1,
        records_updated: 0,
        records_skipped: 0,
      });
      setPageFollowers('');
      setFreeGroup('');
      setReelViews('');
      setNotes('');
      onSaved();
    } catch (e) {
      alertAsync('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [date, pageFollowers, freeGroup, reelViews, notes, onSaved]);

  return (
    <Card style={{ padding: 14 }}>
      <Text style={st.title}>Record Funnel Snapshot</Text>
      <Text style={st.sub}>
        Subscriber count is auto-pulled from the roster ({latestActive} active). Enter today&apos;s
        page followers and free-group member count.
      </Text>
      <View style={{ gap: 10 }}>
        <View>
          <Text style={st.fieldLabel}>Date (YYYY-MM-DD)</Text>
          <TextInput value={date} onChangeText={setDate} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, fontSize: 12, color: colors.text, backgroundColor: colors.surface }} />
        </View>
        <View>
          <Text style={st.fieldLabel}>Page Followers</Text>
          <TextInput keyboardType="number-pad" value={pageFollowers} onChangeText={setPageFollowers} placeholder="14037" placeholderTextColor={colors.textTertiary} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, fontSize: 12, color: colors.text, backgroundColor: colors.surface }} />
        </View>
        <View>
          <Text style={st.fieldLabel}>Free Group Members</Text>
          <TextInput keyboardType="number-pad" value={freeGroup} onChangeText={setFreeGroup} placeholder="85" placeholderTextColor={colors.textTertiary} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, fontSize: 12, color: colors.text, backgroundColor: colors.surface }} />
        </View>
        <View>
          <Text style={st.fieldLabel}>Reel Views Today (optional)</Text>
          <TextInput keyboardType="number-pad" value={reelViews} onChangeText={setReelViews} placeholderTextColor={colors.textTertiary} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, fontSize: 12, color: colors.text, backgroundColor: colors.surface }} />
        </View>
        <View>
          <Text style={st.fieldLabel}>Notes (optional)</Text>
          <TextInput value={notes} onChangeText={setNotes} multiline placeholderTextColor={colors.textTertiary} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, fontSize: 12, color: colors.text, backgroundColor: colors.surface, minHeight: 50 }} />
        </View>
        <TouchableOpacity disabled={busy} style={[st.btnPrimary, busy && { opacity: 0.5 }]} onPress={submit}>
          <Text style={st.btnPrimaryText}>{busy ? 'Saving…' : 'Save Snapshot'}</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

function TrendBars({ snaps }: { snaps: FunnelSnapshot[] }) {
  const { colors } = useTheme();
  const data = snaps.slice().reverse(); // oldest → newest
  const maxSubs = Math.max(1, ...data.map(s => s.active_pro_subscribers));
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>30-day Subscriber Trend</SectionTitle>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 100, gap: 2, paddingHorizontal: 4 }}>
        {data.map((s, i) => {
          const h = Math.max(4, (s.active_pro_subscribers / maxSubs) * 90);
          return (
            <View key={s.id ?? i} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <View style={{ width: '100%', height: h, backgroundColor: colors.primary, borderRadius: 2 }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[0]?.snapshot_date.slice(5) ?? ''}</Text>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[data.length - 1]?.snapshot_date.slice(5) ?? ''}</Text>
      </View>
    </Card>
  );
}

/**
 * Pro-group members by day from Group Insights (fb_group_daily) — the real
 * headcount series. Replaces the roster-derived snapshot bars whenever the
 * daily series is present (the roster only moves when an email export is
 * imported, so its "trend" is a staircase of import days).
 */
function MembersTrend({ rows }: { rows: GroupDailyRow[] }) {
  const { colors } = useTheme();
  const data = rows.filter(r => r.total_members != null).slice().reverse(); // oldest → newest
  if (data.length < 2) return null;
  const vals = data.map(r => Number(r.total_members));
  const max = Math.max(1, ...vals);
  const min = Math.min(...vals);
  const first = vals[0];
  const last = vals[vals.length - 1];
  const peak = Math.max(...vals);
  const peakDay = data[vals.indexOf(peak)].day;
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`Pro group members · ${data.length} days (Insights)`}</SectionTitle>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 100, gap: 1, paddingHorizontal: 4 }}>
        {data.map((r, i) => {
          const v = vals[i];
          const h = Math.max(4, (v / max) * 90);
          const down = i > 0 && v < vals[i - 1];
          return (
            <View key={r.day} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: '100%', height: h, backgroundColor: down ? colors.error : colors.primary, borderRadius: 1 }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[0].day.slice(5)} · {first}</Text>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>peak {peak} on {peakDay.slice(5)} · low {min}</Text>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[data.length - 1].day.slice(5)} · {last}</Text>
      </View>
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
        Red bars are down days. {signed(last - first)} over the window; {signed(last - peak)} from the peak.
      </Text>
    </Card>
  );
}

/** Day-over-day growth between funnel snapshots (page + free group) and the Pro group series. */
function VelocityCard({ snaps, pulse }: { snaps: FunnelSnapshot[]; pulse: ReturnType<typeof groupPulse> }) {
  const { colors } = useTheme();
  if (snaps.length < 2) return null;
  const latest = snaps[0];
  const prev = snaps[1];
  const days = Math.max(1, Math.round((new Date(latest.snapshot_date).getTime() - new Date(prev.snapshot_date).getTime()) / DAY_MS));
  const older = snaps.find(s => new Date(latest.snapshot_date).getTime() - new Date(s.snapshot_date).getTime() >= 14 * DAY_MS) ?? null;
  const olderDays = older ? Math.max(1, Math.round((new Date(latest.snapshot_date).getTime() - new Date(older.snapshot_date).getTime()) / DAY_MS)) : null;
  const rate = (a: number, b: number, d: number) => `${((a - b) / d >= 0 ? '+' : '')}${((a - b) / d).toFixed(1)}/day`;
  const rows: Array<[string, string, string]> = [
    ['Free group', rate(latest.free_group_members, prev.free_group_members, days), older && olderDays ? rate(latest.free_group_members, older.free_group_members, olderDays) : '—'],
    ['Page followers', rate(latest.page_followers, prev.page_followers, days), older && olderDays ? rate(latest.page_followers, older.page_followers, olderDays) : '—'],
  ];
  if (pulse && pulse.membersWeekAgo != null) {
    rows.push(['Pro group (Insights)', `${((pulse.members - pulse.membersWeekAgo) / 7 >= 0 ? '+' : '')}${((pulse.members - pulse.membersWeekAgo) / 7).toFixed(1)}/day`, '7d window']);
  }
  const needPerDay = latest.free_group_members > 0 && pulse
    ? ((latest.free_group_members - prev.free_group_members) / days) * (pulse.members / latest.free_group_members)
    : null;
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>Growth velocity</SectionTitle>
      <View style={{ flexDirection: 'row', paddingVertical: 4, gap: 6 }}>
        <Text style={{ flex: 2, fontSize: 9, color: colors.textTertiary, letterSpacing: 1 }}>SERIES</Text>
        <Text style={{ width: 92, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>{`LAST ${days}D`}</Text>
        <Text style={{ width: 92, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>{olderDays ? `LAST ${olderDays}D` : 'LONGER'}</Text>
      </View>
      {rows.map(([label, a, b]) => (
        <View key={label} style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
          <Text style={{ flex: 2, fontSize: 11, color: colors.text }}>{label}</Text>
          <Text style={{ width: 92, fontSize: 11, color: colors.text, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '700' }}>{a}</Text>
          <Text style={{ width: 92, fontSize: 11, color: colors.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{b}</Text>
        </View>
      ))}
      {needPerDay != null && (
        <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
          At the current free-group intake and real conversion, the Pro ceiling is ≈{needPerDay.toFixed(2)} new Pro members/day
          — the top of the funnel sets the pace, not conversion.
        </Text>
      )}
    </Card>
  );
}

/**
 * Free group = MEMBERS (operator terminology 2026-09-07; Pro group = SUBSCRIBERS).
 * The free group's Growth/Engagement export has no member count, so the
 * headcount comes from the funnel snapshot and the series carries intake
 * (Joined), reach (Viewed → active_members) and conversation (Posted or
 * Commented → engaged_members, plus comments/reactions).
 */
function freePulse(rows: GroupDailyRow[]) {
  if (!rows.length) return null;
  const end = rows[0].day; // newest first
  const inWin = (r: GroupDailyRow, from: string, to: string) => r.day > from && r.day <= to;
  const w1 = rows.filter(r => inWin(r, shiftDays(end, -7), end));
  const w0 = rows.filter(r => inWin(r, shiftDays(end, -14), shiftDays(end, -7)));
  const sum = (xs: GroupDailyRow[], k: 'joined' | 'engaged_members' | 'active_members' | 'posts' | 'comments' | 'reactions') =>
    xs.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const stat = (xs: GroupDailyRow[]) => ({
    days: 7,
    joined: sum(xs, 'joined'),
    viewed: sum(xs, 'active_members') / 7,
    engaged: sum(xs, 'engaged_members') / 7,
    posts: sum(xs, 'posts') / 7,
    comments: sum(xs, 'comments') / 7,
    reactions: sum(xs, 'reactions') / 7,
  });
  const since = rows[rows.length - 1].day;
  return { asOf: end, since, now: stat(w1), prev: stat(w0), joinedTotal: sum(rows, 'joined'), days: rows.length };
}

function FreeMembersCard({ rows, members }: { rows: GroupDailyRow[]; members: number | null }) {
  const { colors } = useTheme();
  const p = useMemo(() => freePulse(rows), [rows]);
  if (!p) return null;
  const data = rows.slice().reverse().slice(-60); // oldest → newest, last 60 days
  const joins = data.map(r => Number(r.joined) || 0);
  const max = Math.max(1, ...joins);
  const pct = (v: number) => (members ? `${((v / members) * 100).toFixed(0)}%` : '—');
  const line = (label: string, a: number, b: number, fmt: (v: number) => string = v => v.toFixed(1), extra?: string) => (
    <View key={label} style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
      <Text style={{ flex: 2, fontSize: 11, color: colors.text }}>{label}{extra ? <Text style={{ color: colors.textTertiary }}> {extra}</Text> : null}</Text>
      <Text style={{ width: 70, fontSize: 11, color: a < b * 0.7 ? colors.error : colors.text, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '700' }}>{fmt(a)}</Text>
      <Text style={{ width: 70, fontSize: 11, color: colors.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{fmt(b)}</Text>
    </View>
  );
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`Members · free group · through ${p.asOf}`}</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <MetricTile label="JOINED · LAST 7D" value={String(p.now.joined)} sub={`${(p.now.joined / 7).toFixed(1)}/day · prior 7d ${p.prev.joined}`} color={colors.teal} />
        <MetricTile label="VIEWED / DAY" value={p.now.viewed.toFixed(0)} sub={`${pct(p.now.viewed)} of members open the group daily`} color={colors.teal} />
        <MetricTile label="POSTED OR COMMENTED / DAY" value={p.now.engaged.toFixed(1)} sub={`prior 7d ${p.prev.engaged.toFixed(1)}`} />
        <MetricTile label="JOINED · SERIES" value={String(p.joinedTotal)} sub={`since ${p.since.slice(5)} · ${p.days} days on file`} />
      </View>
      <View style={{ flexDirection: 'row', paddingVertical: 4, gap: 6 }}>
        <Text style={{ flex: 2, fontSize: 9, color: colors.textTertiary, letterSpacing: 1 }}>PER DAY</Text>
        <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>LAST 7D</Text>
        <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>PRIOR 7D</Text>
      </View>
      {line('Joined', p.now.joined / 7, p.prev.joined / 7)}
      {line('Viewed', p.now.viewed, p.prev.viewed, v => v.toFixed(0), members ? `(${pct(p.now.viewed)} vs ${pct(p.prev.viewed)})` : undefined)}
      {line('Posted or commented', p.now.engaged, p.prev.engaged)}
      {line('Posts', p.now.posts, p.prev.posts)}
      {line('Comments', p.now.comments, p.prev.comments)}
      {line('Reactions', p.now.reactions, p.prev.reactions)}
      <Text style={{ fontSize: 9, color: colors.textTertiary, letterSpacing: 1, marginTop: 10 }}>JOINED PER DAY · LAST {data.length} DAYS</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 60, gap: 1, paddingHorizontal: 4, marginTop: 4 }}>
        {data.map((r, i) => (
          <View key={r.day} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: '100%', height: Math.max(2, (joins[i] / max) * 54), backgroundColor: colors.teal, borderRadius: 1 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[0]?.day.slice(5)}</Text>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>peak {max}/day</Text>
        <Text style={{ fontSize: 9, color: colors.textTertiary }}>{data[data.length - 1]?.day.slice(5)}</Text>
      </View>
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
        Members = the free group (the conversion funnel); subscribers = the Pro group. The free export carries no member
        count — the headcount is the funnel snapshot&apos;s free-group number. Refresh by pasting the free group&apos;s
        Growth/Engagement export into Sub Import → 🔥 Insights with Free Group selected.
      </Text>
    </Card>
  );
}

/**
 * Page-level reach from the Page Insights daily series (fb_page_daily, newest
 * first; ENH-FUNNEL-04). Viewers / interactions / new follows over the last 7
 * days vs the 7 before, 28-day totals, and the latest page Subscribers count —
 * the fourth Pro number (page-side headcount) next to group / roster / paying.
 */
function pagePulse(rows: PageDailyRow[]) {
  const sorted = rows.slice().sort((a, b) => (a.day < b.day ? 1 : -1));
  if (sorted.length === 0) return null;
  const asOf = sorted[0].day;
  const n = (v: number | null | undefined) => (typeof v === 'number' ? v : 0);
  const has = (v: number | null | undefined) => typeof v === 'number';
  const win = (from: number, to: number) => sorted.slice(from, to);
  const avg = (rs: PageDailyRow[], k: 'viewers_unique') => { const xs = rs.filter(r => has(r[k])); return xs.length ? xs.reduce((a, r) => a + n(r[k]), 0) / xs.length : null; };
  const sum = (rs: PageDailyRow[], k: 'content_interactions' | 'follows_new') => rs.reduce((a, r) => a + n(r[k]), 0);
  const now7 = win(0, 7), prev7 = win(7, 14), d28 = win(0, 28);
  const subsRow = sorted.find(r => has(r.subscribers_total));
  const subsWeekAgo = sorted.find(r => has(r.subscribers_total) && r.day <= shiftDays(subsRow?.day ?? asOf, -7));
  return {
    asOf,
    days: sorted.length,
    viewers7: avg(now7, 'viewers_unique'), viewersPrev7: avg(prev7, 'viewers_unique'), viewers28: avg(d28, 'viewers_unique'),
    inter7: sum(now7, 'content_interactions'), interPrev7: sum(prev7, 'content_interactions'), inter28: sum(d28, 'content_interactions'),
    follows7: sum(now7, 'follows_new'), followsPrev7: sum(prev7, 'follows_new'), follows28: sum(d28, 'follows_new'),
    subs: subsRow ? { value: n(subsRow.subscribers_total), day: subsRow.day } : null,
    subsWeekAgo: subsWeekAgo ? n(subsWeekAgo.subscribers_total) : null,
    strip: d28.slice().reverse(),
  };
}

function PageReachCard({ rows }: { rows: PageDailyRow[] }) {
  const { colors } = useTheme();
  const p = useMemo(() => pagePulse(rows), [rows]);
  if (!p) return null;
  const maxV = Math.max(1, ...p.strip.map(r => r.viewers_unique ?? 0));
  const ratio = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? `${((a / b) * 100).toFixed(0)}% of prior 7d` : undefined);
  const tone = (a: number | null, b: number | null) => (a != null && b != null && b > 0 && a / b < 0.7 ? colors.error : colors.teal);
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`Page reach · through ${p.asOf} (Insights)`}</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <MetricTile label="VIEWERS / DAY · 7D" value={p.viewers7 != null ? Math.round(p.viewers7).toLocaleString() : '—'} sub={ratio(p.viewers7, p.viewersPrev7) ?? (p.viewers28 != null ? `28d avg ${Math.round(p.viewers28).toLocaleString()}` : undefined)} color={tone(p.viewers7, p.viewersPrev7)} />
        <MetricTile label="INTERACTIONS · 7D" value={p.inter7.toLocaleString()} sub={ratio(p.inter7, p.interPrev7) ?? `28d ${p.inter28.toLocaleString()}`} color={tone(p.inter7, p.interPrev7)} />
        <MetricTile label="NEW FOLLOWS · 7D" value={String(p.follows7)} sub={`${p.follows28} in 28d · prior 7d ${p.followsPrev7}`} color={tone(p.follows7, p.followsPrev7)} />
        {p.subs && (
          <MetricTile label="SUBSCRIBERS · PAGE" value={String(p.subs.value)} sub={`Insights, ${p.subs.day.slice(5)}${p.subsWeekAgo != null ? ` · ${signed(p.subs.value - p.subsWeekAgo)} in 7d` : ''}`} color={colors.success} />
        )}
      </View>
      {p.strip.length >= 7 && (
        <View style={{ marginTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 44 }}>
            {p.strip.map(r => (
              <View key={r.day} style={{ flex: 1, height: Math.max(2, Math.round(((r.viewers_unique ?? 0) / maxV) * 44)), backgroundColor: (r.viewers_unique ?? 0) < (p.viewers28 ?? 0) * 0.6 ? colors.error + '99' : colors.teal, borderRadius: 2 }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ fontSize: 9, color: colors.textTertiary }}>{p.strip[0].day.slice(5)}</Text>
            <Text style={{ fontSize: 9, color: colors.textTertiary }}>viewers / day · red = under 60% of the 28d average</Text>
            <Text style={{ fontSize: 9, color: colors.textTertiary }}>{p.strip[p.strip.length - 1].day.slice(5)}</Text>
          </View>
        </View>
      )}
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
        Page viewers, interactions and follows track posting volume day for day (10/15 checkpoint: the week with
        three unposted days ran at half). SUBSCRIBERS · PAGE is Meta&apos;s own count of paying subscribers — the
        fourth Pro number beside group, roster and paying-equivalent. Refresh by pasting the page exports into
        Sub Import → 📄 Page.
      </Text>
    </Card>
  );
}

function RecentConversions({ subs }: { subs: ProSubscriber[] }) {
  const { colors } = useTheme();
  const st = useSt();
  const recent = useMemo(() => {
    const cutoff = Date.now() - 14 * 86400000;
    return subs
      .filter(s => new Date(s.date_subscribed + 'T00:00:00Z').getTime() >= cutoff)
      .sort((a, b) => b.date_subscribed.localeCompare(a.date_subscribed));
  }, [subs]);

  if (recent.length === 0) return null;
  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>{`Recent Conversions (14d): ${recent.length}`}</SectionTitle>
      {recent.map(r => (
        <View key={r.id} style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
          <Text style={{ flex: 2, fontSize: 11, color: colors.text, fontFamily: theme.typography.fontFamily.mono }}>{maskEmail(r.email)}</Text>
          <Text style={{ flex: 1, fontSize: 11, color: colors.textSecondary }}>{r.date_subscribed}</Text>
          {r.acquisition_source && r.acquisition_source !== 'unknown' && (
            <Text style={{ fontSize: 10, color: colors.textTertiary }}>{r.acquisition_source.replace(/_/g, ' ')}</Text>
          )}
        </View>
      ))}
    </Card>
  );
}

function AcquisitionBreakdown({ subs }: { subs: ProSubscriber[] }) {
  const { colors } = useTheme();
  const st = useSt();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of subs) {
      if (s.status !== 'active') continue;
      const key = s.acquisition_source ?? 'unknown';
      m.set(key, (m.get(key) ?? 0) + 1);
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [subs]);

  return (
    <Card style={{ padding: 12 }}>
      <SectionTitle>Acquisition Source (active only)</SectionTitle>
      {counts.length === 0 ? (
        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>No data yet.</Text>
      ) : counts.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
          <Text style={{ fontSize: 11, color: colors.text }}>{k.replace(/_/g, ' ')}</Text>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontVariant: ['tabular-nums'] }}>{v}</Text>
        </View>
      ))}
    </Card>
  );
}

function FunnelDashboardInner() {
  const { colors } = useTheme();
  const [snaps, setSnaps] = useState<FunnelSnapshot[]>([]);
  const [subs, setSubs] = useState<ProSubscriber[]>([]);
  const [earn, setEarn] = useState<EarningsDay[]>([]);
  const [groupDaily, setGroupDaily] = useState<GroupDailyRow[]>([]);
  const [freeDaily, setFreeDaily] = useState<GroupDailyRow[]>([]);
  const [pageDaily, setPageDaily] = useState<PageDailyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  // View options, remembered on this device.
  const [tab, setTabState] = useState<FunnelTab>('overview');
  const [range, setRangeState] = useState<RangeDays>(30);
  useEffect(() => {
    AsyncStorage.getItem(VIEW_PREF_KEY).then((raw) => {
      if (!raw) return;
      try {
        const v = JSON.parse(raw) as { tab?: FunnelTab; range?: RangeDays };
        if (v.tab && FUNNEL_TABS.some(x => x.value === v.tab)) setTabState(v.tab);
        if (v.range && (RANGE_OPTIONS as readonly number[]).includes(v.range)) setRangeState(v.range);
      } catch { /* ignore a bad stored value */ }
    }).catch(() => {});
  }, []);
  const setTab = useCallback((v: FunnelTab) => { setTabState(v); setRangeState((r) => { AsyncStorage.setItem(VIEW_PREF_KEY, JSON.stringify({ tab: v, range: r })).catch(() => {}); return r; }); }, []);
  const setRange = useCallback((v: RangeDays) => { setRangeState(v); setTabState((tb) => { AsyncStorage.setItem(VIEW_PREF_KEY, JSON.stringify({ tab: tb, range: v })).catch(() => {}); return tb; }); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [s, p, earnRows, gd, fd, pd] = await Promise.all([
        subscriberAdmin.listSnapshots(30),
        subscriberAdmin.listSubscribers({}),
        subscriberAdmin.listEarnings(400).catch(() => [] as EarningsDay[]),
        subscriberAdmin.listGroupDaily('pro', 200).catch(() => [] as GroupDailyRow[]),
        subscriberAdmin.listGroupDaily('free', 200).catch(() => [] as GroupDailyRow[]),
        subscriberAdmin.listPageDaily(200).catch(() => [] as PageDailyRow[]),
      ]);
      setSnaps(s);
      setSubs(p);
      setEarn(earnRows);
      setGroupDaily(gd);
      setFreeDaily(fd);
      setPageDaily(pd);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const latest = snaps[0];
  const previous = snaps[1];

  const activeNow = useMemo(() => subs.filter(s => s.status === 'active').length, [subs]);
  const earnings = useMemo(() => {
    const n = (v: number | string) => Number(v) || 0;
    const sorted = earn.slice().sort((a, b) => (a.earn_date < b.earn_date ? 1 : -1));
    const latest = sorted[0]?.earn_date;
    if (!latest) return null;
    const cutoff = new Date(latest + 'T00:00:00Z'); cutoff.setUTCDate(cutoff.getUTCDate() - 30);
    const cut = cutoff.toISOString().slice(0, 10);
    const last30 = sorted.filter(r => r.earn_date > cut && r.earn_date <= latest);
    const month = latest.slice(0, 7);
    const thisMonth = sorted.filter(r => r.earn_date.startsWith(month));
    const sum = (rows: EarningsDay[], k: keyof EarningsDay) => rows.reduce((a, r) => a + n(r[k] as number | string), 0);
    // Renewal wave: Meta bills monthly on the subscribe date, so this month's
    // subscription payouts vs the SAME calendar days last month is the churn
    // readout for the cohort that joined a month ago (9/2 checkpoint: the
    // 8/4–8/12 spurt renews 9/4–9/23).
    const dayOfMonth = parseInt(latest.slice(8, 10), 10);
    const prevMonthDate = new Date(latest + 'T00:00:00Z'); prevMonthDate.setUTCDate(1); prevMonthDate.setUTCMonth(prevMonthDate.getUTCMonth() - 1);
    const prevMonth = prevMonthDate.toISOString().slice(0, 7);
    const prevMonthSameDays = sorted.filter(r => r.earn_date.startsWith(prevMonth) && parseInt(r.earn_date.slice(8, 10), 10) <= dayOfMonth);
    const prevMonthFull = sorted.filter(r => r.earn_date.startsWith(prevMonth));
    const last7 = sorted.filter(r => r.earn_date > shiftDays(latest, -7) && r.earn_date <= latest);
    const monthAgoEnd = (() => { const d = new Date(latest + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return isoDay(d); })();
    const last7MonthAgo = sorted.filter(r => r.earn_date > shiftDays(monthAgoEnd, -7) && r.earn_date <= monthAgoEnd);
    return {
      latest,
      subs30: sum(last30, 'subscriptions_usd'),
      other30: sum(last30, 'content_monetization_usd') + sum(last30, 'stars_usd'),
      subsMonth: sum(thisMonth, 'subscriptions_usd'),
      month,
      all: sum(sorted, 'total_usd'),
      prevMonth,
      subsPrevMonthSameDays: sum(prevMonthSameDays, 'subscriptions_usd'),
      subsPrevMonthFull: sum(prevMonthFull, 'subscriptions_usd'),
      subs7: sum(last7, 'subscriptions_usd'),
      subs7MonthAgo: sum(last7MonthAgo, 'subscriptions_usd'),
      monthAgoEnd,
      dayOfMonth,
    };
  }, [earn]);

  const pulse = useMemo(() => groupPulse(groupDaily), [groupDaily]);
  // ENH-FUNNEL-06: one daily series across every imported source.
  const series = useMemo(() => buildDailySeries({ page: pageDaily, free: freeDaily, pro: groupDaily, earn }), [pageDaily, freeDaily, groupDaily, earn]);
  const todayET = getTodayET();
  const stageView = useMemo(() => funnelStages(series, subs, range), [series, subs, range]);
  const cohortRows = useMemo(() => cohorts(subs), [subs]);
  const fresh = useMemo(() => freshness(series, todayET), [series, todayET]);
  const ledger = useMemo(() => renewalLedger(subs, earn, shiftDay(todayET, -21), shiftDay(todayET, 10)), [subs, earn, todayET]);
  const csv = useMemo(() => seriesToCsv(series), [series]);
  const staleCount = fresh.filter(f => f.state === 'stale' || f.state === 'empty').length;
  const rosterGap = pulse ? activeNow - pulse.members : null;

  // Payouts by calendar month (newest first). Net revenue is Meta's imported
  // earnings, never a per-renewal constant (MKT-99, Ledger ruling 3).
  const byMonth = useMemo(() => {
    const n = (v: number | string) => Number(v) || 0;
    const m = new Map<string, { subs: number; other: number; total: number }>();
    for (const r of earn) {
      const k = r.earn_date.slice(0, 7);
      const cur = m.get(k) ?? { subs: 0, other: 0, total: 0 };
      cur.subs += n(r.subscriptions_usd);
      cur.other += n(r.content_monetization_usd) + n(r.stars_usd);
      cur.total += n(r.total_usd);
      m.set(k, cur);
    }
    return Array.from(m.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [earn]);
  // Gross list-price figures from each member's own price schedule (lib/proPricing).
  const metaActive = useMetaActive();
  const head = useMemo(() => grossWithHeadcount(subs, metaActive, getTodayET()), [subs, metaActive]);
  const gross = head.roster;
  const billedThisMonth = useMemo(() => expectedGrossForMonth(subs, getTodayET().slice(0, 7)), [subs]);
  const pageSubs = useMemo(() => {
    const r = pageDaily.slice().sort((a, b) => (a.day < b.day ? 1 : -1)).find(x => typeof x.subscribers_total === 'number');
    return r ? { value: r.subscribers_total as number, day: r.day } : null;
  }, [pageDaily]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (err) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ color: colors.error, fontSize: 12 }}>{err}</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 4 }}>Funnel Intelligence</Text>
        <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 12 }}>
          {headcountLine(head)} · latest snapshot {latest?.snapshot_date ?? '—'}
          {staleCount > 0 ? ` · ${staleCount} data source${staleCount > 1 ? 's' : ''} out of date (see Data)` : ''}
        </Text>
        <Segmented value={tab} onChange={setTab} options={FUNNEL_TABS} />
        {(tab === 'overview' || tab === 'funnel' || tab === 'trends') && (
          <View style={{ marginTop: 8 }}>
            <Segmented label="RANGE" value={range} onChange={setRange} options={RANGE_OPTIONS.map(d => ({ value: d, label: `${d}d` }))} />
          </View>
        )}
      </View>

      {tab === 'overview' && (
        <View>
          <SectionTitle>{`Last ${range} days vs the ${range} before`}</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <KpiTile series={series} metric="views" range={range} />
            <KpiTile series={series} metric="visits" range={range} />
            <KpiTile series={series} metric="follows" range={range} />
            <KpiTile series={series} metric="freeJoins" range={range} />
            <KpiTile series={series} metric="freeActive" range={range} />
            <KpiTile series={series} metric="proMembers" range={range} />
            <KpiTile series={series} metric="subsUsd" range={range} />
          </View>
        </View>
      )}

      {tab === 'funnel' && <StageFunnel view={stageView} />}

      {tab === 'trends' && <TrendExplorer series={series} range={range} />}

      {tab === 'subscribers' && <CohortTable rows={cohortRows} />}

      {tab === 'data' && (
        <>
          <FreshnessTable rows={fresh} />
          <Card style={{ padding: 12 }}>
            <SectionTitle>Export</SectionTitle>
            <ExportCsvButton csv={csv} filename={`hm-funnel-daily-${todayET}.csv`} />
            <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
              One row per day, every metric on this screen. Counts and dollars only — no member names or emails.
            </Text>
          </Card>
        </>
      )}

      {tab === 'overview' && latest && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <MetricTile
            label="PAGE FOLLOWERS"
            value={latest.page_followers.toLocaleString()}
            sub={previous ? `${(latest.page_followers - previous.page_followers >= 0 ? '+' : '')}${latest.page_followers - previous.page_followers} vs prev` : undefined}
          />
          <MetricTile
            label="MEMBERS · FREE GROUP"
            value={latest.free_group_members.toLocaleString()}
            sub={previous ? `${(latest.free_group_members - previous.free_group_members >= 0 ? '+' : '')}${latest.free_group_members - previous.free_group_members} vs prev` : undefined}
            color={colors.teal}
          />
          <MetricTile
            label="SUBSCRIBERS · ROSTER"
            value={String(latest.active_pro_subscribers)}
            sub={headcountLine(head)}
            color={colors.success}
          />
          {pulse && (
            <MetricTile
              label="SUBSCRIBERS · PRO GROUP"
              value={String(pulse.members)}
              sub={`Insights, as of ${pulse.asOf.slice(5)}${pulse.membersWeekAgo != null ? ` · ${signed(pulse.members - pulse.membersWeekAgo)} in 7d` : ''}${rosterGap && rosterGap > 0 ? ` · roster +${rosterGap}` : ''}`}
              color={rosterGap && rosterGap > 2 ? colors.gold : colors.success}
            />
          )}
          <MetricTile
            label="CONVERSION · ROSTER"
            value={`${(Number(latest.conversion_rate) * 100).toFixed(1)}%`}
            sub={previous ? `${((Number(latest.conversion_rate) - Number(previous.conversion_rate)) * 100).toFixed(2)}pp vs prev` : undefined}
            color={colors.gold}
          />
          {pulse && latest.free_group_members > 0 && (
            <MetricTile
              label="CONVERSION · REAL"
              value={`${((pulse.members / latest.free_group_members) * 100).toFixed(1)}%`}
              sub="subscribers (Pro group) ÷ members (free group)"
              color={colors.gold}
            />
          )}
          {/* MKT-99: gross MRR from per-subscriber prices (new price from the member's
              first renewal after the change date). Net is the Meta payouts section. */}
          <MetricTile
            label="GROSS MRR · TODAY'S PRICES"
            value={`${head.estimate ? '≈ ' : ''}${money(head.grossToday)}`}
            sub={(head.estimate
              ? `ESTIMATE · ${headcountLine(head)} · ${head.unknown > 0 ? `${head.unknown} not on the roster assumed at ${money(head.unknownPrice)} (renewal dates unknown)` : `trimmed by ${head.excess} roster rows Meta no longer counts, at ${money(head.unknownPrice)}`} · roster alone ${money(gross.grossToday)} · `
              : `${headcountLine(head)} · `)
              + (gross.mixed
                ? `${gross.onNewPrice} at ${PRO_PRICE_DISPLAY}, ${gross.onOldPrice} still on their old price`
                : `all on the roster at ${PRO_PRICE_DISPLAY}`)}
            color={colors.primary}
          />
          {gross.mixed && (
            <MetricTile
              label="GROSS MRR · ALL SWITCHED (EXPECTED)"
              value={`${head.estimate ? '≈ ' : ''}${money(head.grossAtFullSwitch)}`}
              sub={`expected from ${gross.lastSwitchDate} if nobody leaves · the switch at renewal is not yet confirmed in Meta payouts${head.estimate ? ` · ESTIMATE, counts all ${head.metaActive}` : ''}`}
              color={colors.primary}
            />
          )}
          <MetricTile
            label={`LIST BILLINGS · ${getTodayET().slice(0, 7)}`}
            value={money(billedThisMonth.gross)}
            sub={`${billedThisMonth.renewals} billings at list price · roster members only${head.unknown ? ` (${head.unknown} more not on the roster)` : ''} · net = Meta payouts below`}
          />
        </View>
      )}

      {tab === 'revenue' && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <MetricTile label="GROSS MRR · TODAY'S PRICES" value={`${head.estimate ? '≈ ' : ''}${money(head.grossToday)}`} sub={`${headcountLine(head)}${head.estimate ? ' · ESTIMATE' : ''}`} color={colors.primary} />
          <MetricTile label={`LIST BILLINGS · ${todayET.slice(0, 7)}`} value={money(billedThisMonth.gross)} sub={`${billedThisMonth.renewals} roster billings at list price`} />
        </View>
      )}

      {tab === 'revenue' && earnings && (
        <View>
          <SectionTitle>Meta payouts (actual, net of platform cut)</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <MetricTile label="SUBS · LAST 30D" value={`$${earnings.subs30.toFixed(2)}`} sub={`through ${earnings.latest}`} color={colors.success} />
            <MetricTile label={`SUBS · ${earnings.month}`} value={`$${earnings.subsMonth.toFixed(2)}`} sub="month to date" color={colors.success} />
            <MetricTile label="OTHER · LAST 30D" value={`$${earnings.other30.toFixed(2)}`} sub="content + stars" />
            <MetricTile label="ALL-TIME" value={`$${earnings.all.toFixed(2)}`} sub="since 2026-04-14" color={colors.gold} />
          </View>
          {byMonth.length > 0 && (
            <Card style={{ padding: 12, marginTop: 10 }}>
              <SectionTitle>Payouts by month</SectionTitle>
              <View style={{ flexDirection: 'row', paddingVertical: 4, gap: 6 }}>
                <Text style={{ flex: 1.2, fontSize: 9, color: colors.textTertiary, letterSpacing: 1 }}>MONTH</Text>
                <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>SUBS</Text>
                <Text style={{ width: 60, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>OTHER</Text>
                <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>TOTAL</Text>
              </View>
              {byMonth.map(([month, v]) => (
                <View key={month} style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
                  <Text style={{ flex: 1.2, fontSize: 11, color: colors.text }}>{month}{month === earnings.month ? ` (to ${earnings.dayOfMonth})` : ''}</Text>
                  <Text style={{ width: 70, fontSize: 11, color: colors.success, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '700' }}>{money(v.subs)}</Text>
                  <Text style={{ width: 60, fontSize: 11, color: colors.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{money(v.other)}</Text>
                  <Text style={{ width: 70, fontSize: 11, color: colors.text, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{money(v.total)}</Text>
                </View>
              ))}
              <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
                Net of Meta&apos;s cut, as paid. OTHER = content monetization + stars; the April spike is a single day.
              </Text>
            </Card>
          )}
        </View>
      )}

      {tab === 'revenue' && <RenewalLedgerTable rows={ledger} today={todayET} />}

      {tab === 'revenue' && earnings && earnings.subsPrevMonthSameDays > 0 && (
        <Card style={{ padding: 12 }}>
          <SectionTitle>Renewal wave (subscription payouts)</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <MetricTile
              label={`${earnings.month} · DAYS 1–${earnings.dayOfMonth}`}
              value={money(earnings.subsMonth)}
              sub={`${earnings.prevMonth} same days: ${money(earnings.subsPrevMonthSameDays)}`}
              color={colors.success}
            />
            <MetricTile
              label="VS SAME DAYS LAST MONTH"
              value={`${((earnings.subsMonth / earnings.subsPrevMonthSameDays) * 100).toFixed(0)}%`}
              sub={`${earnings.prevMonth} full month: ${money(earnings.subsPrevMonthFull)}`}
              color={earnings.subsMonth / earnings.subsPrevMonthSameDays < 0.85 ? colors.error : colors.success}
            />
            {earnings.subs7MonthAgo > 0 && (
              <MetricTile
                label="LAST 7D VS 7D A MONTH AGO"
                value={`${((earnings.subs7 / earnings.subs7MonthAgo) * 100).toFixed(0)}%`}
                sub={`${money(earnings.subs7)} vs ${money(earnings.subs7MonthAgo)} (to ${earnings.monthAgoEnd.slice(5)})`}
                color={earnings.subs7 / earnings.subs7MonthAgo < 0.85 ? colors.error : colors.success}
              />
            )}
          </View>
          <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
            Meta bills each subscriber monthly on their subscribe date, so this month&apos;s payouts on the same calendar
            days as last month is the renewal rate of the cohort that joined a month earlier. Daily postings wobble
            ±1 day — read the ratio over a week, not a day. Below ~85% the cohort is leaving. Paste a fresh earnings
            export (Sub Import → 💵) to move the &quot;through&quot; date.
          </Text>
        </Card>
      )}

      {tab === 'subscribers' && pulse && (
        <Card style={{ padding: 12 }}>
          <SectionTitle>{`Pro group engagement pulse · through ${pulse.asOf}`}</SectionTitle>
          <View style={{ flexDirection: 'row', paddingVertical: 4, gap: 6 }}>
            <Text style={{ flex: 2, fontSize: 9, color: colors.textTertiary, letterSpacing: 1 }}>PER DAY</Text>
            <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>LAST 7D</Text>
            <Text style={{ width: 70, fontSize: 9, color: colors.textTertiary, letterSpacing: 1, textAlign: 'right' }}>PRIOR 7D</Text>
          </View>
          {([
            ['Posts', pulse.now.posts, pulse.prev.posts],
            ['Member comments', pulse.now.comments, pulse.prev.comments],
            ['Reactions', pulse.now.reactions, pulse.prev.reactions],
            ['Active members', pulse.now.active, pulse.prev.active],
          ] as Array<[string, number, number]>).map(([label, a, b]) => (
            <View key={label} style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
              <Text style={{ flex: 2, fontSize: 11, color: colors.text }}>{label}</Text>
              <Text style={{ width: 70, fontSize: 11, color: a < b * 0.7 ? colors.error : colors.text, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '700' }}>{a.toFixed(1)}</Text>
              <Text style={{ width: 70, fontSize: 11, color: colors.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{b.toFixed(1)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
            <Text style={{ flex: 2, fontSize: 11, color: colors.text }}>Active share of members</Text>
            <Text style={{ width: 70, fontSize: 11, color: colors.text, textAlign: 'right', fontWeight: '700' }}>{pulse.members ? `${((pulse.now.active / pulse.members) * 100).toFixed(0)}%` : '—'}</Text>
            <Text style={{ width: 70, fontSize: 11, color: colors.textSecondary, textAlign: 'right' }}>{pulse.membersWeekAgo ? `${((pulse.prev.active / pulse.membersWeekAgo) * 100).toFixed(0)}%` : '—'}</Text>
          </View>
          <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>
            {pulse.zeroCommentDays} of the last {pulse.now.days} days had zero member comments.
            {pulse.membersWeekAgo != null ? ` Members ${pulse.membersWeekAgo} → ${pulse.members} over the week.` : ''}
            {' '}Every engagement peak in this group&apos;s history was a human thread (a question asked or answered), never a
            templated drop; comments falling toward zero preceded both member slides (June–July and September).
            Refresh by pasting the Group Insights download into Sub Import → 🔥 Insights.
          </Text>
        </Card>
      )}

      {tab === 'funnel' && <FreeMembersCard rows={freeDaily} members={latest ? latest.free_group_members : null} />}

      {tab === 'funnel' && <PageReachCard rows={pageDaily} />}

      {tab === 'data' && latest && Number(latest.active_pro_subscribers) !== activeNow && (
        <Card style={{ padding: 12, borderColor: colors.gold + '55' }}>
          <Text style={{ fontSize: 11, color: colors.gold, fontWeight: '700' }}>
            ⚠ Snapshot drift: roster has {activeNow} active subs, latest snapshot shows {latest.active_pro_subscribers}.
            Record a new snapshot to refresh.
          </Text>
        </Card>
      )}

      {(tab === 'overview' || tab === 'subscribers') && head.metaActive !== null && head.excess > 0 && (
        <Card style={{ padding: 12, borderColor: colors.gold + '55' }}>
          <Text style={{ fontSize: 11, color: colors.gold, fontWeight: '700' }}>
            ⚠ The roster has {head.excess} more active than Meta counts ({head.onRoster} on the roster, {head.metaActive} at Meta as of {head.metaAsOf}).
            {' '}{head.excess} of the roster rows have most likely cancelled, and nothing imported says which. Gross above is trimmed by {head.excess} at the old price and marked as an estimate.
            Mark a member churned only when you know they cancelled.
          </Text>
        </Card>
      )}

      {tab === 'subscribers' && (groupDaily.filter(r => r.total_members != null).length >= 2
        ? <MembersTrend rows={groupDaily} />
        : snaps.length >= 2 && <TrendBars snaps={snaps} />)}

      {tab === 'funnel' && <VelocityCard snaps={snaps} pulse={pulse} />}

      {tab === 'subscribers' && <RecentConversions subs={subs} />}

      {tab === 'subscribers' && <AcquisitionBreakdown subs={subs} />}

      {tab === 'data' && <SnapshotForm onSaved={load} latestActive={activeNow} />}
    </ScrollView>
  );
}

export default function FunnelDashboardView() {
  return <AdminKeyGate><FunnelDashboardInner /></AdminKeyGate>;
}
