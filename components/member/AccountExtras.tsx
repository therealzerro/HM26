/** MKT-108 M5 — member-build additions to the Account page: the states you follow (kept on the device) and the word list. */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ACCOUNT_EXTRA_COPY as A } from '@/constants/memberAccountCopy';
import { m, INK, PAPER } from '@/components/member/MemberPage';
import { getSession } from '@/lib/memberAuth';
import { loadFollowed, saveFollowed, toggleFollowed } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';

const CODES = STREAMS.map(s => s.code);
const sorted = [...STREAMS].sort((a, b) => a.name.localeCompare(b.name));

export default function AccountExtras() {
  const [uid, setUid] = useState<string | null>(null);
  const [followed, setFollowed] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  useEffect(() => { void (async () => { const s = await getSession(); if (!s) return; setUid(s.user_id); setFollowed(await loadFollowed(s.user_id, CODES)); })(); }, []);
  const put = (next: string[]) => { setFollowed(next); if (uid) void saveFollowed(uid, next).catch(() => {}); };
  const names = sorted.filter(s => followed.includes(s.code)).map(s => s.name);
  return (
    <View style={{ marginTop: 28 }}>
      <Text accessibilityRole="header" style={m.h2}>{A.followTitle}</Text>
      <Text style={m.p}>{A.followSub}</Text>
      <Text style={[m.p, { fontWeight: '700' }]}>{followed.length === 0 ? A.followNone : `${A.followCount.replace('{n}', String(followed.length))} ${names.join(', ')}.`}</Text>
      {editing ? (
        <View accessibilityLabel={A.followTitle}>
          {sorted.map(s => {
            const on = followed.includes(s.code);
            return (
              <TouchableOpacity key={s.code} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name} onPress={() => put(toggleFollowed(followed, s.code))} style={[m.row, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: INK, backgroundColor: on ? INK : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Text style={{ color: PAPER, fontSize: 16, fontWeight: '800', lineHeight: 20 }}>✓</Text> : null}
                </View>
                <Text style={{ color: INK, fontSize: 18, fontWeight: on ? '700' : '400' }}>{s.name}</Text>
              </TouchableOpacity>
            );
          })}
          {followed.length > 0 ? <TouchableOpacity accessibilityRole="button" onPress={() => put([])} style={m.linkRow}><Text style={m.link}>{A.followClear}</Text></TouchableOpacity> : null}
        </View>
      ) : null}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: editing }} onPress={() => setEditing(e => !e)} style={[m.btn, m.btnPlain]}>
        <Text style={m.btnText}>{editing ? A.followDone : A.followEdit}</Text>
      </TouchableOpacity>

      <Text accessibilityRole="header" style={[m.h2, { marginTop: 32 }]}>{A.wordsTitle}</Text>
      {A.words.map(w => (
        <View key={w.t} style={[m.row, { paddingVertical: 10 }]}>
          <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{w.t}</Text>
          <Text style={{ color: INK, fontSize: 16, lineHeight: 24, marginTop: 2 }}>{w.d}</Text>
        </View>
      ))}
    </View>
  );
}
