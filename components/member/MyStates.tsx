/**
 * WEBAPP-UI-3 item 4: "Your state(s)", the one list on the account (lib/myStates.ts).
 *  - YourStates    the block on Profile: the chips, "Add", a clear remove on each.
 *  - StateSheet    the list of states to add one from, or to pick several from.
 *  - StateChips    one of the member's states at a time, for a screen that shows one (Results by state, Track Record).
 * The server holds the limit. A Free member who reaches for a third reads one line with the way to Pro; nothing is blocked or opened for them.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Plus from 'lucide-react-native/dist/esm/icons/plus';
import X from 'lucide-react-native/dist/esm/icons/x';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { STATES_COPY as S } from '@/constants/myStatesCopy';
import { useReach } from '@/components/member/ProCovered';
import { useHomeVersion } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { countEvent } from '@/lib/memberCount';
import { getMyStates, setMyStates, type MyStates } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';

const BY_NAME = [...STREAMS].sort((a, b) => a.name.localeCompare(b.name));
export const nameOfState = (code: string): string => STREAMS.find(x => x.code === code)?.name ?? code;

/** The list, read again whenever it is saved anywhere in the app. Undefined while it loads; null when it could not be read. */
export function useMyStates(): MyStates | null | undefined {
  const [mine, setMine] = useState<MyStates | null | undefined>(undefined);
  const v = useHomeVersion();
  useEffect(() => { let live = true; void getSession().then(s => (s ? getMyStates(s) : null)).then(m => { if (live) setMine(m); }, () => { if (live) setMine(null); }); return () => { live = false; }; }, [v]);
  return mine;
}

export function StateSheet({ title, has, onPick, onClose }: { title: string; has: readonly string[]; onPick: (code: string) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [q, setQ] = useState('');
  const rows = BY_NAME.filter(x => !has.includes(x.code) && `${x.name} ${(x.covers ?? []).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={S.close} />
      <View style={s.wrap} pointerEvents="box-none">
        <View style={s.sheet} accessibilityViewIsModal>
          <View style={s.sheetHead}>
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={S.close} style={s.x}><X size={20} color={colors.textSecondary} /></TouchableOpacity>
          </View>
          <TextInput accessibilityLabel={S.find} placeholder={S.find} placeholderTextColor={colors.textTertiary} value={q} onChangeText={setQ} autoCorrect={false} style={s.find} />
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
            {rows.map(x => <TouchableOpacity key={x.code} accessibilityRole="button" onPress={() => onPick(x.code)} style={s.item}><Text style={s.itemText}>{x.name}{x.covers ? ` (${x.covers.join(', ')})` : ''}</Text></TouchableOpacity>)}
            {rows.length === 0 ? <Text style={[s.small, { padding: 14 }]}>{S.noState}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** The block under the profile row. `mine` comes from the screen, so the first paint already holds it. */
export function YourStates({ mine, onSaved }: { mine: MyStates; onSaved: (m: MyStates) => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const reach = useReach();
  const [adding, setAdding] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async (next: string[]) => {
    const ses = await getSession(); if (!ses || busy) return;
    setBusy(true); setFailed(false); setAdding(false);
    try { const r = await setMyStates(ses, next); if (r.ok) { onSaved(r.mine); setFull(false); } else setFull(true); } catch { setFailed(true); } finally { setBusy(false); }
  };
  const kept = mine.states.length > mine.used.length, top = mine.states.length >= mine.cap;
  return (
    <View style={s.card}>
      <View style={s.chips}>
        {mine.states.map(code => {
          const on = mine.used.includes(code);
          return (
            <View key={code} testID={on ? 'my-state' : 'my-state-kept'} style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipText, on && { color: colors.cyan }]}>{nameOfState(code)}</Text>
              {mine.states.length > 1 ? (
                <TouchableOpacity disabled={busy} onPress={() => { void save(mine.states.filter(x => x !== code)); }} accessibilityRole="button" accessibilityLabel={`${S.remove} ${nameOfState(code)}`} style={s.chipX}><X size={15} color={on ? colors.cyan : colors.textSecondary} /></TouchableOpacity>
              ) : <View style={{ width: 14 }} />}
            </View>
          );
        })}
        {mine.pro && top ? null : (
          <TouchableOpacity testID="add-state" disabled={busy} onPress={() => { if (top) setFull(true); else setAdding(true); }} accessibilityRole="button" accessibilityLabel={S.pick} style={[s.chip, s.chipAdd]}>
            <Plus size={15} color={colors.text} /><Text style={s.chipText}>{S.add}</Text>
          </TouchableOpacity>
        )}
      </View>
      <Text style={s.small}>{kept ? S.kept : mine.pro && top ? S.capPro : S.sub}</Text>
      {full && !mine.pro ? (
        <View testID="states-full" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 }}>
          <Text style={[s.small, { color: colors.text, fontWeight: '700' }]}>{S.capFree}</Text>
          <TouchableOpacity onPress={() => reach('states')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.gold }}>{S.seePro} ›</Text></TouchableOpacity>
        </View>
      ) : null}
      {failed ? <Text accessibilityRole="alert" style={[s.small, { color: colors.error }]}>{S.failed}</Text> : null}
      {adding ? <StateSheet title={S.pick} has={mine.states} onClose={() => setAdding(false)} onPick={c => { void countEvent('state_picked'); void save([...mine.states, c]); }} /> : null}
    </View>
  );
}

/** One state at a time. Nothing is drawn for a member with one state. */
export function StateChips({ states, value, onChange, all }: { states: readonly string[]; value: string; onChange: (code: string) => void; /** a first chip for all of them together (its value is '') */ all?: string }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  if (states.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      {[...(all ? [''] : []), ...states].map(code => (
        <TouchableOpacity key={code} testID={`state-${code}`} accessibilityRole="radio" accessibilityState={{ checked: code === value }} onPress={() => onChange(code)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <View style={[s.pill, code === value && s.chipOn]}><Text style={[s.chipText, code === value && { color: colors.cyan }]}>{code ? nameOfState(code) : all}</Text></View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const makeS = (c: ColorTokens) => StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 12, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: 14, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.bgElevated, maxWidth: '100%' },
  chipOn: { borderColor: c.cyan + '88', backgroundColor: c.cyan + '18' },
  chipAdd: { gap: 6, paddingRight: 16, borderStyle: 'dashed', backgroundColor: 'transparent', borderColor: c.textTertiary },
  chipText: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: c.text },
  chipX: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: c.border },
  small: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  sheet: { width: '100%', maxWidth: 420, maxHeight: '86%', borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 4, paddingTop: 4 },
  title: { fontSize: 17, fontWeight: '900', color: c.text },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  find: { minHeight: 44, marginHorizontal: 14, marginBottom: 8, borderRadius: 10, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, fontSize: 16, color: c.text, backgroundColor: c.background },
  item: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  itemText: { fontSize: 15, color: c.text },
});
