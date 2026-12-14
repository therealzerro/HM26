/**
 * MKT-108 M5 — Check a number (the member Signal Check).
 * Wording rules B1 and B2 (Ledger 2026-12-14): the ZK6 score, the four readings
 * and one factual line about today's boards. No verdict, no advice in either
 * direction, no counts. The server decides everything shown here, including
 * which boards it will speak about (only ones this member may already see).
 */
import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m, INK } from '@/components/member/MemberPage';
import { Cells, MemberNav } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { readingPct, signalCheck, threeDigits, SCOPES, type SignalCheck } from '@/lib/memberData';

export default function MemberCheck() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ digits: string; r: SignalCheck } | null>(null);

  const run = async () => {
    if (busy) return;
    const digits = threeDigits(text);
    if (!digits) { setErr(C.checkBad); return; }
    setBusy(true); setErr(null);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      setRes({ digits, r: await signalCheck(s, digits) });
    } catch { setErr(C.checkFailed); } finally { setBusy(false); }
  };

  const r = res?.r;
  const boards = SCOPES.filter(sc => r?.on_boards?.includes(sc));
  return (
    <MemberPage title={C.checkTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.checkTitle}</Text>
      <Text style={m.label} nativeID="digits-label">{C.checkLabel}</Text>
      <TextInput value={text} onChangeText={t => setText(t.replace(/[^0-9]/g, '').slice(0, 3))} onSubmitEditing={() => { void run(); }}
        accessibilityLabel={C.checkLabel} accessibilityLabelledBy="digits-label" keyboardType="number-pad" inputMode="numeric" maxLength={3} returnKeyType="go" style={m.input} />
      {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void run(); }} style={[m.btn, busy && { opacity: 0.6 }]}>
        <Text style={m.btnText}>{C.checkButton}</Text>
      </TouchableOpacity>

      {r && !r.allowed ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 24, fontWeight: '700' }]}>{C.checkFailed}</Text> : null}
      {r && r.allowed && res ? (
        <View style={m.card}>
          <Cells digits={res.digits} />
          {r.score == null ? <Text style={[m.p, { marginTop: 16 }]}>{C.noScore}</Text> : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 16 }}>
              <Text style={{ color: INK, fontSize: 18, fontWeight: '700' }}>{C.scoreLabel}</Text>
              <Text style={{ color: INK, fontSize: 34, fontWeight: '800' }}>{r.score}</Text>
            </View>
          )}
          {r.score != null ? <Text style={m.small}>{C.scoreNote}</Text> : null}
          {r.readings ? (Object.keys(C.readings) as (keyof typeof C.readings)[]).map(k => (
            <View key={k} style={m.row}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: INK, fontSize: 17 }}>{C.readings[k]}</Text>
                <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{readingPct(r.readings![k])}</Text>
              </View>
              <Text style={[m.small, { marginTop: 2 }]}>{C.readingLines[k]}</Text>
            </View>
          )) : null}
          <View style={{ marginTop: 16 }}>
            {boards.length === 0 ? <Text style={[m.p, { marginBottom: 0, fontWeight: '700' }]}>{C.notOnBoards}</Text>
              : boards.map(sc => <Text key={sc} style={[m.p, { marginBottom: 0, fontWeight: '700' }]}>{C.onBoard.replace('{board}', C.boardName[sc])}</Text>)}
          </View>
        </View>
      ) : null}
      <Text style={m.small}>{C.foot}</Text>
    </MemberPage>
  );
}
