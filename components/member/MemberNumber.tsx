/**
 * MKT-108 M5 restore step 4 — one board number, in the form of the app's number sheet
 * (components/PickDetailModal.tsx; operator ruling 2026-12-14: the web build looks and works
 * as the app). Frame, hero, tab bar (INTEL / PAIRS / ACTION) and styles are copied from it.
 * It is a full screen at its own address (/number?date=…&board=…&n=…), so a number can be
 * opened from Home, Slates and Boards alike; the tab bar is hidden under it as in the app.
 *
 * It shows ONLY a number on a board the server served this member. It differs from the app
 * sheet in the ruled ways:
 *  1. every read goes through the member_* functions (lib/memberData.ts);
 *  2. no pay figure and no entry price (held: the app's figures are not checked per state);
 *  3. no heat word, no "best" order, no likelihood wording: the score is a figure;
 *  4. the per-pair figures and the lines about them are left out until the server function
 *     for them is approved (restore plan, function B); the PAIRS tab names the three pairs only.
 */
import { TripleMark } from '@/components/TripleMark';
import { TripleArt } from '@/components/member/TripleArt';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { triplesOf, type Triple } from '@/lib/memberTriple';
import { useStampPress } from '@/components/member/Brand';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import BookMarked from 'lucide-react-native/dist/esm/icons/book-marked';
import Clock from 'lucide-react-native/dist/esm/icons/clock';
import Link2 from 'lucide-react-native/dist/esm/icons/link-2';
import Share2 from 'lucide-react-native/dist/esm/icons/share-2';
import Target from 'lucide-react-native/dist/esm/icons/target';
import Zap from 'lucide-react-native/dist/esm/icons/zap';
import { appPath } from '@/lib/memberSource';
import { theme } from '@/constants/theme';
import { useTheme, heatColor } from '@/lib/theme';
import { EnergyArc, SignalPill, makeD, type DTokens } from '@/components/pickVisuals';
import { formatHitContext } from '@/lib/hitToPickItem';
import { shareTextSafe } from '@/lib/shareText';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { tagged } from '@/components/member/Match';
import { useBoardTimes } from '@/components/member/boardTimes';
import { MATCH_WORDS, matchLook, postedClock } from '@/lib/memberMatch';
import { LoadFailed, go, streamName, useMemberLoad } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { addDays, boardState, fmtDay, fmtShort, getBoards, getMatches, parseNumberAsk, signalCheck, sortMatches, type MatchRow, type SignalCheck } from '@/lib/memberData';
import { setOf, shapeOf, toPickItem } from '@/lib/memberBoardView';
import { addNumbers, loadList, saveList } from '@/lib/myNumbers';
import { countEvent } from '@/lib/memberCount';
import { CoveredRow, PRO_COPY } from '@/components/member/ProCovered';
import { PlayedButton } from '@/components/member/PlaySheet';
import { TrackButton } from '@/components/member/Tracked';

const S = C.sheet;
type Tab = 'intel' | 'pairs' | 'action';
const TABS: { key: Tab; Icon: typeof Zap }[] = [{ key: 'intel', Icon: Zap }, { key: 'pairs', Icon: Link2 }, { key: 'action', Icon: Target }];
const close = () => { if (router.canGoBack()) router.back(); else router.replace(appPath('/slates') as never); };

/** Matches of one set on our boards, by state: how many, how many in exact order, newest date. One per (day, state). */
function trailOf(rows: readonly MatchRow[], set: string) {
  const seen = new Map<string, { state: string; exact: boolean; date: string }>();
  for (const r of rows) {
    if (setOf(r.posted_order) !== set) continue;
    const k = `${r.slate_date}|${r.jurisdiction}`;
    seen.set(k, { state: r.jurisdiction, exact: (seen.get(k)?.exact ?? false) || r.match_type === 'straight', date: r.slate_date });
  }
  const by = new Map<string, { state: string; count: number; exact: number; latest: string }>();
  for (const v of seen.values()) {
    const cur = by.get(v.state) ?? { state: v.state, count: 0, exact: 0, latest: '' };
    cur.count += 1; if (v.exact) cur.exact += 1; if (v.date > cur.latest) cur.latest = v.date;
    by.set(v.state, cur);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest));
}

