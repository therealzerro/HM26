/**
 * TRIPLE BOARD SIGNAL, after the day is over (Ledger 2026-12-16, 9:57 AM, section 4). For every member, Free and Pro:
 *  - TripleDot     the small ember mark on a calendar day that had one.
 *  - TripleLegend  what the mark means, drawn only where a mark is drawn.
 *  - TripleDayLine the Results day view: the mark, the name, and the number, which opens its page.
 * It says where a number was posted and nothing about matches: no count, no "likelier". Finished days only (triplePast).
 * The boards come from member_boards, so a board not open to this member yet is not in them and the day carries no mark.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { TripleMark } from '@/components/TripleMark';
import { TripleDigits, useEmber } from '@/components/member/TripleArt';
import { go } from '@/components/member/parts';
import { TRIPLE_COPY as T } from '@/constants/tripleCopy';
import { getSession } from '@/lib/memberAuth';
import { getBoards, numberPath } from '@/lib/memberData';
import { triplePast, type Triple } from '@/lib/memberTriple';
import { useTheme } from '@/lib/theme';

const NONE: ReadonlyMap<string, Triple[]> = new Map();
/** The days from `from` to `to` that had one. Read after the screen is drawn; if it cannot be read there is no mark. */
export function useTriplePast(from: string | null, to: string | null, today: string | null): ReadonlyMap<string, Triple[]> {
  const [got, setGot] = useState(NONE);
  useEffect(() => {
    let live = true;
    setGot(NONE);
    if (!from || !to || !today || from > to) return;
    void (async () => { try { const s = await getSession(); if (!s) return; const m = triplePast(today, await getBoards(s, from, to)); if (live) setGot(m); } catch { /* no mark */ } })();
    return () => { live = false; };
  }, [from, to, today]);
  return got;
}

export function TripleDot({ size = 11 }: { size?: number }) {
  const { ember } = useEmber();
  return <View accessible accessibilityRole="image" accessibilityLabel={T.past.day}><TripleMark size={size} color={ember} /></View>;
}
export function TripleLegend({ label = T.past.legend }: { label?: string }) {
  const { colors } = useTheme();
  const { ember } = useEmber();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><TripleMark size={12} color={ember} /><Text style={{ flexShrink: 1, fontSize: 11, color: colors.textSecondary }}>{label}</Text></View>;
}
export function TripleDayLine({ date, triples }: { date: string; triples: readonly Triple[] | undefined }) {
  const { ember } = useEmber();
  if (!triples?.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 }}>
      <TripleMark size={15} color={ember} />
      <Text style={{ fontSize: 13, fontWeight: '800', color: ember }}>{T.past.day}</Text>
      {triples.map(t => <TouchableOpacity key={t.digits} accessibilityRole="link" accessibilityLabel={`${T.open}: ${t.digits.split('').join(' ')}`} onPress={go(numberPath({ slate_date: date, scope: 'allday', rank: t.places.allday }))} style={{ minHeight: 44, justifyContent: 'center' }}><TripleDigits digits={t.digits} size={15} /></TouchableOpacity>)}
    </View>
  );
}
