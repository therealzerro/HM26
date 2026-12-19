/**
 * MKT-108 M2 — where a sign-in link lands (web only). Reads the session from
 * the address, stores it, wipes it from the address bar, and opens the Account.
 * Anything else shows the one ruled line: the link has expired or was used.
 *
 * ORDER 8c (scanner fix): the new email's button carries a one-time token hash after the #. The page clears it from the
 * address before the router reads it (lib/memberReturn) and shows one button ("Sign me in"); only that tap spends it. A mail scanner that opens the link runs
 * nothing that spends it. The old form (the session itself in the address) keeps working, so emails already sent still sign in.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { AccountClosed, CLOSED_ADDRESS, claimKeyFromUrl, getSession, MemberAuthError, sessionFromTokenHash, sessionFromUrl } from '@/lib/memberAuth';
import { finishSignIn as finish, inIfSignedIn } from '@/lib/memberSignedIn';
import { clearPendingTap, pendingTap, takeReturnCode, type PendingTap } from '@/lib/memberReturn';
import { offerFromUrl } from '@/lib/pro7';
import { WEB_MEMBER, askedAddress } from '@/lib/webMember';

export default function AuthCallback() {
  const [failed, setFailed] = useState(false);
  const [askedTo, setAskedTo] = useState<string | null>(null);
  useEffect(() => { if (failed && WEB_MEMBER) setAskedTo(askedAddress()); }, [failed]);
  const [tap, setTap] = useState<PendingTap | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const alive = useRef(true);
  const live = () => alive.current;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    alive.current = true;
    (async () => {
      const claim = WEB_MEMBER ? claimKeyFromUrl(window.location.href) : null, offer = WEB_MEMBER ? offerFromUrl(window.location.href) : null;
      takeReturnCode();
      const waiting = pendingTap();
      if (waiting) {
        if (await getSession().catch(() => null)) { clearPendingTap(); await inIfSignedIn(live, waiting.offer); return; }
        if (live()) setTap(waiting);
        return;
      }
      try {
        const s = sessionFromUrl(window.location.href, Date.now());
        // The tokens must not stay in the address bar or the browser history.
        window.history.replaceState(null, '', window.location.pathname);
        // BUG-191: a reload after a finished sign-in has nothing in the address; someone already in goes in, not to "expired".
        if (!s) { if (!(await inIfSignedIn(live)) && live()) setFailed(true); return; }
        await finish(s, claim, live, offer);
      } catch (e) {
        try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
        if (e instanceof AccountClosed) { if (live()) router.replace(CLOSED_ADDRESS as never); return; }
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
      clearPendingTap();
      await finish(s, tap.claim, live, tap.offer);
    } catch (e) {
      if (e instanceof AccountClosed) { clearPendingTap(); if (live()) router.replace(CLOSED_ADDRESS as never); return; }
      const msg = e instanceof MemberAuthError ? e.message : C.tapFailed;
      if (msg === C.expired) { clearPendingTap(); if (!(await inIfSignedIn(live)) && live()) { setTap(null); setFailed(true); } }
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
          {/* MAIL-DELAY-1: when this browser asked for the link, the address is carried over and one tap sends the new one. */}
          {askedTo ? <Text style={m.p}>{C.expiredTo.replace('{email}', askedTo)}</Text> : null}
          <TouchableOpacity accessibilityRole="button" onPress={() => router.replace((askedTo ? '/sign-in?again=1' : '/sign-in') as never)} style={m.btn}>
            <Text style={m.btnText}>{C.newLink}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </MemberPage>
  );
}
