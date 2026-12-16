/**
 * MKT-108 M5 restore step 8 — the Pattern Explorer's Frequency tab in the app's own form
 * (components/analytics/PatternStatsPanel.tsx): the same chips, the same five columns, the same
 * bar around 1.00×, the same sorts.
 *
 * It differs from the app tab only in the ruled ways:
 *  1. the app downloads the draw results and counts on the phone; here the server counts
 *     (member_pattern_frequency, function C, Pro only) and the page does only the arithmetic the
 *     app does: expected = draws × the fixed chance of that shape;
 *  2. the windows are the member ones (30 days, 90 days, the full member record);
 *  3. the standing note under the table is the ruled past-draws line.
 */
import { BoltLoader } from '@/components/member/Brand';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Chip, ChipRow, RatioBar, fmtExpected, fmtRatio, useAnalyticsStyles } from '@/components/analytics/analyticsShared';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { getSession } from '@/lib/memberAuth';
import { frequencyRows, getPatternFrequency, type FreqMult, type FreqRow, type FreqSession, type FreqSort, type PairMode, type PatternFrequency, type PatternWindow } from '@/lib/memberData';

const P = C.patterns;
const WINDOWS: [PatternWindow, keyof typeof C.patternWindow][] = [[30, 'd30'], [90, 'd90'], [null, 'all']];
const SESSIONS: FreqSession[] = [null, 'midday', 'evening'];
const MULTS: ('all' | FreqMult)[] = ['all', 'singles', 'doubles', 'triples'];
const PAIR_MODES: PairMode[] = ['any', 'front', 'split', 'back'];
/** Rows drawn at first, and added each time the end comes near (SPEED-01 step C: 220 rows at most, so no list component). */
const ROWS = 40;
const SORTS: FreqSort[] = ['observed', 'ratio', 'gap'];

export default function MemberFrequency({ onNotPro }: { onNotPro: () => void }) {
  const { colors } = useTheme();
  const st = useAnalyticsStyles();
  const [mode, setMode] = useState<'sets' | 'pairs'>('sets');
  const [win, setWin] = useState<PatternWindow>(90);
  const [session, setSession] = useState<FreqSession>(null);
  const [mult, setMult] = useState<'all' | FreqMult>('all');
  const [pairMode, setPairMode] = useState<PairMode>('any');
  const [sort, setSort] = useState<FreqSort>('observed');
  const [data, setData] = useState<PatternFrequency | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const kept = useRef(new Map<string, PatternFrequency>());

  // One answer holds every table for a window and part of day, so the other chips never ask again.
  useEffect(() => {
    const key = `${win}|${session}`;
    const have = kept.current.get(key);
    if (have) { setData(have); setFailed(false); return; }
    let live = true;
    setData(null); setFailed(false);
    void (async () => {
      try {
        const s = await getSession();
        if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
        const r = await getPatternFrequency(s, win, session);
        if (!live) return;
        if (!r.allowed) { onNotPro(); return; }
        kept.current.set(key, r); setData(r);
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, session, turn]);

  const rows = useMemo(() => (data ? frequencyRows(data, mode === 'sets' ? 'sets' : pairMode, mult, sort) : []), [data, mode, pairMode, mult, sort]);
  const [shown, setShown] = useState(ROWS);
  useEffect(() => { setShown(ROWS); }, [rows]);
  const loading = !data && !failed;

  const header = (
    <View>
      <View style={st.card}>
        <ChipRow>
          <Chip label={P.sets} active={mode === 'sets'} onPress={() => setMode('sets')} />
          <Chip label={P.pairs} active={mode === 'pairs'} onPress={() => setMode('pairs')} />
        </ChipRow>
        <ChipRow>{WINDOWS.map(([w, k]) => <Chip key={k} label={C.patternWindow[k]} active={win === w} onPress={() => setWin(w)} />)}</ChipRow>
        <ChipRow>{SESSIONS.map(x => <Chip key={x ?? 'all'} label={x ? P.session[x] : P.allSessions} active={session === x} onPress={() => setSession(x)} />)}</ChipRow>
        {mode === 'sets'
          ? <ChipRow>{MULTS.map(x => <Chip key={x} label={P.mult[x]} active={mult === x} onPress={() => setMult(x)} />)}</ChipRow>
          : <ChipRow>{PAIR_MODES.map(x => <Chip key={x} label={P.pairMode[x]} active={pairMode === x} onPress={() => setPairMode(x)} />)}</ChipRow>}
        <ChipRow>{SORTS.map(x => <Chip key={x} label={P.sort[x]} active={sort === x} onPress={() => setSort(x)} />)}</ChipRow>
        {data ? <Text style={st.cellDim}>{P.windowLine.replace('{n}', (data.draws ?? 0).toLocaleString('en-US'))}</Text> : null}
      </View>

      {loading ? (
        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
          <BoltLoader />
          <Text style={[st.cellDim, { marginTop: 8 }]}>{P.loading}</Text>
        </View>
      ) : null}
      {failed ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => setTurn(t => t + 1)}>
          <Text accessibilityRole="alert" style={st.error}>{P.failed}</Text>
        </TouchableOpacity>
      ) : null}

      {data ? (
        <View style={[st.statRow, { borderBottomWidth: 0, paddingVertical: 2 }]}>
          <Text style={[st.cellDim, { width: 56 }]}>{P.col.pattern}</Text>
          <Text style={[st.cellDim, { width: 40, textAlign: 'right' }]}>{P.col.obs}</Text>
          <Text style={[st.cellDim, { width: 40, textAlign: 'right' }]}>{P.col.exp}</Text>
          <Text style={[st.cellDim, { width: 92, textAlign: 'center' }]}>{P.col.vs}</Text>
          <Text style={[st.cellDim, { flex: 1, textAlign: 'right' }]}>{P.col.gap}</Text>
        </View>
      ) : null}
    </View>
  );

  const renderRow = (item: FreqRow) => (
    <View key={item.key} style={st.statRow}>
      <Text style={[st.mono, { width: 56 }]}>{item.key}</Text>
      <Text style={[st.cell, { width: 40, textAlign: 'right' }]}>{item.observed}</Text>
      <Text style={[st.cellDim, { width: 40, textAlign: 'right' }]}>{fmtExpected(item.expected)}</Text>
      <View style={{ width: 92, alignItems: 'center', gap: 2 }}>
        <Text style={[st.cell, { fontSize: 10 }]}>{fmtRatio(item.ratio)}</Text>
        <RatioBar ratio={item.ratio} width={80} />
      </View>
      <Text style={[st.cellDim, { flex: 1, textAlign: 'right' }]}>{item.last ? item.gap.toLocaleString('en-US') : P.never}</Text>
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      scrollEventThrottle={50}
      onScroll={({ nativeEvent: e }) => { if (shown < rows.length && e.contentOffset.y + e.layoutMeasurement.height * 2 > e.contentSize.height) setShown(n => n + ROWS); }}
    >
      {header}
      {rows.slice(0, shown).map(renderRow)}
      <Text style={{ fontSize: 10, lineHeight: 14, color: colors.textTertiary, marginTop: 12, marginBottom: 4 }}>{C.pastNote}</Text>
    </ScrollView>
  );
}
