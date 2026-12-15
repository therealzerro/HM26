/**
 * MKT-108 M5 restore step 5 — the member Results screen in the app's own form (operator ruling
 * 2026-12-14: the web build looks and works as the app). Layout and styles are the app Results
 * screen's (app/(tabs)/results.tsx): header, date tabs with match dots, the controls strip
 * (search, session filter, count, Clusters), the match band, the ledger cards with the match
 * badge / share / replay, the match summary, the ⋯ sheet.
 *
 * It differs from the app screen only in the ruled ways:
 *  1. every read goes through the server's member_* functions (lib/memberData.ts);
 *  3. no match-rate percent and no day-streak chip; a card is titled by the state's name;
 *  5. the server decides which matches a member is shown.
 * Kept from the member page it replaces: every result on record is open (Earlier steps back past
 * the seven tabs), and the "your states / all states" choice (now in the ⋯ sheet).
 * A tap on a match opens the number sheet (restore step 4).
 */
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import Calendar from 'lucide-react-native/dist/esm/icons/calendar';
import ChevronDown from 'lucide-react-native/dist/esm/icons/chevron-down';
import ChevronUp from 'lucide-react-native/dist/esm/icons/chevron-up';
import MoreHorizontal from 'lucide-react-native/dist/esm/icons/ellipsis';
import Search from 'lucide-react-native/dist/esm/icons/search';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { shareTextSafe } from '@/lib/shareText';
import { NeonSkeleton } from '@/components/NeonSkeleton';
import { SessionFilter } from '@/components/SessionFilter';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HitHeroBand, type HitHeroItem } from '@/components/HitHeroBand';
import { HitReplay } from '@/components/HitReplay';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { ACCOUNT_EXTRA_COPY as A } from '@/constants/memberAccountCopy';
import { LoadFailed, go, streamName, useMemberLoad } from '@/components/member/parts';
import { addDays, clampDate, getMatches, getResults, numberPath, sortMatches, type MatchRow, type ResultRow } from '@/lib/memberData';
import { setOf } from '@/lib/memberBoardView';
import { loadFollowed, onlyFollowed } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';

const L = C.ledger;
const SESSION_ICONS: Record<string, string> = { midday: '☀️', evening: '🌙' };
const SESSION_COLOR_KEYS: Record<string, keyof ColorTokens> = { midday: 'gold', evening: 'purple' };
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const at = (date: string) => new Date(date + 'T12:00:00Z');
const shortDay = (date: string) => at(date).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const longDay = (date: string) => at(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'long', day: 'numeric' });
/** What a match shows as "ours": the posted order (a straight is the draw itself). */
const ours = (x: MatchRow) => (x.match_type === 'straight' ? x.result_digits : x.posted_order);
type Entry = ResultRow & { hits: MatchRow[] };

