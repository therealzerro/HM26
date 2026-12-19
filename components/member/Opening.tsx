/**
 * OPEN-TIMES-1 (Ledger 12/19 5:25 AM): a board of today before it opens to this member, and the moment it does.
 *  - useBoardClock   reads the boards again by itself when one opens, so nobody reloads the page.
 *  - OpeningBoard    the line, the countdown, six covered tiles with their ZK6 scores, and both tiers' times as a plain fact.
 *  - useBoardOpenView  counts a board seen open: tier, board, minutes since it opened. Nothing about the member.
 * Every time comes from constants/openTimes.ts. The server sends no digit of a closed board, so none can be drawn here.
 * STAT-01: no line says a covered number or a high score is likelier to be drawn.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import { AnchorFrame } from '@/components/member/Brand';
import { CoveredBoard, PRO_COPY, useProSheet } from '@/components/member/ProCovered';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { theme } from '@/constants/theme';
import { getSession } from '@/lib/memberAuth';
import { getCoveredScores, type BoardState, type CoveredScore, type MatchRow, type Scope } from '@/lib/memberData';
import { agoMinutes, countdown, firstOpening, nextOpening, showsOpening, tierOf } from '@/lib/memberOpening';
import { openToMember } from '@/lib/memberClock';
import { useTheme } from '@/lib/theme';
import { countVisitEvent } from '@/lib/visitCount';

/** After the opening the read is asked again at these moments, in case this device's clock runs ahead of the server's. */
const TRIES = [600, 6_000, 20_000, 60_000, 150_000];
/** Looks again when the next board opens, on each quarter hour (a late board, a new day), and when a sleeping page wakes up past an opening. */
export function useBoardClock(pro: boolean | null, readAt: number, reload: () => unknown): void {
  const again = useRef(reload); again.current = reload;
  const read = useRef(readAt); read.current = readAt;
  useEffect(() => {
    if (pro === null) return;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const after = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
    const arm = () => {
      const at = nextOpening(pro, Date.now());
      after(Math.max(0, at - Date.now()), () => { for (const ms of TRIES) after(ms, () => { void again.current(); }); after(1_000, arm); });
    };
    arm();
    const quarter = setInterval(() => { if (Math.floor(Date.now() / 60_000) % 15 === 0) void again.current(); }, 60_000);
    const woke = () => { if (document.visibilityState === 'visible' && nextOpening(pro, read.current) <= Date.now()) void again.current(); };
    const doc = typeof document !== 'undefined' && !!document.addEventListener;
    if (doc) document.addEventListener('visibilitychange', woke);
    return () => { timers.forEach(clearTimeout); clearInterval(quarter); if (doc) document.removeEventListener('visibilitychange', woke); };
  }, [pro]);
}

const seen = new Set<string>();
/** One count a visit for each of today's boards drawn open. */
export function useBoardOpenView(pro: boolean, today: string, open: readonly Scope[]): void {
  const key = open.join();
  useEffect(() => {
    if (!today) return;
    for (const scope of key ? (key.split(',') as Scope[]) : []) {
      const id = `${today}|${scope}|${pro}`, min = agoMinutes(pro, today, scope, Date.now());
      if (seen.has(id) || min === null) continue;
      seen.add(id); countVisitEvent('board_open_view', { tier: tierOf(pro), board: scope, min: String(min) });
    }
  }, [pro, today, key]);
}

let kept: { key: string; rows: Promise<CoveredScore[]> } | null = null;
/** The scores of today's closed boards: one read, shared by the tiles on the screen. Not there = covered tiles with no score. */
function useCoveredScores(day: string): readonly CoveredScore[] {
  const [rows, setRows] = useState<readonly CoveredScore[]>([]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const s = await getSession(); if (!s) return;
      const key = `${day}|${s.access_token}|${Math.floor(Date.now() / 300_000)}`;
      if (kept?.key !== key) { kept = { key, rows: getCoveredScores(s) }; kept.rows.catch(() => { kept = null; }); }
      const got = await kept.rows; if (live && Array.isArray(got)) setRows(got.filter(r => r.slate_date === day));
    })().catch(() => { /* covered tiles without a score */ });
    return () => { live = false; };
  }, [day]);
  return rows;
}

/** "1:02:09" to the opening, once a second. */
function Countdown({ to }: { to: number }) {
  const { colors } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = to - now;
  return <Text testID="board-countdown" style={{ fontSize: 20, fontWeight: '900', color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, fontVariant: ['tabular-nums'] }}>{left > 0 ? C.opening.left.replace('{t}', countdown(left)) : C.opening.now}</Text>;
}

