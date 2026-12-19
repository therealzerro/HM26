/* ============================================================================
   BriefFrameCard — the ANCHOR presents the Pro brief (MKT-82 Phase 2, 10/10)
   ----------------------------------------------------------------------------
   A generated anchor frame (static PNG, blank glowing screen — registry in
   lib/social/briefFrames.ts) with the day's brief rendered BY CODE into the
   frame's measured screen rectangle. Exact digits, branded frame; the image
   generator never carries a digit.

   BRIEF-2 (12/19): the Pro and Member briefs are drawn from their own model
   (`glass`, lib/social/frameBrief.ts → FrameBriefGlass.tsx); lintFrame() has
   passed before this mounts. The PUBLIC brief keeps buildBriefModel(). `onFit`
   reports whether the screen content fit its rect, for both.

   Logical 540×675 → captured at pixelRatio 2 = 1080×1350 (4:5). The frame's
   928×1152 source is drawn with `cover`, which crops 3 source px per side —
   exactly the 4:5 crop the gate measured, so outputRect() lands on the glass.
   ============================================================================ */

import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Image, Platform, StyleSheet, type LayoutChangeEvent } from 'react-native';
import type { SocialBriefData } from '@/lib/social/socialBrief';
import { buildBriefModel, BRIEF_COPY } from '@/lib/social/briefCopy';
import type { FrameModel } from '@/lib/social/frameBrief';
import { FrameBriefGlass } from '@/components/social/FrameBriefGlass';
import { outputRect, outputBelow, type BriefFrame } from '@/lib/social/briefFrames';
import { useFrameImage } from '@/components/social/useFrameImage';
import type { BriefFit } from '@/components/social/SocialBriefCard';

const C = {
  purpleSoft: '#C084FC', gold: '#FBBF24', goldSoft: '#FCD34D', cyan: '#06B6D4', cyanSoft: '#67E8F9', green: '#34D399',
  text: '#FFFFFF', textDim: 'rgba(255,255,255,0.70)', textFaint: 'rgba(255,255,255,0.45)', hair: 'rgba(255,255,255,0.10)',
  glass: 'rgba(10,8,22,0.55)', tile: 'rgba(168,85,247,0.14)', tileEdge: 'rgba(168,85,247,0.35)',
};
// 10/11 (BUG-183b): the card is typeset in the fonts the app LOADS (Inter /
// JetBrains Mono, served by the dev server) — never the browser default sans
// or the generic 'monospace'. Default fonts differ per device, so the footer
// line wrapped on the operator's phone but not on the rig and the Pro card
// (7 pt headroom on the present frame) failed its own fit gate there. Same
// font files everywhere → the rig's fit number IS the operator's fit number.
// Weight lives in the family name (Expo Google Fonts convention): no
// fontWeight on these styles, so no engine-specific synthetic bold.
const SANS = 'Inter_400Regular', SANS_B = 'Inter_700Bold';
const MONO = 'JetBrainsMono_400Regular', MONO_B = 'JetBrainsMono_700Bold';
const LOGICAL_W = 540, LOGICAL_H = 675;   // ×2 = 1080×1350

export interface BriefFrameCardProps {
  /** The public brief's data. Null when `glass` is drawn. */
  data: SocialBriefData | null;
  /** The Pro or Member brief, ready to draw (BRIEF-2). */
  glass?: FrameModel;
  frame: BriefFrame;
  /** ET date "YYYY-MM-DD" for the header ("SAT · OCT 10"). */
  dateISO: string;
  onFit?: (fit: BriefFit) => void;
}

export function headerDate(dateISO: string): string {
  const d = new Date(`${dateISO}T12:00:00`);
  const wd = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const mo = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  return `${wd} · ${mo} ${d.getDate()}`;
}

