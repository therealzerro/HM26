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
import Search from 'lucide-react-native/dist/esm/icons/search';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useTheme, heatColor, type ColorTokens } from '@/lib/theme';
import { useScope } from '@/hooks/useScope';
import { useCountUp } from '@/hooks/useCountUp';
import { scopeAccent } from '@/lib/scopeAccent';
import { DrawTicker } from '@/components/DrawTicker';
import { PickCard, type PickItem } from '@/components/PickCard';
import { HeatCheckFAB } from '@/components/HeatCheckFAB';
import { LoadingPhrase } from '@/components/LoadingPhrase';
import { CosmicBackground } from '@/components/CosmicBackground';
import { EnergySparkline } from '@/components/EnergySparkline';
import { TripleCard } from '@/components/member/Triple';
import { triplesOf } from '@/lib/memberTriple';
import { ScopeSegment } from '@/components/ScopeSegment';
import { ScreenHeader } from '@/components/ScreenHeader';
import { BrandMark } from '@/components/BrandMark';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { CoveredBoard, PlanPill, PRO_COPY, useProSheet } from '@/components/member/ProCovered';
import { BoardsRow, CheckButton, useGutter, useWide, wideCol } from '@/components/member/Wide';
import { MatchMark, MatchStrip } from '@/components/member/Match';
import { useBoardTimes } from '@/components/member/boardTimes';
import { SawYesterday } from '@/components/member/ProSaw';
import { coveredFinds, drawOf, matchLook, postedClock, stripOrder } from '@/lib/memberMatch';
import { FollowRows, SocialIconRow, VideoCard } from '@/components/member/Social';
import { VIDEO_COPY } from '@/constants/social';
import { AnchorCrop } from '@/components/member/Brand';
import { LoadFailed, go, useMemberLoad } from '@/components/member/parts';
import { addDays, boardState, easternClock, getBoards, getMatches, numberPath, waitingLine, type Scope } from '@/lib/memberData';
import { scoreSeries, toPickItem } from '@/lib/memberBoardView';
import { dismissHomeLine, gradedSince, isInstalled, isPhone, recordVisit, showFirstLine, showHomeLine } from '@/lib/memberVisits';

const SCOPE_LABELS: Record<string, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All Day' };

