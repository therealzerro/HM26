/**
 * CTA-2 items 2, 3 and 7 — tracked numbers: "Tell me when my number draws", in the app.
 *  - TrackButton    on a number: opens a small sheet (the member's own state, a change of state, "Track").
 *  - TrackingSection in My Numbers: the list, each with its draws of the last 7 days, the plan's meter, and a way to stop.
 *  - DrawnAlerts    on Home: the tracked numbers that were drawn. Nothing is drawn here when there is none.
 * The server holds the limits (lib/memberTracked.ts). When it says the limit is reached, and only then, the Pro sheet opens with that
 * moment's own line. Facts only: drawn, where, when. Nothing here says a number is likelier to be drawn, and no email is sent.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import BellRing from 'lucide-react-native/dist/esm/icons/bell-ring';
import X from 'lucide-react-native/dist/esm/icons/x';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { SectionTitle } from '@/components/SectionTitle';
import { HOME_COPY } from '@/constants/memberHomeCopy';
import { LADDER } from '@/constants/ladder';
import { useReach } from '@/components/member/ProCovered';
import { getHomeStream, getSession } from '@/lib/memberAuth';
import { MemberDataError, fmtShort, threeDigits } from '@/lib/memberData';
import { drawOf } from '@/lib/memberMatch';
import { TRACK_COPY as T, addTracked, drawnAlerts, getTracked, removeTracked, trackedPlace, type Tracked } from '@/lib/memberTracked';
import { STREAMS, streamByCode } from '@/site/streams';

const M = HOME_COPY.mine;

// One list for every place that shows it; a change anywhere is seen everywhere.
let kept: Tracked[] | null = null;
const watchers = new Set<(t: Tracked[] | null) => void>();
async function refresh(): Promise<void> {
  const ses = await getSession(); if (!ses) return;
  try { const t = await getTracked(ses); kept = Array.isArray(t) ? t : []; } catch { kept = null; }   // not set up yet, or the phone app: nothing is shown
  watchers.forEach(f => f(kept));
}
function useTracked(): Tracked[] | null {
  const [list, setList] = useState<Tracked[] | null>(kept);
  useEffect(() => { watchers.add(setList); void refresh(); return () => { watchers.delete(setList); }; }, []);
  return list;
}

/** The sheet. `digits` empty = the member types one. */
export function TrackSheet({ digits, onClose }: { digits: string; onClose: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const reach = useReach();
  const [num, setNum] = useState(digits);
  const [place, setPlace] = useState<string | null | undefined>(undefined);   // a state, null = every state, undefined = not chosen
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [said, setSaid] = useState('');
  useEffect(() => { void (async () => { const ses = await getSession(); if (!ses) return; const h = await getHomeStream(ses).catch(() => null); if (h && streamByCode(h)) setPlace(p => (p === undefined ? h : p)); })(); }, []);
  const save = async () => {
    const d = threeDigits(num);
    if (!d) { setSaid(T.needDigits); return; }
    if (place === undefined) { setSaid(T.needState); return; }
    const ses = await getSession(); if (!ses) return;
    setBusy(true); setSaid('');
    try {
      const r = await addTracked(ses, d, place);
      if (r.ok) { setSaid(r.already ? T.already : T.saved); setDone(true); void refresh(); }
      else if (r.why === 'count' || r.why === 'state') { onClose(); reach(r.why === 'count' ? 'track' : 'track_state'); }
      else setSaid(r.why === 'full' ? T.full : T.needState);
    } catch (e) { setSaid(e instanceof MemberDataError && e.status === 404 ? T.notYet : T.failed); } finally { setBusy(false); }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={T.close} />
      <View style={s.wrap} pointerEvents="box-none">
        <View style={s.sheet} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={s.title}>{T.title}</Text>
            <Text style={s.small}>{T.sub}</Text>
            <TextInput value={num} onChangeText={t => setNum(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" inputMode="numeric" maxLength={3} style={s.input} accessibilityLabel={T.number} placeholder="000" placeholderTextColor={colors.textTertiary} editable={!done} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[s.value, { flex: 1 }]}>{place === undefined ? T.needState : trackedPlace({ jurisdiction: place })}</Text>
              {done ? null : <TouchableOpacity onPress={() => setPicking(p => !p)} style={s.textBtn} accessibilityRole="button"><Text style={s.link}>{T.change}</Text></TouchableOpacity>}
            </View>
            {picking ? (
              <ScrollView style={s.list} nestedScrollEnabled>
                {[null, ...STREAMS.map(x => x.code)].map(c => (
                  <TouchableOpacity key={c ?? '*'} onPress={() => { setPlace(c); setPicking(false); }} style={s.listItem} accessibilityRole="button">
                    <Text style={[s.listText, c === place && { fontWeight: '900' }]}>{trackedPlace({ jurisdiction: c })}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
            {said ? <Text style={s.said} accessibilityLiveRegion="polite">{said}</Text> : null}
            <TouchableOpacity onPress={() => { if (done) onClose(); else void save(); }} disabled={busy} style={[s.primary, busy && { opacity: 0.5 }]} accessibilityRole="button"><Text style={s.primaryText}>{done ? T.done : T.add}</Text></TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** The button on a number. Free and Pro see the same one; the server answers what each may do. */
export function TrackButton({ digits, style, textStyle, color }: { digits: string; style?: object; textStyle?: object; color?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={style} accessibilityRole="button" accessibilityLabel={`${T.button}${digits ? ` ${digits}` : ''}`}>
        <BellRing size={17} color={color ?? colors.cyan} /><Text style={textStyle}>{T.button}</Text>
      </TouchableOpacity>
      {open ? <TrackSheet digits={digits} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** The alert list: every draw of a tracked number in the last 7 days. Absent when there is none. */
export function DrawnAlerts({ inset = 0, max = 4 }: { inset?: number; max?: number }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const list = useTracked();
  const rows = useMemo(() => drawnAlerts(list ?? []).slice(0, max), [list, max]);
  if (!rows.length) return null;
  return (
    <View style={[s.card, { marginHorizontal: inset, marginTop: 14 }]} accessibilityLabel={T.alerts}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><BellRing size={16} color={colors.cyan} /><Text accessibilityRole="header" style={s.head}>{T.alerts}</Text></View>
      {rows.map(a => (
        <View key={a.key} style={s.alert}>
          <Text style={s.digits}>{a.tracked}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.value}>{drawOf({ jurisdiction: a.draw.stream, session: a.draw.session })} · {fmtShort(a.draw.date)}</Text>
            <Text style={s.small}>{T.drawn} {a.draw.digits}, {a.exact ? T.exact : T.anyOrder}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** My Numbers, the Tracking part: the whole list, to take from. Adding is the tab's one button. */
export function TrackingSection({ pro }: { pro: boolean }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const list = useTracked();
  const stop = useCallback(async (id: string) => { const ses = await getSession(); if (!ses) return; try { await removeTracked(ses, id); } catch { /* the row stays */ } void refresh(); }, []);
  if (list === null) return null;   // not set up yet, or the phone app
  const on = list.filter(t => t.active).length;
  return (
    <View style={{ gap: 8, marginTop: 18 }}>
      <SectionTitle style={{ marginBottom: 0 }}>{M.tracking}</SectionTitle>
      <View style={s.card}>
        {list.length === 0 ? <Text style={s.small}>{T.none}</Text> : list.map((t, i) => (
          <View key={t.id} style={[s.alert, i === 0 && { borderTopWidth: 0, paddingTop: 0 }]}>
            <Text style={[s.digits, !t.active && { color: colors.textTertiary }]}>{t.digits}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.value}>{trackedPlace(t)}</Text>
              <Text style={s.small}>{!t.active ? T.paused : t.draws.length ? `${T.drawn} ${t.draws[0].digits}, ${drawOf({ jurisdiction: t.draws[0].stream, session: t.draws[0].session })}, ${fmtShort(t.draws[0].date)}` : T.quiet}</Text>
            </View>
            <TouchableOpacity onPress={() => { void stop(t.id); }} style={s.x} accessibilityRole="button" accessibilityLabel={`${T.remove} ${t.digits}`}><X size={18} color={colors.textSecondary} /></TouchableOpacity>
          </View>
        ))}
      </View>
      <Text style={s.small}>{pro ? M.trackedPro(on, LADDER.trackedPro) : M.trackedFree(on, LADDER.trackedFree, LADDER.trackedPro)}</Text>
    </View>
  );
}

const makeS = (c: ColorTokens) => StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  sheet: { width: '100%', maxWidth: 420, maxHeight: '92%', borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  title: { fontSize: 18, fontWeight: '900', color: c.text },
  head: { fontSize: 15, fontWeight: '900', color: c.text },
  value: { fontSize: 15, fontWeight: '700', color: c.text },
  small: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  said: { fontSize: 14, fontWeight: '700', color: c.text },
  input: { minHeight: 48, minWidth: 0, borderRadius: 10, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, fontSize: 24, fontWeight: '900', letterSpacing: 6, color: c.text, backgroundColor: c.background },
  list: { maxHeight: 240, borderRadius: 10, borderWidth: 1, borderColor: c.border },
  listItem: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  listText: { fontSize: 14, color: c.text },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.success },
  primaryText: { fontSize: 16, fontWeight: '900', color: c.background },
  textBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '700', color: c.cyan },
  card: { gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 6 },
  digits: { fontSize: 22, fontWeight: '900', letterSpacing: 3, color: c.text },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
