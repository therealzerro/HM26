/**
 * MKT-108 M5 restore step 3 — the member Slates screen in the app's own form (operator ruling
 * 2026-12-14: the web build looks and works as the app). Layout and styles are the app Slates
 * screen's (app/(tabs)/explore.tsx): header, scope band with the List / Grid switch, the three
 * tabs (Signals, Matches, More), the 2×3 grid of poster tiles, the display sheet.
 *
 * It differs from the app screen only in the five ruled ways:
 *  1. every read goes through the server's member_* functions (lib/memberData.ts);
 *  2. no Generate button, regeneration credits, watch-to-unlock, trial or price;
 *  3. likelihood wording is replaced (scores are figures; posted place reads 1st … 6th);
 *  4. no operator part;
 *  5. the ruled Free / Pro split decides what is on the screen, on the server. The app's own
 *     Free lock (1st–4th covered) is gone: a board is either open in full or not shown.
 * Not here yet: the number sheet (restore step 4) — a tap opens the number's page, as on Home.
 * The grid is one screen of six, never a scroll (it is the screen people screenshot).
 */
import { TripleSlim } from '@/components/member/Triple';
import { triplesOf } from '@/lib/memberTriple';
import { EmptyAnchor } from '@/components/member/Brand';
import BookmarkPlus from 'lucide-react-native/dist/esm/icons/bookmark-plus';
import CalendarDays from 'lucide-react-native/dist/esm/icons/calendar-days';
import Search from 'lucide-react-native/dist/esm/icons/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Settings from 'lucide-react-native/dist/esm/icons/settings';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { darkColors, useTheme, type ColorTokens } from '@/lib/theme';
import { useScope } from '@/hooks/useScope';
import { scopeAccent } from '@/lib/scopeAccent';
import { storage } from '@/lib/storage';
import { PickCard, type PickItem } from '@/components/PickCard';
import { SlatePosterCard } from '@/components/SlatePosterCard';
import { BoardsRow, CheckButton, useGutter, useWide, wideCol } from '@/components/member/Wide';
import { CosmicBackground } from '@/components/CosmicBackground';
import { DrawTicker } from '@/components/DrawTicker';
import { ScopeSegment } from '@/components/ScopeSegment';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { PlanPill, PRO_COPY, useProSheet } from '@/components/member/ProCovered';
import { ClosedBoard, useBoardClock, useBoardOpenView } from '@/components/member/Opening';
import { showsOpening } from '@/lib/memberOpening';
import { openToMember } from '@/lib/memberClock';
import { MatchCard } from '@/components/member/Match';
import { useBoardTimes } from '@/components/member/boardTimes';
import { coveredFinds, gradedOn, onTime, postedLine, slateDay, stripOrder } from '@/lib/memberMatch';
import { LoadFailed, go, useMemberLoad } from '@/components/member/parts';
import { addDays, boardState, easternClock, fmtShort, getBoards, getMatches, getResults, numberPath, waitingLine, type ResultRow, type Scope } from '@/lib/memberData';
import { countEvent } from '@/lib/memberCount';
import { toPickItem } from '@/lib/memberBoardView';

const S = C.slates;
const SCOPE_LABELS: Record<string, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All Day' };
type Tab = 'picks' | 'hits' | 'more';
type Sort = 'rank' | 'score' | 'box';
type Show = 'all' | 'singles' | 'doubles';

