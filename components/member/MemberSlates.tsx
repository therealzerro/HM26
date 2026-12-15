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
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Settings from 'lucide-react-native/dist/esm/icons/settings';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { useScope } from '@/hooks/useScope';
import { scopeAccent } from '@/lib/scopeAccent';
import { storage } from '@/lib/storage';
import { PickCard, type PickItem } from '@/components/PickCard';
import { SlatePosterCard } from '@/components/SlatePosterCard';
import { HeatCheckFAB } from '@/components/HeatCheckFAB';
import { CosmicBackground } from '@/components/CosmicBackground';
import { DrawTicker } from '@/components/DrawTicker';
import { ScopeSegment } from '@/components/ScopeSegment';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HitCard } from '@/components/HitCard';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { LoadFailed, go, streamName, useMemberLoad } from '@/components/member/parts';
import { boardState, easternClock, getBoards, getMatches, numberPath, sortMatches, waitingLine, type Scope } from '@/lib/memberData';
import { toPickItem } from '@/lib/memberBoardView';

const S = C.slates;
const SCOPE_LABELS: Record<string, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All Day' };
const proPage = () => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); };
type Tab = 'picks' | 'hits' | 'more';
type Sort = 'rank' | 'score' | 'box';
type Show = 'all' | 'singles' | 'doubles';

