/**
 * M5-R (Ledger 2026-12-15 7:39 PM, part C) — the web app's Results tab: R1 the tab root, R2 a state page,
 * R3 past results, R4 the calendar. R5 (all states) is components/member/MemberResultsAll.tsx.
 * The structure follows how a results site is laid out (pick a state, draws as blocks, past results by date);
 * the theme, tiles and type are ours. Three-digit games only. Maryland is not in the app.
 * Reads go through lib/memberData.ts only. Nothing here orders numbers by a count.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { RESULTS_COPY as R } from '@/constants/memberResultsCopy';
import { Cells, LoadFailed, useHomeVersion, useMemberLoad } from '@/components/member/parts';
import { MEMBER_COPY } from '@/constants/memberCopy';
import { BoltLoader, EmptyAnchor } from '@/components/member/Brand';
import { CoveredRow, PRO_COPY } from '@/components/member/ProCovered';
import { MatchLabel, MatchLegend, MatchMark, MatchTiles, tagged } from '@/components/member/Match';
import { matchLook } from '@/lib/memberMatch';
import { Crumb, Foot, MONO, MonthGrid, Num, SortSwitch, TraceBar, to, usePrefs, useTrace } from '@/components/member/ResultsParts';
import { TripleDayLine, TripleDot, TripleLegend, useTriplePast } from '@/components/member/TripleDay';
import MemberResultsAll from '@/components/member/MemberResultsAll';
import { WideTable, useWide } from '@/components/member/Wide';
import { getSession } from '@/lib/memberAuth';
import { getMyStates, getUsedStates, setMyStates } from '@/lib/myStates';
import { StateChips } from '@/components/member/MyStates';
import { useReach } from '@/components/member/ProCovered';
import { STATES_COPY } from '@/constants/myStatesCopy';
import { countEvent } from '@/lib/memberCount';
import { addDays, easternClock, fmtShort, getAccess, getMatches, getResults, type MatchRow, type ResultRow } from '@/lib/memberData';
import {
  drawBlocks, lastSeven, latestDate, longDate, matchOf, matchesOf, monthEnd, monthLabel, monthOf, monthStart, nextMonth, noteRecent, loadRecent, openFrom, partLabel,
  prevMonth, stateLinks, stateTitle, streamBySlug, traceCount, traced, validMonth,
} from '@/lib/memberResultsView';
import { appGame, appWords } from '@/lib/memberSource';
import { nextDraw } from '@/site/drawTimes';
import { RECORD_PATHS } from '@/lib/recordPath';
import { STREAMS, type Stream } from '@/site/streams';

type Part = 'midday' | 'evening';
const heading = (line: string, stream: Stream) => { const t = line.replace('{State}', stateTitle(stream)).replace('{Game}', appGame(stream.game)); return appWords(t, t); };
const WIDE = 1000;
const page = (colors: ColorTokens) => ({ flex: 1, backgroundColor: colors.background } as const);
const col = { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 130, gap: 14 } as const;

/**
 * /results opens on the all-states table (operator, 2026-12-16), web and phone; /results/all is the same page under its older address.
 * /results/states is the by-state page; /results/{slug}, /results/{slug}/past/{yyyy-mm}, /results/{slug}/calendar/{yyyy-mm}.
 */
export default function MemberResultsTab() {
  const { path } = useLocalSearchParams<{ path?: string[] | string }>();
  const seg = Array.isArray(path) ? path : path ? [path] : [];
  if (seg[0] === 'states') return <Root />;
  const stream = streamBySlug(seg[0]);
  if (!stream) return <MemberResultsAll />;   // the tab itself, and any address that names no state
  if (seg[1] === 'past') return <Past stream={stream} ym={seg[2]} />;
  if (seg[1] === 'calendar') return <Calendar stream={stream} ym={seg[2]} />;
  return <State stream={stream} />;
}

const H1 = ({ children }: { children: React.ReactNode }) => { const { colors } = useTheme(); return <Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30, fontWeight: '900', color: colors.text }}>{children}</Text>; };
const H2 = ({ children }: { children: React.ReactNode }) => { const { colors } = useTheme(); return <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1.4, color: colors.textSecondary, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 6 }}>{String(children).toUpperCase()}</Text>; };
function TextLink({ label, path, onPress }: { label: string; path?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityRole="link" onPress={onPress ?? to(path!)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '700', color: colors.cyan }}>{label}</Text></TouchableOpacity>;
}

