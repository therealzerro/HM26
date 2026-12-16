/* ============================================================================
   v6 PATCH — Slates screen, Option B (3-tab densification)
   ============================================================================
   FILE:        app/(tabs)/explore.tsx
   STRATEGY:    Keep all the current features, but split them into 3 tabs so
                only ONE thing is on screen at a time:

                  ┌──────────────────────────────────────┐
                  │ Status strip                         │
                  │ Header: K6 Slates       [Generate]   │
                  │ ┌──────────┬─────────┬───────────┐   │
                  │ │  SLATE   │  LIVE   │   MORE    │   │
                  │ └──────────┴─────────┴───────────┘   │
                  │                                       │
                  │   ACTIVE TAB CONTENT                  │
                  │                                       │
                  └──────────────────────────────────────┘

                SLATE tab : scope pills · filter/sort · pick list/grid
                LIVE  tab : draw ticker · today's hits · heat check
                MORE  tab : yesterday · saved · mode · credits · pro banner

   REPLACES:    Full file replacement. All hooks/state/handlers from the
                existing screen are preserved — only the JSX layout changes
                to route content into the right tab.
   ============================================================================ */

import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { RefreshCw, Settings, X } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { useSnapshot } from '@/hooks/useSnapshot';
import { useScope } from '@/hooks/useScope';
import { useDataIngestion } from '@/hooks/useDataIngestion';
import { useAuth } from '@/hooks/useAuth';
import { PickCard, PickItem } from '@/components/PickCard';
import { SlatePosterCard } from '@/components/SlatePosterCard';
import { LockedPicksSummary } from '@/components/LockedPicksSummary';
import { PickDetailModal } from '@/components/PickDetailModal';
import { HeatCheckModal } from '@/components/HeatCheckModal';
import { HeatCheckFAB } from '@/components/HeatCheckFAB';
import { CosmicBackground } from '@/components/CosmicBackground';
import { LastHitPill } from '@/components/LastHitPill';
import { useFollowedStates } from '@/hooks/useFollowedStates';
import { DrawTicker } from '@/components/DrawTicker';
import { storage } from '@/lib/storage';
import { fetchFromSupabase } from '@/lib/supabase';
import { scopeAccent } from '@/lib/scopeAccent';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getTodayET } from '@/lib/dateUtils';
import { RegenConfirmationModal } from '@/components/RegenConfirmationModal';
import { PhoneTriple, usePhoneTriple } from '@/components/PhoneTriple';
import { ScopeSegment } from '@/components/ScopeSegment';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HitCard } from '@/components/HitCard';
import { FreshnessLine } from '@/components/FreshnessLine';
import { InfoTooltip } from '@/components/InfoTooltip';
import { useToast } from '@/components/Toast';
import { NeonRefreshControl } from '@/components/NeonRefreshControl';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { useReduceMotion } from '@/hooks/useReduceMotion';

function toComboSet(combo: string) { return '{' + combo.split('').sort().join(',') + '}'; }

const SCOPE_LABELS: Record<string, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All Day' };
// SCRUB-01 (2026-05-27): production is balanced-only during deep live testing.
// Conservative/aggressive removed from consumer UI. wKey state retained for
// the existing regenerateSlate call signature; always 'balanced'.

type Tab = 'picks' | 'hits' | 'more';

