/**
 * CTA-2 items 2, 3 and 7 — tracked numbers: "Tell me when my number draws", in the app.
 *  - TrackButton    on a number: opens a small sheet (my state(s), all states or picked ones, "Track").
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
import { StateSheet, nameOfState, useMyStates } from '@/components/member/MyStates';
import { Segmented } from '@/components/member/Segmented';
import { STATES_COPY } from '@/constants/myStatesCopy';
import { getSession } from '@/lib/memberAuth';
import { MemberDataError, fmtShort, threeDigits } from '@/lib/memberData';
import { drawOf, matchLook } from '@/lib/memberMatch';
import { Chip } from '@/components/member/Match';
import { easternClock } from '@/lib/memberClock';
import { TRACK_COPY as T, addTracked, drawnAlerts, getTracked, matchType, removeTracked, trackedPlace, type TrackMode, type Tracked } from '@/lib/memberTracked';
import Plus from 'lucide-react-native/dist/esm/icons/plus';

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
  const [mode, setMode] = useState<TrackMode>('mine');
  const [picked, setPicked] = useState<string[]>([]);
  const mine = useMyStates();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [said, setSaid] = useState('');
  const save = async () => {
    const d = threeDigits(num);
    if (!d) { setSaid(T.needDigits); return; }
    if (mode === 'pick' && picked.length === 0) { setSaid(T.needPick); return; }
    const ses = await getSession(); if (!ses) return;
    setBusy(true); setSaid('');
    try {
      const r = await addTracked(ses, d, mode, picked);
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
            <Segmented testID="track-scope" label={T.where} value={mode} onChange={m => { if (!done) { setMode(m); setSaid(''); } }} options={(['mine', 'all', 'pick'] as const).map(v => ({ value: v, label: STATES_COPY.scope[v] }))} />
            {mode === 'mine' ? <Text testID="track-mine" style={s.small}>{mine?.used.length ? mine.used.map(nameOfState).join(', ') : mine === undefined ? ' ' : T.needState}</Text> : null}
            {mode === 'pick' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {picked.map(c => (
                  <TouchableOpacity key={c} disabled={done} onPress={() => setPicked(p => p.filter(x => x !== c))} accessibilityRole="button" accessibilityLabel={`${STATES_COPY.remove} ${nameOfState(c)}`} style={s.chip}>
                    <Text style={s.chipText}>{nameOfState(c)}</Text><X size={14} color={colors.cyan} />
                  </TouchableOpacity>
                ))}
                {done || picked.length >= LADDER.statesPro ? null : <TouchableOpacity testID="track-add-state" onPress={() => setPicking(true)} accessibilityRole="button" style={[s.chip, { borderStyle: 'dashed', borderColor: colors.textTertiary, backgroundColor: 'transparent' }]}><Plus size={14} color={colors.text} /><Text style={[s.chipText, { color: colors.text }]}>{T.addState}</Text></TouchableOpacity>}
              </View>
            ) : null}
            {picking ? <StateSheet title={T.addState} has={picked} onClose={() => setPicking(false)} onPick={c => { setPicked(p => [...p, c]); setPicking(false); setSaid(''); }} /> : null}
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

/** The shape every screen uses for this type, and the word, in its colour (gold, green). */
function TypeTag({ type }: { type: 'straight' | 'box' }) {
  const { colors, scheme } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Chip type={type} size={10} /><Text style={{ fontSize: 13, fontWeight: '800', color: matchLook(type, colors, scheme).fill }}>{T.type[type]}</Text></View>;
}

const FIRST = 5;
/** MYNUM-MATCH-1: one tracked number's two counts and its matches, newest first. */
function Matches({ t }: { t: Tracked }) {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [all, setAll] = useState(false);
  const rows = t.matches ?? [], total = (t.straight ?? 0) + (t.box ?? 0);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['straight', 'box'] as const).map(k => (
          <View key={k} testID={`tally-${k}`} style={s.tally}><Text style={[s.tallyN, { color: matchLook(k, colors, scheme).fill }]}>{(t[k] ?? 0).toLocaleString('en-US')}</Text><TypeTag type={k} /></View>
        ))}
      </View>
      {total === 0 ? <Text style={s.small}>{T.quiet}</Text> : rows.slice(0, all ? undefined : FIRST).map((d, i) => (
        <View key={`${d.date}${d.stream}${d.session}${d.digits}${i}`} testID="tracked-match" style={[s.match, i > 0 && s.hair]}>
          <Text style={s.mDate}>{fmtShort(d.date).replace(/^\w+, /, '')}</Text>
          <Text style={s.mWhere}>{drawOf({ jurisdiction: d.stream, session: d.session })}</Text>
          <Text style={s.mDigits}>{d.digits}</Text>
          <View style={{ width: 78 }}><TypeTag type={matchType(t.digits, d.digits) ?? 'box'} /></View>
        </View>
      ))}
      {all && total > rows.length ? <Text style={s.small}>{T.newest(rows.length)}</Text> : null}
      {rows.length > FIRST ? <TouchableOpacity onPress={() => setAll(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: all }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.cyan }}>{all ? T.showLess : T.showAll(total)}</Text></TouchableOpacity> : null}
    </View>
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
            <Text style={s.small}>{T.drawn} {a.draw.digits}</Text>
          </View>
          <TypeTag type={a.type} />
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
          <View key={t.id} style={[s.item, i === 0 && { borderTopWidth: 0, paddingTop: 0 }]}>
          <View style={[s.alert, { borderTopWidth: 0, paddingTop: 0 }]}>
            <Text style={[s.digits, !t.active && { color: colors.textTertiary }]}>{t.digits}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.value}>{trackedPlace(t)}</Text>
              <Text style={s.small}>{!t.active ? T.paused : t.matches ? T.since(fmtShort(easternClock(Date.parse(t.since)).date)) : t.draws.length ? `${T.drawn} ${t.draws[0].digits}, ${drawOf({ jurisdiction: t.draws[0].stream, session: t.draws[0].session })}, ${fmtShort(t.draws[0].date)}` : T.quietWeek}</Text>
            </View>
            <TouchableOpacity onPress={() => { void stop(t.id); }} style={s.x} accessibilityRole="button" accessibilityLabel={`${T.remove} ${t.digits}`}><X size={18} color={colors.textSecondary} /></TouchableOpacity>
          </View>
          {t.active && t.matches ? <Matches t={t} /> : null}
          </View>
        ))}
      </View>
      {list.some(t => t.active && t.matches) ? <Text style={s.small}>{T.rule}</Text> : null}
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
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: c.cyan + '88', backgroundColor: c.cyan + '18' },
  chipText: { fontSize: 14, fontWeight: '800', color: c.cyan },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.success },
  primaryText: { fontSize: 16, fontWeight: '900', color: c.background },
  card: { gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 6 },
  digits: { fontSize: 22, fontWeight: '900', letterSpacing: 3, color: c.text },
  item: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 10, paddingBottom: 6 },
  tally: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.background },
  tallyN: { fontSize: 20, fontWeight: '900' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingVertical: 4 },
  hair: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  mDate: { width: 52, fontSize: 13, color: c.textSecondary },
  mWhere: { flex: 1, minWidth: 0, fontSize: 13, color: c.text },
  mDigits: { fontSize: 16, fontWeight: '900', letterSpacing: 1, color: c.text },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
