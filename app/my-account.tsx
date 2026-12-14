/**
 * MKT-108 M2 — the Account page (web only). Free status line (work order 6.8),
 * the member's state (4.7: picked on first login, stored on the profile), and
 * sign out. Copy is ruled (constants/memberCopy.ts): no other text, no price
 * and no Pro line until M3. Nothing here grants a role.
 * M5 (ruled): one link under the state line, "See {State} {Game} results".
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m, INK, GOLD } from '@/components/member/MemberPage';
import { getHomeStream, getSession, setHomeStream, signOut, type MemberSession } from '@/lib/memberAuth';
import { STREAMS } from '@/site/streams';

const CODES = STREAMS.map(s => s.code);
const sorted = [...STREAMS].sort((a, b) => a.name.localeCompare(b.name));

export default function MyAccount() {
  const [session, setSession] = useState<MemberSession | null | undefined>(undefined);
  const [home, setHome] = useState<string | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const s = await getSession();
    setSession(s);
    if (!s) { router.replace('/sign-in' as never); return; }
    try { setHome(await getHomeStream(s)); } catch (e: any) { setHome(null); setErr(String(e?.message ?? e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!session || !choice || busy) return;
    setBusy(true); setErr(null);
    try { await setHomeStream(session, choice, CODES); setHome(choice); setPicking(false); } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };
  const out = async () => { await signOut(); router.replace('/sign-in?out=1' as never); };

  if (!session || home === undefined) return <MemberPage title={C.accountTitle}>{null}</MemberPage>;
  const stream = STREAMS.find(s => s.code === home);

  if (!stream || picking) {
    const off = !choice || busy;
    return (
      <MemberPage title={C.pickTitle}>
        <Text accessibilityRole="header" style={m.h1}>{C.pickTitle}</Text>
        <Text style={m.p}>{C.pickSub}</Text>
        <View accessibilityRole="radiogroup">
          {sorted.map(s => {
            const on = choice === s.code;
            return (
              <TouchableOpacity key={s.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={s.name} onPress={() => setChoice(s.code)} style={[m.row, on && { backgroundColor: GOLD, borderRadius: 10, paddingHorizontal: 10 }]}>
                <Text style={{ color: INK, fontSize: 18, fontWeight: on ? '700' : '400' }}>{s.name}{s.covers ? ` (${s.covers.join(', ')})` : ''}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={() => { void save(); }} style={[m.btn, off && { opacity: 0.5 }]}>
          <Text style={m.btnText}>{C.save}</Text>
        </TouchableOpacity>
      </MemberPage>
    );
  }

  return (
    <MemberPage title={C.accountTitle}>
      <Text accessibilityRole="header" style={m.h1}>{C.accountTitle}</Text>
      <View style={m.card}><Text style={[m.p, { marginBottom: 0 }]}>{C.free}</Text></View>
      <Text style={[m.p, { marginTop: 24, marginBottom: 0 }]}>{C.stateLine.replace('{State}', stream.name).replace('{Game}', stream.game)}</Text>
      <TouchableOpacity accessibilityRole="link" onPress={() => { setChoice(home ?? null); setPicking(true); }} style={m.linkRow}><Text style={m.link}>{C.change}</Text></TouchableOpacity>
      {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
      <TouchableOpacity accessibilityRole="button" onPress={() => { void out(); }} style={[m.btn, m.btnPlain]}><Text style={m.btnText}>{C.signOut}</Text></TouchableOpacity>
    </MemberPage>
  );
}