export default function MemberResults() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const ss = useMemo(() => makeSs(colors), [colors]);
  const hs = useMemo(() => makeHs(colors), [colors]);
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const [sel, setSel] = useState<string | null>(null);
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [clusterView, setClusterView] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [all, setAll] = useState(false); // with states followed, Results opens on them
  const [note, setNote] = useState('');

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    // Results are open in full to every member (rulings item 19): the floor is the first result on record.
    const floor = a.results_from ?? a.history_from;
    const weekFrom = addDays(a.today_et, -6) < a.history_from ? a.history_from : addDays(a.today_et, -6);
    let date = clampDate(sel ?? asked, floor, a.today_et);
    const [week, followed] = await Promise.all([getMatches(ses, weekFrom, a.today_et), loadFollowed(ses.user_id, STREAMS.map(x => x.code))]);
    let rows = await getResults(ses, date, date);
    // As the app: before today's first draw is in, open on yesterday.
    if (!sel && !asked && rows.length === 0 && date === a.today_et && addDays(date, -1) >= floor) { date = addDays(date, -1); rows = await getResults(ses, date, date); }
    const inRecord = date >= a.history_from;
    const matches = date >= weekFrom ? week.filter(x => x.slate_date === date) : inRecord ? await getMatches(ses, date, date) : [];
    return { date, rows, followed, week, matches: sortMatches(matches), inRecord };
  }, [asked, sel]);

  const d = state?.data;
  const today = state?.access.today_et ?? '';
  const recent = useMemo(() => (today ? [0, 1, 2, 3, 4, 5, 6].map(i => addDays(today, -i)) : []), [today]);
  const floor = state ? state.access.results_from ?? state.access.history_from : '';
  const label = (date: string) => (date === today ? L.today : date === addDays(today, -1) ? L.yesterday : shortDay(date));

  const byDay = useMemo(() => {
    const map = new Map<string, { total: number; straight: number }>();
    for (const x of d?.week ?? []) { const c = map.get(x.slate_date) ?? { total: 0, straight: 0 }; c.total += 1; if (x.match_type === 'straight') c.straight += 1; map.set(x.slate_date, c); }
    return map;
  }, [d]);
  const daysMatched = recent.filter(x => (byDay.get(x)?.total ?? 0) > 0).length;

  const mine = !!d && d.followed.length > 0 && !all;
  const processed = useMemo<Entry[]>(() => {
    if (!d) return [];
    const rows = (mine ? onlyFollowed(d.rows, d.followed) : d.rows).slice().sort((x, y) => streamName(x.jurisdiction).localeCompare(streamName(y.jurisdiction)));
    return rows.map(r => ({ ...r, hits: d.matches.filter(x => x.jurisdiction === r.jurisdiction && x.session === r.session) }));
  }, [d, mine]);
  const filtered = useMemo(() => {
    let rows = processed;
    if (sessionFilter !== 'all') rows = rows.filter(r => r.session === sessionFilter);
    const q = searchQuery.trim().toLowerCase();
    if (q) rows = rows.filter(r => r.jurisdiction.toLowerCase().includes(q) || streamName(r.jurisdiction).toLowerCase().includes(q) || r.result_digits.includes(q));
    return rows;
  }, [processed, sessionFilter, searchQuery]);
  const stats = useMemo(() => ({
    mid: processed.filter(r => r.session === 'midday').length, eve: processed.filter(r => r.session === 'evening').length,
    total: processed.length, hits: processed.filter(r => r.hits.length > 0).length,
  }), [processed]);
  const hitItems = useMemo(() => processed.flatMap(r => r.hits), [processed]);
  const clustered = useMemo(() => {
    const map = new Map<string, { set: string; draws: number; hits: number; digits: string[] }>();
    for (const r of filtered) {
      const k = setOf(r.result_digits); const e = map.get(k) ?? { set: k, draws: 0, hits: 0, digits: [] };
      e.draws += 1; if (r.hits.length > 0) e.hits += 1; if (!e.digits.includes(r.result_digits)) e.digits.push(r.result_digits);
      map.set(k, e);
    }
    return [...map.values()].sort((x, y) => y.hits - x.hits || y.draws - x.draws);
  }, [filtered]);

  const pick = (date: string) => { setExpanded(null); setSel(date); };
  const open = (x: MatchRow) => router.push(numberPath(x) as never);
  const share = async (r: Entry) => {
    const x = r.hits[0];
    const text = `${L.shareLine.replace('{digits}', r.result_digits).replace('{how}', r.hits.some(h => h.match_type === 'straight') ? C.straight : C.box).replace('{state}', streamName(r.jurisdiction)).replace('{part}', C.session[r.session]).replace('{date}', shortDay(x.slate_date))}\n${L.shareTags}`;
    if ((await shareTextSafe(text)) === 'copied') { setNote(L.copied); setTimeout(() => setNote(''), 2500); }
  };

  const summary = (onPress: (x: MatchRow) => void) => (
    <View style={hs.container}>
      {hitItems.length === 0 ? (
        <>
          <Text style={hs.title}>{L.summaryNone}</Text>
          <Text style={hs.sub}>{L.summaryNoneSub}</Text>
        </>
      ) : (
        <>
          <Text style={hs.title}>{L.summary.replace('{day}', d ? label(d.date).toUpperCase() : '')}</Text>
          {hitItems.map((x, i) => (
            <TouchableOpacity key={i} style={hs.row} onPress={() => onPress(x)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${ours(x)}, ${x.match_type === 'straight' ? C.straight : C.box}`}>
              <Text style={hs.combo}>{ours(x)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={hs.main}>
                  <Text style={{ color: x.match_type === 'straight' ? colors.gold : colors.cyan, fontWeight: '900' }}>{x.match_type === 'straight' ? C.slates.straightTag : C.slates.matchTag}</Text>
                  {` · ${C.board[x.scope]}`}
                </Text>
                <Text style={hs.sub2}>{streamName(x.jurisdiction)} {C.session[x.session]} · {x.result_digits}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </>
      )}
    </View>
  );

  const card = (row: Entry) => {
    const hasHit = row.hits.length > 0;
    const sessionColor = colors[SESSION_COLOR_KEYS[row.session] ?? 'purple'];
    const hit = row.hits[0];
    const rowId = `${row.jurisdiction}|${row.session}`;
    const isOpen = hasHit && expanded === rowId;
    return (
      <View key={rowId} style={[s.card, hasHit && s.cardHit]}>
        <View style={[s.strip, { backgroundColor: hasHit ? colors.cyan : sessionColor + '80' }]} />
        <View style={s.cardInner}>
          <View style={s.cardHeader}>
            <View style={[s.statePill, { borderColor: hasHit ? colors.cyan : sessionColor + '70' }]}>
              <Text style={[s.stateText, { color: hasHit ? colors.cyan : sessionColor }]}>{row.jurisdiction}</Text>
            </View>
            <View style={s.gameInfo}>
              <Text style={s.gameName}>{streamName(row.jurisdiction)}</Text>
              {hasHit && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity style={[s.hitBadge, { flex: 1 }]} onPress={() => open(hit)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`ZK6 match ${ours(hit)}`}>
                    <Text style={s.hitBadgeText}>
                      {L.badge}{row.hits.map(h => `${C.board[h.scope]} · ${h.match_type === 'straight' ? C.straight : C.box}`).join('  ')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { void share(row); }} style={s.shareBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Share this match">
                    <Text style={s.shareBtnText}>↑</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
            {hasHit ? (
              <TouchableOpacity onPress={() => setExpanded(p => (p === rowId ? null : rowId))} style={s.chevronBtn} accessibilityRole="button" accessibilityLabel={isOpen ? 'Hide match replay' : 'Show match replay'} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                {isOpen ? <ChevronUp size={18} color={colors.cyan} /> : <ChevronDown size={18} color={colors.cyan} />}
                <Text style={s.chevronLabel}>{L.replay}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={s.resultRow}>
            <View style={s.sessionRow}>
              <Text style={s.sessionIcon}>{SESSION_ICONS[row.session] ?? '•'}</Text>
              <Text style={[s.sessionText, { color: sessionColor }]}>{cap(row.session)}</Text>
            </View>
            <Text style={[s.resultDigits, { color: hasHit ? colors.cyan : sessionColor }]}>{row.result_digits}</Text>
          </View>
          {isOpen && hit ? (
            <View style={{ marginTop: 12 }}>
              <HitReplay pick={{ combo: ours(hit), hitResult: row.result_digits, hitType: hit.match_type, hitState: row.jurisdiction, hitDate: row.date_et, temperature: 75 }} />
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const older = !!d && !recent.includes(d.date);
  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <ScreenHeader
        title={<Text style={s.headerTitle}><Text style={s.headerWhite}>{L.titleA}</Text><Text style={s.headerCyan}>{L.titleB}</Text></Text>}
        subtitle={
          <Text style={s.headerSub}>
            {d ? `${longDay(d.date)} · ${L.draws.replace('{n}', String(stats.total))}` : ' '}
            {mine ? ` · ${L.mine}` : ''}
            {stats.hits > 0 ? <Text onPress={() => setSummaryOpen(true)} style={{ color: colors.cyan }} accessibilityRole="button"> · {stats.hits} 🎯</Text> : null}
          </Text>
        }
        rightSlot={<TouchableOpacity onPress={() => setStatsOpen(true)} style={s.overflowBtn} accessibilityRole="button" accessibilityLabel="More"><MoreHorizontal size={20} color={colors.textSecondary} /></TouchableOpacity>}
      />

      {state && d ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.dateTabs} contentContainerStyle={s.dateTabsContent}>
            {older && d.date < today ? <TouchableOpacity onPress={() => pick(addDays(d.date, 1))} style={s.dateTab}><Text style={s.dateTabText}>{L.later}</Text></TouchableOpacity> : null}
            {older ? <View style={[s.dateTab, s.dateTabActive]}><Text style={[s.dateTabText, s.dateTabTextActive]}>{shortDay(d.date)}</Text></View> : null}
            {older ? null : recent.filter(x => x >= floor).map(date => {
              const on = date === d.date; const dh = byDay.get(date); const dot = (dh?.straight ?? 0) > 0 ? colors.gold : colors.cyan;
              return (
                <TouchableOpacity key={date} onPress={() => pick(date)} style={[s.dateTab, on && s.dateTabActive]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[s.dateTabText, on && s.dateTabTextActive]}>{label(date)}</Text>
                  {(dh?.total ?? 0) > 0 ? <View style={[s.tabDot, { backgroundColor: dot, shadowColor: dot }]} /> : null}
                  {(dh?.total ?? 0) >= 2 ? <View style={[s.tabDot, s.tabDotSecondary, { backgroundColor: dot }]} /> : null}
                </TouchableOpacity>
              );
            })}
            {(older ? d.date : addDays(today, -6)) > floor ? (
              <TouchableOpacity onPress={() => pick(addDays(older ? d.date : addDays(today, -6), -1))} style={s.dateTab} accessibilityRole="button"><Text style={s.dateTabText}>{L.earlier}</Text></TouchableOpacity>
            ) : null}
          </ScrollView>

          {searchOpen ? (
            <View style={s.searchRow}>
              <Search size={14} color={colors.textTertiary} />
              <TextInput style={s.searchInput} placeholder={L.search} placeholderTextColor={colors.textTertiary} value={searchQuery} onChangeText={setSearchQuery} autoFocus />
              <TouchableOpacity onPress={() => { setSearchQuery(''); setSearchOpen(false); }} accessibilityRole="button" accessibilityLabel={C.sheet.close}><X size={16} color={colors.textTertiary} /></TouchableOpacity>
            </View>
          ) : (
            <View style={s.controlsRow}>
              <TouchableOpacity onPress={() => setSearchOpen(true)} style={s.searchTrigger} accessibilityRole="button" accessibilityLabel={L.search}>
                <Search size={14} color={searchQuery ? colors.cyan : colors.textTertiary} />
                {searchQuery ? <Text style={s.searchActiveText}>{searchQuery}</Text> : null}
              </TouchableOpacity>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterRow} contentContainerStyle={s.filterRowContent}>
                <SessionFilter value={sessionFilter} onChange={k => { setExpanded(null); setSessionFilter(k); }} />
              </ScrollView>
              <Text style={s.drawCount}>{filtered.length}</Text>
              <TouchableOpacity onPress={() => setClusterView(v => !v)} style={[s.filterBtn, clusterView && s.filterBtnActive]} accessibilityRole="button" accessibilityState={{ selected: clusterView }}>
                <Text style={[s.filterText, clusterView && s.filterTextActive]}>{L.clusters}</Text>
              </TouchableOpacity>
            </View>
          )}
          {note ? <Text accessibilityRole="alert" style={[s.headerSub, { textAlign: 'center', paddingVertical: 6, color: colors.cyan }]}>{note}</Text> : null}

          <ScrollView style={s.flatList} contentContainerStyle={s.list}>
            {processed.length > 0 ? (
              stats.hits > 0 ? (
                <HitHeroBand
                  when={label(d.date).toUpperCase()}
                  items={hitItems.map<HitHeroItem>(x => ({ combo: ours(x), hitResult: x.result_digits, hitType: x.match_type, jurisdiction: x.jurisdiction, session: x.session, scope: x.scope, rank: x.rank }))}
                  onItemPress={it => { const x = hitItems.find(h => ours(h) === it.combo && h.jurisdiction === it.jurisdiction && h.session === it.session && h.scope === it.scope); if (x) open(x); }}
                />
              ) : (
                <View style={[s.missCard, { borderColor: d.date === today ? colors.purple + '55' : colors.border }]}>
                  <Text style={[s.missEyebrow, { color: d.date === today ? colors.purple : colors.textTertiary }]}>{d.date === today ? L.comingUp : L.nothing}</Text>
                  <Text style={s.missLine}>{!d.inRecord ? L.notInRecord : d.date === today ? L.comingLine : L.nothingLine}</Text>
                  {d.inRecord && daysMatched > 0 ? <Text style={s.missSub}>{L.last7.replace('{n}', String(daysMatched))}</Text> : null}
                </View>
              )
            ) : null}

            {clusterView ? (
              clustered.length === 0 ? (
                <View style={{ padding: 32, alignItems: 'center' }}><Text style={{ color: colors.textTertiary, fontSize: 13 }}>{L.noCluster}</Text></View>
              ) : clustered.map(c => (
                <View key={c.set} style={[s.card, c.hits > 0 && s.cardHit]}>
                  <View style={[s.strip, { backgroundColor: c.hits > 0 ? colors.cyan : colors.bgElevated }]} />
                  <View style={s.cardInner}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ fontSize: 16, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 2 }}>{c.set}</Text>
                      <View style={{ flex: 1 }} />
                      {c.hits > 0 ? (
                        <View style={{ backgroundColor: colors.cyan + '22', borderWidth: 1, borderColor: colors.cyan + '55', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                          <Text style={{ fontSize: 10, fontWeight: '900', color: colors.cyan }}>{L.clusterMatch.replace('{n}', String(c.hits))}</Text>
                        </View>
                      ) : null}
                      <Text style={{ fontSize: 11, color: colors.textTertiary }}>{L.clusterDraws.replace('{n}', String(c.draws))}</Text>
                    </View>
                    <Text style={{ fontSize: 11, color: colors.textTertiary, marginTop: 4 }}>{L.orders}{c.digits.join(' · ')}</Text>
                  </View>
                </View>
              ))
            ) : filtered.length === 0 ? (
              <View style={{ padding: 40, alignItems: 'center', gap: 8 }}>
                <Calendar size={36} color={colors.textTertiary} />
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{L.empty}</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center' }}>{mine && d.rows.length > 0 ? A.resultsMineNone : C.resultsNone}</Text>
              </View>
            ) : (['midday', 'evening'] as const).map(part => {
              const rows = filtered.filter(r => r.session === part);
              const color = colors[SESSION_COLOR_KEYS[part]];
              return rows.length === 0 ? null : (
                <View key={part}>
                  <View style={s.sectionHeader}>
                    <Text style={[s.dot, { color }]}>●</Text>
                    <Text style={s.sectionIcon}>{SESSION_ICONS[part]}</Text>
                    <Text style={[s.sectionText, { color }]}>{L.section.replace('{PART}', part.toUpperCase())}</Text>
                    <Text style={s.sectionCount}>{L.sectionCount.replace('{n}', String(rows.length))}</Text>
                  </View>
                  {rows.map(card)}
                </View>
              );
            })}
            {processed.length > 0 ? summary(open) : null}
          </ScrollView>
        </>
      ) : failed ? (
        <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
      ) : (
        <View style={{ paddingHorizontal: theme.layout.screenInset, paddingTop: 12 }}><NeonSkeleton variant="row" count={8} /></View>
      )}

      <Modal transparent visible={statsOpen} animationType="slide" onRequestClose={() => setStatsOpen(false)}>
        <Pressable style={ss.backdrop} onPress={() => setStatsOpen(false)}>
          <Pressable style={ss.sheet} onPress={e => e.stopPropagation()}>
            <View style={ss.handle} />
            <View style={ss.headerRow}>
              <Text style={ss.heading}>{d ? longDay(d.date) : ''}</Text>
              <TouchableOpacity onPress={() => setStatsOpen(false)} accessibilityRole="button" accessibilityLabel={C.sheet.close}><X size={20} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <Text style={ss.sectionTitle}>{L.statsSession}</Text>
            <View style={ss.grid}>
              <View style={ss.cell}><Text style={[ss.cellNum, { color: colors.gold }]}>{stats.mid}</Text><Text style={ss.cellLabel}>{L.statsMid}</Text></View>
              <View style={ss.cell}><Text style={[ss.cellNum, { color: colors.purple }]}>{stats.eve}</Text><Text style={ss.cellLabel}>{L.statsEve}</Text></View>
            </View>
            <Text style={ss.sectionTitle}>{L.totals}</Text>
            <View style={ss.bigRow}>
              <View style={ss.bigStat}><Text style={[ss.bigNum, { color: colors.text }]}>{stats.total}</Text><Text style={ss.bigLabel}>{L.totalDraws}</Text></View>
              <View style={ss.divider} />
              <View style={ss.bigStat}><Text style={[ss.bigNum, { color: colors.cyan }]}>{stats.hits}</Text><Text style={ss.bigLabel}>{L.zk6Matches}</Text></View>
            </View>
            {d && d.followed.length > 0 ? (
              <>
                <Text style={ss.sectionTitle}>{L.states}</Text>
                <View accessibilityRole="radiogroup" style={ss.grid}>
                  {([[false, A.resultsMine], [true, A.resultsAll]] as const).map(([v, text]) => (
                    <TouchableOpacity key={text} accessibilityRole="radio" accessibilityState={{ checked: all === v }} onPress={() => setAll(v)} style={[ss.cell, all === v && { borderColor: colors.cyan, backgroundColor: colors.cyan + '18' }]}>
                      <Text style={[ss.cellLabel, { marginTop: 0, fontSize: 13, fontWeight: '800', color: all === v ? colors.cyan : colors.textSecondary }]}>{text}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            <View style={[ss.grid, { marginTop: 6 }]}>
              {([[L.record, '/track-record'], [L.replayAll, '/replay']] as const).map(([text, path]) => (
                <TouchableOpacity key={path} accessibilityRole="link" onPress={() => { setStatsOpen(false); go(path)(); }} style={ss.cell}>
                  <Text style={[ss.cellLabel, { marginTop: 0, fontSize: 12, fontWeight: '800', color: colors.cyan }]}>{text}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal transparent visible={summaryOpen} animationType="slide" onRequestClose={() => setSummaryOpen(false)}>
        <Pressable style={ss.backdrop} onPress={() => setSummaryOpen(false)}>
          <Pressable style={ss.sheet} onPress={e => e.stopPropagation()}>
            <View style={ss.handle} />
            <View style={ss.headerRow}>
              <Text style={ss.heading}>{d ? longDay(d.date) : ''}</Text>
              <TouchableOpacity onPress={() => setSummaryOpen(false)} accessibilityRole="button" accessibilityLabel={C.sheet.close}><X size={20} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>{summary(x => { setSummaryOpen(false); open(x); })}</ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const makeHs = (colors: ColorTokens) => StyleSheet.create({
  container: { backgroundColor: colors.card, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 14, marginHorizontal: 12, gap: 10 },
  title: { fontSize: 12, fontWeight: '900', color: colors.text, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold, marginBottom: 4 },
  sub: { fontSize: 12, color: colors.textTertiary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border + '55' },
  combo: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 3, minWidth: 64 },
  main: { fontSize: 12, color: colors.textSecondary },
  sub2: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
});
const makeSs = (colors: ColorTokens) => StyleSheet.create({
  // scrim stays dark in both modes (LIGHT-01)
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 36, gap: 12, borderTopWidth: 1.5, borderColor: colors.purple + '44' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 18, fontWeight: '900', color: colors.text },
  sectionTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 6 },
  grid: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  cellNum: { fontSize: 22, fontFamily: theme.typography.fontFamily.monoBold, fontWeight: '900' },
  cellLabel: { fontSize: 10, color: colors.textSecondary, marginTop: 4 },
  bigRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingVertical: 14 },
  bigStat: { flex: 1, alignItems: 'center' },
  bigNum: { fontSize: 26, fontFamily: theme.typography.fontFamily.monoBold, fontWeight: '900' },
  bigLabel: { fontSize: 10, color: colors.textTertiary, marginTop: 4 },
  divider: { width: 1, height: 30, backgroundColor: colors.border },
});
const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // header
  // header layout moved to components/ScreenHeader.tsx (design.md step 3).
  // The opaque `backgroundColor: colors.bgElevated` on the gradient view was likely
  // hiding the gradient on some platforms — fixed in passing.
  headerTitle: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 26, fontFamily: theme.typography.fontFamily.bold },
  headerWhite: { color: colors.text },
  headerCyan:  { color: colors.cyan },
  headerSub:   { fontSize: 11, color: colors.textTertiary, marginTop: 3, fontFamily: theme.typography.fontFamily.mono },
  overflowBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },

  // date tabs
  dateTabs: { flexShrink: 0, maxHeight: 46, backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.border },
  dateTabsContent: { paddingHorizontal: theme.layout.screenInset, paddingVertical: 6, gap: 8 },
  dateTab: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: theme.borderRadius.pill, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border, position: 'relative' },
  dateTabActive: { backgroundColor: colors.purple + '22', borderColor: colors.purple + '88' },
  dateTabText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.mono },
  dateTabTextActive: { color: colors.purple, fontWeight: '700' },
  // E4: hit-count dots — absolute-positioned top-right of each date tab.
  tabDot: {
    position: 'absolute',
    top: 4,
    right: 6,
    width: 5,
    height: 5,
    borderRadius: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 3,
  },
  tabDotSecondary: { right: 13 },

  // controls strip (collapsed default)
  controlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: theme.layout.screenInset, paddingVertical: 8, backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.border },
  searchTrigger: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: theme.borderRadius.pill, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border, maxWidth: 120 },
  searchActiveText: { fontSize: 11, color: colors.cyan, fontFamily: theme.typography.fontFamily.mono, maxWidth: 80 },
  filterRow: { flex: 1, flexShrink: 0, maxHeight: 32 },
  filterRowContent: { gap: 4, alignItems: 'center' },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 5, borderRadius: theme.borderRadius.pill, backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  filterBtnActive: { backgroundColor: colors.cyan + '18', borderColor: colors.cyan + '66' },
  filterIcon: { fontSize: 11 },
  filterText: { fontSize: 10, fontWeight: '600', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.mono },
  filterTextActive: { color: colors.cyan, fontWeight: '700' },
  drawCount: { fontSize: 11, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold, fontWeight: '700', flexShrink: 0 },

  // search expanded
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: theme.layout.screenInset, marginVertical: 8, backgroundColor: colors.surface2, borderRadius: theme.borderRadius.card, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.cyan + '55' },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: colors.text, fontFamily: theme.typography.fontFamily.mono },

  // section header in list
  sectionHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.layout.screenInset, paddingVertical: 10, gap: 6 },
  dot: { fontSize: 7 },
  sectionIcon: { fontSize: 14 },
  sectionText: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },
  sectionCount: { fontSize: 10, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },

  // list/loading
  flatList: { flex: 1 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: colors.textTertiary },
  list: { paddingBottom: 40 },

  // card
  card: { flexDirection: 'row', backgroundColor: colors.surface2, marginHorizontal: theme.layout.screenInset, marginBottom: 8, borderRadius: theme.borderRadius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardHit: { backgroundColor: colors.cyan + '0d', borderColor: colors.cyan + '55' },
  strip: { width: 6 },
  cardInner: { flex: 1, padding: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 },
  statePill: { width: 38, height: 38, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, marginRight: 8 },
  stateText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  gameInfo: { flex: 1 },
  gameName: { fontSize: 13, fontWeight: '700', color: colors.text, fontFamily: theme.typography.fontFamily.medium },
  hitBadge: { marginTop: 4, backgroundColor: colors.cyan + '18', borderWidth: 1, borderColor: colors.cyan + '55', borderRadius: theme.borderRadius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  hitBadgeText: { fontSize: 9, fontWeight: '900', color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.5 },
  shareBtn: { marginTop: 4, backgroundColor: colors.cyan + '22', borderWidth: 1, borderColor: colors.cyan + '55', borderRadius: 8, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  shareBtnText: { fontSize: 13, fontWeight: '900', color: colors.cyan },
  // E2: chevron column — replaces BOX/PBR/DGC operator-speak signal column.
  chevronBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6,
    gap: 1,
  },
  chevronLabel: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.6,
    color: colors.cyan + 'aa',
    fontFamily: theme.typography.fontFamily.monoBold,
  },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sessionIcon: { fontSize: 13 },
  sessionText: { fontSize: 11, fontWeight: '600' },
  resultDigits: { fontSize: 30, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 8 },
  // the day's no-match card (the app's MissDayCard, in the member's words)
  missCard: { marginHorizontal: theme.layout.screenInset, marginTop: 12, marginBottom: 4, padding: 14, borderRadius: theme.borderRadius.lg, borderWidth: 1, backgroundColor: colors.card, gap: 6 },
  missEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },
  missLine: { fontSize: 14, fontWeight: '700', color: colors.text },
  missSub: { fontSize: 12, color: colors.textSecondary },
});
