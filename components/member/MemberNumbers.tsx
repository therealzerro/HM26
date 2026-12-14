/**
 * MKT-108 M5 — My numbers (the member Number Book).
 * The member's own list, kept on their device. "Add today's … board" offers ONLY
 * boards the server served this member (Free: the All-Day board once released;
 * Pro: all three), so it can never hand over a number the member may not see.
 * Past draws shown are plain results from the member's own state, last 7 days.
 */
import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m, INK } from '@/components/member/MemberPage';
import { Cells, LoadFailed, MemberNav, useMemberLoad } from '@/components/member/parts';
import { getHomeStream, getSession } from '@/lib/memberAuth';
import { addDays, boardState, fmtDay, getBoards, getResults, threeDigits, SCOPES } from '@/lib/memberData';
import { MAX_NOTE, MAX_NUMBERS, addNumbers, drawsFor, loadList, removeNumber, saveList, type MyNumber } from '@/lib/myNumbers';
import { STREAMS } from '@/site/streams';

export default function MemberNumbers() {
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    const [boards, home] = await Promise.all([getBoards(s, a.today_et, a.today_et), getHomeStream(s).catch(() => null)]);
    const stream = STREAMS.find(x => x.code === home) ?? null;
    const results = stream ? await getResults(s, addDays(a.today_et, -7), a.today_et, stream.code) : [];
    return { boards, stream, results, userId: s.user_id };
  }, []);
  const [list, setList] = useState<MyNumber[] | null>(null);
  const [digits, setDigits] = useState(''); const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const userId = state?.data.userId;
  useEffect(() => { if (userId) void loadList(userId).then(setList); }, [userId]);

  const commit = async (next: MyNumber[], added: number | null) => {
    try {
      const s = await getSession(); if (!s) return;
      await saveList(s.user_id, next); setList(next);
      setMsg(added === null ? null : added > 0 ? C.addedSome.replace('{n}', String(added)) : C.addedNone);
    } catch { setMsg(C.saveFailed); }
  };
  const add = (ds: string[], n = '') => {
    if (!list || !state) return;
    if (list.length >= MAX_NUMBERS) { setMsg(C.full); return; }
    const r = addNumbers(list, ds, state.access.today_et, n);
    void commit(r.list, r.added);
  };
  const addOne = () => { const d = threeDigits(digits); if (!d) { setMsg(C.checkBad); return; } add([d], note.trim()); setDigits(''); setNote(''); };

  return (
    <MemberPage title={C.numbersTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.numbersTitle}</Text>
      <Text style={m.p}>{C.numbersSub}</Text>
      {state && list ? (
        <View>
          <Text style={m.label} nativeID="add-digits">{C.addLabel}</Text>
          <TextInput value={digits} onChangeText={t => setDigits(t.replace(/[^0-9]/g, '').slice(0, 3))} onSubmitEditing={addOne} accessibilityLabel={C.addLabel} accessibilityLabelledBy="add-digits" keyboardType="number-pad" inputMode="numeric" maxLength={3} autoComplete="off" autoCorrect={false} spellCheck={false} style={m.input} />
          <Text style={m.label} nativeID="add-note">{C.noteLabel}</Text>
          <TextInput value={note} onChangeText={t => setNote(t.slice(0, MAX_NOTE))} onSubmitEditing={addOne} accessibilityLabel={C.noteLabel} accessibilityLabelledBy="add-note" maxLength={MAX_NOTE} style={m.input} />
          <TouchableOpacity accessibilityRole="button" onPress={addOne} style={m.btn}><Text style={m.btnText}>{C.addButton}</Text></TouchableOpacity>
          {SCOPES.map(sc => {
            const st = boardState(sc, state.access.today_et, state.data.boards, state.access.pro, state.at);
            return st.kind !== 'open' ? null : (
              <TouchableOpacity key={sc} accessibilityRole="button" onPress={() => add(st.picks.map(p => p.posted_order))} style={[m.btn, m.btnPlain, { marginTop: 10 }]}>
                <Text style={m.btnText}>{C.addBoard.replace('{board}', C.boardName[sc])}</Text>
              </TouchableOpacity>
            );
          })}
          {msg ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 12, marginBottom: 0, fontWeight: '700' }]}>{msg}</Text> : null}

          <View style={{ marginTop: 20 }}>
            {list.length === 0 ? <Text style={m.p}>{C.numbersEmpty}</Text> : list.map(x => {
              const draws = state.data.stream ? drawsFor(x.digits, state.data.results) : [];
              return (
                <View key={x.digits} style={[m.row, { paddingVertical: 10 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Cells digits={x.digits} />
                    <Text style={{ color: INK, fontSize: 16, flex: 1 }}>{x.note}</Text>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={C.removeLabel.replace('{number}', x.digits)} onPress={() => { void commit(removeNumber(list, x.digits), null); }} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <Text style={[m.link, { fontSize: 16 }]}>{C.remove}</Text>
                    </TouchableOpacity>
                  </View>
                  {draws.map((d, i) => (
                    <Text key={i} style={{ color: INK, fontSize: 15, lineHeight: 22, marginTop: 4 }}>
                      {(d.exact ? C.drewExact : C.drewAny).replace('{State}', state.data.stream!.name).replace('{Part}', C.partLabel[d.row.session]).replace('{date}', fmtDay(d.row.date_et))}
                    </Text>
                  ))}
                </View>
              );
            })}
          </View>
          {state.data.stream && list.length > 0 ? <Text style={m.small}>{C.drewWindow.replace('{State}', state.data.stream.name)}</Text> : null}
          <Text style={m.small}>{C.foot}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
