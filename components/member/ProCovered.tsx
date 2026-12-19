/**
 * ONE PRO SHEET AND THE COVERED STATES (Ledger work order 2026-12-15 4:26 PM, P2; builds on the 3:59 PM ruling).
 *
 * A Free member meets Pro only where he reaches for something Pro has. One block, same words, every time:
 *  - ProBlock      the block itself (2.1). Used inside the sheet and inside every covered screen.
 *  - ProSheet      the block as a sheet. It opens ONLY on a tap (2.7): no timer, no countdown, no prompt on open.
 *  - CoveredRow    a covered control or row: lock, "PRO", one line, blank blocks. A tap opens the sheet.
 *  - CoveredBoard  a covered board: six blank tiles, a headline and one line. A tap opens the sheet.
 *  - ProCovered    a covered screen: the one line, the screen's own rows with blank blocks, then the block.
 *  - PlanPill      the header pill: "Pro", or "Free · See Pro" which opens the sheet.
 *
 * Blank blocks are drawn from nothing: no value is ever handed to these components, so none can be shown,
 * blurred or dimmed. Nothing here unlocks anything: the server decides what each call returns.
 * STAT-01: no line says or implies a covered number, a Pro board or a high score is likelier to be drawn.
 */
import { countVisitEvent } from '@/lib/visitCount';
import { VideoPlayer } from '@/components/member/Social';
import { PRO_SHEET_VIDEO_ID } from '@/constants/social';
import { AnchorFrame } from '@/components/member/Brand';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import X from 'lucide-react-native/dist/esm/icons/x';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { annualLine, PRO_PRICE_DISPLAY, PRO_PRICE_USD, PRO_SITE_CHECKOUT_URL, SOCIAL_PRO_URL } from '@/constants/proOffer';
import { MEMBER_COPY as M } from '@/constants/memberCopy';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { claimFacebook, getSession } from '@/lib/memberAuth';
import { localSource } from '@/lib/memberSource';
import { countEvent, type ProEvent, type ProOrigin } from '@/lib/memberCount';
import { getWherePlay, type MatchRow, type Scope } from '@/lib/memberData';
import { ProWeekEnded } from '@/components/member/ProWeek';
import { PlainLines } from '@/components/member/PlainLines';
import { PAY_COPY, cryptoUrl } from '@/constants/payCopy';
import { CoveredTiles, MatchMark } from '@/components/member/Match';
import { TripleTop } from '@/components/member/TripleArt';
import { FREE_TIME, PRO_TIME } from '@/constants/openTimes';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { MATCH_WORDS, matchLook } from '@/lib/memberMatch';
import { PRO_LADDER_LINES, proSheetLines } from '@/constants/ladder';
import { wherePlayShown } from '@/constants/wherePlay';
import { getLadderFacts, reachTop, type Reach, type ReachTop } from '@/lib/ladder';
import type { TripleFacts } from '@/lib/memberTriple';
import { RECORD_BLOCK_ON, RecordBlock, SawDay, SawInSheet } from '@/components/member/ProSaw';

// PAY-2: the site checkout address moved to constants/proOffer.ts (the one Pro-link file), so the day-6 card can read it too.
export { PRO_SITE_CHECKOUT_URL };


export const PRO_COPY = {
  title: 'Pro',
  lines: PRO_LADDER_LINES,   // CTA-2 item 1: the member's own records first, the boards last (constants/ladder.ts)
  // The price comes from the price file; the per-day figure is worked out from it, never typed.
  price: PRO_PRICE_DISPLAY,
  perDay: `about ${Math.round((PRO_PRICE_USD / 30) * 100)} cents a day`,
  facebook: PAY_COPY.main,   // PAY-2: one main button
  site: PAY_COPY.crypto,     // PAY-2: the text link, only while payments are live
  // PAY-2: the roster line says the same email turns Pro on; this is the way in for another email. LEDGER CHECK (wording).
  claim: 'Subscribed with a different email? Ask for Pro',
  foot: C.scoreNote, // the ruled ZK6-score sentence (B1)
  close: 'Close',
  tag: 'PRO',
  covered: 'Covered. Pro opens this.',
  pillPro: 'Pro',
  pillFree: 'Free · See Pro',
  // The one line for each covered place (2.3).
  where: {
    boardHeadSoon: `Opens to Pro at ${PRO_TIME}`,   // MINE, OPEN-TIMES-1: the same board before Pro has it
    boardHead: 'Open to Pro now',   // shown only while the board is written and not yet open to Free
    boardMidday: `Opens to Free at ${FREE_TIME.midday} Eastern`,
    boardEvening: `Opens to Free at ${FREE_TIME.evening} tomorrow`,
    boardAfter: 'Posted to Pro before the draws.', // 2.4: after release, never tied to a match; only under a board on time for every draw (ONTIME-1)
    pairs: 'How often each pair was drawn',
    patterns: 'Pattern Explorer shows how often any three digits were drawn, by state and by order.',
    budget: 'Budget Planner splits a limit you set across the numbers on a board.',
    record: 'The full history of the record',
    check: 'Full history',
  },
} as const;
/** Kept for the two screens built on the 3:59 PM ruling. */
export const COVER_COPY = { patterns: PRO_COPY.where.patterns, budget: PRO_COPY.where.budget, covered: PRO_COPY.covered } as const;

