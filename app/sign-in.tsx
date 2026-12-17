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
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { cleanEmail, getSession, MemberAuthError, requestSignInLink, sessionFromCode, validEmail } from '@/lib/memberAuth';
import { finishSignIn } from '@/lib/memberSignedIn';
import { BOT_CHECK_ELEMENT_ID, botCheckToken, loadBotCheck } from '@/lib/botCheck';
import { afterPaint, takeFirstView } from '@/lib/memberFirst';
import { MEMBER_HOME, WEB_MEMBER, rememberNext, rememberSrc, seenBefore, signUpSrc, signInMode, takeNext, type SignInMode } from '@/lib/webMember';

/** LAUNCH-1 2a: a browser that is already signed in goes in, and no link is sent. */
async function goInIfSignedIn(): Promise<boolean> {
  if (!(await getSession().catch(() => null))) return false;
  router.replace((WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never);
  return true;
}

export default function SignIn() {
  const { out, next, mode: asked, src } = useLocalSearchParams<{ out?: string; next?: string; mode?: string; src?: string }>();
  useEffect(() => { if (WEB_MEMBER) rememberSrc(src); }, [src]);
  // M5: the address the visitor asked for, kept on this browser only (same host, checked in rememberNext).
  useEffect(() => { if (WEB_MEMBER && typeof next === 'string') rememberNext(next); }, [next]);
  // The first draw (and the static file) is always "Create"; a returning browser flips to "Sign in" as the page wakes.
  const [mode, setMode] = useState<SignInMode>('create');
  useEffect(() => { setMode(signInMode({ mode: typeof asked === 'string' ? asked : null, out: typeof out === 'string' ? out : null, seen: seenBefore() })); }, [asked, out]);
  // Runs after the effect above, so the address asked for is already remembered.
  const creating = mode === 'create';
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // ORDER 8c: the code from the email, typed under "Check your email". Same secret as the link: either one signs in.
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const signInWithCode = async () => {
    if (busy || !sent) return;
    setBusy(true); setCodeErr(null);
    try { await finishSignIn(await sessionFromCode(sent, code), null); }
    catch (e: any) { setCodeErr(e instanceof MemberAuthError ? e.message : C.tapFailed); } finally { setBusy(false); }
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
    } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };

  // SPEED-01 step A: the early view in the page hands over what was typed, and a press of the button made before the app was ready.
  const field = useRef<TextInput>(null);
  useEffect(() => {
    void goInIfSignedIn().then(went => {
      if (went) return;
      afterPaint(() => {
        const first = takeFirstView();
        if (!first) return;
        if (first.mode) setMode(first.mode);
        if (first.email) setEmail(first.email);
        if (first.send) void send(first.email); else if (first.focused) field.current?.focus();
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MemberPage title={creating ? C.createTitle : C.signInTitle} intro={sent ? undefined : (
      <View style={{ marginTop: 8 }}>
        <Text style={[m.p, { fontSize: 16, lineHeight: 24, marginBottom: 10 }]}>{C.canonical}</Text>
        {C.inside.map(line => (
          <View key={line} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FBBF24' }} /><Text style={[m.p, { fontSize: 16, lineHeight: 22, marginBottom: 0 }]}>{line}</Text>
          </View>
        ))}
      </View>
    )}>
      {sent ? (
        <View>
          <Text accessibilityRole="header" style={m.h1}>{C.sentTitle}</Text>
          <Text style={m.p}>{(creating ? C.createSentBody : C.sentBody).replace('{email}', sent)}</Text>
          {/* ORDER 8c: the code box. The email says "Or type this code: {code}". */}
          <Text style={m.label} nativeID="code-label">{C.codeLabel}</Text>
          <TextInput
            value={code} onChangeText={t => setCode(t.replace(/[^0-9]/g, '').slice(0, 10))} onSubmitEditing={() => { void signInWithCode(); }}
            accessibilityLabel={C.codeLabel} accessibilityLabelledBy="code-label"
            keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} returnKeyType="go"
            style={m.input}
          />
          {codeErr ? <Text accessibilityRole="alert" style={m.err}>{codeErr}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy || code.length < 6 }} disabled={busy || code.length < 6} onPress={() => { void signInWithCode(); }} style={[m.btn, (busy || code.length < 6) && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.tapButton}</Text>
          </TouchableOpacity>
          <Text style={[m.p, { marginTop: 20 }]}>{C.sentHelp}</Text>
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          {/* The bot check draws itself here, right above the button, only if Cloudflare needs the visitor to act. */}
          <View nativeID={BOT_CHECK_ELEMENT_ID} style={{ marginTop: 12 }} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(sent); }} style={[m.btn, m.btnPlain, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.sendAgain}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="link" onPress={() => { setSent(null); setEmail(''); setErr(null); setCode(''); setCodeErr(null); }} style={m.linkRow}>
            <Text style={m.link}>{C.differentEmail}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          {out ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 16, marginBottom: 0, fontWeight: '700' }]}>{C.signedOut}</Text> : null}
          <Text accessibilityRole="header" style={m.h1}>{creating ? C.createTitle : C.signInTitle}</Text>
          <Text style={m.p}>{creating ? C.createSub : C.signInSub}</Text>
          {creating ? <Text style={[m.p, { fontWeight: '700' }]}>{C.createWhat}</Text> : null}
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
            <Text style={m.btnText}>{creating ? C.createButton : C.sendButton}</Text>
          </TouchableOpacity>
          <Text style={m.small}>{C.finePrint}</Text>
          {/* The other face of the same form. It only changes the words: either way the email link does the right thing. */}
          <View style={{ marginTop: 28, paddingTop: 20, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' }}>
            <Text style={[m.p, { marginBottom: 0 }]}>{creating ? C.haveAccountLead : C.newHereLead}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => { setMode(creating ? 'signin' : 'create'); setErr(null); }} style={[m.btn, m.btnPlain, { marginTop: 10 }]}>
              <Text style={m.btnText}>{creating ? C.haveAccount : C.newHere}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </MemberPage>
  );
}
