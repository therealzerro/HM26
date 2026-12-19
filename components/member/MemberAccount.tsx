/**
 * MKT-108 M5 restore step 9 — the member Account in the app's own form (app/(tabs)/account.tsx):
 * the profile band, then the app's sections with its section labels, cards and rows.
 *
 * What it does is the ruled Account page (components/member/MyAccount.tsx, which every other
 * build still shows as it is): the ruled status line, the member's state, the Facebook claim,
 * sign out. Every sentence here is ruled text that already exists; only the labels are new.
 *
 * It differs from the app screen in these ways, each on purpose:
 *  1. YOUR PLAN shows the ruled status line and the claim button; the app's Free / Pro table,
 *     its prices and its Subscribe / Restore buttons are not here (rule 2);
 *  2. plan names are Free and Pro only (the app says Seeker / Oracle+);
 *  3. ACTIVITY (draws and states tracked) is left out until its server function (E) is approved;
 *  4. NOTIFICATIONS is held for a ruling (its switches do nothing in a browser);
 *  5. ACCOUNT lists only rows that do something; the app's rows that answer "coming soon" are out;
 *  6. no triple tap, no role switcher (rule 2); Coffee mode waits for the Home that honours it.
 */
import Receipt from 'lucide-react-native/dist/esm/icons/receipt';
import History from 'lucide-react-native/dist/esm/icons/history';
import BookOpen from 'lucide-react-native/dist/esm/icons/book-open';
import ClipboardPen from 'lucide-react-native/dist/esm/icons/clipboard-pen';
import MapPin from 'lucide-react-native/dist/esm/icons/map-pin';
import { PLAY_COPY } from '@/lib/memberPlays';
import { HOW_COPY } from '@/lib/howToPlay';
import Shield from 'lucide-react-native/dist/esm/icons/shield';
import FileText from 'lucide-react-native/dist/esm/icons/file-text';
import MessageCircle from 'lucide-react-native/dist/esm/icons/message-circle';
import LogOut from 'lucide-react-native/dist/esm/icons/log-out';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens, type ShadowTokens, type ThemeMode } from '@/lib/theme';
import { MEMBER_COPY as M } from '@/constants/memberCopy';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MEMBER_HOME, takeNext } from '@/lib/webMember';
import { ACCOUNT_EXTRA_COPY as A } from '@/constants/memberAccountCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { go } from '@/components/member/parts';
import { getEntitlements, getHomeStream, getSession, setHomeStream, signOut, type MemberSession } from '@/lib/memberAuth';
import { countEvent } from '@/lib/memberCount';
import { readVisits } from '@/lib/memberVisits';
import { fmtProDate, proStatus, type EntitlementRow } from '@/lib/proStatus';
import { consoleUrl, getOperatorPreview, setOperatorPreview, type OperatorPreview } from '@/lib/memberData';
import { loadFollowed, saveFollowed, toggleFollowed } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';
import { ProBlock } from '@/components/member/ProCovered';
import { FollowRows } from '@/components/member/Social';
import { VIDEO_COPY } from '@/constants/social';
import { ProWeekTimeline } from '@/components/member/ProWeek';
import { InviteCard } from '@/components/member/Invite';
import { INVITE_COPY } from '@/lib/memberInvite';
import { ProfilePhoto, SupportForm } from '@/components/member/ProfileParts';
import { PROFILE_COPY as PC, type SupportTopic } from '@/constants/profileCopy';
import { accountCreatedAt, memberSince, planLine } from '@/lib/memberProfile';
import { getAccess } from '@/lib/memberData';
import type { ProWeek } from '@/lib/proWeek';

// OPS-12: operator-only control. Not member copy: a member's server answer never turns it on.
const PREVIEW = { label: 'Preview as:', free: 'Free', pro: 'Pro', note: 'Operator preview. The server serves this account as {tier}.' } as const;
// Step 4.3: the operator's door. The address comes in the operator's own server answer; it is never written here.
const DOOR = { title: 'Operator console', sub: 'Opens in a new tab. Its own sign-in.', none: 'Console not set up yet' } as const;

const L = C.step9;
const CODES = STREAMS.map(x => x.code);
const sorted = [...STREAMS].sort((a, b) => a.name.localeCompare(b.name));
/** The "Add days now" line needs something to buy. Passes go on sale in M4. */
const PASSES_ON_SALE = false;
const MODES: ThemeMode[] = ['system', 'light', 'dark'];
const openUrl = (url: string) => () => { void Linking.openURL(url); };