export default function SlatesScreen() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const { snapshot, refreshSnapshot, isLoading: slateLoading, loadError: slateLoadError } = useSnapshot();
  const { scope, setScope } = useScope();
  const { regenerateSlate, checkSlateLock } = useDataIngestion();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // DESIGN-02 T2 (2.1): tab/view swaps get a 160ms fade-in. All entering
  // animations no-op when the OS Reduce Motion setting is on.
  const reduceMotion = useReduceMotion();
  const tabFadeIn = reduceMotion ? undefined : FadeIn.duration(160);

  // tabs
  const [tab, setTab] = useState<Tab>('picks');
  const [controlsSheetOpen, setControlsSheetOpen] = useState(false);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);

  // existing state preserved
  const [wKey] = useState<'balanced'>('balanced');
  const [fMult, setFMult] = useState<'all' | 'singles' | 'doubles'>('all');
  const [sort, setSort] = useState<'rank' | 'energy' | 'freq'>('rank');
  const [detail, setDetail] = useState<PickItem | null>(null);
  const [heatCheckOpen, setHeatCheckOpen] = useState(false);
  const [heatCheckCombo, setHeatCheckCombo] = useState('');
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenMsg, setRegenMsg] = useState('');
  const [isRegenLoading, setIsRegenLoading] = useState(false);
  const [creditsUsed, setCreditsUsed] = useState(0);
  const [creditsError, setCreditsError] = useState(false);
  const [savingSlate, setSavingSlate] = useState(false);
  const [slateSavedMsg, setSlateSavedMsg] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'compact'>('compact');
  const [regenConfirm, setRegenConfirm] = useState<{ visible: boolean; isLocked: boolean }>({ visible: false, isLocked: false });

  const isFree = user?.role === 'free';
  const isAdmin = user?.role === 'admin';
  const isPro = user?.role === 'premium';
  const triple = usePhoneTriple(!!user && !isFree, true, snapshot?.updated_at_et);
  const PRO_DAILY_CREDITS = 3;
  const creditsRemaining = Math.max(0, PRO_DAILY_CREDITS - creditsUsed);

  const todayStr = useMemo(() => getTodayET(), []);
  const { followed: followedStates, toPostgrestFilter } = useFollowedStates();
  const matchedStateFilter = toPostgrestFilter().replace('jurisdiction=', 'matched_state=');

  // Hit feed (Hits tab) reads from adaptive_tracking — the canonical multi-row
  // hit log. Critical for two reasons:
  //   1. Survives slate regens. Each regen produces a new slate_hash; older
  //      hits stay in adaptive_tracking under the old hash. daily_intelligence
  //      would lose them when the soft-delete happens on regen.
  //   2. Multi-state hits visible. One pick can match in multiple jurisdictions
  //      (today: 916 box-set {1,6,9} hit BOTH WI 619 AND ME,NH,VT 196).
  //      daily_intelligence has 1 row per pick; adaptive_tracking has one
  //      row per (pick × matched_state) so secondaries surface naturally.
  const { data: feedHits = [] } = useQuery<Array<{ scope: string; combo: string; posted_order: string | null; rank: number; matched_state: string; matched_session: string; hit_box: boolean; hit_straight: boolean; actual_result: string | null }>>({
    queryKey: ['hit_feed_today_adaptive', todayStr, followedStates.join(',')],
    queryFn: async () => {
      const rows = await fetchFromSupabase<any[]>({
        path: `/rest/v1/adaptive_tracking?slate_date=eq.${todayStr}&hit_box=eq.true&mode=eq.balanced${matchedStateFilter}&select=scope,combo,posted_order,rank,matched_state,matched_session,hit_box,hit_straight,actual_result&order=matched_session.asc&limit=200`,
      });
      return Array.isArray(rows) ? rows : [];
    },
    enabled: tab === 'hits',
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
  const feedHitsValid = useMemo(() => {
    // BUG-132 defense in depth — only show hits whose slate scope matches
    // the hit session (or scope=allday, which matches any session per the
    // user convention saved 2026-05-13).
    const sessionOrder: Record<string, number> = { morning: 0, midday: 1, evening: 2, night: 3 };
    return feedHits
      .filter(h => {
        const s = (h.scope ?? '').toLowerCase();
        const sess = (h.matched_session ?? '').toLowerCase();
        if (s === 'allday') return true;
        if (!sess) return true;
        return s === sess;
      })
      .sort((a, b) => (sessionOrder[a.matched_session?.toLowerCase()] ?? 9) - (sessionOrder[b.matched_session?.toLowerCase()] ?? 9));
  }, [feedHits]);

  // Scope-filtered Today's hits — same source as the feed but narrowed to
  // the user's currently-selected scope. Surfaces hits even after a slate
  // regen produced different picks (regenerated slates don't carry the
  // hit annotations from the prior slate_hash).
  const { data: scopedHits = [] } = useQuery<Array<{ combo: string; posted_order: string | null; rank: number; matched_state: string; matched_session: string; hit_box: boolean; hit_straight: boolean; actual_result: string | null }>>({
    queryKey: ['hits_today_scope', todayStr, scope, followedStates.join(',')],
    queryFn: async () => {
      const rows = await fetchFromSupabase<any[]>({
        path: `/rest/v1/adaptive_tracking?slate_date=eq.${todayStr}&scope=eq.${encodeURIComponent(scope)}&hit_box=eq.true&mode=eq.balanced${matchedStateFilter}&select=combo,posted_order,rank,matched_state,matched_session,hit_box,hit_straight,actual_result&order=rank.asc&limit=50`,
      });
      return Array.isArray(rows) ? rows : [];
    },
    enabled: tab === 'hits',
    staleTime: 60 * 1000,
  });

  // "Show yesterday" toggle + yesterdaySnap useQuery removed — the original
  // implementation fetched a snapshot but never consumed it in the picks tab,
  // so the button was a dead-end. Replaced with a tap-through to the Replay
  // screen, which does the same job (yesterday's picks vs actual draws) and
  // already exists at app/replay.tsx (§4.4).

  // PRO credits
  useEffect(() => {
    if (!isPro) return;
    (async () => {
      const today = getTodayET();
      const tokenKey = 'session_token_' + (user?.id ?? 'anon');
      const token = await storage.getItem(tokenKey) ?? 'anon_' + Date.now();
      await storage.setItem(tokenKey, token);
      try {
        const rows = await fetchFromSupabase<{ credits_used: number }[]>({
          path: `/rest/v1/slate_credits?session_token=eq.${encodeURIComponent(token)}&date_et=eq.${today}&select=credits_used`,
        });
        if (Array.isArray(rows) && rows.length > 0) setCreditsUsed(rows[0].credits_used ?? 0);
      } catch { setCreditsError(true); }
    })();
  }, [isPro, user?.id]);

  const handleRequestRegen = async () => {
    if (isPro && creditsRemaining <= 0) {
      setRegenMsg('No credits remaining today. Resets at midnight ET.');
      setRegenOpen(true); return;
    }
    const isLocked = await checkSlateLock(scope as any);
    setRegenConfirm({ visible: true, isLocked });
  };

  const handleGenerate = useCallback(async (force?: boolean) => {
    setRegenConfirm({ visible: false, isLocked: false });
    try {
      setIsRegenLoading(true);
      const res = await regenerateSlate(scope as any, wKey, force);
      setRegenMsg(res.message); setRegenOpen(true);
      if (res.status === 'success') {
        showToast('✓ Slate regenerated', 'success');
        queryClient.removeQueries({ queryKey: ['snapshot'] });
        await refreshSnapshot();
      }
    } catch { showToast('Failed to regenerate', 'error'); }
    finally { setIsRegenLoading(false); }
  }, [regenerateSlate, scope, wKey, refreshSnapshot, queryClient, showToast]);

  // OBS-PULL-HITDET (2026-07-23): pull-to-refresh is a READ gesture — it
  // refetches the snapshot and hit queries from the DB. It must NOT invoke
  // run-hit-detection (previously 2 service-role edge calls per gesture from
  // any anon client — amplification + latency). Hit flags are stamped by the
  // Daily Workflow, ledger imports, and admin triggers; consumers only read.
  const handlePullRefresh = useCallback(async () => {
    setIsPullRefreshing(true);
    try {
      await refreshSnapshot();
      queryClient.invalidateQueries({ queryKey: ['snapshot'] });
      queryClient.invalidateQueries({ queryKey: ['hit_feed_today_adaptive'] });
      queryClient.invalidateQueries({ queryKey: ['hits_today_scope'] });
    } catch { /* ignore */ }
    setIsPullRefreshing(false);
  }, [refreshSnapshot, queryClient]);

  const rawItems = useMemo((): PickItem[] => {
    // Always render the full slate including picks that already hit — winning
    // pickcards stay on the grid with a green BOX HIT / STRAIGHT HIT stamp
    // (handled in SlatePosterCard + PickCard) instead of being filtered out.
    const list = Array.isArray(snapshot?.top_k_straights_json)
      ? (snapshot!.top_k_straights_json as any[])
      : [];
    if (!Array.isArray(list) || list.length === 0) {
      return Array.from({ length: 6 }).map((_, i) => ({
        rank: i + 1, combo: '---', comboSet: '{-,-,-}', energy: 0,
        signals: { BOX: 0, PBURST: 0, CO: 0, DGC: 0 }, locked: isFree && i < 4,
      }));
    }
    return list.slice(0, 6).map((row, idx) => {
      const r = row as any;
      const combo = r.combo ?? '---';
      const energy = typeof r.energy === 'number' ? r.energy : typeof r.temperature === 'number' ? r.temperature : 0;
      const hitType = r.hitType === 'straight' || r.hitType === 'box' ? r.hitType : undefined;
      return {
        rank: idx + 1, combo, comboSet: r.comboSet ?? toComboSet(combo), bestOrder: r.bestOrder ?? combo, energy,
        signals: {
          BOX: Number(r.signals?.BOX ?? r.box ?? r.components?.BOX ?? 0),
          PBURST: Number(r.signals?.PBURST ?? r.pburst ?? r.components?.PBURST ?? 0),
          CO: Number(r.signals?.CO ?? r.co ?? r.components?.CO ?? 0),
          DGC: Number(r.signals?.DGC ?? r.components?.DGC ?? 0),
        },
        multiplicity: r.multiplicity, topPair: r.topPair, drawsSince: r.drawsSince,
        timesDrawn: r.timesDrawn, lastSeen: r.lastSeen, locked: isFree && idx < 4,
        generatedAt: snapshot?.updated_at_et, snapshotScope: scope,
        hitType,
        hitState: r.hitState ?? r.matched_state ?? undefined,
        hitSession: r.hitSession ?? r.matched_session ?? undefined,
        hitResult: r.hitResult ?? r.actual_result ?? undefined,
        hitDate: r.hitDate ?? r.slate_date ?? snapshot?.slate_date ?? undefined,
      };
    });
  }, [snapshot, isFree, scope]);

  // slateHitItems is the data behind the "Today's hits" section in the Hits
  // tab. It now sources from `scopedHits` (adaptive_tracking, scope-filtered
  // by current selection) — NOT from useSnapshot().hitPicks any more, because
  // hitPicks comes from the CURRENT snapshot which can be a fresh post-hit
  // regen whose picks intentionally excluded already-drawn box-sets, leaving
  // zero hit annotations on the active slate. adaptive_tracking preserves
  // hits across slate_hash regenerations.
  const slateHitItems = useMemo((): PickItem[] => scopedHits.map((row, idx) => ({
    rank: row.rank ?? (idx + 1),
    combo: row.combo ?? '---',
    comboSet: toComboSet(row.combo ?? ''),
    energy: 0,
    signals: { BOX: 0, PBURST: 0, CO: 0, DGC: 0 },
    locked: false,
    hitType: (row.hit_straight ? 'straight' : 'box') as 'straight' | 'box',
    hitState: row.matched_state ?? undefined,
    hitSession: row.matched_session ?? undefined,
    hitResult: row.actual_result ?? undefined,
    hitDate: todayStr,
  })), [scopedHits, todayStr]);

  const filtered = useMemo(() => {
    let p = [...rawItems];
    if (fMult !== 'all') p = p.filter(x => x.multiplicity === fMult);
    if (sort === 'energy') p.sort((a, b) => b.energy - a.energy);
    else if (sort === 'freq') p.sort((a, b) => b.signals.BOX - a.signals.BOX);
    else p.sort((a, b) => a.rank - b.rank);
    return p;
  }, [rawItems, fMult, sort]);

  const handleSaveSlate = useCallback(async () => {
    if (savingSlate || rawItems.every(p => p.combo === '---')) return;
    setSavingSlate(true);
    try {
      const todayEt = getTodayET();
      const entry = {
        id: 'slate_' + Date.now(),
        name: `ZK6 Signals · ${SCOPE_LABELS[scope]} · ${todayEt}`,
        scope, type: 'saved_slate', savedAt: new Date().toISOString(),
        // BUG-186: store what the board shows (bestOrder), not the enumeration index.
        combos: rawItems.filter(p => p.combo !== '---').map(p => ({ combo: p.bestOrder ?? p.combo, energy: p.energy })),
      };
      const existing = await storage.getItem('saved_slates');
      const slates = existing ? JSON.parse(existing) : [];
      slates.unshift(entry);
      await storage.setItem('saved_slates', JSON.stringify(slates));
      setSlateSavedMsg('Saved!');
      setTimeout(() => setSlateSavedMsg(''), 2500);
    } catch { /* ignore */ }
    setSavingSlate(false);
  }, [savingSlate, rawItems, scope]);

  return (
    // DESIGN-02 T2 (2.2): no 'bottom' edge — the tab bar already reserves
    // that space; the extra inset was dead space above it.
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <CosmicBackground />
      {/* ── Header (shared ScreenHeader — design.md step 3; freshness via FreshnessLine — step 5) ── */}
      <ScreenHeader
        title={<Text style={s.title}>ZK6 <Text style={{ color: colors.cyan }}>Signals</Text></Text>}
        subtitle={<FreshnessLine snapshot={snapshot} />}
        rightSlot={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!isFree && (
              <TouchableOpacity
                style={[s.generateBtn, isPro && creditsRemaining === 0 && { opacity: 0.4 }]}
                onPress={handleRequestRegen} disabled={isRegenLoading || (isPro && creditsRemaining <= 0)}
              >
                {/* white icon on purple generateBtn: intentional in both modes (LIGHT-01) */}
                <RefreshCw size={12} color="#fff" />
                <Text style={s.generateBtnText}>{isRegenLoading ? '…' : 'Generate'}</Text>
              </TouchableOpacity>
            )}
            {tab === 'picks' && (
              <TouchableOpacity style={s.iconBtn} onPress={() => setControlsSheetOpen(true)} accessibilityLabel="Slate display controls">
                <Settings size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        }
      />


      {/* ── Big segmented scope control (shared ScopeSegment — design.md step 1) ──
          DESIGN-02 T2 (2.2): the old timestamp/view-toggle meta row is folded
          into this band — the view toggle sits at the right end, and the
          generation time already lives in the ScreenHeader subtitle
          (FreshnessLine renders "slate generated h:mm ET"). Grid mode gains
          the whole meta row's height back for the screenshot frame. */}
      {tab === 'picks' && (
        <View style={s.scopeBigRowWrap}>
          <View style={{ flex: 1 }}>
            <ScopeSegment value={scope as any} onChange={setScope as any} size="tall" />
          </View>
          <View style={s.viewToggle}>
            {([['list', 'List'], ['compact', 'Grid']] as const).map(([vm, lbl]) => (
              <TouchableOpacity
                key={vm}
                style={[s.viewToggleBtn, viewMode === vm && s.viewToggleBtnOn]}
                onPress={() => setViewMode(vm as any)}
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === vm }}
                hitSlop={{ top: 10, bottom: 10 }}
              >
                <Text style={[s.viewToggleText, viewMode === vm && s.viewToggleTextOn]}>{lbl}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* §4.2 last-hit pill — hidden on the grid screenshot surface (2.2) */}
      {!(tab === 'picks' && viewMode === 'compact') && <LastHitPill />}

      {/* ── TAB BAR ── */}
      <View style={s.tabBar}>
        {(['picks', 'hits', 'more'] as Tab[]).map(t => (
          <TouchableOpacity key={t} style={[s.tabBtn, tab === t && s.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>
              {t === 'picks' ? 'Signals' : t === 'hits' ? 'Matches' : 'More'}
            </Text>
            {t === 'hits' && slateHitItems.length > 0 && <View style={s.tabDot} />}
          </TouchableOpacity>
        ))}
      </View>

      <RegenConfirmationModal
        visible={regenConfirm.visible} isLocked={regenConfirm.isLocked} scope={scope}
        onClose={() => setRegenConfirm({ visible: false, isLocked: false })} onConfirm={handleGenerate}
      />

      {/* ──────────────── TAB: SLATE ──────────────── */}
      {/* DESIGN-02 T1.3: real loading + error states. Before this, load
          rendered six fake '---' cards and a failed fetch was visually
          identical to an empty slate. */}
      {tab === 'picks' && slateLoading && !snapshot && (
        <View style={{ flex: 1, paddingHorizontal: theme.layout.screenInset, paddingTop: 14 }}>
          <NeonSkeleton variant="card" count={4} />
        </View>
      )}
      {tab === 'picks' && !slateLoading && slateLoadError && !snapshot && (
        <View style={{ flex: 1, paddingHorizontal: theme.layout.screenInset, paddingTop: 24, alignItems: 'center' }}>
          <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginBottom: 12 }}>
            Unable to load the current slate. Check your connection.
          </Text>
          <TouchableOpacity
            onPress={() => refreshSnapshot()}
            accessibilityRole="button"
            style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: colors.cyan + theme.alpha.border, backgroundColor: colors.cyan + theme.alpha.soft }}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.cyan }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      {tab === 'picks' && !(slateLoading && !snapshot) && !(!slateLoading && slateLoadError && !snapshot) && (
        // Keyed by viewMode so the fade re-runs on both tab switch (mount)
        // and list↔grid swap (remount). Grid tiles themselves get NO entering
        // animation — the 2×3 grid is a screenshot surface.
        <Animated.View key={`picks-${viewMode}`} entering={tabFadeIn} style={{ flex: 1 }}>
          {viewMode === 'compact' ? (
            // Grid view (2×3) — SCREENSHOT SURFACE. Per the brand, all 6
            // picks must fit on one screen with no scroll. Rows take equal
            // share of available container height (flex:1); the tile
            // content is dense enough to fit even on iPhone SE.
            <View style={s.gridContainer}>
              <PhoneTriple read={triple} slim inset={8} />
              <View style={s.gridArea}>
                {[0, 1, 2].map(row => (
                  <View key={row} style={s.gridRow}>
                    {filtered.slice(row * 2, row * 2 + 2).map(pick => (
                      <SlatePosterCard key={`grid-${pick.rank}`} pick={pick} triple={!!triple?.digits.has(pick.bestOrder ?? '')} onPress={() => pick.locked ? router.push('/paywall') : setDetail(pick)} />
                    ))}
                    {filtered.slice(row * 2, row * 2 + 2).length < 2 && <View style={{ flex: 1 }} />}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <ScrollView
              style={s.content}
              contentContainerStyle={s.listContent}
              refreshControl={<NeonRefreshControl refreshing={isPullRefreshing} onRefresh={handlePullRefresh} tintColor={colors.primary} />}
            >
              {(() => {
                const locked = filtered.filter(p => p.locked);
                const unlocked = filtered.filter(p => !p.locked);
                const handleAdTap = (_rank: number) => {
                  showToast('👁 Watch-to-unlock launches soon — upgrade for instant access', 'info');
                  router.push('/paywall');
                };
                return (
                  <>
                    <PhoneTriple read={triple} slim />
                    {locked.length > 0 && (
                      <LockedPicksSummary lockedPicks={locked} onUnlock={() => router.push('/paywall')} onWatchAd={handleAdTap} />
                    )}
                    {unlocked.map((pick, i) => (
                      // 2.1 list-view card stagger (list view ONLY — never grid)
                      <Animated.View
                        key={`${pick.rank}-${pick.combo}-${i}`}
                        entering={reduceMotion ? undefined : FadeIn.duration(160).delay(Math.min(i * 40, 240))}
                      >
                        <PickCard
                          pick={pick}
                          triple={!!triple?.digits.has(pick.bestOrder ?? '')}
                          onTap={() => setDetail(pick)}
                          onUnlock={() => router.push('/paywall')}
                        />
                      </Animated.View>
                    ))}
                  </>
                );
              })()}
            </ScrollView>
          )}
        </Animated.View>
      )}

      {/* ──────────────── TAB: LIVE ──────────────── */}
      {tab === 'hits' && (
        <Animated.View key="tab-hits" entering={tabFadeIn} style={{ flex: 1 }}>
        <ScrollView style={s.content} contentContainerStyle={s.listContent}>
          <Text style={s.sectionTitle}>Live draw ticker</Text>
          <DrawTicker scope={scope} />

          <Text style={[s.sectionTitle, { marginTop: 16 }]}>Today&apos;s matches</Text>
          {slateHitItems.length === 0 ? (
            <View style={s.emptyCard}>
              <Text style={s.emptyEmoji}>⏳</Text>
              <Text style={s.emptyTitle}>No matches yet today</Text>
              <Text style={s.emptyDesc}>Check back after the next draw.</Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {slateHitItems.map((pick, i) => (
                <HitCard
                  key={i}
                  combo={pick.combo}
                  hitType={(pick.hitType ?? 'box') as 'straight' | 'box'}
                  hitState={pick.hitState}
                  hitSession={pick.hitSession}
                />
              ))}
            </View>
          )}

          <Text style={[s.sectionTitle, { marginTop: 16 }]}>Match feed · all scopes today</Text>
          {feedHitsValid.length === 0 ? (
            <View style={s.emptyCard}>
              <Text style={s.emptyEmoji}>📡</Text>
              <Text style={s.emptyTitle}>No matches across the engine yet</Text>
              <Text style={s.emptyDesc}>Confirmed matches from any scope and jurisdiction will appear here.</Text>
            </View>
          ) : (
            <View style={{ gap: 5 }}>
              {feedHitsValid.map((h, i) => {
                const sessIcon = h.matched_session === 'midday' ? '☀️' : h.matched_session === 'evening' ? '🌙' : '◈';
                const tint = scopeAccent(h.scope, colors);
                const isStraight = !!h.hit_straight;
                return (
                  <View key={`${h.scope}-${h.combo}-${h.matched_state}-${h.matched_session}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, backgroundColor: tint + '0E', borderRadius: 8, borderLeftWidth: 3, borderLeftColor: tint }}>
                    <Text style={{ fontSize: 14 }}>{sessIcon}</Text>
                    {/* BUG-187: show what the board posted — the draw on a straight,
                        posted_order on a box; combo is the enumeration index. */}
                    <Text style={{ fontSize: 16, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 3, color: colors.text, minWidth: 56 }}>{isStraight && h.actual_result ? h.actual_result : (h.posted_order ?? h.combo)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                        <Text style={{ color: tint, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold }}>{h.scope}</Text>
                        {' · '}
                        <Text style={{ fontWeight: '700', color: colors.text }}>{h.matched_state}</Text>
                        {' · '}
                        {h.matched_session}
                      </Text>
                    </View>
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: isStraight ? colors.gold + '88' : colors.cyan + '88', backgroundColor: isStraight ? colors.gold + '18' : colors.cyan + '14' }}>
                      <Text style={{ fontSize: 8, fontWeight: '900', color: isStraight ? colors.gold : colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 }}>
                        {isStraight ? '⭐ STRAIGHT MATCH' : '🎯 MATCH'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <Text style={[s.sectionTitle, { marginTop: 16 }]}>Signal check</Text>
          <TouchableOpacity style={s.bigAction} onPress={() => { setHeatCheckCombo(''); setHeatCheckOpen(true); }}>
            <Text style={{ fontSize: 20 }}>🔍</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.bigActionTitle}>Signal Check any combo</Text>
              <Text style={s.bigActionSub}>See the energy and match history for any 3-digit combo</Text>
            </View>
          </TouchableOpacity>
        </ScrollView>
        </Animated.View>
      )}

      {/* ──────────────── TAB: MORE ──────────────── */}
      {tab === 'more' && (
        <Animated.View key="tab-more" entering={tabFadeIn} style={{ flex: 1 }}>
        <ScrollView style={s.content} contentContainerStyle={s.listContent}>

          {/* ── Group: Slate actions ── */}
          {/* SCRUB-01 (2026-05-27): Mode picker removed; production is balanced-only. */}
          <Text style={[s.moreGroupTitle, { marginTop: 22 }]}>THIS SLATE</Text>
          <TouchableOpacity style={s.bigAction} onPress={handleSaveSlate} disabled={savingSlate || isFree}>
            <Text style={{ fontSize: 20 }}>📖</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.bigActionTitle}>{slateSavedMsg ? '✓ Saved' : savingSlate ? 'Saving…' : isFree ? 'Save (Pro only)' : 'Save current slate'}</Text>
              <Text style={s.bigActionSub}>Bookmark today&apos;s signals for later review</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.bigAction, { marginTop: 8 }]}
            onPress={() => router.push('/replay')}
            accessibilityRole="button"
            accessibilityLabel="Open replay — review past slates vs actual draws"
          >
            <Text style={{ fontSize: 20 }}>📅</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.bigActionTitle}>Replay past slates</Text>
              <Text style={s.bigActionSub}>Yesterday&apos;s K6 signals vs actual draws · last 7 days</Text>
            </View>
            <Text style={{ fontSize: 18, color: colors.textTertiary }}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.bigAction, { marginTop: 8 }]}
            onPress={() => router.push('/pattern-explorer')}
            accessibilityRole="button"
            accessibilityLabel="Open Pattern Explorer — search pattern history and frequency baselines"
          >
            <Text style={{ fontSize: 20 }}>🔎</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.bigActionTitle}>Pattern Explorer</Text>
              <Text style={s.bigActionSub}>Any pattern&apos;s appearance history · observed vs expected</Text>
            </View>
            <Text style={{ fontSize: 18, color: colors.textTertiary }}>›</Text>
          </TouchableOpacity>

          {/* ── Group: Account ── */}
          <Text style={[s.moreGroupTitle, { marginTop: 22 }]}>ACCOUNT</Text>
          {isPro && (
            <View style={s.statRow}>
              <Text style={s.statLabel}>Daily regenerations</Text>
              <Text style={[s.statValue, creditsRemaining === 0 && { color: colors.error }]}>
                {creditsError ? 'Credits unavailable' : `${creditsRemaining}/${PRO_DAILY_CREDITS}`}
              </Text>
              <InfoTooltip term="Daily Regenerations" definition={`Oracle+ gets ${PRO_DAILY_CREDITS} regens/day. Resets at midnight ET.`} size={13} />
            </View>
          )}
          {isFree && (
            <View style={s.upsellCard}>
              <Text style={s.upsellTitle}>♛ Unlock your full K6 Slate</Text>
              <Text style={s.upsellDesc}>Pro unlocks all 6 signals, optimal straights, pattern analysis.</Text>
              <TouchableOpacity style={s.upsellBtn} onPress={() => router.push('/paywall')}>
                <Text style={s.upsellBtnText}>♛ Begin Pro Trial · $4.99</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Footer ── */}
          <Text style={s.disclaimer}>HitMaster signals are for analytical research only. Use responsibly.</Text>
        </ScrollView>
        </Animated.View>
      )}

      {/* ── modals ── */}
      <Modal transparent visible={regenOpen} animationType="fade" onRequestClose={() => setRegenOpen(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Regenerate Slate</Text>
            <Text style={s.modalBody}>{regenMsg}</Text>
            <TouchableOpacity style={s.modalBtn} onPress={() => setRegenOpen(false)}><Text style={s.modalBtnText}>Close</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Slate display controls — filter / sort / view mode */}
      <Modal transparent visible={controlsSheetOpen} animationType="slide" onRequestClose={() => setControlsSheetOpen(false)}>
        <TouchableOpacity activeOpacity={1} style={s.sheetBackdrop} onPress={() => setControlsSheetOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={s.sheet} onPress={e => e.stopPropagation()}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Slate display</Text>
              <TouchableOpacity onPress={() => setControlsSheetOpen(false)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={s.sheetGroupLabel}>Show</Text>
            <View style={s.sheetGroupRow}>
              {(['all', 'singles', 'doubles'] as const).map(m => (
                <TouchableOpacity key={m} style={[s.sheetChip, fMult === m && s.sheetChipOnCyan]} onPress={() => setFMult(m)}>
                  <Text style={[s.sheetChipText, fMult === m && s.sheetChipTextOnCyan]}>
                    {m === 'all' ? 'All' : m === 'singles' ? 'Singles' : 'Doubles'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.sheetGroupLabel}>Sort by</Text>
            <View style={s.sheetGroupRow}>
              {/* 'energy' sorts the composite (pick.energy) and keeps its full
                  branded name; 'freq' sorts signal 1 (BOX), renamed Energy —
                  the ids are storage/state values and deliberately unchanged. */}
              {([['rank', 'Rank'], ['energy', 'Energy Score'], ['freq', 'Energy']] as const).map(([id, lbl]) => (
                <TouchableOpacity key={id} style={[s.sheetChip, sort === id && s.sheetChipOnPurple]} onPress={() => setSort(id)}>
                  <Text style={[s.sheetChipText, sort === id && s.sheetChipTextOnPurple]}>{lbl}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {detail && (
        <PickDetailModal pick={detail} scope={scope} isPro={!isFree}
          slateDate={snapshot?.slate_date ?? todayStr}
          onClose={() => setDetail(null)}
          onHeatCheck={(combo) => { setDetail(null); setHeatCheckCombo(combo); setHeatCheckOpen(true); }} />
      )}
      <HeatCheckModal visible={heatCheckOpen} onClose={() => setHeatCheckOpen(false)} initialCombo={heatCheckCombo} scope={scope} />
      {/* FAB hidden on compact (grid) view so screenshots stay clean. */}
      {tab === 'picks' && viewMode !== 'compact' && (
        <HeatCheckFAB onPress={() => { setHeatCheckCombo(''); setHeatCheckOpen(true); }} />
      )}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // status strip retired (design.md step 5) — freshness now lives in the header subtitle
  // via components/FreshnessLine.tsx. Operator-grade fields (live-dot, hash, raw ET clock)
  // are no longer subscriber-facing.

  // header layout moved to components/ScreenHeader.tsx (design.md step 3).
  title: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 26, fontFamily: theme.typography.fontFamily.bold },
  generateBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.purple, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  generateBtnText: { color: '#fff', fontWeight: '700', fontSize: 11 }, // white-on-purple: intentional in both modes (LIGHT-01)

  // tabs
  tabBar: { flexDirection: 'row', backgroundColor: colors.background, paddingHorizontal: theme.layout.screenInset, paddingVertical: 8, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tabBtnOn: { backgroundColor: colors.purple + '22', borderColor: colors.purple + '88' },
  tabText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 1 },
  tabTextOn: { color: colors.purple },
  tabDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },

  // Big scope segmented control (screenshot-friendly)
  // Wrapper preserves the surrounding band: bg-elevated, bottom border,
  // padding around the shared ScopeSegment. (Component itself is layout-only.)
  // DESIGN-02 T2 (2.2): band is now a row — ScopeSegment (flex) + view toggle.
  // The old scopeMetaRow/scopeTimestampInline styles were removed with the row.
  scopeBigRowWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: theme.layout.screenInset, paddingTop: 10, paddingBottom: 10 },
  viewToggle: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 8, padding: 2, gap: 1, borderWidth: 1, borderColor: colors.border },
  viewToggleBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  viewToggleBtnOn: { backgroundColor: colors.purple + '20', borderWidth: 1, borderColor: colors.purple + '66' },
  viewToggleText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 },
  viewToggleTextOn: { color: colors.purple, fontWeight: '900' },

  // Header icon button (settings ⚙️)
  iconBtn: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, marginLeft: 6 },

  // Slate display controls sheet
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

  // More tab section grouping
  moreGroupTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 10 },

  content: { flex: 1 },
  listContent: { paddingHorizontal: theme.layout.screenInset, paddingVertical: 14, paddingBottom: 32, gap: 8 },

  gridContainer: { flex: 1, backgroundColor: colors.background },
  // flex:1 on rows lets all 3 rows split the container height evenly.
  // Tile content (see `gt` below) is sized to fit even when 1/3 of the
  // smallest reasonable phone (iPhone SE ≈ ~135pt per row) is allocated.
  gridArea: { flex: 1, padding: 8, gap: 6 },
  gridRow: { flex: 1, flexDirection: 'row', alignItems: 'stretch', gap: 6 },

  sectionTitle: { fontSize: 10, fontWeight: '900', color: colors.textTertiary, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 8 },

  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: colors.bgElevated, borderRadius: 10, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  statLabel: { fontSize: 13, color: colors.text, flex: 1 },
  statValue: { fontSize: 14, fontWeight: '900', color: colors.purple, fontFamily: theme.typography.fontFamily.monoBold },

  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.bgElevated },
  modeBtnOn: { borderColor: colors.purple + '88', backgroundColor: colors.purple + '18' },
  modeBtnText: { fontSize: 12, fontWeight: '700', color: colors.textTertiary },
  modeBtnTextOn: { color: colors.purple },

  bigAction: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.tile, borderWidth: 1, borderColor: colors.border },
  bigActionTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  bigActionSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },

  emptyCard: { padding: 22, alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.tile, borderWidth: 1, borderColor: colors.border },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  emptyDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },

  upsellCard: { borderRadius: theme.borderRadius.lg, padding: 20, alignItems: 'center', borderWidth: 1.5, borderColor: colors.purple + '66', backgroundColor: colors.purple + '12' },
  upsellTitle: { fontSize: 13, fontWeight: '800', color: colors.text, marginBottom: 4 },
  upsellDesc: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginBottom: 12, lineHeight: 18 },
  upsellBtn: { backgroundColor: colors.purple, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 11 },
  upsellBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 }, // white-on-purple: intentional in both modes (LIGHT-01)

  disclaimer: { fontSize: 11, color: colors.textTertiary, lineHeight: 18 },

  // scrim stays dark in both modes (LIGHT-01)
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.card, borderWidth: 1, borderColor: colors.border, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 8 },
  modalBody: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
  modalBtn: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.borderMed, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  modalBtnText: { color: colors.text, fontWeight: '600' },
});
