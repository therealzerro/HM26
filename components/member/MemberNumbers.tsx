/**
 * MKT-108 M5 restore step 6 — the member Number Book in the app's own form (operator ruling
 * 2026-12-14). Layout and styles are the app screen's (app/(tabs)/book.tsx): the welcome card,
 * MY LISTS, SAVED SLATES, the list page (Add, From Slate, star, remove, 30-day activity), the
 * saved-slate record, the three small dialogs.
 *
 * It differs from the app screen only in the ruled ways:
 *  1. reads go through the server's member_* functions; lists stay on the member's device
 *     (lib/numberBook.ts, lib/myNumbers.ts); nothing is written to the server;
 *  2. no "what's next" card and no tier line;
 *  3. a draw of a saved number reads DRAWN (a match is a board's); the chip is the ZK6 score;
 *  5. "From Slate" offers ONLY a board the server served this member today.
 * The member's earlier single list ("My numbers", which the number sheet's Save button fills)
 * is the first list of the book.
 *
 * WEBAPP-UI-1 note 2 (Ledger 12/18 1:00 AM; operator: "My plays IS the number book tab, merge them as one."): the tab is My Numbers.
 * "Your week", then Playing (MemberPlays), Tracking (Tracked) and Saved (the book below). One button adds a number; the member then
 * says play, track or save. One screen over the stores there already were: no row moves and nothing is written anywhere new.
 */
import { AnchorCrop } from '@/components/member/Brand';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right';
import GraduationCap from 'lucide-react-native/dist/esm/icons/graduation-cap';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import MapPin from 'lucide-react-native/dist/esm/icons/map-pin';
import Plus from 'lucide-react-native/dist/esm/icons/plus';
import Search from 'lucide-react-native/dist/esm/icons/search';
import StarIcon from 'lucide-react-native/dist/esm/icons/star';
import Target from 'lucide-react-native/dist/esm/icons/target';
import Trash2 from 'lucide-react-native/dist/esm/icons/trash-2';
import { PlayedButton, PlaySheet } from '@/components/member/PlaySheet';
import { PlayLog, PlayingSection, ShareAsk, usePlayLog, useShare } from '@/components/member/MemberPlays';
import { TrackSheet, TrackingSection } from '@/components/member/Tracked';
import { WeekCard } from '@/components/member/WeekCard';
import { isPhone } from '@/lib/memberVisits';
import Zap from 'lucide-react-native/dist/esm/icons/zap';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens, type ShadowTokens } from '@/lib/theme';
import { storage } from '@/lib/storage';
import { confirmAsync } from '@/lib/confirm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionTitle } from '@/components/SectionTitle';
import { ScopeSegment } from '@/components/ScopeSegment';
import { scopeAccent } from '@/lib/scopeAccent';
import { heatTier } from '@/lib/theme/heat';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { Chip } from '@/components/member/Match';
import { MATCH_WORDS } from '@/lib/memberMatch';
import { LoadFailed, go, useMemberLoad } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { addDays, boardState, getBoards, getResults, zk6Score, type ResultRow, type Scope } from '@/lib/memberData';
import { setOf } from '@/lib/memberBoardView';
import { MAX_NUMBERS, addNumbers, loadList, saveList, type MyNumber } from '@/lib/myNumbers';
import { MAX_LISTS, MAX_NAME, MAX_PER_LIST, activityOf, loadLists, saveLists, type BookList, type BookNumber } from '@/lib/numberBook';
import { countEvent } from '@/lib/memberCount';
import { getUsedStates, onlyStates } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';

const B = C.book;
const N = C.mine;
// The per-icon type has no `fill`; the icon itself takes it (the app's star is filled the same way).
const Star = StarIcon as unknown as React.ComponentType<{ size?: number; color?: string; fill?: string }>;
const CODES = STREAMS.map(x => x.code);
const SCOPE_LABEL: Record<string, string> = { midday: 'Midday', evening: 'Evening', allday: 'All Day' };
const MINE = 'mine';
type View_ = { id: string; name: string; scope: Scope; states: string[]; combos: BookNumber[]; kind: 'mine' | 'custom' | 'saved'; savedAt?: string };
// One read of the last 30 days of results per visit to the site, not per visit to this screen.
let cached: { day: string; rows: ResultRow[] } | null = null;