export default function MemberSlates() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { scope: rawScope, setScope } = useScope();
  const scope = (['allday', 'midday', 'evening'] as const).includes(rawScope as Scope) ? (rawScope as Scope) : 'allday';

  const [tab, setTab] = useState<Tab>('picks');
  const [viewMode, setViewMode] = useState<'list' | 'compact'>('compact');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<Sort>('rank');
  const [saveMsg, setSaveMsg] = useState<'' | 'saving' | 'saved' | 'nothing'>('');

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const [boards, matches] = await Promise.all([getBoards(ses, a.today_et, a.today_et), getMatches(ses, a.today_et, a.today_et)]);
    return { boards, matches };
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
  const pro = !!state?.access.pro;
  const board = useMemo(() => (state ? boardState(scope, today, state.data.boards, pro, state.at) : null), [state, scope, today, pro]);
  const items = useMemo((): PickItem[] => (board?.kind === 'open' && state ? board.picks.map(r => toPickItem(r, state.data.matches)) : []), [board, state]);
  const shown = useMemo(() => {
    let p = [...items];
    if (show !== 'all') p = p.filter(x => x.multiplicity === show);
    if (sort === 'score') p.sort((a, b) => b.energy - a.energy);
    else if (sort === 'box') p.sort((a, b) => b.signals.BOX - a.signals.BOX);
    else p.sort((a, b) => a.rank - b.rank);
    return p;
  }, [items, show, sort]);
  const open = (rank: number) => { const r = board?.kind === 'open' ? board.picks.find(x => x.rank === rank) : undefined; return r ? go(numberPath(r)) : undefined; };

  const matches = useMemo(() => (state ? sortMatches(state.data.matches.filter(x => x.slate_date === today)) : []), [state, today]);
  const scopeMatches = useMemo(() => matches.filter(x => x.scope === scope), [matches, scope]);
  const postedAt = board?.kind === 'open' ? new Date(board.picks[0].board_set_at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) : null;
  const waiting = board && board.kind !== 'open' ? waitingLine(board, state?.access.boards_today?.[scope]) : null;

  // Saved on this device only, in the app's own list and shape (the Number Book reads it).
  const saveSlate = useCallback(async () => {
    if (saveMsg === 'saving') return;
    if (!items.length) { setSaveMsg('nothing'); setTimeout(() => setSaveMsg(''), 2500); return; }
    setSaveMsg('saving');
    try {
      const entry = {
        id: 'slate_' + Date.now(), name: S.savedName.replace('{board}', SCOPE_LABELS[scope]).replace('{date}', today),
        scope, type: 'saved_slate', savedAt: new Date().toISOString(),
        combos: items.map(p => ({ combo: p.bestOrder ?? p.combo, energy: p.energy })), // what the board shows, in posted order
      };
      const had = await storage.getItem('saved_slates');
      const list = had ? JSON.parse(had) : [];
      list.unshift(entry);
      await storage.setItem('saved_slates', JSON.stringify(list));
      setSaveMsg('saved');
    } catch { setSaveMsg(''); return; }
    setTimeout(() => setSaveMsg(''), 2500);
  }, [saveMsg, items, scope, today]);

  const gate = board && board.kind !== 'open' ? (
    <View style={s.proGate}>
      <Text style={s.proGateTitle}>{C.board[scope]}</Text>
      <Text style={s.proGateDesc}>
        {waiting === 'before' ? C.covered[scope] : waiting === 'notYet' ? (pro ? C.proNotYet : C.freeNotYet) : C.noBoard}
        {!pro && waiting === 'before' ? ` ${C.coveredPro}` : ''}
      </Text>
      {!pro && waiting === 'before' && (
        <TouchableOpacity style={s.proGateBtn} onPress={proPage} accessibilityRole="link"><Text style={s.proGateBtnText}>{C.seePro} ♛</Text></TouchableOpacity>
      )}
    </View>
  ) : null;

  const action = (emoji: string, title: string, sub: string, onPress: () => void, o: { chevron?: boolean; tag?: string; role?: 'button' | 'link' } = {}) => (
    <TouchableOpacity style={s.bigAction} onPress={onPress} accessibilityRole={o.role ?? 'button'}>
      <Text style={{ fontSize: 20 }}>{emoji}</Text>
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
        title={<Text style={s.title}>ZK6 <Text style={{ color: colors.cyan }}>Signals</Text></Text>}
        subtitle={<Text style={{ fontSize: 12, color: colors.textSecondary }}>{postedAt ? `Posted ${postedAt} ET` : ' '}</Text>}
        rightSlot={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[s.tierBadge, { backgroundColor: pro ? colors.premium : colors.free }]}>
              <Text style={s.tierText}>{pro ? 'Pro ♛' : 'Free'}</Text>
            </View>
            {tab === 'picks' && (
              <TouchableOpacity style={s.iconBtn} onPress={() => setControlsOpen(true)} accessibilityRole="button" accessibilityLabel={S.displayLabel}>
                <Settings size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        }
      />

      {tab === 'picks' && (
        <View style={s.scopeBigRowWrap}>
          <View style={{ flex: 1 }}>
            <ScopeSegment value={scope as any} onChange={setScope as any} size="tall" dense />
          </View>
          <View style={s.viewToggle}>
            {(['list', 'compact'] as const).map(vm => (
              <TouchableOpacity key={vm} style={[s.viewToggleBtn, viewMode === vm && s.viewToggleBtnOn]} onPress={() => setViewMode(vm)}
                accessibilityRole="tab" accessibilityState={{ selected: viewMode === vm }} hitSlop={{ top: 10, bottom: 10 }}>
                <Text style={[s.viewToggleText, viewMode === vm && s.viewToggleTextOn]}>{vm === 'list' ? S.view.list : S.view.grid}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <View style={s.tabBar}>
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
          {/* ──────────────── TAB: SIGNALS ──────────────── */}
          {tab === 'picks' && (viewMode === 'compact' && items.length > 0 ? (
            // Grid (2×3): all six on one screen, no scroll. Rows share the height evenly.
            <View style={s.gridContainer}>
              <View style={s.gridArea}>
                {[0, 1, 2].map(row => (
                  <View key={row} style={s.gridRow}>
                    {shown.slice(row * 2, row * 2 + 2).map(pick => <SlatePosterCard key={`grid-${pick.rank}`} pick={pick} onPress={open(pick.rank)} />)}
                    {shown.slice(row * 2, row * 2 + 2).length < 2 && <View style={{ flex: 1 }} />}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <ScrollView style={s.content} contentContainerStyle={s.listContent}>
              {shown.map(pick => <PickCard key={`${pick.rank}-${pick.combo}`} pick={pick} onTap={open(pick.rank)} />)}
              {items.length > 0 && shown.length === 0 && <View style={s.emptyCard}><Text style={s.emptyDesc}>{S.noneShown}</Text></View>}
              {gate}
              {items.length > 0 && <Text style={s.disclaimer}>{C.scoreNote}</Text>}
            </ScrollView>
          ))}

          {/* ──────────────── TAB: MATCHES ──────────────── */}
          {tab === 'hits' && (
            <ScrollView style={s.content} contentContainerStyle={s.listContent}>
              <Text style={s.sectionTitle}>{S.ticker}</Text>
              <DrawTicker scope={scope} />

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{S.todays} · {SCOPE_LABELS[scope]}</Text>
              {scopeMatches.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyEmoji}>⏳</Text>
                  <Text style={s.emptyTitle}>{S.noneYet}</Text>
                  <Text style={s.emptyDesc}>{S.noneYetSub}</Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {scopeMatches.map((x, i) => <HitCard key={i} combo={x.posted_order} hitType={x.match_type} hitState={streamName(x.jurisdiction)} hitSession={x.session} />)}
                </View>
              )}

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{S.feed}</Text>
              {matches.length === 0 ? (
                <View style={s.emptyCard}>
                  <Text style={s.emptyEmoji}>📡</Text>
                  <Text style={s.emptyTitle}>{S.feedNone}</Text>
                  <Text style={s.emptyDesc}>{S.feedNoneSub}</Text>
                </View>
              ) : (
                <View style={{ gap: 5 }}>
                  {matches.map((h, i) => {
                    const tint = scopeAccent(h.scope, colors);
                    const straight = h.match_type === 'straight';
                    return (
                      <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, backgroundColor: tint + '0E', borderRadius: 8, borderLeftWidth: 3, borderLeftColor: tint }}>
                        <Text style={{ fontSize: 14 }}>{h.session === 'midday' ? '☀️' : '🌙'}</Text>
                        {/* What the board posted (a straight's posted order is the draw). */}
                        <Text style={{ fontSize: 16, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 3, color: colors.text, minWidth: 56 }}>{h.posted_order}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                            <Text style={{ color: tint, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold }}>{C.boardName[h.scope]}</Text>
                            {' · '}
                            <Text style={{ fontWeight: '700', color: colors.text }}>{streamName(h.jurisdiction)}</Text>
                            {' · '}
                            {C.session[h.session]}
                          </Text>
                        </View>
                        <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: straight ? colors.gold + '88' : colors.cyan + '88', backgroundColor: straight ? colors.gold + '18' : colors.cyan + '14' }}>
                          <Text style={{ fontSize: 8, fontWeight: '900', color: straight ? colors.gold : colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 }}>{straight ? S.straightTag : S.matchTag}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              <Text style={[s.sectionTitle, { marginTop: 16 }]}>{C.checkTitle}</Text>
              {action('🔍', C.checkTitle, S.checkSub, go('/check'))}
            </ScrollView>
          )}

          {/* ──────────────── TAB: MORE ──────────────── */}
          {tab === 'more' && (
            <ScrollView style={s.content} contentContainerStyle={s.listContent}>
              <Text style={[s.moreGroupTitle, { marginTop: 22 }]}>{S.thisSlate}</Text>
              {action('📖', saveMsg === 'saved' ? S.saved : saveMsg === 'saving' ? S.saving : saveMsg === 'nothing' ? S.saveNothing : S.save, S.saveSub, () => { void saveSlate(); })}
              {action('📅', S.past, S.pastSub, go('/replay'), { chevron: true })}
              {action('🔎', C.proTools.patterns, S.patternsSub, pro ? go('/patterns') : proPage, pro ? { chevron: true } : { tag: C.proTag, role: 'link' })}

              {!pro && (
                <>
                  <Text style={[s.moreGroupTitle, { marginTop: 22 }]}>{S.account}</Text>
                  <View style={s.proGate}>
                    <Text style={s.proGateTitle}>{C.proTag}</Text>
                    <Text style={s.proGateDesc}>{C.freeUnder}</Text>
                    <TouchableOpacity style={s.proGateBtn} onPress={proPage} accessibilityRole="link"><Text style={s.proGateBtnText}>{C.seePro} ♛</Text></TouchableOpacity>
                  </View>
                </>
              )}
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

      {/* The check button stays off the grid so a screenshot of the six is clean. */}
      {tab === 'picks' && viewMode !== 'compact' && <HeatCheckFAB onPress={go('/check')} />}
    </View>
  );
}

// Copied from app/(tabs)/explore.tsx (the app's Slates styles); proGate and the tier badge from the app Home.
const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 26, fontFamily: theme.typography.fontFamily.bold },
  tierBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  tierText: { fontSize: 11, fontWeight: '800', color: '#fff', letterSpacing: 0.5 }, // white on the saturated tier fill: intentional in both modes (LIGHT-01)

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

  gridContainer: { flex: 1, backgroundColor: colors.background },
  gridArea: { flex: 1, padding: 8, gap: 6 },
  gridRow: { flex: 1, flexDirection: 'row', alignItems: 'stretch', gap: 6 },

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
  proGateBtn: { backgroundColor: colors.purple, paddingHorizontal: 24, paddingVertical: 11, borderRadius: 13 },
  proGateBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 }, // white-on-purple: intentional in both modes (LIGHT-01)

  disclaimer: { fontSize: 11, color: colors.textTertiary, lineHeight: 18, marginTop: 10 },
});
