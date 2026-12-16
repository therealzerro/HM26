/**
 * MKT-108 M5 restore step 9 — the member Learn page in the app's own form (app/(tabs)/learn.tsx):
 * the header band, the list of topic cards, and a topic page with its cards and "All Topics" back row.
 *
 * It differs from the app screen only in the ruled ways:
 *  1. the TEXT is the ruled member text ("How to read a board", HOME_COPY.learn), not the app's
 *     topics, which speak of prize tiers, retailers and a "smarter approach";
 *  2. the app's Quick Tip, its "Ready to see your signals?" card and its Pro teaser are not here
 *     (advice, and the upgrade page, rule 2).
 * Fixed text only; it reads nothing from the server.
 */
import { LEARN_PICTURES } from '@/components/member/Brand';
import { VideoShelf } from '@/components/member/Social';
import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BookOpen from 'lucide-react-native/dist/esm/icons/book-open';
import CheckCheck from 'lucide-react-native/dist/esm/icons/check-check';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right';
import Clock from 'lucide-react-native/dist/esm/icons/clock';
import Hash from 'lucide-react-native/dist/esm/icons/hash';
import ListOrdered from 'lucide-react-native/dist/esm/icons/list-ordered';
import ShieldCheck from 'lucide-react-native/dist/esm/icons/shield-check';
import Zap from 'lucide-react-native/dist/esm/icons/zap';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens, type ShadowTokens } from '@/lib/theme';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';

const L = C.step9;
const ICONS = [Hash, ListOrdered, Clock, CheckCheck, Zap, ShieldCheck, BookOpen];
/** P3 3.8: one header picture per topic where a panel in assets/marketing/panels fits. Keyed by the topic's heading. */
const TOPIC_PICTURE: Record<string, { key: keyof typeof LEARN_PICTURES; ratio: number }> = {
  'When each board opens': { key: 'cadence', ratio: 720 / 166 },
  'How a board is graded': { key: 'receipts', ratio: 720 / 161 },
};

export default function MemberLearn() {
  const { colors, shadows } = useTheme();
  const s = useMemo(() => makeS(colors, shadows), [colors, shadows]);
  const [open, setOpen] = useState<number | null>(null);
  const topic = open === null ? null : C.learn[open];

  if (!topic || open === null) {
    return (
      <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
        <ScreenHeader title={L.learnHeader} subtitle={C.learnTitle} />
        <ScrollView contentContainerStyle={s.indexContent}>
          {C.learn.map((t, i) => {
            const Icon = ICONS[i % ICONS.length];
            return (
              <TouchableOpacity key={t.h} style={s.moduleCard} onPress={() => setOpen(i)} activeOpacity={0.8} accessibilityRole="button">
                <View style={s.moduleIcon}><Icon size={18} color={colors.primary} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.moduleCardTitle}>{t.h}</Text>
                  <Text style={s.moduleCardSummary} numberOfLines={2}>{t.p[0]}</Text>
                </View>
                <ChevronRight size={16} color={colors.textTertiary} />
              </TouchableOpacity>
            );
          })}
          <VideoShelf />
          <Text style={s.foot}>{C.foot}</Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const Icon = ICONS[open % ICONS.length];
  const backRow = (extra?: object) => (
    <TouchableOpacity style={[s.backBtn, extra]} onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel={L.allTopics}>
      <ChevronLeft size={18} color={colors.textSecondary} /><Text style={s.backText}>{L.allTopics}</Text>
    </TouchableOpacity>
  );
  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <View style={s.detailHeader}>{backRow()}</View>
      <ScrollView contentContainerStyle={s.moduleContent}>
        {TOPIC_PICTURE[topic.h] ? (
          <Image source={LEARN_PICTURES[TOPIC_PICTURE[topic.h].key]} alt="" style={{ width: '100%', aspectRatio: TOPIC_PICTURE[topic.h].ratio, borderRadius: 12, marginBottom: 14 }} resizeMode="cover" />
        ) : null}
        <View style={s.moduleHero}>
          <View style={s.moduleIconLg}><Icon size={26} color={colors.primary} /></View>
          <View style={{ flex: 1 }}><Text accessibilityRole="header" style={s.moduleTitleLg}>{topic.h}</Text></View>
        </View>
        {topic.p.map(line => <View key={line} style={s.sectionCard}><Text style={s.sectionBody}>{line}</Text></View>)}
        {backRow({ marginTop: 16 })}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens, shadows: ShadowTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  indexContent: { padding: theme.layout.screenInset, paddingBottom: 32 },
  moduleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 10, ...shadows.glow },
  moduleIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  moduleCardTitle: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 2 },
  moduleCardSummary: { fontSize: 11, color: colors.textSecondary, lineHeight: 15 },
  foot: { fontSize: 10, color: colors.textTertiary, lineHeight: 15, marginTop: 10 },
  detailHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.layout.screenInset, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingRight: 10, minHeight: 44 },
  backText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  moduleContent: { padding: theme.layout.screenInset, paddingBottom: 40 },
  moduleHero: { flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 20 },
  moduleIconLg: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  moduleTitleLg: { fontSize: 20, fontWeight: '900', color: colors.text },
  sectionCard: { backgroundColor: colors.surface, borderRadius: theme.borderRadius.lg, borderWidth: 1, borderColor: colors.border, marginBottom: 10, overflow: 'hidden', ...shadows.glow },
  sectionBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 22, padding: 14 },
});
