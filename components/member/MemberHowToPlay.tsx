/**
 * LAUNCH-1 section 7: How to play. One screen per state inside the signed-in app.
 * Free: the member's own state (other states open the Pro sheet). Pro: every state.
 * Reads nothing but the member's own state; every fact comes from lib/howToPlay.ts (read on each lottery's own site).
 * The one outside link is the lottery's own address, plain, opened as is: no affiliate or tracking link, no ticket sale.
 * LAUNCH-1 7b (Ledger 12/16 7:07 PM): plus ONE "Where to play" button, the same link on every state and at the top of the list,
 * only while the operator has it on in the console. Under it always the availability line, and the paid line while the paid box is ticked.
 */
import React, { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right';
import ExternalLink from 'lucide-react-native/dist/esm/icons/external-link';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { LoadFailed, useMemberLoad } from '@/components/member/parts';
import { useProSheet } from '@/components/member/ProCovered';
import { getHomeStream } from '@/lib/memberAuth';
import { getWherePlay } from '@/lib/memberData';
import { WHERE_PLAY_COPY, wherePlayShown, type WherePlay } from '@/constants/wherePlay';
import { HOW_COPY as H, howToPlayAll, howToPlayFor, mayOpen, type HowToPlay } from '@/lib/howToPlay';

const back = () => { if (router.canGoBack()) router.back(); else router.replace('/home' as never); };
const fmtRead = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default function MemberHowToPlay() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const params = useLocalSearchParams<{ s?: string }>();
  const { state, failed, reload } = useMemberLoad(async ses => {
    const [home, where] = await Promise.all([getHomeStream(ses).catch(() => null), getWherePlay(ses).catch(() => null)]);
    return { home, where: wherePlayShown(where) };
  }, []);
  const openPro = useProSheet();
  const [picked, setPicked] = useState<string | null>(null);
  const pro = !!state?.access.pro, home = state?.data?.home ?? null, where = state?.data?.where ?? null;
  const all = useMemo(() => howToPlayAll(), []);
  // Which state is open: the one tapped, else the one in the address, else (Free) the member's own.
  const want = picked ?? (typeof params.s === 'string' ? params.s : null) ?? (pro ? null : home);
  const shown = want && state && mayOpen(pro, home, want) ? howToPlayFor(want) : null;

  const header = (title: string, onBack: () => void) => (
    <View style={s.header}>
      <TouchableOpacity onPress={onBack} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
        <ChevronLeft size={24} color={colors.text} />
      </TouchableOpacity>
      <Text accessibilityRole="header" style={s.title} numberOfLines={1}>{title}</Text>
    </View>
  );

  if (failed) return <SafeAreaView style={s.container} edges={['top']}>{header(H.title, back)}<LoadFailed retry={() => { void reload(); }} /></SafeAreaView>;
  if (!state) return <SafeAreaView style={s.container} edges={['top']}>{header(H.title, back)}</SafeAreaView>;

  if (shown) return (
    <SafeAreaView style={s.container} edges={['top']}>
      {header(`${H.title}: ${shown.place}`, () => { if (pro && (picked || params.s)) { setPicked(null); router.setParams({ s: undefined } as never); } else back(); })}
      <ScrollView contentContainerStyle={s.content}>
        <StatePage h={shown} mine={shown.code === home} where={where} s={s} colors={colors} />
        {pro ? null : <OthersList all={all} home={home} pro={pro} s={s} colors={colors} onOpen={c => mayOpen(pro, home, c) ? setPicked(c) : openPro('howto')} />}
      </ScrollView>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      {header(H.title, back)}
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.sub}>{H.subtitle}</Text>
        {where ? <WhereToPlay w={where} s={s} colors={colors} /> : null}
        {!pro && !home ? (
          <View style={s.card}>
            <Text style={s.body}>{H.noState}</Text>
            <TouchableOpacity onPress={() => router.push('/my-account' as never)} style={s.button} accessibilityRole="button"><Text style={s.buttonText}>{H.toProfile}</Text></TouchableOpacity>
          </View>
        ) : null}
        <OthersList all={all} home={home} pro={pro} s={s} colors={colors} onOpen={c => mayOpen(pro, home, c) ? setPicked(c) : openPro('howto')} />
      </ScrollView>
    </SafeAreaView>
  );
}

type S = ReturnType<typeof makeS>;

/** The one "Where to play" link. The two lines under it are fixed: no setting removes them. */
function WhereToPlay({ w, s, colors }: { w: WherePlay; s: S; colors: ColorTokens }) {
  return (
    <View style={{ gap: 6 }}>
      <TouchableOpacity onPress={() => { void Linking.openURL(w.url); }} style={s.where} accessibilityRole="link" accessibilityLabel={w.words}>
        <Text style={s.whereText}>{w.words}</Text>
        <ExternalLink size={16} color={colors.background} />
      </TouchableOpacity>
      <Text style={s.small}>{WHERE_PLAY_COPY.availability}</Text>
      {w.paid ? <Text style={s.small}>{WHERE_PLAY_COPY.paidLine}</Text> : null}
    </View>
  );
}

