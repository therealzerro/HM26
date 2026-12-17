/**
 * PublishView — operator social publishing console (SOCIAL-01/02/03/04).
 *
 * TWO-AXIS MODEL (2026-06-29 spec §6): the operator picks WHERE first
 * (Public Page / Free Group / Pro Group / Cross-Post), then WHAT (report card,
 * announcement, slate drop, brief, custom). The same content renders
 * differently per surface:
 *   PUBLIC — aggregate captions, redacted/mosaic or brand-safe images only,
 *            published DIRECTLY via the Page API (text, or photo behind the
 *            mandatory Two-Question NO/NO ack).
 *   FREE   — full-fidelity kit + Pro CTA (All-Day = pure value), assisted.
 *   PRO    — full-fidelity kit, first-access framing, NO pricing, assisted.
 *   CROSS  — redacted assets + admin-respectful caption + variation, assisted.
 *
 * AI layer (SOCIAL-04): Claude (opus-4-8) generates surface-aware captions and
 * composes brief-§8-compliant Gemini prompts; Gemini 3 Pro Image renders brand
 * graphics. Everything AI-generated still passes the same client lint + server
 * guards + Two-Question gate — generation is never clearance.
 *
 * Groups have no publish API (Meta removed it 4/2024) — group lanes build the
 * complete post kit in place, copy the caption, open Facebook, log the handoff.
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Platform } from 'react-native';
// expo-image, NOT RN Image: RN Image decodes each 1080×1920 capture at FULL
// resolution (~8MB RAM each) just to render a 130px thumbnail — nine of them
// OOM-killed Expo Go. expo-image downsamples to the displayed size.
import { Image as ExpoImage } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useTheme } from '@/lib/theme';
import { fetchFromSupabase } from '@/lib/supabase';
import { getTodayET, getYesterdayET } from '@/lib/dateUtils';
import { lintCaption, LintResult, type SocialTier } from '@/lib/social/brandLint';
import { FB_SITE_LINK_LIVE } from '@/constants/searchSite';
import { fetchProWeek } from '@/lib/social/proWeekWindow';
import { buildBriefModel } from '@/lib/social/briefCopy';
import { lintBrief, formatBriefLint } from '@/lib/social/briefLint';
import type { BriefFit } from '@/components/social/SocialBriefCard';
import {
  generateCaption, ContentKind, CaptionData,
  SURFACE_TIER, CONTENT_SURFACES, SURFACE_LABELS, CONTENT_LABELS,
} from '@/lib/social/captions';
import { fetchReportCardData } from '@/lib/social/reportCard';
import { buildSocialBrief, SocialBriefData } from '@/lib/social/socialBrief';
import { fbPublish, PageStatus } from '@/lib/social/fbPublishClient';
import { aiContent } from '@/lib/social/aiContentClient';
import {
  loadSlatePicks, raf, waitFonts, getStageNode, surfaceRedacts,
  type SocialSession, type Surface,
} from '@/lib/social/publishImages';
import {
  captureAvailable, captureNodeToPng, captureNodeToPngNatural,
  downloadDataUrl, downloadAllSequential, shareToPhotosAvailable, shareDataUrlToPhotos,
  shareMultiFilesAvailable, shareDataUrlsToApps, buildFilename,
  persistDataUrlToFile, toDataUrl,
} from '@/lib/captureExportImage';
import { fetchPairScores } from '@/lib/pairUtils';
import type { PickItem } from '@/components/PickCard';
import { PublishStage } from '@/components/social/PublishStage';
import { SocialBriefCard } from '@/components/social/SocialBriefCard';
import { AdminKeyMissingError } from '@/lib/subscriberAdminClient';
import { confirmAsync } from '@/lib/confirm';
import { AdminKeyGate } from './AdminKeyGate';
import { Pill, SectionTitle, Card, useSt, timeAgo } from './AdminShared';

const SURFACES: Surface[] = ['public', 'free', 'pro', 'cross'];
const CONTENTS: ContentKind[] = ['report_card', 'signal_announce', 'slate_drop', 'brief', 'custom'];
const SESSIONS: SocialSession[] = ['midday', 'evening', 'allday'];
const SESSION_UI: Record<SocialSession, string> = { midday: '☀️ Midday', evening: '🌙 Evening', allday: '◈ All-Day' };

// QUICK POST presets. `key` doubles as the deep-link value:
//   /admin?view=publish&preset=<key>&session=<midday|evening|allday>
const QUICK_PRESETS: { key: string; label: string; icon: string; srf: Surface; cnt: ContentKind; useSession?: boolean }[] = [
  { key: 'public_report', label: 'Public Report Card', icon: '📣', srf: 'public', cnt: 'report_card' },
  { key: 'free_slate', label: 'Free Slate Drop', icon: '👥', srf: 'free', cnt: 'slate_drop', useSession: true },
  { key: 'pro_slate', label: 'Pro Slate Drop', icon: '💎', srf: 'pro', cnt: 'slate_drop', useSession: true },
  { key: 'free_brief', label: 'Free Brief', icon: '📰', srf: 'free', cnt: 'brief' },
];

export interface PublishDeepLinkPreset { preset: string; session?: string }

// DESIGN-02 T2.5: stepper strip labels (mirrors sections 1·SURFACE → 5·PUBLISH).
const PUB_STEPS = ['Surface', 'Content', 'Caption', 'Images', 'Publish'];
// "Published" is derived from the success-result prefixes of the five terminal
// actions (page publish/schedule, handoff log, share-all, prep&open, Pro chain)
// — purely visual, so a fragile match only under-reports the ✓.
const PUB_DONE_RE = /^(✅|🕗|🚀|💎|⚠️ Logged|⚠️ Shared|📋 Caption copied \+)/;

interface ImageItem { label: string; filename: string; dataUrl: string }

function mdLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${parseInt(m, 10)}/${parseInt(d, 10)}`;
}

/**
 * Open a URL in a real new browser tab on web. expo-linking's openURL
 * navigates the CURRENT tab on web (or no-ops) — window.open('_blank') is the
 * only reliable way to spawn a new tab so the operator keeps the app open.
 */
function openInNewTab(url: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    Linking.openURL(url);
  }
}

/** Tomorrow 08:15 ET — inside Meta's 10min-30d scheduling window. */
function tomorrowMorningEtIso(): string {
  const d = new Date(`${getTodayET()}T08:15:00-04:00`);
  d.setDate(d.getDate() + 1);
  return d.toISOString();
}

/** What images each (surface, content, session) combination produces. */
function imagePlan(surface: Surface, content: ContentKind, session?: SocialSession): { label: string; kind: 'none' | 'brief' | 'slate' | 'kit' | 'redacted_slate' } {
  if (content === 'signal_announce' || content === 'custom') return { label: 'No generated image — text (or attach an AI brand image below).', kind: 'none' };
  if (content === 'brief' || content === 'report_card') {
    return surface === 'public'
      ? { label: 'Brand-safe brief card (aggregate — no digits/states by construction).', kind: 'brief' }
      : { label: 'Group brief card (full detail, surface-appropriate footer).', kind: 'brief' };
  }
  // slate_drop — SOCIAL-13 free-group depth rule: All-Day = full free kit;
  // Midday/Evening free drops are digit-redacted (the Pro conversion frame).
  if (surface === 'pro') return { label: 'Full post kit: slate + all 6 signal cards + group brief (PRO fidelity).', kind: 'kit' };
  if (surface === 'free') {
    return session === 'allday'
      ? { label: 'Full post kit: slate + all 6 signal cards + group brief (free All-Day = the full free drop; no Pro pitch).', kind: 'kit' }
      : { label: 'Redacted kit: mosaic slate + redacted signal cards + FIRST-IN-PRO banner (free Midday/Evening rule — no brief).', kind: 'kit' };
  }
  return { label: 'Digit-redacted mosaic slate + JOIN FREE banner (§6 sanctioned public variant).', kind: 'redacted_slate' };
}

interface PublishInnerProps {
  initialPreset?: PublishDeepLinkPreset | null;
  onPresetConsumed?: () => void;
}

