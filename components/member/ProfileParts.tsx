/**
 * PROFILE-1 (Ledger 12/17 2:35 AM ET): the Profile tab's photo and its Contact support form.
 * The photo is shown to the member only (this screen). With none: initials on a color picked from the account id.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { ColorTokens } from '@/lib/theme';
import type { MemberSession } from '@/lib/memberAuth';
import { PROFILE_COPY as P, type SupportTopic } from '@/constants/profileCopy';
import { colorFor, initials, photoUrl, removePhoto, savePhoto, sendSupport, squarePhoto } from '@/lib/memberProfile';

export function ProfilePhoto({ session, colors }: { session: MemberSession; colors: ColorTokens }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement | null>(null);
  useEffect(() => { void photoUrl(session).then(setUrl); }, [session]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setErr(null);
    try {
      const blob = await squarePhoto(file);
      if (!(await savePhoto(session, blob))) throw new Error(P.photoFailed);
      setUrl(await photoUrl(session));
    } catch (e: any) { setErr(String(e?.message ?? P.photoFailed)); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setErr(null);
    if (await removePhoto(session)) setUrl(null); else setErr(P.photoFailed);
    setBusy(false);
  };

  const web = Platform.OS === 'web';
  const btn = { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' as const, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' };
  return (
    <View style={{ alignItems: 'center' }}>
      {url
        ? <Image source={{ uri: url }} accessibilityLabel="" style={{ width: 84, height: 84, borderRadius: 42 }} onError={() => setUrl(null)} />
        : <View testID="profile-initials" style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colorFor(session.user_id), alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{initials(session.email)}</Text>
          </View>}
      {web ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => pick.current?.click()} style={[btn, busy && { opacity: 0.5 }]}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>{url ? P.photoChange : P.photoAdd}</Text>
          </TouchableOpacity>
          {url ? (
            <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { void remove(); }} style={[btn, busy && { opacity: 0.5 }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>{P.photoRemove}</Text>
            </TouchableOpacity>
          ) : null}
          {React.createElement('input', { ref: pick, type: 'file', accept: 'image/*', style: { display: 'none' },
            onChange: (e: any) => { const f = e?.target?.files?.[0]; e.target.value = ''; void choose(f); } })}
        </View>
      ) : null}
      <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 6 }}>{P.photoNote}</Text>
      {err ? <Text accessibilityRole="alert" style={{ color: colors.error, marginTop: 6, textAlign: 'center' }}>{err}</Text> : null}
    </View>
  );
}

export function SupportForm({ session, colors, topic: start, body: startBody, onClose }:
  { session: MemberSession; colors: ColorTokens; topic: SupportTopic; body?: string; onClose: () => void }) {
  const [topic, setTopic] = useState<SupportTopic>(start);
  const [body, setBody] = useState(startBody ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const email = session.email ?? '';
  const send = async () => {
    if (busy || !body.trim()) return;
    setBusy(true); setErr(null);
    const r = await sendSupport(session, topic, body);
    setBusy(false);
    if (r.ok) setDone(P.sent.replace('{email}', r.email || email));
    else setErr(r.why === 'limit' ? P.limit : P.sendFailed);
  };
  const chip = (on: boolean) => ({ minHeight: 40, paddingHorizontal: 12, justifyContent: 'center' as const, borderRadius: 20, borderWidth: 1,
    borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary + '22' : 'transparent' });
  if (done) return (
    <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: 12 }}>
      <Text accessibilityRole="alert" style={{ color: colors.text, fontWeight: '700' }}>{done}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.primary, fontWeight: '700' }}>{P.close}</Text></TouchableOpacity>
    </View>
  );
  const topics: [SupportTopic, string][] = topic === 'email_change' ? [['email_change', P.emailChangeTopic]] : P.topics.map(([k, l]) => [k, l]);
  return (
    <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: 12 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 10 }}>{topic === 'email_change' ? P.changeEmail : P.supportTitle}</Text>
      {topic === 'email_change' ? <Text style={{ color: colors.textSecondary, marginBottom: 10 }}>{P.changeEmailNote}</Text> : null}
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 6 }}>{P.topicLabel}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {topics.map(([k, l]) => (
          <TouchableOpacity key={k} accessibilityRole="radio" accessibilityState={{ checked: topic === k }} onPress={() => { setTopic(k); if (k === 'delete_account' && !body.trim()) setBody(P.deleteStart); }} style={chip(topic === k)}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {topic === 'delete_account' ? <Text style={{ color: colors.textSecondary, marginBottom: 12 }}>{P.deleteNote}</Text> : null}
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 6 }}>{P.messageLabel}</Text>
      <TextInput accessibilityLabel={P.messageLabel} value={body} onChangeText={t => setBody(t.slice(0, 1000))} maxLength={1000} multiline numberOfLines={5}
        style={{ minHeight: 110, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, color: colors.text, textAlignVertical: 'top', fontSize: 16 }} />
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>{P.messageHint} {body.length}/1000</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 8 }}>{P.from.replace('{email}', email)}</Text>
      {err ? <Text accessibilityRole="alert" style={{ color: colors.error, marginTop: 8 }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <TouchableOpacity accessibilityRole="button" disabled={busy || !body.trim()} onPress={() => { void send(); }}
          style={{ flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: busy || !body.trim() ? 0.5 : 1 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>{P.send}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' }}>
          <Text style={{ color: colors.textSecondary, fontWeight: '700' }}>{P.cancel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
