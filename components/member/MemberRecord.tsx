/**
 * MKT-108 M5 restore step 5 — the member Track record in the app's own form (operator ruling
 * 2026-12-14). Layout and styles are the app screen's (app/track-record.tsx): back header, the
 * period and board pills, the summary band, the day-by-day stream, the brand line.
 *
 * It differs from the app screen only in the ruled ways:
 *  1. every read goes through member_matches (the server applies the member's period and the
 *     late-board rule), a month at a time;
 *  3. posted place reads 1st … 6th;
 *  5. Free has 7 / 30 / the Free period; Pro has 7 / 30 / 90 / the full record.
 * A tap on a match opens the number sheet (restore step 4).
 */
import { ReceiptsLine } from '@/components/member/Social';
import React, { useMemo, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { scopeAccent } from '@/lib/scopeAccent';
import { useCountUp } from '@/hooks/useCountUp';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { LoadingPhrase } from '@/components/LoadingPhrase';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MatchPill, MatchTiles, useOpenMatch } from '@/components/member/Match';
import { MATCH_WORDS, onTime } from '@/lib/memberMatch';
import { LoadFailed, streamName, useMemberLoad } from '@/components/member/parts';
import { RECORD_COPY } from '@/constants/recordCopy';
import { RECORD_STAMP } from '@/constants/recordStamp';
import { WHERE_PLAY_COPY, wherePlayShown, type WherePlay } from '@/constants/wherePlay';
import { getHomeStream } from '@/lib/memberAuth';
import { addDays, byDateDesc, fmtDay, fmtShort, getBoardTimes, getMatches, getWherePlay, sortMatches, type MatchRow, type Scope } from '@/lib/memberData';
import { CoveredRow, PRO_COPY, useProSheet } from '@/components/member/ProCovered';
import { WideTable, type WideRow, useGutter, useWide, wideCol } from '@/components/member/Wide';

const R = C.record;
const SCOPE_LABEL: Record<string, string> = { midday: 'Midday', evening: 'Evening', allday: 'All Day' };
const SCOPE_ICON: Record<string, string> = { midday: '☀️', evening: '🌙', allday: '◈' };
const SESSION_ICON: Record<string, string> = { midday: '☀️', evening: '🌙' };
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86_400_000);
const dayLabel = (date: string, today: string) => (date === today ? C.ledger.today : date === addDays(today, -1) ? C.ledger.yesterday
  : fmtShort(date));
type Period = number | 'all';
type ScopeFilter = 'all' | Scope;

/** Marks the reel rig reads (scripts/render-verification-reel.ts): a day, a row and its kind, a row's number. Web only, never shown. */
const mark = (m: Record<string, string>) => (Platform.OS === 'web' ? ({ dataSet: m } as object) : {});

