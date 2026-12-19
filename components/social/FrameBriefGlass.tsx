/* BRIEF-2 (Ledger 12/19 2:45 AM ET): what the Anchor's screen shows on the framed Pro and Member briefs. It draws the model and nothing else
   (lib/social/frameBrief.ts); both tiers share one tile. Sizes are logical: twice these at 1080 × 1350. The smallest text is 8.5, 17 px on the
   picture. Digits: 17 and up, 34 px (the F6 floor is 31.5). Gold = exact order or the way in, green = any order: the app's own two colours. */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import { darkColors as T } from '@/lib/theme/palettes';
import { FRAME_COPY, type FrameBoard, type FrameDone, type FrameModel, type FrameTile } from '@/lib/social/frameBrief';

const SANS = 'Inter_400Regular', BOLD = 'Inter_700Bold', MONO = 'JetBrainsMono_400Regular', MONO_B = 'JetBrainsMono_700Bold';
const INK = '#0A0613', CYAN = '#67E8F9', EMBER = '#FF8A4A';   // cyan as the brief has had it; ember = the triple (MKT-88: gold is for a drawn exact order)
const DIM = 'rgba(255,255,255,0.72)', FAINT = 'rgba(255,255,255,0.42)';

/** The one tile of both tiers: the score in the corner, then the number and its set. */
function Tile({ t, covered, own }: { t: FrameTile; covered: boolean; own: boolean }) {
  // Covered: the lock and the score side by side. Free's own board has the larger score: it is what the line under the row explains.
  if (covered) return (
    <View style={[s.tile, s.shut, own ? s.shutOwn : s.tileCovered]}><Lock size={own ? 13 : 11} color={own ? '#C084FC' : T.gold} strokeWidth={2.6} />{t.score ? <Text style={[s.chip, own ? s.chipOwn : s.chipGold]}>{t.score}</Text> : null}</View>
  );
  return (
    <View style={[s.tile, t.triple && s.tileTriple]}>
      <View style={s.corners}>{t.score ? <Text style={s.chip}>{t.score}</Text> : null}</View>
      <Text style={[s.digits, t.triple && { color: EMBER }]}>{t.digits}</Text>
      <Text style={s.set}>{t.set}</Text>
    </View>
  );
}
function Board({ b }: { b: FrameBoard }) {
  return (
    <View>
      <View style={s.head}><Text style={s.board}>{b.label}</Text>{b.has ? <Text style={s.has}>{b.has}</Text> : null}</View>
      <View style={s.row}>{b.tiles.map((t, i) => <Tile key={i} t={t} covered={b.covered} own={!!b.own} />)}</View>
      {b.line ? <Text style={s.line}>{b.line}</Text> : null}
    </View>
  );
}
function Done({ t, covered }: { t: FrameDone; covered: boolean }) {
  const hit = t.type === 'straight' ? s.exact : t.type === 'box' ? s.any : null, ink = hit ? { color: INK } : null;
  return (
    <View style={[s.done, hit, !hit && s.miss]}>
      {covered ? <View style={{ paddingVertical: 2.5 }}><Lock size={11} color={hit ? INK : FAINT} strokeWidth={2.6} /></View> : <Text style={[s.doneDigits, ink]}>{t.digits}</Text>}
      <Text style={[s.place, ink]} numberOfLines={1}>{t.under ?? ' '}</Text>
    </View>
  );
}

