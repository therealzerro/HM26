/**
 * MKT-108 M5 — the sign-in wall of the member web build. Sits above every data
 * provider in app/_layout.tsx, so a signed-out visitor loads no board, no
 * record and no result: only the sign-in page.
 *
 * Not the lock: the server decides what a signed-in member may read.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { getSession } from '@/lib/memberAuth';
import { afterPaint, takeFirstView } from '@/lib/memberFirst';
import { MEMBER_HOME, isPublicPath, signInAddress } from '@/lib/webMember';

export function MemberGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [seen, setSeen] = useState<{ path: string; signedIn: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getSession().then(s => { if (live) setSeen({ path, signedIn: !!s }); }, () => { if (live) setSeen({ path, signedIn: false }); });
    return () => { live = false; };
  }, [path]);

  const open = isPublicPath(path);
  // A verdict counts for the address it was reached on; "signed in" carries across addresses until re-checked.
  const verdict = seen && (seen.signedIn || seen.path === path) ? seen.signedIn : null;

  useEffect(() => {
    if (!open && verdict === false && typeof window !== 'undefined') {
      window.location.replace(signInAddress(window.location.pathname + window.location.search));
    }
  }, [open, verdict]);

  // The member build has no route at "/": a signed-in member lands on the member home.
  useEffect(() => { if (verdict === true && path === '/') router.replace(MEMBER_HOME as never); }, [verdict, path]);

  // SPEED-01 step A: the early frame in the page goes once a signed-in screen is drawn. (The sign-in page takes its own, with what was typed.)
  useEffect(() => { if (!open && verdict === true) afterPaint(() => { takeFirstView(); }); }, [open, verdict]);

  // BUG-192: one navigator for the sign-in pages and the app. Two (an outlet here, the app's stack below) meant the second one
  // started from nothing after a sign-in and forgot where the member was being sent (state pick, claim, the page asked for).
  // Coming from a sign-in page it also stays up while the new address is checked; signed out, the page leaves for /sign-in.
  const shown = useRef(false);
  const show = open || verdict === true || (verdict === null && shown.current);
  useEffect(() => { shown.current = show; }, [show]);
  return show ? <>{children}</> : <View style={{ flex: 1 }} />;
}
