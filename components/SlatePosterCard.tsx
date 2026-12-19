/* ============================================================================
   SlatePosterCard
   ----------------------------------------------------------------------------
   Pure presentational tile used in two places:
     1. The Slates screen grid view (was inline GridTile in explore.tsx)
     2. The admin image-export pipeline (with redact=true)

   INVARIANT: rendering with no `redact` prop (or redact=false) must produce
   pixel-identical output to the prior inline GridTile. The only conditional
   behavior added is the redacted-digits substitution when redact=true.

   LIGHT-01: posters are brand share artifacts — MODE-LOCKED to the dark
   palette by operator decision. A light phone theme must not produce light
   posters, so colors come from darkColors, never from useTheme().
   ============================================================================ */
import React, { useMemo, useState } from 'react';
import { Platform, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
// One file per icon: the package's main entry would add every icon to the member script.
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import { theme } from '@/constants/theme';
import { darkColors, heatColor, heatLabel, type ColorTokens } from '@/lib/theme';
import { scopeAccent } from '@/lib/scopeAccent';
import { PickItem } from './PickCard';
import { TripleMark } from './TripleMark';
import { RedactedDigitRow } from './pickVisuals';
import { formatHitContext } from '@/lib/hitToPickItem';
import { WEB_MEMBER } from '@/lib/webMember';
import { useStampPress } from '@/lib/memberStamp';

// Member web build (MKT-108 M5, rule 3): the tile keeps its form; the likelihood words are replaced
// with the ruled ones (the board's name, "ZK6" and the score as a figure).
// PLACE-LABELS-1 (Ledger 12/19 5:30 AM): no place label beside a score. The chip names the board, as the email's card does.
const M_BOARD: Record<string, string> = { allday: 'All-Day', midday: 'Midday', evening: 'Evening' };

// DESIGN-03 F10: gold reads from the (mode-locked) palette, not a hex twin.
const REDACT_LOCK_GOLD = darkColors.gold;

// DESIGN-02 T1.1: former local 80/60/40 ramp (HOT/WARM/MILD/COLD) replaced by
// the canonical scale so the poster matches the list/grid at the same energy.
function tempColorForEnergy(e: number, colors: ColorTokens): string {
  return heatColor(e, colors);
}

function tempLabel(e: number): string {
  return heatLabel(e);
}

/**
 * Member web build: how the match stamp is drawn, from the tile's measured size (Ledger 12/18 7:15 AM: no stamp may cover a digit
 * or a label). The tile needs about 104 of height for what is always on it. 'full' = the stamp with the result and where it
 * landed, in its own row. Less room (a phone browser with its toolbars showing): a small stamp beside the digits, and where it
 * landed as a plain line if that still fits. null = not measured yet, nothing drawn.
 */
export type StampRoom = 'full' | 'line' | 'small' | null;
export const stampRoom = (height: number): StampRoom => (height <= 0 ? null : height >= 168 ? 'full' : height >= 124 ? 'line' : 'small');

interface SlatePosterCardProps {
  pick: PickItem;
  onPress?: () => void;
  /** When true, replace pick digits + comboSet with block characters for redacted export. */
  redact?: boolean;
  /** This exact order is on all three of the day's boards: ember edge and mark. Absent = the card as it always was. */
  triple?: boolean;
}

/** Web only: marks the number and its card so scripts/slates-shots.ts can measure that every digit is whole (WEBAPP-UI-1). */
const DIGITS_MARK = Platform.OS === 'web' ? ({ dataSet: { slateDigits: '1' } } as object) : {};
const CARD_MARK = Platform.OS === 'web' ? ({ dataSet: { slateCard: '1' } } as object) : {};
const STAMP_MARK = Platform.OS === 'web' ? ({ dataSet: { slateStamp: '1' } } as object) : {};

export function SlatePosterCard({ pick, onPress, redact = false, triple = false }: SlatePosterCardProps) {
  const stampPress = useStampPress();   // member web build only: {} everywhere else
  const [box, setBox] = useState({ w: 0, h: 0 });
  const room = WEB_MEMBER && pick.hitType && !pick.locked ? stampRoom(box.h) : null;
  // LIGHT-01 mode lock: dark palette regardless of the phone's theme.
  const colors = darkColors;
  const gt = useMemo(() => makeGt(colors), [colors]);
  const tc       = tempColorForEnergy(pick.energy, colors);
  const tLabel   = tempLabel(pick.energy);
  const isLocked = pick.locked;
  const isHit    = !!pick.hitType;
  const isStraightHit = pick.hitType === 'straight';
  const hitLabel = isStraightHit ? 'STRAIGHT MATCH' : WEB_MEMBER ? 'BOX MATCH' : 'MATCH';
  // Straight matches get a gold stamp (rarer, more newsworthy); box matches stay green.
  const stampColor = isStraightHit ? colors.gold : colors.success;
  const rawDigits = isLocked ? '•••' : (pick.bestOrder ?? pick.combo);
  const digits   = rawDigits;
  const comboSetText = redact
    ? '{ ? , ? , ? }'
    : (isLocked ? '{•,•,•}' : pick.comboSet);

  const channels = [
    { k: 'B', v: pick.signals.BOX,      c: colors.cyan   },
    { k: 'P', v: pick.signals.PBURST,   c: colors.rose   },
    { k: 'C', v: pick.signals.CO,       c: colors.purple },
    { k: 'D', v: pick.signals.DGC ?? 0, c: colors.gold   },
  ];

  // Redaction overrides hit/normal border styling. When redacted, the card
  // edge picks up a cyan "premium gated" glow so the viewer reads it as
  // intentionally hidden rather than broken.
  const ember = triple && !redact && !isLocked;
  const borderC = redact ? colors.cyan : (isHit ? stampColor : ember ? colors.orange : tc + '66');
  const shadowC = redact ? colors.cyan : (isHit ? stampColor : ember ? colors.orange : tc);

  // The match stamp: the app's own, centred over the tile; in the member web build, a row of it (stampRoom above).
  const stamp = () => {
    const context = redact ? '' : formatHitContext(pick);
    return (
            <View {...STAMP_MARK} style={[gt.hitStamp, WEB_MEMBER && gt.hitStampMember, { borderColor: stampColor, backgroundColor: stampColor + '22', shadowColor: stampColor }, WEB_MEMBER && { backgroundColor: stampColor }]}>
              <Text
                // A browser cannot shrink text to fit (adjustsFontSizeToFit is native only): the long stamp gets a smaller size there.
                style={[gt.hitStampText, { color: stampColor, textShadowColor: stampColor + 'aa' }, WEB_MEMBER && { color: colors.background, textShadowColor: 'transparent' }, WEB_MEMBER && isStraightHit && { fontSize: 13, letterSpacing: 1 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
              >
                {hitLabel}
              </Text>
              {!redact && pick.hitResult ? (
                <Text style={[gt.hitStampSub, { color: WEB_MEMBER ? colors.background : stampColor }]} numberOfLines={1}>
                  {pick.hitResult}
                </Text>
              ) : null}
              {context ? (
                <Text style={[gt.hitStampContext, { color: WEB_MEMBER ? colors.background : stampColor }]} numberOfLines={1}>
                  {context}
                </Text>
              ) : null}
            </View>
    );
  };

  return (
    <TouchableOpacity
      {...CARD_MARK}
      style={[gt.card, { borderColor: borderC, shadowColor: shadowC }, isHit && gt.cardHit]}
      onPress={onPress}
      activeOpacity={onPress ? 0.85 : 1}
      disabled={!onPress}
      onLayout={WEB_MEMBER ? e => { const { width: w, height: h } = e.nativeEvent.layout; setBox(b => (b.w === w && b.h === h ? b : { w, h })); } : undefined}
    >
      {/* Top: rank chip + temp badge.
          DESIGN-03 S10: the rank chip carries the SCOPE accent (midday gold /
          evening purple / allday cyan, dark palette — the card is mode-locked)
          so the three scopes' grids — and their reels — read distinct at a
          glance. Heat semantics stay on the temp badge + digits; scopeAccent
          is an identity tint only, per its own contract. Falls back to the
          heat color when the pick carries no scope. */}
      <View style={gt.topRow}>
        {WEB_MEMBER && !M_BOARD[pick.snapshotScope ?? ''] ? null : (() => {
          const sa = pick.snapshotScope ? scopeAccent(pick.snapshotScope, colors) : tc;
          return (
            <View style={[gt.rankChip, { borderColor: sa + '66', backgroundColor: sa + '14' }]}>
              <Text style={[gt.rankNum, { color: sa }]}>{WEB_MEMBER ? M_BOARD[pick.snapshotScope ?? ''] : `#${pick.rank}`}</Text>
            </View>
          );
        })()}
        {ember ? <View accessible accessibilityLabel="Triple Board Signal"><TripleMark size={15} color={colors.orange} /></View> : null}
        <View style={{ flex: 1 }} />
        <View style={[gt.tempBadge, { borderColor: tc, shadowColor: tc }]}>
          <Text style={[gt.tempLabel, { color: tc }]}>{WEB_MEMBER ? 'ZK6' : tLabel}</Text>
          <Text style={[gt.tempNum,   { color: tc }]}>{WEB_MEMBER ? pick.energy : `${pick.energy}°`}</Text>
        </View>
      </View>

      {/* Combo digits — sized to fit. When redacted, three mosaic glyphs
          replace the digit Text so the card's color hero is preserved. */}
      {redact ? (
        <View style={gt.digitMosaicRow}>
          <RedactedDigitRow count={3} size={32} color={tc} gap={10} />
        </View>
      ) : (() => {
        const small = room === 'line' || room === 'small';
        const number = (
        <Text
          {...DIGITS_MARK}
          style={[gt.digits, { color: tc, textShadowColor: tc + 'aa' }, small && box.w < 160 && { fontSize: 21 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        >
          {digits.split('').join(' ')}
        </Text>
      );
        return small ? (
          <View style={gt.digitsRow}>
            {number}
            <View {...STAMP_MARK} pointerEvents="none" style={[gt.smallStamp, { backgroundColor: stampColor }]}>
              <Text style={[gt.smallStampText, { color: colors.background }]}>{hitLabel.replace(' ', '\n')}</Text>
            </View>
          </View>
        ) : number;
      })()}

      {/* comboSet · multiplicity */}
      <View style={gt.metaRow}>
        <Text style={gt.comboSet} numberOfLines={1}>
          {comboSetText}
        </Text>
        {pick.multiplicity && !isLocked && (
          <Text style={[gt.mult, { color: tc }]}>
            {pick.multiplicity === 'doubles' ? 'DBL' : 'SGL'}
          </Text>
        )}
      </View>

      {room === 'line' && !redact ? (
        <Text style={[gt.hitLine, { color: stampColor }]} numberOfLines={1}>{[pick.hitResult, formatHitContext(pick)].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {/* Member web build: the stamp has its own row, so it cannot cover anything. Every other build keeps the app's centred stamp, below. */}
      {room === 'full' ? <View pointerEvents="none" style={gt.stampRow} {...stampPress}>{stamp()}</View> : null}

      {/* Signal grid — 4 mini-bars w/ label + value */}
      {!isLocked && (
        <View style={gt.signalGrid}>
          {channels.map(ch => {
            const pct = Math.max(0, Math.min(1, ch.v));
            return (
              <View key={ch.k} style={gt.signalCell}>
                <View style={gt.signalHead}>
                  <Text style={[gt.signalKey, { color: ch.c }]}>{ch.k}</Text>
                  <Text style={[gt.signalVal, { color: ch.c }]}>{Math.round(pct * 100)}</Text>
                </View>
                <View style={gt.barTrack}>
                  <View style={[gt.barFill, { width: (pct * 100) + '%' as any, backgroundColor: ch.c, shadowColor: ch.c }]} />
                </View>
              </View>
            );
          })}
        </View>
      )}

      {isLocked && (
        <View style={gt.lockedRow}>
          <Text style={gt.lockedText}>🔒 Pro</Text>
        </View>
      )}

      {/* Premium-gated marker — gold lock icon in the top-right corner.
          Rendered last so it lays on top of every other element. */}
      {redact && (
        <View pointerEvents="none" style={gt.lockBadge}>
          <Lock size={16} color={REDACT_LOCK_GOLD} strokeWidth={2.5} />
        </View>
      )}

      {/* Match stamp — overlay on matched pick cards.
          Gold for straight matches, green for box matches.
          The hitResult subtitle (actual draw digits) is suppressed when
          redact=true — otherwise it would defeat the digit-tile redaction.
          The context line ("6/3 NC Midday") gives the viewer where/when the
          match landed — date · jurisdiction · session. */}
      {/* WEBAPP-UI-1 (Ledger 12/18 1:00 AM): a miss on a graded board carries no stamp and no word in its place. */}
      {isHit && !isLocked && !WEB_MEMBER ? <View pointerEvents="none" style={gt.hitStampWrap}>{stamp()}</View> : null}
    </TouchableOpacity>
  );
}

const makeGt = (colors: ColorTokens) => StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1.5,
    padding: 8,
    gap: 4,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 3,
    overflow: 'hidden',
  },
  cardHit: {
    borderWidth: 2,
    shadowOpacity: 0.8,
    shadowRadius: 14,
    elevation: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankChip: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1 },
  rankNum: { fontSize: 10, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.3 },
  tempBadge: {
    flexDirection: 'row', alignItems: 'baseline', gap: 3,
    paddingHorizontal: 6, paddingVertical: 1,
    borderRadius: 999, borderWidth: 1,
    // Scheme-correct chip fill: dark ink chip on dark, soft tint on light —
    // the temp hue text stays readable in both modes (DESIGN-02 T3 glass).
    backgroundColor: colors.surface2,
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 6,
  },
  tempLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 0.8, fontFamily: theme.typography.fontFamily.monoBold },
  tempNum:   { fontSize: 9,  fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold },

  digits: {
    fontSize: 26, fontWeight: '900',
    fontFamily: theme.typography.fontFamily.monoBold,
    letterSpacing: 1.5, lineHeight: 28,
    textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8,
  },
  // Holds the 3 mosaic glyphs when redact=true. Height matches the digits
  // line-height so the card layout doesn't shift vs. the non-redacted card.
  digitMosaicRow: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadge: {
    position: 'absolute',
    top: 6, right: 6,
    width: 22, height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(20,12,38,0.8)',
    borderWidth: 1,
    borderColor: darkColors.gold + '99',
    alignItems: 'center', justifyContent: 'center',
  },

  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  comboSet: { flex: 1, fontSize: 9, color: colors.textSecondary, fontFamily: theme.typography.fontFamily.mono },
  mult: { fontSize: 9, fontWeight: '900', letterSpacing: 1, fontFamily: theme.typography.fontFamily.monoBold },

  signalGrid: { flexDirection: 'row', columnGap: 4, marginTop: 'auto' },
  signalCell: { flex: 1, gap: 1 },
  signalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  signalKey: { fontSize: 9, fontWeight: '900', letterSpacing: 0.4, fontFamily: theme.typography.fontFamily.monoBold },
  signalVal: { fontSize: 9, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold },
  barTrack: { height: 4, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  barFill: {
    height: 4, borderRadius: 2,
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 4,
  },

  lockedRow: { marginTop: 'auto', alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.surfaceLight },
  lockedText: { fontSize: 10, color: colors.textTertiary, fontWeight: '700' },

  hitStampWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  // Member web build (Ledger 12/18 7:15 AM): the stamp is a row of the tile, between the set line and the reading bars.
  stampRow: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  digitsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  smallStamp: { borderRadius: 4, paddingHorizontal: 4, paddingVertical: 2 },
  smallStampText: { fontSize: 9, lineHeight: 11, fontWeight: '900', fontFamily: theme.typography.fontFamily.monoBold, textAlign: 'center' },
  hitLine: { fontSize: 9, lineHeight: 12, fontWeight: '800', fontFamily: theme.typography.fontFamily.monoBold },
  hitStampMember: { transform: [{ rotate: '-3deg' }], paddingVertical: 2 },
  hitStamp: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 2, borderRadius: 6,
    transform: [{ rotate: '-8deg' }],
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9, shadowRadius: 10,
    elevation: 8,
    alignItems: 'center',
  },
  hitStampText: {
    fontSize: 18, fontWeight: '900',
    fontFamily: theme.typography.fontFamily.monoBold,
    letterSpacing: 1.5,
    textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6,
  },
  hitStampSub: {
    fontSize: 10, fontWeight: '900',
    fontFamily: theme.typography.fontFamily.monoBold,
    letterSpacing: 1,
    marginTop: 1,
  },
  hitStampContext: {
    fontSize: 9, fontWeight: '800',
    fontFamily: theme.typography.fontFamily.monoBold,
    letterSpacing: 0.8,
    marginTop: 1,
    opacity: 0.95,
  },
});
