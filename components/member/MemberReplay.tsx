/**
 * MKT-108 M5 restore step 5 — the member Replay in the app's own form (operator ruling
 * 2026-12-14). Layout and styles are the app screen's (app/replay.tsx): back header, a section
 * per day, a card per board with its six numbers (matched ones filled) and the draws line.
 *
 * It differs from the app screen only in the ruled ways:
 *  1. every read goes through member_boards / member_matches / member_results;
 *  3. posted place reads 1st … 6th;
 *  5. posted boards only (plan 5c: no superseded board), and a board not open to the member
 *     shows the ruled line in its place.
 * Kept from the member page it replaces: the whole period open to the member, seven days at a
 * time, and ?date= to open on a day. A tap on a number opens the number sheet.
 */
import { BoltLoader } from '@/components/member/Brand';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { LoadingPhrase } from '@/components/LoadingPhrase';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MatchCard, MatchMark, tagged } from '@/components/member/Match';
import { MATCH_WORDS, matchLook, stripOrder } from '@/lib/memberMatch';
import { ShareBoard } from '@/components/member/Invite';
import { readBoardTimes } from '@/components/member/boardTimes';
import { boardPicture } from '@/lib/boardImage';
import { LoadFailed, useMemberLoad } from '@/components/member/parts';
import { openToMember } from '@/lib/memberClock';
import { addDays, boardState, clampDate, fmtShort, getBoards, getMatches, getResults, numberPath, waitingLine } from '@/lib/memberData';

const P = C.replay;
const SCOPE_ICON: Record<string, string> = { midday: '☀️', evening: '🌙', allday: '◈' };
const SCOPE_LABEL: Record<string, string> = { midday: 'Midday', evening: 'Evening', allday: 'All Day' };
const ORDER = ['midday', 'evening', 'allday'] as const;
const short = fmtShort;
const dayLabel = (date: string, today: string) => (date === today ? C.ledger.today : date === addDays(today, -1) ? C.ledger.yesterday
  : fmtShort(date));
const count = (n: number) => (n === 0 ? P.zero : n === 1 ? P.one : P.many.replace('{n}', String(n)));