function StatePage({ h, mine, where, s, colors }: { h: HowToPlay; mine: boolean; where: WherePlay | null; s: S; colors: ColorTokens }) {
  const lottery = h.lottery;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.card}>
        {mine ? <Text style={s.tag}>{H.yours}</Text> : null}
        <Text style={s.place}>{h.place}</Text>
        <Row k={H.game} v={h.game} s={s} />
        {lottery ? <Row k={H.lottery} v={lottery} s={s} /> : null}
        {h.draws.length ? <Row k={H.draws} v={h.draws.join(' · ')} s={s} /> : null}
      </View>
      <View style={s.card}>
        <Text style={s.label}>{H.times}</Text>
        {h.times.length ? h.times.map(t => <Text key={t.name} style={s.body}><Text style={s.strong}>{t.name}</Text>  {t.text}</Text>) : <Text style={s.body}>{H.noTimes}</Text>}
        {h.untimed.length && h.times.length ? <Text style={s.small}>{H.untimed(h.untimed.join(', '))}</Text> : null}
      </View>
      {h.plays ? (
        <View style={s.card}>
          <Text style={s.label}>{H.plays(lottery ?? 'the lottery')}</Text>
          <View style={s.chips}>{h.plays.map(p => <View key={p} style={s.chip}><Text style={s.chipText}>{p}</Text></View>)}</View>
        </View>
      ) : null}
      {where ? <WhereToPlay w={where} s={s} colors={colors} /> : null}
      {h.url ? (
        <TouchableOpacity onPress={() => { void Linking.openURL(h.url!); }} style={s.link} accessibilityRole="link">
          <Text style={s.linkText}>{lottery ? H.link(lottery) : H.linkPlain}</Text>
          <ExternalLink size={16} color={colors.cyan} />
        </TouchableOpacity>
      ) : null}
      <Text style={s.small}>{H.age}</Text>
      {h.readOn ? <Text style={s.small}>{H.readOn(fmtRead(h.readOn))}</Text> : null}
    </View>
  );
}

function Row({ k, v, s }: { k: string; v: string; s: S }) {
  return <View style={s.row}><Text style={s.k}>{k}</Text><Text style={s.v}>{v}</Text></View>;
}

function OthersList({ all, home, pro, s, colors, onOpen }: { all: HowToPlay[]; home: string | null; pro: boolean; s: S; colors: ColorTokens; onOpen: (code: string) => void }) {
  // the member's own state first
  const list = [...all].sort((a, b) => Number(b.code === home) - Number(a.code === home));
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Text style={s.label}>{pro ? H.listHead : H.proOthers}</Text>
      {list.map(h => {
        const open = mayOpen(pro, home, h.code);
        return (
          <TouchableOpacity key={h.code} onPress={() => onOpen(h.code)} style={[s.item, !open && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${h.place}, ${h.game}${open ? '' : ', Pro'}`}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.itemTitle} numberOfLines={1}>{h.place}{h.code === home ? `  ·  ${H.yours}` : ''}</Text>
              <Text style={s.itemSub} numberOfLines={1}>{h.game}</Text>
            </View>
            {open ? <ChevronRight size={16} color={colors.textTertiary} /> : <Lock size={14} color={colors.premium} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeS = (c: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: c.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: theme.layout.screenInset, paddingVertical: 12 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: c.text },
  content: { paddingHorizontal: theme.layout.screenInset, paddingBottom: 40, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 14, color: c.textSecondary },
  card: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  tag: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', color: c.gold, borderWidth: 1, borderColor: c.gold, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  place: { fontSize: 22, fontWeight: '900', color: c.text },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  k: { width: 72, fontSize: 13, color: c.textSecondary },
  v: { flex: 1, minWidth: 160, fontSize: 15, fontWeight: '700', color: c.text },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: c.textSecondary, textTransform: 'uppercase' },
  body: { fontSize: 15, lineHeight: 22, color: c.text },
  strong: { fontWeight: '800' },
  small: { fontSize: 13, lineHeight: 19, color: c.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: c.border, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 14, fontWeight: '700', color: c.text },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: c.cyan },
  linkText: { flex: 1, fontSize: 15, fontWeight: '800', color: c.cyan },
  where: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.cyan },
  whereText: { flex: 1, fontSize: 15, fontWeight: '800', color: c.background },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.gold },
  buttonText: { fontSize: 15, fontWeight: '800', color: c.background },
  item: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  itemTitle: { fontSize: 15, fontWeight: '800', color: c.text },
  itemSub: { fontSize: 13, color: c.textSecondary },
});
