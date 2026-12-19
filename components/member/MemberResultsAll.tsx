/**
 * M5-R, R5 (Ledger 2026-12-15 7:39 PM) — "Pick 3 Results: All States": one day, every stream, one table.
 * Lottery | Midday | Evening for every row; a stream that holds two draws in a part stacks them under the part's
 * draw names (a stored result does not say which of the two it was). Describe, never rank.
 * Reads: member_access, member_results (the day), member_matches (the day), member_boards (the day), the member's state.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import Check from 'lucide-react-native/dist/esm/icons/check';
import SlidersHorizontal from 'lucide-react-native/dist/esm/icons/sliders-horizontal';
import { VideoCard } from '@/components/member/Social';
import { useTheme } from '@/lib/theme';
import { RESULTS_COPY as R } from '@/constants/memberResultsCopy';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { LoadFailed, useMemberLoad } from '@/components/member/parts';
import { BoltLoader } from '@/components/member/Brand';
import { ClosedBoard, useBoardClock } from '@/components/member/Opening';
import { CoveredRow, PRO_COPY } from '@/components/member/ProCovered';
import { MatchCard, MatchLegend, MatchMark, MatchStrip, tagged } from '@/components/member/Match';
import { bestOf, coveredFinds, matchLook, stripOrder } from '@/lib/memberMatch';
import { TripleDayLine, TripleDot, TripleLegend, useTriplePast } from '@/components/member/TripleDay';
import { triplePast } from '@/lib/memberTriple';
import { Foot, MONO, MonthGrid, Num, SortSwitch, TraceBar, to, usePrefs, useTrace } from '@/components/member/ResultsParts';
import { getUsedStates } from '@/lib/myStates';
import { addDays, boardState, clampDate, fmtDay, getBoards, getMatches, getResults, numberPath, waitingLine, type BoardRow, type MatchRow, type Scope } from '@/lib/memberData';
import {
  allStatesTable, chipCounts, digitsKey, fitsChip, longDate, matchOf, matchedCount, monthEnd, monthLabel, monthOf, monthStart, multiKeys, nextMonth, onlyMatched, openFrom, prevMonth, progress, shown, traceCount, type Chip,
} from '@/lib/memberResultsView';
import { appWords } from '@/lib/memberSource';
import { STREAMS } from '@/site/streams';

const SCOPE_ORDER: Scope[] = ['allday', 'midday', 'evening'];

export default function MemberResultsAll() {
  const { colors, scheme } = useTheme();
  const [matchedOnly, setMatchedOnly] = useState(false);
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  // The chosen day lives in the address, so Back from a state page returns to the same day.
  const setSel = (day: string) => router.setParams({ date: day });
  const [chips, setChips] = useState<Chip[]>([]);
  const [scope, setScope] = useState<Scope>('allday');
  const [picking, setPicking] = useState<string | null>(null);   // the month open in the date control
  const [clusters, setClusters] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const active = chips.length + (matchedOnly ? 1 : 0);
  const { trace, tap, clear } = useTrace();
  const { prefs, set } = usePrefs();
  const touch = useRef<number | null>(null);

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const floor = openFrom(a.pro, a.today_et, a.history_from);
    let date = clampDate(asked, floor, a.today_et);
    let rows = await getResults(ses, date, date);
    // Before today's first draw is in, open on yesterday (as the screen this replaces did).
    if (!asked && rows.length === 0 && date === a.today_et && addDays(date, -1) >= floor) { date = addDays(date, -1); rows = await getResults(ses, date, date); }
    const [matches, boards, mine] = await Promise.all([getMatches(ses, date, date).catch(() => [] as MatchRow[]), getBoards(ses, date, date).catch(() => [] as BoardRow[]), getUsedStates(ses).catch(() => [] as string[])]);
    return { date, floor, rows, matches: stripOrder(matches), boards, mine };
  }, [asked]);
  const d = state?.data; const a = state?.access;

  const triples = useMemo(() => (d && a ? triplePast(a.today_et, d.boards).get(d.date) : undefined), [d, a]);
  // The date control's month: read only while it is open, inside the days this member may open.
  const monthFrom = picking && d ? (monthStart(picking) < d.floor ? d.floor : monthStart(picking)) : null;
  const monthTo = picking && a ? (monthEnd(picking) > a.today_et ? a.today_et : monthEnd(picking)) : null;
  const marked = useTriplePast(monthFrom, monthTo, a?.today_et ?? null);
  const table = useMemo(() => (d ? allStatesTable(d.rows, { us: prefs.us, canada: prefs.canada, mine: d.mine }) : []), [d, prefs.us, prefs.canada]);
  const multi = useMemo(() => multiKeys(d?.rows ?? []), [d]);
  const counts = useMemo(() => chipCounts(d?.rows ?? []), [d]);
  const prog = useMemo(() => progress(table), [table]);
  const now = state?.at ?? 0;
  useBoardClock(state ? !!state.access.pro : null, now, reload);   // OPEN-TIMES-1
  const scroll = useRef<ScrollView>(null), tableY = useRef(0);
  const short = prog.n < prog.m, live = !!d && !!a && d.date === a.today_et && short;
  const chip = (!short ? R.allIn : live ? R.live : R.short).replace('{n}', String(prog.n)).replace('{m}', String(prog.m));
  // While today's draws are still coming in: look again when the member comes back to the page. No timer on this screen.
  useEffect(() => {
    if (!live || typeof document === 'undefined') return;
    const back = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [live, reload]);
  const boardStates = d && a ? SCOPE_ORDER.map(sc => [sc, boardState(sc, d.date, d.boards, a.pro, now)] as const) : [];
  const strip = boardStates.find(([sc]) => sc === scope)?.[1];
  const anyBoard = boardStates.some(([, st]) => st.kind !== 'none');
  // M5-R2 3a: a drawn number is coloured when ANY of the day's three boards holds it, whichever board the strip above shows.
  const matchFor = (code: string, part: 'midday' | 'evening', digits: string) => matchOf(d!.matches, code, d!.date, part, digits);
  const nMatched = useMemo(() => matchedCount(d?.rows ?? [], d?.matches ?? []), [d]);
  const tableRows = d && matchedOnly ? onlyMatched(table, d.matches, d.date) : table;
  const move = (n: number) => { if (!d || !a) return; const next = addDays(d.date, n); if (next >= d.floor && next <= a.today_et) setSel(next); };
  const rowH = prefs.compact ? 32 : 44;
  // A day still in progress has not had "no match": its draws are not all in.
  const none = d && a && d.date === a.today_et && prog.n < prog.m ? R.matchesWait : R.matchesNone;

  const check = (label: string, on: boolean, flip: () => void) => (
    <TouchableOpacity key={label} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={flip} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 16 }}>
      <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: on ? colors.cyan : colors.textTertiary, backgroundColor: on ? colors.cyan + '22' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={14} color={colors.cyan} strokeWidth={3} /> : null}</View>
      <Text style={{ fontSize: 13, color: colors.text }}>{label}</Text>
    </TouchableOpacity>
  );
  const cell = (r: (typeof table)[number], part: 'midday' | 'evening') => {
    const c = r.cells[part];
    return (
      <View style={{ flex: 1, minHeight: rowH, alignItems: 'center', justifyContent: 'center', backgroundColor: c.has ? 'transparent' : colors.bgElevated }}>
        {c.label && c.numbers.length ? <Text style={{ fontSize: 9, color: colors.textTertiary }}>{c.label}</Text> : null}
        {c.numbers.map((n, i) => <Num key={i} digits={n} size={prefs.compact ? 14 : 16} h={prefs.compact ? 32 : 44} sorted={prefs.sorted} dashes={prefs.dashes} trace={trace} match={matchFor(r.stream.code, part, n)} tint={fitsChip(n, chips, multi)} onTap={tap} />)}
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      {d && a ? (
        <ScrollView ref={scroll} stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 130 }}>
          <View style={{ width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 10, gap: 10 }}>
            <Text accessibilityRole="header" style={{ fontSize: 22, lineHeight: 28, fontWeight: '900', color: colors.text }}>{appWords(R.allH, R.phone.allH)}</Text>
            {/* WEBAPP-UI-3 item 2: how many of the day's draws are in, on the row of "By state". A tap goes down to the draws. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              {prog.m > 0 ? (
                <TouchableOpacity testID="live-chip" accessibilityRole="button" accessibilityLabel={`${chip}. ${R.liveHint}`} onPress={() => scroll.current?.scrollTo({ y: tableY.current, animated: true })}
                  style={{ minHeight: 44, flexShrink: 1, justifyContent: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: live ? colors.success + '99' : colors.border, backgroundColor: live ? colors.success + '18' : colors.surface }}>
                    {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success }} /> : null}
                    <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{chip}</Text>
                  </View>
                </TouchableOpacity>
              ) : <View />}
              <TouchableOpacity accessibilityRole="link" onPress={to('/results/states')} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.cyan + '66', backgroundColor: colors.surface, justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{R.byState}</Text>
              </TouchableOpacity>
            </View>
            {/* WEB-2 section 1: the day and one Filter button on one line at 390, so the table starts on the first screen. */}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${R.pickDay}: ${longDate(d.date)}`} onPress={() => setPicking(monthOf(d.date))}
                style={{ flex: 1, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.cyan + '66', backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 6, justifyContent: 'center' }}>
                <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: colors.cyan }}>{R.pickDay}</Text>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{longDate(d.date)}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={active ? `${R.filter}, ${active} on` : R.filter} onPress={() => setFiltering(true)}
                style={{ minHeight: 52, minWidth: 96, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: active ? colors.purple : colors.cyan + '66', backgroundColor: active ? colors.purple + '22' : colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <SlidersHorizontal size={18} color={active ? colors.purple : colors.cyan} />
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{R.filter}</Text>
                {active ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 11, fontWeight: '900', color: '#fff' }}>{active}</Text></View> : null}
              </TouchableOpacity>
            </View>
            <TripleDayLine date={d.date} triples={triples} />
            {prog.m > 0 && prog.n >= prog.m ? (
              <View style={{ alignSelf: 'flex-start', marginVertical: 8, marginLeft: 4, transform: [{ rotate: '-2deg' }], borderWidth: 2, borderColor: colors.gold, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1.2, color: colors.gold }}>{R.graded.replace('{day}', fmtDay(d.date).replace(/, \d{4}$/, '')).toUpperCase()}</Text>
              </View>
            ) : null}
            <MatchStrip rows={d.matches} pro={a.pro} none={none} />
          </View>

          <View onLayout={e => { tableY.current = e.nativeEvent.layout.y; }} style={{ backgroundColor: colors.background }}>
            <View style={{ width: '100%', maxWidth: 960, alignSelf: 'center', flexDirection: 'row', borderBottomWidth: 1.5, borderBottomColor: colors.purple + '66', paddingHorizontal: 12, minHeight: 36, alignItems: 'center', marginTop: 8 }}>
              <Text style={{ flex: 1.25, fontSize: 11, fontWeight: '900', letterSpacing: 1, color: colors.textSecondary }}>{appWords(R.cols.lottery, R.phone.lottery).toUpperCase()}</Text>
              <Text style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '900', letterSpacing: 1, color: colors.gold }}>{R.cols.midday.toUpperCase()}</Text>
              <Text style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '900', letterSpacing: 1, color: colors.purple }}>{R.cols.evening.toUpperCase()}</Text>
            </View>
          </View>

          <View style={{ width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12 }}
            onTouchStart={e => { touch.current = e.nativeEvent.pageX; }}
            onTouchEnd={e => { const x0 = touch.current; touch.current = null; if (x0 == null) return; const dx = e.nativeEvent.pageX - x0; if (Math.abs(dx) > 80) move(dx > 0 ? -1 : 1); }}>
            {tableRows.length === 0 && matchedOnly ? <Text style={{ fontSize: 13, color: colors.textSecondary, paddingVertical: 14 }}>{none}</Text> : null}
            {tableRows.map((r, i) => (
              <View key={`${r.stream.code}-${r.mine ? 'mine' : i}`} style={{ flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: colors.border, borderLeftWidth: r.mine ? 3 : 0, borderLeftColor: colors.gold }}>
                <TouchableOpacity accessibilityRole="link" onPress={to(`/results/${r.stream.slug}`)} style={{ flex: 1.25, minHeight: rowH, justifyContent: 'center', paddingLeft: r.mine ? 8 : 0, paddingRight: 4 }}>
                  <Text numberOfLines={2} style={{ fontSize: prefs.compact ? 12 : 13, fontWeight: '700', color: colors.cyan }}>{r.name}</Text>
                  {r.mine ? <Text style={{ fontSize: 10, fontWeight: '800', color: colors.gold }}>{R.mine}</Text> : null}
                </TouchableOpacity>
                {cell(r, 'midday')}
                {cell(r, 'evening')}
              </View>
            ))}
            <View style={{ gap: 10, paddingTop: 14 }}>
              <MatchLegend />
              {anyBoard ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1.2, color: colors.textSecondary }}>{(d.date === a.today_et ? R.board : R.boardOf.replace('{day}', fmtDay(d.date))).toUpperCase()}</Text>
                    {boardStates.filter(([, st]) => st.kind !== 'none').map(([sc]) => (
                      <TouchableOpacity key={sc} accessibilityRole="radio" accessibilityState={{ checked: sc === scope }} onPress={() => setScope(sc)} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: sc === scope ? colors.cyan : colors.border, justifyContent: 'center' }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: sc === scope ? colors.cyan : colors.textSecondary }}>{C.board[sc]}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {strip?.kind === 'open' ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {strip.picks.map(p => {
                        const m = bestOf(d.matches.filter(x => x.scope === scope && x.rank === p.rank)), look = m ? matchLook(m.match_type, colors, scheme) : null;
                        const triple = !!triples?.some(t => t.digits === p.posted_order);
                        return (
                          <TouchableOpacity key={p.rank} {...tagged(m?.match_type)} accessibilityRole="link" accessibilityLabel={`${C.posted[p.rank - 1]}: ${p.posted_order.split('').join(' ')}${look ? `, ${look.stamp}` : ''}${triple ? `, ${TRIPLE_COPY.past.day}` : ''}`} onPress={to(numberPath(p))}
                            style={{ flexGrow: 1, flexBasis: '14%', minWidth: 52, minHeight: 44, borderRadius: 9, borderWidth: triple ? 2.5 : 1, borderColor: triple ? colors.orange : look ? look.fill : colors.purple + '88', backgroundColor: look ? look.fill : colors.purple + '22', alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 16, fontFamily: MONO, color: look ? look.ink : colors.text }}>{shown(p.posted_order, false, prefs.dashes)}</Text>
                            {m && look ? <MatchMark type={m.match_type} size={11} color={look.ink} /> : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : strip?.kind === 'covered' ? (
                    <View style={{ maxWidth: 360 }}><ClosedBoard st={strip} waiting={waitingLine(strip, d.date === a.today_et ? a.boards_today?.[scope] : undefined)} scope={scope} day={d.date} pro={a.pro} at={now} finds={coveredFinds(d.matches, scope, d.date)} /></View>
                  ) : null}
                </View>
              ) : null}
            </View>
            <View style={{ gap: 6, paddingTop: 16 }}>
              <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1.4, color: colors.textSecondary }}>{R.matchesH.toUpperCase()}</Text>
              {d.matches.length === 0 ? <MatchStrip rows={[]} pro={a.pro} none={none} /> : d.matches.map((m, i) => <MatchCard key={i} m={m} pro={a.pro} />)}
              <Foot note={R.tableNote} />
            </View>
            <VideoCard />
          </View>
        </ScrollView>
      ) : failed ? <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View> : <View style={{ padding: 40 }}><BoltLoader /></View>}

      <TraceBar pro={!!a?.pro} trace={trace} count={trace && d ? traceCount(d.rows, trace.digits) : 0} onClose={clear} />

      {/* The date control: a month, Free inside the last 30 days, Pro back to the start of the record. */}
      <Modal transparent visible={!!picking} animationType="fade" onRequestClose={() => setPicking(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 14 }} onPress={() => setPicking(null)}>
          {picking && d && a ? (
            <Pressable onPress={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={monthLabel(prevMonth(picking))} disabled={picking <= monthOf(a.history_from)} onPress={() => setPicking(prevMonth(picking))} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', opacity: picking <= monthOf(a.history_from) ? 0.3 : 1 }}><Text style={{ fontSize: 20, color: colors.cyan }}>‹</Text></TouchableOpacity>
                <Text accessibilityRole="header" style={{ fontSize: 15, fontWeight: '900', color: colors.text }}>{monthLabel(picking)}</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={monthLabel(nextMonth(picking))} disabled={picking >= monthOf(a.today_et)} onPress={() => setPicking(nextMonth(picking))} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', opacity: picking >= monthOf(a.today_et) ? 0.3 : 1 }}><Text style={{ fontSize: 20, color: colors.cyan }}>›</Text></TouchableOpacity>
              </View>
              <MonthGrid ym={picking} day={date => {
                const open = date >= d.floor && date <= a.today_et; const on = date === d.date;
                return (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={longDate(date)} accessibilityState={{ selected: on, disabled: !open }} disabled={!open} onPress={() => { setSel(date); setPicking(null); }}
                    style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.cyan + '22' : 'transparent', opacity: open ? 1 : 0.3 }}>
                    <Text style={{ fontSize: 14, fontWeight: on ? '900' : '600', color: on ? colors.cyan : colors.text }}>{Number(date.slice(8))}</Text>
                    <View style={{ height: 12, justifyContent: 'center' }}>{marked.has(date) ? <TripleDot /> : null}</View>
                  </TouchableOpacity>
                );
              }} />
              {marked.size > 0 ? <TripleLegend /> : null}
              {!a.pro && `${picking}-01` < d.floor ? <CoveredRow reach="search_days" line={PRO_COPY.where.check} /> : null}
              <TouchableOpacity accessibilityRole="button" onPress={() => setPicking(null)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.textSecondary }}>{R.close}</Text></TouchableOpacity>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>

      {/* WEB-2 section 1: every filter and display choice, in one sheet. */}
      <Modal transparent visible={filtering} animationType="slide" onRequestClose={() => setFiltering(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} onPress={() => setFiltering(false)}>
          <Pressable onPress={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 720, maxHeight: '85%', alignSelf: 'center', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '900', color: colors.text }}>{R.filter}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setFiltering(false)} style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{R.done}</Text></TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['doubles', 'triples', 'multi'] as Chip[]).map(k => {
                  const on = chips.includes(k);
                  return (
                    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1, borderColor: on ? colors.purple : colors.border, backgroundColor: on ? colors.purple + '33' : 'transparent' }}>
                      <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setChips(x => (on ? x.filter(y => y !== k) : [...x, k]))} style={{ minHeight: 44, paddingLeft: 12, paddingRight: 6, justifyContent: 'center' }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{R.chips[k]}</Text>
                      </TouchableOpacity>
                      {k === 'multi'
                        ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${R.clustersH}: ${counts[k]}`} onPress={() => setClusters(true)} style={{ minHeight: 44, minWidth: 44, paddingRight: 12, paddingLeft: 4, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 13, fontWeight: '900', color: colors.cyan, textDecorationLine: 'underline' }}>{counts[k]}</Text></TouchableOpacity>
                        : <Text style={{ paddingRight: 12, paddingLeft: 4, fontSize: 13, fontWeight: '900', color: colors.textSecondary }}>{counts[k]}</Text>}
                    </View>
                  );
                })}
                <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: matchedOnly }} accessibilityLabel={`${R.chipMatches}: ${nMatched}`} onPress={() => setMatchedOnly(x => !x)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: matchedOnly ? colors.purple : colors.border, backgroundColor: matchedOnly ? colors.purple + '33' : 'transparent' }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{R.chipMatches}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: colors.textSecondary }}>{nMatched}</Text>
                </TouchableOpacity>
              </View>
              <SortSwitch sorted={prefs.sorted} onChange={v => set({ sorted: v })} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {check(R.checks.us, prefs.us, () => set({ us: !prefs.us }))}
                {check(R.checks.canada, prefs.canada, () => set({ canada: !prefs.canada }))}
                {check(R.checks.dashes, prefs.dashes, () => set({ dashes: !prefs.dashes }))}
                {check(R.checks.compact, prefs.compact, () => set({ compact: !prefs.compact }))}
              </View>
              {active ? <TouchableOpacity accessibilityRole="button" onPress={() => { setChips([]); setMatchedOnly(false); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{R.clearFilters}</Text></TouchableOpacity> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* The Clusters screen: numbers drawn in more than one place this day, listed in number order. No count ordering. */}
      <Modal transparent visible={clusters} animationType="fade" onRequestClose={() => setClusters(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} onPress={() => setClusters(false)}>
          <Pressable onPress={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 720, maxHeight: '80%', alignSelf: 'center', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 16, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '900', color: colors.text }}>{R.clustersH}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setClusters(false)} style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{R.close}</Text></TouchableOpacity>
            </View>
            <ScrollView>
              {multi.size === 0 ? <Text style={{ fontSize: 13, color: colors.textSecondary }}>{R.clustersNone}</Text> : [...multi].sort().map(k => {
                const rows = (d?.rows ?? []).filter(r => digitsKey(r.result_digits) === k);
                return (
                  <View key={k} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 2 }}>
                    <Text style={{ fontSize: 16, fontFamily: MONO, color: colors.text }}>{shown(k, false, true)}</Text>
                    <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{rows.map(r => `${STREAMS.find(s => s.code === r.jurisdiction)?.name ?? r.jurisdiction} ${C.session[r.session]} ${r.result_digits}`).join(' · ')}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