export function FrameBriefGlass({ m, date, sides }: { m: FrameModel; date: string; /** the helmet stands in the last lines: the foot line's width on each side of it */ sides?: { left: number; right: number } | null }) {
  const free = m.tier === 'free', cut = m.foot.indexOf('No ranking');
  return (
    <>
      <View style={s.header}>
        <Text style={s.brand}>{FRAME_COPY.brand} <Text style={{ color: CYAN }}>{FRAME_COPY.accent}</Text></Text>
        {m.triple ? <Text style={s.triple}>{m.triple}</Text> : null}
        <Text style={s.kicker}>{m.kicker}</Text>
        <Text style={s.date}>{date}</Text>
      </View>
      {m.boards.map(b => <View key={b.label} style={free && s.air}><Board b={b} /></View>)}
      {m.yesterday ? (
        <View style={free && s.air}>
          <View style={s.bestRow}><Text style={s.best}>{m.yesterday.title}</Text>
            <View style={s.legend}>{(['straight', 'box'] as const).map(k => <View key={k} style={s.key}><View style={[s.square, { backgroundColor: k === 'straight' ? T.gold : T.success }]} /><Text style={[s.keyText, { color: k === 'straight' ? T.gold : T.success }]}>{FRAME_COPY.legend[k]}</Text></View>)}</View></View>
          <View style={s.row}>{m.yesterday.tiles.map((t, i) => <Done key={i} t={t} covered={m.yesterday!.covered} />)}</View>
        </View>
      ) : null}
      {/* fix 3: whatever height is left goes between these three, evenly, down to the frame's edge */}
      <View style={s.end}>
        <View style={s.cta}><Text style={s.ctaText} numberOfLines={1}>{m.cta}</Text></View>
        <Text style={s.sub} numberOfLines={1}>{m.sub}</Text>
        {sides ? <View style={s.footRow}>
          <Text style={[s.foot, { width: sides.left, textAlign: 'left' }]}>{m.foot.slice(0, cut).trim().replace('engine. ', 'engine.\n')}</Text><Text style={[s.foot, { width: sides.right, textAlign: 'right' }]}>{m.foot.slice(cut).replace('any ', 'any\n')}</Text>
        </View> : <Text style={s.foot}>{m.foot}</Text>}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  brand: { color: '#fff', fontFamily: BOLD, fontSize: 12, lineHeight: 13.5, letterSpacing: 0.8 },
  kicker: { color: '#C084FC', fontFamily: BOLD, fontSize: 9, lineHeight: 12, letterSpacing: 1.6 },
  date: { color: DIM, fontFamily: MONO_B, fontSize: 9, lineHeight: 12, letterSpacing: 1 },
  triple: { color: EMBER, fontFamily: BOLD, fontSize: 8.5, lineHeight: 12, letterSpacing: 0.6 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  board: { color: CYAN, fontFamily: BOLD, fontSize: 8.5, lineHeight: 10.5, letterSpacing: 1.4 },
  has: { color: T.gold, fontFamily: BOLD, fontSize: 8.5, lineHeight: 10.5, letterSpacing: 0.8 },
  best: { color: '#fff', fontFamily: BOLD, fontSize: 9, lineHeight: 11.5 },
  bestRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', gap: 9 }, key: { flexDirection: 'row', alignItems: 'center', gap: 3 }, square: { width: 6.5, height: 6.5, borderRadius: 1 },
  keyText: { fontFamily: BOLD, fontSize: 8.5, lineHeight: 11.5 },
  air: { marginTop: 4 }, end: { flexGrow: 1, justifyContent: 'space-between', marginTop: 2.5 }, footRow: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: 3, marginTop: 1 },

  tile: { flex: 1, backgroundColor: 'rgba(155,91,255,0.16)', borderWidth: 0.75, borderColor: 'rgba(155,91,255,0.60)', borderRadius: 4, paddingHorizontal: 3, paddingTop: 1, paddingBottom: 0.5 },
  tileCovered: { backgroundColor: 'rgba(255,217,61,0.07)', borderColor: T.gold },
  tileTriple: { backgroundColor: 'rgba(255,106,26,0.16)', borderColor: '#FF6A1A' },
  corners: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  chip: { color: '#E9DDFF', backgroundColor: 'rgba(155,91,255,0.45)', borderRadius: 2.5, paddingHorizontal: 2.5, fontFamily: BOLD, fontSize: 8.5, lineHeight: 10, overflow: 'hidden' },
  chipOwn: { fontSize: 11, lineHeight: 14, paddingHorizontal: 4 },
  chipGold: { color: INK, backgroundColor: T.gold },
  digits: { color: '#fff', textAlign: 'center', fontFamily: MONO_B, fontSize: 17, lineHeight: 14.5, letterSpacing: 1.4 },
  set: { color: DIM, textAlign: 'center', fontFamily: MONO, fontSize: 8.5, lineHeight: 9 },
  line: { color: '#fff', textAlign: 'center', fontFamily: BOLD, fontSize: 9, lineHeight: 11.5, marginTop: 2.5 },
  shut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingTop: 4, paddingBottom: 4 }, shutOwn: { paddingTop: 6, paddingBottom: 6 },

  done: { flex: 1, alignItems: 'center', borderRadius: 4, borderWidth: 0.75, borderColor: 'transparent', paddingVertical: 0.5 },
  exact: { backgroundColor: T.gold, borderColor: T.gold },
  any: { backgroundColor: T.success, borderColor: T.success },
  miss: { borderColor: 'rgba(255,255,255,0.16)' },
  doneDigits: { color: FAINT, fontFamily: MONO_B, fontSize: 15, lineHeight: 13.5, letterSpacing: 1 },
  place: { color: FAINT, fontFamily: BOLD, fontSize: 8.5, lineHeight: 10 },

  cta: { backgroundColor: T.gold, borderRadius: 5, alignItems: 'center', justifyContent: 'center', paddingVertical: 1.5 },
  ctaText: { color: INK, fontFamily: BOLD, fontSize: 14.5, lineHeight: 17.5 },
  sub: { color: '#fff', textAlign: 'center', fontFamily: BOLD, fontSize: 9, lineHeight: 11 },
  foot: { color: DIM, textAlign: 'center', fontFamily: SANS, fontSize: 8.5, lineHeight: 9.75 },
});
