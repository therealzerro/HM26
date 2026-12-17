/**
 * MKT-108 M2 — where a sign-in link lands (web only). Reads the session from
 * the address, stores it, wipes it from the address bar, and opens the Account.
 * Anything else shows the one ruled line: the link has expired or was used.
 *
 * ORDER 8c (scanner fix): the new email's button carries a one-time token hash after the #. The page clears it from the
 * address at once and shows one button ("Sign me in"); only that tap spends it. A mail scanner that opens the link runs
 * nothing that spends it. The old form (the session itself in the address) keeps working, so emails already sent still sign in.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { claimKeyFromUrl, getSession, MemberAuthError, sessionFromTokenHash, sessionFromUrl, tokenHashFromUrl } from '@/lib/memberAuth';
import { finishSignIn as finish, inIfSignedIn } from '@/lib/memberSignedIn';
import { WEB_MEMBER } from '@/lib/webMember';

/**
 * 8c: the waiting tap, held in memory only. The router keeps the address's # part in its own state and writes it back on
 * the next render, so clearing the address bar alone does not hold: the page also replaces its own route without the #.
 */
let pending: { hash: string; claim: string | null } | null = null;

export default function AuthCallback() {
  const [failed, setFailed] = useState(false);
  const [tap, setTap] = useState<{ hash: string; claim: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const alive = useRef(true);
  const live = () => alive.current;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    alive.current = true;
    (async () => {
      const claim = WEB_MEMBER ? claimKeyFromUrl(window.location.href) : null;
      const hash = tokenHashFromUrl(window.location.href);
      if (hash) {
        // 8c: read, then clear the address before anything else (the bar, then the router's own copy). Nothing is spent until the tap.
        window.history.replaceState(null, '', window.location.pathname);
        pending = { hash, claim };
        router.replace('/auth-callback' as never);
      }
      if (pending) {
        if (await getSession().catch(() => null)) { pending = null; await inIfSignedIn(live); return; }
        if (live()) setTap(pending);
        return;
      }
      try {
        const s = sessionFromUrl(window.location.href, Date.now());
        // The tokens must not stay in the address bar or the browser history.
        window.history.replaceState(null, '', window.location.pathname);
        if (!s) { if (live()) setFailed(true); return; }
        await finish(s, claim, live);
      } catch {
        try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
        if (!(await inIfSignedIn(live)) && live()) setFailed(true);
      }
    })();
    return () => { alive.current = false; };
  }, []);

  const onTap = async () => {
    if (!tap || busy) return;
    setBusy(true); setSaid(null);
    try {
      const s = await sessionFromTokenHash(tap.hash);
      pending = null;
      await finish(s, tap.claim, live);
    } catch (e) {
      const msg = e instanceof MemberAuthError ? e.message : C.tapFailed;
      if (msg === C.expired) { pending = null; if (!(await inIfSignedIn(live)) && live()) { setTap(null); setFailed(true); } }
      else if (live()) setSaid(msg);   // a network fault or too many tries: nothing was spent, the button stays
    } finally { if (live()) setBusy(false); }
  };

  return (
    <MemberPage title={tap ? C.tapTitle : failed ? C.expiredTitle : C.signInTitle}>
      {tap ? (
        <View>
          <Text accessibilityRole="header" style={m.h1}>{C.tapTitle}</Text>
          {said ? <Text accessibilityRole="alert" style={m.err}>{said}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void onTap(); }} style={[m.btn, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.tapButton}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {failed ? (
        <View>
          <Text accessibilityRole="header" style={m.h1}>{C.expiredTitle}</Text>
          <Text accessibilityRole="alert" style={m.p}>{C.expired}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.replace('/sign-in' as never)} style={m.btn}>
            <Text style={m.btnText}>{C.newLink}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </MemberPage>
  );
}
