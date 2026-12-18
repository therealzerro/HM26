/** CTA-2 item 11: "Your week". At the top of My Numbers all week; on Home on Mondays. Nothing is drawn when there is nothing to say, or before its migration. */
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CoveredRow } from '@/components/member/ProCovered';
import { getSession } from '@/lib/memberAuth';
import { WEEK_COPY as W, getWeek, weekShows, type MemberWeek } from '@/lib/memberWeek';
import { useTheme, type ColorTokens } from '@/lib/theme';

const isMonday = () => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date()) === 'Mon';
const SHOWN = 8;

export function WeekCard({ mondayOnly = false }: { mondayOnly?: boolean }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [w, setW] = useState<MemberWeek | null>(null);
  const on = !mondayOnly || isMonday();
  useEffect(() => {
    if (!on) return;
    let live = true;
    void (async () => { try { const ses = await getSession(); if (!ses) return; const r = await getWeek(ses); if (live) setW(r); } catch { /* not set up yet, or the phone app: no card */ } })();
    return () => { live = false; };
  }, [on]);
  if (!on || !weekShows(w)) return null;
  if (!w.pro) return <CoveredRow reach="log" label={`${W.title}, ${W.range(w)}: ${W.plays(w)}`} line={W.locked} />;
  const draws = w.draws ?? [];
  return (
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.title}>{W.title}</Text>
      <Text style={s.small}>{W.range(w)}</Text>
      {w.plays > 0 ? <Text style={s.main}>{[W.plays(w), W.straight(w.straight ?? 0), W.any(w.any_order ?? 0)].join(' · ')}</Text> : <Text style={s.main}>{W.plays(w)}</Text>}
      {w.waiting ? <Text style={s.small}>{W.waiting(w.waiting)}</Text> : null}
      {(w.tracked ?? 0) > 0 ? <Text style={s.body}>{W.tracked(draws.length)}</Text> : null}
      {draws.slice(0, SHOWN).map((d, i) => <Text key={i} style={s.body}>{W.draw(d)}</Text>)}
      {draws.length > SHOWN ? <Text style={s.small}>{`And ${draws.length - SHOWN} more.`}</Text> : null}
      <Text style={s.small}>{W.note}</Text>
    </View>
  );
}
const makeS = (c: ColorTokens) => StyleSheet.create({
  card: { gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  title: { fontSize: 16, fontWeight: '800', color: c.text },
  main: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: c.text },
  body: { fontSize: 14, lineHeight: 21, color: c.text },
  small: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
});