/** One draw of a state, as a block: {Game} {Draw name}, the date weekday first, our tiles, the match stamp, three links. */
function Block({ stream, date, part, label, numbers, matches, ym, pro }: { pro: boolean; stream: Stream; date: string; part: Part; label: string; numbers: string[]; matches: readonly MatchRow[]; ym: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 14, gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: '900', color: colors.text }}>{`${appGame(stream.game)} ${label}`.trim()}</Text>
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{longDate(date)}</Text>
      {numbers.length === 0 ? <Text style={{ fontSize: 14, color: colors.textTertiary }}>{R.notIn}</Text> : numbers.map((n, i) => {
        const ms = matchesOf(matches, stream.code, date, part, n);
        return (
          <View key={`${n}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            {ms[0] ? <MatchTiles digits={n} type={ms[0].match_type} /> : <Cells digits={n} />}
            {ms.map(m => <MatchLabel key={`${m.scope}-${m.posted_order}`} m={m} pro={pro} art replay />)}
            <View style={{ flexGrow: 1 }} />
            <TextLink label={R.links.search} path={`/check?n=${n}`} />
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', gap: 18, borderTopWidth: 1, borderTopColor: colors.border }}>
        <TextLink label={R.links.past} path={`/results/${stream.slug}/past/${ym}`} />
        <TextLink label={R.links.calendar} path={`/results/${stream.slug}/calendar/${ym}`} />
      </View>
    </View>
  );
}

// ── R1: by state ──────────────────────────────────────────────────────────
function Root() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [states, setStates] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [found, setFound] = useState<MatchRow[]>([]);
  const [pro, setPro] = useState(false);
  const today = easternClock(Date.now()).date;
  const homeV = useHomeVersion();
  // f: the names below paint with no data call. Then one read fills each state's latest number; if it fails the list still works.
  useEffect(() => {
    void loadRecent().then(setRecent);
    void (async () => {
      const ses = await getSession();
      if (!ses) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      void getUsedStates(ses).then(setStates).catch(() => {});
      void getResults(ses, addDays(today, -2), today).then(setRows).catch(() => {});
      // M5-R2: the member's own state is drawn here too, so its matches carry their colour here too.
      void getAccess(ses).then(a => setPro(!!a?.pro)).catch(() => {});
      void getMatches(ses, addDays(today, -2), today).then(setFound).catch(() => {});
    })();
  }, [today, homeV]);
  const links = useMemo(() => stateLinks(), []);
  const hit = links.filter(l => l.name.toLowerCase().includes(q.trim().toLowerCase()));
  const mine = STREAMS.find(s => s.code === (shown && states.includes(shown) ? shown : states[0]));
  const latest = (code: string) => {
    const mineRows = rows.filter(r => r.jurisdiction === code); const d = latestDate(mineRows);
    const r = mineRows.filter(x => x.date_et === d).sort((a, b) => (a.session === b.session ? 0 : a.session === 'evening' ? -1 : 1))[0];
    const s = STREAMS.find(x => x.code === code);
    return r && s ? { digits: r.result_digits, label: partLabel(s, r.session) } : null;
  };
  const quick: [string, string][] = [[R.quick.all, '/results'], [R.quick.search, '/check'], [R.quick.past, mine ? `/results/${mine.slug}/past/${monthOf(today)}` : '#states'], [R.quick.matches, RECORD_PATHS.results()]];
  const table = useWide();
  // P6: at 1024 px and wider the states are one table: the latest date on record and every number drawn on it.
  const list = (country: 'us' | 'ca') => table ? (
    <WideTable head={R.table} flex={[3, 1.4, 5]} rows={hit.filter(l => l.country === country).map(l => {
      const st = STREAMS.find(x => x.code === l.code), mineRows = rows.filter(r => r.jurisdiction === l.code), date = latestDate(mineRows);
      return { key: l.name, label: l.name, onPress: to(`/results/${l.slug}`), cells: [<Text key="s" numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{l.name}</Text>, date ? fmtShort(date) : '',
        <View key="d" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 }}>{st && date ? drawBlocks(st, mineRows, date).filter(b => b.numbers.length).map(b => (
          <Text key={b.part} style={{ fontSize: 13, lineHeight: 22, color: colors.textSecondary }}>{b.label} <Text style={{ fontFamily: MONO, fontSize: 15, color: colors.text }}>{b.numbers.join('  ')}</Text></Text>)) : null}</View>] };
    })} />
  ) : (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {hit.filter(l => l.country === country).map(l => {
        const x = latest(l.code);
        return (
          <TouchableOpacity key={l.name} accessibilityRole="link" accessibilityLabel={l.name} onPress={to(`/results/${l.slug}`)}
            style={{ width: width >= WIDE ? '25%' : '50%', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 12, gap: 6 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.text }}>{l.name}</Text>
            {x ? <Text style={{ fontSize: 11, color: colors.textTertiary }}><Text style={{ fontFamily: MONO, color: colors.textSecondary }}>{x.digits}</Text> {x.label}</Text> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
  const mineDate = mine ? latestDate(rows.filter(r => r.jurisdiction === mine.code)) : null;
  return (
    <SafeAreaView style={page(colors)} edges={['top']}>
      <ScrollView contentContainerStyle={col}>
        <Crumb items={[[R.crumb, '/results'], [R.byState, null]]} />
        <H1>{appWords(R.title, R.phone.title)}</H1>
        {mine ? (
          <View style={{ gap: 10 }}>
            <StateChips states={states} value={mine.code} onChange={setShown} />
            {mineDate ? drawBlocks(mine, rows.filter(r => r.jurisdiction === mine.code), mineDate).map(b => <Block key={b.part} stream={mine} date={mineDate} part={b.part} label={b.label} numbers={b.numbers} matches={found} pro={pro} ym={monthOf(mineDate)} />) : null}
            <TextLink label={R.allOf.replace('{State}', stateTitle(mine))} path={`/results/${mine.slug}`} />
          </View>
        ) : (
          <TouchableOpacity accessibilityRole="link" onPress={to('/my-account')} style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, justifyContent: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.cyan }}>{R.chooseState}</Text>
          </TouchableOpacity>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quick.map(([label, path]) => (
            <TouchableOpacity key={label} accessibilityRole="link" onPress={path === '#states' ? () => setQ('') : to(path)}
              style={{ flexBasis: '47%', flexGrow: 1, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.purple + '55', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput accessibilityLabel={R.find} placeholder={R.find} placeholderTextColor={colors.textTertiary} value={q} onChangeText={setQ} autoCorrect={false}
          style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 14, fontSize: 16 }} />
        {recent.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textSecondary }}>{R.recent}</Text>
            {recent.map(code => { const s = STREAMS.find(x => x.code === code)!; return (
              <TouchableOpacity key={code} accessibilityRole="link" onPress={to(`/results/${s.slug}`)} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.cyan + '66', justifyContent: 'center' }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.cyan }}>{stateTitle(s)}</Text>
              </TouchableOpacity>
            ); })}
          </View>
        ) : null}
        <H2>{R.us}</H2>
        {list('us')}
        <H2>{R.canada}</H2>
        {list('ca')}
        {hit.length === 0 ? <Text style={{ fontSize: 14, color: colors.textSecondary }}>{R.noState}</Text> : null}
        <Foot />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── R2: a state page ──────────────────────────────────────────────────────────
function State({ stream }: { stream: Stream }) {
  const { colors } = useTheme();
  const { trace, tap, clear } = useTrace();
  const { prefs, set } = usePrefs();
  const reach = useReach();
  const [mine, setMine] = useState<boolean | undefined>(undefined);
  const [mineFailed, setMineFailed] = useState<string | null>(null);
  useEffect(() => { void noteRecent(stream.code); }, [stream.code]);
  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const from = addDays(a.today_et, -6);
    const [rows, matches, list] = await Promise.all([getResults(ses, from, a.today_et, stream.code), getMatches(ses, from < a.history_from ? a.history_from : from, a.today_et).catch(() => [] as MatchRow[]), getMyStates(ses).catch(() => null)]);
    setMine(list ? list.used.includes(stream.code) : undefined);
    return { rows, matches: matches.filter(m => m.jurisdiction === stream.code), ses };
  }, [stream.code]);
  const d = state?.data; const today = state?.access.today_et ?? '';
  const date = d ? latestDate(d.rows) ?? today : today;
  // Adds it to the one list. Past Free's limit the Pro offer opens, from this tap only.
  const addMine = async () => { if (!d) return; try { const now = await getMyStates(d.ses); const r = await setMyStates(d.ses, [...now.states, stream.code]); if (!r.ok) { if (!now.pro) reach('states'); else setMineFailed(STATES_COPY.capPro); return; } void countEvent('state_picked'); setMine(true); setMineFailed(null); } catch { setMineFailed(MEMBER_COPY.unruled.saveFailed); } };
  return (
    <SafeAreaView style={page(colors)} edges={['top']}>
      <ScrollView contentContainerStyle={col}>
        <Crumb items={[[R.crumb, '/results'], [stateTitle(stream), null]]} />
        <H1>{heading(R.stateH, stream)}</H1>
        {mine ? <Text style={{ fontSize: 12, fontWeight: '800', color: colors.gold }}>{R.mine}</Text>
          : mine === false ? <TextLink label={STATES_COPY.addThis} onPress={() => { void addMine(); }} /> : null}
        {mineFailed ? <Text accessibilityRole="alert" style={{ fontSize: 13, color: colors.error }}>{mineFailed}</Text> : null}
        {d ? (
          <>
            {drawBlocks(stream, d.rows, date).map(b => <Block key={b.part} stream={stream} date={date} part={b.part} label={b.label} numbers={b.numbers} matches={d.matches} pro={!!state?.access.pro} ym={monthOf(date)} />)}
            <NextLine stream={stream} />
            <H2>{R.last7}</H2>
            <MatchLegend />
            <SortSwitch sorted={prefs.sorted} onChange={v => set({ sorted: v })} />
            {lastSeven(stream, d.rows, today).map(line => (
              <View key={line.part} style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textSecondary }}>{line.label}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 2, rowGap: 2 }}>
                  {line.days.flatMap(day => day.numbers.map((n, i) => <Num key={`${day.date}-${i}`} digits={n} sorted={prefs.sorted} trace={trace} match={matchOf(d.matches, stream.code, day.date, line.part, n)} onTap={tap} />))}
                </View>
              </View>
            ))}
            <Foot />
          </>
        ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : <View style={{ padding: 30 }}><BoltLoader /></View>}
      </ScrollView>
      <TraceBar pro={!!state?.access.pro} trace={trace} count={trace && d ? traceCount(d.rows, trace.digits) : 0} onClose={clear} />
    </SafeAreaView>
  );
}

/** "Next drawing", from the table the site uses. No countdown: it is worked out when the screen is drawn. Absent where a time is not known. */
function NextLine({ stream }: { stream: Stream }) {
  const { colors } = useTheme();
  const n = nextDraw(stream, new Date());
  if (!n) return null;
  const time = `${n.when ? `${n.when}, ` : ''}${n.at}`;
  return <Text style={{ fontSize: 13, color: colors.textSecondary }}>{n.name === 'Daily draw' ? R.nextOne.replace('{time}', time) : R.next.replace('{name}', n.name).replace('{time}', time)}</Text>;
}

/** R3 and R4 read the same thing: one state, one month, inside what this member may open. */
function useMonth(stream: Stream, raw: string | undefined) {
  const [ym, setYm] = useState<string | null>(raw && /^\d{4}-\d{2}$/.test(raw) ? raw : null);
  useEffect(() => { if (raw && /^\d{4}-\d{2}$/.test(raw)) setYm(raw); }, [raw]);
  const load = useMemberLoad(async (ses, a) => {
    const month = validMonth(ym ?? undefined, monthOf(a.today_et));
    const floor = openFrom(a.pro, a.today_et, a.history_from);
    const from = monthStart(month) < floor ? floor : monthStart(month), end = monthEnd(month) > a.today_et ? a.today_et : monthEnd(month);
    const [rows, matches] = from > end ? [[], []] : await Promise.all([getResults(ses, from, end, stream.code), getMatches(ses, from, end).catch(() => [] as MatchRow[])]);
    return { month, floor, from, end, rows, matches: matches.filter(m => m.jurisdiction === stream.code), cut: monthStart(month) < floor };
  }, [stream.code, ym]);
  return load;
}

// ── R3: past results ──────────────────────────────────────────────────────────
function Past({ stream, ym }: { stream: Stream; ym?: string }) {
  const { colors } = useTheme();
  const { d: opened, t } = useLocalSearchParams<{ d?: string; t?: string }>();
  const { trace, tap, clear } = useTrace(t);
  const { prefs, set } = usePrefs();
  const { state, failed, reload } = useMonth(stream, ym);
  const d = state?.data;
  const marked = useTriplePast(d?.from ?? null, d?.end ?? null, state?.access.today_et ?? null);
  const dates = d ? [...new Set(d.rows.map(r => r.date_et))].sort().reverse() : [];
  const first = d && opened && dates.includes(`${d.month}-${opened}`) ? `${d.month}-${opened}` : null;
  const order = first ? [first, ...dates.filter(x => x !== first)] : dates;
  const before = d ? prevMonth(d.month) : '';
  return (
    <SafeAreaView style={page(colors)} edges={['top']}>
      <ScrollView contentContainerStyle={col}>
        <Crumb items={[[R.crumb, '/results'], [stateTitle(stream), `/results/${stream.slug}`], [R.links.past, null]]} />
        <H1>{heading(R.pastH, stream)}</H1>
        {d ? (
          <>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{monthLabel(d.month)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
              <SortSwitch sorted={prefs.sorted} onChange={v => set({ sorted: v })} />
              <TextLink label={R.links.calendar} path={`/results/${stream.slug}/calendar/${d.month}${trace ? `?t=${trace.digits}` : ''}`} />
              {nextMonth(d.month) <= monthOf(state!.access.today_et) ? <TextLink label={monthLabel(nextMonth(d.month))} path={`/results/${stream.slug}/past/${nextMonth(d.month)}`} /> : null}
            </View>
            {order.length === 0 && !d.cut ? <EmptyAnchor line={R.noRows} /> : null}
            {order.map(date => (
              <View key={date} style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                <Text accessibilityRole="header" aria-level={3} style={{ fontSize: 14, fontWeight: '800', color: date === first ? colors.gold : colors.text }}>{longDate(date)}{date === first ? `  ·  ${R.openedDay}` : ''}</Text>
                <TripleDayLine date={date} triples={marked.get(date)} />
                {stream.sessions.map(part => {
                  const ns = d.rows.filter(r => r.date_et === date && r.session === part).map(r => r.result_digits);
                  const ms = [...new Set(ns)].flatMap(n => matchesOf(d.matches, stream.code, date, part, n));
                  return (
                    <View key={part} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', minHeight: 32, gap: 10 }}>
                      <Text style={{ width: 84, fontSize: 13, color: colors.textSecondary }}>{partLabel(stream, part)}</Text>
                      {ns.length ? ns.map((n, i) => <Num key={i} digits={n} size={17} sorted={prefs.sorted} trace={trace} match={matchOf(d.matches, stream.code, date, part, n)} onTap={tap} />) : <Text style={{ fontSize: 13, color: colors.textTertiary }}>{date === state!.access.today_et ? R.notIn : '—'}</Text>}
                      {ms.length ? <View style={{ flexGrow: 1, flexBasis: 150, gap: 8 }}>{ms.map(m => <MatchLabel key={`${m.scope}-${m.posted_order}`} m={m} pro={!!state?.access.pro} replay />)}</View> : null}
                    </View>
                  );
                })}
              </View>
            ))}
            {d.cut ? <CoveredRow reach="search_days" line={PRO_COPY.where.check} />
              : monthEnd(before) >= d.floor ? <TextLink label={R.monthBefore.replace('{Month}', monthLabel(before))} path={`/results/${stream.slug}/past/${before}`} /> : null}
            <Foot />
          </>
        ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : <View style={{ padding: 30 }}><BoltLoader /></View>}
      </ScrollView>
      <TraceBar pro={!!state?.access.pro} trace={trace} count={trace && d ? traceCount(d.rows, trace.digits) : 0} onClose={clear} />
    </SafeAreaView>
  );
}

// ── R4: the calendar ──────────────────────────────────────────────────────────
function Calendar({ stream, ym }: { stream: Stream; ym?: string }) {
  const { colors, scheme } = useTheme();
  const { t } = useLocalSearchParams<{ t?: string }>();
  const { trace, clear } = useTrace(t);
  const { prefs, set } = usePrefs();
  const { state, failed, reload } = useMonth(stream, ym);
  const d = state?.data;
  const marked = useTriplePast(d?.from ?? null, d?.end ?? null, state?.access.today_et ?? null);
  const before = d ? prevMonth(d.month) : '';
  const day = (date: string) => {
    const rows = d!.rows.filter(r => r.date_et === date);
    const open = date >= d!.floor && date <= state!.access.today_et;
    const ring = !!trace && rows.some(r => traced(r.result_digits, trace.digits));
    const body = (
      <View style={{ flex: 1, padding: 3, gap: 1, borderWidth: 1.5, borderColor: ring ? colors.text : 'transparent', borderRadius: 6, opacity: open ? 1 : 0.35 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: colors.textTertiary }}>{Number(date.slice(8))}</Text>
          {marked.has(date) ? <TripleDot size={10} /> : null}
        </View>
        {stream.sessions.flatMap(part => rows.filter(r => r.session === part).map((r, i) => {
          const m = matchOf(d!.matches, stream.code, date, part, r.result_digits), look = m ? matchLook(m.match_type, colors, scheme) : null;
          return (
            <View key={`${part}-${i}`} {...tagged(m?.match_type)} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 1, borderRadius: 4, paddingHorizontal: look ? 2 : 0, backgroundColor: look ? look.fill : 'transparent' }}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontFamily: MONO, fontVariant: ['tabular-nums'], color: look ? look.ink : colors.text }}>{prefs.sorted ? r.result_digits.split('').sort().join('') : r.result_digits}</Text>
              {m && look ? <MatchMark type={m.match_type} size={9} color={look.ink} /> : null}
            </View>
          );
        }))}
      </View>
    );
    return open && rows.length ? <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${longDate(date)}${marked.has(date) ? `, ${TRIPLE_COPY.past.day}` : ''}`} onPress={to(`/results/${stream.slug}/past/${d!.month}?d=${date.slice(8)}${trace ? `&t=${trace.digits}` : ''}`)} style={{ flex: 1 }}>{body}</TouchableOpacity> : body;
  };
  return (
    <SafeAreaView style={page(colors)} edges={['top']}>
      <ScrollView contentContainerStyle={[col, { paddingHorizontal: 10 }]}>
        <Crumb items={[[R.crumb, '/results'], [stateTitle(stream), `/results/${stream.slug}`], [R.links.calendar, null]]} />
        <H1>{heading(R.calH, stream)}</H1>
        {d ? (
          <>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{monthLabel(d.month)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
              <SortSwitch sorted={prefs.sorted} onChange={v => set({ sorted: v })} />
              <TextLink label={R.links.past} path={`/results/${stream.slug}/past/${d.month}`} />
              {nextMonth(d.month) <= monthOf(state!.access.today_et) ? <TextLink label={monthLabel(nextMonth(d.month))} path={`/results/${stream.slug}/calendar/${nextMonth(d.month)}`} /> : null}
            </View>
            <MatchLegend />
            {marked.size > 0 ? <TripleLegend /> : null}
            <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: 'hidden' }}><MonthGrid ym={d.month} day={day} /></View>
            {d.cut ? <CoveredRow reach="search_days" line={PRO_COPY.where.check} />
              : monthEnd(before) >= d.floor ? <TextLink label={R.monthBefore.replace('{Month}', monthLabel(before))} path={`/results/${stream.slug}/calendar/${before}`} /> : null}
            <Foot />
          </>
        ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : <View style={{ padding: 30 }}><BoltLoader /></View>}
      </ScrollView>
      <TraceBar pro={!!state?.access.pro} trace={trace} count={trace && d ? traceCount(d.rows, trace.digits) : 0} onClose={clear} />
    </SafeAreaView>
  );
}
