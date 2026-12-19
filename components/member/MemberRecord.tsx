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
 *
 * RECORD-2 (Ledger 12/18 10:55 PM) Parts 2, 3 and 6: one title, "All states | Your state(s)", one row of period and board, all of it folded
 * into one line once scrolled past; state mode is the compact day row the public pages use (lib/recordRows.ts), 30 days at a time; the ways
 * in (lib/recordPath.ts) set the view and may name a day and a number. The reel's view (`capture`) is as it was, to the letter.
 */
import { ReceiptsLine } from '@/components/member/Social';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronDown from 'lucide-react-native/dist/esm/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { scopeAccent } from '@/lib/scopeAccent';
import { useCountUp } from '@/hooks/useCountUp';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { LoadingPhrase } from '@/components/LoadingPhrase';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { CoveredTiles, MatchPill, MatchTiles, useOpenMatch } from '@/components/member/Match';
import { MATCH_WORDS, isCoveredMatch, matchLook, onTime } from '@/lib/memberMatch';
import { LoadFailed, streamName, useMemberLoad } from '@/components/member/parts';
import { RECORD_LINK as T } from '@/constants/recordLinks';
import { STATES_COPY } from '@/constants/myStatesCopy';
import { RECORD_STAMP } from '@/constants/recordStamp';
import { WHERE_PLAY_COPY, wherePlayShown, type WherePlay } from '@/constants/wherePlay';
import { getSession } from '@/lib/memberAuth';
import { getUsedStates, setMyStates } from '@/lib/myStates';
import { readRecordPath, recordOpen } from '@/lib/recordPath';
import { ROW, ROW_COPY, dayRows, recordItems, recordRow, waitingNote, type RecordRow } from '@/lib/recordRows';
import { countVisitEvent } from '@/lib/visitCount';
import { RecordRows } from '@/components/member/RecordRows';
import { Segmented } from '@/components/member/Segmented';
import { Sheet } from '@/components/member/Sheet';
import { StateChips, StateSheet } from '@/components/member/MyStates';
import { Zk30Stamp } from '@/components/member/Zk30Explainer';
import { addDays, byDateDesc, fmtDay, fmtShort, getBoardTimes, getBoards, getMatches, getResults, getWherePlay, sortMatches, type BoardRow, type MatchRow, type ResultRow, type Scope } from '@/lib/memberData';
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
  const q = useLocalSearchParams<Record<string, string>>(), key = capture ? '' : JSON.stringify(q);
  const view = useMemo(() => readRecordPath(capture ? {} : (JSON.parse(key || '{}') as Record<string, unknown>)), [capture, key]);
  const [period, setPeriod] = useState<Period>(view.period);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(capture ? startScope : view.board);
  /** Every state, or only the member's own (lib/myStates.ts). */
  const [mine, setMine] = useState(view.mode === 'state');
  // The same screen opened again by another door: the new door's view.
  useEffect(() => { if (capture) return; setPeriod(view.period); setScopeFilter(view.board); setMine(view.mode === 'state'); }, [view, capture]);
  const openPro = useProSheet();
  const insets = useSafeAreaInsets();

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const want = period === 'all' ? a.history_from : addDays(a.today_et, -(period - 1));
    const since = want < a.history_from ? a.history_from : want;
    // A single answer is capped at 1,000 rows by the API, so ask a month at a time (about 130 matches a month today).
    const times = capture ? await getBoardTimes(ses) : null;   // the reel only: which rows it may feature as seen before the draw. Every row counts (Ledger 2026-12-16, 10:35 AM).
    // The reel shows neither the state switch nor a stamp, so it asks for neither.
    const [states, where] = capture ? [[] as string[], null] : await Promise.all([getUsedStates(ses).catch(() => [] as string[]), getWherePlay(ses).then(wherePlayShown).catch(() => null)]);
    const out: MatchRow[] = [];
    for (let to = a.today_et; to >= since; to = addDays(to, -31)) out.push(...await getMatches(ses, addDays(to, -30) < since ? since : addDays(to, -30), to));
    return { since, period, rows: out, times, states, where };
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

  const only = mine && !!d?.states.length;
  const scoped = useMemo(() => (!d ? [] : d.rows.filter(x => scopeFilter === 'all' || x.scope === scopeFilter)), [d, scopeFilter]);
  const grouped = useMemo(() => byDateDesc(sortMatches(scoped), x => x.slate_date).map(g => ({ ...g, rows: [...g.rows].sort((x, y) => Number(y.match_type === 'straight') - Number(x.match_type === 'straight')) })), [scoped]);
  // 1.4: every day of the period, newest first. Today is listed only once it has a match (it is not graded until tonight).
  const byDay = useMemo(() => new Map(grouped.map(g => [g.date, g])), [grouped]);
  const days = useMemo(() => { const out: string[] = []; if (!d || !today) return out; for (let x = byDay.has(today) ? today : addDays(today, -1); x >= d.since; x = addDays(x, -1)) out.push(x); return out; }, [d, today, byDay]);
  const summary = useMemo(() => {
    const rows = scoped, straight = rows.filter(x => x.match_type === 'straight').length;
    return { total: rows.length, straight, box: rows.length - straight, days: new Set(rows.map(x => x.slate_date)).size, states: new Set(rows.flatMap(x => x.jurisdiction || [])).size };
  }, [scoped]);
  // Days in the period that are complete, plus today once it has a match (the app's count).
  const daysDen = !d ? 0 : Math.max(0, daysBetween(d.since, addDays(today, -1)) + 1) + (scoped.some(x => x.slate_date === today) ? 1 : 0);
  const badge = (n: number) => (n ? <View style={s.dayBadge}><Text style={s.dayBadgeText}>{n === 1 ? R.dayOne : R.dayMany.replace('{n}', String(n))}</Text></View> : null);
  /** The number a lit tile on Home's sheet named, on the day it named. */
  const asked = (x: MatchRow) => !!view.number && x.slate_date === view.day && x.posted_order === view.number;
  const back = () => { if (router.canGoBack()) router.back(); else router.replace('/results' as never); };

  const [chip, setChip] = useState('');
  const shownStates = useMemo(() => (!d ? [] : chip && d.states.includes(chip) ? [chip] : d.states), [d, chip]);
  // ── the top: three controls, folded into one line once scrolled past (Part 2) ──
  const { width } = useWindowDimensions();
  const roomy = width >= 600;   // period and board side by side need about 560 px; under that the board is one button
  const [topH, setTopH] = useState(0), [past, setPast] = useState(false), [panel, setPanel] = useState(false), [boardPick, setBoardPick] = useState(false), [choosing, setChoosing] = useState(false);
  const boardName = (b: ScopeFilter) => (b === 'all' ? R.allScopes : C.boardName[b]);
  const periodName = (w: Period) => (w === 'all' ? R.allScopes : `${w}D`);
  const pickMode = (m: 'all' | 'state') => { if (m === 'state' && d && !d.states.length) setChoosing(true); else setMine(m === 'state'); };
  const addState = async (code: string) => { setChoosing(false); const ses = await getSession(); if (!ses) return; try { if ((await setMyStates(ses, [code])).ok) setMine(true); } catch { /* the switch stays where it was */ } };
  const opened = useRef('');
  useEffect(() => { if (capture || !d || opened.current === key + 'x') return; opened.current = key + 'x'; countVisitEvent('record_open', recordOpen(view, only ? 'state' : 'all')); }, [capture, d, key, view, only]);
  const controls = (
    <View style={{ gap: 2 }}>
      <Segmented testID="record-mode" label={T.change} value={mine ? 'state' : 'all'} onChange={pickMode} size={15} options={[{ value: 'all', label: T.all }, { value: 'state', label: T.mine }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Segmented testID="record-period" label={T.periods} style={{ flex: 1 }} value={String(period)} onChange={v => setPeriod(v === 'all' ? 'all' : Number(v))} options={options.map(w => ({ value: String(w), label: periodName(w) }))} />
        {roomy ? <Segmented testID="record-board" label={T.boards} style={{ flex: 1.4 }} value={scopeFilter} onChange={setScopeFilter} options={BOARDS.map(b => ({ value: b, label: boardName(b) }))} /> : (
          <TouchableOpacity testID="record-board" accessibilityRole="button" accessibilityLabel={T.board.replace('{board}', boardName(scopeFilter))} onPress={() => setBoardPick(true)} style={{ height: 44, justifyContent: 'center' }}>
            <View style={{ height: 34, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgElevated, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{T.board.replace('{board}', boardName(scopeFilter))}</Text><ChevronDown size={15} color={colors.textSecondary} />
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
  const scrollRef = useRef<ScrollView>(null), dayAt = useRef<number | null>(null), bodyAt = useRef(0), went = useRef('');
  /** A door that names a day: once its place is known, go there. */
  const goToDay = useCallback(() => { if (!view.day || dayAt.current == null || went.current === key) return; went.current = key; scrollRef.current?.scrollTo({ y: Math.max(0, bodyAt.current + dayAt.current - 56), animated: false }); }, [view.day, key]);
  /** The same marks on the desktop table. The table's own place is known a moment after its rows'. */
  const tableAt = useRef(0);
  const askedRow = (date: string, i: number, hit: boolean): Partial<WideRow> => (date !== view.day || capture ? {} : { asked: hit ? 'match' : 'day', ...(i ? {} : { onY: y => requestAnimationFrame(() => { dayAt.current = tableAt.current + y; goToDay(); }) }) });
  const backBtn = (
    <TouchableOpacity onPress={back} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Back"><ChevronLeft size={22} color={colors.text} /></TouchableOpacity>
  );
  const bar = `${mine ? T.mine : T.all} · ${periodName(period)} · ${scopeFilter === 'all' ? T.allBoards : C.board[scopeFilter]}`;

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      {capture ? <View style={[s.header, band]}>
        <TouchableOpacity onPress={back} style={{ padding: 4 }} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.title}>{R.title}</Text>
          <Text style={s.subtitle}>{R.sub.replace('{period}', label || R.last.replace('{n}', String(period === 'all' ? span : period)))}</Text>
        </View>
      </View> : null}
      <ScrollView ref={scrollRef} contentContainerStyle={wide && wideCol} showsVerticalScrollIndicator={false} scrollEventThrottle={32}
        onScroll={capture ? undefined : e => { const over = topH > 0 && e.nativeEvent.contentOffset.y > topH - 8; if (over !== past) setPast(over); if (panel) setPanel(false); }}>
        {capture ? null : (
          <View testID="record-top" onLayout={e => setTopH(e.nativeEvent.layout.height)} style={{ paddingHorizontal: 14, paddingBottom: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10, paddingTop: 4 }}>
              {backBtn}
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" aria-level={1} style={s.title}>{T.title}</Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{T.sub}</Text>
              </View>
            </View>
            <View style={{ maxWidth: 640, marginTop: 6 }}>{controls}</View>
            {mine && d ? (
              <View style={{ gap: 2 }}>
                <StateChips all={T.eachOf} states={d.states} value={chip} onChange={setChip} />
                <Zk30Stamp state={shownStates[0] ?? null} from="track_record" />
              </View>
            ) : d ? <WherePlayStamp pro={!!a?.pro} where={d.where} onFree={() => openPro('record')} /> : null}
          </View>
        )}
        <View onLayout={e => { bodyAt.current = e.nativeEvent.layout.y; goToDay(); }}>
      {failed ? (
        <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
      ) : !state || !fresh ? (
        <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          <NeonSkeleton variant="row" count={7} />
          <LoadingPhrase style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center' }} phrases={[...R.loading]} />
        </View>
      ) : only ? (
        <StateDays key={`${period}${scopeFilter}${shownStates.join()}`} since={d!.since} today={today} matches={d!.rows} states={shownStates} board={scopeFilter} pro={!!a?.pro} />
      ) : scoped.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Text style={{ fontSize: 32, marginBottom: 10 }}>🧾</Text>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6, textAlign: 'center' }}>
            {R.none.replace('{period}', label)}{scopeFilter !== 'all' ? R.noneFor.replace('{board}', SCOPE_LABEL[scopeFilter]) : ''}
          </Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center' }}>{R.noneSub}</Text>
        </View>
      ) : (
        <View style={s.scroll}>
          <View style={s.summaryCard}>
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
          </View>

          {/* P6: one table at 1024 px and wider. The same rows: every match, and every day with none. */}
          {wide ? <View onLayout={e => { tableAt.current = e.nativeEvent.layout.y; }}><WideTable head={R.table} flex={[2, 1.3, 1.6, 1.4, 1, 1.2, 2.6, 1.2]} rows={days.flatMap((date): WideRow[] => { const g = byDay.get(date); return !g
            ? [{ key: date, dim: true, ...askedRow(date, 0, false), cells: [dayLabel(date, today), '', '–', '', '', '', '', ''] }]
            : g.rows.map((x, i) => {
              const straight = x.match_type === 'straight', hid = isCoveredMatch(x), shown = hid ? C.saw.covered : straight ? x.result_digits : x.posted_order;
              return { key: `${date}-${i}`, ...askedRow(date, i, asked(x)), onPress: () => openMatch(x), label: `${shown}, ${MATCH_WORDS[x.match_type].stamp}, ${hid ? C.board[x.scope] : streamName(x.jurisdiction)}`,
                cells: [i === 0 ? dayLabel(date, today) : '', hid ? <CoveredTiles key="n" type={x.match_type} w={14} h={20} /> : <Text key="n" style={s.hitCombo}>{shown}</Text>, <MatchPill key="m" type={x.match_type} size={10} />,
                  SCOPE_LABEL[x.scope] ?? x.scope, x.rank ? C.posted[x.rank - 1] : '', x.result_digits, hid ? C.saw.covered : streamName(x.jurisdiction), hid ? '' : C.session[x.session]] };
            }); })} /></View> : null}
          {(wide ? [] : days).map(date => { const g = byDay.get(date); return !g ? (
            // 1.4: a day with no match is listed too, one dim line.
            <View key={date} {...mark({ trDay: date })} onLayout={date === view.day ? e => { dayAt.current = e.nativeEvent.layout.y; goToDay(); } : undefined} style={s.noMatchRow}><Text style={s.noMatchDate}>{dayLabel(date, today)}</Text><Text accessibilityLabel={R.noMatch} style={s.noMatchText}>–</Text></View>
          ) : (
            <View key={g.date} testID={g.date === view.day ? 'asked-day' : undefined} onLayout={g.date === view.day ? e => { dayAt.current = e.nativeEvent.layout.y; goToDay(); } : undefined} style={[s.daySection, g.date === view.day && s.askedDay]}>
              <View {...mark({ trDay: g.date })} style={s.dayHeader}>
                <Text style={s.dayLabel}>{dayLabel(g.date, today)}</Text>
                {g.date >= addDays(today, -1) ? <Text style={s.dayDate}>{fmtShort(g.date)}</Text> : null}
                {badge(g.rows.length)}
              </View>
              {g.rows.map((x, i) => {
                const tint = scopeAccent(x.scope, colors);
                const straight = x.match_type === 'straight';
                const hid = isCoveredMatch(x), shown = hid ? C.saw.covered : straight ? x.result_digits : x.posted_order, late = capture && !onTime(x, times);
                return (
                  <TouchableOpacity key={i} {...mark({ trRow: x.match_type, ...(late ? { trLate: '1' } : {}) })} testID={asked(x) ? 'asked-match' : undefined} style={[s.hitRow, { borderLeftColor: tint }, asked(x) && { borderWidth: 3, borderLeftWidth: 3, borderColor: matchLook(x.match_type, colors).fill, borderLeftColor: matchLook(x.match_type, colors).fill }]} onPress={() => openMatch(x)} activeOpacity={0.85}
                    accessibilityRole="button" accessibilityLabel={`${shown}, ${MATCH_WORDS[x.match_type].stamp}, ${hid ? C.board[x.scope] : streamName(x.jurisdiction)}`}>
                    <Text style={s.hitSessIcon}>{SESSION_ICON[x.session] ?? '◈'}</Text>
                    <View {...mark({ trNumber: shown })}>{hid ? <CoveredTiles type={x.match_type} w={20} h={30} /> : <MatchTiles digits={shown} type={x.match_type} w={20} h={30} size={17} />}</View>
                    <View style={{ flex: 1 }}>
                      <MatchPill type={x.match_type} size={10} />
                      <Text style={s.hitMain}>
                        <Text style={[s.hitScope, { color: tint }]}>{SCOPE_LABEL[x.scope] ?? x.scope}</Text>
                        {' '}{SCOPE_ICON[x.scope] ?? ''}
                      </Text>
                      <Text style={s.hitMeta}>{hid ? C.covered[x.scope] : R.drew.replace('{digits}', x.result_digits).replace('{state}', x.jurisdiction).replace('{part}', C.session[x.session])}</Text>
                    </View>
                    {x.rank ? <View style={s.rankChip}><Text style={s.rankChipText}>{C.posted[x.rank - 1]}</Text></View> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ); })}

          {/* 2.3d: the rows older than the Free window are Pro's. */}
          {a && !a.pro && !capture ? <CoveredRow origin="record" line={PRO_COPY.where.record} /> : null}

          {capture ? null : <ReceiptsLine />}
          <View style={s.brandFooter}>
            <Text style={s.brandWordmark}>HITMASTER <Text style={{ color: colors.cyan }}>ZK6</Text></Text>
            <Text style={s.brandFooterMeta}>{R.foot.replace('{date}', fmtDay(today))}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', marginTop: 8, lineHeight: 14 }]}>{C.recordSub}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', lineHeight: 14 }]}>{a?.pro ? C.windowPro : C.windowFree}</Text>
            <Text style={[s.brandFooterMeta, { textAlign: 'center', lineHeight: 14 }]}>{C.equal}</Text>
          </View>
        </View>
      )}
        </View>
      </ScrollView>
      {past && !capture ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top, backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <View style={[{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }, wide && wideCol]}>
            {backBtn}
            <TouchableOpacity testID="record-bar" accessibilityRole="button" accessibilityState={{ expanded: panel }} accessibilityLabel={`${T.change}. ${bar}`} onPress={() => setPanel(v => !v)} style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 }}>
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '800', color: colors.text }}>{bar}</Text><ChevronDown size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {panel ? <View testID="record-panel" style={[{ paddingHorizontal: 14, paddingBottom: 8 }, wide && wideCol]}><View style={{ maxWidth: 640 }}>{controls}</View></View> : null}
        </View>
      ) : null}
      {boardPick ? (
        <Sheet title={T.boards} closeLabel={STATES_COPY.close} onClose={() => setBoardPick(false)}>
          <View accessibilityRole="radiogroup">{BOARDS.map(b => (
            <TouchableOpacity key={b} testID={`board-${b}`} accessibilityRole="radio" accessibilityState={{ checked: b === scopeFilter }} onPress={() => { setScopeFilter(b); setBoardPick(false); }} style={{ minHeight: 48, justifyContent: 'center' }}>
              <Text style={{ fontSize: 16, fontWeight: b === scopeFilter ? '900' : '600', color: b === scopeFilter ? colors.cyan : colors.text }}>{b === 'all' ? T.allBoards : C.board[b]}</Text>
            </TouchableOpacity>
          ))}</View>
        </Sheet>
      ) : null}
      {choosing ? <StateSheet title={T.noneYet} has={[]} onClose={() => setChoosing(false)} onPick={c => { void addState(c); }} /> : null}
    </SafeAreaView>
  );
}

