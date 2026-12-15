/**
 * MKT-108 M5 restore step 7 — Check a number, in the form of the app's Signal Check
 * (components/HeatCheckModal.tsx; operator ruling 2026-12-14: the web build looks and works
 * as the app). Frame, input row, result card, stat row, reading bars and share button are
 * copied from it. It is a full screen at its own address (/check), opened from the round
 * button on Home and Slates, the number sheet and the Number Book.
 *
 * Wording rules B1 and B2 (Ledger 2026-12-14) and the phone review of the same day stand:
 * for ANY three digits it returns something real — the board line(s); for a number on a
 * board this member may see, the ZK6 score and the four readings; how often it was drawn in
 * the last 30 days and its latest draw; then links. It differs from the app in the ruled ways:
 *  1. one server call (member_signal_check, lib/memberData.ts); no table is read here;
 *  2. no line of judgement under the score and no likelihood wording: the score is a figure;
 *  3. no daily limit and no price line (ruling 3);
 *  4. the long-history figures come from the server (function D, applied 2026-12-15) for a Pro
 *     member only, counted from the draw results on record and not from the engine's tables;
 *     the app's "expected every N" figure is left out.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useTheme, heatColor, type ColorTokens } from '@/lib/theme';
import { shareTextSafe } from '@/lib/shareText';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { go, streamName } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { easternClock, fmtDay, fmtShort, getAccess, readingPct, signalCheck, threeDigits, SCOPES, type SignalCheck } from '@/lib/memberData';
import { CoveredRow, PRO_COPY } from '@/components/member/ProCovered';
import { addNumbers, loadList, saveList } from '@/lib/myNumbers';

const K = C.check;
const close = () => { if (router.canGoBack()) router.back(); else router.replace('/home' as never); };
const setOf = (digits: string) => `{${digits.split('').sort().join(',')}}`;

export default function MemberCheck() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const insets = useSafeAreaInsets();
  const ask = useLocalSearchParams<{ n?: string }>();
  const [text, setText] = useState(() => threeDigits(typeof ask.n === 'string' ? ask.n : '') ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ digits: string; r: SignalCheck; pro: boolean } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const save = async () => {
    if (!res) return;
    const ses = await getSession(); if (!ses) return;
    const r = addNumbers(await loadList(ses.user_id), [res.digits], easternClock(Date.now()).date);
    try { if (r.added > 0) await saveList(ses.user_id, r.list); setSaved(r.added > 0 ? C.sheet.saved : C.sheet.have); } catch { setSaved(C.saveFailed); }
  };

  const run = async () => {
    if (busy) return;
    const digits = threeDigits(text);
    if (!digits) { setErr(C.checkBad); return; }
    setBusy(true); setErr(null);
    try {
      const session = await getSession();
      if (!session) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const [r, access] = await Promise.all([signalCheck(session, digits), getAccess(session).catch(() => null)]);
      setRes({ digits, r, pro: !!access?.pro }); setSaved(null);
    } catch { setErr(C.checkFailed); } finally { setBusy(false); }
  };

  const r = res?.r;
  const boards = SCOPES.filter(sc => r?.on_boards?.includes(sc));
  const tint = r?.score != null ? heatColor(r.score, colors) : colors.textSecondary;
  const bars: { k: keyof typeof C.readings; color: string }[] = [
    { k: 'box', color: colors.primary }, { k: 'pburst', color: colors.gold }, { k: 'co', color: colors.orange }, { k: 'dgc', color: colors.gold },
  ];

  const share = () => {
    if (!res || !r) return;
    const lines = [
      ...(boards.length ? boards.map(sc => C.onBoard.replace('{board}', C.boardName[sc])) : [C.notOnBoards]),
      ...(r.score != null ? [K.shareScore.replace('{score}', String(r.score))] : []),
      ...(typeof r.drawn_30 === 'number' ? [r.drawn_30 > 0 ? C.drawn30.replace('{n}', String(r.drawn_30)) : C.none30] : []),
    ];
    void shareTextSafe(K.shareText.replace('{digits}', res.digits).replace('{lines}', lines.join('\n')));
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={s.sheet}>
        <View style={s.topBar}>
          <View style={s.topBarSpacer} />
          <View style={s.handleHitArea}><View style={s.handle} /></View>
          <TouchableOpacity onPress={close} style={s.closeBtn} accessibilityRole="button" accessibilityLabel={K.back}>
            <View style={s.closeBtnInner}><Text style={s.closeX}>✕</Text></View>
          </TouchableOpacity>
        </View>
        <ScrollView style={s.sheetScroll} contentContainerStyle={[s.sheetScrollContent, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text accessibilityRole="header" style={s.title}>{K.title}</Text>
          <Text style={s.sub}>{K.sub}</Text>

          <View style={s.inputRow}>
            <TextInput style={s.input} value={text} onChangeText={v => setText(v.replace(/\D/g, '').slice(0, 3))} onSubmitEditing={() => { void run(); }}
              placeholder={K.placeholder} placeholderTextColor={colors.textTertiary} accessibilityLabel={C.checkLabel}
              keyboardType="number-pad" inputMode="numeric" maxLength={3} returnKeyType="go" enterKeyHint="go" autoComplete="off" autoCorrect={false} spellCheck={false} autoFocus />
            <TouchableOpacity style={[s.checkBtn, (busy || text.length !== 3) && s.checkBtnDisabled]} onPress={() => { void run(); }} disabled={busy || text.length !== 3}
              accessibilityRole="button" accessibilityState={{ disabled: busy || text.length !== 3 }}>
              {/* '#fff' spinner on the saturated primary fill is correct in both modes (LIGHT-01) */}
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.checkBtnText}>{C.checkButton}</Text>}
            </TouchableOpacity>
          </View>

          {err ? <Text accessibilityRole="alert" style={s.errorText}>{err}</Text> : null}
          {r && !r.allowed ? <Text accessibilityRole="alert" style={s.errorText}>{C.checkFailed}</Text> : null}

          {r && r.allowed && res ? (
            <View style={s.resultCard}>
              {/* Header row: digits + set + score pill */}
              <View style={s.resultHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={s.resultCombo} accessibilityLabel={res.digits.split('').join(' ')}>{res.digits}</Text>
                  <Text style={s.resultComboSet}>{K.setKey.replace('{set}', setOf(res.digits))}</Text>
                </View>
                {r.score != null ? (
                  <View style={[s.scorePill, { borderColor: tint + '55', backgroundColor: tint + '12' }]}>
                    <Text style={[s.scorePillNum, { color: tint }]}>{r.score}</Text>
                    <Text style={[s.scorePillLbl, { color: tint }]}>{K.scoreUnit}</Text>
                  </View>
                ) : null}
              </View>

              {/* a. The board line(s): the same line for a covered board and for none (rulings item 4). */}
              <View style={s.block}>
                <Text style={s.blockLabel}>{K.sectionBoards}</Text>
                {boards.length === 0 ? <Text style={s.boardLine}>{C.notOnBoards}</Text>
                  : boards.map(sc => <Text key={sc} style={[s.boardLine, { color: colors.text }]}>{C.onBoard.replace('{board}', C.boardName[sc])}</Text>)}
                {r.score != null ? <Text style={s.note}>{C.scoreNote}</Text> : null}
              </View>

              {/* Stat row: counts from draws on record. */}
              {typeof r.drawn_30 === 'number' ? (
                <View style={s.block}>
                  <Text style={s.blockLabel}>{K.sectionRecord}</Text>
                  <View style={s.statsRow}>
                    <View style={s.stat}><Text style={s.statNum}>{r.drawn_30}×</Text><Text style={s.statLbl}>{K.statDrawn}</Text></View>
                    {r.drawn_30 > 0 && r.latest ? <View style={s.stat}><Text style={s.statNum} numberOfLines={1}>{fmtShort(r.latest.date)}</Text><Text style={s.statLbl}>{K.statLatest}</Text></View> : null}
                    {r.drawn_30 > 0 && r.latest ? <View style={s.stat}><Text style={s.statNum} numberOfLines={1}>{r.latest.digits}</Text><Text style={s.statLbl} numberOfLines={2}>{streamName(r.latest.stream)}{'\n'}{C.partLabel[r.latest.session]}</Text></View> : null}
                  </View>
                  <Text style={s.line}>{r.drawn_30 > 0 ? C.drawn30.replace('{n}', String(r.drawn_30)) : C.none30}</Text>
                  {r.drawn_30 > 0 && r.latest ? <Text style={s.line}>{C.latest30.replace('{date}', fmtDay(r.latest.date)).replace('{State}', streamName(r.latest.stream)).replace('{Part}', C.partLabel[r.latest.session]).replace('{digits}', r.latest.digits)}</Text> : null}
                  <Text style={s.note}>{C.pastNote}</Text>
                </View>
              ) : null}

              {/* Function D (Pro): the full record. The server sends it to a Pro member only. */}
              {r.long ? (
                <View style={s.block}>
                  <Text style={s.blockLabel}>{K.sectionLong.replace('{date}', fmtDay(r.long.from))}</Text>
                  <View style={s.statsRow}>
                    <View style={s.stat}><Text style={s.statNum}>{r.long.drawn}×</Text><Text style={s.statLbl}>{K.statAll}</Text></View>
                    {r.long.since != null ? <View style={s.stat}><Text style={s.statNum}>{r.long.since}</Text><Text style={s.statLbl}>{K.statSince}</Text></View> : null}
                    {r.long.last ? <View style={s.stat}><Text style={s.statNum} numberOfLines={1}>{fmtShort(r.long.last.date)}</Text><Text style={s.statLbl}>{K.statLast}</Text></View> : null}
                  </View>
                  <Text style={s.line}>{r.long.drawn > 0
                    ? K.longLine.replace('{n}', String(r.long.drawn)).replace('{draws}', r.long.draws.toLocaleString('en-US')).replace('{date}', fmtDay(r.long.from))
                    : K.longNone.replace('{date}', fmtDay(r.long.from))}</Text>
                  {r.long.last ? <Text style={s.line}>{C.latest30.replace('{date}', fmtDay(r.long.last.date)).replace('{State}', streamName(r.long.last.stream)).replace('{Part}', C.partLabel[r.long.last.session]).replace('{digits}', r.long.last.digits)}</Text> : null}
                  {r.long.pairs?.length ? (
                    <View style={{ marginTop: 10 }}>
                      <Text style={s.blockLabel}>{K.sectionPairs}</Text>
                      {r.long.pairs.map(pr => (
                        <View key={pr.pair} style={s.pairRow}>
                          <Text style={s.pairKey}>{pr.pair.split('').join(' ')}</Text>
                          <Text style={s.pairText}>{pr.drawn > 0 ? `${pr.drawn.toLocaleString('en-US')}× · ${K.pairLine}` : K.pairNone}</Text>
                          {pr.last ? <Text style={s.pairDate}>{K.pairLast.replace('{date}', fmtShort(pr.last))}</Text> : null}
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <Text style={s.note}>{C.pastNote}</Text>
                </View>
              ) : null}

              {/* 2.3e: the full history is Pro's. Free sees where it goes, covered. */}
              {!res.pro ? <View style={{ marginTop: 12 }}><CoveredRow origin="check" line={PRO_COPY.where.check} /></View> : null}

              {/* The four readings, as the app draws them: name, figure, bar, and the ruled line under each. */}
              {r.readings ? (
                <View style={s.block}>
                  <Text style={s.blockLabel}>{K.sectionReadings}</Text>
                  <View style={{ gap: 10 }}>
                    {bars.map(({ k, color }) => {
                      const pct = readingPct(r.readings![k]);
                      return (
                        <View key={k}>
                          <View style={s.barHead}><Text style={s.barName}>{C.readings[k]}</Text><Text style={s.barNum}>{pct}</Text></View>
                          <View style={s.barTrack}><View style={{ height: 6, borderRadius: 3, backgroundColor: color, width: `${Math.min(100, pct)}%` as never }} /></View>
                          <Text style={s.barLine}>{C.readingLines[k]}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/number/${res.digits}/`); }} style={s.linkRow}>
                <Text style={s.link}>{C.detailSite.replace('{number}', res.digits.split('').join('-'))}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="link" onPress={go(`/patterns?n=${res.digits}`)} style={s.linkRow}><Text style={s.link}>{C.detailPattern}{res.pro ? '' : ` (${C.proTag})`}</Text></TouchableOpacity>

              {/* 2.6: after an answer the primary button saves the number; sharing is the second button. */}
              <TouchableOpacity style={s.shareBtn} onPress={() => { void save(); }} accessibilityRole="button" activeOpacity={0.85}>
                <Text style={s.shareBtnText}>{saved ?? C.sheet.save}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondBtn} onPress={share} accessibilityRole="button" activeOpacity={0.85}>
                <Text style={s.secondBtnText}>{K.share}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <Text style={s.foot}>{C.foot}</Text>
        </ScrollView>
      </View>
    </View>
  );
}

// Styles copied from the app's Signal Check sheet (HeatCheckModal makeS); the sheet fills the screen here.
const makeS = (colors: ColorTokens) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  sheet: {
    flex: 1, backgroundColor: colors.surface, width: '100%', maxWidth: 560, alignSelf: 'center',
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingHorizontal: 20, paddingTop: 8,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  sheetScroll: { flex: 1 },
  sheetScrollContent: { paddingBottom: 8 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, height: 44 },
  topBarSpacer: { width: 44, height: 44 },
  handleHitArea: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 56, height: 5, borderRadius: 2.5, backgroundColor: colors.textTertiary + 'AA' },
  closeBtn: { padding: 0 },
  closeBtnInner: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceLight,
    borderWidth: 1, borderColor: colors.borderMed, alignItems: 'center', justifyContent: 'center',
  },
  closeX: { fontSize: 16, color: colors.text, fontWeight: '800' },
  title: { fontSize: 18, fontWeight: '900', color: colors.text, marginBottom: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 12 },
  inputRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  input: {
    // minWidth 0: a browser gives a text field a wide built-in width, which pushed the row past a phone screen.
    flex: 1, minWidth: 0, height: 48, borderWidth: 1.5, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 14,
    fontSize: 22, color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 6,
    backgroundColor: colors.background, textAlign: 'center',
  },
  checkBtn: { paddingHorizontal: 20, height: 48, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  checkBtnDisabled: { opacity: 0.45 },
  // '#fff' on the saturated primary fill is correct in both modes (LIGHT-01)
  checkBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  errorText: { fontSize: 12, color: colors.error, marginBottom: 8 },
  resultCard: { backgroundColor: colors.surfaceLight, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  resultCombo: { fontSize: 36, color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 6 },
  resultComboSet: { fontSize: 10, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  scorePill: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5 },
  scorePillNum: { fontSize: 18, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold },
  scorePillLbl: { fontSize: 8, fontWeight: '700', letterSpacing: 0.5 },
  block: { marginTop: 8, backgroundColor: colors.background, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: colors.border },
  blockLabel: { fontSize: 9, fontWeight: '800', color: colors.textTertiary, letterSpacing: 1, marginBottom: 6 },
  boardLine: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, lineHeight: 18 },
  note: { fontSize: 11, color: colors.textTertiary, lineHeight: 16, marginTop: 6 },
  line: { fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 0 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  statNum: { fontSize: 14, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold },
  statLbl: { fontSize: 9, color: colors.textTertiary, fontWeight: '600', marginTop: 1, textAlign: 'center' },
  pairRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  pairKey: { fontSize: 12, fontFamily: theme.typography.fontFamily.monoBold, color: colors.text, fontWeight: '700', width: 34 },
  pairText: { flex: 1, fontSize: 11, color: colors.textSecondary },
  pairDate: { fontSize: 10, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  barName: { fontSize: 11, color: colors.textSecondary, fontWeight: '700' },
  barNum: { fontSize: 11, fontWeight: '800', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold },
  barTrack: { height: 6, backgroundColor: colors.border, borderRadius: 3 },
  barLine: { fontSize: 10, color: colors.textTertiary, lineHeight: 14, marginTop: 3 },
  linkRow: { minHeight: 44, justifyContent: 'center', marginTop: 6 },
  secondBtn: { marginTop: 8, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  secondBtnText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  link: { fontSize: 13, fontWeight: '700', color: colors.primary },
  shareBtn: {
    marginTop: 12, minHeight: 48, paddingVertical: 11, backgroundColor: colors.primary, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary,
  },
  // '#fff' on the saturated primary fill is correct in both modes (LIGHT-01)
  shareBtnText: { color: '#fff', fontWeight: '800', fontSize: 13, letterSpacing: 0.3 },
  foot: { fontSize: 11, color: colors.textTertiary, lineHeight: 16, marginTop: 14, textAlign: 'center' },
});