export default function MemberNumber() {
  const { colors } = useTheme();
  const stampPress = useStampPress();
  const D = useMemo(() => makeD(colors), [colors]);
  const s = useMemo(() => makeS(D), [D]);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const q = useLocalSearchParams<{ date?: string; board?: string; n?: string }>();
  const ask = parseNumberAsk(q);
  const [tab, setTab] = useState<Tab>('intel');
  const [msg, setMsg] = useState('');

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const none = { triple: null as Triple | null, pick: null, day: [] as MatchRow[], month: [] as MatchRow[], graded: false, drawn: null as SignalCheck | null };
    if (!ask || ask.date > a.today_et || ask.date < a.history_from) return none;
    const boards = await getBoards(ses, ask.date, ask.date);
    const st = boardState(ask.scope, ask.date, boards, a.pro, Date.now());
    const pick = st.kind === 'open' ? st.picks.find(p => p.rank === ask.rank) ?? null : null;
    if (!pick) return none;
    const from = addDays(a.today_et, -29) < a.history_from ? a.history_from : addDays(a.today_et, -29);
    const [dayRows, month, drawn] = await Promise.all([
      getMatches(ses, ask.date, ask.date),
      getMatches(ses, from, a.today_et),
      signalCheck(ses, pick.posted_order).catch(() => null), // the 30-day draw count: left out if it cannot be read
    ]);
    const day = sortMatches(dayRows).filter(x => x.scope === ask.scope && x.rank === ask.rank);
    return { triple: triplesOf(ask.date, boards).find(t => t.digits === pick.posted_order) ?? null, pick, day, month, graded: ask.date < a.today_et || day.length > 0, drawn };
  }, [q.date, q.board, q.n]);

  const times = useBoardTimes();
  const row = state?.data.pick ?? null;
  const pick = useMemo(() => (row && state ? toPickItem(row, state.data.day, null) : null), [row, state]);
  const trail = useMemo(() => (row && state ? trailOf(state.data.month, setOf(row.posted_order)) : []), [row, state]);

  if (!state || !row || !pick || !ask) {
    return (
      <View style={[s.sheet, { paddingTop: insets.top || 14 }]}>
        <View style={s.header}>
          <TouchableOpacity onPress={close} style={s.closeBtn} accessibilityRole="button" accessibilityLabel={S.close}><View style={s.closeBtnInner}><Text style={s.closeX}>✕</Text></View></TouchableOpacity>
          <View style={s.headerCenter}><Text style={s.headerTitle}>ZK6</Text></View>
          <View style={{ width: 52 }} />
        </View>
        <View style={{ padding: 16 }}>
          {!state ? (failed ? <LoadFailed retry={() => { void reload(); }} /> : null) : (
            <>
              <Text style={{ fontSize: 14, color: D.textSub, marginTop: 8 }}>{C.detailMissing}</Text>
              <TouchableOpacity accessibilityRole="link" onPress={go('/slates')} style={[s.actionBtn, { marginTop: 16, backgroundColor: D.glass, borderColor: D.glassBorder }]}><Text style={[s.actionBtnText, { color: D.textSub }]}>{C.detailBack}</Text></TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  }

  const digits = row.posted_order;
  const place = C.posted[row.rank - 1] ?? String(row.rank);
  const tone = heatColor(pick.energy, colors); // a colour on the app's own scale; no word goes with it
  const shape = shapeOf(digits);
  const pairFigures = state.data.drawn?.long?.pairs ?? null;
  const figure = (pair: string): string | null => {
    const f = pairFigures?.find(x => x.pair === pair.split('').sort().join(''));
    return !f ? null : f.drawn > 0 ? `${f.drawn.toLocaleString('en-US')}× ${C.check.pairLine}${f.last ? ` · ${C.check.pairLast.replace('{date}', fmtShort(f.last))}` : ''}` : C.check.pairNone;
  };
  const pairs = [[digits[0] + digits[1], S.pairRole.front], [digits[1] + digits[2], S.pairRole.back], [digits[0] + digits[2], S.pairRole.split]] as const;
  const readings = [[C.readings.box, pick.signals.BOX, D.cyan, C.readingLines.box], [C.readings.pburst, pick.signals.PBURST, D.rose, C.readingLines.pburst],
    [C.readings.co, pick.signals.CO, D.purple, C.readingLines.co], [C.readings.dgc, pick.signals.DGC ?? 0, D.gold, C.readingLines.dgc]] as const;
  const timed = postedClock(row, times) !== null;   // no set time on a board that came after a draw it covers
  const postedAt = new Date(row.board_set_at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  const totals = { n: trail.reduce((a, x) => a + x.count, 0), e: trail.reduce((a, x) => a + x.exact, 0) };
  const drawn = state.data.drawn;
  const note = (text: string) => { setMsg(text); setTimeout(() => setMsg(''), 2500); };

  const share = async () => {
    const lines = [
      S.shareHead,
      `  ${digits[0]} · ${digits[1]} · ${digits[2]}`,
      `  ${C.board[row.scope]} · ${fmtDay(row.slate_date)} · ${place}`,
      '',
      `  ${C.scoreLabel.padEnd(16)}${pick.energy}/100`,
      ...readings.map(([name, v]) => `  ${name.padEnd(16)}${Math.round(v * 100)}`),
      '',
      C.foot,
      S.shareTags,
    ].join('\n');
    if ((await shareTextSafe(lines)) === 'copied') note(S.copied);
  };
  const save = async () => {
    const ses = await getSession(); if (!ses) return;
    const r = addNumbers(await loadList(ses.user_id), [digits], state.access.today_et);
    try { if (r.added > 0) { await saveList(ses.user_id, r.list); void countEvent('number_saved'); } note(r.added > 0 ? S.saved : S.have); } catch { note(C.saveFailed); }
  };

  const intel = (
    <View style={s.pad}>
      <View style={s.confBand}>
        <Text style={s.confLabel}>{S.scoreBand}</Text>
        <View style={s.confTrack}><View style={[s.confFill, { width: `${pick.energy}%` as any }]} /></View>
        <Text style={[s.confScore, { color: D.cyan }]}>{pick.energy}</Text>
      </View>
      <Text style={s.note}>{C.scoreNote}</Text>

      <Text style={[s.sectionTitle, { marginTop: 14 }]}>{S.readings}</Text>
      {[0, 2].map(i => (
        <View key={i} style={[s.signalRow, i > 0 && { marginTop: 6 }]}>
          {readings.slice(i, i + 2).map(([name, v, c]) => <SignalPill key={name} label={name.toUpperCase()} value={v} color={c} />)}
        </View>
      ))}
      <View style={[s.card, { marginTop: 8 }]}>
        {readings.map(([name, , c, line]) => (
          <Text key={name} style={s.readLine}><Text style={{ color: c, fontWeight: '800' }}>{name}. </Text>{line}</Text>
        ))}
      </View>

      {drawn && typeof drawn.drawn_30 === 'number' ? (
        <>
          <Text style={[s.sectionTitle, { marginTop: 14 }]}>{S.drawn}</Text>
          <View style={s.card}>
            <Text style={s.cardText}>{drawn.drawn_30 > 0 ? C.drawn30.replace('{n}', String(drawn.drawn_30)) : C.none30}</Text>
            {drawn.latest ? <Text style={[s.cardText, { marginTop: 4 }]}>{C.latest30.replace('{date}', fmtDay(drawn.latest.date)).replace('{State}', streamName(drawn.latest.stream)).replace('{Part}', C.partLabel[drawn.latest.session]).replace('{digits}', drawn.latest.digits)}</Text> : null}
            <Text style={s.trailMeta}>{C.pastNote}</Text>
          </View>
        </>
      ) : null}

      <Text style={[s.sectionTitle, { marginTop: 14 }]}>{S.trail}</Text>
      <View style={s.card}>
        {trail.length === 0 ? <Text style={s.trailEmpty}>{S.trailNone}</Text> : (
          <>
            <View style={s.trailPills}>
              {trail.slice(0, 6).map(t => (
                <View key={t.state} style={[s.trailPill, t.exact > 0 && { borderColor: D.cyan + '55', backgroundColor: D.cyan + '12' }]}>
                  <Text style={s.trailState}>{t.state}</Text>
                  <Text style={[s.trailCount, t.exact > 0 && { color: D.cyan }]}>{t.count}×{t.exact > 0 ? ' ✓' : ''}</Text>
                </View>
              ))}
            </View>
            <Text style={s.trailMeta}>
              {totals.n === 1 && trail.length === 1 ? S.trailMetaOne : S.trailMeta.replace('{n}', String(totals.n)).replace('{k}', String(trail.length))}
              {totals.e > 0 ? ` · ${S.trailExact.replace('{e}', String(totals.e))}` : ''}
            </Text>
          </>
        )}
      </View>

      <Text style={[s.sectionTitle, { marginTop: 14 }]}>{S.thatDay}</Text>
      <View style={s.card}>
        {state.data.day.length > 0 ? state.data.day.map((x, i) => (
          <Text key={i} style={s.cardText}>{C.detailMatchLine.replace('{State}', streamName(x.jurisdiction)).replace('{Part}', C.partLabel[x.session]).replace('{digits}', x.result_digits).replace('{how}', C.how[x.match_type])}</Text>
        )) : <Text style={s.trailEmpty}>{state.data.graded ? C.detailNoMatch : C.detailNotGraded}</Text>}
      </View>
    </View>
  );

  const pairsTab = (
    <View style={s.pad}>
      <Text style={s.sectionTitle}>{S.pairsTitle}</Text>
      <Text style={s.subtitle}>{S.pairsSub}</Text>
      <View style={[s.card, { paddingTop: 0, paddingBottom: 0 }]}>
        {pairs.map(([pair, role], i) => (
          <View key={role} style={[s.pairRow, i === pairs.length - 1 && { borderBottomWidth: 0 }]}>
            <Text style={s.rowPair}>{pair}</Text>
            <Text style={s.rowRole}>{role}</Text>
            {/* Pro: the figure for this digit pair, from the full record (function D, served to Pro only). */}
            {figure(pair) ? <Text style={s.rowFigure}>{figure(pair)}</Text> : null}
          </View>
        ))}
      </View>
      <View style={s.drawnRow}>
        <Text style={s.drawnLabel}>{S.board}</Text>
        <Text style={[s.drawnVal, { color: D.gold }]}>{C.boardName[row.scope].toUpperCase()}</Text>
      </View>
      {/* 1.3 / 2.3b: Free sees the three pairs, then where the figures go, covered. No unfinished-work line is shown. */}
      {!state.access.pro ? <View style={{ marginTop: 12 }}><CoveredRow origin="pairs" line={PRO_COPY.where.pairs} /></View> : null}
    </View>
  );

  const action = (
    <View style={s.pad}>
      <View style={s.betRow}>
        <View style={[s.betCard, { borderColor: D.cyan + '66' }]}>
          <Text style={[s.betType, { color: D.cyan }]}>{S.straight}</Text>
          <Text style={[s.betCombo, { color: D.cyan, fontSize: 22, letterSpacing: 3 }]}>{digits}</Text>
          <Text style={s.betNote}>{S.straightNote}</Text>
          <View style={[s.betBadge, { backgroundColor: D.cyan + '18', borderColor: D.cyan + '44' }]}><Text style={[s.betBadgeText, { color: D.cyan }]}>{S.asPosted}</Text></View>
        </View>
        <View style={[s.betCard, { borderColor: D.gold + '66' }]}>
          <Text style={[s.betType, { color: D.gold }]}>{S.box}</Text>
          <Text style={[s.betCombo, { color: D.gold, fontSize: 18, letterSpacing: 1 }]}>{pick.comboSet}</Text>
          <Text style={s.betNote}>{S.boxNote[shape]}</Text>
          <View style={[s.betBadge, { backgroundColor: D.gold + '18', borderColor: D.gold + '44' }]}><Text style={[s.betBadgeText, { color: D.gold }]}>{shape.toUpperCase()}</Text></View>
        </View>
      </View>
      <View style={s.actionStack}>
        <TouchableOpacity accessibilityRole="button" style={[s.actionBtn, { backgroundColor: D.gold + '18', borderColor: D.gold + '88' }]} onPress={() => { void save(); }}>
          <BookMarked size={17} color={D.gold} /><Text style={[s.actionBtnText, { color: D.gold }]}>{S.save}</Text>
        </TouchableOpacity>
        <PlayedButton digits={digits} source="signal" style={[s.actionBtn, { backgroundColor: colors.success + '18', borderColor: colors.success + '88' }]} textStyle={[s.actionBtnText, { color: colors.success }]} />
        <TrackButton digits={digits} color={colors.cyan} style={[s.actionBtn, { backgroundColor: colors.cyan + '18', borderColor: colors.cyan + '88' }]} textStyle={[s.actionBtnText, { color: colors.cyan }]} />
        <TouchableOpacity accessibilityRole="button" style={[s.actionBtn, { backgroundColor: D.purple + '18', borderColor: D.purple + '88' }]} onPress={go('/check')}>
          <Zap size={17} color={D.purple} /><Text style={[s.actionBtnText, { color: D.purple }]}>{S.check}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={[s.actionBtn, { backgroundColor: D.glass, borderColor: D.glassBorder }]} onPress={() => { void share(); }}>
          <Share2 size={17} color={D.textSub} /><Text style={[s.actionBtnText, { color: D.textSub }]}>{S.share}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="link" style={[s.actionBtn, { backgroundColor: D.glass, borderColor: D.glassBorder }]} onPress={go(`/draws?n=${digits}`)}>
          <Text style={[s.actionBtnText, { color: D.textSub }]}>{C.detailSite.replace('{number}', digits.split('').join('-'))}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="link" style={[s.actionBtn, { backgroundColor: D.glass, borderColor: D.glassBorder }]} onPress={go(`/patterns?n=${digits}`)}>
          <Text style={[s.actionBtnText, { color: D.textSub }]}>{C.detailPattern}{state.access.pro ? '' : ` (${C.proTag})`}</Text>
        </TouchableOpacity>
      </View>
      <Text style={[s.footnote, { marginTop: 14 }]}>{C.foot}</Text>
    </View>
  );

  return (
    <View style={s.sheet}>
      <View style={[s.topArea, { paddingTop: insets.top || 14 }]}><View style={s.dragHandle} /></View>
      <Svg width={width} height={3} style={{ display: 'flex' }}>
        <Defs>
          <SvgGradient id="gline" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={D.purple} stopOpacity={0.7} /><Stop offset="40%" stopColor={D.cyan} stopOpacity={1} />
            <Stop offset="70%" stopColor={D.cyan} stopOpacity={1} /><Stop offset="100%" stopColor={D.rose} stopOpacity={0.7} />
          </SvgGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={3} fill="url(#gline)" />
      </Svg>

      <View style={s.header}>
        <TouchableOpacity onPress={close} style={s.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel={S.close}>
          <View style={s.closeBtnInner}><Text style={s.closeX}>✕</Text></View>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <View style={s.rankBadge}><Text style={s.rankText}>{row.rank}</Text></View>
          <Text accessibilityRole="header" style={s.headerTitle}>{S.title.replace('{place}', place)}</Text>
        </View>
        <TouchableOpacity onPress={() => { void share(); }} style={s.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel={S.share}>
          <View style={s.closeBtnInner}><Share2 size={16} color={D.text} /></View>
        </TouchableOpacity>
      </View>

      {/* 1.1: the match stamp sits on its own row, above the number: it never covers a digit, a label or a control. */}
      {pick.hitType ? (() => {
          const c = matchLook(pick.hitType, D).fill, ink = matchLook(pick.hitType, D).ink;
          const context = formatHitContext(pick);
          return (
            <View pointerEvents="none" style={s.hitStampWrap} {...stampPress}>
              <View {...tagged(pick.hitType)} style={[s.hitStamp, { borderColor: c, backgroundColor: c, shadowColor: c }]}>
                <Text style={[s.hitStampText, { color: ink, textShadowColor: 'transparent' }]} numberOfLines={1}>{MATCH_WORDS[pick.hitType].stamp}</Text>
                {pick.hitResult ? <Text style={[s.hitStampSub, { color: ink }]} numberOfLines={1}>{pick.hitResult}</Text> : null}
                {context ? <Text style={[s.hitStampSub, { color: ink, fontSize: 9 }]} numberOfLines={1}>{context}</Text> : null}
              </View>
            </View>
          );
      })() : null}
      <View style={s.hero}>
        <View style={s.heroLeft}><EnergyArc value={pick.energy} size={80} /></View>
        <View style={s.heroCenter}>
          <Text style={s.heroLabel}>{S.posted.replace('{place}', place)}</Text>
          <Text accessibilityLabel={digits.split('').join(' ')} style={[s.heroDigits, { color: tone }]} numberOfLines={1}>{digits[0]} · {digits[1]} · {digits[2]}</Text>
          <View style={s.posRow}>
            {digits.split('').map((d, i) => (
              <View key={i} style={[s.posBox, i === 0 && { borderColor: tone + '88', backgroundColor: tone + '14' }]}>
                <Text style={[s.posDigit, i === 0 && { color: tone }]}>{d}</Text>
                <Text style={s.posLabel}>P{i + 1}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={s.heroRight}>
          <View style={s.boxBadge}>
            <Text style={s.boxBadgeLabel}>{S.anyOrder}</Text>
            <Text style={s.boxBadgeCombo}>{pick.comboSet}</Text>
          </View>
          <Text style={s.heroMeta}>{C.boardName[row.scope].toUpperCase()}</Text>
        </View>
      </View>

      {state.data.triple ? (
        <View style={{ margin: 12, marginBottom: 4, borderRadius: 14, borderWidth: 1.5, borderColor: colors.orange, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><TripleMark size={17} color={colors.orange} /><Text accessibilityRole="header" style={{ flex: 1, fontSize: 13, fontWeight: '900', letterSpacing: 1.3, color: colors.orange }}>{TRIPLE_COPY.title}</Text></View>
          <Text style={{ fontSize: 13, color: D.textSub }}>{TRIPLE_COPY.number}</Text>
          <TripleArt t={state.data.triple} />
        </View>
      ) : null}
      {timed ? <View style={s.tsStrip}>
        <Clock size={11} color={D.textDim} />
        <Text style={s.tsLabel}>{S.postedAt}</Text>
        <Text style={s.tsValue}>{postedAt} ET</Text>
      </View> : null}

      <View style={s.bar}>
        {TABS.map(t => (
          <TouchableOpacity key={t.key} style={[s.tab, tab === t.key && s.tabActive]} onPress={() => setTab(t.key)} activeOpacity={0.7} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
            <t.Icon size={13} color={tab === t.key ? D.cyan : D.textDim} />
            <Text style={[s.tabLabel, tab === t.key && s.tabLabelActive]}>{S.tabs[t.key]}</Text>
            {tab === t.key && <View style={s.indicator} />}
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: (insets.bottom || 0) + 24 }} showsVerticalScrollIndicator={false}>
        {tab === 'intel' ? intel : tab === 'pairs' ? pairsTab : action}
        {msg ? <Text accessibilityRole="alert" style={s.savedMsg}>{msg}</Text> : null}
      </ScrollView>
    </View>
  );
}

// Copied from components/PickDetailModal.tsx (the app's sheet styles).
const makeS = (D: DTokens) => StyleSheet.create({
  sheet: { flex: 1, backgroundColor: D.bg },
  topArea: { backgroundColor: D.bg, alignItems: 'center', paddingBottom: 8 },
  dragHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: D.borderMed },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: D.glassBorder },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rankBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: D.gold + '22', borderWidth: 1, borderColor: D.gold + '55', alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 10, fontWeight: '900', color: D.gold },
  headerTitle: { fontSize: 14, fontWeight: '900', color: D.text, letterSpacing: 0.5 },
  closeBtn: { padding: 4 },
  closeBtnInner: { width: 44, height: 44, borderRadius: 22, backgroundColor: D.text + theme.alpha.soft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: D.borderMed },
  closeX: { fontSize: 15, color: D.text, fontWeight: '800' },

  hero: { position: 'relative', flexDirection: 'row', alignItems: 'center', backgroundColor: D.surface, borderBottomWidth: 1, borderBottomColor: D.glassBorder, paddingHorizontal: 16, paddingVertical: 14, gap: 10, overflow: 'hidden' },
  hitStampWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 12, paddingBottom: 2 },
  hitStamp: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 6, borderWidth: 2, transform: [{ rotate: '-3deg' }], shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.85, shadowRadius: 10, elevation: 6, alignItems: 'center' },
  hitStampText: { fontSize: 16, fontWeight: '900', fontFamily: D.monoBold, letterSpacing: 1.3, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 },
  hitStampSub: { fontSize: 10, fontWeight: '900', fontFamily: D.monoBold, letterSpacing: 0.8, marginTop: 1 },
  heroLeft: { alignItems: 'center', gap: 5 },
  heroCenter: { flex: 1, alignItems: 'center', gap: 5 },
  heroLabel: { fontSize: 9, fontWeight: '900', color: D.cyan, letterSpacing: 2 },
  heroDigits: { fontSize: 22, fontWeight: '900', fontFamily: D.monoBold, letterSpacing: 1, lineHeight: 26 },
  posRow: { flexDirection: 'row', gap: 5 },
  posBox: { width: 28, height: 34, borderRadius: 7, borderWidth: 1.5, borderColor: D.glassBorder, alignItems: 'center', justifyContent: 'center', backgroundColor: D.text + theme.alpha.faint },
  posDigit: { fontSize: 13, fontWeight: '900', color: D.textDim, fontFamily: D.monoBold },
  posLabel: { fontSize: 9, color: D.textDim },
  heroRight: { alignItems: 'center', gap: 5 },
  boxBadge: { backgroundColor: D.gold + '18', borderRadius: 9, borderWidth: 1, borderColor: D.gold + '44', paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  boxBadgeLabel: { fontSize: 9, fontWeight: '900', color: D.gold, letterSpacing: 1.5 },
  boxBadgeCombo: { fontSize: 17, fontWeight: '900', color: D.text, fontFamily: D.monoBold, letterSpacing: 2 },
  heroMeta: { fontSize: 9, color: D.textDim, fontWeight: '700', letterSpacing: 1 },

  tsStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: D.surface, borderBottomWidth: 1, borderBottomColor: D.glassBorder },
  tsLabel: { fontSize: 10, color: D.textDim, fontWeight: '700', letterSpacing: 1 },
  tsValue: { flex: 1, fontSize: 11, color: D.textSub, fontFamily: D.mono, textAlign: 'right' },

  bar: { flexDirection: 'row', backgroundColor: D.surface, borderBottomWidth: 1, borderBottomColor: D.glassBorder },
  tab: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13, position: 'relative' },
  tabActive: { backgroundColor: D.cyan + theme.alpha.faint },
  tabLabel: { fontSize: 10, fontWeight: '700', color: D.textDim, letterSpacing: 1.5 },
  tabLabelActive: { color: D.cyan },
  indicator: { position: 'absolute', bottom: 0, left: 20, right: 20, height: 2, backgroundColor: D.cyan, borderRadius: 1 },

  pad: { padding: 16 },
  sectionTitle: { fontSize: 10, fontWeight: '900', color: D.cyan, letterSpacing: 2, marginBottom: 8 },
  subtitle: { fontSize: 10, color: D.textDim, marginTop: -4, marginBottom: 10, lineHeight: 14 },
  footnote: { fontSize: 10, color: D.textDim, marginTop: 12, lineHeight: 14, textAlign: 'center' },
  note: { fontSize: 11, color: D.textDim, lineHeight: 16 },
  confBand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, backgroundColor: D.glass, borderRadius: 10, borderWidth: 1, borderColor: D.glassBorder, paddingHorizontal: 12, paddingVertical: 10 },
  confLabel: { fontSize: 9, fontWeight: '900', color: D.textDim, letterSpacing: 1.2, width: 108 },
  confTrack: { flex: 1, height: 4, backgroundColor: D.text + theme.alpha.faint, borderRadius: 2, overflow: 'hidden' },
  confFill: { height: 4, borderRadius: 2, backgroundColor: D.cyan },
  confScore: { fontSize: 13, fontWeight: '900', fontFamily: D.monoBold, width: 36, textAlign: 'right' },
  signalRow: { flexDirection: 'row', gap: 6 },
  card: { backgroundColor: D.glass, borderRadius: 12, borderWidth: 1, borderColor: D.glassBorder, padding: 12, gap: 6 },
  cardText: { fontSize: 12, color: D.textSub, lineHeight: 18 },
  readLine: { fontSize: 11, color: D.textSub, lineHeight: 16 },
  trailPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  trailPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: D.surface, borderWidth: 1, borderColor: D.glassBorder },
  trailState: { fontSize: 11, fontWeight: '900', color: D.text, fontFamily: D.monoBold, letterSpacing: 0.5 },
  trailCount: { fontSize: 10, fontWeight: '800', color: D.textSub, fontFamily: D.mono },
  trailMeta: { fontSize: 10, color: D.textDim, marginTop: 2 },
  trailEmpty: { fontSize: 11, color: D.textDim, fontStyle: 'italic', textAlign: 'center', paddingVertical: 6 },

  pairRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: D.glassBorder, gap: 10 },
  rowPair: { fontSize: 16, fontWeight: '900', color: D.text, fontFamily: D.monoBold, letterSpacing: 2, width: 64 },
  rowRole: { fontSize: 10, color: D.textDim, letterSpacing: 0.5, width: 34 },
  rowFigure: { flex: 1, fontSize: 12, color: D.textSub, textAlign: 'right' },
  drawnRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 10, backgroundColor: D.surface, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: D.glassBorder },
  drawnLabel: { fontSize: 10, color: D.textDim },
  drawnVal: { fontSize: 14, fontWeight: '900', fontFamily: D.monoBold },

  betRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  betCard: { flex: 1, backgroundColor: D.glass, borderRadius: 14, borderWidth: 1.5, padding: 14, gap: 3, alignItems: 'center' },
  betType: { fontSize: 10, fontWeight: '900', letterSpacing: 2.5 },
  betCombo: { fontSize: 28, fontWeight: '900', fontFamily: D.monoBold, marginVertical: 4 },
  betNote: { fontSize: 10, color: D.textDim },
  betBadge: { marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7, borderWidth: 1 },
  betBadgeText: { fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  actionStack: { gap: 8 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 13, paddingVertical: 14, paddingHorizontal: 16 },
  actionBtnText: { fontSize: 14, fontWeight: '800' },
  savedMsg: { textAlign: 'center', color: D.cyan, fontSize: 12, fontWeight: '700', marginTop: 4, marginBottom: 10 },
});
