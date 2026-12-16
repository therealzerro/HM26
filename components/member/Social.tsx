/**
 * MKT-114 (Ledger 2026-12-15 8:06 PM, section 3) — video and our accounts in the member web app.
 *
 * Nothing is asked of another company before a tap: the list and the covers come from our own site, and the player
 * (youtube-nocookie.com) is put on the page only by a tap. The list is asked for once, when a card nears the screen.
 * No list, an empty list or a stale newest entry = no card. Links out are plain links that open a new tab.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import {
  SOCIAL, SOCIAL_ICON_PATHS, VIDEO_COPY as V, VIDEO_KEEP, VIDEO_LIST_PATH, YOUTUBE_SUBSCRIBE_URL, accountsFor, isStale, isVideoEntry,
  playerUrl, postedDay, publicAccounts, videoCoverPath, type SocialIcon, type VideoEntry,
} from '@/constants/social';
import { useTheme, type ColorTokens } from '@/lib/theme';

const openOut = (url: string) => () => { if (Platform.OS === 'web') window.open(url, '_blank', 'noopener'); };

let asked: Promise<VideoEntry[]> | null = null;
const loadVideos = (): Promise<VideoEntry[]> => (asked ??= fetch(SEARCH_SITE_ORIGIN + VIDEO_LIST_PATH, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  .then(r => (r.ok ? r.json() : []))
  .then((l: unknown) => (Array.isArray(l) ? l.filter(isVideoEntry).slice(0, VIDEO_KEEP) : []))
  .catch(() => { asked = null; return []; }));

/** The list, asked for once the marker is within a screen's third of the viewport. */
function useVideos(): [React.RefObject<View | null>, VideoEntry[]] {
  const ref = useRef<View | null>(null);
  const [list, setList] = useState<VideoEntry[]>([]);
  useEffect(() => {
    const el = ref.current as unknown as Element | null;
    if (Platform.OS !== 'web' || !el || typeof IntersectionObserver === 'undefined') return;
    let on = true;
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      void loadVideos().then(l => { if (on) setList(l); });
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => { on = false; io.disconnect(); };
  }, []);
  return [ref, list];
}

/** A cover in a fixed 9:16 box. A tap puts the player in the same box; nothing loads or sounds before it. */
export function VideoPlayer({ id, day, cover }: { id: string; day?: string; cover?: string }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [playing, setPlaying] = useState(false);
  const label = day ? V.play.replace('{day}', day) : 'Play the video';
  if (playing && Platform.OS === 'web') {
    return (
      <View style={s.box}>
        {React.createElement('iframe', {
          src: playerUrl(id), title: day ? `HitMaster video, posted ${day}` : 'HitMaster video', allowFullScreen: true, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          referrerPolicy: 'strict-origin-when-cross-origin', // the player refuses to start with no referrer; the app's own header sends none
          style: { width: '100%', height: '100%', border: 0 },
        })}
      </View>
    );
  }
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} activeOpacity={0.85} onPress={() => setPlaying(true)} style={s.box}>
      <Image source={{ uri: cover ?? SEARCH_SITE_ORIGIN + videoCoverPath(id) }} alt="" style={s.cover} resizeMode="cover" />
      <View style={s.play}><Svg width={26} height={26} viewBox="0 0 24 24"><Path d="M8 5l12 7-12 7z" fill="#FBBF24" /></Svg></View>
    </TouchableOpacity>
  );
}

