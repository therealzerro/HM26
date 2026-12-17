/**
 * CTA-2 item 9. InviteCard: the member's link and their own counts, on My account; nothing is drawn until the server answers.
 * ShareBoard: the picture of one finished board (lib/boardImage.ts), on Past boards. Both are outlined: neither is the screen's one filled button.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/lib/theme';
import type { MemberSession } from '@/lib/memberAuth';
import { getInvite, INVITE_COPY as I, inviteLink, type Invite } from '@/lib/memberInvite';
import { PICTURE_COPY as P, sharePicture, type BoardPicture } from '@/lib/boardImage';

function Outlined({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!busy }} disabled={busy} onPress={onPress}
      style={{ flexGrow: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.cyan, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function InviteCard({ session }: { session: MemberSession }) {
  const { colors } = useTheme();
  const [v, setV] = useState<Invite | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => { void getInvite(session).then(x => setV(x?.tag ? x : null)).catch(() => setV(null)); }, [session]);
  if (!v || typeof window === 'undefined') return null;
  const link = inviteLink(window.location.origin, v.tag), canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = async () => { try { setSaid((await Clipboard.setStringAsync(link)) === false ? I.failed : I.copied); } catch { setSaid(I.failed); } };
  const share = async () => { try { await navigator.share({ text: I.message, url: link }); } catch { /* closed */ } };
  const line = { fontSize: 14, lineHeight: 20, color: colors.textSecondary } as const;
  return (
    <View testID="invite-card" style={{ gap: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 14 }}>
      <Text style={{ fontSize: 15, lineHeight: 22, color: colors.text }}>{I.body}</Text>
      <Text selectable style={{ fontSize: 13, lineHeight: 19, color: colors.text, borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: 10 }}>{link}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Outlined label={I.copy} onPress={() => { void copy(); }} />
        {canShare ? <Outlined label={I.share} onPress={() => { void share(); }} /> : null}
      </View>
      {said ? <Text accessibilityRole="alert" style={line}>{said}</Text> : null}
      <Text style={line}>{I.joined.replace('{n}', String(v.joined))}. {I.months.replace('{n}', String(v.months))}.</Text>
      {v.waiting > 0 ? <Text style={line}>{I.waiting}</Text> : null}
      <Text style={line}>{I.limit}</Text>
    </View>
  );
}

export function ShareBoard({ picture }: { picture: BoardPicture | null }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (!picture) return null;
  const go = async () => {
    setBusy(true); setSaid(null);
    try { if ((await sharePicture(picture)) === 'saved') setSaid(P.saved); } catch { setSaid(P.failed); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 6, marginTop: 10 }}>
      <View style={{ flexDirection: 'row' }}><Outlined label={P.share} busy={busy} onPress={() => { void go(); }} /></View>
      {said ? <Text accessibilityRole="alert" style={{ fontSize: 13, color: colors.textSecondary }}>{said}</Text> : null}
    </View>
  );
}
