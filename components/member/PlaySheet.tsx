/**
 * WEB-2 section 4, CTA-2 item 2 — "I played this", Free and Pro. The button and the small sheet that logs one played number.
 * The server decides every rule (lib/memberPlays.ts): which draws are open, the close (the draw's bet cutoff), the grade.
 * The sheet offers only the draws the server calls open, and only the parts of the day the state draws (site/streams.ts).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ClipboardPen from 'lucide-react-native/dist/esm/icons/clipboard-pen';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { STREAMS, streamByCode } from '@/site/streams';
import { getHomeStream, getSession } from '@/lib/memberAuth';
import { PRO_WEEK_TIMELINE } from '@/constants/plainLines';
import { PLAY_COPY as P, PlayRefused, deletePlay, getPlaySlots, nextOpenSlot, playDigits, savePlay, slotOpen, type Play, type PlayKind, type PlaySlot, type PlaySource } from '@/lib/memberPlays';

/** The button. Every member logs; what Free reads back is the server's 7 days (constants/ladder.ts). */
export function PlayedButton({ digits, source, style, textStyle, compact }: { digits: string; source: PlaySource; style?: object; textStyle?: object; compact?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={style} accessibilityRole="button" accessibilityLabel={`${P.button} ${digits}`}>
        <ClipboardPen size={17} color={colors.success} />
        {compact ? null : <Text style={textStyle}>{P.button}</Text>}
      </TouchableOpacity>
      {open ? <PlaySheet digits={digits} source={source} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const fmtDay = (d: string, today: string) => (d === today ? P.today : P.tomorrow);

/** The sheet. `play` = edit that play (My plays); otherwise a new one. */
export function PlaySheet({ digits, source, play, onClose, onSaved }: { digits: string; source: PlaySource; play?: Play; onClose: () => void; onSaved?: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [num, setNum] = useState(play?.digits ?? digits);
  const [kind, setKind] = useState<PlayKind>(play?.kind ?? 'straight');
  const [stream, setStream] = useState<string | null>(play?.jurisdiction ?? null);
  const [picking, setPicking] = useState(false);
  const [slots, setSlots] = useState<PlaySlot[] | null>(null);
  const [slot, setSlot] = useState<{ date: string; session: 'midday' | 'evening' } | null>(play ? { date: play.draw_date, session: play.session } : null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [done, setDone] = useState(false);
  const [week, setWeek] = useState(false);   // CTA-2 item 4: this play started the member's Pro week

  // The member's own state first.
  useEffect(() => { if (play) return; void (async () => { const ses = await getSession(); if (!ses) return; const h = await getHomeStream(ses).catch(() => null); setStream(x => x ?? (h && streamByCode(h) ? h : null)); })(); }, [play]);
  useEffect(() => {
    if (!stream) return;
    setSlots(null); setSaid('');
    void (async () => {
      const ses = await getSession(); if (!ses) return;
      try {
        const got = (await getPlaySlots(ses, stream)) ?? [];
        const draws = streamByCode(stream)?.sessions ?? ['midday', 'evening'];
        const mine = got.filter(x => draws.includes(x.session));
        setSlots(mine);
        setSlot(cur => (cur && mine.some(x => x.draw_date === cur.date && x.session === cur.session && slotOpen(x, Date.now())) ? cur : (n => (n ? { date: n.draw_date, session: n.session } : null))(nextOpenSlot(mine, Date.now()))));
      } catch (e) { setSlots([]); setSaid(e instanceof PlayRefused ? e.message : P.failed); }
    })();
  }, [stream]);

  const today = slots?.[0]?.draw_date ?? '';
  const save = async () => {
    const d = playDigits(num);
    if (!d) { setSaid(P.needDigits); return; }
    if (!stream) { setSaid(P.needState); return; }
    const chosen = slots?.find(x => slot && x.draw_date === slot.date && x.session === slot.session);
    if (!chosen || !slotOpen(chosen, Date.now())) { setSaid(P.allClosed); return; }
    const ses = await getSession(); if (!ses) return;
    setBusy(true); setSaid(P.saving);
    try {
      const kept = await savePlay(ses, { id: play?.id ?? null, digits: d, kind, stream, session: chosen.session, date: chosen.draw_date, source: play?.source ?? source });
      setSaid(P.saved); setDone(true); setWeek(kept.pro_week === true); onSaved?.();
    } catch (e) { setSaid(e instanceof PlayRefused ? e.message : P.failed); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!play) return;
    const ses = await getSession(); if (!ses) return;
    setBusy(true);
    try { await deletePlay(ses, play.id); onSaved?.(); onClose(); } catch (e) { setSaid(e instanceof PlayRefused ? e.message : P.failed); setBusy(false); }
  };

  const st = stream ? streamByCode(stream) : undefined;
  const anyOpen = !!slots?.some(x => slotOpen(x, Date.now()));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={P.cancel} />
      <View style={s.wrap} pointerEvents="box-none">
        <View style={s.sheet} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={s.title}>{P.sheetTitle}</Text>
            <View style={s.field}>
              <Text style={s.label}>{P.number}</Text>
              <TextInput value={num} onChangeText={t => setNum(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" maxLength={3} style={s.input} accessibilityLabel={P.number} editable={!done} />
            </View>
            <View style={s.field}>
              <Text style={s.label}>{P.kind}</Text>
              <View style={s.row}>
                {(['straight', 'any_order'] as const).map(k => (
                  <TouchableOpacity key={k} onPress={() => setKind(k)} style={[s.choice, kind === k && s.choiceOn]} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} disabled={done}>
                    <Text style={[s.choiceText, kind === k && s.choiceTextOn]}>{k === 'straight' ? P.straight : P.anyOrder}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={s.field}>
              <Text style={s.label}>{P.state}</Text>
              <View style={[s.row, { alignItems: 'center' }]}>
                <Text style={[s.value, { flex: 1 }]}>{st ? `${st.name} · ${st.game}` : P.needState}</Text>
                {done ? null : <TouchableOpacity onPress={() => setPicking(p => !p)} style={s.small} accessibilityRole="button"><Text style={s.smallText}>{P.change}</Text></TouchableOpacity>}
              </View>
              {picking ? (
                <View style={s.list}>
                  {STREAMS.map(x => (
                    <TouchableOpacity key={x.code} onPress={() => { setStream(x.code); setPicking(false); }} style={[s.listItem, x.code === stream && s.choiceOn]} accessibilityRole="button">
                      <Text style={s.listText}>{x.name} · {x.game}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </View>
            {stream ? (
              <View style={s.field}>
                <Text style={s.label}>{P.draw}</Text>
                <View style={s.row}>
                  {(slots ?? []).map(x => {
                    const on = slotOpen(x, Date.now()), sel = !!slot && slot.date === x.draw_date && slot.session === x.session;
                    return (
                      <TouchableOpacity key={x.draw_date + x.session} disabled={!on || done} onPress={() => setSlot({ date: x.draw_date, session: x.session })} style={[s.choice, s.slot, sel && on && s.choiceOn, !on && { opacity: 0.45 }]} accessibilityRole="radio" accessibilityState={{ selected: sel, disabled: !on }}>
                        <Text style={[s.choiceText, sel && on && s.choiceTextOn]}>{fmtDay(x.draw_date, today)} · {x.session === 'midday' ? P.midday : P.evening}</Text>
                        {on ? null : <Text style={s.closed}>{x.refusal ? P.noDraw : P.closed}</Text>}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {slots && !anyOpen ? <Text style={s.note}>{P.allClosed}</Text> : null}
              </View>
            ) : null}
            <Text style={s.note}>{P.closeRule}</Text>
            {said ? <Text style={[s.said, done && { color: colors.success }]} accessibilityLiveRegion="polite">{said}</Text> : null}
            {week ? <View style={{ gap: 2 }}><Text style={s.value}>{P.weekStarted}</Text>{PRO_WEEK_TIMELINE.map(l => <Text key={l} style={s.note}>{l}</Text>)}</View> : null}
            <View style={s.row}>
              {done ? (
                <TouchableOpacity onPress={onClose} style={[s.primary, { flex: 1 }]} accessibilityRole="button"><Text style={s.primaryText}>{P.done}</Text></TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity onPress={() => { void save(); }} disabled={busy || !anyOpen} style={[s.primary, { flex: 1 }, (busy || !anyOpen) && { opacity: 0.5 }]} accessibilityRole="button"><Text style={s.primaryText}>{play ? P.edit : P.save}</Text></TouchableOpacity>
                  {play ? <TouchableOpacity onPress={() => { void remove(); }} disabled={busy} style={s.ghost} accessibilityRole="button"><Text style={s.ghostText}>{P.remove}</Text></TouchableOpacity> : null}
                  <TouchableOpacity onPress={onClose} style={s.ghost} accessibilityRole="button"><Text style={s.ghostText}>{P.cancel}</Text></TouchableOpacity>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeS = (c: ColorTokens) => StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  sheet: { width: '100%', maxWidth: 460, maxHeight: '92%', borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  title: { fontSize: 18, fontWeight: '900', color: c.text },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: c.textSecondary, textTransform: 'uppercase' },
  value: { fontSize: 15, fontWeight: '700', color: c.text },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, fontSize: 24, fontWeight: '900', letterSpacing: 6, color: c.text, backgroundColor: c.background },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.border },
  slot: { minWidth: 140, flexGrow: 1 },
  choiceOn: { borderColor: c.success, backgroundColor: c.success + '22' },
  choiceText: { fontSize: 14, fontWeight: '700', color: c.text },
  choiceTextOn: { color: c.success },
  closed: { fontSize: 12, color: c.textTertiary },
  small: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.border },
  smallText: { fontSize: 14, fontWeight: '700', color: c.primary },
  list: { maxHeight: 260, borderRadius: 10, borderWidth: 1, borderColor: c.border },
  listItem: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  listText: { fontSize: 14, color: c.text },
  note: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  said: { fontSize: 14, fontWeight: '700', color: c.gold },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.success },
  primaryText: { fontSize: 16, fontWeight: '900', color: c.background },
  ghost: { minHeight: 48, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: c.border },
  ghostText: { fontSize: 15, fontWeight: '700', color: c.text },
});
