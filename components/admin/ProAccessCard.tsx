/**
 * ProAccessCard — MKT-108 M3 (work order 4.8). Admin-only surface.
 *
 * The site's Pro desk: the Facebook claims queue, who is Pro on the site now,
 * grant or revoke by hand (a reason is required), the stale-roster warning,
 * and "Apply roster" (what a roster change asks for on its own).
 * Facebook Pro has no end date: a roster import confirms it, and only a later
 * import that does not list the member, or a churn mark, ends it 7 days on.
 * Orders and the late-payment queue arrive with M4: no orders exist before it.
 *
 * Shows nothing on a device without the admin key or before the pro-admin
 * function is deployed. Nothing runs on a timer.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { decideProClaim, fetchProOverview, grantPro, revokePro, rosterAgeDays, rosterWarning, syncProRoster, type ProGrant, type ProOverview } from '@/lib/proAdmin';
import { Card } from './AdminShared';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
const SOURCE: Record<string, string> = { facebook: 'Facebook', admin: 'By hand', crypto: 'Pass', iap: 'App Store' };

export function ProAccessCard() {
  const { colors } = useTheme();
  const [data, setData] = useState<ProOverview | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [days, setDays] = useState('30');
  const [reason, setReason] = useState('');
  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokeWhy, setRevokeWhy] = useState('');
  const [rosterEmail, setRosterEmail] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try { setData(await fetchProOverview()); } catch { setData(null); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (what: () => Promise<string>) => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { setMsg(`✓ ${await what()}`); await refresh(); } catch (e: any) { setMsg(`❌ ${String(e?.message ?? e)}`); } finally { setBusy(false); }
  };

  if (!data) return null;
  const warn = rosterWarning(rosterAgeDays(data.roster_imported_at, Date.now()));
  const when = (g: ProGrant) => g.source !== 'facebook' ? `through ${day(g.expires_at as string)}`
    : g.expires_at ? `ENDS ${day(g.expires_at)} (not in the last import, or churned)`
    : `no end date · confirmed ${g.confirmed_at ? day(g.confirmed_at) : 'never'}${g.linked ? '' : ' · NO ROSTER ROW LINKED: ends 7 days after the next complete roster import'}`;
  const input = { borderWidth: 1, borderColor: colors.border, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12, color: colors.text } as const;
  const Btn = ({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) => (
    <TouchableOpacity onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label}
      style={{ backgroundColor: danger ? colors.error : colors.primary, opacity: busy ? 0.5 : 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 }}>
      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10 }}>
      <TouchableOpacity onPress={() => setOpen(o => !o)} accessibilityRole="button" accessibilityLabel="Pro access on the site">
        <Text style={{ fontSize: 12, fontWeight: '800', color: data.claims.length ? colors.error : colors.text }}>
          {open ? '▾' : '▸'} Pro access on the site: {data.claims.length} claim{data.claims.length === 1 ? '' : 's'} waiting · {data.active.length} Pro now
        </Text>
      </TouchableOpacity>
      {warn ? <Text accessibilityRole="alert" style={{ fontSize: 11, fontWeight: '800', color: colors.error, marginTop: 6 }}>{warn}</Text> : null}
      {open ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>FACEBOOK CLAIMS WAITING (email not on the active roster)</Text>
          {data.claims.length === 0 ? <Text style={{ fontSize: 11, color: colors.textSecondary }}>None.</Text> : data.claims.map(c => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ fontSize: 12, color: colors.text, flexShrink: 1 }}>{c.email ?? '(no email)'} · asked {day(c.created_at)}</Text>
              <TextInput value={rosterEmail[c.id] ?? ''} onChangeText={t => setRosterEmail(m => ({ ...m, [c.id]: t }))} placeholder="Their roster email, if different (optional)" placeholderTextColor={colors.textSecondary} accessibilityLabel="Roster email for this member" autoCapitalize="none" keyboardType="email-address" style={[input, { flexGrow: 1, minWidth: 200 }]} />
              <Btn label="Approve" onPress={() => { void run(async () => { await decideProClaim(c.id, true, rosterEmail[c.id]); return 'Approved. Pro through Facebook, no end date. A later roster import that does not list them ends it 7 days on.'; }); }} />
              <Btn label="Decline" danger onPress={() => { void run(async () => { await decideProClaim(c.id, false); return 'Declined.'; }); }} />
            </View>
          ))}

          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>PRO NOW</Text>
          {data.active.length === 0 ? <Text style={{ fontSize: 11, color: colors.textSecondary }}>Nobody.</Text> : data.active.map(g => (
            <View key={g.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 12, color: colors.text, flexShrink: 1 }}>{g.email ?? '(no email)'} · {SOURCE[g.source] ?? g.source} · {when(g)}{g.note ? ` · ${g.note}` : ''}</Text>
                {revoking === g.id ? null : <Btn label="Revoke" danger onPress={() => { setRevoking(g.id); setRevokeWhy(''); }} />}
              </View>
              {revoking === g.id ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <TextInput value={revokeWhy} onChangeText={setRevokeWhy} placeholder="Reason (required)" placeholderTextColor={colors.textSecondary} accessibilityLabel="Reason for revoking" style={[input, { flexGrow: 1, minWidth: 160 }]} />
                  <Btn label="Revoke now" danger onPress={() => { void run(async () => { await revokePro(g.id, revokeWhy); setRevoking(null); return 'Revoked.'; }); }} />
                  <Btn label="Cancel" onPress={() => setRevoking(null)} />
                </View>
              ) : null}
            </View>
          ))}

          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>GRANT PRO BY HAND (the member must have signed in once)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TextInput value={email} onChangeText={setEmail} placeholder="Member email" placeholderTextColor={colors.textSecondary} accessibilityLabel="Member email" autoCapitalize="none" keyboardType="email-address" style={[input, { flexGrow: 1, minWidth: 180 }]} />
            <TextInput value={days} onChangeText={setDays} placeholder="Days" placeholderTextColor={colors.textSecondary} accessibilityLabel="Days" keyboardType="number-pad" style={[input, { width: 60 }]} />
            <TextInput value={reason} onChangeText={setReason} placeholder="Reason (required)" placeholderTextColor={colors.textSecondary} accessibilityLabel="Reason for granting" style={[input, { flexGrow: 1, minWidth: 160 }]} />
            <Btn label="Grant" onPress={() => { void run(async () => { const r = await grantPro(email, parseInt(days, 10), reason); setEmail(''); setReason(''); return `Granted through ${day(r.expires_at)}. Days start when the member's current Pro ends.`; }); }} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Btn label="Apply roster" onPress={() => { void run(async () => { const r = await syncProRoster(null, false); return `${r.churned} churned on the roster (end in 7 days), ${r.granted_from_queue} turned on from the queue. Nobody else changed.`; }); }} />
            <Text style={{ fontSize: 10, color: colors.textSecondary, flexShrink: 1 }}>Runs by itself after a roster change. Without a list import it only ends members the roster marks churned, and turns on waiting members whose email is now on the roster.</Text>
          </View>
          <Text style={{ fontSize: 10, color: colors.textSecondary }}>Orders and late payments appear here when passes go on sale.</Text>
        </View>
      ) : null}
      {msg ? <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 6 }}>{msg}</Text> : null}
    </Card>
  );
}

export default ProAccessCard;
