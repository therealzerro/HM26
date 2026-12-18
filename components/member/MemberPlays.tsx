/**
 * WEB-2 section 4, CTA-2 item 2, WEBAPP-UI-1 note 2 — the member's own plays, Free and Pro, inside the My Numbers tab.
 *  - usePlayLog      one read for both parts below.
 *  - PlayingSection  the plays for today's draws and any later one.
 *  - PlayLog         every play: List, Calendar, By state, the totals and the sharing switch.
 * Grades come from the server, read each time (graded against the record's results; a late result re-grades by itself). The member's
 * own totals show here only, never as a selling line. Sharing to the ticker is asked once, at the first match, and is off by default.
 * Free reads the last 7 days; older plays are kept, counted in one covered row, and return with Pro.
 */
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { useMemberLoad } from '@/components/member/parts';
import { CoveredRow } from '@/components/member/ProCovered';
import { getLadderFacts } from '@/lib/ladder';
import { PlaySheet } from '@/components/member/PlaySheet';
import { SectionTitle } from '@/components/SectionTitle';
import { HOME_COPY } from '@/constants/memberHomeCopy';
import { LADDER } from '@/constants/ladder';
import { getSession } from '@/lib/memberAuth';
import { addDays, fmtShort } from '@/lib/memberData';
import { PLAY_COPY as P, PlayRefused, getPlayPrefs, getPlays, isMatch, playDraw, playTotals, playsByState, setPlayShare, type Play, type PlayPrefs } from '@/lib/memberPlays';

type ViewKind = 'list' | 'calendar' | 'states';
const M = HOME_COPY.mine;

export function usePlayLog() {
  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    try {
      const [plays, pr, facts] = await Promise.all([getPlays(ses, addDays(a.today_et, -120), addDays(a.today_et, 1)), getPlayPrefs(ses).catch(() => null), a.pro ? null : getLadderFacts(ses).catch(() => null)]);
      return { plays, prefs: pr, kept: facts?.plays_kept ?? 0, closed: null as string | null };
    } catch (e) {
      // not set up yet (web) or not here (phone app): say so plainly; any other failure is the usual retry
      if (e instanceof PlayRefused && e.status === 404) return { plays: [] as Play[], prefs: null, kept: 0, closed: e.message };
      throw e;
    }
  }, []);
  return { state, failed, reload };
}
export type PlayLogState = ReturnType<typeof usePlayLog>;

/** Today's plays and any logged for a later draw. The whole log is one tap on. */
export function PlayingSection({ log, onAll }: { log: PlayLogState; onAll: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [editing, setEditing] = useState<Play | null>(null);
  const { state, failed, reload } = log;
  const plays = state?.data.plays ?? [];
  const now = plays.filter(p => p.draw_date >= (state?.access.today_et ?? ''));
  return (
    <View style={s.section}>
      <View style={s.headRow}>
        <SectionTitle style={{ marginBottom: 0 }}>{M.playing}</SectionTitle>
        {state && !state.data.closed ? <TouchableOpacity onPress={onAll} style={s.textBtn} accessibilityRole="button"><Text style={s.link}>{M.allPlays}</Text></TouchableOpacity> : null}
      </View>
      {failed ? <TouchableOpacity onPress={() => { void reload(); }} style={s.card} accessibilityRole="button"><Text style={s.body}>{M.playsFailed}</Text><Text style={s.link}>{HOME_COPY.retry}</Text></TouchableOpacity>
        : !state ? <View style={[s.card, { minHeight: 48 }]} />
        : state.data.closed ? <View style={s.card}><Text style={s.small}>{state.data.closed}</Text></View>
        : (
          <>
            {now.length ? now.map(p => <PlayRow key={p.id} p={p} s={s} onEdit={() => setEditing(p)} />) : <View style={s.card}><Text style={s.small}>{M.noPlays}</Text></View>}
            {state.access.pro ? null : <Text style={s.small}>{M.playsFree(LADDER.logDays)}</Text>}
          </>
        )}
      {editing ? <PlaySheet digits={editing.digits} source={editing.source} play={editing} onClose={() => setEditing(null)} onSaved={() => { void reload(); }} /> : null}
    </View>
  );
}

/** Asked once, at the first match, on either part. Off unless the member says yes. */
export function useShare(log: PlayLogState) {
  const [prefs, setPrefs] = useState<PlayPrefs | null>(null);
  const [asking, setAsking] = useState(false);
  const pr = prefs ?? log.state?.data.prefs ?? null;
  const firstMatch = (log.state?.data.plays ?? []).some(p => isMatch(p.grade));
  React.useEffect(() => { if (pr && !pr.asked && firstMatch) setAsking(true); }, [pr, firstMatch]);
  const share = async (on: boolean) => { const ses = await getSession(); if (!ses) return; try { setPrefs(await setPlayShare(ses, on)); } catch { /* left as it was */ } setAsking(false); };
  return { pr, asking, share };
}
export type ShareState = ReturnType<typeof useShare>;

export function ShareAsk({ pr, asking, share }: ShareState) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  return (
      <Modal visible={asking} transparent animationType="fade" onRequestClose={() => { void share(false); }}>
        <Pressable style={s.scrim} onPress={() => { void share(false); }} />
        <View style={s.askWrap} pointerEvents="box-none">
          <View style={s.ask}>
            <Text accessibilityRole="header" style={s.askTitle}>{P.shareTitle}</Text>
            <Text style={s.body}>{P.shareAsk(pr?.tag ?? '')}</Text>
            <TouchableOpacity onPress={() => { void share(true); }} style={s.primary} accessibilityRole="button"><Text style={s.primaryText}>{P.shareYes}</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => { void share(false); }} style={s.ghost} accessibilityRole="button"><Text style={s.ghostText}>{P.shareNo}</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
  );
}

