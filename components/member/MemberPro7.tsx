/**
 * PRO7-1: the one screen after a sign-in from the offer page. The server gives the 7 days, once per person (member_pro7_claim); this says what it answered.
 * The first visit still picks a state on the way to Home, as after any first sign-in.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LINK, MemberPage, m } from '@/components/member/MemberPage';
import { useProSheet } from '@/components/member/ProCovered';
import { PRO7_APP as C } from '@/constants/pro7Copy';
import { getHomeStream, getSession, type MemberSession } from '@/lib/memberAuth';
import { getAccess, memberRpc } from '@/lib/memberData';
import { pro7Ends, type Pro7Answer } from '@/lib/pro7';
import { MEMBER_HOME, takeNext } from '@/lib/webMember';

type Seen = Pro7Answer | { state: 'look' | 'failed' };
const words = (s: Seen): [string, string | null] => {
  switch (s.state) {
    case 'started': return [C.started, pro7Ends(s.ends)];
    case 'pro': return [C.pro, null];
    case 'used': return [C.used, C.usedLine];
    case 'ended': return [C.ended, C.endedLine];
    case 'look': return [C.wait, null];
    default: return [C.failed, null];
  }
};

export default function MemberPro7() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const openPro = useProSheet();
  const [seen, setSeen] = useState<Seen>({ state: 'look' });
  const asked = useRef(false);   // one question a visit, however often the screen draws
  const ask = async () => {
    setSeen({ state: 'look' });
    try {
      const s: MemberSession | null = await getSession();
      if (!s) { router.replace('/sign-in?next=%2Fpro7' as never); return; }
      const a = await memberRpc<Pro7Answer | null>(s, 'member_pro7_claim', { p_src: from === 'ig' || from === 'yt' ? from : 'pro7' });
      if (!a) throw new Error('no answer');
      if (a.state === 'started') await getAccess(s).catch(() => null);   // the app's own view of Pro, before Home
      setSeen(a);
    } catch { setSeen({ state: 'failed' }); }
  };
  useEffect(() => { if (!asked.current) { asked.current = true; void ask(); } }, []);
  const home = async () => {
    const s = await getSession().catch(() => null);
    const first = s ? (await getHomeStream(s).catch(() => 'unknown')) === null : false;
    takeNext();   // the address kept was this page
    router.replace((first ? '/my-account?first=1' : MEMBER_HOME) as never);
  };
  const [head, line] = words(seen), second = seen.state === 'failed' || seen.state === 'used';
  return (
    <MemberPage title={C.title}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={m.h1}>{head}</Text>
      {seen.state === 'look' ? <ActivityIndicator color={LINK} style={{ marginTop: 24 }} /> : null}
      {line ? <Text style={m.p}>{line}</Text> : null}
      {seen.state === 'started' ? <Text style={m.p}>{C.what}</Text> : null}
      {seen.state === 'failed' ? <TouchableOpacity accessibilityRole="button" onPress={() => { void ask(); }} style={m.btn}><Text style={m.btnText}>{C.again}</Text></TouchableOpacity> : null}
      {seen.state === 'used' ? <TouchableOpacity accessibilityRole="button" onPress={() => openPro('account')} style={m.btn}><Text style={m.btnText}>{C.seePro}</Text></TouchableOpacity> : null}
      {seen.state === 'look' ? null : second
        ? <TouchableOpacity accessibilityRole="link" onPress={() => { void home(); }} style={m.linkRow}><Text style={m.link}>{C.home}</Text></TouchableOpacity>
        : <TouchableOpacity accessibilityRole="button" onPress={() => { void home(); }} style={m.btn}><Text style={m.btnText}>{C.home}</Text></TouchableOpacity>}
    </MemberPage>
  );
}
