/**
 * MKT-108 M5 restore step 2 — the member Home in the app's own form (operator ruling
 * 2026-12-14: the web build looks and works as the app). The layout, styles and shared
 * components are the app Home's (app/(tabs)/index.tsx); the styles below are copied from it.
 *
 * It differs from the app Home only in the five ruled ways:
 *  1. every read goes through the server's member_* functions (lib/memberData.ts);
 *  2. no regeneration, trial offer, watch-to-unlock, store price or on-device upgrade;
 *  3. likelihood wording is replaced (scores are figures; tiers are Free and Pro);
 *  4. no operator part (posting alert, engine line);
 *  5. the ruled Free / Pro split decides what is on the screen, on the server.
 * Held for a ruling and left out: the streak badge, the onboarding pop-up, the pay figures
 * (Budget Planner block), the "what got close" card, the match pop-up.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MoreHorizontal from 'lucide-react-native/dist/esm/icons/ellipsis';
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right';
import Search from 'lucide-react-native/dist/esm/icons/search';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { useScope } from '@/hooks/useScope';
import { DrawTicker } from '@/components/DrawTicker';
import { PickCard, type PickItem } from '@/components/PickCard';
import { LoadingPhrase } from '@/components/LoadingPhrase';
import { CosmicBackground } from '@/components/CosmicBackground';
import { EnergySparkline } from '@/components/EnergySparkline';
import { TripleBanner, useTriple } from '@/components/member/Triple';
import { triplesOf } from '@/lib/memberTriple';
import { ScopeSegment } from '@/components/ScopeSegment';
import { ScreenHeader } from '@/components/ScreenHeader';
import { BrandMark } from '@/components/BrandMark';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { PlanPill, PRO_COPY, ProBlock, useProSheet } from '@/components/member/ProCovered';
import { ClosedBoard, useBoardClock, useBoardOpenView } from '@/components/member/Opening';
import { showsOpening } from '@/lib/memberOpening';
import { BoardsRow, CheckButton, useGutter, useWide, wideCol } from '@/components/member/Wide';
import { MatchStrip } from '@/components/member/Match';
import { useBoardTimes } from '@/components/member/boardTimes';
import { YesterdayResults } from '@/components/member/HomeGraded';
import { RECORD_LINK } from '@/constants/recordLinks';
import { RECORD_PATHS } from '@/lib/recordPath';
import { coveredFinds, onTime, postedLine, stripOrder } from '@/lib/memberMatch';
import { FollowRows, SocialIconRow, VideoCard } from '@/components/member/Social';
import { VIDEO_COPY } from '@/constants/social';
import { AnchorCrop } from '@/components/member/Brand';
import { LoadFailed, go, useHomeVersion, useMemberLoad } from '@/components/member/parts';
import { addDays, boardState, easternClock, getBoards, getMatches, getResults, numberPath, waitingLine, type ResultRow, type Scope } from '@/lib/memberData';
import { getEntitlements, getSession } from '@/lib/memberAuth';
import { getUsedStates } from '@/lib/myStates';
import { proStatus } from '@/lib/proStatus';
import { PLAY_COPY, getTickerPlays, type TickerPlay } from '@/lib/memberPlays';
import { HOW_COPY } from '@/lib/howToPlay';
import { tickerLines } from '@/lib/memberTicker';
import { Ticker } from '@/components/member/Ticker';
import { DrawnAlerts } from '@/components/member/Tracked';
import { WeekCard } from '@/components/member/WeekCard';
import { ProWeekLastDay, ProWeekLine, ProWeekTimeline } from '@/components/member/ProWeek';
import { scoreSeries, toPickItem } from '@/lib/memberBoardView';
import { dismissHomeLine, gradedSince, isInstalled, isPhone, recordVisit, showFirstLine, showHomeLine } from '@/lib/memberVisits';

const SCOPE_LABELS: Record<string, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All Day' };


// ─── Overflow sheet (the app's "More" sheet; the engine line is an operator part and is left out) ───
function OverflowSheet({ visible, onClose, scope, pro }: { visible: boolean; onClose: () => void; scope: string; pro: boolean }) {
  const { colors } = useTheme();
  const os = useMemo(() => makeOs(colors), [colors]);
  const row = (label: string, onPress: () => void, tag?: string) => (
    <TouchableOpacity style={os.actionRow} accessibilityRole="button" onPress={() => { onClose(); setTimeout(onPress, 200); }}>
      {label === C.tools.check ? <Search size={16} color={colors.text} /> : null}
      <Text style={os.actionLabel}>{label}</Text>
      {tag ? <Text style={{ marginLeft: 'auto', fontSize: 10, fontWeight: '900', color: colors.gold, letterSpacing: 1 }}>{tag.toUpperCase()}</Text> : null}
    </TouchableOpacity>
  );
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={os.backdrop} onPress={onClose}>
        <Pressable style={[os.sheet, { maxHeight: '90%' }]} onPress={e => e.stopPropagation()}>
          <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
          <View style={os.handle} />
          <View style={os.headerRow}>
            <Text style={os.heading}>More</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close"><X size={20} color={colors.textSecondary} /></TouchableOpacity>
          </View>
          <Text style={os.sectionTitle}>Live data</Text>
          <DrawTicker scope={scope} />
          {row(C.tools.check, go('/check'))}
          {row(C.tools.record, go(RECORD_PATHS.row([])))}
          {row(C.tools.learn, go('/learn'))}
          {row(PLAY_COPY.tab, go('/numbers'))}
          {row(HOW_COPY.title, go('/how-to-play'))}
          {row(C.proTools.patterns, go('/patterns'), pro ? undefined : C.proTag)}
          {row(C.proTools.budget, go('/budget'), pro ? undefined : C.proTag)}
          {/* WEB-2 section 1: our accounts live here and on Profile, not on Slates. */}
          <Text style={os.sectionTitle}>{VIDEO_COPY.follow.toUpperCase()}</Text>
          <View style={{ borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12 }}><FollowRows pro={pro} /></View>
          <Text style={os.sectionTitle}>About</Text>
          <Text style={os.disclaimer}>{C.foot}</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
