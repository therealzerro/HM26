/**
 * MKT-108 M2 — the Account page (web only). Free status line (work order 6.8),
 * the member's state (4.7: picked on first login, stored on the profile), and
 * sign out. Copy is ruled (constants/memberCopy.ts): no other text, no price.
 * M3: the Pro status line (6.8) from the member's own entitlement rows, and
 * the Facebook claim button (6.7). Display only: nothing here grants a role.
 * M5 (ruled): one link under the state line, "See {State} {Game} results".
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { MemberPage, m, INK, GOLD } from '@/components/member/MemberPage';
import { claimFacebook, getEntitlements, getHomeStream, getSession, setHomeStream, signOut, type MemberSession } from '@/lib/memberAuth';
import { countEvent } from '@/lib/memberCount';
import { fmtProDate, proStatus, type EntitlementRow } from '@/lib/proStatus';
import { STREAMS } from '@/site/streams';

const CODES = STREAMS.map(s => s.code);
const sorted = [...STREAMS].sort((a, b) => a.name.localeCompare(b.name));
/** The "Add days now" line needs something to buy. Passes go on sale in M4. */
const PASSES_ON_SALE = false;

/** `top` and `extras` are filled only by the member build's route (app/(member)/my-account.tsx); every other build shows the ruled page alone. */
export default function MyAccount({ top, extras }: { top?: React.ReactNode; extras?: React.ReactNode } = {}) {
  const [session, setSession] = useState<MemberSession | null | undefined>(undefined);
  const [home, setHome] = useState<string | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<EntitlementRow[]>([]);
  const [claimed, setClaimed] = useState(false);

  const load = useCallback(async () => {
    const s = await getSession();
    setSession(s);
    if (!s) { router.replace('/sign-in' as never); return; }
    try { setHome(await getHomeStream(s)); } catch (e: any) { setHome(null); setErr(String(e?.message ?? e)); }
    try { setRows(await getEntitlements(s)); } catch { setRows([]); } // unreadable = shown as Free; the server still decides
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!session || busy) return;
    if (!choice) { setErr(C.pickFirst); return; }   // BUG-194: it used to be a dead button
    setBusy(true); setErr(null);
    try { await setHomeStream(session, choice, CODES); void countEvent('state_picked'); setHome(choice); setPicking(false); } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };
  const claim = async () => {
    if (!session || busy) return;
    setBusy(true); setErr(null);
    try { await claimFacebook(session); setClaimed(true); try { setRows(await getEntitlements(session)); } catch { /* keep what we had */ } }
    catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };
  const out = async () => { await signOut(); router.replace('/sign-in?out=1' as never); };

  if (!session || home === undefined) return <MemberPage title={C.accountTitle}>{null}</MemberPage>;
  const stream = STREAMS.find(s => s.code === home);

  if (!stream || picking) {
    const off = busy;
    return (
      <MemberPage title={C.pickTitle}>
        <Text accessibilityRole="header" style={m.h1}>{C.pickTitle}</Text>
        <Text style={m.p}>{C.pickSub}</Text>
        <View accessibilityRole="radiogroup">
          {sorted.map(s => {
            const on = choice === s.code;
            return (
              <TouchableOpacity key={s.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={s.name} onPress={() => { setChoice(s.code); setErr(null); }} style={[m.row, on && { backgroundColor: GOLD, borderRadius: 10, paddingHorizontal: 10 }]}>
                <Text style={{ color: INK, fontSize: 18, fontWeight: on ? '700' : '400' }}>{s.name}{s.covers ? ` (${s.covers.join(', ')})` : ''}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={() => { void save(); }} style={[m.btn, off && { opacity: 0.5 }]}>
          <Text style={m.btnText}>{C.save}</Text>
        </TouchableOpacity>
      </MemberPage>
    );
  }

  const pro = proStatus(rows, Date.now());
  const statusLine =
    pro.kind === 'free' ? C.free
    : pro.kind === 'revoked' ? C.revoked
    : pro.kind === 'ended' ? (pro.source === 'facebook' ? C.endedFacebook : C.endedDated.replace('{date}', fmtProDate(pro.at)))
    : pro.source === 'facebook' || !pro.until ? C.proFacebook
    : (pro.ending && PASSES_ON_SALE ? C.ending : C.proDated).replace('{date}', fmtProDate(pro.until));

  return (
    <MemberPage title={C.accountTitle}>
      {top}
      <Text accessibilityRole="header" style={m.h1}>{C.accountTitle}</Text>
      <View style={m.card}><Text style={[m.p, { marginBottom: 0 }]}>{statusLine}</Text></View>
      <Text style={[m.p, { marginTop: 24, marginBottom: 0 }]}>{C.stateLine.replace('{State}', stream.name).replace('{Game}', stream.game)}</Text>
      <TouchableOpacity accessibilityRole="link" onPress={() => { setChoice(home ?? null); setPicking(true); }} style={m.linkRow}><Text style={m.link}>{C.change}</Text></TouchableOpacity>
      {err ? <Text accessibilityRole="alert" style={m.err}>{err}</Text> : null}
      {claimed ? (
        <View accessibilityRole="alert" style={{ marginTop: 16 }}>
          <Text style={m.p}>{C.claimAfter}</Text>
          <Text style={[m.p, { marginBottom: 0 }]}>{C.claimAfter2}</Text>
        </View>
      ) : null}
      {pro.kind !== 'pro' && !claimed ? (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void claim(); }} style={[m.btn, busy && { opacity: 0.6 }]}>
          <Text style={m.btnText}>{C.claimButton}</Text>
        </TouchableOpacity>
      ) : null}
      {extras}
      <TouchableOpacity accessibilityRole="button" onPress={() => { void out(); }} style={[m.btn, m.btnPlain]}><Text style={m.btnText}>{C.signOut}</Text></TouchableOpacity>
    </MemberPage>
  );
}
