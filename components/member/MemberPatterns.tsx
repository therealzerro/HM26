/**
 * MKT-108 M5 restore step 8 — the member Pattern Explorer in the app's own form (operator ruling
 * 2026-12-14). Layout and styles are the app screen's (app/pattern-explorer.tsx with
 * components/analytics/FootprintPanel.tsx): the two chips, the search card, the cards under it.
 * The second chip's table lives in MemberFrequency.tsx.
 *
 * This first tab differs from the app's only in the ruled ways:
 *  1. every figure comes from member_pattern (Pro only on the server); a Free member who lands
 *     here is sent to the Pro page and nothing is asked of the server;
 *  2. wording rule B6 (Ledger 2026-12-14) stands for the one-number view: counts and past
 *     matches only, with the site's past-draws note;
 *  3. the windows are the member ones (30 days, 90 days, the full member record); the server has
 *     no part-of-day filter for one number, so that chip row is not here;
 *  4. it keeps the member card the app does not have: the times the number matched on our boards.
 * `?n=123` opens it on that number, as the app's `?combo=` does.
 */
import { BoltLoader } from '@/components/member/Brand';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { Chip, ChipRow, CountBar, useAnalyticsStyles } from '@/components/analytics/analyticsShared';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import MemberCounts from '@/components/member/MemberCounts';
import MemberFrequency from '@/components/member/MemberFrequency';
import { LoadFailed, streamName, useMemberLoad } from '@/components/member/parts';
import { COVER_COPY, ProCovered } from './ProCovered';
import { getSession } from '@/lib/memberAuth';
import { fmtDay, fmtShort, getPattern, threeDigits, type Pattern, type PatternWindow } from '@/lib/memberData';

const P = C.patterns;
const back = () => { if (router.canGoBack()) router.back(); else router.replace('/home' as never); };
const WINDOWS: [PatternWindow, keyof typeof C.patternWindow][] = [[30, 'd30'], [90, 'd90'], [null, 'all']];
const shape = (digits: string) => { const [a, b, c] = digits.split('').sort(); return a === c ? P.mult.triples : a === b || b === c ? P.mult.doubles : P.mult.singles; };
const setOf = (digits: string) => `{${digits.split('').sort().join(',')}}`;

