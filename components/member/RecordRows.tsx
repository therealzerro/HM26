/**
 * RECORD-2 Parts 1 and 3: the compact day row on the app's Track Record. What a row says and measures comes from lib/recordRows.ts, the one
 * component the public state pages use too; the match colours are matchLook's, as everywhere. This file only draws.
 */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import ChevronDown from 'lucide-react-native/dist/esm/icons/chevron-down';
import ChevronUp from 'lucide-react-native/dist/esm/icons/chevron-up';
import { theme } from '@/constants/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { useTheme } from '@/lib/theme';
import { matchLook } from '@/lib/memberMatch';
import type { GradedTile } from '@/lib/homeGraded';
import type { Scope } from '@/lib/memberData';
import { ROW, ROW_COPY, rowDate, type RecordItem, type RecordRow } from '@/lib/recordRows';
import { tagged } from '@/components/member/Match';

const MONO = theme.typography.fontFamily.monoBold;

function MiniTile({ t }: { t: GradedTile }) {
  const { colors, scheme } = useTheme();
  const look = t.type ? matchLook(t.type, colors, scheme) : null;
  return (
    <View {...tagged(t.type ?? undefined)} testID={look ? 'row-lit' : 'row-dim'} style={{ flex: 1, minWidth: 0, minHeight: ROW.height - 10, borderRadius: ROW.radius, borderWidth: 1, borderColor: look ? look.fill : colors.border, backgroundColor: look ? look.fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: ROW.digits, lineHeight: ROW.digitsLine, fontFamily: MONO, fontWeight: '900', color: look ? look.ink : colors.textSecondary }}>{t.digits}</Text>
      {look ? <Text style={{ fontSize: ROW.draw, lineHeight: ROW.drawLine, fontWeight: '800', textAlign: 'center', color: look.ink }}>{t.draw}{t.more ? ` +${t.more}` : ''}</Text> : null}
    </View>
  );
}
function DateCell({ r, named }: { r: RecordRow; named: boolean }) {
  const { colors } = useTheme();
  const d = rowDate(r.date);
  return (
    <View style={{ width: ROW.date }}>
      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: colors.textSecondary }}>{named ? C.boardName[r.board] : d.weekday}</Text>
      <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, fontWeight: '800', color: colors.text }}>{d.day}</Text>
    </View>
  );
}
const line = (r: RecordRow) => `${rowDate(r.date).weekday}, ${rowDate(r.date).day}. ${(r.tiles ?? []).map(t => `${t.digits.split('').join(' ')}${t.place ? `, ${t.place}` : ''}`).join('. ')}`;

/** The day's full cards, as Home's sheet and the record pages draw them: place, score, number, and where it came up. */
function FullCards({ r }: { r: RecordRow }) {
  const { colors, scheme } = useTheme();
  return (
    <View testID="row-full" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4, paddingBottom: 12 }}>
      {r.tiles!.map((t, i) => {
        const look = t.type ? matchLook(t.type, colors, scheme) : null;
        return (
          <View key={i} style={{ flexBasis: '31%', flexGrow: 1, minHeight: 88, borderRadius: 10, borderWidth: 1, borderColor: look ? look.fill : colors.border, backgroundColor: colors.card, padding: 6, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>{C.posted[i]}</Text>
              {t.score == null ? null : <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>ZK6 {t.score}</Text>}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 3 }}>
              {t.digits.split('').map((d, k) => <View key={k} style={{ width: 22, height: 32, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: look ? look.fill : 'transparent' }}><Text style={{ fontSize: 20, fontWeight: '900', fontFamily: MONO, color: look ? look.ink : colors.textSecondary }}>{d}</Text></View>)}
            </View>
            {t.place ? <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', textAlign: 'center', color: colors.text }}>{t.place}{t.more ? ` +${t.more}` : ''}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** `full` = the rows a tap opens under this one (every board of the day that is on the record in this view). */
function DayRow({ r, full, named, open0 = false }: { r: RecordRow; full?: RecordRow[]; named: boolean; open0?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(open0);
  if (!r.tiles || r.note) {
    return (
      <View style={{ paddingVertical: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ROW.gap, minHeight: ROW.height - 8 }}>
          <DateCell r={r} named={named} />
          {r.tiles ? r.tiles.map((t, i) => <MiniTile key={i} t={t} />) : <Text style={{ flex: 1, fontSize: 13, color: colors.textSecondary }}>{r.note}</Text>}
        </View>
        {r.tiles ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginLeft: ROW.date + ROW.gap }}>{r.note}</Text> : null}
      </View>
    );
  }
  const cells = <><DateCell r={r} named={named} />{r.tiles.map((t, i) => <MiniTile key={i} t={t} />)}</>;
  const row = { flexDirection: 'row', alignItems: 'center', gap: ROW.gap, minHeight: ROW.height, paddingVertical: 4 } as const;
  if (!full) return <View style={row}>{cells}</View>;
  return (
    <View>
      <TouchableOpacity testID="record-row" accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${line(r)}. ${open ? ROW_COPY.close : ROW_COPY.open}`} onPress={() => setOpen(v => !v)} activeOpacity={0.85} style={row}>{cells}</TouchableOpacity>
      {open ? full.map(f => <View key={f.board}>{full.length > 1 ? <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textSecondary, marginBottom: 2 }}>{C.board[f.board]}</Text> : null}<FullCards r={f} /></View>) : null}
    </View>
  );
}

export function RecordRows({ items, fullOf, named }: { items: readonly RecordItem[]; /** several boards in view: a Midday or Evening row says which it is */ named: boolean; /** every board of that day in this view */ fullOf: (date: string) => RecordRow[] }) {
  const { colors } = useTheme();
  const rule = { borderTopWidth: 1, borderTopColor: colors.border } as const;
  const main: Scope = 'allday';
  return (
    <View testID="record-rows">
      {items.map((i, k) => (
        <View key={i.kind === 'day' ? `${i.row.date}${i.row.board}` : `q${i.from}`} style={k ? rule : null}>
          {i.kind === 'day' ? <DayRow r={i.row} full={i.row.tiles ? fullOf(i.row.date) : undefined} named={named && i.row.board !== main} /> : <Quiet i={i} />}
        </View>
      ))}
    </View>
  );
}
function Quiet({ i }: { i: Extract<RecordItem, { kind: 'quiet' }> }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const Mark = open ? ChevronUp : ChevronDown;
  return (
    <View>
      <TouchableOpacity testID="record-quiet" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(v => !v)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 13, color: colors.textSecondary }}>{i.line}</Text><Mark size={16} color={colors.textSecondary} />
      </TouchableOpacity>
      {open ? i.rows.map(r => <DayRow key={r.date + r.board} r={r} named={false} />) : null}
    </View>
  );
}