const GOLD_INK = '#1A1200'; // text on the gold button and the gold pill, both modes

// ── the sheet ────────────────────────────────────────────────────────────────────────────────────
const ReachCtx = createContext<(r: Reach) => void>(() => {});
/** CTA-2 item 3: `reach(trigger)` opens the sheet with that trigger's own line, in the member's own counts. From a tap handler only. */
export const useReach = () => useContext(ReachCtx);
const SheetCtx = createContext<(origin: ProOrigin, triple?: TripleFacts) => void>(() => {});
/** `open(origin)` opens the Pro sheet. Call it from a tap handler only. */
export const useProSheet = () => useContext(SheetCtx);
const SawCtx = createContext<(date: string, scope: Scope) => void>(() => {});
/** `open(date, board)` opens that board's "As Pro saw it" card (M5-R2 3c). Call it from a tap handler only. */
export const useProSaw = () => useContext(SawCtx);

/** P4: one number per day per event name, nothing about the member (lib/memberCount.ts). */
export const proEvent = (name: ProEvent, origin: ProOrigin): void => { void countEvent(`${name}.${origin}`); };

export function ProSheetProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [origin, setOrigin] = useState<ProOrigin | null>(null);
  const [saw, setSaw] = useState<{ date: string; scope: Scope } | null>(null);
  const [triple, setTriple] = useState<TripleFacts | null>(null);   // a count, never a number
  const [top, setTop] = useState<ReachTop | null>(null);
  const open = useCallback((o: ProOrigin, t?: TripleFacts) => { proEvent('block_open', o); setSaw(null); setTop(null); setTriple(o === 'triple' && t ? t : null); setOrigin(o); }, []);
  // The member's own counts are asked for first, for at most a second and a half; without them the line says only what Pro adds.
  const reaching = useRef(false);
  const reach = useCallback((r: Reach) => {
    if (reaching.current) return;
    reaching.current = true;
    const facts = getSession().then(s => (s ? getLadderFacts(s) : null)).catch(() => null);
    void Promise.race([facts, new Promise<null>(ok => setTimeout(() => ok(null), 1500))]).then(f => { reaching.current = false; open(r); setTop(reachTop(r, f)); });
  }, [open]);
  const openSaw = useCallback((date: string, scope: Scope) => setSaw({ date, scope }), []);
  const close = () => { setOrigin(null); setSaw(null); setTop(null); };
  return (
    <SheetCtx.Provider value={open}><ReachCtx.Provider value={reach}><SawCtx.Provider value={openSaw}>
      {children}
      <Modal visible={origin !== null || saw !== null} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={s.scrim} onPress={close} accessibilityLabel={PRO_COPY.close} />
        <View style={s.sheetWrap} pointerEvents="box-none">
          <View style={s.sheet} accessibilityViewIsModal>
            <TouchableOpacity onPress={close} style={s.sheetClose} accessibilityRole="button" accessibilityLabel={PRO_COPY.close}>
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
            {/* CTA-2 item 1: what the member builds comes first, the boards last: the offer, then the graded card and the seven days (4c), then (once its wording is ruled) the record block. A reach for a tool shows the offer alone. */}
            <ScrollView contentContainerStyle={{ padding: 4, paddingTop: 40 }}>
              {origin && triple ? <><TripleTop facts={triple} /><ProBlock origin={origin} bare short /><View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><SawInSheet /></View></>
                : origin && top ? <ProBlock origin={origin} bare top={top} />
                : origin ? <><ProBlock origin={origin} bare /><View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><SawInSheet /></View>{RECORD_BLOCK_ON ? <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><RecordBlock /></View> : null}</>
                : saw ? <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><SawDay key={`${saw.date}-${saw.scope}`} date={saw.date} scope={saw.scope} onSeePro={() => open('board')} /></View> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SawCtx.Provider></ReachCtx.Provider></SheetCtx.Provider>
  );
}

