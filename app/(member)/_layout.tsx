/**
 * MKT-108 M5 restore, step 1 — the signed-in member build wears the classic app's tab bar
 * (operator ruling 2026-12-14: same look, same tabs, same navigation as the app).
 * Styles, icons and labels are copied from app/(tabs)/_layout.tsx. Differences, each ruled:
 *  - no ZK30 tab and no operator routes (rule 4);
 *  - no "new matches" dot on Results yet: the app's dot reads a table directly (rule 1);
 *    it returns once it reads through the member functions.
 * Screens that are not tabs stay routable with the bar showing, as in the app.
 */
import React, { ComponentType, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// One file per icon: the package's main entry would add every icon to the script.
import BookMarked from 'lucide-react-native/dist/esm/icons/book-marked';
import ClipboardList from 'lucide-react-native/dist/esm/icons/clipboard-list';
import Crown from 'lucide-react-native/dist/esm/icons/crown';
import User from 'lucide-react-native/dist/esm/icons/user';
import Zap from 'lucide-react-native/dist/esm/icons/zap';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { ProSheetProvider } from '@/components/member/ProCovered';
import { defaultDeps, getSession } from '@/lib/memberAuth';
import { keepMarker } from '@/lib/memberMarker';
import { inviteDay } from '@/lib/memberInvite';

// P0.3 (Ledger 4:49 PM): the member web build carries no animation package. A screen change is a short fade,
// and nothing moves for a member who asked the device for reduced motion.
const REDUCED = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface LucideIconProps { size?: number; color?: string; strokeWidth?: number }

function TabIcon({ Icon, label, focused }: { Icon: ComponentType<LucideIconProps>; label: string; focused: boolean }) {
  // The bar follows the Appearance switch on the Account screen (restore step 9), as the app's does.
  const { colors } = useTheme();
  return (
    <View
      style={[styles.iconWrap, focused && {
        backgroundColor: colors.cyan + theme.alpha.soft, borderWidth: 1, borderColor: colors.cyan + theme.alpha.strong,
        shadowColor: colors.cyan, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 8, elevation: 6,
      }]}
      accessible accessibilityRole="image" accessibilityLabel={label}
    >
      <Icon size={focused ? 22 : 19} color={focused ? colors.cyan : colors.textTertiary} strokeWidth={focused ? 2.4 : 2} />
    </View>
  );
}

const TABS: [string, string, ComponentType<LucideIconProps>][] = [
  ['home', 'Home', Crown],
  ['slates', 'Slates', Zap],
  ['results', 'Results', ClipboardList],
  ['numbers', 'My Numbers', BookMarked],
  ['my-account', 'Profile', User],
];
const HIDDEN = ['replay', 'learn', 'patterns', 'budget', 'track-record', 'draws', 'claim', 'gift', 'pro7', 'how-to-play', 'my-plays'];

export default function MemberTabs() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  // CTA-2 item 9: once as the app opens. The server keeps a day only for a friend who came by an invite.
  useEffect(() => { void getSession().then(s => { if (!s) return; void keepMarker(s, defaultDeps()); return inviteDay(s); }).catch(() => null); }, []);
  return (
    <ProSheetProvider>
    {/* Close and the browser's Back return to the screen a member came from, not always to Home (found 2026-12-16). */}
    <Tabs
      backBehavior="history"
      screenOptions={{
        animation: REDUCED ? 'none' : 'fade',
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.cyan,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: colors.surface2, borderTopColor: colors.purple + theme.alpha.soft, borderTopWidth: 1.5,
          height: 64 + insets.bottom, paddingTop: 6, paddingBottom: 8 + insets.bottom,
          shadowColor: colors.purple, shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 12,
        },
        tabBarLabelStyle: { fontSize: 9, fontWeight: '700', fontFamily: theme.typography.fontFamily.bold, letterSpacing: 0, textTransform: 'uppercase' },
        headerShown: false,
      }}
    >
      {TABS.map(([name, label, Icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title: label, tabBarLabel: label, tabBarIcon: ({ focused }) => <TabIcon Icon={Icon} label={label} focused={focused} /> }} />
      ))}
      {HIDDEN.map(name => <Tabs.Screen key={name} name={name} options={{ href: null }} />)}
      {/* The number sheet covers the whole screen, as in the app: no tab bar under it. */}
      <Tabs.Screen name="number" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      {/* Check a number is the app's Signal Check sheet, which also covers the tab bar (restore step 7). */}
      <Tabs.Screen name="check" options={{ href: null, tabBarStyle: { display: 'none' } }} />
    </Tabs>
    </ProSheetProvider>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 40, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
