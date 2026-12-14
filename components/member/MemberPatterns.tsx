/**
 * MKT-108 M5 — Pattern Explorer (Pro).
 * Wording rule B6 (Ledger 2026-12-14): counts and past matches only, with the
 * site's past-draws note. The server answers Pro only; a Free member who lands
 * here is sent to the Pro page and nothing is asked of the server.
 */
import React, { useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { MemberPage, m, INK, PAPER } from '@/components/member/MemberPage';
import { Cells, LoadFailed, MemberNav, streamName, useMemberLoad } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { fmtDay, getPattern, threeDigits, type Pattern, type PatternWindow } from '@/lib/memberData';

const toProPage = () => { if (typeof window !== 'undefined') window.location.replace(`${SEARCH_SITE_ORIGIN}/pro/`); else void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); };
const WINDOWS: [PatternWindow, keyof typeof C.patternWindow][] = [[30, 'd30'], [90, 'd90'], [null, 'all']];
const times = (n: number) => (n === 1 ? C.patternOnce : C.patternTimes.replace('{n}', n.toLocaleString('en-US')));

export default function MemberPatterns() {
  const { state, failed, reload } = useMemberLoad(async (_s, a) => { if (!a.pro) { toProPage(); return null; } return true; }, []);
  const [text, setText] = useState(''); const [win, setWin] = useState<PatternWindow>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ digits: string; r: Pattern } | null>(null);

  const run = async (w: PatternWindow = win, raw: string = text) => {
    if (busy) return;
    const digits = threeDigits(raw);
    if (!digits) { setErr(C.checkBad); return; }
    setBusy(true); setErr(null);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const r = await getPattern(s, digits, w);
      if (!r.allowed) { toProPage(); return; }
      setRes({ digits, r });
    } catch { setErr(C.patternFailed); } finally { setBusy(false); }
  };
  const pick = (w: PatternWindow) => { setWin(w); if (res) void run(w, res.digits); };

  const r = res?.r;
  return (
    <MemberPage title={C.patternTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.patternTitle}</Text>
      {state?.data ? (
        <View>
          <Text style={m.p}>{C.patternSub}</Text>
          <Text style={m.label} nativeID="pattern-digits">{C.checkLabel}</Text>
          <TextInput value={text} onChangeText={t => setText(t.replace(/[^0-9]/g, '').slice(0, 3))} onSubmitEditing={() => { void run(); }}
            accessibilityLabel={C.checkLabel} accessibilityLabelledBy="pattern-digits" keyboardType="number-pad" inputMode="numeric" maxLength={3} returnKeyType="go" autoComplete="off" autoCorrect={false} spellCheck={false} enterKeyHint="go" style={m.input} />
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {WINDOWS.map(([w, k]) => (
              <TouchableOpacity key={k} accessibilityRole="radio" accessibilityState={{ checked: win === w }} onPress={() => pick(w)}
                style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, borderWidth: 2, borderColor: INK, backgroundColor: win === w ? INK : 'transparent' }}>
                <Text style={{ color: win === w ? PAPER : INK, fontSize: 16, fontWeight: '700' }}>{C.patternWindow[k]}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void run(); }} style={[m.btn, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.patternButton}</Text>
          </TouchableOpacity>

          {r && res ? (
            <View style={m.card}>
              <Cells digits={res.digits} />
              <Text style={[m.small, { marginTop: 10 }]}>{C.patternSpan.replace('{from}', fmtDay(r.from!)).replace('{to}', fmtDay(r.to!))}</Text>
              <Text style={[m.p, { marginTop: 8, fontWeight: '700' }]}>
                {r.drawn === 0 ? C.patternNone : C.patternDrawn.replace('{n}', r.drawn!.toLocaleString('en-US')).replace('{total}', r.draws!.toLocaleString('en-US'))}
              </Text>
              {r.orders!.length > 0 ? (
                <View>
                  <Text accessibilityRole="header" style={m.h2}>{C.patternOrders}</Text>
                  {r.orders!.map(o => (
                    <View key={o.digits} style={[m.row, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                      <Cells digits={o.digits} /><Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{times(o.n)}</Text>
                    </View>
                  ))}
                  <Text accessibilityRole="header" style={m.h2}>{C.patternStreams}</Text>
                  {r.streams!.map(x => (
                    <View key={x.stream} style={[m.row, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }]}>
                      <Text style={{ color: INK, fontSize: 17, flex: 1 }}>{streamName(x.stream)}</Text>
                      <Text style={{ color: INK, fontSize: 15 }}>{times(x.n)} · {C.patternLast.replace('{date}', fmtDay(x.last))}</Text>
                    </View>
                  ))}
                  <Text accessibilityRole="header" style={m.h2}>{C.patternAppear}</Text>
                  {r.appearances!.map((x, i) => (
                    <View key={i} style={[m.row, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }]}>
                      <Text style={{ color: INK, fontSize: 16, flex: 1 }}>{fmtDay(x.date)} · {streamName(x.stream)} {C.partLabel[x.session]}</Text>
                      <Cells digits={x.digits} />
                    </View>
                  ))}
                  {r.drawn! > r.appearances!.length ? <Text style={m.small}>{C.patternAppearCap.replace('{shown}', String(r.appearances!.length)).replace('{n}', r.drawn!.toLocaleString('en-US'))}</Text> : null}
                </View>
              ) : null}
              <Text accessibilityRole="header" style={m.h2}>{C.patternBoards}</Text>
              {r.board_matches!.length === 0 ? <Text style={m.p}>{C.patternBoardsNone}</Text> : r.board_matches!.map((b, i) => (
                <Text key={i} style={[m.p, { marginBottom: 6 }]}>
                  {C.patternBoardLine.replace('{date}', fmtDay(b.date)).replace('{posted}', b.posted).replace('{board}', C.board[b.scope]).replace('{State}', streamName(b.stream))
                    .replace('{Part}', C.partLabel[b.session]).replace('{digits}', b.digits).replace('{how}', C.how[b.type === 'straight' ? 'straight' : 'box'])}
                </Text>
              ))}
              <Text style={m.small}>{C.pastNote}</Text>
            </View>
          ) : null}
          <Text style={m.small}>{C.foot}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
