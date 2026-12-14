/**
 * MKT-108 M2 — sign in (web only). Email in, link out. No password.
 * The link returns to /auth-callback on this same address.
 * Copy is ruled (constants/memberCopy.ts): no other text on this page.
 * Bot check (lib/botCheck.ts): adds no wording of ours; a refused check reads as the ruled "couldn't send" line.
 */
import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m } from '@/components/member/SignInPage';
import { cleanEmail, MemberAuthError, requestSignInLink, validEmail } from '@/lib/memberAuth';
import { BOT_CHECK_ELEMENT_ID, botCheckToken, loadBotCheck } from '@/lib/botCheck';
import { WEB_MEMBER, rememberNext } from '@/lib/webMember';

export default function SignIn() {
  const { out, next } = useLocalSearchParams<{ out?: string; next?: string }>();
  // M5: the address the visitor asked for, kept on this browser only (same host, checked in rememberNext).
  useEffect(() => { if (WEB_MEMBER && typeof next === 'string') rememberNext(next); }, [next]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const send = async (to: string) => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const back = `${typeof window !== 'undefined' ? window.location.origin : ''}/auth-callback`;
      // Bot check (off unless the build carries a site key): one fresh token per send.
      // A bad address is refused before the visitor is asked to prove anything.
      let token: string | null = null;
      if (validEmail(to)) { try { token = await botCheckToken(); } catch { throw new MemberAuthError(C.sendFailed); } }
      await requestSignInLink(to, back, undefined, token);
      setSent(cleanEmail(to));
    } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };

  return (
    <MemberPage title={C.signInTitle}>
      {sent ? (
        <View>
          <Text accessibilityRole="header" style={m.h1}>{C.sentTitle}</Text>
          <Text style={m.p}>{C.sentBody.replace('{email}', sent)}</Text>
          <Text style={m.p}>{C.sentHelp}</Text>
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          {/* The bot check draws itself here, right above the button, only if Cloudflare needs the visitor to act. */}
          <View nativeID={BOT_CHECK_ELEMENT_ID} style={{ marginTop: 12 }} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(sent); }} style={[m.btn, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.sendAgain}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="link" onPress={() => { setSent(null); setEmail(''); setErr(null); }} style={m.linkRow}>
            <Text style={m.link}>{C.differentEmail}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          {out ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 16, marginBottom: 0, fontWeight: '700' }]}>{C.signedOut}</Text> : null}
          <Text accessibilityRole="header" style={m.h1}>{C.signInTitle}</Text>
          <Text style={m.p}>{C.signInSub}</Text>
          <Text style={m.label} nativeID="email-label">{C.emailLabel}</Text>
          <TextInput
            value={email} onChangeText={setEmail} onSubmitEditing={() => { void send(email); }}
            accessibilityLabel={C.emailLabel} accessibilityLabelledBy="email-label"
            onFocus={() => { void loadBotCheck()?.catch(() => {}); }}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" inputMode="email" returnKeyType="send"
            style={m.input}
          />
          {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
          {/* The bot check draws itself here, right above the button, only if Cloudflare needs the visitor to act. */}
          <View nativeID={BOT_CHECK_ELEMENT_ID} style={{ marginTop: 12 }} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void send(email); }} style={[m.btn, busy && { opacity: 0.6 }]}>
            <Text style={m.btnText}>{C.sendButton}</Text>
          </TouchableOpacity>
          <Text style={m.small}>{C.finePrint}</Text>
        </View>
      )}
    </MemberPage>
  );
}
