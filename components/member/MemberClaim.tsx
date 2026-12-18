/**
 * LAUNCH-1 6c: the page the Pro room's claim link opens, for a member whose account email is not the one they subscribed with.
 * Already Pro: it says so and asks for nothing. Otherwise it takes the Facebook name and sends it with the link's key.
 * Nothing here turns Pro on: the operator approves the claim in the console.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MEMBER_COPY } from '@/constants/memberCopy';
import { LINK, MemberPage, m } from '@/components/member/MemberPage';
import { claimByLink, getHomeStream, getSession } from '@/lib/memberAuth';
import { getAccess } from '@/lib/memberData';
import { MEMBER_HOME, takeNext } from '@/lib/webMember';

const C = MEMBER_COPY.claimPage;
export default function MemberClaim() {
  const { k } = useLocalSearchParams<{ k?: string }>();
  const key = typeof k === 'string' ? k : '';
  const [state, setState] = useState<'look' | 'ask' | 'sent' | 'on' | 'old'>('look');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // The first visit still picks a state, as after any first sign-in.
  const open = async () => {
    const s = await getSession().catch(() => null);
    const first = s ? (await getHomeStream(s).catch(() => 'unknown')) === null : false;
    takeNext();   // the address kept was this page: the state pick goes on to Home, not back here
    router.replace((first ? '/my-account?first=1' : MEMBER_HOME) as never);
  };
  useEffect(() => {
    let live = true;
    void (async () => {
      const s = await getSession().catch(() => null);
      const a = s ? await getAccess(s).catch(() => null) : null;
      if (!live) return;
      if (a?.pro) { setState('on'); await open(); return; }   // WEBAPP-UI-1 note 3: nothing to ask, so on to Home, where the line says Pro is on
      setState(key ? 'ask' : 'old');
    })();
    return () => { live = false; };
  }, [key]);
  const send = async () => {
    if (busy) return;
    if (name.trim().length < 2) { setErr(C.name); return; }
    setBusy(true); setErr('');
    try {
      const s = await getSession(); if (!s) { router.replace('/sign-in' as never); return; }
      const r = await claimByLink(s, key, name.trim());
      if (r === 'name') setErr(C.name); else setState(r === 'old_link' ? 'old' : (await getAccess(s).catch(() => null))?.pro ? 'on' : 'sent');
    } catch { setErr(MEMBER_COPY.unruled.claimFailed); } finally { setBusy(false); }
  };
  return (
    <MemberPage title={C.title}>
      <Text accessibilityRole="header" style={m.h1}>{C.title}</Text>
      {state === 'look' ? <ActivityIndicator color={LINK} style={{ marginTop: 24 }} /> : state === 'ask' ? (
        <>
          <Text style={m.p}>{C.line}</Text>
          <Text style={m.label}>{C.field}</Text>
          <TextInput accessibilityLabel={C.field} value={name} onChangeText={t => { setName(t); setErr(''); }} maxLength={80} autoComplete="name" autoCapitalize="words" onSubmitEditing={() => { void send(); }} style={m.input} />
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(); }} style={[m.btn, busy && { opacity: 0.6 }]}><Text style={m.btnText}>{C.send}</Text></TouchableOpacity>
        </>
      ) : <Text accessibilityRole="alert" style={m.p}>{state === 'on' ? C.on : state === 'sent' ? C.sent : C.old}</Text>}
      {state === 'look' ? null : <TouchableOpacity accessibilityRole="link" onPress={() => { void open(); }} style={m.linkRow}><Text style={m.link}>{C.open}</Text></TouchableOpacity>}
    </MemberPage>
  );
}