export default function MemberSlates() {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { scope: rawScope, setScope } = useScope();
  const scope = (['allday', 'midday', 'evening'] as const).includes(rawScope as Scope) ? (rawScope as Scope) : 'allday';

  const [tab, setTab] = useState<Tab>('picks');
  const wide = useWide(), gutter = useGutter();
  const band = wide ? { paddingHorizontal: gutter } : undefined;
  // WEBAPP-UI-1: under 380 px the three board buttons and the List / Grid switch do not fit one row (the names were cut to "Eve…"): the switch takes the next line.
  const tight = useWindowDimensions().width < 380 && tab === 'picks';
  const three = wide && tab === 'picks'; // P6: the three boards side by side, so no board switch on this tab
  const [viewMode, setViewMode] = useState<'list' | 'compact'>('compact');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<Sort>('rank');
  const [saveMsg, setSaveMsg] = useState<'' | 'saving' | 'saved' | 'nothing'>('');

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    // Before the day's workflow has run, the last posted boards stay on the screen (operator, 2026-12-16): only then is the week before read.
    const waits = a.boards_today?.allday === 'open', from = waits ? (addDays(a.today_et, -7) < a.history_from ? a.history_from : addDays(a.today_et, -7)) : a.today_et;
    const [boards, matches] = await Promise.all([getBoards(ses, from, a.today_et), getMatches(ses, from, a.today_et)]);
    const day = slateDay(a.today_et, boards, a.boards_today?.allday);
    const results = day.held ? await getResults(ses, day.date, day.date).catch(() => [] as ResultRow[]) : [];
    return { boards, matches, day, results };
  }, []);
  // OPEN-TIMES-1: a board opens on the clock, by itself.
  useBoardClock(state ? !!state.access.pro : null, state?.at ?? 0, reload);

  // A Free member opens on the board that is open to them: once per visit, move off a covered board to All-Day.
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!state || moved) return;
    setMoved(true);
    const a = state.access;
    if (!a.pro && scope !== 'allday' && boardState(scope, state.data.day.date, state.data.boards, false, state.at).kind !== 'open') setScope('allday' as never);
  }, [state, moved, scope, setScope]);

  // The day on the screen: today, or the last posted day until today's boards are written.
  const today = state?.data.day.date ?? '', held = !!state?.data.day.held;
  const graded = (sc: Scope) => held && !!state && gradedOn(sc, today, state.data.results);
  const openPro = useProSheet();
  const pro = !!state?.access.pro;
  const times = useBoardTimes();
  const board = useMemo(() => (state ? boardState(scope, today, state.data.boards, pro, state.at) : null), [state, scope, today, pro]);
  const items = useMemo((): PickItem[] => (board?.kind === 'open' && state ? board.picks.map(r => toPickItem(r, state.data.matches, times)) : []), [board, state, times]);
  const tripled = useMemo(() => new Set(state ? triplesOf(today, state.data.boards).map(t => t.digits) : []), [state, today]);
  const arrange = useCallback((from: PickItem[]) => {
    let p = [...from];
    if (show !== 'all') p = p.filter(x => x.multiplicity === show);
    if (sort === 'score') p.sort((a, b) => b.energy - a.energy);
    else if (sort === 'box') p.sort((a, b) => b.signals.BOX - a.signals.BOX);
    else p.sort((a, b) => a.rank - b.rank);
    return p;
  }, [show, sort]);
  const shown = useMemo(() => arrange(items), [arrange, items]);
  const open = (rank: number) => { const r = board?.kind === 'open' ? board.picks.find(x => x.rank === rank) : undefined; return r ? go(numberPath(r)) : undefined; };

  const matches = useMemo(() => (state ? stripOrder(state.data.matches.filter(x => x.slate_date === today)) : []), [state, today]);
  const scopeMatches = useMemo(() => matches.filter(x => x.scope === scope), [matches, scope]);
  const postedAt = board?.kind === 'open' ? postedLine(board.picks[0], times) : null;
  useBoardOpenView(pro, held ? '' : today, !three && tab === 'picks' && board?.kind === 'open' ? [scope] : []);
  const proFirst = board?.kind === 'open' && onTime(board.picks[0], times) === true;   // ONTIME-1: "before the draws" only of an on-time board
  const waiting = board && board.kind !== 'open' ? waitingLine(board, held ? undefined : state?.access.boards_today?.[scope]) : null;

  // Saved on this device only, in the app's own list and shape (the Number Book reads it).
  const saveSlate = useCallback(async () => {
    if (saveMsg === 'saving') return;
    if (!items.length) { setSaveMsg('nothing'); setTimeout(() => setSaveMsg(''), 2500); return; }
    setSaveMsg('saving');
    try {
      const entry = {
        id: 'slate_' + Date.now(), name: S.savedName.replace('{board}', SCOPE_LABELS[scope]).replace('{date}', fmtShort(today)),
        scope, type: 'saved_slate', savedAt: new Date().toISOString(),
        combos: items.map(p => ({ combo: p.bestOrder ?? p.combo, energy: p.energy })), // what the board shows, in posted order
      };
      const had = await storage.getItem('saved_slates');
      const list = had ? JSON.parse(had) : [];
      list.unshift(entry);
      await storage.setItem('saved_slates', JSON.stringify(list)); void countEvent('number_saved');
      setSaveMsg('saved');
    } catch { setSaveMsg(''); return; }
    setTimeout(() => setSaveMsg(''), 2500);
  }, [saveMsg, items, scope, today]);

  // 2.3a: a board Pro has and Free does not yet is drawn covered, inside the app; a tap opens the Pro sheet.
  const gate = !board || !state || board.kind === 'open' ? null : (!pro && waiting === 'before') || showsOpening(board, waiting, scope, pro, today, state.at) ? (
    <ClosedBoard st={board} waiting={waiting} scope={scope} day={today} pro={pro} at={state.at} finds={coveredFinds(matches, scope, today)} eveningToday={held} />
  ) : (
    <View style={s.proGate}>
      <Text style={s.proGateTitle}>{C.board[scope]}</Text>
      <Text style={s.proGateDesc}>{waiting === 'notYet' ? (pro ? C.proNotYet : C.freeNotYet) : held ? C.none : C.noBoard}</Text>
    </View>
  );

  const action = (icon: React.ReactNode, title: string, sub: string, onPress: () => void, o: { chevron?: boolean; tag?: string; role?: 'button' | 'link' } = {}) => (
    <TouchableOpacity style={s.bigAction} onPress={onPress} accessibilityRole={o.role ?? 'button'}>
      <View style={{ width: 26, alignItems: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.bigActionTitle}>{title}</Text>
        <Text style={s.bigActionSub}>{sub}</Text>
      </View>
      {o.tag ? <Text style={{ fontSize: 10, fontWeight: '900', color: colors.gold, letterSpacing: 1 }}>{o.tag.toUpperCase()}</Text> : null}
      {o.chevron ? <Text style={{ fontSize: 18, color: colors.textTertiary }}>›</Text> : null}
    </TouchableOpacity>
  );

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <CosmicBackground />
      <ScreenHeader
        style={band}
        title={<Text style={s.title}>ZK6 <Text style={{ color: colors.cyan }}>Signals</Text></Text>}
        subtitle={<Text style={{ fontSize: 12, color: colors.textSecondary }}>{postedAt ?? ' '}</Text>}
        rightSlot={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* Ledger 12/16 5:52 PM: no line may sit under a floating button, so on a phone Check is here, as a round button. */}
            {wide ? <CheckButton /> : <TouchableOpacity style={[s.iconBtn, { width: 44, height: 44, borderRadius: 22, borderColor: colors.amber }]} onPress={go('/check')} accessibilityRole="button" accessibilityLabel={C.tools.check}><Search size={18} color={colors.amber} /></TouchableOpacity>}
            <PlanPill pro={pro} />
            {tab === 'picks' && (
              <TouchableOpacity style={s.iconBtn} onPress={() => setControlsOpen(true)} accessibilityRole="button" accessibilityLabel={S.displayLabel}>
                <Settings size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        }
      />

      {/* 1.5: the board switch stays on all three tabs; the List / Grid switch belongs to Signals only. */}
      {(
        <View style={[s.scopeBigRowWrap, band, tight && { flexWrap: 'wrap', rowGap: 8, justifyContent: 'flex-end' }]}>
          <View style={tight ? { flexBasis: '100%' } : { flex: 1 }}>
            {three ? null : <ScopeSegment value={scope as any} onChange={setScope as any} size="tall" dense />}
          </View>
          {tab === 'picks' && <View style={s.viewToggle}>
            {(['list', 'compact'] as const).map(vm => (
              <TouchableOpacity key={vm} style={[s.viewToggleBtn, viewMode === vm && s.viewToggleBtnOn]} onPress={() => setViewMode(vm)}
                accessibilityRole="tab" accessibilityState={{ selected: viewMode === vm }} hitSlop={{ top: 10, bottom: 10 }}>
                <Text style={[s.viewToggleText, viewMode === vm && s.viewToggleTextOn]}>{vm === 'list' ? S.view.list : S.view.grid}</Text>
              </TouchableOpacity>
            ))}
          </View>}
        </View>
      )}

      <View style={[s.tabBar, band]}>
        {(['picks', 'hits', 'more'] as Tab[]).map(t => (
          <TouchableOpacity key={t} style={[s.tabBtn, tab === t && s.tabBtnOn]} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }}>
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>{S.tabs[t]}</Text>
            {t === 'hits' && scopeMatches.length > 0 && <View style={s.tabDot} />}
          </TouchableOpacity>
        ))}
      </View>

      {!state ? (
        <View style={{ flex: 1, paddingHorizontal: theme.layout.screenInset, paddingTop: 14 }}>
          {failed ? <LoadFailed retry={() => { void reload(); }} /> : <NeonSkeleton variant="card" count={4} />}
        </View>
      ) : (
        <>
          {/* The last posted day, named as such, and when today's boards come. Never left to be read as today's. */}
          {held && tab === 'picks' ? (
            <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: theme.layout.screenInset, paddingVertical: 8 }, band]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text accessibilityRole="header" style={{ fontSize: 15, fontWeight: '900', color: colors.text }}>{(graded(three ? 'allday' : scope) ? C.held.graded : C.held.waiting).replace('{day}', fmtShort(today))}</Text>
                <Text style={{ fontSize: 12, lineHeight: 17, color: colors.textSecondary }}>{!openToMember(pro, 'allday', state.access.today_et, state.at) ? (pro ? C.held.soonPro : C.held.soonFree) : pro ? C.proNotYet : C.freeNotYet}</Text>
              </View>
              {!pro ? <TouchableOpacity accessibilityRole="button" onPress={() => openPro('board')} style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.premium }}><Text style={{ fontSize: 14, fontWeight: '900', color: scheme === 'light' ? '#FFFFFF' : '#1A1200' }}>{C.seePro}</Text></TouchableOpacity> : null}
            </View>
          ) : null}
          {!held && tab === 'picks' ? <View style={band}><TripleSlim pro={pro} today={today} boards={state.data.boards} at={state.at} inset={wide ? 0 : 8} /></View> : null}
          {/* ──────────────── TAB: SIGNALS ──────────────── */}
          {three && (
            <ScrollView style={s.content} contentContainerStyle={[s.listContent, wideCol]}>
              <BoardsRow access={state.access} boards={state.data.boards} matches={state.data.matches} at={state.at} date={today} graded={graded} view={viewMode === 'compact' ? 'grid' : 'list'} pick={arrange} />
              <Text style={s.disclaimer}>{C.scoreNote}</Text>
            </ScrollView>
          )}
          {tab === 'picks' && !wide && (viewMode === 'compact' && items.length > 0 ? (
            // Grid (2×3): all six on one screen, rows sharing the height evenly. Only a screen too short for six whole cards scrolls.
            <View style={s.gridContainer}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={s.gridArea}>
                {[0, 1, 2].map(row => (
                  <View key={row} style={s.gridRow}>
                    {shown.slice(row * 2, row * 2 + 2).map(pick => <SlatePosterCard key={`grid-${pick.rank}`} pick={pick} triple={tripled.has(pick.bestOrder ?? '')} onPress={open(pick.rank)} />)}
                    {shown.slice(row * 2, row * 2 + 2).length < 2 && <View style={{ flex: 1 }} />}
                  </View>
                ))}
              </ScrollView>
              {!pro && scope !== 'allday' && proFirst && <Text style={{ fontSize: 11, color: darkColors.textTertiary, textAlign: 'center', paddingBottom: 6 }}>{PRO_COPY.where.boardAfter}</Text>}
            </View>
          ) : (
            <ScrollView style={s.content} contentContainerStyle={s.listContent}>
              {shown.map(pick => <PickCard key={`${pick.rank}-${pick.combo}`} pick={pick} triple={tripled.has(pick.bestOrder ?? '')} noMatch={graded(scope)} onTap={open(pick.rank)} />)}
              {items.length > 0 && shown.length === 0 && <View style={s.emptyCard}><Text style={s.emptyDesc}>{S.noneShown}</Text></View>}
              {gate}
              {items.length > 0 && <Text style={s.disclaimer}>{C.scoreNote}</Text>}
              {/* 2.4: one quiet line on every board a Free member sees, every day, never tied to a match. */}
              {!pro && scope !== 'allday' && proFirst && <Text style={[s.disclaimer, { marginTop: 6 }]}>{PRO_COPY.where.boardAfter}</Text>}
            </ScrollView>
          ))}

          {/* ──────────────── TAB: MATCHES ──────────────── */}
          {tab === 'hits' && (
            <ScrollView style={s.content} contentContainerStyle={[s.listContent, wide && wideCol]}>
              <Text style={s.sectionTitle}>{S.ticker}</Text>
              <DrawTicker scope={scope} />

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{held ? C.held.matches.replace('{day}', fmtShort(today)) : S.todays} · {SCOPE_LABELS[scope]}</Text>
              {scopeMatches.length === 0 ? (
                <View style={s.emptyCard}><EmptyAnchor title={held ? C.held.none : S.noneYet} line={held ? undefined : S.noneYetSub} /></View>
              ) : (
                <View style={{ gap: 8 }}>
                  {scopeMatches.map((x, i) => <MatchCard key={i} m={x} pro={pro} />)}
                </View>
              )}

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{held ? C.held.feed.replace('{day}', fmtShort(today)) : S.feed}</Text>
              {matches.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyEmoji}>📡</Text>
                  <Text style={s.emptyTitle}>{held ? C.held.none : S.feedNone}</Text>
                  <Text style={s.emptyDesc}>{S.feedNoneSub}</Text>
                </View>
              ) : (
                <View style={{ gap: 5 }}>
                  {matches.map((h, i) => <MatchCard key={i} m={h} pro={pro} />)}
                </View>
              )}

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{C.checkTitle}</Text>
              {action('🔍', C.checkTitle, S.checkSub, go('/check'))}
            </ScrollView>
          )}

          {/* ──────────────── TAB: MORE ──────────────── */}
          {tab === 'more' && (
            <ScrollView style={s.content} contentContainerStyle={[s.listContent, wide && wideCol]}>
              <Text style={[s.moreGroupTitle, { marginTop: 22 }]}>{S.thisSlate}</Text>
              {action(<BookmarkPlus size={20} color={colors.gold} />, saveMsg === 'saved' ? S.saved : saveMsg === 'saving' ? S.saving : saveMsg === 'nothing' ? S.saveNothing : S.save, S.saveSub, () => { void saveSlate(); })}
              {action(<CalendarDays size={20} color={colors.cyan} />, S.past, S.pastSub, go('/replay'), { chevron: true })}
              {action(<Search size={20} color={colors.primary} />, C.proTools.patterns, S.patternsSub, go('/patterns'), pro ? { chevron: true } : { tag: C.proTag })}

              <Text style={s.disclaimer}>{C.foot}</Text>
            </ScrollView>
          )}
        </>
      )}

      {/* Slate display controls — show / sort */}
      <Modal transparent visible={controlsOpen} animationType="slide" onRequestClose={() => setControlsOpen(false)}>
        <TouchableOpacity activeOpacity={1} style={s.sheetBackdrop} onPress={() => setControlsOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={s.sheet} onPress={e => e.stopPropagation()}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{S.display}</Text>
              <TouchableOpacity onPress={() => setControlsOpen(false)} accessibilityRole="button" accessibilityLabel="Close"><X size={20} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <Text style={s.sheetGroupLabel}>{S.show}</Text>
            <View style={s.sheetGroupRow}>
              {(['all', 'singles', 'doubles'] as const).map(k => (
                <TouchableOpacity key={k} style={[s.sheetChip, show === k && s.sheetChipOnCyan]} onPress={() => setShow(k)} accessibilityRole="button" accessibilityState={{ selected: show === k }}>
                  <Text style={[s.sheetChipText, show === k && s.sheetChipTextOnCyan]}>{S.showOpts[k]}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.sheetGroupLabel}>{S.sortBy}</Text>
            <View style={s.sheetGroupRow}>
              {(['rank', 'score', 'box'] as const).map(k => (
                <TouchableOpacity key={k} style={[s.sheetChip, sort === k && s.sheetChipOnPurple]} onPress={() => setSort(k)} accessibilityRole="button" accessibilityState={{ selected: sort === k }}>
                  <Text style={[s.sheetChipText, sort === k && s.sheetChipTextOnPurple]}>{S.sortOpts[k]}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

    </View>
  );
}

// Copied from app/(tabs)/explore.tsx (the app's Slates styles); proGate and the tier badge from the app Home.
const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 26, fontFamily: theme.typography.fontFamily.bold },

  tabBar: { flexDirection: 'row', backgroundColor: colors.background, paddingHorizontal: theme.layout.screenInset, paddingVertical: 8, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tabBtnOn: { backgroundColor: colors.purple + '22', borderColor: colors.purple + '88' },
  tabText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 1 },
  tabTextOn: { color: colors.purple },
  tabDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },

  scopeBigRowWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: theme.layout.screenInset, paddingTop: 10, paddingBottom: 10 },
  viewToggle: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 8, padding: 2, gap: 1, borderWidth: 1, borderColor: colors.border },
  viewToggleBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  viewToggleBtnOn: { backgroundColor: colors.purple + '20', borderWidth: 1, borderColor: colors.purple + '66' },
  viewToggleText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 },
  viewToggleTextOn: { color: colors.purple, fontWeight: '900' },

  iconBtn: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border },

  // scrim stays dark in both modes (LIGHT-01)
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: theme.borderRadius.sheet, borderTopRightRadius: theme.borderRadius.sheet, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, borderTopWidth: 1.5, borderColor: colors.purple + '44', gap: 12 },
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { fontSize: 16, fontWeight: '900', color: colors.text },
  sheetGroupLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 8, marginBottom: 6 },
  sheetGroupRow: { flexDirection: 'row', gap: 6 },
  sheetChip: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  sheetChipOnCyan: { backgroundColor: colors.cyan + '14', borderColor: colors.cyan + '88' },
  sheetChipOnPurple: { backgroundColor: colors.purple + '20', borderColor: colors.purple + '88' },
  sheetChipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 },
  sheetChipTextOnCyan: { color: colors.cyan, fontWeight: '900' },
  sheetChipTextOnPurple: { color: colors.purple, fontWeight: '900' },

  moreGroupTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 10 },

  content: { flex: 1 },
  listContent: { paddingHorizontal: theme.layout.screenInset, paddingVertical: 14, paddingBottom: 32, gap: 8 },

  // 1.6: the six poster tiles are dark by design (the screen people screenshot); in Light they sit on a dark board, so they read the same.
  gridContainer: { flex: 1, backgroundColor: darkColors.background },
  gridArea: { flexGrow: 1, padding: 8, gap: 6 },
  gridRow: { flexGrow: 1, flexBasis: 0, minHeight: 110, flexDirection: 'row', alignItems: 'stretch', gap: 6 },

  sectionTitle: { fontSize: 10, fontWeight: '900', color: colors.textTertiary, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 8 },

  bigAction: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.tile, borderWidth: 1, borderColor: colors.border },
  bigActionTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  bigActionSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },

  emptyCard: { padding: 22, alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.tile, borderWidth: 1, borderColor: colors.border },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  emptyDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },

  proGate: { borderRadius: theme.borderRadius.card, padding: 22, alignItems: 'center', borderWidth: 1.5, borderColor: colors.purple + '66', marginTop: 8, marginBottom: 8, backgroundColor: colors.purple + '12' },
  proGateTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 },
  proGateDesc: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginBottom: 14, lineHeight: 18 },

  disclaimer: { fontSize: 11, color: colors.textTertiary, lineHeight: 18, marginTop: 10 },
});
