/**
 * MKT-108 M2 — create an account or sign in (web only). Email in, link out. No password.
 * ONE request serves both: the link makes the account on first use and signs a member in after that.
 * Operator order 2026-12-15: the page said only "Sign in", so a new visitor saw no way to join. It now
 * has two faces of the same form (lib/webMember.ts signInMode): "Create your account" for a browser that
 * has never signed in here, "Sign in" for one that has, and one plain button to switch between them.
 * The link returns to /auth-callback on this same address.
 * Copy is ruled (constants/memberCopy.ts): no other text on this page.
 * Bot check (lib/botCheck.ts): adds no wording of ours; a refused check reads as the ruled "couldn't send" line.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { AccountClosed, CLOSED_ADDRESS, cleanEmail, getSession, MemberAuthError, requestSignInLink, sessionFromCode, takeEnded, validEmail, weekOpen } from '@/lib/memberAuth';
import { finishSignIn } from '@/lib/memberSignedIn';
import { MEMBER_HELP_EMAIL } from '@/constants/searchSite';
import { BOT_CHECK_ELEMENT_ID, botCheckToken, loadBotCheck } from '@/lib/botCheck';
import { afterPaint, takeFirstView } from '@/lib/memberFirst';
import { MEMBER_HOME, WEB_MEMBER, askedAddress, rememberAsked, rememberNext, rememberSrc, seenBefore, signUpSrc, signInMode, takeNext, type SignInMode } from '@/lib/webMember';
import { rosterAddress, takeRosterToken } from '@/lib/rosterFill';
import { slowMail } from '@/constants/slowMail';

/** LAUNCH-1 2a: a browser that is already signed in goes in, and no link is sent. */
async function goInIfSignedIn(): Promise<boolean> {
  if (!(await getSession().catch(() => null))) return false;
  router.replace((WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never);
  return true;
}

export default function SignIn() {
  const { out, next, mode: asked, src, closed, again } = useLocalSearchParams<{ closed?: string; out?: string; next?: string; mode?: string; src?: string; again?: string }>();
  useEffect(() => { if (WEB_MEMBER) rememberSrc(src); }, [src]);
  // M5: the address the visitor asked for, kept on this browser only (same host, checked in rememberNext).
  // WEBAPP-UI-1 note 3: the page opened with no such address forgets an older one, so a page asked for days ago is never where a
  // member lands. `again` is the same sign-in continued (a used or expired link), so it keeps what was asked.
  useEffect(() => { if (WEB_MEMBER && (typeof next === 'string' || !again)) rememberNext(typeof next === 'string' ? next : null); }, [next, again]);
  // The first draw (and the static file) is always "Create"; a returning browser flips to "Sign in" as the page wakes.
  const [mode, setMode] = useState<SignInMode>('create');
  useEffect(() => { setMode(signInMode({ mode: typeof asked === 'string' ? asked : null, out: typeof out === 'string' ? out : null, seen: seenBefore() })); }, [asked, out]);
  // Runs after the effect above, so the address asked for is already remembered.
  const creating = mode === 'create';
  // AUTH-ID-1: the offer's words, only while the operator's window is open. Asked after the page is drawn; any doubt = the plain button.
  const [week, setWeek] = useState(false);
  useEffect(() => { if (WEB_MEMBER) afterPaint(() => { void weekOpen().then(setWeek); }); }, []);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);   // SESSION-1
  const [err, setErr] = useState<string | null>(null);
  // ORDER 8c: the code from the email, typed under "Check your email". Same secret as the link: either one signs in.
  const [code, setCode] = useState('');
  const typed = code.length >= 6;
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const signInWithCode = async () => {
    if (busy || !sent) return;
    setBusy(true); setCodeErr(null);
    try { await finishSignIn(await sessionFromCode(sent, code), null); }
    catch (e: any) { if (e instanceof AccountClosed) { router.replace(CLOSED_ADDRESS as never); return; } setCodeErr(e instanceof MemberAuthError ? e.message : C.tapFailed); } finally { setBusy(false); }
  };

  const send = async (to: string) => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      if (await goInIfSignedIn()) return;
      const back = `${typeof window !== 'undefined' ? window.location.origin : ''}/auth-callback`;
      // Bot check (off unless the build carries a site key): one fresh token per send.
      // A bad address is refused before the visitor is asked to prove anything.
      let token: string | null = null;
      if (validEmail(to)) { try { token = await botCheckToken(); } catch { throw new MemberAuthError(C.sendFailed); } }
      await requestSignInLink(to, back, undefined, token, WEB_MEMBER ? signUpSrc() : null);
      setSent(cleanEmail(to));
      if (WEB_MEMBER) rememberAsked(cleanEmail(to));   // MAIL-DELAY-1: so a used or expired link can be replaced in one tap
    } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };

  // SPEED-01 step A: the early view in the page hands over what was typed, and a press of the button made before the app was ready.
  const field = useRef<TextInput>(null);
  // ROSTER-MAIL-1: from the email to Facebook Pro subscribers. Fills an empty box only; what the visitor typed is never replaced.
  useEffect(() => {
    const t = WEB_MEMBER ? takeRosterToken() : null;
    if (t) void rosterAddress(t).then(a => { if (a) setEmail(now => now || a); });
  }, []);
  useEffect(() => {
    void goInIfSignedIn().then(async went => {
      if (went) return;
      const was = await takeEnded();   // read before the early view below, whose "Create" must not win over it
      if (was) { setEnded(true); setMode('signin'); }
      afterPaint(() => {
        const first = takeFirstView();
        // MAIL-DELAY-1: from the "used or expired" page. That tap was the ask: the new link goes to the address this browser asked with.
        const back = WEB_MEMBER && again === '1' && !first?.send ? askedAddress() : null;
        if (back) { setMode('signin'); setEmail(back); void send(back); return; }
        if (!first) return;
        if (first.mode && !was) setMode(first.mode);
        if (first.email) setEmail(first.email);
        if (first.send) void send(first.email); else if (first.focused) field.current?.focus();
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // CONSOLE-2: a blocked account. One line and the way to write to us; signing in with another address is one tap away.
  if (closed === '1') return (
    <MemberPage title={C.closed}>
      <Text accessibilityRole="header" style={m.h1}>{C.closed}</Text>
      <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`mailto:${MEMBER_HELP_EMAIL}`); }} style={m.linkRow}><Text style={m.link}>{C.closedHelp}</Text></TouchableOpacity>
      <Text selectable style={m.p}>{MEMBER_HELP_EMAIL}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => router.replace('/sign-in?mode=signin' as never)} style={m.linkRow}><Text style={m.link}>{C.closedOther}</Text></TouchableOpacity>
    </MemberPage>
  );

  return (
    <MemberPage title={sent ? (creating ? C.createSentTitle : C.sentTitle) : creating ? C.createTitle : C.signInTitle} tag={creating ? 'new' : 'signin'}>
      {sent ? (
        <View>
          <Text accessibilityRole="header" style={m.h1}>{creating ? C.createSentTitle : C.sentTitle}</Text>
          <Text style={m.p}>{C.sentBody.replace('{email}', sent)}</Text>
          <Text style={m.p}>{C.sentTip}</Text>
          {/* Nothing is filled until a code is typed (AUTH-ID-1). */}
          {/* ORDER 8c: the code box. The email says "Or type this code: {code}". */}
          <Text style={m.label} nativeID="code-label">{C.codeLabel}</Text>
          <TextInput
            value={code} onChangeText={t => setCode(t.replace(/[^0-9]/g, '').slice(0, 10))} onSubmitEditing={() => { void signInWithCode(); }}
            accessibilityLabel={C.codeLabel} accessibilityLabelledBy="code-label"
            keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} returnKeyType="go"
            style={m.input}
          />
          {codeErr ? <Text accessibilityRole="alert" style={m.err}>{codeErr}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy || code.length < 6 }} disabled={busy || code.length < 6} onPress={() => { void signInWithCode(); }} style={[m.btn, !typed && m.btnLine, busy && m.dim]}>
            <Text style={[m.btnText, !typed && m.btnLineText]}>{C.tapButton}</Text>
          </TouchableOpacity>
          <Text style={[m.p, { marginTop: 20 }]}>{C.sentHelp}</Text>
          {slowMail(sent) ? <Text style={[m.p, { fontWeight: '700' }]}>{C.slowMail}</Text> : null}
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          {/* The bot check draws itself here, right above the button, only if Cloudflare needs the visitor to act. */}
          <View nativeID={BOT_CHECK_ELEMENT_ID} style={{ marginTop: 12 }} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(sent); }} style={[m.linkRow, busy && { opacity: 0.6 }]}>
            <Text style={m.link}>{C.sendAgain}</Text>
          </TouchableOpacity>
          <View style={m.cross}>
            <Text style={[m.p, { marginBottom: 0 }]}>{C.wrongAddress}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setSent(null); setEmail(''); setErr(null); setCode(''); setCodeErr(null); }} style={m.linkRow}>
              <Text style={m.link}>{C.differentEmail}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View>
          {ended && !out ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 16, marginBottom: 0, fontWeight: '700' }]}>{C.ended}</Text> : null}
          {out ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 16, marginBottom: 0, fontWeight: '700' }]}>{C.signedOut}</Text> : null}
          <Text accessibilityRole="header" style={m.h1}>{creating ? C.createTitle : C.signInTitle}</Text>
          <Text style={m.p}>{creating ? C.createSub : C.signInSub}</Text>
          <Text style={m.label} nativeID="email-label">{C.emailLabel}</Text>
          <TextInput
            ref={field} value={email} onChangeText={setEmail} onSubmitEditing={() => { void send(email); }}
            accessibilityLabel={C.emailLabel} accessibilityLabelledBy="email-label"
            onFocus={() => { void loadBotCheck()?.catch(() => {}); }}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" inputMode="email" returnKeyType="send"
            style={m.input}
          />
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          {/* The bot check draws itself here, right above the button, only if Cloudflare needs the visitor to act. */}
          <View nativeID={BOT_CHECK_ELEMENT_ID} style={{ marginTop: 12 }} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(email); }} style={[m.btn, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{creating ? (week ? C.weekButton : C.createButton) : C.sendButton}</Text>
          </TouchableOpacity>
          {creating && week ? <Text style={[m.small, { textAlign: 'center' }]}>{C.weekLine}</Text> : null}
          <Text style={m.small}>{C.finePrint}</Text>
          {/* The other face of the same form. It only changes the words: either way the email link does the right thing. */}
          <View style={[m.cross, { marginTop: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' }]}>
            <Text style={[m.p, { marginBottom: 0 }]}>{creating ? C.haveAccountLead : C.newHereLead}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setMode(creating ? 'signin' : 'create'); setErr(null); }} style={m.linkRow}>
              <Text style={[m.link, { fontWeight: '700' }]}>{creating ? C.haveAccount : C.newHere}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </MemberPage>
  );
}