/** Is the where-to-play link live? One question per visit; any doubt is "no", and a failure is asked again next time. */
let whereLive: Promise<boolean> | null = null;
const wherePlayLive = (): Promise<boolean> => (whereLive ??= getSession().then(s => (s ? getWherePlay(s) : null)).then(x => wherePlayShown(x) !== null).catch(() => { whereLive = null; return false; }));

// ── the block (2.1) ──────────────────────────────────────────────────────────────────────────────
/** `short`: the triple's own lines stand above it, so the price and the button come straight away. */
/** `top`: the line and the button of the moment that opened it (CTA-2 item 3). */
export function ProBlock({ origin, bare, short, top }: { origin: ProOrigin; bare?: boolean; short?: boolean; top?: ReachTop }) {
  const { colors, scheme } = useTheme();
  const ink = scheme === 'light' ? '#FFFFFF' : GOLD_INK; // the gold is deep in Light: white reads on it
  const s = useMemo(() => makeS(colors), [colors]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<'sent' | 'failed' | null>(null);
  // LEDGER CHECK 3: "where to play online" is named here only while the operator's link is live. Asked once per visit.
  const [where, setWhere] = useState(false);
  useEffect(() => { let on = true; void wherePlayLive().then(v => { if (on) setWhere(v); }); return () => { on = false; }; }, []);
  // On Account, Pattern Explorer and Budget Planner the block is part of the screen: opening the screen opens it. The sheet counts its own tap.
  useEffect(() => { if (!bare) proEvent('block_open', origin); }, [bare, origin]);
  const claim = async () => {
    if (busy) return;
    setBusy(true); setSaid(null);
    try { const ses = await getSession(); if (!ses) throw new Error('no session'); await claimFacebook(ses); proEvent('claim', origin); setSaid('sent'); } catch { setSaid('failed'); } finally { setBusy(false); }
  };
  const door = (name: 'door_facebook' | 'door_site', url: string) => () => { proEvent(name, origin); countVisitEvent('pro_offer_click'); void Linking.openURL(url); };
  const crypto = cryptoUrl(PRO_SITE_CHECKOUT_URL);
  return (
    <View style={[s.block, bare && s.blockBare]}>
      {/* PRO-WEEK-1: after a member's Pro week ended, one line above the sheet as it is today. */}
      <ProWeekEnded />
      {top ? <Text accessibilityRole="header" style={s.reach}>{top.line}</Text> : short ? null : <Text accessibilityRole="header" style={s.title}>{PRO_COPY.title}</Text>}
      {short ? null : <View style={{ gap: 6 }}>
        {proSheetLines(where).map(l => (
          <View key={l} style={s.lineRow}><View style={s.dot} /><Text style={s.line}>{l}</Text></View>
        ))}
      </View>}
      {/* MKT-114 P5: a slot that stays empty until Ledger names a video. It never takes one from the feed. */}
      {PRO_SHEET_VIDEO_ID && !short ? <View style={{ width: 200, alignSelf: 'center' }}><VideoPlayer id={PRO_SHEET_VIDEO_ID} /></View> : null}
      <Text style={s.price}>{PRO_COPY.price}<Text style={s.perDay}>{'  ·  '}{PRO_COPY.perDay}</Text></Text>
      <TouchableOpacity accessibilityRole="link" onPress={door('door_facebook', SOCIAL_PRO_URL)} style={[s.btn, s.btnGold]}>
        <Text style={[s.btnText, { color: ink }]}>{top ? top.button : PRO_COPY.facebook}</Text>
      </TouchableOpacity>
      {/* PAY-2: the line under the main button; the crypto text link only while payments are live. */}
      <Text style={s.note}>{top ? `${PRO_COPY.facebook}. ` : ''}{PAY_COPY.cardLine}</Text>
      {crypto ? (
        <TouchableOpacity accessibilityRole="link" onPress={door('door_site', crypto)} style={s.textBtn}>
          <Text style={s.textBtnText}>{PRO_COPY.site}</Text>
        </TouchableOpacity>
      ) : null}
      {/* CTA-2 item 8: the yearly plan, only beside a checkout that can take it. Never on the Facebook door. */}
      {crypto ? <Text style={[s.perDay, { textAlign: 'center' }]}>{annualLine(crypto)}</Text> : null}
      {/* Ledger 12/16 11:02 PM A4: the plain lines, small, under the button. */}
      <PlainLines />
      {/* PAY-2 item 2: a Facebook subscriber becomes Pro through the roster. */}
      <Text style={s.note}>{PAY_COPY.roster}</Text>
      {localSource() ? null : <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void claim(); }} style={[s.textBtn, busy && { opacity: 0.5 }]}>
        <Text style={s.textBtnText}>{PRO_COPY.claim}</Text>
      </TouchableOpacity>}
      {said === 'sent' ? <View accessibilityRole="alert" style={{ gap: 6 }}><Text style={s.note}>{M.claimAfter}</Text><Text style={s.note}>{M.claimAfter2}</Text></View> : null}
      {said === 'failed' ? <Text accessibilityRole="alert" style={[s.note, { color: colors.error }]}>{M.unruled.claimFailed}</Text> : null}
      {short ? <Text style={s.note}>{TRIPLE_COPY.sheet.also}</Text> : null}
      <Text style={s.foot}>{PRO_COPY.foot}</Text>
    </View>
  );
}