function useDrawCountdown(scope: string): string {
  const [text, setText] = React.useState('');
  React.useEffect(() => {
    const targets: [number, number][] =
      scope === 'midday'  ? [[12, 0]]  :
      scope === 'evening' ? [[19, 30]] :
      [[12, 0], [19, 30]];
    const tick = () => {
      const nowET = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
      let closest = Infinity;
      for (const [h, m] of targets) {
        const t = new Date(nowET);
        t.setHours(h, m, 0, 0);
        if (t <= nowET) t.setDate(t.getDate() + 1);
        const diff = t.getTime() - nowET.getTime();
        if (diff < closest) closest = diff;
      }
      if (!isFinite(closest)) { setText(''); return; }
      const hr = Math.floor(closest / 3_600_000);
      const mn = Math.floor((closest % 3_600_000) / 60_000);
      const sc = Math.floor((closest % 60_000) / 1_000);
      setText(hr > 0 ? `${hr}h ${mn}m` : `${mn}m ${sc}s`);
    };
    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [scope]);
  return text;
}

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
          {row(C.tools.record, go('/track-record'))}
          {row(C.tools.learn, go('/learn'))}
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

// ─── Home ───────────────────────────────────────────────────────────────
export default function MemberHome() {
  const { colors, scheme } = useTheme();
  const openPro = useProSheet();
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
    return { boards, matches, visits, user: ses.user_id };
  }, []);
  // A board opens on the clock: look again on each quarter hour (8:30, 8:45 and 4:30 all fall on one).
  useEffect(() => { const t = setInterval(() => { if (easternClock(Date.now()).minutes % 15 === 0) void reload(); }, 60_000); return () => clearInterval(t); }, [reload]);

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

  const avgScore = items.length ? Math.round(items.reduce((a, x) => a + x.energy, 0) / items.length) : 0;
  const strong = items.filter(p => p.energy >= 70).length;
  const nextDrawIn = useDrawCountdown(scope);
  const matchCount = useCountUp(matches.length);
  const first = dayMatches[0], look = first ? matchLook(first.match_type, colors, scheme) : null;
  const postedAt = board?.kind === 'open' ? postedClock(board.picks[0], times) : null;
  const waiting = board && board.kind !== 'open' ? waitingLine(board, state?.access.boards_today?.[scope]) : null;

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
          subtitle={<Text style={{ fontSize: 12, color: colors.textSecondary }}>{postedAt ? `Posted ${postedAt} ET` : ' '}</Text>}
          rightSlot={
            <>
              {wide ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><CheckButton /><PlanPill pro={pro} /></View> : <PlanPill pro={pro} />}
              <TouchableOpacity onPress={() => setOverflowOpen(true)} style={s.overflowBtn} accessibilityRole="button" accessibilityLabel="More">
                <MoreHorizontal size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </>
          }
        >
          {wide ? null : <ScopeSegment value={scope as any} onChange={setScope as any} size="compact" />}
        </ScreenHeader>

        {!state ? (failed ? <LoadFailed retry={() => { void reload(); }} /> : <View style={s.loadingCard}><LoadingPhrase style={s.loadingText} phrases={[...C.loading]} /></View>) : (
          <View style={wide ? wideCol : undefined}>
            {/* P5.3: what changed, as a fact, on the first open of a new day and for the rest of it. */}
            {graded ? <Text style={s.since}>{graded === 1 ? C.visit.sinceOne : C.visit.since.replace('{n}', String(graded))}</Text> : null}
            {/* P5.2: from the second day on a phone, until it is dismissed once. Not shown inside the installed app. */}
            {!lineGone && showHomeLine(visits, isPhone(), isInstalled()) ? (
              <View style={s.homeLine}>
                <Text style={s.homeLineText}>{C.visit.homeScreen}</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={C.visit.dismiss} onPress={() => { setLineGone(true); if (state) void dismissHomeLine(state.data.user); }} style={s.homeLineX}><X size={18} color={colors.textSecondary} /></TouchableOpacity>
              </View>
            ) : null}
            <TripleCard pro={pro} today={today} boards={state.data.boards} at={state.at} inset={theme.layout.screenInset} />
            {/* ── Unified hero: average score · matches today · next draw ── */}
            <View style={s.heroStat}>
              <View style={s.heroCol}>
                <Text style={[s.heroColNum, { color: heatColor(avgScore, colors) }]} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit>{items.length ? avgScore : '—'}</Text>
                <Text style={s.heroColLabel}>AVG ZK6 SCORE</Text>
                <Text style={s.heroColMeta}>{items.length ? '6 signals' : ' '}</Text>
                <Text style={[s.heroColMeta, { color: scopeAccent(scope, colors), fontWeight: '700' }]}>{SCOPE_LABELS[scope]}</Text>
              </View>
              <View style={s.heroDivider} />
              <View style={s.heroCol}>
                <Text style={[s.heroColNum, { color: colors.cyan }]} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit>{matchCount}</Text>
                <Text style={s.heroColLabel}>{matches.length === 1 ? 'MATCH TODAY' : 'MATCHES TODAY'}</Text>
                <Text style={s.heroColMeta}>verified against the draw results</Text>
              </View>
              {nextDrawIn ? (
                <>
                  <View style={s.heroDivider} />
                  <View style={s.countdownBox}>
                    <Text style={s.countdownLabel}>NEXT DRAW</Text>
                    <Text style={s.countdownTime}>{nextDrawIn}</Text>
                  </View>
                </>
              ) : null}
            </View>

            {series.length >= 2 && <EnergySparkline series={series} highlight={items.length ? avgScore : series[series.length - 1]} scopeLabel={SCOPE_LABELS[scope]} />}

            {first && look && (
              <View style={[s.hitBanner, { backgroundColor: look.fill, borderColor: look.fill }]}>
                <MatchMark type={first.match_type} size={22} color={look.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.hitBannerTitle, { color: look.ink }]}>{look.stamp} · {first.result_digits}</Text>
                  <Text style={[s.hitBannerSub, { color: look.ink }]}>{drawOf(first)} · {look.under} · {C.board[first.scope]}</Text>
                </View>
              </View>
            )}

            {dayMatches.length > 0 && (
              <View style={s.hitsSectionWrap}>
                <Text style={s.hitsSectionTitle}>🎯 TODAY&apos;S MATCHES</Text>
                <MatchStrip rows={dayMatches} pro={pro} />
              </View>
            )}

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

              {!wide && board && board.kind !== 'open' && (pro || waiting !== 'before') && (
                <View style={s.proGate}>
                  {waiting === 'notYet' ? <AnchorCrop style={{ marginBottom: 10 }} /> : null}
                  <Text style={s.proGateTitle}>{C.board[scope]}</Text>
                  <Text style={s.proGateDesc}>
                    {waiting === 'notYet' ? (pro ? C.proNotYet : C.freeNotYet) : C.noBoard}
                  </Text>
                </View>
              )}
              {/* 2.3a: a board Pro has and Free does not yet: covered, inside the app. A tap opens the Pro sheet. */}
              {!wide && board && board.kind !== 'open' && !pro && waiting === 'before' && (
                <CoveredBoard finds={coveredFinds(matches, scope, today)} title={C.board[scope]} origin="board" line={scope === 'midday' ? PRO_COPY.where.boardMidday : scope === 'evening' ? PRO_COPY.where.boardEvening : C.covered.allday} />
              )}

              {items.length > 0 && <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary, marginTop: 10 }}>{C.scoreNote}</Text>}

              {/* 2.4: one quiet line on every board a Free member sees, every day, never tied to a match. */}
              {!pro && scope !== 'allday' && board?.kind === 'open' && <Text style={{ fontSize: 12, color: colors.textTertiary, marginTop: 8 }}>{PRO_COPY.where.boardAfter}</Text>}

              {/* LAUNCH-1 4b: yesterday's two Pro boards, whole, every tile stamped. Free only, below today's board. */}
              {!pro ? <View style={{ marginTop: 18 }}><SawYesterday today={today} history={state.access.history_from} boards={state.data.boards} matches={state.data.matches} now={state.at} onSeePro={() => openPro('board')} /></View> : null}

              {/* MKT-114 P3 (no board yet today, Free and Pro) and P2 (Free, after the board). */}
              {waiting === 'notYet' || !pro ? <VideoCard /> : null}
            </View>

            <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary, textAlign: 'center', paddingHorizontal: theme.layout.screenInset, marginTop: 8 }}>{C.foot}</Text>
            <SocialIconRow />
            {/* room for the row to scroll clear of the Check button */}
            <View style={{ height: wide ? 24 : 104 }} />
          </View>
        )}
      </ScrollView>

      {wide ? null : <HeatCheckFAB onPress={go('/check')} />}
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
  subtitle: { fontSize: 12, color: colors.textTertiary, marginTop: 2, fontFamily: theme.typography.fontFamily.mono },
  streakBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.amber + '18', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: colors.amber + '55' },
  streakText: { fontSize: 10, fontWeight: '800', color: colors.amber, fontFamily: theme.typography.fontFamily.monoBold },
  streakNext: { fontSize: 9, color: colors.amber + 'AA', fontFamily: theme.typography.fontFamily.mono },
  overflowBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },

  // scope tab styles moved to components/ScopeSegment.tsx (design.md step 1)

  heroStat: { flexDirection: 'row', alignItems: 'stretch', marginHorizontal: theme.layout.screenInset, marginTop: 10, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.tile, borderWidth: 1, borderColor: colors.border },
  heroCol: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  heroColNum: { fontSize: 22, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, lineHeight: 24, letterSpacing: -0.7 },
  heroColLabel: { fontSize: 8, fontWeight: '900', color: colors.cyan, letterSpacing: 1.4, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 1 },
  heroColMeta: { fontSize: 9, color: colors.textSecondary, marginTop: 0, textAlign: 'center' },
  heroDivider: { width: 1, backgroundColor: colors.border, marginHorizontal: 3 },

  countdownBox: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.purple + '18', borderRadius: 7, borderWidth: 1, borderColor: colors.purple + '44', paddingHorizontal: 7, paddingVertical: 3, minWidth: 56 },
  countdownLabel: { fontSize: 7, fontWeight: '900', color: colors.purple, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },
  countdownTime: { fontSize: 11, fontWeight: '900', color: colors.purple, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 1 },

  hitBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: theme.layout.screenInset, marginTop: 12, backgroundColor: colors.cyan + '18', borderRadius: theme.borderRadius.lg, borderWidth: 1.5, borderColor: colors.cyan + '55', padding: 12 },
  hitBannerTitle: { fontSize: 13, fontWeight: '800', color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold },
  hitBannerSub: { fontSize: 11, color: colors.cyan + 'AA', marginTop: 2 },

  lossCard: { marginHorizontal: theme.layout.screenInset, marginTop: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.card, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, gap: 6 },
  lossTitle: { fontSize: 13, fontWeight: '800', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold },
  lossBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  lossBold: { color: colors.text, fontWeight: '800', fontFamily: theme.typography.fontFamily.monoBold },
  lossFooter: { fontSize: 11, color: colors.textTertiary, marginTop: 2, fontStyle: 'italic' },

  // hits row/badge moved to components/HitCard.tsx + components/HitBadge.tsx (design.md step 4).
  // Section wrapper stays — provides the screen-edge inset + title spacing.
  hitsSectionWrap: { marginHorizontal: theme.layout.screenInset, marginTop: 12, gap: 8 },
  hitsSectionTitle: { fontSize: 10, fontWeight: '900', color: colors.gold, marginBottom: 2, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },

  slateSection: { paddingHorizontal: theme.layout.screenInset, marginTop: 16 },
  slateSectionHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 },
  slateSectionTitle: { fontSize: 12, fontWeight: '900', color: colors.text, letterSpacing: 2, fontFamily: theme.typography.fontFamily.monoBold },
  confPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, borderWidth: 1 },
  confPillText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.2, fontFamily: theme.typography.fontFamily.monoBold },
  confSub: { fontSize: 11, color: colors.textTertiary, marginTop: -6, marginBottom: 10 },
  generateBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.purple, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  generateBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 }, // white-on-purple: intentional in both modes (LIGHT-01)
  loadingCard: { backgroundColor: colors.card, borderRadius: theme.borderRadius.card, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  loadingText: { fontSize: 13, color: colors.textTertiary },

  proGate: { borderRadius: theme.borderRadius.card, padding: 22, alignItems: 'center', borderWidth: 1.5, borderColor: colors.purple + '66', marginTop: 8, marginBottom: 16, backgroundColor: colors.purple + '12' },
  proGateLocked: { fontSize: 11, fontWeight: '900', color: colors.purple, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 4 },
  proGateTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 },
  proGateDesc: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginBottom: 14, lineHeight: 18 },

  // scrim stays dark in both modes (LIGHT-01)
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.card, borderWidth: 1, borderColor: colors.border, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 8 },
  modalBody: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
  modalBtn: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.borderMed, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  modalBtnText: { color: colors.text, fontWeight: '600' },
});