/** The line, the countdown and both tiers' times. Over the three boards on a wide screen, and at the head of one board elsewhere. */
export function OpeningHead({ pro, day }: { pro: boolean; day: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" testID="opening-line" style={{ fontSize: 17, lineHeight: 23, fontWeight: '900', color: colors.text }}>{pro ? C.opening.pro : C.opening.free}</Text>
      <Countdown to={firstOpening(pro, day)} />
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{C.opening.both}</Text>
    </View>
  );
}

/** One closed board: six covered tiles, each with its ZK6 score when the server gave it. `bare`: the head stands over the three already. */
export function OpeningBoard({ scope, day, pro, bare }: { scope: Scope; day: string; pro: boolean; bare?: boolean }) {
  const { colors } = useTheme();
  const open = useProSheet();
  const six = useCoveredScores(day).filter(r => r.scope === scope).sort((a, b) => a.rank - b.rank);
  const score = (i: number) => { const n = six.length === 6 ? six[i].energy_score : null; return n == null ? null : Math.min(100, Math.round(n)); };
  const list = six.length === 6 && six.every(r => r.energy_score != null) ? C.opening.scores.replace('{list}', [0, 1, 2, 3, 4, 5].map(score).join(', ')) : C.opening.tiles;
  const box = { borderRadius: 16, borderWidth: 1.5, borderColor: colors.premium + '88', backgroundColor: colors.surface, padding: 14, gap: 10 } as const;
  const body = (
    <>
      <Text style={{ fontSize: 13, fontWeight: '900', letterSpacing: 1.2, color: colors.textSecondary, textTransform: 'uppercase' }}>{C.board[scope]}</Text>
      {bare ? null : <OpeningHead pro={pro} day={day} />}
      <AnchorFrame>
        <View testID={`opening-tiles-${scope}`} accessibilityRole="image" accessibilityLabel={list} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[0, 1, 2, 3, 4, 5].map(i => {
            const n = score(i);
            return (
              <View key={i} style={{ flexBasis: '31%', flexGrow: 1, minHeight: 52, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(167,139,250,0.35)', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 4 }}>
                <Lock size={13} color="#C4B5FD" strokeWidth={2.6} />
                {n === null ? null : <><Text style={{ fontSize: 18, lineHeight: 21, fontWeight: '900', color: '#FFFFFF', fontFamily: theme.typography.fontFamily.monoBold }}>{n}</Text><Text style={{ fontSize: 9, lineHeight: 11, fontWeight: '700', color: 'rgba(255,255,255,0.78)' }}>{C.opening.tile}</Text></>}
              </View>
            );
          })}
        </View>
      </AnchorFrame>
      {six.length === 6 && !bare ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textTertiary }}>{C.scoreNote}</Text> : null}
    </>
  );
  // Free: a tap opens the Pro sheet, as on every covered board. Pro has nothing to open before the time.
  return pro ? <View style={box}>{body}</View> : <TouchableOpacity accessibilityRole="button" activeOpacity={0.9} onPress={() => open('board')} style={box}>{body}</TouchableOpacity>;
}

/**
 * The one answer for a covered board on Home, Slates, Results and the wide screen: the countdown while it has not opened to this member, the Pro frame
 * for a board Pro has and Free does not, null when neither is true (the screen then says "not posted yet" or "none").
 */
export function ClosedBoard({ st, waiting, scope, day, pro, at, finds, eveningToday, bare }: {
  st: BoardState | null | undefined; waiting: 'before' | 'notYet' | 'noBoard' | null; scope: Scope; day: string; pro: boolean; at: number; finds: readonly MatchRow[];
  /** yesterday's Evening board, read before it opens this morning */ eveningToday?: boolean; bare?: boolean }) {
  if (showsOpening(st, waiting, scope, pro, day, at)) return <OpeningBoard scope={scope} day={day} pro={pro} bare={bare} />;
  if (pro || st?.kind !== 'covered' || waiting !== 'before') return null;
  return <CoveredBoard finds={finds} title={C.board[scope]} origin="board" proOpen={openToMember(true, scope, day, at)} line={scope === 'midday' ? PRO_COPY.where.boardMidday : scope === 'evening' ? (eveningToday ? C.held.eveningLine : PRO_COPY.where.boardEvening) : C.covered.allday} />;
}