function StateChips({ selected, onToggle }: { selected: string[]; onToggle: (code: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {CODES.map(code => {
        const on = selected.includes(code);
        return (
          <TouchableOpacity key={code} onPress={() => onToggle(code)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={code}
            style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: on ? colors.primary + theme.alpha.border : colors.border, backgroundColor: on ? colors.primaryLight : 'transparent' }}>
            <Text style={{ fontSize: 11, fontWeight: on ? '800' : '600', color: on ? colors.primary : colors.textSecondary }}>{code}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Dialog({ title, sub, onClose, children, ok, okOn, onOk }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode; ok: string; okOn: boolean; onOk: () => void }) {
  const { colors, shadows } = useTheme();
  const m = useMemo(() => makeM(colors, shadows), [colors, shadows]);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={m.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={m.card} onPress={() => {}}>
          <Text style={m.title}>{title}</Text>
          {sub ? <Text style={{ fontSize: 11, color: colors.textTertiary, marginBottom: 12 }}>{sub}</Text> : null}
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <TouchableOpacity style={[m.btn, { backgroundColor: colors.primary, opacity: okOn ? 1 : 0.5 }]} disabled={!okOn} onPress={onOk} accessibilityRole="button">
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{ok}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[m.btn, { backgroundColor: colors.surfaceLight, borderWidth: 1, borderColor: colors.border }]} onPress={onClose} accessibilityRole="button">
              <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>{B.cancel}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function CreateListModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, scope: Scope, states: string[]) => void }) {
  const { colors, shadows } = useTheme();
  const m = useMemo(() => makeM(colors, shadows), [colors, shadows]);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<Scope>('allday');
  const [states, setStates] = useState<string[]>([]);
  const [showStates, setShowStates] = useState(false);
  return (
    <Dialog title={B.createTitle} onClose={onClose} ok={B.create} okOn={!!name.trim()} onOk={() => onCreate(name.trim(), scope, states)}>
      <TextInput style={[m.input, name ? { borderColor: colors.primary } : {}]} value={name} onChangeText={t => setName(t.slice(0, MAX_NAME))} placeholder={B.namePh} placeholderTextColor={colors.textTertiary} accessibilityLabel={B.createTitle} />
      <ScopeSegment value={scope} onChange={setScope as never} size="compact" style={{ marginBottom: 12 }} />
      <TouchableOpacity style={m.statesRow} onPress={() => setShowStates(v => !v)} accessibilityRole="button">
        <MapPin size={14} color={colors.textSecondary} />
        <Text style={{ flex: 1, fontSize: 12, color: colors.textSecondary, fontWeight: '600' }}>{states.length === 0 ? B.statesAll : B.statesSome.replace('{list}', states.join(', '))}</Text>
        <View style={{ transform: [{ rotate: showStates ? '90deg' : '0deg' }] }}><ChevronRight size={14} color={colors.textTertiary} /></View>
      </TouchableOpacity>
      {showStates ? <View style={{ marginBottom: 12 }}><StateChips selected={states} onToggle={c => setStates(p => (p.includes(c) ? p.filter(x => x !== c) : [...p, c]))} /></View> : null}
    </Dialog>
  );
}

function EditStatesModal({ initial, onClose, onSave }: { initial: string[]; onClose: () => void; onSave: (states: string[]) => void }) {
  const [states, setStates] = useState<string[]>(initial);
  return (
    <Dialog title={B.statesTitle} sub={B.statesSub} onClose={onClose} ok={B.save} okOn onOk={() => onSave(states)}>
      <StateChips selected={states} onToggle={c => setStates(p => (p.includes(c) ? p.filter(x => x !== c) : [...p, c]))} />
    </Dialog>
  );
}

function AddNumberModal({ onClose, onAdd }: { onClose: () => void; onAdd: (combo: string, note: string) => void }) {
  const { colors, shadows } = useTheme();
  const m = useMemo(() => makeM(colors, shadows), [colors, shadows]);
  const [combo, setCombo] = useState('');
  const [note, setNote] = useState('');
  const valid = /^\d{3}$/.test(combo);
  return (
    <Dialog title={B.addTitle} onClose={onClose} ok={B.addNumber} okOn={valid} onOk={() => onAdd(combo, note.trim())}>
      <TextInput style={[m.comboInput, valid ? { borderColor: colors.primary } : {}]} value={combo} onChangeText={t => setCombo(t.replace(/\D/g, '').slice(0, 3))} placeholder={B.digitsPh} placeholderTextColor={colors.textTertiary}
        keyboardType="number-pad" inputMode="numeric" maxLength={3} autoComplete="off" accessibilityLabel={B.digitsPh} autoFocus />
      <TextInput style={[m.input, { marginBottom: 14 }]} value={note} onChangeText={t => setNote(t.slice(0, 60))} placeholder={B.notePh} placeholderTextColor={colors.textTertiary} accessibilityLabel={B.notePh} />
    </Dialog>
  );
}

type Ask = 'play' | 'track' | 'save';
/** The tab's one way to add: three digits, then what to do with them. */
function AddAnyModal({ onClose, onPick }: { onClose: () => void; onPick: (what: Ask, digits: string) => void }) {
  const { colors, shadows } = useTheme();
  const m = useMemo(() => makeM(colors, shadows), [colors, shadows]);
  const [digits, setDigits] = useState('');
  const ok = /^\d{3}$/.test(digits);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={m.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={m.card} onPress={() => {}}>
          <Text accessibilityRole="header" style={m.title}>{N.add}</Text>
          <TextInput style={[m.comboInput, ok ? { borderColor: colors.primary } : {}]} value={digits} onChangeText={t => setDigits(t.replace(/\D/g, '').slice(0, 3))} placeholder={B.digitsPh} placeholderTextColor={colors.textTertiary}
            keyboardType="number-pad" inputMode="numeric" maxLength={3} autoComplete="off" accessibilityLabel={B.digitsPh} autoFocus />
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginBottom: 10 }}>{N.addSub}</Text>
          {([['play', N.play, N.playSub], ['track', N.track, N.trackSub], ['save', N.save, N.saveSub]] as const).map(([what, label, sub]) => (
            <TouchableOpacity key={what} disabled={!ok} onPress={() => onPick(what, digits)} style={[m.choice, !ok && { opacity: 0.45 }]} accessibilityRole="button" accessibilityState={{ disabled: !ok }} accessibilityLabel={label}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{label}</Text>
                <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{sub}</Text>
              </View>
              <ChevronRight size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={onClose} accessibilityRole="button"><Text style={{ fontSize: 14, fontWeight: '700', color: colors.textSecondary }}>{B.cancel}</Text></TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const makeM = (colors: ColorTokens, shadows: ShadowTokens) => StyleSheet.create({
  // scrim stays dark in both modes (LIGHT-01) — indigo-tinted full-screen modal backdrop
  backdrop: { flex: 1, backgroundColor: '#1E1B4B77', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: theme.borderRadius.xl, borderWidth: 1, borderColor: colors.border, padding: 22, ...shadows.medium },
  title: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 14 },
  input: { width: '100%', padding: 10, borderRadius: 9, borderWidth: 1.5, borderColor: colors.border, fontSize: 13, color: colors.text, backgroundColor: colors.surface, marginBottom: 10 },
  comboInput: { width: '100%', padding: 12, borderRadius: 9, borderWidth: 1.5, borderColor: colors.border, fontSize: 28, fontWeight: '900', color: colors.text, backgroundColor: colors.surface, marginBottom: 10, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 6, textAlign: 'center' },
  statesRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: theme.borderRadius.lg, alignItems: 'center' },
});

/** Was it drawn in the order the member typed it? `typed` is the member's own saved number, not an engine row. */
const sameOrder = (drawn: string, typed: string) => drawn === typed;

export default function MemberNumbers() {
  const { colors, shadows } = useTheme();
  const s = useMemo(() => makeS(colors, shadows), [colors, shadows]);
  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    const [boards, states, mine, lists, savedRaw] = await Promise.all([
      getBoards(ses, a.today_et, a.today_et), getUsedStates(ses).catch(() => [] as string[]), loadList(ses.user_id), loadLists(ses.user_id, CODES), storage.getItem('saved_slates').catch(() => null),
    ]);
    let saved: View_[] = [];
    try {
      saved = (JSON.parse(savedRaw ?? '[]') as any[]).filter(l => l && l.type === 'saved_slate' && typeof l.id === 'string' && Array.isArray(l.combos)).map(l => ({
        id: l.id, name: String(l.name ?? ''), scope: (['midday', 'evening'].includes(l.scope) ? l.scope : 'allday') as Scope, states: [], kind: 'saved' as const, savedAt: typeof l.savedAt === 'string' ? l.savedAt : undefined,
        combos: (l.combos as any[]).filter(c => c && /^\d{3}$/.test(String(c.combo))).map(c => ({ combo: String(c.combo), note: '', starred: false })),
      }));
    } catch { saved = []; }
    return { boards, states, mine, lists, saved };
  }, []);

  const [mine, setMine] = useState<MyNumber[] | null>(null);
  const [lists, setLists] = useState<BookList[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showStates, setShowStates] = useState(false);
  const [msg, setMsg] = useState('');
  const log = usePlayLog();
  const sharing = useShare(log);
  const [logOpen, setLogOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [asked, setAsked] = useState<{ what: 'play' | 'track'; digits: string } | null>(null);
  const [results, setResults] = useState<ResultRow[] | null>(null);
  useEffect(() => { if (state) { setMine(state.data.mine); setLists(state.data.lists); } }, [state]);
  const note = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 3000); };

  const today = state?.access.today_et ?? '';
  const views = useMemo<View_[]>(() => [
    { id: MINE, name: C.numbersTitle, scope: 'allday', states: [], kind: 'mine', combos: (mine ?? []).map(x => ({ combo: x.digits, note: x.note, starred: x.starred === true })) },
    ...(lists ?? []).map(l => ({ ...l, kind: 'custom' as const })),
  ], [mine, lists]);
  const saved = state?.data.saved ?? [];
  const active = [...views, ...saved].find(l => l.id === activeId) ?? null;
  const all = useMemo(() => views.flatMap(l => l.combos.map(c => c.combo)), [views]);

  // The 30-day activity: draws of the saved numbers among results (in the member's own states when set).
  useEffect(() => {
    if (!state || all.length === 0 || results) return;
    if (cached && cached.day === today) { setResults(cached.rows); return; }
    let off = false;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        // The API caps one answer at 1,000 rows: ten days at a time.
        const parts = await Promise.all([0, 10, 20].map(n => getResults(ses, addDays(today, -(n + 9)), addDays(today, -n))));
        cached = { day: today, rows: parts.flat() };
        if (!off) setResults(cached.rows);
      } catch { /* the book works without the activity lines */ }
    })();
    return () => { off = true; };
  }, [state, all.length, results, today]);
  const activity = useMemo(() => activityOf(all, state && results ? onlyStates(results, state.data.states) : []), [all, results, state]);
  const drawn = (c: string) => activity.get(c)?.count ?? 0;
  const listDrawn = (l: View_) => l.combos.reduce((n, c) => n + drawn(c.combo), 0);
  const when = (d: string) => { const n = Math.round((Date.parse(today) - Date.parse(d)) / 86_400_000); return n <= 0 ? B.today : n === 1 ? B.yesterday : B.ago.replace('{n}', String(n)); };

  const write = useCallback(async (nextMine: MyNumber[] | null, nextLists: BookList[] | null) => {
    try {
      const ses = await getSession(); if (!ses) return;
      if (nextMine) { await saveList(ses.user_id, nextMine); setMine(nextMine); }
      if (nextLists) { await saveLists(ses.user_id, nextLists); setLists(nextLists); }
    } catch { note(C.saveFailed); }
  }, []);
  /** Replace the numbers of the list on screen (My numbers or a named list). */
  const setCombos = (l: View_, combos: BookNumber[]) => {
    if (combos.length > l.combos.length) void countEvent('number_saved'); // one tap, one count, however many numbers it added
    if (l.kind === 'mine') {
      const had = new Map((mine ?? []).map(x => [x.digits, x]));
      void write(combos.slice(0, MAX_NUMBERS).map(c => ({ digits: c.combo, note: c.note, added: had.get(c.combo)?.added ?? today, ...(c.starred ? { starred: true as const } : {}) })), null);
    } else if (l.kind === 'custom') void write(null, (lists ?? []).map(x => (x.id === l.id ? { ...x, combos: combos.slice(0, MAX_PER_LIST) } : x)));
  };
  const create = (name: string, scope: Scope, states: string[], combos: BookNumber[] = []) => {
    if ((lists ?? []).length >= MAX_LISTS) { setShowCreate(false); note(B.listsFull); return; }
    const l: BookList = { id: String(Date.now()), name, scope, states, combos };
    void write(null, [...(lists ?? []), l]); setActiveId(l.id); setShowCreate(false);
  };
  const remove = async (id: string) => {
    if (!(await confirmAsync(B.deleteTitle, B.deleteSub, { confirmLabel: B.delete, destructive: true }))) return;
    void write(null, (lists ?? []).filter(x => x.id !== id)); setActiveId(a => (a === id ? null : a));
  };
  const addOne = (combo: string, text: string) => {
    if (!active) return;
    if (!active.combos.some(c => c.combo === combo)) setCombos(active, [...active.combos, { combo, note: text, starred: false }]);
    setShowAdd(false);
  };
  const pick = (what: Ask, digits: string) => {
    setAdding(false);
    if (what !== 'save') { setAsked({ what, digits }); return; }
    const have = mine ?? [];
    const next = addNumbers(have, [digits], today);
    if (next.added === 0) { note(have.some(x => x.digits === digits) ? N.have : N.full); return; }
    void countEvent('number_saved'); void write(next.list, null); note(N.done);
  };
  // "From Slate" offers only a board the server served this member today (Free: once released; Pro: all three).
  const fromSlate = () => {
    if (!active || !state) return;
    const sc = active.scope;
    const st = boardState(sc, state.access.today_et, state.data.boards, state.access.pro, state.at);
    if (st.kind !== 'open') { note(B.slateNone.replace('{board}', C.tabs[sc])); return; }
    const have = new Set(active.combos.map(c => c.combo));
    const add = st.picks.filter(p => !have.has(p.posted_order)).map(p => ({ combo: p.posted_order, note: B.slateNote.replace('{board}', C.boardName[p.scope]), starred: false, ...(zk6Score(p) == null ? {} : { score: zk6Score(p)! }) }));
    if (add.length === 0) { note(B.slateHave); return; }
    setCombos(active, [...active.combos, ...add]); note(B.slateAdded.replace('{n}', String(add.length)));
  };

  const ordered = useMemo(() => (!active ? [] : [...active.combos].sort((x, y) => drawn(y.combo) - drawn(x.combo))), [active, activity]); // eslint-disable-line react-hooks/exhaustive-deps
  const empty = (mine ?? []).length === 0 && (lists ?? []).length === 0 && saved.length === 0;

  const index = () => (
    <>
      <ScreenHeader
        title={B.title}
        rightSlot={(
          <TouchableOpacity style={s.headerBtn} onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel={N.add}>
            <Plus size={16} color={colors.primary} />
            <Text style={s.headerBtnText}>{N.add}</Text>
          </TouchableOpacity>
        )}
      />
      <ScrollView contentContainerStyle={s.indexContent}>
        {msg ? <Text accessibilityRole="alert" style={[s.listCardMeta, { fontSize: 14, color: colors.primary, marginBottom: 8 }]}>{msg}</Text> : null}
        <WeekCard />
        <PlayingSection log={log} onAll={() => setLogOpen(true)} />
        <TrackingSection pro={!!state?.access.pro} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, minHeight: 44 }}>
          <SectionTitle style={{ marginBottom: 0 }}>{N.saved}</SectionTitle>
          <TouchableOpacity onPress={() => setShowCreate(true)} style={s.textBtn} accessibilityRole="button" accessibilityLabel={B.createTitle}><Text style={s.textBtnText}>{N.newList}</Text></TouchableOpacity>
        </View>
        {empty ? (
          <View style={[s.listCard, { justifyContent: 'space-between' }]}>
            <Text style={[s.listCardMeta, { fontSize: 13, flex: 1, marginTop: 0 }]}>{N.noSaved}</Text>
            <TouchableOpacity style={s.textBtn} accessibilityRole="button"
              onPress={() => create(B.sampleName, 'midday', [], ['248', '069', '357'].map((combo, i) => ({ combo, note: B.sampleNote, starred: i === 0 })))}>
              <Text style={s.textBtnText}>{B.sample}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            {views.map(l => {
              const n = listDrawn(l);
              return (
                <TouchableOpacity key={l.id} style={s.listCard} onPress={() => setActiveId(l.id)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={l.name}>
                  <View style={[s.listAccent, { backgroundColor: scopeAccent(l.scope, colors) }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.listCardName} numberOfLines={1}>{l.name}</Text>
                    <Text style={s.listCardMeta} numberOfLines={1}>
                      {l.combos.length === 1 ? B.countOne : B.count.replace('{n}', String(l.combos.length))} · {SCOPE_LABEL[l.scope]}
                      {l.states.length > 0 ? ` · ${l.states.slice(0, 3).join(', ')}${l.states.length > 3 ? '…' : ''}` : ''}
                    </Text>
                  </View>
                  {n > 0 ? <View style={[s.matchPill, { backgroundColor: 'transparent', borderColor: colors.border }]}><Text style={[s.matchPillText, { color: colors.textSecondary }]}>{n}</Text></View> : null}
                  {l.kind === 'custom' ? (
                    <TouchableOpacity onPress={() => { void remove(l.id); }} style={s.iconBtn} accessibilityRole="button" accessibilityLabel={`${B.delete} ${l.name}`}><Trash2 size={15} color={colors.textTertiary} /></TouchableOpacity>
                  ) : null}
                  <ChevronRight size={16} color={colors.textTertiary} />
                </TouchableOpacity>
              );
            })}
            {saved.length > 0 ? (
              <>
                <SectionTitle tone="gold" style={{ marginTop: 14, marginBottom: 8 }}>{B.savedSlates}</SectionTitle>
                {saved.map(l => (
                  <TouchableOpacity key={l.id} style={[s.listCard, s.savedCard]} onPress={() => setActiveId(l.id)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={l.name}>
                    <Star size={15} color={colors.gold} fill={colors.gold} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.listCardName, { color: colors.gold }]} numberOfLines={1}>{l.name}</Text>
                      <Text style={s.listCardMeta}>{B.savedMeta.replace('{n}', String(l.combos.length))}</Text>
                    </View>
                    <ChevronRight size={16} color={colors.textTertiary} />
                  </TouchableOpacity>
                ))}
              </>
            ) : null}
          </View>
        )}
        <TouchableOpacity style={s.learnCard} onPress={go('/learn')} accessibilityRole="link" accessibilityLabel={B.learn} activeOpacity={0.8}>
          <View style={s.learnIcon}><GraduationCap size={17} color={colors.gold} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.learnTitle}>{B.learn}</Text>
            <Text style={s.listCardMeta}>{B.learnSub}</Text>
          </View>
          <ChevronRight size={16} color={colors.textTertiary} />
        </TouchableOpacity>
        <Text style={[s.listCardMeta, { marginTop: 14, lineHeight: 16 }]}>{isPhone() ? N.savedLine : N.savedLineWide} {C.pastNote}</Text>
      </ScrollView>
    </>
  );

  const detail = (l: View_) => {
    const accent = scopeAccent(l.scope, colors);
    const n = listDrawn(l);
    const k = l.combos.filter(c => drawn(c.combo) > 0).length;
    const last = l.combos.map(c => activity.get(c.combo)?.last).filter((r): r is ResultRow => !!r).sort((x, y) => (x.date_et < y.date_et ? 1 : -1))[0];
    return (
      <>
        <View style={s.detailHeader}>
          <TouchableOpacity style={s.backBtn} onPress={() => setActiveId(null)} accessibilityRole="button" accessibilityLabel={B.back}>
            <ChevronLeft size={18} color={colors.textSecondary} />
            <Text style={s.backText}>{B.back}</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={s.addBtn} onPress={() => setShowAdd(true)} accessibilityRole="button"><Plus size={13} color="#fff" /><Text style={s.addBtnText}>{B.add}</Text></TouchableOpacity>
            <TouchableOpacity style={s.slateBtn} onPress={fromSlate} accessibilityRole="button"><Zap size={13} color={colors.teal} /><Text style={[s.addBtnText, { color: colors.teal }]}>{B.fromSlate}</Text></TouchableOpacity>
          </View>
        </View>
        <ScrollView contentContainerStyle={s.panelContent}>
          <Text accessibilityRole="header" style={s.panelTitle}>{l.name}</Text>
          <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap', marginTop: 6, marginBottom: 14, alignItems: 'center' }}>
            <View style={[s.scopeTag, { borderColor: accent + theme.alpha.tint, backgroundColor: accent + theme.alpha.soft }]}><Text style={[s.scopeTagText, { color: accent }]}>{SCOPE_LABEL[l.scope]}</Text></View>
            <TouchableOpacity style={s.stateTag} disabled={l.kind !== 'custom'} onPress={() => setShowStates(true)} accessibilityRole="button" accessibilityLabel={B.statesTitle}>
              <MapPin size={10} color={colors.textTertiary} />
              <Text style={s.stateTagText}>{l.states.length === 0 ? B.allStates : l.states.join(' · ')}</Text>
            </TouchableOpacity>
          </View>
          {msg ? <Text accessibilityRole="alert" style={[s.comboNote, { color: colors.primary, marginBottom: 10 }]}>{msg}</Text> : null}
          {n > 0 ? (
            <View style={s.activityCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}><Target size={15} color={colors.text} /><Text style={[s.activityTitle, { color: colors.text }]}>{B.activity}</Text></View>
              <Text style={s.activityLine}>
                {n === 1 ? B.activityOne : B.activityLine.replace('{n}', String(n)).replace('{k}', String(k))}
                {last ? B.last.replace('{state}', last.jurisdiction).replace('{part}', C.session[last.session]).replace('{when}', when(last.date_et)) : ''}
              </Text>
              <Text style={[s.comboNote, { marginTop: 4 }]}>{C.pastNote}</Text>
            </View>
          ) : null}
          {l.combos.length === 0 ? (
            <View style={{ alignItems: 'center', padding: 32, gap: 8 }}>
              <AnchorCrop width={130} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{B.emptyTitle}</Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, textAlign: 'center' }}>{B.emptySub}</Text>
              <TouchableOpacity style={s.addBtnOutline} onPress={() => setShowAdd(true)} accessibilityRole="button"><Text style={s.addBtnOutlineText}>{B.emptyAdd}</Text></TouchableOpacity>
            </View>
          ) : ordered.map(item => {
            const a = activity.get(item.combo);
            const tier = typeof item.score === 'number' ? heatTier(item.score, colors) : null;
            return (
              <View key={item.combo} style={[s.comboRow, (a?.count ?? 0) > 0 && s.comboRowHit]}>
                <TouchableOpacity onPress={() => setCombos(l, l.combos.map(c => (c.combo === item.combo ? { ...c, starred: !c.starred } : c)))} style={s.iconBtn} accessibilityRole="button" accessibilityLabel={item.starred ? 'Unstar' : 'Star'}>
                  <Star size={17} color={item.starred ? colors.gold : colors.textTertiary} fill={item.starred ? colors.gold : 'transparent'} />
                </TouchableOpacity>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={s.comboNum}>{item.combo}</Text>
                    <Text style={s.comboSet}>{setOf(item.combo)}</Text>
                    {tier ? <View style={[s.energyChip, { borderColor: tier.color + theme.alpha.border, backgroundColor: tier.color + theme.alpha.faint }]}><Text style={[s.energyChipText, { color: tier.color }]}>{Math.round(item.score!)}</Text></View> : null}
                  </View>
                  {a && a.count > 0 && a.last ? (
                    <TouchableOpacity onPress={go('/patterns')} accessibilityRole="link">
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Chip type={sameOrder(a.last.result_digits, item.combo) ? 'straight' : 'box'} size={10} /><Text style={[s.matchLine, { flexShrink: 1, marginTop: 0, color: sameOrder(a.last.result_digits, item.combo) ? colors.gold : colors.success }]} numberOfLines={1}>
                        {a.last.result_digits} {MATCH_WORDS[sameOrder(a.last.result_digits, item.combo) ? 'straight' : 'box'].under} ·                         {a.count === 1 ? B.drawnOne : B.drawnMany.replace('{n}', String(a.count))} · {a.last.jurisdiction} {C.session[a.last.session]} {when(a.last.date_et)}
                        <Text style={{ color: colors.primary }}>{B.history}</Text>
                      </Text></View>
                    </TouchableOpacity>
                  ) : <Text style={s.comboNote} numberOfLines={1}>{item.note?.replace(/^ZK6 [1-6](st|nd|rd|th)$/, 'ZK6') || B.noNote}</Text>}
                </View>
                <PlayedButton digits={item.combo} source="number_book" style={s.iconBtn} compact />
                <TouchableOpacity onPress={go('/check')} style={s.iconBtn} accessibilityRole="link" accessibilityLabel={C.sheet.check}><Search size={17} color={colors.primary} /></TouchableOpacity>
                <TouchableOpacity onPress={() => setCombos(l, l.combos.filter(c => c.combo !== item.combo))} style={s.iconBtn} accessibilityRole="button" accessibilityLabel={C.removeLabel.replace('{number}', item.combo)}><Trash2 size={16} color={colors.textTertiary} /></TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      </>
    );
  };

  const savedSlate = (l: View_) => (
    <>
      <View style={s.detailHeader}>
        <TouchableOpacity style={s.backBtn} onPress={() => setActiveId(null)} accessibilityRole="button" accessibilityLabel={B.back}>
          <ChevronLeft size={18} color={colors.textSecondary} />
          <Text style={s.backText}>{B.back}</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={s.panelContent}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Star size={18} color={colors.gold} fill={colors.gold} />
          <Text accessibilityRole="header" style={[s.panelTitle, { color: colors.gold, flex: 1 }]}>{l.name}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap', marginTop: 6, marginBottom: 12 }}>
          {l.savedAt ? <View style={s.stateTag}><Text style={s.stateTagText}>{B.saved.replace('{date}', new Date(l.savedAt).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }))}</Text></View> : null}
        </View>
        <View style={s.lockNote}><Lock size={12} color={colors.gold} /><Text style={s.lockNoteText}>{B.lockNote}</Text></View>
        {l.combos.map((item, i) => (
          <View key={item.combo} style={[s.comboRow, { borderColor: colors.gold + theme.alpha.tint }]}>
            <Text style={[s.comboNote, { width: 28 }]}>{C.posted[i] ?? ''}</Text>
            <Text style={s.comboNum}>{item.combo}</Text>
            <Text style={s.comboSet}>{setOf(item.combo)}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      {failed ? <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View>
        : !state || !mine || !lists ? <ScreenHeader title={B.title} />
        : logOpen ? <PlayLog log={log} sharing={sharing} onBack={() => setLogOpen(false)} />
        : !active ? index() : active.kind === 'saved' ? savedSlate(active) : detail(active)}
      {adding ? <AddAnyModal onClose={() => setAdding(false)} onPick={pick} /> : null}
      {asked?.what === 'play' ? <PlaySheet digits={asked.digits} source="typed" onClose={() => setAsked(null)} onSaved={() => { void log.reload(); }} /> : null}
      {asked?.what === 'track' ? <TrackSheet digits={asked.digits} onClose={() => setAsked(null)} /> : null}
      <ShareAsk {...sharing} />
      {showCreate ? <CreateListModal onClose={() => setShowCreate(false)} onCreate={create} /> : null}
      {showAdd ? <AddNumberModal onClose={() => setShowAdd(false)} onAdd={addOne} /> : null}
      {showStates && active && active.kind === 'custom' ? (
        <EditStatesModal initial={active.states} onClose={() => setShowStates(false)} onSave={states => { void write(null, (lists ?? []).map(x => (x.id === active.id ? { ...x, states } : x))); setShowStates(false); }} />
      ) : null}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens, shadows: ShadowTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // Index
  indexContent: { padding: theme.layout.screenInset, paddingBottom: 32 },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.primary + theme.alpha.border, backgroundColor: colors.primaryLight },
  headerBtnText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  listCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 8, ...shadows.glow },
  listAccent: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  listCardName: { fontSize: 14, fontWeight: '700', color: colors.text },
  listCardMeta: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  savedCard: { borderColor: colors.gold + theme.alpha.tint },
  matchPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 99, backgroundColor: colors.gold + theme.alpha.soft, borderWidth: 1, borderColor: colors.gold + theme.alpha.tint },
  matchPillText: { fontSize: 10, fontWeight: '800', color: colors.gold, fontFamily: theme.typography.fontFamily.monoBold },
  learnCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.goldLight, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.gold + theme.alpha.tint, padding: 14, marginTop: 14, marginBottom: 8 },
  learnIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.gold + theme.alpha.soft },
  learnTitle: { fontSize: 13, fontWeight: '700', color: colors.gold },
  nextCard: { backgroundColor: colors.surface, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 8 },
  nextCardTitle: { fontSize: 12, fontWeight: '800', color: colors.text, flex: 1 },
  nextCardLine: { fontSize: 11, lineHeight: 18 },
  plusBadge: { backgroundColor: colors.primaryLight, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99 },
  plusBadgeText: { fontSize: 8, fontWeight: '800', color: colors.primary },
  proLine: { fontSize: 11, color: colors.textTertiary, textAlign: 'center', marginTop: 14 },

  textBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  textBtnText: { fontSize: 14, fontWeight: '700', color: colors.cyan },

  // Detail
  detailHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.layout.screenInset, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingRight: 10 },
  backText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  panelContent: { padding: theme.layout.screenInset, paddingBottom: 32 },
  panelTitle: { fontSize: 20, fontWeight: '900', color: colors.text },
  scopeTag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, borderWidth: 1 },
  scopeTagText: { fontSize: 10, fontWeight: '800' },
  stateTag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceLight, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99, borderWidth: 1, borderColor: colors.border },
  stateTagText: { fontSize: 10, color: colors.textTertiary, fontWeight: '600' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.borderRadius.md },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 }, // white-on-primary: intentional in both modes (LIGHT-01)
  slateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.teal + theme.alpha.soft, borderColor: colors.teal + theme.alpha.border, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.borderRadius.md },

  activityCard: { backgroundColor: colors.goldLight, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: colors.gold + theme.alpha.tint, padding: 12, marginBottom: 12 },
  activityTitle: { fontSize: 10, fontWeight: '800', color: colors.gold, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },
  activityLine: { fontSize: 12, color: colors.text, fontWeight: '600' },

  comboRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, paddingVertical: 10, paddingHorizontal: 8, marginBottom: 8, ...shadows.glow },
  comboRowHit: { borderColor: colors.borderMed },
  comboNum: { fontSize: 22, fontWeight: '900', color: colors.text, letterSpacing: 3, fontFamily: theme.typography.fontFamily.monoBold },
  comboSet: { fontSize: 10, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono },
  comboNote: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  matchLine: { fontSize: 10, fontWeight: '800', color: colors.gold, fontFamily: theme.typography.fontFamily.monoBold, marginTop: 3 },
  energyChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, borderWidth: 1 },
  energyChipText: { fontSize: 9, fontWeight: '800', fontFamily: theme.typography.fontFamily.monoBold },
  iconBtn: { padding: 9, alignItems: 'center', justifyContent: 'center' },

  addBtnOutline: { borderWidth: 1.5, borderColor: colors.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: theme.borderRadius.lg },
  addBtnOutlineText: { color: colors.primary, fontWeight: '700', fontSize: 13 },

  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.goldLight, borderRadius: theme.borderRadius.md, padding: 10, marginBottom: 14, borderWidth: 1, borderColor: colors.gold + theme.alpha.tint },
  lockNoteText: { fontSize: 11, color: colors.gold, fontWeight: '600', flex: 1 },
});