/** `capture` is the phone app's reel view (/track-record?capture=1): no controls, no links, figures at rest. The rows are the same. */
export default function MemberRecord({ capture = false, scope: startScope = 'all' }: { capture?: boolean; scope?: ScopeFilter } = {}) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const wide = useWide(), gutter = useGutter();
  const band = wide ? { paddingHorizontal: gutter } : undefined;
  const [period, setPeriod] = useState<Period>(30);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(startScope);
  /** JOIN-PROOF-1 B: every state, or only the member's saved one. */
  const [mine, setMine] = useState(false);
  const openPro = useProSheet();

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const want = period === 'all' ? a.history_from : addDays(a.today_et, -(period - 1));
    const since = want < a.history_from ? a.history_from : want;
    // A single answer is capped at 1,000 rows by the API, so ask a month at a time (about 130 matches a month today).
    const times = capture ? await getBoardTimes(ses) : null;   // the reel only: which rows it may feature as seen before the draw. Every row counts (Ledger 2026-12-16, 10:35 AM).
    // The reel shows neither the state switch nor a stamp, so it asks for neither.
    const [home, where] = capture ? [null, null] : await Promise.all([getHomeStream(ses).catch(() => null), getWherePlay(ses).then(wherePlayShown).catch(() => null)]);
    const out: MatchRow[] = [];
    for (let to = a.today_et; to >= since; to = addDays(to, -31)) out.push(...await getMatches(ses, addDays(to, -30) < since ? since : addDays(to, -30), to));
    return { since, period, rows: out, times, home, where };
  }, [period]);

  const a = state?.access;
  const openMatch = useOpenMatch(!!a?.pro);
  const times = state?.data.times ?? null;
  const today = a?.today_et ?? '';
  const span = a ? daysBetween(a.history_from, a.today_et) + 1 : 0;
  const options: Period[] = !a ? [7, 30] : a.pro ? [7, 30, 90, 'all'] : [7, 30, ...(span > 30 ? [span] : [])];
  const d = state?.data;
  const fresh = !!d && d.period === period;
  const label = !d ? '' : d.period === 'all' ? R.full : R.last.replace('{n}', String(Math.min(d.period, daysBetween(d.since, today) + 1)));

  const only = mine && d?.home ? d.home : null;
  const scoped = useMemo(() => (!d ? [] : d.rows.filter(x => (scopeFilter === 'all' || x.scope === scopeFilter) && (!only || x.jurisdiction === only))), [d, scopeFilter, only]);
  const grouped = useMemo(() => byDateDesc(sortMatches(scoped), x => x.slate_date).map(g => ({ ...g, rows: [...g.rows].sort((x, y) => Number(y.match_type === 'straight') - Number(x.match_type === 'straight')) })), [scoped]);
  // 1.4: every day of the period, newest first. Today is listed only once it has a match (it is not graded until tonight).
  const byDay = useMemo(() => new Map(grouped.map(g => [g.date, g])), [grouped]);
  const days = useMemo(() => { const out: string[] = []; if (!d || !today) return out; for (let x = byDay.has(today) ? today : addDays(today, -1); x >= d.since; x = addDays(x, -1)) out.push(x); return out; }, [d, today, byDay]);
  const summary = useMemo(() => {
    const rows = scoped, straight = rows.filter(x => x.match_type === 'straight').length;
    return { total: rows.length, straight, box: rows.length - straight, days: new Set(rows.map(x => x.slate_date)).size, states: new Set(rows.map(x => x.jurisdiction)).size };
  }, [scoped]);
  // Days in the period that are complete, plus today once it has a match (the app's count).
  const daysDen = !d ? 0 : Math.max(0, daysBetween(d.since, addDays(today, -1)) + 1) + (scoped.some(x => x.slate_date === today) ? 1 : 0);
  const badge = (n: number) => (n && !only ? <View style={s.dayBadge}><Text style={s.dayBadgeText}>{n === 1 ? R.dayOne : R.dayMany.replace('{n}', String(n))}</Text></View> : null);
  const back = () => { if (router.canGoBack()) router.back(); else router.replace('/results' as never); };

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={[s.header, band]}>
        <TouchableOpacity onPress={back} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.title}>{R.title}</Text>
          <Text style={s.subtitle}>{R.sub.replace('{period}', label || R.last.replace('{n}', String(period === 'all' ? span : period)))}</Text>
        </View>
      </View>
      {capture ? null : <ReceiptsLine />}

      {capture ? null : <View style={[s.controlsRow, band]}>
        {options.map(w => (
          <TouchableOpacity key={String(w)} style={[s.pill, period === w && s.pillOn]} onPress={() => setPeriod(w)} accessibilityRole="button" accessibilityState={{ selected: period === w }}>
            <Text style={[s.pillText, period === w && s.pillTextOn]}>{w === 'all' ? R.all : `${w}D`}</Text>
          </TouchableOpacity>
        ))}
        <View style={s.controlsDivider} />
        {(['all', 'midday', 'evening', 'allday'] as const).map(sc => (
          <TouchableOpacity key={sc} style={[s.pill, scopeFilter === sc && s.pillOn]} onPress={() => setScopeFilter(sc)} accessibilityRole="button" accessibilityState={{ selected: scopeFilter === sc }}>
            <Text style={[s.pillText, scopeFilter === sc && s.pillTextOn]}>{sc === 'all' ? R.allScopes : `${SCOPE_ICON[sc]} ${SCOPE_LABEL[sc]}`}</Text>
          </TouchableOpacity>
        ))}
      </View>}

      {capture || !d ? null : <View style={[s.controlsRow, band]}>
        {([false, true] as const).map(m => (
          <TouchableOpacity key={String(m)} testID={m ? 'record-mine' : 'record-all'} style={[s.pill, s.modePill, (!!only) === m && s.pillOn]} accessibilityRole="button" accessibilityState={{ selected: (!!only) === m }}
            onPress={() => { if (m && !d.home) { router.push('/my-account' as never); return; } setMine(m); }}>
            <Text style={[s.pillText, s.modeText, (!!only) === m && s.pillTextOn]}>{!m ? RECORD_COPY.all : d.home ? `${RECORD_COPY.mine}: ${streamName(d.home)}` : RECORD_COPY.choose}</Text>
          </TouchableOpacity>
        ))}
        <RecordStamp mine={!!only} pro={!!a?.pro} where={d.where} onFree={() => openPro('record')} />
      </View>}

      {failed ? (
        <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
      ) : !state || !fresh ? (
        <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          <NeonSkeleton variant="row" count={7} />
          <LoadingPhrase style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center' }} phrases={[...R.loading]} />
        </View>
      ) : scoped.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Text style={{ fontSize: 32, marginBottom: 10 }}>🧾</Text>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6, textAlign: 'center' }}>
            {R.none.replace('{period}', label)}{scopeFilter !== 'all' ? R.noneFor.replace('{board}', SCOPE_LABEL[scopeFilter]) : ''}
          </Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center' }}>{R.noneSub}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[s.scroll, wide && wideCol]} showsVerticalScrollIndicator={false}>
          {/* R-A (JOIN-PROOF-1 B4): the state mode carries no count, here or beside a day. */}
          {only ? null : <View style={s.summaryCard}>
            <View style={s.summaryRow}>
              <SummaryStat snap={capture} value={summary.total} label={R.matches} color={colors.cyan} />
              <View style={s.summaryDivider} />
              <SummaryStat snap={capture} value={summary.straight} label={R.straight} color={colors.gold} />
              <View style={s.summaryDivider} />
              <SummaryStat snap={capture} value={summary.box} label={R.box} color={colors.success} />
              <View style={s.summaryDivider} />
              <SummaryStat snap={capture} value={summary.days} suffix={`/${daysDen}`} label={R.days} color={colors.purple} />
            </View>
            <Text style={s.summarySub}>{R.across.replace('{n}', String(summary.states)).replace('{period}', label)}</Text>
          </View>}

          {/* P6: one table at 1024 px and wider. The same rows: every match, and every day with none. */}
          {wide ? <WideTable head={R.table} flex={[2, 1.3, 1.6, 1.4, 1, 1.2, 2.6, 1.2]} rows={days.flatMap((date): WideRow[] => { const g = byDay.get(date); return !g
            ? [{ key: date, dim: true, cells: [dayLabel(date, today), '', '–', '', '', '', '', ''] }]
            : g.rows.map((x, i) => {
              const straight = x.match_type === 'straight', shown = straight ? x.result_digits : x.posted_order;
              return { key: `${date}-${i}`, onPress: () => openMatch(x), label: `${shown}, ${MATCH_WORDS[x.match_type].stamp}, ${streamName(x.jurisdiction)}`,
                cells: [i === 0 ? dayLabel(date, today) : '', <Text key="n" style={s.hitCombo}>{shown}</Text>, <MatchPill key="m" type={x.match_type} size={10} />,
                  SCOPE_LABEL[x.scope] ?? x.scope, x.rank ? C.posted[x.rank - 1] : '', x.result_digits, streamName(x.jurisdiction), C.session[x.session]] };
            }); })} /> : null}
          {(wide ? [] : days).map(date => { const g = byDay.get(date); return !g ? (
            // 1.4: a day with no match is listed too, one dim line.
            <View key={date} {...mark({ trDay: date })} style={s.noMatchRow}><Text style={s.noMatchDate}>{dayLabel(date, today)}</Text><Text accessibilityLabel={R.noMatch} style={s.noMatchText}>–</Text></View>
          ) : (
            <View key={g.date} style={s.daySection}>
              <View {...mark({ trDay: g.date })} style={s.dayHeader}>
                <Text style={s.dayLabel}>{dayLabel(g.date, today)}</Text>
                {g.date >= addDays(today, -1) ? <Text style={s.dayDate}>{fmtShort(g.date)}</Text> : null}
                {badge(g.rows.length)}
              </View>
              {g.rows.map((x, i) => {
                const tint = scopeAccent(x.scope, colors);
                const straight = x.match_type === 'straight';
                const shown = straight ? x.result_digits : x.posted_order, late = capture && !onTime(x, times);
                return (
                  <TouchableOpacity key={i} {...mark({ trRow: x.match_type, ...(late ? { trLate: '1' } : {}) })} style={[s.hitRow, { borderLeftColor: tint }]} onPress={() => openMatch(x)} activeOpacity={0.85}
                    accessibilityRole="button" accessibilityLabel={`${shown}, ${MATCH_WORDS[x.match_type].stamp}, ${streamName(x.jurisdiction)}`}>
                    <Text style={s.hitSessIcon}>{SESSION_ICON[x.session] ?? '◈'}</Text>
                    <View {...mark({ trNumber: shown })}><MatchTiles digits={shown} type={x.match_type} w={20} h={30} size={17} /></View>
                    <View style={{ flex: 1 }}>
                      <MatchPill type={x.match_type} size={10} />
                      <Text style={s.hitMain}>
                        <Text style={[s.hitScope, { color: tint }]}>{SCOPE_LABEL[x.scope] ?? x.scope}</Text>
                        {' '}{SCOPE_ICON[x.scope] ?? ''}
                      </Text>
                      <Text style={s.hitMeta}>{R.drew.replace('{digits}', x.result_digits).replace('{state}', x.jurisdiction).replace('{part}', C.session[x.session])}</Text>
                    </View>
                    {x.rank ? <View style={s.rankChip}><Text style={s.rankChipText}>{C.posted[x.rank - 1]}</Text></View> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ); })}

          {/* 2.3d: the rows older than the Free window are Pro's. */}
          {a && !a.pro && !capture ? <CoveredRow origin="record" line={PRO_COPY.where.record} /> : null}

          <View style={s.brandFooter}>
            <Text style={s.brandWordmark}>HITMASTER <Text style={{ color: colors.cyan }}>ZK6</Text></Text>
            <Text style={s.brandFooterMeta}>{R.foot.replace('{date}', fmtDay(today))}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', marginTop: 8, lineHeight: 14 }]}>{C.recordSub}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', lineHeight: 14 }]}>{a?.pro ? C.windowPro : C.windowFree}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', lineHeight: 14 }]}>{C.equal}</Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/**
 * The stamp beside the switch. State mode: blue, words only. All states: yellow, and only while the operator's where-to-play link is set
 * (WTP-RULE-1: inside the app only). Pro opens that link; Free opens the Pro offer and is never shown the link.
 */
function RecordStamp({ mine, pro, where, onFree }: { mine: boolean; pro: boolean; where: WherePlay | null; onFree: () => void }) {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const ink = scheme === 'light' ? '#FFFFFF' : '#0A0613';
  if (mine) return <View testID="stamp-state" style={[s.stamp, { backgroundColor: colors.blue, borderColor: colors.blue }]}><Text style={[s.stampText, { color: ink }]}>{RECORD_COPY.stamp}</Text></View>;
  if (!where) return null;
  return (
    <TouchableOpacity testID="stamp-all" accessibilityRole={pro ? 'link' : 'button'} accessibilityLabel={RECORD_STAMP.all} onPress={() => { if (pro) void Linking.openURL(where.url); else onFree(); }}
      style={{ minHeight: 44, justifyContent: 'center', maxWidth: '100%', flexShrink: 1 }}>
      <View style={[s.stamp, { backgroundColor: colors.gold, borderColor: colors.gold }]}><Text style={[s.stampText, { color: ink }]}>{RECORD_STAMP.all}</Text></View>
      {pro ? <Text testID="stamp-note" style={s.stampNote}>{WHERE_PLAY_COPY.availability}{where.paid ? ` ${WHERE_PLAY_COPY.paidLine}` : ''}</Text> : null}
    </TouchableOpacity>
  );
}

function SummaryStat({ value, label, color, suffix, snap }: { value: number; label: string; color: string; suffix?: string; snap?: boolean }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const display = useCountUp(value, snap ? { duration: 0 } : undefined);
  return (
    <View style={s.summaryStat}>
      <Text style={[s.summaryValue, { color }]}>{display}{suffix ?? ''}</Text>
      <Text style={s.summaryLabel}>{label}</Text>
    </View>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  subtitle: { fontSize: 11, color: colors.textTertiary, marginTop: 2, fontFamily: theme.typography.fontFamily.mono },

  scroll: { padding: 14, paddingBottom: 40, gap: 12 },

  summaryCard: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  summaryStat: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: 22, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: -0.4 },
  summaryLabel: { fontSize: 9, fontWeight: '900', color: colors.textTertiary, letterSpacing: 1.2, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 2 },
  summaryDivider: { width: 1, height: 28, backgroundColor: colors.border },
  summarySub: { fontSize: 10, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono, textAlign: 'center', marginTop: 8, letterSpacing: 0.3 },

  daySection: { gap: 6 },
  noMatchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 6, opacity: 0.62 },
  noMatchDate: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  noMatchText: { fontSize: 12, color: colors.textTertiary },
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  dayLabel: { fontSize: 13, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  dayDate: { fontSize: 11, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  dayBadge: { marginLeft: 'auto', backgroundColor: colors.gold + '22', borderWidth: 1, borderColor: colors.gold + '66', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  dayBadgeText: { fontSize: 9, fontWeight: '900', color: colors.gold, fontFamily: theme.typography.fontFamily.monoBold },

  // MKT-51 Tier A controls
  controlsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  controlsDivider: { width: 1, height: 18, backgroundColor: colors.border, marginHorizontal: 2 },
  pill: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 4, borderRadius: 99, borderWidth: 1, borderColor: colors.border },
  pillOn: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
  modePill: { paddingHorizontal: 16 },
  modeText: { fontSize: 13 },
  stamp: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderWidth: 2, borderRadius: 6, transform: [{ rotate: '-2deg' }] },
  stampText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6, fontFamily: theme.typography.fontFamily.monoBold },
  stampNote: { fontSize: 11, lineHeight: 15, color: colors.textSecondary, marginTop: 4 },
  pillText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
  pillTextOn: { color: colors.primary, fontWeight: '900' },

  hitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: colors.card, borderRadius: 10, borderLeftWidth: 3, borderColor: colors.border, borderWidth: 1 },
  rankChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  rankChipText: { fontSize: 9, fontWeight: '900', color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 },

  brandFooter: { alignItems: 'center', gap: 2, marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  brandWordmark: { fontSize: 11, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 2 },
  brandFooterMeta: { fontSize: 9, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  hitSessIcon: { fontSize: 16 },
  hitCombo: { fontSize: 18, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 3, minWidth: 60 },
  hitMain: { fontSize: 11, color: colors.textSecondary },
  hitTypeLabel: { fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 },
  hitScope: { fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold },
  hitMeta: { fontSize: 10, color: colors.textTertiary, marginTop: 2, fontFamily: theme.typography.fontFamily.mono },
});