/** Every play the server reads back to this member. */
export function PlayLog({ log, sharing, onBack }: { log: PlayLogState; sharing: ShareState; onBack: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [view, setView] = useState<ViewKind>('list');
  const [editing, setEditing] = useState<Play | null>(null);
  const { state, reload } = log;
  const { pr, share } = sharing;
  if (!state) return null;
  const pro = state.access.pro;
  const plays = state.data.plays;
  const t = playTotals(plays);
  return (
    <>
      <View style={s.header}>
        <TouchableOpacity onPress={onBack} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Back"><ChevronLeft size={24} color={colors.text} /></TouchableOpacity>
        <Text accessibilityRole="header" style={s.title}>{P.title}</Text>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        {plays.length ? (
          <View style={s.card}>
            <Text style={s.totals}>{P.totals(t.n, t.straight, t.anyOrder)}</Text>
            <Text style={s.small}>{P.totalsNote}</Text>
          </View>
        ) : null}
        <View style={s.tabs} accessibilityRole="tablist">
          {(Object.keys(P.views) as ViewKind[]).map(k => (
            <TouchableOpacity key={k} onPress={() => setView(k)} style={[s.tab, view === k && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: view === k }}>
              <Text style={[s.tabText, view === k && s.tabTextOn]}>{P.views[k]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {plays.length === 0 ? <Text style={s.body}>{P.empty}</Text>
          : view === 'list' ? plays.map(p => <PlayRow key={p.id} p={p} s={s} onEdit={() => setEditing(p)} />)
          : view === 'calendar' ? <Calendar plays={plays} today={state.access.today_et} s={s} colors={colors} />
          : playsByState(plays).map(x => (
            <View key={x.code} style={s.row}><Text style={[s.rowMain, { flex: 1 }]}>{x.name}</Text><Text style={s.small}>{P.ofState(x.n, x.matched)}</Text></View>
          ))}
        {/* CTA-2 item 3: the 8th day. Only for a Free member who has older plays, with their own count. */}
        {!pro && state.data.kept > 0 ? <CoveredRow reach="log" label={P.kept(state.data.kept)} line={P.keptLine} /> : null}
        <View style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowMain}>{P.shareSetting}</Text>
            <Text style={s.small}>{pr?.share ? P.shareOn(pr.tag) : P.shareOff}</Text>
          </View>
          <Switch value={!!pr?.share} onValueChange={v => { void share(v); }} accessibilityLabel={P.shareSetting} style={{ minWidth: 52, minHeight: 44 }} />
        </View>
        <Text style={s.small}>{P.closeRule}</Text>
      </ScrollView>
      {editing ? <PlaySheet digits={editing.digits} source={editing.source} play={editing} onClose={() => setEditing(null)} onSaved={() => { void reload(); }} /> : null}
    </>
  );
}

type S = ReturnType<typeof makeS>;
function Mark({ g, s }: { g: Play['grade']; s: S }) {
  if (g === 'none') return null;   // WEBAPP-UI-2: no word on a miss; the row still shows what was drawn
  return <Text style={[s.mark, g === 'straight' ? s.markGold : g === 'any_order' ? s.markGreen : s.markPlain]}>{P.grade[g]}</Text>;
}
function PlayRow({ p, s, onEdit }: { p: Play; s: S; onEdit: () => void }) {
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Text style={s.digits}>{p.digits}</Text>
        <Text style={s.small}>{p.kind === 'straight' ? P.straight : P.anyOrder}</Text>
        <Mark g={p.grade} s={s} />
      </View>
      <Text style={s.rowMain}>{playDraw(p)} · {fmtShort(p.draw_date)}</Text>
      {isMatch(p.grade) ? <Text style={s.small}>{P.matched}</Text> : null}
      {p.results.length ? <Text style={s.small}>{P.drawn(p.results.join(' · '))}</Text> : null}
      {p.open ? <Text style={s.small}>{P.open}</Text> : null}
    </>
  );
  return p.open
    ? <TouchableOpacity onPress={onEdit} style={s.card} accessibilityRole="button" accessibilityLabel={`${p.digits}, ${playDraw(p)}, ${P.grade[p.grade]}`}>{body}</TouchableOpacity>
    : <View style={s.card}>{body}</View>;
}
function Calendar({ plays, today, s, colors }: { plays: readonly Play[]; today: string; s: S; colors: ColorTokens }) {
  const month = today.slice(0, 7);
  const first = new Date(month + '-01T12:00:00Z'), lead = first.getUTCDay();
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDay = new Map<string, Play[]>();
  for (const p of plays) (byDay.get(p.draw_date) ?? byDay.set(p.draw_date, []).get(p.draw_date)!).push(p);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  return (
    <View style={s.card}>
      <Text style={s.rowMain}>{first.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</Text>
      <View style={s.grid}>
        {cells.map((d, i) => {
          const ps = d ? byDay.get(d) ?? [] : [];
          const g = ps.some(p => p.grade === 'straight') ? colors.gold : ps.some(p => p.grade === 'any_order') ? colors.success : ps.length ? colors.textSecondary : null;
          return (
            <View key={i} style={s.cell} accessibilityLabel={d && ps.length ? `${d}: ${ps.length}` : undefined}>
              {d ? <Text style={[s.cellText, d === today && { fontWeight: '900' }]}>{Number(d.slice(8))}</Text> : null}
              {g ? <View style={[s.dot, { backgroundColor: g }]} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeS = (c: ColorTokens) => StyleSheet.create({
  section: { gap: 8, marginTop: 18 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  textBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '700', color: c.cyan },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: theme.layout.screenInset, paddingVertical: 12 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: c.text },
  content: { paddingHorizontal: theme.layout.screenInset, paddingBottom: 40, gap: 10, maxWidth: 720, width: '100%', alignSelf: 'center' },
  card: { gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  totals: { fontSize: 16, fontWeight: '800', color: c.text },
  body: { fontSize: 15, lineHeight: 22, color: c.text },
  small: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.border },
  tabOn: { borderColor: c.success, backgroundColor: c.success + '22' },
  tabText: { fontSize: 14, fontWeight: '700', color: c.textSecondary },
  tabTextOn: { color: c.success },
  digits: { fontSize: 24, fontWeight: '900', letterSpacing: 4, color: c.text },
  rowMain: { fontSize: 15, fontWeight: '700', color: c.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  mark: { fontSize: 11, fontWeight: '900', letterSpacing: 0.8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, overflow: 'hidden' },
  markGold: { color: c.gold, borderColor: c.gold },
  markGreen: { color: c.success, borderColor: c.success },
  markPlain: { color: c.textSecondary, borderColor: c.border },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%` as any, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  cellText: { fontSize: 14, color: c.text },
  dot: { width: 7, height: 7, borderRadius: 4 },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.success, paddingHorizontal: 14 },
  primaryText: { fontSize: 16, fontWeight: '900', color: c.background },
  ghost: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.border },
  ghostText: { fontSize: 15, fontWeight: '700', color: c.text },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  askWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  ask: { width: '100%', maxWidth: 420, gap: 12, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  askTitle: { fontSize: 18, fontWeight: '900', color: c.text },
});