export default function MemberReplay() {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const [step, setStep] = useState(0);

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const to = clampDate(addDays(clampDate(asked, a.history_from, a.today_et), step * 7), a.history_from, a.today_et);
    const from = addDays(to, -6) < a.history_from ? a.history_from : addDays(to, -6);
    const [boards, matches, draws, times] = await Promise.all([getBoards(ses, from, to), getMatches(ses, from, to), getResults(ses, from, to), readBoardTimes().catch(() => null)]);
    return { from, to, step, boards, matches, draws, times };
  }, [asked, step]);

  const a = state?.access;
  const d = state?.data;
  const today = a?.today_et ?? '';
  const days = useMemo(() => { const out: string[] = []; if (d) for (let x = d.to; x >= d.from; x = addDays(x, -1)) out.push(x); return out; }, [d]);
  const back = () => { if (router.canGoBack()) router.back(); else router.replace('/slates' as never); };

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={back} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.title}>{P.title}</Text>
          <Text style={s.subtitle}>{P.sub.replace('{period}', !d || d.to === today ? P.last7 : P.period.replace('{from}', short(d.from)).replace('{to}', short(d.to)))}</Text>
        </View>
      </View>

      {failed ? (
        <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
      ) : !state || !a || !d || d.step !== step ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <BoltLoader />
          <LoadingPhrase style={{ color: colors.textSecondary, fontSize: 12 }} phrases={[...P.loading]} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          {days.map(date => {
            const dayMatches = d.matches.filter(x => x.slate_date === date);
            return (
              <View key={date} style={s.daySection}>
                <View style={s.dayHeader}>
                  <Text style={s.dayLabel}>{dayLabel(date, today)}</Text>
                  {date >= addDays(today, -1) ? <Text style={s.dayDate}>{fmtShort(date)}</Text> : null}
                  {dayMatches.length > 0 ? <View style={s.dayHitsBadge}><Text style={s.dayHitsText}>🎯 {count(dayMatches.length)}</Text></View> : null}
                </View>
                {ORDER.map(scope => {
                  const st = boardState(scope, date, d.boards, a.pro, state.at);
                  const hits = dayMatches.filter(x => x.scope === scope);
                  const drew = d.draws.filter(r => r.date_et === date && (scope === 'allday' || r.session === scope));
                  return (
                    <View key={scope} style={s.scopeCard}>
                      <View style={s.scopeHeader}>
                        <Text style={s.scopeLabel}>{SCOPE_ICON[scope]} {SCOPE_LABEL[scope]}</Text>
                        <View style={{ flex: 1 }} />
                        {st.kind !== 'open' ? null : hits.length > 0 ? <Text style={s.scopeHitsBadge}>{count(hits.length)}</Text>
                          : <Text style={s.scopeMissedBadge}>{date === today ? C.replayNotGraded : P.zero}</Text>}
                      </View>
                      {st.kind === 'open' ? (
                        <>
                          <View style={s.picksGrid}>
                            {st.picks.map(p => {
                              const mine = hits.filter(x => x.rank === p.rank);
                              const str = mine.filter(x => x.match_type === 'straight').length; const box = mine.length - str;
                              const hit = str > 0 ? 'straight' : box > 0 ? 'box' : null;
                              return (
                                <TouchableOpacity key={p.rank} onPress={() => router.push(numberPath(p) as never)} activeOpacity={0.85} accessibilityRole="button"
                                  accessibilityLabel={`${C.posted[p.rank - 1]} ${p.posted_order}${hit ? `, ${MATCH_WORDS[hit].stamp}` : ''}`}
                                  {...tagged(hit ?? undefined)}
                                  style={[s.pickPill, hit === 'straight' && s.pickPillStraight, hit === 'box' && s.pickPillBox]}>
                                  <Text style={[s.pickRank, hit && { color: matchLook(hit, colors, scheme).ink }]}>{C.posted[p.rank - 1]}</Text>
                                  <Text style={[s.pickCombo, hit && { color: matchLook(hit, colors, scheme).ink }]}>{p.posted_order}</Text>
                                  {hit ? <MatchMark type={hit} size={12} color={matchLook(hit, colors, scheme).ink} /> : null}
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          {drew.length > 0 ? (
                            <Text style={s.drawsLine} numberOfLines={2}>
                              {P.drew}{drew.slice(0, 6).map(r => `${r.jurisdiction} ${r.result_digits}`).join(' · ')}{drew.length > 6 ? P.more.replace('{n}', String(drew.length - 6)) : ''}
                            </Text>
                          ) : <Text style={s.drawsLineEmpty}>{P.noDraws}</Text>}
                          <ShareBoard picture={boardPicture(scope, date, { boards: d.boards, matches: d.matches, results: d.draws, times: d.times }, state.at)} />
                        </>
                      ) : date === today && waitingLine(st, a.boards_today?.[scope]) !== 'before' ? (
                        // rulings item 1: today's line is the one that is true (not posted yet / none posted)
                        <Text style={s.drawsLineEmpty}>{waitingLine(st, a.boards_today?.[scope]) === 'notYet' ? (a.pro ? C.proNotYet : C.freeNotYet) : C.noBoard}</Text>
                      ) : st.kind === 'covered' ? (
                        <View style={{ gap: 6 }}>{stripOrder(hits).map((m, i) => <MatchCard key={i} m={m} pro={a.pro} />)}<Text style={s.drawsLine}>{a.pro ? C.coveredProSoon : C.covered[scope]}{a.pro ? null : <Text style={{ color: colors.gold, fontWeight: '900' }}>{` ${openToMember(true, scope, date, state.at) ? C.coveredPro : C.coveredProSoon}`}</Text>}</Text></View>
                      ) : (
                        <Text style={s.drawsLineEmpty}>{C.none}</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            {([[P.earlier, d.from > a.history_from, -1], [P.later, d.to < today, 1]] as const).map(([text, on, by]) => (
              <TouchableOpacity key={text} disabled={!on} onPress={() => setStep(x => x + by)} accessibilityRole="button" accessibilityState={{ disabled: !on }}
                style={[s.pickPill, { flex: 1, justifyContent: 'center', paddingVertical: 12, opacity: on ? 1 : 0.35 }]}>
                <Text style={[s.pickRank, { fontSize: 11, color: colors.cyan }]}>{text}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[s.drawsLine, { textAlign: 'center' }]}>{a.pro ? C.windowPro : C.windowFree}</Text>
          <Text style={[s.drawsLine, { textAlign: 'center' }]}>{C.equal}</Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  subtitle: { fontSize: 11, color: colors.textTertiary, marginTop: 2, fontFamily: theme.typography.fontFamily.mono },

  scroll: { padding: 14, paddingBottom: 32, gap: 14 },

  daySection: { gap: 8 },
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  dayLabel: { fontSize: 14, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  dayDate: { fontSize: 11, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  dayHitsBadge: { marginLeft: 'auto', backgroundColor: colors.gold + '22', borderWidth: 1, borderColor: colors.gold + '66', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  dayHitsText: { fontSize: 10, fontWeight: '900', color: colors.gold, fontFamily: theme.typography.fontFamily.monoBold },

  scopeCard: { backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border, gap: 8 },
  scopeHeader: { flexDirection: 'row', alignItems: 'center' },
  scopeLabel: { fontSize: 12, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.5 },
  scopeHitsBadge: { fontSize: 10, fontWeight: '900', color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold },
  scopeMissedBadge: { fontSize: 10, fontWeight: '700', color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold },

  picksGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pickPill: { minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.bgElevated, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1, borderColor: colors.border },
  pickPillBox: { backgroundColor: colors.success, borderColor: colors.success },
  pickPillStraight: { backgroundColor: colors.gold, borderColor: colors.gold },
  pickRank: { fontSize: 9, fontWeight: '900', color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold },
  pickCombo: { fontSize: 13, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 1 },
  pickHitMark: { fontSize: 11 },

  drawsLine: { fontSize: 10, color: colors.textSecondary, lineHeight: 14, fontFamily: theme.typography.fontFamily.mono },
  drawsLineEmpty: { fontSize: 10, color: colors.textTertiary, fontStyle: 'italic' },
});
