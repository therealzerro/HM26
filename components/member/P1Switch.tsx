/**
 * OPEN-TIMES-1 section 4: the Pro profile's switch for P1. Off until the member turns it on; the sentence above the button is the consent, and its version goes
 * with the press. The server decides who is Pro. Shown only to a Pro member, or to one who has it on; nothing is shown until the server has answered.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { P1_CONSENT_VERSION, P1_COPY as P } from '@/constants/p1Mail';
import type { MemberSession } from '@/lib/memberAuth';
import { memberRpc } from '@/lib/memberData';
import { localSource } from '@/lib/memberSource';
import { useTheme } from '@/lib/theme';

interface State { pro: boolean; on: boolean }
export function P1Switch({ session }: { session: MemberSession }) {
  const { colors } = useTheme();
  const [st, setSt] = useState<State | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  useEffect(() => { let live = true; if (!localSource()) memberRpc<State | null>(session, 'member_p1', {}).then(r => { if (live) setSt(r); }, () => {}); return () => { live = false; }; }, [session]);
  if (!st || (!st.pro && !st.on)) return null;
  const press = async () => {
    setBusy(true); setErr(false);
    try { const r = await memberRpc<State | null>(session, 'member_p1_set', { p_on: !st.on, p_consent: st.on ? null : P1_CONSENT_VERSION }); if (!r) throw new Error('no answer'); setSt(r); } catch { setErr(true); }
    setBusy(false);
  };
  return (
    <View testID="p1-switch" style={{ marginTop: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{P.title}</Text>
      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 6 }}>{P.consent}</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 6 }}>{st.on ? P.on : P.off} {P.ends}</Text>
      <TouchableOpacity testID="p1-button" accessibilityRole="switch" accessibilityState={{ checked: st.on, disabled: busy }} aria-checked={st.on} accessibilityLabel={P.title} disabled={busy} onPress={() => { void press(); }}
        style={{ marginTop: 12, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1, borderWidth: 1, borderColor: st.on ? colors.border : colors.gold, backgroundColor: st.on ? 'transparent' : colors.gold }}>
        <Text style={{ color: st.on ? colors.text : '#15132E', fontSize: 16, fontWeight: '800' }}>{st.on ? P.turnOff : P.turnOn}</Text>
      </TouchableOpacity>
      {err ? <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 13, marginTop: 8 }}>{P.failed}</Text> : null}
    </View>
  );
}
