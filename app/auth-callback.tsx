/**
 * MKT-108 M2 — where a sign-in link lands (web only). Reads the session from
 * the address, stores it, wipes it from the address bar, and opens the Account.
 * Anything else shows the one ruled line: the link has expired or was used.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { claimKeyFromUrl, getHomeStream, getSession, saveSession, sessionFromUrl } from '@/lib/memberAuth';
import { MEMBER_HOME, WEB_MEMBER, markSeen, takeNext } from '@/lib/webMember';

export default function AuthCallback() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let live = true;
    (async () => {
      try {
        const claim = WEB_MEMBER ? claimKeyFromUrl(window.location.href) : null;
        const s = sessionFromUrl(window.location.href, Date.now());
        // The tokens must not stay in the address bar or the browser history.
        window.history.replaceState(null, '', window.location.pathname);
        if (!s) { if (live) setFailed(true); return; }
        await saveSession(s);
        markSeen(); // this browser has an account now: the sign-in page opens on "Sign in" next time
        if (claim) { if (live) router.replace(`/claim?k=${claim}` as never); return; }
        // P5.1: no state chosen yet = the first sign-in. Pick one, then Home. A failed look never holds up the sign-in.
        if (WEB_MEMBER && (await getHomeStream(s).catch(() => 'unknown')) === null) { takeNext(); if (live) router.replace('/my-account?first=1' as never); return; }
        // M5: in the member build, back to the address the visitor asked for, else home.
        if (live) router.replace((WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never);
      } catch {
        try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
        // LAUNCH-1 2a: a second tap on a used link, in a browser that is already signed in, goes in. No new link is needed.
        const here = await getSession().catch(() => null);
        if (!live) return;
        if (here) router.replace((WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never); else setFailed(true);
      }
    })();
    return () => { live = false; };
  }, []);

  return (
    <MemberPage title={C.signInTitle}>
      {failed ? (
        <View>
          <Text accessibilityRole="alert" style={[m.p, { marginTop: 24 }]}>{C.expired}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.replace('/sign-in' as never)} style={m.btn}>
            <Text style={m.btnText}>{C.newLink}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </MemberPage>
  );
}