const makeOs = (colors: ColorTokens) => StyleSheet.create({
  // scrim stays dark in both modes (LIGHT-01)
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: theme.borderRadius.sheet, borderTopRightRadius: theme.borderRadius.sheet, padding: 20, paddingBottom: 36, gap: 12, borderTopWidth: 1.5, borderColor: colors.purple + '44' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 18, fontWeight: '900', color: colors.text },
  sectionTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.textTertiary, marginTop: 8, fontFamily: theme.typography.fontFamily.monoBold },
  modeRow: { flexDirection: 'row', gap: 6 },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.card },
  modeBtnOn: { borderColor: colors.purple + '88', backgroundColor: colors.purple + '18' },
  modeBtnText: { fontSize: 11, fontWeight: '700', color: colors.textTertiary },
  modeBtnTextOn: { color: colors.purple },
  modeBtnSub: { fontSize: 9, color: colors.textTertiary + '88', marginTop: 1 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  actionLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  statusLine: { fontSize: 11, color: colors.textSecondary, fontFamily: theme.typography.fontFamily.mono, lineHeight: 17 },
  disclaimer: { fontSize: 11, color: colors.textTertiary, lineHeight: 18 },
});

/** RECORD-2 Part 6: the last row of the paths table. With states saved it opens on them. */
function RecordRowLink({ states }: { states: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity testID="record-row-link" accessibilityRole="link" onPress={go(RECORD_PATHS.row(states))} activeOpacity={0.85}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{RECORD_LINK.title}</Text><Text style={{ fontSize: 13, color: colors.textSecondary }}>{RECORD_LINK.sub}</Text></View>
      <ChevronRight size={18} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

// ─── Home ───────────────────────────────────────────────────────────────
export default function MemberHome() {
  const { colors } = useTheme();
  const openPro = useProSheet();   // PRO7-1: "Keep Pro" on the slim line
  const s = useMemo(() => makeS(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { scope: rawScope, setScope } = useScope();
  const wide = useWide(), gutter = useGutter();
  // P6: at 1024 px and wider the three boards stand side by side, so there is no board switch; the score figures are the All-Day board's, as labelled.
  const scope: Scope = !wide && (['allday', 'midday', 'evening'] as const).includes(rawScope as Scope) ? (rawScope as Scope) : 'allday';
  const [overflowOpen, setOverflowOpen] = useState(false);

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const [boards, matches] = await Promise.all([getBoards(ses, addDays(a.today_et, -29), a.today_et), getMatches(ses, addDays(a.today_et, -1), a.today_et)]);
    const visits = await recordVisit(ses.user_id, a.today_et, easternClock(Date.now()).minutes);
    // WEBAPP-UI-1 note 3: on the first day only, whether Pro came with the Facebook subscription. Unreadable = the line is not shown.
    const fbPro = a.pro && visits.days === 1 ? proStatus(await getEntitlements(ses).catch(() => []), Date.now()) : null;
    return { boards, matches, visits, user: ses.user_id, fbPro: fbPro?.kind === 'pro' && fbPro.source === 'facebook' };
  }, []);
  // OPEN-TIMES-1: a board opens on the clock, by itself.
  useBoardClock(state ? !!state.access.pro : null, state?.at ?? 0, reload);

  // A Free member opens on the board that is open to them: once per visit, move off a covered board to All-Day.
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!state || moved) return;
    setMoved(true);
    const a = state.access;
    if (!a.pro && scope !== 'allday' && boardState(scope, a.today_et, state.data.boards, false, state.at).kind !== 'open') setScope('allday' as never);
  }, [state, moved, scope, setScope]);

  const today = state?.access.today_et ?? '';
  const [lineGone, setLineGone] = useState(false);
  const visits = state?.data.visits ?? null;
  const graded = state && visits ? gradedSince(state.data.boards, visits.prev, state.access.today_et, addDays(state.access.today_et, -29)) : null;
  const pro = !!state?.access.pro;
  const times = useBoardTimes();
  const board = useMemo(() => (state ? boardState(scope, today, state.data.boards, pro, state.at) : null), [state, scope, today, pro]);
  const items = useMemo((): PickItem[] => (board?.kind === 'open' && state ? board.picks.map(r => toPickItem(r, state.data.matches, times)) : []), [board, state, times]);
  const tripled = useMemo(() => new Set(state ? triplesOf(today, state.data.boards).map(t => t.digits) : []), [state, today]);
  const rowOf = (rank: number) => (board?.kind === 'open' ? board.picks.find(r => r.rank === rank) : undefined);
  const matches = useMemo(() => (state ? state.data.matches.filter(x => x.slate_date === today) : []), [state, today]);
  // M5-R2 3a: every board's matches, Free and Pro alike, once the draw is graded. Straight first, then box, then by state.
  const dayMatches = useMemo(() => stripOrder(matches), [matches]);
  const series = useMemo(() => (state ? scoreSeries(state.data.boards, scope) : []), [state, scope]);
  const tri = useTriple({ pro: !!state?.access.pro, today: state?.access.today_et ?? '', boards: state?.data.boards ?? [], at: state?.at ?? 0 });
  // WEB-2 section 3: the ticker's own small read (yesterday's results, the member's state), after Home has drawn.
  const homeV = useHomeVersion();
  const [extra, setExtra] = useState<{ results: ResultRow[]; states: string[]; plays: TickerPlay[] } | null>(null);
  useEffect(() => {
    if (!state) return;
    let live = true;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        const y = addDays(state.access.today_et, -1);
        // WEB-2 section 4, ticker line 6: shared matched plays, today and yesterday. Not set up yet (or the phone app) = none.
        const [results, states, playsT, playsY] = await Promise.all([getResults(ses, y, y).catch(() => [] as ResultRow[]), getUsedStates(ses).catch(() => [] as string[]),
          getTickerPlays(ses, state.access.today_et).catch(() => [] as TickerPlay[]), getTickerPlays(ses, y).catch(() => [] as TickerPlay[])]);
        const plays = [...(Array.isArray(playsT) ? playsT : []), ...(Array.isArray(playsY) ? playsY : [])];
        if (live) setExtra({ results, states, plays });
      } catch { /* the ticker runs on what Home holds */ }
    })();
    return () => { live = false; };
  }, [state?.access.today_et, homeV]);   // eslint-disable-line react-hooks/exhaustive-deps
  const ticker = useMemo(() => (state ? tickerLines({ pro: !!state.access.pro, today: state.access.today_et, now: state.at, matches: state.data.matches, boards: state.data.boards, times, states: extra?.states ?? [], results: extra?.results ?? [], plays: extra?.plays ?? [], triples: tri.mine.map(t => t.digits), triplesCovered: tri.free?.n ?? 0, written: state.access.boards_today }) : []), [state, times, extra, tri]);

  const avgScore = items.length ? Math.round(items.reduce((a, x) => a + x.energy, 0) / items.length) : 0;
  const strong = items.filter(p => p.energy >= 70).length;
  const postedAt = board?.kind === 'open' ? postedLine(board.picks[0], times) : null;
  const waiting = board && board.kind !== 'open' ? waitingLine(board, state?.access.boards_today?.[scope]) : null;
  const opening = showsOpening(board, waiting, scope, pro, today, state?.at ?? 0);
  useBoardOpenView(pro, today, !wide && board?.kind === 'open' ? [scope] : []);   // the wide screen counts its own three

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <CosmicBackground />
      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent}>
        <ScreenHeader
          style={{ paddingHorizontal: gutter }}
          title={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <BrandMark size="sm" />
              <Text style={s.title}>Today&apos;s <Text style={{ color: colors.cyan }}>Signals</Text> ⚡</Text>
            </View>
          }
          subtitle={<Text style={{ fontSize: 12, color: colors.textSecondary }}>{postedAt ?? ' '}</Text>}
          rightSlot={
            <>
              {wide ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><CheckButton /><PlanPill pro={pro} /></View> : <PlanPill pro={pro} />}
              {/* Ledger 12/16 5:52 PM: no line may sit under the Check button, so on a phone it is in the header, beside More, as it is on wide screens. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {wide ? null : <TouchableOpacity onPress={go('/check')} accessibilityRole="button" accessibilityLabel={C.tools.check} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.amber, alignItems: 'center', justifyContent: 'center' }}><Search size={18} color={colors.amber} /></TouchableOpacity>}
                <TouchableOpacity onPress={() => setOverflowOpen(true)} style={s.overflowBtn} accessibilityRole="button" accessibilityLabel="More">
                  <MoreHorizontal size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </>
          }
        >
          {wide ? null : <ScopeSegment value={scope as any} onChange={setScope as any} size="compact" />}
        </ScreenHeader>
        {/* PRO-WEEK-1: the small header line while a member's Pro week runs. */}
        <ProWeekLine inset={theme.layout.screenInset} onKeep={() => openPro('home')} />

        {!state ? (failed ? <LoadFailed retry={() => { void reload(); }} /> : <View style={s.loadingCard}><LoadingPhrase style={s.loadingText} phrases={[...C.loading]} /></View>) : (
          <View style={wide ? wideCol : undefined}>
            {state.data.fbPro ? <Text accessibilityRole="text" style={[s.since, { color: colors.gold, fontWeight: '700' }]}>{C.visit.proOn}</Text> : null}
            {/* P5.3: what changed, as a fact, on the first open of a new day and for the rest of it. */}
            {graded ? <Text style={s.since}>{graded === 1 ? C.visit.sinceOne : C.visit.since.replace('{n}', String(graded))}</Text> : null}
            {/* P5.2: from the second day on a phone, until it is dismissed once. Not shown inside the installed app. */}
            {!lineGone && showHomeLine(visits, isPhone(), isInstalled()) ? (
              <View style={s.homeLine}>
                <Text style={s.homeLineText}>{C.visit.homeScreen}</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={C.visit.dismiss} onPress={() => { setLineGone(true); if (state) void dismissHomeLine(state.data.user); }} style={s.homeLineX}><X size={18} color={colors.textSecondary} /></TouchableOpacity>
              </View>
            ) : null}
            {/* PRO-WEEK-1: the day before a Pro week ends, one card. */}
            <ProWeekLastDay todayEt={state.access.today_et} inset={theme.layout.screenInset} />
            {/* A5 (Ledger 12/16 11:02 PM): the week's first day, the timeline. */}
            <ProWeekTimeline todayEt={state.access.today_et} inset={theme.layout.screenInset} />
            {/* WEB-2 section 3: the ticker, real rows only; hidden under three lines. */}
            <Ticker lines={ticker} inset={theme.layout.screenInset} />
            {/* CTA-2 item 7: "tell me when my number draws", in the app. Absent when no tracked number was drawn. */}
            <DrawnAlerts inset={theme.layout.screenInset} />
            <View style={{ paddingHorizontal: theme.layout.screenInset }}><WeekCard mondayOnly /></View>

            {/* WEB-2 section 2 (Ledger 12/16 1:36 PM), Home in this order: today's matches, the Triple banner, the six signal cards,
                yesterday's results and the record (RUN-ALL-1), the 30-day score chart, the video, and for Free the Pro offer. */}
            {dayMatches.length > 0 && (
              <View style={s.hitsSectionWrap}>
                <Text style={s.hitsSectionTitle}>🎯 TODAY&apos;S MATCHES</Text>
                <MatchStrip rows={dayMatches} pro={pro} />
              </View>
            )}
            <TripleBanner pro={pro} today={today} boards={state.data.boards} at={state.at} inset={theme.layout.screenInset} />

            {/* ── ZK6 SIGNALS — the board ── */}
            <View style={s.slateSection}>
              <View style={s.slateSectionHdr}>
                <Text style={s.slateSectionTitle}>ZK6 <Text style={{ color: colors.cyan }}>SIGNALS</Text></Text>
                {items.length > 0 && (
                  <View style={[s.confPill, { borderColor: colors.cyan + '66', backgroundColor: colors.cyan + '14' }]}>
                    <Text style={[s.confPillText, { color: colors.cyan }]}>{strong} OF {items.length} AT 70+</Text>
                  </View>
                )}
              </View>

              {wide && state ? <BoardsRow access={state.access} boards={state.data.boards} matches={matches} at={state.at} view="rows" /> : items.map(pick => {
                const r = rowOf(pick.rank);
                return <PickCard key={`${pick.rank}-${pick.combo}`} pick={pick} triple={tripled.has(pick.bestOrder ?? '')} onTap={r ? go(numberPath(r)) : undefined} />;
              })}

              {/* P5.1: the first day only. */}
              {items.length > 0 && showFirstLine(visits, scope, matches.some(x => x.session === 'evening')) ? <Text style={s.firstLine}>{C.visit.first}</Text> : null}

              {!wide && board && board.kind !== 'open' && !opening && (pro || waiting !== 'before') && (
                <View style={s.proGate}>
                  {waiting === 'notYet' ? <AnchorCrop style={{ marginBottom: 10 }} /> : null}
                  <Text style={s.proGateTitle}>{C.board[scope]}</Text>
                  <Text style={s.proGateDesc}>
                    {waiting === 'notYet' ? (pro ? C.proNotYet : C.freeNotYet) : C.noBoard}
                  </Text>
                </View>
              )}
              {/* 2.3a: a board Pro has and Free does not yet: covered, inside the app. A tap opens the Pro sheet. */}
              {!wide && state ? <ClosedBoard st={board} waiting={waiting} scope={scope} day={today} pro={pro} at={state.at} finds={coveredFinds(matches, scope, today)} /> : null}

              {items.length > 0 && <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary, marginTop: 10 }}>{C.scoreNote}</Text>}

              {/* 2.4: one quiet line on every board a Free member sees, every day, never tied to a match. */}
              {!pro && scope !== 'allday' && board?.kind === 'open' && onTime(board.picks[0], times) === true && <Text style={{ fontSize: 12, color: colors.textTertiary, marginTop: 8 }}>{PRO_COPY.where.boardAfter}</Text>}

            </View>

            {/* RUN-ALL-1: under today's board, yesterday's six behind one slim button, then the way to the whole record. */}
            <View style={{ marginTop: 14, gap: 10, paddingHorizontal: theme.layout.screenInset }}>
              <YesterdayResults today={today} pro={pro} weekUsed={!!state.access.pro_week} boards={state.data.boards} matches={state.data.matches} now={state.at} />
              <RecordRowLink states={extra?.states ?? []} />
            </View>

            {series.length >= 2 && <TouchableOpacity testID="score-hero" accessibilityRole="link" accessibilityLabel={RECORD_LINK.see} onPress={go(RECORD_PATHS.hero())} activeOpacity={0.9}><EnergySparkline series={series} highlight={items.length ? avgScore : series[series.length - 1]} scopeLabel={SCOPE_LABELS[scope]} lastLabel={items.length ? 'today' : 'latest'} /><Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan, textAlign: 'right', paddingHorizontal: theme.layout.screenInset, marginTop: 4 }}>{RECORD_LINK.see} ›</Text></TouchableOpacity>}
            <View style={{ paddingHorizontal: theme.layout.screenInset }}><VideoCard /></View>
            {!pro ? <View style={{ marginTop: 18, paddingHorizontal: theme.layout.screenInset }}><ProBlock origin="home" /></View> : null}

            <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary, textAlign: 'center', paddingHorizontal: theme.layout.screenInset, marginTop: 8 }}>{C.foot}</Text>
            <SocialIconRow />
            {/* end space (the Check button is in the header now) */}
            <View style={{ height: wide ? 24 : 32 }} />
          </View>
        )}
      </ScrollView>

      <OverflowSheet visible={overflowOpen} onClose={() => setOverflowOpen(false)} scope={scope} pro={pro} />
    </View>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  since: { fontSize: 13, color: colors.textSecondary, marginHorizontal: theme.layout.screenInset, marginTop: 10 },
  firstLine: { fontSize: 13, color: colors.textSecondary, marginTop: 10 },
  homeLine: { flexDirection: 'row', alignItems: 'center', marginHorizontal: theme.layout.screenInset, marginTop: 10, paddingLeft: 14, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  homeLineText: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  homeLineX: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  // header layout moved to components/ScreenHeader.tsx (design.md step 3).
  // title/subtitle styles stay here because they're still consumed locally.
  title: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 26, fontFamily: theme.typography.fontFamily.bold },
  overflowBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },

  // scope tab styles moved to components/ScopeSegment.tsx (design.md step 1)





  // hits row/badge moved to components/HitCard.tsx + components/HitBadge.tsx (design.md step 4).
  // Section wrapper stays — provides the screen-edge inset + title spacing.
  hitsSectionWrap: { marginHorizontal: theme.layout.screenInset, marginTop: 12, gap: 8 },
  hitsSectionTitle: { fontSize: 10, fontWeight: '900', color: colors.gold, marginBottom: 2, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },

  slateSection: { paddingHorizontal: theme.layout.screenInset, marginTop: 16 },
  slateSectionHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 },
  slateSectionTitle: { fontSize: 12, fontWeight: '900', color: colors.text, letterSpacing: 2, fontFamily: theme.typography.fontFamily.monoBold },
  confPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, borderWidth: 1 },
  confPillText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.2, fontFamily: theme.typography.fontFamily.monoBold },
  generateBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 }, // white-on-purple: intentional in both modes (LIGHT-01)
  loadingCard: { backgroundColor: colors.card, borderRadius: theme.borderRadius.card, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  loadingText: { fontSize: 13, color: colors.textTertiary },

  proGate: { borderRadius: theme.borderRadius.card, padding: 22, alignItems: 'center', borderWidth: 1.5, borderColor: colors.purple + '66', marginTop: 8, marginBottom: 16, backgroundColor: colors.purple + '12' },
  proGateTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 },
  proGateDesc: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginBottom: 14, lineHeight: 18 },

  // scrim stays dark in both modes (LIGHT-01)
});