function Footprint({ first, onNotPro }: { first: string | null; onNotPro: () => void }) {
  const { colors } = useTheme();
  const st = useAnalyticsStyles();
  const [text, setText] = useState(first ?? '');
  const [win, setWin] = useState<PatternWindow>(90);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [res, setRes] = useState<{ digits: string; r: Pattern } | null>(null);
  const ok = threeDigits(text) !== null;

  const run = async (w: PatternWindow, raw: string) => {
    const digits = threeDigits(raw);
    if (!digits || busy) return;
    setBusy(true); setFailed(false);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const r = await getPattern(s, digits, w);
      if (!r.allowed) { onNotPro(); return; }
      setRes({ digits, r });
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (first) void run(90, first); }, []);
  const pick = (w: PatternWindow) => { setWin(w); if (res) void run(w, res.digits); };

  const r = res?.r;
  const sorted = res ? res.digits.split('').sort().join('') : '';
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <View style={st.card}>
        <Text style={st.label} nativeID="pattern-digits">{P.inputLabel}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <TextInput
            value={text} onChangeText={t => setText(t.replace(/\D/g, '').slice(0, 3))} onSubmitEditing={() => { void run(win, text); }}
            accessibilityLabel={P.inputLabel} accessibilityLabelledBy="pattern-digits" keyboardType="number-pad" inputMode="numeric" maxLength={3}
            returnKeyType="search" autoComplete="off" autoCorrect={false} spellCheck={false}
            placeholder={P.placeholder} placeholderTextColor={colors.textTertiary}
            style={{ flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: theme.borderRadius.md, paddingHorizontal: 12, paddingVertical: 8,
              fontSize: 16, fontFamily: theme.typography.fontFamily.mono, color: colors.text, backgroundColor: colors.background }}
          />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !ok || busy }} onPress={() => { void run(win, text); }} disabled={!ok || busy}
            style={{ backgroundColor: ok ? colors.primary : colors.border, borderRadius: theme.borderRadius.md, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: ok ? '#fff' : colors.textTertiary, fontWeight: '700', fontSize: 13 }}>{P.search}</Text>
          </TouchableOpacity>
        </View>
        <ChipRow>{WINDOWS.map(([w, k]) => <Chip key={k} label={C.patternWindow[k]} active={win === w} onPress={() => pick(w)} />)}</ChipRow>
      </View>

      {busy ? (
        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
          <BoltLoader />
          <Text style={[st.cellDim, { marginTop: 8 }]}>{P.loading}</Text>
        </View>
      ) : null}
      {failed ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => { void run(win, res?.digits ?? text); }}>
          <Text accessibilityRole="alert" style={st.error}>{P.failed}</Text>
        </TouchableOpacity>
      ) : null}

      {!busy && !failed && r && res ? (
        <>
          <View style={st.card}>
            <Text style={st.sectionTitle}>{sorted} · {shape(res.digits)} · set {setOf(res.digits)}</Text>
            <View style={{ flexDirection: 'row', gap: 16, marginBottom: 6 }}>
              <View><Text style={st.label}>{P.observed}</Text><Text style={st.bigStat}>{r.drawn}</Text></View>
            </View>
            <Text style={st.cell}>{P.across.replace('{n}', (r.draws ?? 0).toLocaleString('en-US')).replace('{from}', fmtDay(r.from!)).replace('{to}', fmtDay(r.to!))}</Text>
          </View>

          {r.orders!.length > 0 ? (
            <View style={st.card}>
              <Text style={st.sectionTitle}>{P.orders}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {r.orders!.map(o => (
                  <View key={o.digits} style={{ flexDirection: 'row', gap: 4, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text style={st.mono}>{o.digits}</Text><Text style={st.cellDim}>×{o.n}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {r.streams!.length > 0 ? (
            <View style={st.card}>
              <Text style={st.sectionTitle}>{P.streams}</Text>
              {r.streams!.map(j => (
                <View key={j.stream} style={st.statRow}>
                  <Text style={[st.cell, { width: 96, color: colors.text }]} numberOfLines={1}>{streamName(j.stream)}</Text>
                  <Text style={[st.cell, { width: 30 }]}>×{j.n}</Text>
                  <CountBar value={j.n} max={r.streams![0].n} />
                  <Text style={st.cellDim}>{P.last.replace('{date}', fmtShort(j.last))}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={st.card}>
            <Text style={st.sectionTitle}>{P.appearances}</Text>
            {r.appearances!.length === 0 ? <Text style={st.cell}>{P.appearNone}</Text> : null}
            {r.appearances!.map((a, i) => (
              <View key={`${a.date}-${a.stream}-${i}`} style={st.statRow}>
                <Text style={[st.cell, { width: 96 }]}>{fmtShort(a.date)}</Text>
                <Text style={[st.cell, { width: 54 }]}>{C.partLabel[a.session]}</Text>
                <Text style={[st.cell, { flex: 1 }]} numberOfLines={1}>{streamName(a.stream)}</Text>
                <Text style={st.mono}>{a.digits}</Text>
              </View>
            ))}
            {r.drawn! > r.appearances!.length ? <Text style={[st.cellDim, { marginTop: 6 }]}>{P.appearCap.replace('{shown}', String(r.appearances!.length)).replace('{n}', r.drawn!.toLocaleString('en-US'))}</Text> : null}
          </View>

          <View style={st.card}>
            <Text style={st.sectionTitle}>{C.patternBoards}</Text>
            {r.board_matches!.length === 0 ? <Text style={st.cell}>{C.patternBoardsNone}</Text> : r.board_matches!.map((b, i) => (
              <Text key={i} style={[st.cell, { marginBottom: 6, lineHeight: 16 }]}>
                {C.patternBoardLine.replace('{date}', fmtDay(b.date)).replace('{posted}', b.posted).replace('{board}', C.board[b.scope]).replace('{State}', streamName(b.stream))
                  .replace('{Part}', C.partLabel[b.session]).replace('{digits}', b.digits).replace('{how}', C.how[b.type === 'straight' ? 'straight' : 'box'])}
              </Text>
            ))}
          </View>
        </>
      ) : null}

      {!busy && !res && !failed ? <Text style={[st.cellDim, { marginTop: 4 }]}>{P.empty}</Text> : null}
      <Text style={{ fontSize: 10, lineHeight: 14, color: colors.textTertiary, marginTop: 12, marginBottom: 4 }}>{C.pastNote}</Text>
    </ScrollView>
  );
}

export default function MemberPatterns() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const ask = useLocalSearchParams<{ n?: string; tab?: string }>();
  const first = typeof ask.n === 'string' ? threeDigits(ask.n) : null;
  const { state, failed, reload } = useMemberLoad(async (_s, a) => a.pro, []);
  const [lost, setLost] = useState(false); // the server refused a Pro call after the screen opened
  const covered = lost || (!!state && !state.access.pro);
  const [tab, setTab] = useState<'footprint' | 'stats' | 'counts'>(ask.tab === 'counts' ? 'counts' : 'footprint');

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={back} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={s.title}>{C.patternTitle}</Text>
      </View>
      {covered ? (
        <ScrollView><ProCovered origin="patterns" what={COVER_COPY.patterns} labels={[P.observed, P.orders, P.streams, P.appearances, C.counts.after, C.counts.digits]} /></ScrollView>
      ) : state?.data ? (
        <>
          <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            <ChipRow>
              <Chip label={P.tabFootprint} active={tab === 'footprint'} onPress={() => setTab('footprint')} />
              <Chip label={P.tabFrequency} active={tab === 'stats'} onPress={() => setTab('stats')} />
              <Chip label={C.counts.tab} active={tab === 'counts'} onPress={() => setTab('counts')} />
            </ChipRow>
          </View>
          {tab === 'footprint' ? <Footprint first={first} onNotPro={() => setLost(true)} /> : tab === 'stats' ? <MemberFrequency onNotPro={() => setLost(true)} /> : <MemberCounts />}
        </>
      ) : failed ? (
        <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
      ) : (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}><BoltLoader /></View>
      )}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
});