function PublishInner({ initialPreset, onPresetConsumed }: PublishInnerProps) {
  const { colors } = useTheme();
  const st = useSt();

  const [pageStatus, setPageStatus] = useState<PageStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [surface, setSurface] = useState<Surface | null>(null);
  const [content, setContent] = useState<ContentKind | null>(null);
  const [session, setSession] = useState<SocialSession>('midday');
  const [variant, setVariant] = useState(0);
  const [caption, setCaption] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [dataNote, setDataNote] = useState<string | null>(null);
  const [targetName, setTargetName] = useState('destination group');
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [urls, setUrls] = useState<{ free?: string; pro?: string; proGroup?: string; proPrice?: string }>({});
  const captionDataRef = useRef<CaptionData | null>(null);
  // Ref so presets (defined before buildPostKit) can trigger an auto-build.
  const buildPostKitRef = useRef<((srf?: Surface, cnt?: ContentKind, sess?: SocialSession) => Promise<void>) | null>(null);

  // image state
  const [images, setImages] = useState<ImageItem[]>([]);
  const [imgProgress, setImgProgress] = useState<string | null>(null);
  const canShare = useMemo(() => shareToPhotosAvailable(), []);
  const canShareAll = useMemo(() => shareMultiFilesAvailable(), []);

  // AI state
  const [aiAvailable, setAiAvailable] = useState<{ claude: boolean; gemini: boolean } | null>(null);
  const [aiTheme, setAiTheme] = useState('');
  const [aiBusy, setAiBusy] = useState<string | null>(null);

  // reel stage
  const stageRef = useRef<View | null>(null);
  const [stageMode, setStageMode] = useState<'slate' | 'pick'>('slate');
  const [stagePicks, setStagePicks] = useState<PickItem[] | null>(null);
  const [stagePick, setStagePick] = useState<PickItem | null>(null);
  const [stagePairScores, setStagePairScores] = useState<{ front: number; back: number; split: number } | null>(null);
  const [stageSlateDate, setStageSlateDate] = useState<string>(() => getTodayET());
  const [stageSession, setStageSession] = useState<SocialSession>('midday');
  const [stageRedact, setStageRedact] = useState(false);
  const [stageBannerVariant, setStageBannerVariant] = useState<'public' | 'pro_upsell'>('public');
  const [stageTier, setStageTier] = useState<SocialTier>(2);

  // brief stage
  const briefRef = useRef<View | null>(null);
  const briefFitRef = useRef<BriefFit | null>(null);
  const [briefData, setBriefData] = useState<SocialBriefData | null>(null);
  const [briefRender, setBriefRender] = useState<{ variant: 'public' | 'group'; groupTier?: 'free' | 'pro' } | null>(null);

  // Two-Question filter (page photo posts)
  const [q1No, setQ1No] = useState(false);
  const [q2No, setQ2No] = useState(false);

  // Group lane: the Facebook destination to open (editable — choose the path).
  const [destUrl, setDestUrl] = useState('');

  // SOCIAL-12 (P2 chain): after a completed free-group handoff, offer a 1-tap
  // "Next: Pro Group" re-share that reuses the captured kit.
  const [chainReady, setChainReady] = useState(false);

  const tier = surface ? SURFACE_TIER[surface] : 1;
  const lint: LintResult = useMemo(() => lintCaption(caption, tier, { webApp: FB_SITE_LINK_LIVE && surface !== 'public' }), [caption, tier, surface]);
  const crossTwoQMissing = surface === 'cross' && images.length > 0 && (!q1No || !q2No);
  const isApiLane = surface === 'public';
  const validContents = surface ? CONTENTS.filter(c => CONTENT_SURFACES[c].includes(surface)) : [];
  const plan = surface && content ? imagePlan(surface, content, session) : null;
  const needsSession = content === 'slate_drop';

  const loadHistory = useCallback(async () => {
    try {
      const r = await fbPublish.listPosts(15);
      setHistory(r.posts ?? []);
    } catch { /* fn unreachable — history stays empty */ }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        setPageStatus(await fbPublish.status());
      } catch (e) {
        if (!(e instanceof AdminKeyMissingError)) console.log('[publish] status error:', e);
      } finally {
        setStatusLoading(false);
      }
      loadHistory();
      try {
        const ai = await aiContent.ping();
        setAiAvailable({ claude: ai.claude, gemini: ai.gemini });
      } catch { setAiAvailable(null); }
      try {
        const rows = await fetchFromSupabase<{ key: string; value: any }[]>({
          path: '/rest/v1/app_config?key=in.(social_free_group_url,social_pro_url,social_pro_group_url,social_pro_price,pro_price_display)&select=key,value',
        });
        // MKT-94 (O4): `pro` = the Pro SUBSCRIBE link (caption copy); `proGroup` =
        // the Pro room itself (where a tier-4 post is handed off).
        const map: { free?: string; pro?: string; proGroup?: string; proPrice?: string } = {};
        let legacyPrice: string | undefined;
        (rows ?? []).forEach(r => {
          const v = typeof r.value === 'string' ? r.value.replace(/^"|"$/g, '') : String(r.value ?? '');
          if (r.key === 'social_free_group_url') map.free = v;
          if (r.key === 'social_pro_url') map.pro = v;
          if (r.key === 'social_pro_group_url') map.proGroup = v;
          if (r.key === 'social_pro_price') legacyPrice = v;
          if (r.key === 'pro_price_display') map.proPrice = v;   // MKT-95: the price row of record
        });
        if (!map.proPrice && legacyPrice) map.proPrice = legacyPrice;
        setUrls(map);
      } catch { /* optional */ }
      // Deep-link autorun waits for this — captions need the group URLs above.
      setConfigLoaded(true);
    })();
  }, [loadHistory]);

  // Pure caption composition — returns the text instead of setting state, so
  // the Pro chain (SOCIAL-12) can build a caption for a surface it hasn't
  // switched the UI to yet. buildCaption wraps this with the loading state.
  const composeCaption = useCallback(async (srf: Surface, cnt: ContentKind, v: number, sess: SocialSession): Promise<{ text: string; data: CaptionData }> => {
    const today = getTodayET();
    const data: CaptionData = {
      dateLabel: mdLabel(today),
      dayISO: today,
      freeGroupUrl: urls.free,
      proUrl: urls.pro,
      proPrice: urls.proPrice,
      allDay: cnt === 'slate_drop' && srf === 'free' && sess === 'allday',
      session: cnt === 'slate_drop' ? sess : undefined,
    };
    // The offer line follows the same window the site reads; asked at each build, so a closed window drops it at once.
    if (cnt === 'brief' && FB_SITE_LINK_LIVE && srf !== 'pro') { const w = await fetchProWeek(); data.proWeekOpen = w.open; data.weekCloses = w.closes; }
    if (cnt === 'report_card' || cnt === 'brief') {
      const yesterday = getYesterdayET();
      const rc = await fetchReportCardData(yesterday);
      data.dateLabel = cnt === 'report_card' ? mdLabel(yesterday) : data.dateLabel;
      data.totalSignals = rc.totalSignals;
      data.verifiedCount = rc.verifiedCount;
      data.jurisdictionCount = rc.jurisdictionCount;
      data.matches = rc.matches;
    }
    return { text: generateCaption(cnt, srf, data, v), data };
  }, [urls]);

  const buildCaption = useCallback(async (srf: Surface, cnt: ContentKind, v: number, sess: SocialSession) => {
    setDataLoading(true);
    setDataNote(null);
    setResultMsg(null);
    try {
      const { text, data } = await composeCaption(srf, cnt, v, sess);
      if (cnt === 'report_card' && data.verifiedCount === 0) setDataNote('⚠️ Zero verified matches yesterday — consider skipping the report card today.');
      captionDataRef.current = data;
      setCaption(text);
    } catch (e) {
      setDataNote(`Data load failed: ${String(e instanceof Error ? e.message : e)}`);
    } finally {
      setDataLoading(false);
    }
  }, [composeCaption]);

  const selectSurface = useCallback((s: Surface) => {
    setSurface(s);
    setImages([]);
    setQ1No(false); setQ2No(false);
    setChainReady(false);
    setResultMsg(null);
    const stillValid = content && CONTENT_SURFACES[content].includes(s);
    if (stillValid && content) {
      buildCaption(s, content, 0, session);
      setVariant(0);
    } else {
      setContent(null);
      setCaption('');
    }
  }, [content, session, buildCaption]);

  const selectContent = useCallback((c: ContentKind) => {
    if (!surface) return;
    setContent(c);
    setVariant(0);
    setImages([]);
    setQ1No(false); setQ2No(false);
    setChainReady(false);
    buildCaption(surface, c, 0, session);
  }, [surface, session, buildCaption]);

  const selectSession = useCallback((s: SocialSession) => {
    setSession(s);
    setImages([]);
    if (surface && content) buildCaption(surface, content, variant, s);
  }, [surface, content, variant, buildCaption]);

  const nextVariant = useCallback(() => {
    if (!surface || !content) return;
    const v = variant + 1;
    setVariant(v);
    buildCaption(surface, content, v, session);
  }, [surface, content, variant, session, buildCaption]);

  // One-tap daily presets — configure surface+content(+session) and generate
  // the caption in a single action, so the routine is: preset → Build → Share.
  const applyPreset = useCallback((srf: Surface, cnt: ContentKind, sess?: SocialSession) => {
    const s = sess ?? session;
    setSurface(srf);
    setContent(cnt);
    if (sess) setSession(sess);
    setVariant(0);
    setImages([]);
    setQ1No(false); setQ2No(false);
    setChainReady(false);
    setResultMsg(`⚡ ${SURFACE_LABELS[srf].label} · ${CONTENT_LABELS[cnt].label} — building…`);
    buildCaption(srf, cnt, 0, s);
    // Auto-build the images so the preset lands ready to publish/share.
    if (imagePlan(srf, cnt, s).kind !== 'none') buildPostKitRef.current?.(srf, cnt, s);
  }, [session, buildCaption]);

  // Deep-link preset autorun (SOCIAL-11): /admin?view=publish&preset=free_slate
  // &session=midday lands here with the preset already parsed by admin.tsx.
  // Runs once, only after app_config URLs are loaded (captions embed them).
  const autorunDone = useRef(false);
  useEffect(() => {
    if (!configLoaded || !initialPreset || autorunDone.current) return;
    autorunDone.current = true;
    onPresetConsumed?.();
    const p = QUICK_PRESETS.find(q => q.key === initialPreset.preset);
    if (!p) {
      setResultMsg(`❌ Unknown preset "${initialPreset.preset}" — valid: ${QUICK_PRESETS.map(q => q.key).join(', ')}.`);
      return;
    }
    const sess = (SESSIONS as string[]).includes(initialPreset.session ?? '')
      ? initialPreset.session as SocialSession : undefined;
    applyPreset(p.srf, p.cnt, p.useSession ? (sess ?? session) : undefined);
  }, [configLoaded, initialPreset, onPresetConsumed, applyPreset, session]);

  // ── AI generation ──
  const aiCaption = useCallback(async () => {
    if (!surface || !content) return;
    setAiBusy('caption');
    setResultMsg(null);
    try {
      const d = captionDataRef.current;
      const ctx = d ? `date ${d.dateLabel}; verified ${d.verifiedCount ?? '-'} of ${d.totalSignals ?? '-'} signals across ${d.jurisdictionCount ?? '-'} jurisdictions; 30d verified ${d.verified30d ?? '-'}; session ${d.session ?? '-'}; allDay=${d.allDay ? 'yes (NO Pro pitch)' : 'no'}; free group ${d.freeGroupUrl ?? '-'}; pro ${d.proUrl ?? '-'} at ${d.proPrice ?? '-'}` : '';
      const r = await aiContent.generateCaption({
        surface, content, context: ctx,
        priorCaptions: history.slice(0, 5).map(h => String(h.caption ?? '')),
      });
      setCaption(r.caption);
      setResultMsg(`✨ AI caption generated — ${r.rationale}`);
    } catch (e: any) {
      setResultMsg(`❌ AI caption failed: ${String(e?.message ?? e)}`);
    } finally {
      setAiBusy(null);
    }
  }, [surface, content, history]);

  const aiBrandImage = useCallback(async () => {
    if (!surface) return;
    setAiBusy('image');
    setResultMsg(null);
    try {
      const r = await aiContent.generateBrandImage({
        theme: aiTheme || 'daily intelligence brand graphic',
        surface,
        aspectRatio: '9:16',
        size: '1K',
      });
      const filename = `hm-ai-${surface}-${getTodayET()}.png`;
      // Native: persist the base64 payload to a cache file immediately so a
      // multi-MB string never lives in React state (OOM guard — the captures
      // are file URIs too). Web keeps the data URL. If the persist fails for
      // any reason, KEEP the data URL — a generated (and billed) image must
      // never be dropped by a bookkeeping step.
      let stored = r.imageDataUrl;
      if (Platform.OS !== 'web') {
        try { stored = await persistDataUrlToFile(r.imageDataUrl, filename); }
        catch (persistErr) { console.warn('[publish] AI image persist failed, keeping in memory:', String(persistErr)); }
      }
      // RULE: the AI brand image is the COVER — always position 0. Replace any
      // prior AI cover so there's never more than one, and it leads the set
      // (Facebook uses the first image as the post cover / first slide).
      setImages(prev => [{ label: 'AI Brand Image', filename, dataUrl: stored }, ...prev.filter(i => !i.label.startsWith('AI'))]);
      setResultMsg(`✨ Brand image generated → set as COVER (rendered text: ${r.textStrings.join(' · ') || 'none'}). Review it, then answer the Two-Question filter before any page publish.`);
    } catch (e: any) {
      setResultMsg(e?.code === 'composed_prompt_unsafe'
        ? `⛔ AI refused its own prompt: ${String(e?.detail ?? '')} — adjust the theme.`
        : `❌ AI image failed: ${String(e?.message ?? e)}`);
    } finally {
      setAiBusy(null);
    }
  }, [surface, aiTheme]);

  // ── image generation (capture pipeline) ──
  // srf/sess are explicit so presets can auto-build without racing React state.
  const generateBriefImage = useCallback(async (briefVariant: 'public' | 'group', srf: Surface): Promise<ImageItem> => {
    if (!captureAvailable()) throw new Error('Image capture is unavailable in this runtime.');
    setImgProgress('Assembling brief data…');
    const data = await buildSocialBrief();
    setBriefData(data);
    // §6: Pro footer only on the FREE variant; PRO surface gets no commercial framing.
    const groupTier = briefVariant === 'group' ? (srf === 'pro' ? 'pro' as const : 'free' as const) : undefined;
    // MKT-82 1.5: the brief does not render if it fails the lint.
    const lint = lintBrief(buildBriefModel(data, briefVariant, groupTier));
    if (!lint.ok) throw new Error(`Brief refused — ${formatBriefLint(lint)}`);
    briefFitRef.current = null;
    setBriefRender({ variant: briefVariant, groupTier });
    setImgProgress('Rendering brief card…');
    await raf(); await waitFonts(); await raf();
    for (let i = 0; i < 30 && !briefFitRef.current; i++) await raf();
    const fit = briefFitRef.current as BriefFit | null;
    if (!fit) { setBriefRender(null); throw new Error('Brief refused — layout fit was never reported'); }
    if (!fit.ok) { setBriefRender(null); throw new Error(`Brief refused — layout defect: content does not fit (${Math.round(fit.contentH)} > ${Math.round(fit.bandH)} pt) — never shrink`); }
    const node = getStageNode(briefRef as any);
    if (!node) throw new Error('Brief capture stage not mounted');
    const dataUrl = await captureNodeToPngNatural(node, 2);
    setBriefRender(null);
    return { label: `Brief (${briefVariant})`, filename: `hm-brief-${briefVariant}-${srf}-${getTodayET()}.png`, dataUrl };
  }, []);

  const generateSlateImages = useCallback(async (includePicks: boolean, srf: Surface, sess: SocialSession): Promise<ImageItem[]> => {
    if (!captureAvailable()) throw new Error('Image capture is unavailable in this runtime.');
    const redact = surfaceRedacts(srf, sess);
    setStageRedact(redact);
    // Free-group redacted session drops upsell PRO; public/cross keep JOIN FREE.
    setStageBannerVariant(srf === 'free' ? 'pro_upsell' : 'public');
    setStageTier(SURFACE_TIER[srf]);
    setStageSession(sess);
    setImgProgress(`Loading ${sess} slate…`);
    const { picks, slateDate } = await loadSlatePicks(sess);
    setStageSlateDate(slateDate);
    const exportType = redact ? 'public' : 'pro';
    const items: ImageItem[] = [];

    setStagePicks(picks);
    setStagePick(null);
    setStageMode('slate');
    setImgProgress(`Capturing slate (1/${includePicks ? picks.length + 1 : 1})…`);
    await raf(); await waitFonts();
    const slateNode = getStageNode(stageRef as any);
    if (!slateNode) throw new Error('Capture stage not mounted');
    const slateFn = buildFilename({ type: exportType, session: sess, date: slateDate, name: 'slate' });
    items.push({ label: 'Slate', filename: slateFn, dataUrl: await captureNodeToPng(slateNode, slateFn) });

    if (includePicks) {
      for (let i = 0; i < picks.length; i++) {
        const p = picks[i];
        setStagePicks(null);
        setStagePick(p);
        const ps = await fetchPairScores(p.bestOrder ?? p.combo ?? '000', sess);
        setStagePairScores(ps);
        setStageMode('pick');
        setImgProgress(`Capturing signal card #${i + 1} (${i + 2}/${picks.length + 1})…`);
        await raf(); await waitFonts();
        const node = getStageNode(stageRef as any);
        if (!node) throw new Error('Capture stage not mounted');
        const fn = buildFilename({ type: exportType, session: sess, date: slateDate, name: `pick-${i + 1}` });
        items.push({ label: `Signal #${i + 1}`, filename: fn, dataUrl: await captureNodeToPng(node, fn) });
      }
    }
    setStagePicks(null); setStagePick(null); setStagePairScores(null);
    return items;
  }, []);

  const buildPostKit = useCallback(async (srfArg?: Surface, cntArg?: ContentKind, sessArg?: SocialSession) => {
    const srf = srfArg ?? surface;
    const cnt = cntArg ?? content;
    const sess = sessArg ?? session;
    if (!srf || !cnt) return;
    const pl = imagePlan(srf, cnt, sess);
    if (pl.kind === 'none') return;
    // Preserve any AI cover image at the front (RULE: AI image is the cover).
    const preservedAI = images.filter(i => i.label.startsWith('AI'));
    setBusy(true);
    setResultMsg(null);
    try {
      const out: ImageItem[] = [];
      if (pl.kind === 'brief') {
        out.push(await generateBriefImage(srf === 'public' ? 'public' : 'group', srf));
      } else if (pl.kind === 'redacted_slate') {
        out.push(...await generateSlateImages(false, srf, sess));
      } else if (pl.kind === 'kit') {
        out.push(...await generateSlateImages(true, srf, sess));
        // SOCIAL-13: the group brief carries full digits — exclude it from
        // redacted free Midday/Evening kits (it would defeat the redaction).
        if (!surfaceRedacts(srf, sess)) out.push(await generateBriefImage('group', srf));
      }
      const final = [...preservedAI, ...out];
      setImages(final);
      setResultMsg(final.length ? `🖼️ ${final.length} image${final.length === 1 ? '' : 's'} ready${preservedAI.length ? ' (AI cover kept first)' : ''}.` : 'No images for this combination.');
    } catch (e) {
      setResultMsg(`❌ Image generation failed: ${String(e instanceof Error ? e.message : e)}`);
    } finally {
      setImgProgress(null);
      setBusy(false);
    }
  }, [surface, content, session, images, generateBriefImage, generateSlateImages]);
  buildPostKitRef.current = buildPostKit;

  // ── PUBLIC lane (API) ──
  const publishToPage = useCallback(async (scheduledFor?: string, withImage?: ImageItem) => {
    if (!content || !caption.trim()) { setResultMsg('❌ Nothing to publish — pick content and a caption first.'); return; }
    if (!lint.ok) { setResultMsg('❌ Caption blocked — fix the ⛔ violations above (they protect the page recommendation).'); return; }
    if (withImage && (!q1No || !q2No)) { setResultMsg('❌ Answer both Two-Question checkboxes (must be NO) before publishing an image.'); return; }

    const what = withImage ? `${withImage.label} + caption` : 'text-only post';
    const ok = await confirmAsync(
      `${scheduledFor ? 'Schedule' : 'Publish'} ${what}${scheduledFor ? ' for tomorrow 8:15 AM ET' : ' NOW'}?`,
      'Via the Page API. The publish log records it.',
    );
    if (!ok) return;

    setBusy(true);
    setResultMsg('⏳ Publishing to the page…');
    try {
      const r = withImage
        ? await fbPublish.publishPagePhoto({
            caption, kind: content, scheduledFor,
            // Native items are file:// URIs — the page API needs base64.
            imageDataUrl: await toDataUrl(withImage.dataUrl),
            twoQAck: { q1: false, q2: false },
            imageMeta: { filename: withImage.filename, source: `PublishView.${content}.${withImage.label}` },
          })
        : await fbPublish.publishPageText({ message: caption, kind: content, scheduledFor });
      setResultMsg(scheduledFor ? `🕗 Scheduled — post ID ${r.postId}` : `✅ Published — post ID ${r.postId}`);
      loadHistory();
    } catch (e: any) {
      if (e?.code === 'tier1_lint_failed') setResultMsg(`❌ Server lint refused: ${(e.violations ?? []).join(', ')}`);
      else setResultMsg(`❌ ${String(e?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  }, [content, caption, lint.ok, q1No, q2No, loadHistory]);

  const cancelScheduled = useCallback(async (p: any) => {
    const ok = await confirmAsync(
      'Cancel this scheduled post?',
      `"${String(p.caption).slice(0, 60)}…" will be removed from the page queue before it publishes.`,
    );
    if (!ok) return;
    setBusy(true);
    setResultMsg('⏳ Cancelling scheduled post…');
    try {
      await fbPublish.cancelScheduled({ fbPostId: String(p.fb_post_id), rowId: String(p.id) });
      setResultMsg('🗑️ Scheduled post cancelled — it will not publish.');
      loadHistory();
    } catch (e: any) {
      if (e?.code === 'already_published') {
        setResultMsg('ℹ️ Too late — that post already went live on the page. Nothing was deleted; the log row is now marked published.');
        loadHistory();
      } else if (e?.code === 'graph_check_failed' || e?.code === 'graph_delete_failed') {
        setResultMsg('❌ Facebook refused the cancel — check the page, then refresh the log.');
      } else setResultMsg(`❌ ${String(e?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  }, [loadHistory]);

  // Camera-roll save order (native): iOS Photos and Facebook's attach picker
  // list NEWEST first, so saving in array order buried the AI cover at the
  // end of the batch. Saving in REVERSE means the AI cover (array pos 0)
  // saves last → newest → first in the picker, and the rest follow in true
  // post order (slate, signal cards, brief). Web keeps array order — there
  // the files are handed over directly and order = attachment order.
  const photosSaveOrder = useCallback((imgs: ImageItem[]): ImageItem[] => (
    Platform.OS === 'web' ? imgs : [...imgs].reverse()
  ), []);

  // ── GROUP lanes (assisted) ──
  // SOCIAL-10: group/cross lanes hard-gate on lint like the page lane does —
  // a blocked caption must not leave the app via copy, share, or prep.
  const lintBlocked = useCallback((): boolean => {
    if (lint.ok) return false;
    setResultMsg('❌ Caption blocked — fix the ⛔ violations above before it leaves the app (they protect every surface, not just the page).');
    return true;
  }, [lint.ok]);

  const copyCaption = useCallback(async () => {
    if (lintBlocked()) return;
    await Clipboard.setStringAsync(caption);
    setResultMsg('📋 Caption copied — paste it inside Facebook.');
  }, [caption, lintBlocked]);

  // Default the destination to the configured group for the chosen surface.
  // Free → free group; Pro → pro group; Cross → blank (operator pastes the
  // external group they're cross-posting into). Operator can override any.
  useEffect(() => {
    if (!surface || surface === 'public') return;
    if (surface === 'free') setDestUrl(urls.free ?? '');
    else if (surface === 'pro') setDestUrl(urls.proGroup ?? urls.pro ?? urls.free ?? '');
    else if (surface === 'cross') setDestUrl('');
  }, [surface, urls]);

  const openFacebook = useCallback(() => {
    const url = destUrl?.trim() || (surface === 'pro' ? (urls.proGroup ?? urls.pro) : urls.free) || 'https://www.facebook.com/groups/';
    openInNewTab(url);
    setResultMsg('↗ Facebook opened in a new tab — attach the saved image(s) and paste the caption.');
  }, [destUrl, surface, urls]);

  const logHandoff = useCallback(async () => {
    if (!surface || !content) return;
    try {
      const r = await fbPublish.logAssist({
        caption, tier, kind: content,
        targetName: surface === 'cross' ? targetName : surface === 'pro' ? 'pro group' : 'free group',
        imageMeta: images.length > 0 ? { files: images.map(i => i.filename), count: images.length } : null,
      });
      if (r.duplicateToday) setResultMsg(`⚠️ Logged — but this exact caption was already used today (${r.duplicates.map(d => d.target_name).join(', ')}). Vary it before posting elsewhere.`);
      loadHistory();
      return r;
    } catch (e: any) {
      setResultMsg(`❌ Log failed: ${String(e?.message ?? e)}`);
    }
  }, [surface, content, caption, tier, targetName, images, loadHistory]);

  const markHandedOff = useCallback(async () => {
    setBusy(true);
    const r = await logHandoff();
    if (r && !r.duplicateToday) setResultMsg('✅ Handoff logged.');
    setBusy(false);
  }, [logHandoff]);

  // ── ONE-TAP (mobile): hand caption + all images to the Facebook app ──
  // Meta has no Groups publish API and prohibits prefilled captions, so this is
  // the closest compliant path: caption → clipboard, then the OS share sheet
  // hands ALL images to the FB app in one gesture. Operator picks the group and
  // pastes. Auto-logs on success.
  // Cross-posts carry images into groups we don't control — the v2 brief
  // mandates the same Two-Question NO/NO ack as page photo posts.
  const crossTwoQBlocked = useCallback((): boolean => {
    if (surface === 'cross' && images.length > 0 && (!q1No || !q2No)) {
      setResultMsg('❌ Answer both Two-Question checkboxes (must be NO) before cross-posting images.');
      return true;
    }
    return false;
  }, [surface, images.length, q1No, q2No]);

  const shareAllToFacebook = useCallback(async () => {
    if (lintBlocked() || crossTwoQBlocked()) return;
    if (images.length === 0) { setResultMsg('❌ Build the images first.'); return; }
    setBusy(true);
    try {
      await Clipboard.setStringAsync(caption);
      await shareDataUrlsToApps(images.map(i => ({ dataUrl: i.dataUrl, filename: i.filename })), 'HitMaster ZK6');
      await logHandoff();
      if (surface === 'free' && content && CONTENT_SURFACES[content].includes('pro')) setChainReady(true);
      setResultMsg('📋 Caption copied + images handed to Facebook. Pick your group, paste the caption, post.');
    } catch (e: any) {
      if (e?.name === 'AbortError') setResultMsg('Share cancelled.');
      else setResultMsg(`❌ ${String(e?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  }, [images, caption, logHandoff, lintBlocked, crossTwoQBlocked, surface, content]);

  // ── ONE-CLICK (desktop): copy caption + download all images + open group ──
  // Desktop browsers can't share files into the FB web composer (cross-origin),
  // so this collapses the manual prep into a single click; the operator then
  // drags the downloaded images into the composer and pastes.
  const prepAndOpen = useCallback(async () => {
    if (lintBlocked() || crossTwoQBlocked()) return;
    setBusy(true);
    try {
      await Clipboard.setStringAsync(caption);
      if (images.length > 0) await downloadAllSequential(photosSaveOrder(images).map(i => ({ dataUrl: i.dataUrl, filename: i.filename })));
      const url = destUrl?.trim() || (surface === 'pro' ? (urls.proGroup ?? urls.pro) : urls.free) || 'https://www.facebook.com/groups/';
      openInNewTab(url);
      await logHandoff();
      if (surface === 'free' && content && CONTENT_SURFACES[content].includes('pro')) setChainReady(true);
      setResultMsg(Platform.OS === 'web'
        ? `🚀 Caption copied · ${images.length} image${images.length === 1 ? '' : 's'} downloading · group opened. Drag the images in, paste, post.`
        : `🚀 Caption copied · ${images.length} image${images.length === 1 ? '' : 's'} saved to Photos · group opened. Attach from your camera roll, paste, post.`);
    } catch (e: any) {
      setResultMsg(`❌ ${String(e?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  }, [caption, images, destUrl, surface, urls, logHandoff, lintBlocked, crossTwoQBlocked, content, photosSaveOrder]);

  // ── SOCIAL-12: one-tap Pro-group chain after a free-group handoff ──
  // Regenerates ONLY what differs by tier: the caption (pro template, no
  // pricing) and the brief card (its footer is tier-specific). Slate + signal
  // card images are identical across group tiers and are reused as captured.
  const chainToPro = useCallback(async () => {
    if (!content || !CONTENT_SURFACES[content].includes('pro')) return;
    setBusy(true);
    setResultMsg('⏳ Re-targeting the kit at the Pro group…');
    try {
      const { text } = await composeCaption('pro', content, 0, session);
      const proLint = lintCaption(text, SURFACE_TIER.pro, { webApp: FB_SITE_LINK_LIVE });
      setSurface('pro');
      setCaption(text);
      setQ1No(false); setQ2No(false);
      if (!proLint.ok) {
        setResultMsg('❌ Pro caption blocked by lint — fix the ⛔ violations above, then use the normal share button.');
        return;
      }
      const kept = images.filter(i => !i.label.startsWith('Brief'));
      const proImages = images.length !== kept.length
        ? [...kept, await generateBriefImage('group', 'pro')]
        : kept;
      setImages(proImages);
      await Clipboard.setStringAsync(text);
      if (canShareAll) {
        await shareDataUrlsToApps(proImages.map(i => ({ dataUrl: i.dataUrl, filename: i.filename })), 'HitMaster ZK6');
      } else {
        if (proImages.length > 0) await downloadAllSequential(photosSaveOrder(proImages).map(i => ({ dataUrl: i.dataUrl, filename: i.filename })));
        openInNewTab(urls.proGroup || urls.pro || urls.free || 'https://www.facebook.com/groups/');
      }
      const r = await fbPublish.logAssist({
        caption: text, tier: SURFACE_TIER.pro, kind: content, targetName: 'pro group',
        imageMeta: proImages.length > 0 ? { files: proImages.map(i => i.filename), count: proImages.length, chained_from: 'free' } : null,
      });
      loadHistory();
      setChainReady(false);
      setResultMsg(r.duplicateToday
        ? `⚠️ Shared + logged — but this exact caption was already used today (${r.duplicates.map(d => d.target_name).join(', ')}).`
        : canShareAll
          ? '💎 Pro caption copied + kit handed to Facebook — pick the Pro group, paste, post.'
          : Platform.OS === 'web'
            ? `💎 Pro caption copied · ${proImages.length} image${proImages.length === 1 ? '' : 's'} downloading · Pro group opened. Drag in, paste, post.`
            : `💎 Pro caption copied · ${proImages.length} image${proImages.length === 1 ? '' : 's'} saved to Photos · Pro group opened. Attach from camera roll, paste, post.`);
    } catch (e: any) {
      if (e?.name === 'AbortError') setResultMsg('Share cancelled — the rebuilt Pro kit is still loaded; use the share button to retry.');
      else setResultMsg(`❌ Pro chain failed: ${String(e?.message ?? e)}`);
    } finally {
      setImgProgress(null);
      setBusy(false);
    }
  }, [content, session, images, composeCaption, generateBriefImage, urls, canShareAll, loadHistory, photosSaveOrder]);

  const publishableImage = images.length > 0 ? images[0] : undefined;

  // ── Step indicator (T2.5) — visual only, derived from selection state ──
  const stepsDone = [
    !!surface,
    !!content,
    caption.trim().length > 0,
    images.length > 0,
    !!resultMsg && PUB_DONE_RE.test(resultMsg),
  ];
  const activeStep = stepsDone.indexOf(false); // -1 = every step satisfied

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }}>
      {/* Step indicator — mirrors ImportWizardView's stepper; no flow gating */}
      <View style={{ marginBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            {PUB_STEPS.map((s, i) => {
              const done = stepsDone[i];
              const active = i === activeStep;
              return (
                <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: done ? colors.success : active ? colors.primary : colors.surfaceLight, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: done ? colors.success : active ? colors.primary : colors.border }}>
                    <Text style={{ fontSize: 9, fontWeight: '700', color: done || active ? '#fff' : colors.textTertiary }}>{done ? '✓' : i + 1}</Text>
                  </View>
                  <Text style={{ fontSize: 10, color: active ? colors.primary : done ? colors.success : colors.textTertiary, fontWeight: active ? '700' : '400' }}>{s}</Text>
                  {i < PUB_STEPS.length - 1 && <View style={{ width: 16, height: 2, backgroundColor: done ? colors.success : colors.border }} />}
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* Connection */}
      <SectionTitle>CONNECTIONS</SectionTitle>
      <Card style={{ padding: 12, marginBottom: 14 }}>
        {statusLoading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 12 }}>{pageStatus?.tokenValid ? '🟢' : '🟡'}</Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text, flex: 1 }}>
                {pageStatus?.tokenValid ? `${pageStatus.page?.name ?? 'Page'} connected` : 'Page not connected (docs/facebook_publishing_setup.md)'}
              </Text>
              {pageStatus?.page?.followers_count != null && <Pill label={`${pageStatus.page.followers_count} followers`} color={colors.primary} />}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 12 }}>{aiAvailable?.claude && aiAvailable?.gemini ? '🟢' : aiAvailable?.claude || aiAvailable?.gemini ? '🟡' : '⚪'}</Text>
              <Text style={{ fontSize: 11, color: colors.textSecondary, flex: 1 }}>
                AI: Claude {aiAvailable?.claude ? '✓' : '—'} · Gemini {aiAvailable?.gemini ? '✓' : '—'}
                {!aiAvailable?.claude || !aiAvailable?.gemini ? ' (set ANTHROPIC_API_KEY / GEMINI_API_KEY secrets)' : ''}
              </Text>
            </View>
          </View>
        )}
      </Card>

      {/* QUICK POST — one-tap daily presets */}
      <SectionTitle>⚡ QUICK POST</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {QUICK_PRESETS.map(p => (
          <TouchableOpacity
            key={p.key}
            style={{ flexGrow: 1, minWidth: '47%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.primary + '55', backgroundColor: colors.primaryLight }}
            onPress={() => applyPreset(p.srf, p.cnt, p.useSession ? session : undefined)}
            activeOpacity={0.8}
          >
            <Text style={{ fontSize: 15 }}>{p.icon}</Text>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary, flex: 1 }}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={{ fontSize: 9, color: colors.textTertiary, marginBottom: 16, marginTop: -8 }}>
        A preset sets the surface + content and generates the caption. Then: Build Images → Publish/Share. Slate presets use the {SESSION_UI[session]} session (change it in step 2).
      </Text>

      {/* STEP 1 — WHERE */}
      <SectionTitle>1 · SURFACE — WHERE IS THIS GOING?</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {SURFACES.map(s => {
          const info = SURFACE_LABELS[s];
          const on = surface === s;
          return (
            <TouchableOpacity key={s} style={{ width: '48%' }} onPress={() => selectSurface(s)} activeOpacity={0.8}>
              <Card style={{ padding: 12, borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <Text style={{ fontSize: 16 }}>{info.icon}</Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text, flex: 1 }}>{info.label}</Text>
                  <Pill label={info.lane === 'api' ? 'API' : 'ASSIST'} color={info.lane === 'api' ? colors.success : colors.gold} />
                </View>
                <Text style={{ fontSize: 9, color: colors.textSecondary, lineHeight: 13 }}>{info.desc}</Text>
              </Card>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* STEP 2 — WHAT */}
      {surface && (
        <>
          <SectionTitle>2 · CONTENT — WHAT ARE YOU POSTING?</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {validContents.map(c => {
              const info = CONTENT_LABELS[c];
              const on = content === c;
              return (
                <TouchableOpacity key={c} style={{ width: '48%' }} onPress={() => selectContent(c)} activeOpacity={0.8}>
                  <Card style={{ padding: 12, borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors.border }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text, marginBottom: 4 }}>{info.label}</Text>
                    <Text style={{ fontSize: 9, color: colors.textSecondary, lineHeight: 13 }}>{info.desc}</Text>
                  </Card>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}

      {surface && content && (
        <>
          {/* session picker for slate drops */}
          {needsSession && (
            <>
              <SectionTitle>SESSION</SectionTitle>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                {SESSIONS.map(s => (
                  <TouchableOpacity key={s} style={[st.optBtn, session === s && st.optBtnOn]} onPress={() => selectSession(s)}>
                    <Text style={[st.optBtnText, session === s && st.optBtnTextOn]}>{SESSION_UI[s]}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {surface === 'free' && session === 'allday' && (
                <Card style={{ padding: 8, marginBottom: 10, backgroundColor: colors.tealLight }}>
                  <Text style={{ fontSize: 10, color: colors.teal, fontWeight: '700' }}>All-Day free-group drop = pure value — Pro pitch automatically omitted (§6).</Text>
                </Card>
              )}
            </>
          )}

          {/* CAPTION */}
          <SectionTitle>{`3 · CAPTION — TIER ${tier} ${tier === 1 || tier === 3 ? '(STRICT)' : tier === 4 ? '(NO PRICING)' : '(OPTED-IN)'}`}</SectionTitle>
          {dataLoading ? (
            <Card style={{ padding: 16, alignItems: 'center', marginBottom: 10 }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={{ fontSize: 10, color: colors.textTertiary, marginTop: 6 }}>Assembling verified data…</Text>
            </Card>
          ) : (
            <>
              {dataNote && (
                <Card style={{ padding: 10, marginBottom: 8, backgroundColor: colors.goldLight, borderColor: colors.gold + '44' }}>
                  <Text style={{ fontSize: 11, color: colors.gold, fontWeight: '700' }}>{dataNote}</Text>
                </Card>
              )}
              <TextInput
                style={[st.csvInput, { minHeight: 150, fontSize: 13, lineHeight: 19 }]}
                value={caption}
                onChangeText={setCaption}
                placeholder={content === 'custom' ? 'Write your caption — the lint below enforces the surface rules.' : undefined}
                placeholderTextColor={colors.textTertiary}
                multiline
                textAlignVertical="top"
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {content !== 'custom' && (
                  <TouchableOpacity style={st.btnGhost} onPress={nextVariant}>
                    <Text style={st.btnGhostText}>↻ Variation {variant + 1}</Text>
                  </TouchableOpacity>
                )}
                {aiAvailable?.claude && (
                  <TouchableOpacity style={[st.btnGhost, { opacity: aiBusy ? 0.5 : 1 }]} disabled={!!aiBusy} onPress={aiCaption}>
                    <Text style={st.btnGhostText}>{aiBusy === 'caption' ? '⏳ AI…' : '✨ AI Caption'}</Text>
                  </TouchableOpacity>
                )}
                <Pill label={`${lint.length} chars`} color={lint.length > 600 ? colors.orange : colors.textTertiary} />
                <Pill label={lint.ok ? '✓ lint clean' : `${lint.violations.filter(v => v.blocking).length} blocking`} color={lint.ok ? colors.success : colors.error} />
              </View>
              {lint.violations.length > 0 && (
                <Card style={{ padding: 10, marginTop: 8, backgroundColor: colors.errorLight, borderColor: colors.error + '33' }}>
                  {lint.violations.map((v, i) => (
                    <Text key={i} style={{ fontSize: 10, color: v.blocking ? colors.error : colors.orange, lineHeight: 15 }}>
                      {v.blocking ? '⛔' : '⚠️'} “{v.term}” ({v.rule}){v.suggestion ? ` → ${v.suggestion}` : ''}
                    </Text>
                  ))}
                </Card>
              )}
            </>
          )}

          {/* IMAGES */}
          <SectionTitle>4 · IMAGES</SectionTitle>
          <Card style={{ padding: 12, marginBottom: 10 }}>
            {plan && <Text style={{ fontSize: 10, color: colors.textSecondary, lineHeight: 15, marginBottom: 10 }}>{plan.label}</Text>}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {plan?.kind !== 'none' && (
                <TouchableOpacity style={[st.btnPrimary, { flex: 1, opacity: busy ? 0.5 : 1 }]} disabled={busy} onPress={() => buildPostKit()}>
                  <Text style={st.btnPrimaryText}>{imgProgress ? `⏳ ${imgProgress}` : '🧰 Build Images'}</Text>
                </TouchableOpacity>
              )}
              {aiAvailable?.gemini && (
                <TouchableOpacity style={[st.btnGhost, { opacity: aiBusy ? 0.5 : 1 }]} disabled={!!aiBusy} onPress={aiBrandImage}>
                  <Text style={st.btnGhostText}>{aiBusy === 'image' ? '⏳ Gemini…' : '✨ AI Brand Image ($0.13)'}</Text>
                </TouchableOpacity>
              )}
            </View>
            {aiAvailable?.gemini && (
              <TextInput
                style={[st.csvInput, { minHeight: 38, marginTop: 8, fontSize: 11 }]}
                value={aiTheme}
                onChangeText={setAiTheme}
                placeholder="AI image theme (e.g. 'vault opening, intelligence descending, launch countdown')"
                placeholderTextColor={colors.textTertiary}
              />
            )}

            {images.length > 0 && (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {images.map(img => (
                      <View key={img.filename} style={{ width: 130 }}>
                        <ExpoImage source={{ uri: img.dataUrl }} style={{ width: 130, height: img.label.startsWith('Brief') ? 130 : 231, borderRadius: 8, backgroundColor: '#000' }} contentFit="contain" />
                        <Text style={{ fontSize: 9, fontWeight: '700', color: colors.text, marginTop: 4 }} numberOfLines={1}>{img.label}</Text>
                        <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
                          <TouchableOpacity style={[st.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]} onPress={() => downloadDataUrl(img.dataUrl, img.filename)}>
                            <Text style={[st.btnGhostText, { fontSize: 9 }]}>⬇ Save</Text>
                          </TouchableOpacity>
                          {canShare && (
                            <TouchableOpacity style={[st.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]} onPress={() => shareDataUrlToPhotos(img.dataUrl, img.filename).catch((e: any) => { if (e?.name !== 'AbortError') setResultMsg(`❌ Save to Photos failed: ${String(e?.message ?? e)}`); })}>
                              <Text style={[st.btnGhostText, { fontSize: 9 }]}>📤 Photos</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                </ScrollView>
                {images.length > 1 && (
                  <TouchableOpacity style={[st.btnGhost, { marginTop: 10 }]} onPress={() => downloadAllSequential(photosSaveOrder(images).map(i => ({ dataUrl: i.dataUrl, filename: i.filename })))}>
                    <Text style={st.btnGhostText}>⬇ Download All ({images.length})</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </Card>

          {/* PUBLISH */}
          <SectionTitle>{isApiLane ? '5 · PUBLISH — PUBLIC PAGE (API)' : `5 · ASSISTED POST — ${SURFACE_LABELS[surface].label.toUpperCase()}`}</SectionTitle>
          {isApiLane ? (
            <Card style={{ padding: 12, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TouchableOpacity
                  style={[st.btnPrimary, { flex: 1, opacity: busy || !lint.ok || !pageStatus?.tokenValid ? 0.5 : 1 }]}
                  disabled={busy || !lint.ok || !pageStatus?.tokenValid}
                  onPress={() => publishToPage()}
                >
                  <Text style={st.btnPrimaryText}>{busy ? '⏳ Working…' : '⚡ Publish Text Now'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[st.btnGhost, { opacity: busy || !lint.ok || !pageStatus?.tokenValid ? 0.5 : 1 }]}
                  disabled={busy || !lint.ok || !pageStatus?.tokenValid}
                  onPress={() => publishToPage(tomorrowMorningEtIso())}
                >
                  <Text style={st.btnGhostText}>🕗 8:15a</Text>
                </TouchableOpacity>
              </View>

              {publishableImage && (
                <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: colors.textTertiary, letterSpacing: 1, marginBottom: 6 }}>
                    TWO-QUESTION FILTER — MANDATORY FOR PAGE IMAGES ({publishableImage.label})
                  </Text>
                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }} onPress={() => setQ1No(v => !v)}>
                    <Text style={{ fontSize: 14 }}>{q1No ? '☑️' : '⬜'}</Text>
                    <Text style={{ fontSize: 10, color: colors.text, flex: 1 }}>Q1 — NO 3-digit numbers are visible in the image (mosaic redaction counts as NO)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }} onPress={() => setQ2No(v => !v)}>
                    <Text style={{ fontSize: 14 }}>{q2No ? '☑️' : '⬜'}</Text>
                    <Text style={{ fontSize: 10, color: colors.text, flex: 1 }}>Q2 — NO forbidden vocabulary is rendered in the image</Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[st.btnPrimary, { flex: 1, opacity: busy || !lint.ok || !pageStatus?.tokenValid || !q1No || !q2No ? 0.5 : 1 }]}
                      disabled={busy || !lint.ok || !pageStatus?.tokenValid || !q1No || !q2No}
                      onPress={() => publishToPage(undefined, publishableImage)}
                    >
                      <Text style={st.btnPrimaryText}>🖼️ Publish Image + Caption</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[st.btnGhost, { opacity: busy || !lint.ok || !pageStatus?.tokenValid || !q1No || !q2No ? 0.5 : 1 }]}
                      disabled={busy || !lint.ok || !pageStatus?.tokenValid || !q1No || !q2No}
                      onPress={() => publishToPage(tomorrowMorningEtIso(), publishableImage)}
                    >
                      <Text style={st.btnGhostText}>🕗 8:15a</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </Card>
          ) : (
            <Card style={{ padding: 12, marginBottom: 10 }}>
              <Text style={{ fontSize: 10, color: colors.textSecondary, lineHeight: 15, marginBottom: 10 }}>
                Groups have no publish API (Meta removed it 4/2024). Build the images above, copy the caption, open the destination, attach + paste, then log it. Clipboard-paste is the sanctioned pattern — Meta prohibits prefilled captions.
              </Text>

              {/* Posting destination — choose/confirm the path */}
              <Text style={st.fieldLabel}>
                {surface === 'cross' ? 'POSTING DESTINATION — paste the target group URL' : `POSTING DESTINATION — ${SURFACE_LABELS[surface].label}`}
              </Text>
              <TextInput
                style={[st.csvInput, { minHeight: 40, marginBottom: 6, fontSize: 11 }]}
                value={destUrl}
                onChangeText={setDestUrl}
                placeholder={surface === 'cross' ? 'https://www.facebook.com/groups/…' : '(configure via app_config.social_*_url, or paste here)'}
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="none"
              />
              {!destUrl.trim() && surface !== 'cross' && (
                <Text style={{ fontSize: 9, color: colors.orange, marginBottom: 8 }}>
                  ⚠️ No {surface} group URL configured — paste one above, or set app_config.{surface === 'pro' ? 'social_pro_url' : 'social_free_group_url'}.
                </Text>
              )}
              {surface === 'cross' && (
                <>
                  <Text style={st.fieldLabel}>DESTINATION GROUP NAME (for the log)</Text>
                  <TextInput style={[st.csvInput, { minHeight: 40, marginBottom: 10 }]} value={targetName} onChangeText={setTargetName} placeholderTextColor={colors.textTertiary} />
                </>
              )}

              {/* Two-Question filter — the v2 brief mandates it for cross-posts
                  with images, same as page photo posts (SOCIAL-10 residual). */}
              {surface === 'cross' && images.length > 0 && (
                <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginBottom: 10 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: colors.textTertiary, letterSpacing: 1, marginBottom: 6 }}>
                    TWO-QUESTION FILTER — MANDATORY FOR CROSS-POST IMAGES
                  </Text>
                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }} onPress={() => setQ1No(v => !v)}>
                    <Text style={{ fontSize: 14 }}>{q1No ? '☑️' : '⬜'}</Text>
                    <Text style={{ fontSize: 10, color: colors.text, flex: 1 }}>Q1 — NO 3-digit numbers are visible in any image (mosaic redaction counts as NO)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} onPress={() => setQ2No(v => !v)}>
                    <Text style={{ fontSize: 14 }}>{q2No ? '☑️' : '⬜'}</Text>
                    <Text style={{ fontSize: 10, color: colors.text, flex: 1 }}>Q2 — NO forbidden vocabulary is rendered in any image</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* ONE-BUTTON flow — mobile shares everything to the FB app in one
                  tap; desktop copies caption + downloads all + opens the group
                  in one click. Groups have no publish API (Meta, 4/2024), so a
                  human still picks the group + pastes the caption either way. */}
              {canShareAll ? (
                <TouchableOpacity
                  style={[st.btnPrimary, { paddingVertical: 14, opacity: busy || images.length === 0 || !lint.ok || crossTwoQMissing ? 0.5 : 1 }]}
                  disabled={busy || images.length === 0 || !lint.ok || crossTwoQMissing}
                  onPress={shareAllToFacebook}
                >
                  <Text style={[st.btnPrimaryText, { fontSize: 14 }]}>
                    📤 Share All to Facebook {images.length > 0 ? `(${images.length} image${images.length === 1 ? '' : 's'} + caption)` : ''}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[st.btnPrimary, { paddingVertical: 14, opacity: busy || !lint.ok || crossTwoQMissing ? 0.5 : 1 }]}
                  disabled={busy || !lint.ok || crossTwoQMissing}
                  onPress={prepAndOpen}
                >
                  <Text style={[st.btnPrimaryText, { fontSize: 14 }]}>
                    🚀 Prep &amp; Open — copy caption · download {images.length} image{images.length === 1 ? '' : 's'} · open group
                  </Text>
                </TouchableOpacity>
              )}
              <Text style={{ fontSize: 9, color: colors.textTertiary, marginTop: 6, lineHeight: 13 }}>
                {canShareAll
                  ? 'One tap: the caption is copied and all images are handed to the Facebook app — pick your group and paste the caption (Meta blocks prefilled captions).'
                  : Platform.OS === 'web'
                    ? 'One click does the prep. Desktop browsers can\'t inject files into the Facebook composer, so drag the downloaded images in and paste the copied caption. On a phone, this becomes a true one-tap share.'
                    : 'One tap does the prep: caption copied, every image saved to Photos, Facebook opened. Attach the images from your camera roll and paste the caption.'}
              </Text>

              {/* SOCIAL-12: chained Pro re-share — appears once the free-group
                  handoff is done. Reuses the captured kit; only the caption and
                  the tier-specific brief card are rebuilt. */}
              {chainReady && surface === 'free' && (
                <TouchableOpacity
                  style={[st.btnPrimary, { paddingVertical: 14, marginTop: 10, backgroundColor: colors.gold, opacity: busy ? 0.5 : 1 }]}
                  disabled={busy}
                  onPress={chainToPro}
                >
                  <Text style={[st.btnPrimaryText, { fontSize: 14 }]}>💎 Next: Pro Group — 1 tap, kit reused</Text>
                </TouchableOpacity>
              )}

              {/* individual steps (fallback / à la carte) */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <TouchableOpacity style={[st.btnGhost, { flex: 1, minWidth: 100, opacity: lint.ok ? 1 : 0.5 }]} disabled={!lint.ok} onPress={copyCaption}>
                  <Text style={st.btnGhostText}>📋 Copy Caption</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[st.btnGhost, { flex: 1, minWidth: 100, opacity: destUrl.trim() ? 1 : 0.6 }]} disabled={!destUrl.trim()} onPress={openFacebook}>
                  <Text style={st.btnGhostText}>Open {surface === 'cross' ? 'Group' : SURFACE_LABELS[surface].label} ↗</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[st.btnGhost, { flex: 1, minWidth: 100, opacity: busy ? 0.5 : 1 }]} disabled={busy} onPress={markHandedOff}>
                  <Text style={st.btnGhostText}>✓ Mark Posted</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )}

          {resultMsg && (
            <Card style={{ padding: 10, marginBottom: 10, backgroundColor: resultMsg.startsWith('❌') || resultMsg.startsWith('⛔') ? colors.errorLight : colors.successLight }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: resultMsg.startsWith('❌') || resultMsg.startsWith('⛔') ? colors.error : colors.success }}>{resultMsg}</Text>
            </Card>
          )}
        </>
      )}

      {/* History */}
      <SectionTitle>PUBLISH LOG</SectionTitle>
      <Card style={{ padding: 0 }}>
        {history.length === 0 && (
          <View style={{ padding: 14, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: colors.textTertiary }}>No posts logged yet</Text>
          </View>
        )}
        {history.map((p, i) => (
          <View key={p.id} style={{ padding: 10, borderBottomWidth: i < history.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <Pill label={`T${p.tier}`} color={p.tier === 1 ? colors.error : colors.success} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text, flex: 1 }}>{p.kind} · {p.destination}{p.target_name ? ` · ${p.target_name}` : ''}{p.has_image ? ' · 🖼️' : ''}</Text>
              <Pill
                label={p.status}
                color={p.status === 'published' ? colors.success : p.status === 'failed' ? colors.error : p.status === 'scheduled' ? colors.primary : colors.gold}
              />
            </View>
            <Text style={{ fontSize: 9, color: colors.textTertiary }} numberOfLines={1}>
              {timeAgo(p.created_at)}{p.override_used ? ' · ⚠️ lint override' : ''} — {String(p.caption).slice(0, 80)}
            </Text>
            {p.status === 'scheduled' && p.fb_post_id ? (
              <TouchableOpacity
                style={{ alignSelf: 'flex-start', marginTop: 5, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: colors.error, opacity: busy ? 0.5 : 1 }}
                disabled={busy}
                onPress={() => cancelScheduled(p)}
              >
                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.error }}>✕ Cancel scheduled post</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
      </Card>
    </ScrollView>

    {/* hidden capture stages */}
    <PublishStage
      ref={stageRef}
      mode={stageMode}
      picks={stagePicks}
      pick={stagePick}
      pairScores={stagePairScores}
      session={stageSession}
      slateDate={stageSlateDate}
      redact={stageRedact}
      bannerVariant={stageBannerVariant}
      tier={stageTier}
    />
    {briefRender && briefData && (
      /* translate (not extreme offset) keeps the node painted — extreme offsets
         get paint-culled and the capture comes back blank */
      <View style={{ position: 'absolute', top: 0, left: 0, transform: [{ translateX: 5000 }] as any, pointerEvents: 'none' }} collapsable={false}>
        <SocialBriefCard ref={briefRef} data={briefData} variant={briefRender.variant} groupTier={briefRender.groupTier} onFit={f => { briefFitRef.current = f; }} />
      </View>
    )}
    </View>
  );
}

export default function PublishView(props: PublishInnerProps) {
  return (
    <AdminKeyGate>
      <PublishInner {...props} />
    </AdminKeyGate>
  );
}
