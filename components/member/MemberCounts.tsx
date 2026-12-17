/**
 * CTA-2 item 10: the Counts tab of Pattern Explorer (Pro). One state at a time, every state, the full record. The state pages on the site
 * carry the short form; both count with lib/countTools.ts. The rows come from member_results, which gives Pro the whole record and Free
 * 45 days; this tab is only drawn for Pro.
 */
import { BoltLoader } from '@/components/member/Brand';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Chip, ChipRow, useAnalyticsStyles } from '@/components/analytics/analyticsShared';
import { streamName } from '@/components/member/parts';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { COUNT_LABEL, countTools, daysApart, type Part } from '@/lib/countTools';
import { getHomeStream, getSession } from '@/lib/memberAuth';
import { fmtDay, fmtShort, getResults, type ResultRow } from '@/lib/memberData';
import { useTheme } from '@/lib/theme';
import { STREAMS } from '@/site/streams';

const T = C.counts, FROM = '2026-04-09';
const CODES = STREAMS.map(x => x.code);
const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

export default function MemberCounts() {
  const { colors } = useTheme();
  const st = useAnalyticsStyles();
  const [code, setCode] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const kept = useRef(new Map<string, ResultRow[]>());
  const today = todayET();

  useEffect(() => {
    let live = true;
    void (async () => {
      setFailed(false);
      try {
        const s = await getSession();
        if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
        if (!code) {   // opens on the member's own state
          const home = await getHomeStream(s).catch(() => null);
          if (live) setCode(home && CODES.includes(home) ? home : CODES[0]);
          return;
        }
        const have = kept.current.get(code);
        if (have) { setRows(have); return; }
        setRows(null);
        const floor = new Date(Date.parse(`${today}T00:00:00Z`) - 400 * 86_400_000).toISOString().slice(0, 10);   // the server answers 400 days at a time
        const r = await getResults(s, floor > FROM ? floor : FROM, today, code);
        if (!live) return;
        kept.current.set(code, r); setRows(r);
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; };
  }, [code, turn, today]);

  const c = useMemo(() => (rows ? countTools(rows, today) : null), [rows, today]);
  const name = code ? streamName(code) : '';
  const part = (p: Part) => `${fmtShort(p.date)}, ${C.partLabel[p.session]}`;
  const since = c?.from ? fmtDay(c.from) : '';
  const label = <Text style={[st.cellDim, { marginBottom: 6 }]}>{COUNT_LABEL}</Text>;   // on every block, each time (Ledger 12/17 4:25 PM)
  const listOf = (title: string, x: { drawn: number; not: string[] }, all: number) => (
    <View style={st.card}>
      <Text style={st.sectionTitle}>{title}</Text>{label}
      <Text style={st.cell}>{fill(T.drawnOf, { n: x.drawn, all, from: since })}</Text>
      {x.not.length ? <><Text style={[st.label, { marginTop: 10 }]}>{T.notDrawn}</Text><Text style={[st.mono, { lineHeight: 22 }]}>{x.not.join('  ')}</Text></> : null}
    </View>
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <View style={st.card}>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${T.state}: ${name}`} onPress={() => setOpen(o => !o)}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={st.sectionTitle}>{name}</Text><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>{open ? T.close : T.change}</Text>
        </TouchableOpacity>
        {open ? <ChipRow>{CODES.map(x => <Chip key={x} label={streamName(x)} active={x === code} onPress={() => { setCode(x); setOpen(false); }} />)}</ChipRow> : null}
        {c?.from ? <Text style={st.cellDim}>{fill(T.window, { n: c.draws.toLocaleString('en-US'), from: since, to: fmtDay(c.to!) })}</Text> : null}
      </View>

      {failed ? <TouchableOpacity accessibilityRole="button" onPress={() => setTurn(t => t + 1)}><Text accessibilityRole="alert" style={st.error}>{C.patterns.failed}</Text></TouchableOpacity> : null}
      {!c && !failed ? <View style={{ paddingVertical: 24, alignItems: 'center' }}><BoltLoader /></View> : null}
      {c && !c.last ? <Text style={st.cell}>{T.none}</Text> : null}

      {c?.last ? (
        <>
          <View style={st.card}>
            <Text style={st.sectionTitle}>{T.after}</Text>{label}
            {c.after.map(a => (
              <View key={a.digits} style={{ marginBottom: 8 }}>
                <Text style={st.cell}>{fill(T.afterLast, { digits: a.digits, when: part(c.last!) })} {a.times.length ? fill(a.times.length === 1 ? T.afterOnce : T.afterTimes, { n: a.times.length }) : fill(T.afterNone, { from: since })}</Text>
                {a.times.map((x, i) => (
                  <View key={i} style={st.statRow}>
                    <Text style={[st.cellDim, { flex: 1 }]}>{part(x.at)}</Text>
                    <Text style={[st.cell, { flex: 1 }]}>{fill(T.then, { when: part(x.next) })}</Text>
                    <Text style={st.mono}>{x.next.digits.join(', ')}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>

          <View style={st.card}>
            <Text style={st.sectionTitle}>{T.digits}</Text>{label}
            {c.digitLast.map((d, i) => {
              const n = d ? daysApart(d, today) : 0;
              return (
                <View key={i} style={st.statRow}>
                  <Text style={[st.mono, { width: 40 }]}>{i}</Text>
                  <Text style={[st.cell, { flex: 1 }]}>{d ? fmtShort(d) : T.notOnRecord}</Text>
                  <Text style={st.cellDim}>{!d ? '' : n === 0 ? T.today : n === 1 ? T.yesterday : fill(T.daysAgo, { n })}</Text>
                </View>
              );
            })}
          </View>

          {listOf(T.doubles, c.doubles, 90)}
          {listOf(T.triples, c.triples, 10)}

          <View style={st.card}>
            <Text style={st.sectionTitle}>{T.pairs}</Text>{label}
            <Text style={[st.cellDim, { marginBottom: 6 }]}>{fill(T.pairsNote, { n: c.pairDraws })}</Text>
            <View accessible accessibilityLabel={c.pairs.flatMap((row, a) => row.map((n, b) => (b < a ? '' : `${a} and ${b}: ${n}`))).filter(Boolean).join(', ')}>
              {[null, ...c.pairs].map((row, a) => (
                <View key={a} style={{ flexDirection: 'row' }}>
                  {[null, ...Array.from({ length: 10 }, (_, b) => b)].map((b, j) => (
                    <Text key={j} style={[row && b !== null ? st.cell : st.mono, { flex: 1, textAlign: 'center', paddingVertical: 5, fontSize: 12 }]}>
                      {row === null ? (b ?? '') : b === null ? a - 1 : b < a - 1 ? '' : row[b]}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </View>

          <View style={st.card}>
            <Text style={st.sectionTitle}>{T.thisDate}</Text>{label}
            {c.thisDate.length === 0 ? <Text style={st.cell}>{fill(T.thisDateNone, { from: since })}</Text> : c.thisDate.map((p, i) => (
              <View key={i} style={st.statRow}><Text style={[st.cell, { flex: 1 }]}>{fmtDay(p.date)}, {C.partLabel[p.session]}</Text><Text style={st.mono}>{p.digits.join(', ')}</Text></View>
            ))}
          </View>
        </>
      ) : null}
      <Text style={{ fontSize: 10, lineHeight: 14, color: colors.textTertiary, marginTop: 12 }}>{C.pastNote}</Text>
    </ScrollView>
  );
}