export default function MemberAccount() {
  const { colors, shadows, gradients, mode, setMode } = useTheme();
  const s = useMemo(() => makeS(colors, shadows), [colors, shadows]);
  const [session, setSession] = useState<MemberSession | null | undefined>(undefined);
  const [home, setHome] = useState<string | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<EntitlementRow[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);
  const [word, setWord] = useState<number | null>(null);
  const [op, setOp] = useState<OperatorPreview | null>(null); // null until the server says this account is an operator
  // PROFILE-1: member since, the Pro week's end date, and the support form (open with a topic, or closed).
  const [since, setSince] = useState<string | null>(null);
  const [week, setWeek] = useState<ProWeek | null>(null);
  const [support, setSupport] = useState<{ topic: SupportTopic; body?: string } | null>(null);

  const load = useCallback(async () => {
    const ses = await getSession();
    setSession(ses);
    if (!ses) { router.replace('/sign-in' as never); return; }
    try { setHome(await getHomeStream(ses)); } catch (e: any) { setHome(null); setErr(String(e?.message ?? e)); }
    try { setRows(await getEntitlements(ses)); } catch { setRows([]); } // unreadable = shown as Free; the server still decides
    try { setFollowed(await loadFollowed(ses.user_id, CODES)); } catch { /* none followed */ }
    try { const o = await getOperatorPreview(ses); setOp(o?.operator === true ? o : null); } catch { setOp(null); } // any failure = no control
    void accountCreatedAt(ses).then(setSince);
    try { setWeek((await getAccess(ses))?.pro_week ?? null); } catch { setWeek(null); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const { first } = useLocalSearchParams<{ first?: string }>(); // P5.1: straight from a first sign-in
  const [mornings, setMornings] = useState(0);
  useEffect(() => { if (session) void readVisits(session.user_id).then(v => setMornings(v?.mornings ?? 0)); }, [session]);
  const save = async () => {
    if (!session || busy) return;
    if (!choice) { setErr(M.pickFirst); return; }   // BUG-194: it used to be a dead button
    setBusy(true); setErr(null);
    try { await setHomeStream(session, choice, CODES); void countEvent('state_picked'); if (first === '1') { router.replace((takeNext() ?? MEMBER_HOME) as never); return; } setHome(choice); setPicking(false); } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };
  const preview = async (toPro: boolean) => {
    if (!session || busy || !op || op.pro === toPro) return;
    setBusy(true); setErr(null);
    try { const o = await setOperatorPreview(session, toPro); setOp(o?.operator === true ? { ...op, ...o } : null); try { setRows(await getEntitlements(session)); } catch { /* keep what we had */ } }
    catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  };
  const out = async () => { await signOut(); router.replace('/sign-in?out=1' as never); };
  const follow = (next: string[]) => { setFollowed(next); if (session) void saveFollowed(session.user_id, next).catch(() => {}); };

  if (!session || home === undefined) return <SafeAreaView style={s.container} edges={['top']}>{null}</SafeAreaView>;
  const stream = STREAMS.find(x => x.code === home);

  // First login, or "Change": the ruled state picker, in the app's card and chip style.
  if (!stream || picking) {
    const off = busy;
    return (
      <SafeAreaView style={s.container} edges={['top']}>
        <ScrollView contentContainerStyle={[s.scrollContent, { padding: 16 }]}>
          <Text accessibilityRole="header" style={s.pickTitle}>{M.pickTitle}</Text>
          <Text style={s.pickSub}>{M.pickSub}</Text>
          <View accessibilityRole="radiogroup" style={s.card}>
            {sorted.map((x, i) => {
              const on = choice === x.code;
              return (
                <TouchableOpacity key={x.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={x.name} onPress={() => { setChoice(x.code); setErr(null); }}
                  style={[s.accountRow, i < sorted.length - 1 && s.hair, on && { backgroundColor: colors.cyan + '18' }]}>
                  <Text style={[s.accountLabel, on && { color: colors.cyan, fontWeight: '800' }]}>{x.name}{x.covers ? ` (${x.covers.join(', ')})` : ''}</Text>
                  {on ? <Text style={{ color: colors.cyan, fontWeight: '900' }}>✓</Text> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
        {/* BUG-194: Save stood under 39 rows, two screens down. It stays in sight, and what it says stands beside it. */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background }}>
          {err ? <Text accessibilityRole="alert" style={s.err}>{err}</Text> : null}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={() => { void save(); }} style={[s.primaryBtn, off && { opacity: 0.5 }]}>
            <Text style={s.primaryBtnText}>{M.save}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const pro = proStatus(rows, Date.now());
  const isPro = op ? op.pro === true : pro.kind === 'pro'; // an operator account is what the server serves it as
  const statusLine =
    op ? PREVIEW.note.replace('{tier}', op.pro ? PREVIEW.pro : PREVIEW.free)
    : pro.kind === 'free' ? M.free
    : pro.kind === 'revoked' ? M.revoked
    : pro.kind === 'ended' ? (pro.source === 'facebook' ? M.endedFacebook : M.endedDated.replace('{date}', fmtProDate(pro.at)))
    : pro.source === 'facebook' || !pro.until ? M.proFacebook
    : (pro.ending && PASSES_ON_SALE ? M.ending : M.proDated).replace('{date}', fmtProDate(pro.until));
  const tierColor = isPro ? colors.premium : colors.textSecondary;
  const navRow = (icon: React.ReactNode, title: string, sub: string, onPress: () => void, last = false) => (
    <TouchableOpacity style={[s.card, !last && { marginBottom: 8 }]} onPress={onPress} accessibilityRole="link">
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}>
        <View style={{ width: 30, alignItems: 'center' }}>{icon}</View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{title}</Text>
          <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>{sub}</Text>
        </View>
        <Text style={{ fontSize: 18, color: colors.textTertiary }}>›</Text>
      </View>
    </TouchableOpacity>
  );
  const door = consoleUrl(op);
  const names = sorted.filter(x => followed.includes(x.code)).map(x => x.name);
  const acct: [React.ReactNode, string, () => void, boolean?][] = [
    [<Shield key="i" size={17} color={colors.textSecondary} />, L.rowPrivacy, openUrl(`${SEARCH_SITE_ORIGIN}/privacy/`)],
    [<FileText key="i" size={17} color={colors.textSecondary} />, L.rowTerms, openUrl(`${SEARCH_SITE_ORIGIN}/terms/`)],
    // PROFILE-1: the live fault was a mail link that opens nothing in a browser with no mail program. Now a form in the app.
    [<MessageCircle key="i" size={17} color={colors.textSecondary} />, L.rowHelp, () => setSupport({ topic: 'other' })],
    [<LogOut key="i" size={17} color={colors.error} />, L.rowOut, () => { void out(); }, true],
  ];

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={gradients.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
          <ProfilePhoto session={session} colors={colors} />
          <Text accessibilityRole="header" style={s.heroTitle}>{L.profile}</Text>
          <Text style={s.heroSub}>{L.id.replace('{id}', session.user_id.slice(0, 8).toUpperCase())}</Text>
          {mornings > 0 ? <Text style={s.heroSub}>{C.visit.mornings.replace('{n}', String(mornings))}</Text> : null}
          {session.email ? <Text testID="profile-email" style={s.heroSub}>{PC.emailLabel}: {session.email}</Text> : null}
          {since ? <Text testID="profile-since" style={s.heroSub}>{memberSince(since)}</Text> : null}
          <Text testID="profile-plan" style={s.heroSub}>{planLine(isPro, week)}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => setSupport({ topic: 'email_change', body: PC.changeEmailStart })} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '700', textDecorationLine: 'underline' }}>{PC.changeEmail}</Text>
          </TouchableOpacity>
          <View style={s.heroPills}>
            <View style={[s.pill, { backgroundColor: tierColor + '20', borderColor: tierColor + '44' }]}><Text style={[s.pillText, { color: tierColor }]}>{isPro ? L.planPro : L.planFree}</Text></View>
          </View>
        </LinearGradient>

        <View style={s.section}>
          {support?.topic === 'email_change' ? <SupportForm key="email" session={session} colors={colors} topic="email_change" body={support.body} onClose={() => setSupport(null)} /> : null}
          {op ? (
            <View accessibilityRole="radiogroup" accessibilityLabel={PREVIEW.label} style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 16 }]}>
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '800', color: colors.text }}>{PREVIEW.label}</Text>
              {([[false, PREVIEW.free], [true, PREVIEW.pro]] as const).map(([toPro, label]) => {
                const on = (op.pro === true) === toPro;
                return (
                  <TouchableOpacity key={label} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: busy }} disabled={busy} onPress={() => { void preview(toPro); }}
                    style={{ minHeight: 44, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1.5, borderColor: on ? colors.cyan : colors.border, backgroundColor: on ? colors.cyan + '22' : 'transparent' }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: on ? colors.cyan : colors.textSecondary }}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
          {op ? (
            <TouchableOpacity accessibilityRole="link" accessibilityState={{ disabled: !door }} disabled={!door} onPress={door ? openUrl(door) : undefined} style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 56, marginBottom: 16 }]}>
              <Shield size={20} color={door ? colors.cyan : colors.textTertiary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: door ? colors.text : colors.textSecondary }}>{door ? DOOR.title : DOOR.none}</Text>
                {door ? <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{DOOR.sub}</Text> : null}
              </View>
              {door ? <Text style={{ fontSize: 18, color: colors.cyan }}>›</Text> : null}
            </TouchableOpacity>
          ) : null}
          <Text style={s.sectionLabel}>{L.secPlan}</Text>
          <View style={isPro ? s.planActiveCard : s.planFreeCard}>
            <Text style={s.planLine}>{statusLine}</Text>
            {err ? <Text accessibilityRole="alert" style={s.err}>{err}</Text> : null}
          </View>
          {/* 2.5: for Free, the status line and then the one Pro block. The claim is its text button, never the primary. */}
          {!isPro ? <View style={{ marginTop: 12 }}><ProBlock origin="account" /></View> : null}
          {/* A5 (Ledger 12/16 11:02 PM): every day a Pro week runs, the timeline. */}
          <ProWeekTimeline inset={0} />
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{INVITE_COPY.title.toUpperCase()}</Text>
          <InviteCard session={session} />
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{L.secState}</Text>
          <View style={s.card}>
            <View style={[s.accountRow, { alignItems: 'flex-start' }]}>
              <Text style={[s.accountLabel, { lineHeight: 20 }]}>{M.stateLine.replace('{State}', stream.name).replace('{Game}', stream.game)}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => { setChoice(home ?? null); setPicking(true); }} style={{ minHeight: 44, minWidth: 48, marginVertical: -12, alignItems: 'flex-end', justifyContent: 'center' }}>
                <Text style={{ fontSize: 13, color: colors.cyan, fontWeight: '700' }}>{M.change}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{L.secHistory}</Text>
          {navRow(<Receipt size={22} color={colors.gold} />, C.ledger.record, C.tools.record, go('/track-record'))}
          {navRow(<History size={22} color={colors.cyan} />, C.slates.past, C.slates.pastSub, go('/replay'))}
          {navRow(<BookOpen size={22} color={colors.primary} />, C.book.learn, C.book.learnSub, go('/learn'))}
          {navRow(<ClipboardPen size={22} color={colors.success} />, PLAY_COPY.tab, PLAY_COPY.about, go('/numbers'))}
          {navRow(<MapPin size={22} color={colors.cyan} />, HOW_COPY.title, HOW_COPY.subtitle, go('/how-to-play'), true)}
        </View>

        <View style={s.section}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={s.sectionLabel}>{L.secFollow}</Text>
            {followed.length > 0 ? (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={A.followClear} onPress={() => follow([])} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <Text style={{ fontSize: 10, color: colors.textTertiary, letterSpacing: 1.2, fontFamily: theme.typography.fontFamily.monoBold }}>{L.clear}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={s.card}>
            <Text style={{ fontSize: 11, color: colors.textSecondary, padding: 14, paddingBottom: 8, lineHeight: 16 }}>
              {A.followSub} {followed.length === 0 ? A.followNone : `${A.followCount.replace('{n}', String(followed.length))} ${names.join(', ')}.`}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingBottom: 14 }}>
              {sorted.map(x => {
                const on = followed.includes(x.code);
                return (
                  <TouchableOpacity key={x.code} onPress={() => follow(toggleFollowed(followed, x.code))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={x.name}
                    style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: on ? colors.cyan + '88' : colors.border, backgroundColor: on ? colors.cyan + '18' : colors.bgElevated }}>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: on ? colors.cyan : colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.4 }}>{x.code}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{L.secDisplay}</Text>
          <View style={[s.card, { padding: 14 }]}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{L.appearance}</Text>
            <Text style={{ fontSize: 11, color: colors.textTertiary, marginTop: 2, marginBottom: 8 }}>
              {mode === 'system' ? L.followDevice : L.modes[mode]}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {MODES.map(x => {
                const on = mode === x;
                return (
                  <TouchableOpacity key={x} onPress={() => setMode(x)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: on ? colors.purple : colors.border, backgroundColor: on ? colors.primaryLight : colors.bgElevated }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: on ? colors.purple : colors.textSecondary }}>{L.modes[x]}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{L.secWords}</Text>
          <View style={s.card}>
            {A.words.map((g, i) => (
              <View key={g.t} style={i < A.words.length - 1 ? s.hair : undefined}>
                <TouchableOpacity style={s.glossHeader} onPress={() => setWord(word === i ? null : i)} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: word === i }}>
                  <Text style={[s.glossTerm, word === i && { color: colors.cyan }]}>{g.t}</Text>
                  <Text style={[s.glossArrow, { color: word === i ? colors.cyan : colors.purple }]}>{word === i ? '▲' : '›'}</Text>
                </TouchableOpacity>
                {word === i ? <Text style={s.glossDef}>{g.d}</Text> : null}
              </View>
            ))}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{VIDEO_COPY.follow.toUpperCase()}</Text>
          <View style={s.card}><FollowRows pro={isPro} /></View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionLabel}>{L.secAccount}</Text>
          {support && support.topic !== 'email_change' ? <SupportForm key={support.topic} session={session} colors={colors} topic={support.topic} body={support.body} onClose={() => setSupport(null)} /> : null}
          <View style={s.card}>
            {acct.map(([icon, label, onPress, danger], i) => (
              <TouchableOpacity key={label} style={[s.accountRow, i < acct.length - 1 && s.hair]} activeOpacity={0.7} onPress={onPress} accessibilityRole={danger ? 'button' : 'link'}>
                <View style={s.accountIcon}>{icon}</View>
                <Text style={[s.accountLabel, danger && { color: colors.error }]}>{label}</Text>
                <Text style={s.accountArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={s.footer}>
          <Text style={s.footerLogo}>{L.footer}</Text>
          <Text style={s.footerLegal}>{C.foot}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens, shadows: ShadowTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: 32 },
  hero: { margin: 16, borderRadius: theme.borderRadius.xl, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.border, ...shadows.glow },
  heroTitle: { fontSize: 18, fontWeight: '900', color: colors.text, marginBottom: 4, fontFamily: theme.typography.fontFamily.bold },
  heroSub: { fontSize: 11, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.mono, letterSpacing: 1.5, marginBottom: 12 },
  heroPills: { flexDirection: 'row', gap: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, borderWidth: 1 },
  pillText: { fontSize: 11, fontWeight: '700' },
  section: { paddingHorizontal: 16, marginBottom: 24 },
  sectionLabel: { fontSize: 10, fontWeight: '900', color: colors.cyan, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 1.5, marginBottom: 10 },
  card: { backgroundColor: colors.card, borderRadius: theme.borderRadius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...shadows.glow },
  hair: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  planFreeCard: { backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.card, borderWidth: 1.5, borderColor: colors.purple + '44', padding: 18, ...shadows.glow },
  planActiveCard: { backgroundColor: colors.bgElevated, borderRadius: theme.borderRadius.card, borderWidth: 1, borderColor: colors.border, padding: 18, ...shadows.glow },
  planLine: { fontSize: 15, fontWeight: '800', color: colors.text, lineHeight: 22 },
  planNote: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  upgradeBtn: { backgroundColor: colors.purple, borderRadius: theme.borderRadius.tile, minHeight: 46, justifyContent: 'center', alignItems: 'center', marginTop: 14, paddingHorizontal: 12 },
  upgradeBtnText: { color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  primaryBtn: { backgroundColor: colors.purple, borderRadius: theme.borderRadius.tile, minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  pickTitle: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold, marginBottom: 6 },
  pickSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginBottom: 14 },
  err: { fontSize: 12, color: colors.error, fontWeight: '700', marginTop: 10 },
  glossHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  glossTerm: { fontSize: 13, fontWeight: '700', color: colors.text, flex: 1 },
  glossArrow: { fontSize: 10, marginLeft: 8 },
  glossDef: { fontSize: 12, color: colors.textSecondary, lineHeight: 19, paddingHorizontal: 16, paddingBottom: 14 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  accountIcon: { width: 22, alignItems: 'center' },
  accountLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  accountArrow: { color: colors.textTertiary, fontSize: 18, fontWeight: '300' },
  footer: { alignItems: 'center', paddingTop: 8, paddingBottom: 16, gap: 5 },
  footerLogo: { fontSize: 14, fontWeight: '900', color: colors.text, letterSpacing: 1 },
  footerLegal: { fontSize: 10, color: colors.textTertiary, textAlign: 'center', paddingHorizontal: 24, lineHeight: 15 },
});