// ── covered states (2.2) ─────────────────────────────────────────────────────────────────────────
const Blanks = ({ n = 3, s }: { n?: number; s: ReturnType<typeof makeS> }) => (
  <View style={s.blanks}>{Array.from({ length: n }, (_, k) => <View key={k} style={s.blank} />)}</View>
);
const Tag = ({ s, colors }: { s: ReturnType<typeof makeS>; colors: ColorTokens }) => (
  <View style={s.tagRow}><Lock size={11} color={colors.premium} strokeWidth={2.6} /><Text style={s.tag}>{PRO_COPY.tag}</Text></View>
);

/** A covered row or control. `label` is the row's own label when it has one (never a value). */
/** `reach`: the row is one of CTA-2 item 3's moments; it opens the sheet with that moment's own line and is counted under it. */
export function CoveredRow({ line, origin, label, reach }: { line: string; label?: string } & ({ origin: ProOrigin; reach?: undefined } | { reach: Reach; origin?: undefined })) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const open = useProSheet();
  const toReach = useReach();
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${PRO_COPY.tag}. ${line}`} onPress={() => (reach ? toReach(reach) : open(origin))} style={s.covRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Tag s={s} colors={colors} />
        <Text style={s.covLine}>{label ?? line}</Text>
        {label ? <Text style={s.covSub}>{line}</Text> : null}
      </View>
      <Blanks s={s} />
    </TouchableOpacity>
  );
}

/** "★ Straight" or "◎ Box" under a covered tile that matched. */
const Kind = ({ type }: { type: MatchRow['match_type'] }) => {
  const { colors, scheme } = useTheme(), look = matchLook(type, colors, scheme);
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: look.fill }}><MatchMark type={type} size={10} color={look.ink} /><Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '900', color: look.ink }}>{G.kind[type]}</Text></View>;
};

/** A covered board: six blank tiles where the six numbers go, a matched one with its type, the headline and the one line. */
export function CoveredBoard({ title, line, origin, finds = [], proOpen = true }: { /** false before the board has opened to Pro either */ proOpen?: boolean; title: string; line: string; origin: ProOrigin; /** The type of each match, nothing else (lib/coveredMatch.ts, Ledger 12/19 3:25 AM). */ finds?: readonly MatchRow[] }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const head = proOpen ? PRO_COPY.where.boardHead : PRO_COPY.where.boardHeadSoon;
  const open = useProSheet();
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${title}. ${head}. ${line}`} onPress={() => open(origin)} style={s.board}>
      <View style={s.boardTop}><Text style={s.boardTitle}>{title}</Text><Tag s={s} colors={colors} /></View>
      {/* P3 3.1: the Pro Brief frame. Free sees what Pro receives each morning, covered. */}
      <AnchorFrame>
        <View style={[s.tiles, { marginTop: 0 }]} accessibilityRole="image" accessibilityLabel={[...finds.map(f => MATCH_WORDS[f.match_type].stamp.toLowerCase()), PRO_COPY.covered].join('. ')}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <View key={i} style={[s.tile, s.tileOnFrame]}>{finds[i] ? <View style={{ alignItems: 'center', gap: 4 }}><CoveredTiles type={finds[i].match_type} w={22} h={26} /><Kind type={finds[i].match_type} /></View> : <Blanks s={s} />}</View>
          ))}
        </View>
      </AnchorFrame>
      <Text style={s.boardHead}>{head}</Text>
      <Text style={s.boardLine}>{line}</Text>
    </TouchableOpacity>
  );
}