const BOARDS = ['all', 'midday', 'evening', 'allday'] as const;

/**
 * Part 3: the chosen state(s), day by day, 30 days at a time. The boards are read for the days on screen only; a day is asked for only inside
 * the member's window (`since`), so "Show 30 more" can never reach a day that is Pro's: there the covered row stands, as in every mode.
 * With every board in view a day is a row for each board with a match here, and one quiet row when none has (lib/recordRows.ts dayRows).
 * Opened, the day shows every board of the day.
 */
function StateDays({ since, today, matches, states, board, pro }: { since: string; today: string; matches: readonly MatchRow[]; states: readonly string[]; board: ScopeFilter; pro: boolean }) {
  const { colors } = useTheme();
  const [n, setN] = useState<number>(ROW.load);
  const [boards, setBoards] = useState<BoardRow[]>([]), [results, setResults] = useState<ResultRow[] | null>(null);
  const [upto, setUpto] = useState(0), [failed, setFailed] = useState(false), [again, setAgain] = useState(0);
  const here = useMemo(() => matches.filter(m => states.includes(m.jurisdiction)), [matches, states]);
  const days = useMemo(() => { const out: string[] = []; for (let x = here.some(m => m.slate_date === today && m.rank != null) ? today : addDays(today, -1); x >= since; x = addDays(x, -1)) out.push(x); return out; }, [here, today, since]);
  useEffect(() => {
    let live = true; setFailed(false);
    const ask = days.slice(upto, n); if (!ask.length) return;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        const [b, r] = await Promise.all([getBoards(ses, ask[ask.length - 1], ask[0]), upto ? null : getResults(ses, addDays(today, -2), today)]);
        if (!live) return;
        setBoards(x => [...x, ...b]); if (r) setResults(r); setUpto(upto + ask.length);
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; };
  }, [n, upto, days, today, again]);
  const scopes: readonly Scope[] = board === 'all' ? ['allday', 'midday', 'evening'] : [board];
  const rowsOf = useCallback((date: string): RecordRow[] => scopes.map(sc => recordRow(date, sc, boards.filter(b => b.slate_date === date && b.scope === sc), here, states,
    // the last days only: a day whose draws are not all in is never called a day without a match
    date >= addDays(today, -2) && boards.some(b => b.slate_date === date && b.scope === sc) ? waitingNote(sc, date, results) : undefined)), [boards, here, states, results, today, board]);   // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => days.slice(0, upto).flatMap(date => { return dayRows(rowsOf(date)); }), [days, upto, rowsOf]);
  const items = useMemo(() => recordItems(rows, states.length === 1 ? streamName(states[0]) : null), [rows, states]);
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 6, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 760 }}>
      {upto ? <RecordRows items={items} named={board === 'all'} fullOf={date => rowsOf(date).filter(r => r.tiles && !r.note)} /> : failed ? null : <NeonSkeleton variant="row" count={7} />}
      {failed ? <LoadFailed retry={() => setAgain(x => x + 1)} /> : null}
      {upto && upto < days.length ? (
        <TouchableOpacity testID="more-days" accessibilityRole="button" onPress={() => setN(upto + ROW.load)} style={{ minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{ROW_COPY.more}</Text></TouchableOpacity>
      ) : null}
      {upto >= days.length && !pro ? <CoveredRow origin="record" line={PRO_COPY.where.record} /> : null}
      <ReceiptsLine />
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' }}>{pro ? C.windowPro : C.windowFree} {C.equal}</Text>
    </View>
  );
}

/**
 * All states: the yellow stamp, and only while the operator's where-to-play link is set (WTP-RULE-1: inside the app only). Pro opens that
 * link; Free opens the Pro offer and is never shown the link. State mode has the blue one (Zk30Explainer.tsx).
 */
function WherePlayStamp({ pro, where, onFree }: { pro: boolean; where: WherePlay | null; onFree: () => void }) {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const ink = scheme === 'light' ? '#FFFFFF' : '#0A0613';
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
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  askedDay: { marginHorizontal: -8, padding: 8, borderRadius: 12, borderWidth: 1.5, borderColor: colors.cyan },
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

  stamp: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderWidth: 2, borderRadius: 6, transform: [{ rotate: '-2deg' }] },
  stampText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6, fontFamily: theme.typography.fontFamily.monoBold },
  stampNote: { fontSize: 11, lineHeight: 15, color: colors.textSecondary, marginTop: 4 },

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