export const BriefFrameCard = forwardRef<View, BriefFrameCardProps>(function BriefFrameCard({ data, glass, frame, dateISO, onFit }, ref) {
  const model = useMemo(() => (data && !glass ? buildBriefModel(data, 'public') : null), [data, glass]);
  // Frame decoded to a data URL + capture gated on load + fetch failures
  // reported — the BUG-183 lane, shared with WeeklyReceiptsCard (MKT-83).
  const img = useFrameImage(frame);
  const frameSource = img.source; const frameLoaded = img.loaded; const frameError = img.error;
  const r = outputRect(frame);
  const below = glass ? outputBelow(frame) : null;   // the framed briefs reach the frame's own edge, beside the helmet
  const screen = { left: r.x / 2, top: r.y / 2, width: r.w / 2, height: (r.h + (below?.h ?? 0)) / 2 };
  const sides = below ? { left: (below.x0 - r.x) / 2 - PAD, right: (r.x + r.w - below.x1) / 2 - PAD } : null;

  const [bandH, setBandH] = useState<number | null>(null);
  const [contentH, setContentH] = useState<number | null>(null);
  const naturalRef = useRef<number | null>(null);
  useEffect(() => {
    if (bandH == null || contentH == null) return;
    if (naturalRef.current == null) naturalRef.current = contentH;
    if (frameError) { onFit?.({ ok: false, contentH: naturalRef.current, bandH, frameError }); return; }
    if (!frameLoaded) return;   // the frame pixels must be on screen before a capture is allowed
    onFit?.({ ok: naturalRef.current <= bandH + 0.5, contentH: naturalRef.current, bandH });
  }, [bandH, contentH, frameLoaded, frameError, onFit]);

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      {frameSource ? <Image source={frameSource} style={styles.frame} resizeMode="cover" onLoad={img.onLoad} /> : null}
      {/* the glass: measured rect, clipped, slightly inset from the glow line */}
      <View style={[styles.screen, screen]} onLayout={(e: LayoutChangeEvent) => setBandH(e.nativeEvent.layout.height - 2 * PAD_V)}>
        <View style={styles.glassTint} pointerEvents="none" />
        {/* the new glass spreads its parts over the whole screen: at least the screen's height, and more is still refused */}
        <View style={[styles.content, glass && { minHeight: screen.height - 2 * PAD_V }]} onLayout={(e: LayoutChangeEvent) => setContentH(e.nativeEvent.layout.height)}>
          {glass ? <FrameBriefGlass m={glass} date={headerDate(dateISO)} sides={sides} /> : null}
          {model ? <>
          <View style={styles.header}>
            <Text style={styles.brand}>{BRIEF_COPY.brand} <Text style={{ color: C.cyan }}>{BRIEF_COPY.brandAccent}</Text></Text>
            <Text style={styles.kicker}>{model.kicker.split(' · ')[0]}</Text>
            <Text style={styles.date}>{headerDate(dateISO)}</Text>
          </View>

          {model.publicHero ? (
            /* §6 PUBLIC on the glass: yesterday's own-day counts, no digits, no states */
            <View style={styles.hero}>
              <Text style={styles.section}>{model.yesterdayLabel}</Text>
              <View style={styles.heroFigure}>
                <Text style={styles.heroNum}>{model.publicHero.num}</Text>
                <Text style={styles.heroSlash}>/</Text>
                <Text style={styles.heroDen}>{model.publicHero.den}</Text>
              </View>
              <Text style={styles.heroCaption}>{model.publicHero.caption}</Text>
              <View style={styles.heroMetaRow}>
                <Text style={styles.heroMeta}><Text style={styles.heroMetaValue}>{model.publicHero.juris}</Text>  {model.publicHero.jurisLabel}</Text>
                <Text style={styles.heroMeta}><Text style={styles.heroMetaValue}>{model.publicHero.tracked}</Text>  {model.publicHero.trackedLabel}</Text>
              </View>
              <Text style={styles.publicBody}>{model.publicHero.body}</Text>
              <Text style={styles.publicCta}>{model.publicHero.cta}</Text>
            </View>
          ) : null}

          <Text style={styles.footer}>{model.footer}</Text>
          </> : null}
        </View>
        {/* 2.5: faint scanlines so it reads as ON the screen — 4% lines, no contrast loss */}
        <View style={styles.scanlines} pointerEvents="none">
          {Array.from({ length: Math.floor(screen.height / 3) }, (_, i) => <View key={i} style={styles.scanline} />)}
        </View>
      </View>
    </View>
  );
});

const PAD = 6, PAD_V = 4;

const styles = StyleSheet.create({
  card: { width: LOGICAL_W, height: LOGICAL_H, backgroundColor: '#0A0A0F', overflow: 'hidden' },
  frame: { position: 'absolute', left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H },
  screen: { position: 'absolute', overflow: 'hidden', paddingHorizontal: PAD, paddingVertical: PAD_V, borderRadius: 2 },
  glassTint: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: C.glass },
  content: { flexShrink: 0 },
  scanlines: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, gap: 2 },
  scanline: { height: 1, backgroundColor: 'rgba(255,255,255,0.04)' },

  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 2 },
  brand: { color: C.text, fontFamily: SANS_B, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },
  kicker: { color: C.purpleSoft, fontFamily: SANS_B, fontSize: 7.5, lineHeight: 10, letterSpacing: 2 },
  date: { color: C.textDim, fontSize: 7.5, lineHeight: 10, letterSpacing: 1.5, fontFamily: MONO_B },
  section: { color: C.textFaint, fontFamily: SANS_B, fontSize: 6.5, lineHeight: 8, letterSpacing: 2, marginBottom: 1 },

  footer: { color: C.textFaint, fontFamily: SANS_B, fontSize: 6, lineHeight: 8.5, marginTop: 3 },
  // ── public hero on the glass ──
  hero: { alignItems: 'center', paddingTop: 4 },
  heroFigure: { flexDirection: 'row', alignItems: 'baseline', marginTop: 2 },
  heroNum: { color: C.green, fontSize: 48, lineHeight: 54, fontFamily: MONO_B },
  heroSlash: { color: C.textFaint, fontSize: 28, lineHeight: 54, fontFamily: MONO_B, marginHorizontal: 4 },
  heroDen: { color: C.text, fontSize: 28, lineHeight: 54, fontFamily: MONO_B },
  heroCaption: { color: C.text, fontFamily: SANS_B, fontSize: 8, lineHeight: 11, letterSpacing: 1.6, textAlign: 'center', marginTop: 2 },
  heroMetaRow: { flexDirection: 'row', gap: 18, marginTop: 6 },
  heroMeta: { color: C.textFaint, fontFamily: SANS_B, fontSize: 7, lineHeight: 10, letterSpacing: 1.2 },
  heroMetaValue: { color: C.cyanSoft, fontSize: 12, fontFamily: MONO_B },
  publicBody: { color: C.text, fontFamily: SANS, fontSize: 8, lineHeight: 11, textAlign: 'center', marginTop: 8, maxWidth: 360 },
  publicCta: { color: C.goldSoft, fontFamily: SANS_B, fontSize: 8.5, lineHeight: 12, textAlign: 'center', marginTop: 6 },
});