/** A covered screen body: the one line, the screen's own row labels with blank blocks, then the block. */
export function ProCovered({ what, labels, origin }: { what: string; labels: readonly string[]; origin: ProOrigin }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  return (
    <View style={s.page}>
      <Text style={s.what}>{what}</Text>
      <View style={s.card} accessibilityRole="image" accessibilityLabel={PRO_COPY.covered}>
        <View style={{ paddingTop: 10 }}><Tag s={s} colors={colors} /></View>
        {labels.map((l, i) => (
          <View key={l} style={[s.row, i < labels.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <Text style={s.rowLabel}>{l}</Text>
            <Blanks s={s} />
          </View>
        ))}
      </View>
      <ProBlock origin={origin} />
    </View>
  );
}

/** The plan pill, one style on every header (1.2, 2.3f). */
export function PlanPill({ pro }: { pro: boolean }) {
  const { colors, scheme } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const open = useProSheet();
  if (pro) return <View style={[s.pill, { backgroundColor: colors.premium, borderColor: colors.premium }]}><Text style={[s.pillText, { color: scheme === 'light' ? '#FFFFFF' : GOLD_INK }]}>{PRO_COPY.pillPro}</Text></View>;
  return (
    <TouchableOpacity accessibilityRole="button" onPress={() => open('pill')} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} style={[s.pill, { borderColor: colors.premium }]}>
      <Text style={[s.pillText, { color: colors.text }]}>{PRO_COPY.pillFree}</Text>
    </TouchableOpacity>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  page: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  what: { fontSize: 15, lineHeight: 22, color: colors.text },
  card: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
  blanks: { flexDirection: 'row', gap: 6 },
  blank: { width: 22, height: 26, borderRadius: 5, backgroundColor: colors.border },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tag: { fontSize: 11, fontWeight: '900', letterSpacing: 1.4, color: colors.premium },

  block: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.premium, backgroundColor: colors.surface, padding: 16, gap: 12 },
  blockBare: { borderWidth: 0, backgroundColor: 'transparent', padding: 12 },
  title: { fontSize: 22, fontWeight: '900', color: colors.premium, letterSpacing: 0.3 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.premium, marginTop: 8 },
  line: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.text },
  reach: { fontSize: 20, lineHeight: 27, fontWeight: '900', color: colors.text, paddingRight: 36 },
  price: { fontSize: 18, fontWeight: '900', color: colors.text },
  perDay: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  btn: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnGold: { backgroundColor: colors.premium },
  btnGhost: { borderWidth: 1.5, borderColor: colors.border },
  btnText: { fontSize: 16, fontWeight: '900', textAlign: 'center' },
  textBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  textBtnText: { fontSize: 14, fontWeight: '700', color: colors.textSecondary, textDecorationLine: 'underline', textAlign: 'center' },
  note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  foot: { fontSize: 12, lineHeight: 18, color: colors.textTertiary },

  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,2,12,0.72)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '92%', backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1.5, borderBottomWidth: 0, borderColor: colors.premium, paddingTop: 6, paddingBottom: 14 },
  sheetClose: { position: 'absolute', top: 6, right: 6, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 2 },

  covRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.premium + '66', backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10 },
  covLine: { fontSize: 14, fontWeight: '700', color: colors.text },
  covSub: { fontSize: 12, color: colors.textSecondary },

  board: { borderRadius: 16, borderWidth: 1.5, borderColor: colors.premium + '88', backgroundColor: colors.surface, padding: 14, gap: 10 },
  boardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  boardTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 1.2, color: colors.textSecondary, textTransform: 'uppercase' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '31%', flexGrow: 1, minHeight: 64, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10 },
  tileOnFrame: { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(167,139,250,0.35)', paddingVertical: 4, minHeight: 44 },
  tileBar: { width: '60%', height: 4, borderRadius: 2, backgroundColor: colors.border },
  boardHead: { fontSize: 17, fontWeight: '900', color: colors.text },
  boardLine: { fontSize: 14, color: colors.textSecondary },

  pill: { minHeight: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
});