function OutLink({ url, children }: { url: string; children: string }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  return (
    <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${children} (opens a new tab)`} onPress={openOut(url)} style={s.out}>
      <Text style={s.outText}>{children}</Text>
    </TouchableOpacity>
  );
}

/** P2 (Home, Free, after the board) and P3 (Home, no board yet today). The newest entry; nothing when it is stale. */
export function VideoCard({ place }: { place: 'board' | 'waiting' }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [ref, list] = useVideos();
  const v = list[0] && !isStale(list[0], Date.now()) ? list[0] : null;
  const etDay = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const isToday = !!v && etDay(Date.parse(v.published)) === etDay(Date.now());
  return (
    <View ref={ref} style={v ? s.card : s.marker}>
      {v ? (
        <>
          <Text accessibilityRole="header" style={s.title}>{place === 'waiting' ? V.waiting : isToday ? V.today : V.latest}</Text>
          {place === 'board' && !isToday ? <Text style={s.sub}>{V.posted.replace('{day}', postedDay(v.published))}</Text> : null}
          <View style={s.one}><VideoPlayer id={v.id} day={postedDay(v.published)} /></View>
          <OutLink url={YOUTUBE_SUBSCRIBE_URL}>{V.subscribe}</OutLink>
        </>
      ) : null}
    </View>
  );
}

/** P4 (Learn): up to four covers, newest first. Older ones may show here. */
export function VideoShelf() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [ref, list] = useVideos();
  return (
    <View ref={ref} style={list.length ? { marginTop: 14 } : s.marker}>
      {list.length ? (
        <>
          <Text accessibilityRole="header" style={s.title}>{V.videos}</Text>
          <View style={s.shelf}>
            {list.slice(0, 4).map(v => (
              <View key={v.id} style={s.cell}>
                <VideoPlayer id={v.id} day={postedDay(v.published)} />
                <Text style={s.sub}>{V.posted.replace('{day}', postedDay(v.published)).replace(/\.$/, '')}</Text>
              </View>
            ))}
          </View>
          <OutLink url={SOCIAL[0].url}>{V.seeAll}</OutLink>
        </>
      ) : null}
    </View>
  );
}

export function SocialIconMark({ icon, size = 20, color }: { icon: SocialIcon; size?: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d={SOCIAL_ICON_PATHS[icon]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

/** S2a (Account): one row per account. The Pro room row is for Pro members. */
export function FollowRows({ pro }: { pro: boolean }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const rows = accountsFor(pro);
  return (
    <>
      {rows.map((a, i) => (
        <TouchableOpacity key={a.name} accessibilityRole="link" accessibilityLabel={`${a.verb}: ${a.name}, ${a.handle} (opens a new tab)`} onPress={openOut(a.url)} activeOpacity={0.7}
          style={[s.row, i < rows.length - 1 && s.hair]}>
          <SocialIconMark icon={a.icon} color={colors.textSecondary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.rowName}>{a.name}</Text>
            <Text style={s.rowHandle}>{a.handle}</Text>
          </View>
          <Text style={s.verb}>{a.verb}</Text>
        </TouchableOpacity>
      ))}
    </>
  );
}

/** S2b (Home, the very bottom): one quiet row of icons. */
export function SocialIconRow() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  return (
    <View style={s.icons}>
      {publicAccounts().map(a => (
        <TouchableOpacity key={a.name} accessibilityRole="link" accessibilityLabel={`HitMaster: ${a.name} (opens a new tab)`} onPress={openOut(a.url)} style={s.iconBtn}>
          <SocialIconMark icon={a.icon} color={colors.textTertiary} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** S2c (Record, under the heading). */
export function ReceiptsLine() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const link = (name: string) => {
    const a = SOCIAL.find(x => x.name === name)!;
    return <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${name} (opens a new tab)`} onPress={openOut(a.url)} style={s.inline}><Text style={s.inlineText}>{name}</Text></TouchableOpacity>;
  };
  const [a, b, c] = V.receipts;
  return <View style={s.receipts}><Text style={s.receiptsText}>{a}</Text>{link('YouTube')}<Text style={s.receiptsText}>{b}</Text>{link('Facebook')}<Text style={s.receiptsText}>{c}</Text></View>;
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  marker: { height: 1 },
  card: { marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center' },
  sub: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  one: { width: 220 },
  box: { width: '100%', aspectRatio: 9 / 16, borderRadius: 14, overflow: 'hidden', backgroundColor: '#14102B' },
  cover: { width: '100%', height: '100%' },
  play: { position: 'absolute', left: '50%', top: '50%', width: 60, height: 60, marginLeft: -30, marginTop: -30, borderRadius: 30, borderWidth: 2, borderColor: '#FBBF24', backgroundColor: 'rgba(10,10,15,0.78)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  out: { minHeight: 44, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  outText: { fontSize: 13, fontWeight: '700', color: colors.cyan, textDecorationLine: 'underline' },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 10 },
  cell: { width: 150, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  hair: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowName: { fontSize: 14, fontWeight: '600', color: colors.text },
  rowHandle: { fontSize: 12, color: colors.textSecondary },
  verb: { fontSize: 13, fontWeight: '700', color: colors.cyan },
  icons: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  receipts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  receiptsText: { fontSize: 12, color: colors.textSecondary },
  inline: { minHeight: 44, justifyContent: 'center' },
  inlineText: { fontSize: 12, fontWeight: '700', color: colors.cyan, textDecorationLine: 'underline' },
});
