/**
 * GIFT-PRO-1: the one screen a gift link opens, after the sign-in. The server gives the days, once; this says what it answered.
 * The first visit still picks a state on the way to Home, as after any first sign-in.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { LINK, MemberPage, m } from '@/components/member/MemberPage';
import { getHomeStream, getSession, signOut } from '@/lib/memberAuth';
import { getAccess } from '@/lib/memberData';
import { GIFT_COPY as C, openGift, pendingGift, type GiftAnswer } from '@/lib/memberGift';
import { fmtProDate } from '@/lib/proStatus';
import { MEMBER_HOME, takeNext } from '@/lib/webMember';

type Seen = GiftAnswer | { state: 'look' | 'failed' | 'test' };
const words = (s: Seen): [string, string | null] => {
  const n = (t: string) => t.replace(/\{n\}/g, 'days' in s ? String(s.days) : '');
  switch (s.state) {
    case 'on': return [n(s.added ? C.added : C.on), (s.added ? C.addedEnds : C.ends).replace('{date}', fmtProDate(s.ends))];
    case 'waits': return [n(C.waits), n(C.waitsLine)];
    case 'other': return [C.other, C.otherLine];
    case 'used': return [C.used, C.usedLine];
    case 'cancelled': return [C.cancelled, C.askNew];
    case 'expired': return [C.expired, C.goneLine];
    case 'test': return [C.test, C.testLine];
    case 'failed': return [C.failed, null];
    case 'look': return [C.wait, null];
    default: return [C.bad, C.badLine];
  }
};

export default function MemberGift() {
  const [seen, setSeen] = useState<Seen>({ state: 'look' });
  const asked = useRef(false);   // one question a visit, however often the screen draws
  const ask = async () => {
    setSeen({ state: 'look' });
    try {
      const s = await getSession(), t = pendingGift();
      if (!s) { router.replace('/sign-in?next=%2Fgift' as never); return; }
      const a = t ? await openGift(s, t) : { state: 'bad' as const };
      if (a.state === 'on') await getAccess(s).catch(() => null);   // the app's own view of Pro, before Home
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
  const change = async () => { await signOut().catch(() => undefined); window.location.replace('/sign-in?mode=signin&next=%2Fgift'); };
  const [head, line] = words(seen);
  return (
    <MemberPage title={C.title}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={m.h1}>{head}</Text>
      {seen.state === 'look' ? <ActivityIndicator color={LINK} style={{ marginTop: 24 }} /> : null}
      {line ? <Text style={m.p}>{line}</Text> : null}
      {seen.state === 'on' ? <Text style={m.p}>{C.what}</Text> : null}
      {seen.state === 'failed' ? <TouchableOpacity accessibilityRole="button" onPress={() => { void ask(); }} style={m.btn}><Text style={m.btnText}>{C.again}</Text></TouchableOpacity> : null}
      {seen.state === 'other' ? <TouchableOpacity accessibilityRole="button" onPress={() => { void change(); }} style={m.btn}><Text style={m.btnText}>{C.change}</Text></TouchableOpacity> : null}
      {seen.state === 'look' ? null : seen.state === 'failed' || seen.state === 'other'
        ? <TouchableOpacity accessibilityRole="link" onPress={() => { void home(); }} style={m.linkRow}><Text style={m.link}>{C.home}</Text></TouchableOpacity>
        : <TouchableOpacity accessibilityRole="button" onPress={() => { void home(); }} style={m.btn}><Text style={m.btnText}>{C.home}</Text></TouchableOpacity>}
    </MemberPage>
  );
}
