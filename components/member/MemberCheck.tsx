/**
 * MKT-108 M5 — Check a number (the member Signal Check).
 * Wording rules B1 and B2 (Ledger 2026-12-14) and the phone review of the same day
 * (change 1): for ANY three digits it returns something real, in this order: the
 * board line(s), then (only for a number on a board this member may see) the ZK6
 * score and the four readings, then how often it was drawn in the last 30 days and
 * its latest draw, then links. No verdict, no advice, counts only, no likelihood
 * words. The server decides everything shown here.
 */
import React, { useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m, INK } from '@/components/member/MemberPage';
import { Cells, MemberNav, go, streamName } from '@/components/member/parts';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { getSession } from '@/lib/memberAuth';
import { fmtDay, getAccess, readingPct, signalCheck, threeDigits, SCOPES, type SignalCheck } from '@/lib/memberData';

export default function MemberCheck() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ digits: string; r: SignalCheck; pro: boolean } | null>(null);

  const run = async () => {
    if (busy) return;
    const digits = threeDigits(text);
    if (!digits) { setErr(C.checkBad); return; }
    setBusy(true); setErr(null);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const [r, access] = await Promise.all([signalCheck(s, digits), getAccess(s).catch(() => null)]);
      setRes({ digits, r, pro: !!access?.pro });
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
        accessibilityLabel={C.checkLabel} accessibilityLabelledBy="digits-label" keyboardType="number-pad" inputMode="numeric" maxLength={3} returnKeyType="go" autoComplete="off" autoCorrect={false} spellCheck={false} enterKeyHint="go" style={m.input} />
      {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void run(); }} style={[m.btn, busy && { opacity: 0.6 }]}>
        <Text style={m.btnText}>{C.checkButton}</Text>
      </TouchableOpacity>

      {r && !r.allowed ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 24, fontWeight: '700' }]}>{C.checkFailed}</Text> : null}
      {r && r.allowed && res ? (
        <View style={m.card}>
          <Cells digits={res.digits} />
          {/* a. On a board open to this member: the board line(s), the score with its sentence, the four readings. */}
          <View style={{ marginTop: 16 }}>
            {boards.length === 0 ? <Text style={[m.p, { marginBottom: 0, fontWeight: '700' }]}>{C.notOnBoards}</Text>
              : boards.map(sc => <Text key={sc} style={[m.p, { marginBottom: 0, fontWeight: '700' }]}>{C.onBoard.replace('{board}', C.boardName[sc])}</Text>)}
          </View>
          {r.score != null ? (
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 16 }}>
                <Text style={{ color: INK, fontSize: 18, fontWeight: '700' }}>{C.scoreLabel}</Text>
                <Text style={{ color: INK, fontSize: 34, fontWeight: '800' }}>{r.score}</Text>
              </View>
              <Text style={m.small}>{C.scoreNote}</Text>
            </View>
          ) : null}
          {r.readings ? (Object.keys(C.readings) as (keyof typeof C.readings)[]).map(k => (
            <View key={k} style={m.row}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: INK, fontSize: 17 }}>{C.readings[k]}</Text>
                <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{readingPct(r.readings![k])}</Text>
              </View>
              <Text style={[m.small, { marginTop: 2 }]}>{C.readingLines[k]}</Text>
            </View>
          )) : null}
          {/* b. Always, from draws on record: counts only, with the past-draws note under them. */}
          {typeof r.drawn_30 === 'number' ? (
            <View style={{ marginTop: 20 }}>
              {r.drawn_30 > 0 ? <Text style={[m.p, { marginBottom: 4 }]}>{C.drawn30.replace('{n}', String(r.drawn_30))}</Text> : <Text style={[m.p, { marginBottom: 4 }]}>{C.none30}</Text>}
              {r.drawn_30 > 0 && r.latest ? <Text style={[m.p, { marginBottom: 4 }]}>{C.latest30.replace('{date}', fmtDay(r.latest.date)).replace('{State}', streamName(r.latest.stream)).replace('{Part}', C.partLabel[r.latest.session]).replace('{digits}', r.latest.digits)}</Text> : null}
              <Text style={[m.small, { marginTop: 4 }]}>{C.pastNote}</Text>
            </View>
          ) : null}
          {/* c. That number's page on the public site.  d. Pro only: Pattern Explorer. */}
          <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/number/${res.digits}/`); }} style={[m.linkRow, { marginTop: 8 }]}>
            <Text style={m.link}>{C.detailSite.replace('{number}', res.digits.split('').join('-'))}</Text>
          </TouchableOpacity>
          {res.pro ? <TouchableOpacity accessibilityRole="link" onPress={go('/patterns')} style={m.linkRow}><Text style={m.link}>{C.detailPattern}</Text></TouchableOpacity> : null}
        </View>
      ) : null}
      <Text style={m.small}>{C.foot}</Text>
    </MemberPage>
  );
}
