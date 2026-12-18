/**
 * check-reel-assets — MKT-06: preflight contract validator for reel inputs.
 *
 * Run after ANY endcard/carrier swap, BEFORE assembling:
 *     npm run reel:check
 *
 * Encodes the assembler contracts (assemble-allday-reels.ts /
 * assemble-verification-reel.ts) as mechanical checks so a bad asset drop
 * fails HERE with a named reason instead of producing a broken daily reel
 * (or aborting mid-assembly). Born from the 2026-07-27 incident where a
 * GitHub web "rename" quietly replaced an endcard with a 2-byte placeholder.
 *
 * Per asset: FAIL = assembly would break or produce a defective reel;
 * WARN = assembles fine but quality is degraded (upscale, low fps, VO
 * chop risk, weak crack). Exit 1 on any FAIL.
 */
import { config as loadEnv } from 'dotenv';
import { execSync } from 'node:child_process';
import { existsSync, statSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { resolveCarrier, undeclaredParts, carrierCandidates, carrierRest, audioDur, OVERLAP_EPSILON, carrierBoundarySlack, BOUNDARY_WARN_AT } from './reel-carrier';
import { lintCaption } from '../lib/social/brandLint';
import { CAPTION_BANKS, lintBanks } from '../lib/social/captionBanks';
import { HOOK_DUR, CTA_CUT_KINDS, CTA_BOARD_DUR, CTA_VO_LEAD, CTA_VOICE_FILES, CTA_VOICE_DEFAULT, CTA_HOOK_COPY, PUBLIC_STAMP_HOOK_EYEBROW, PUBLIC_STAMP_HOOK_FROM } from './public-hook-config';
import { GRID_DUR } from '../constants/reelPanels';
import {
  RECORD_KIND, RECORD_WINDOW_DAYS, RECORD_HOOK_COPY, RECORD_TOTAL, RECORD_FURNITURE, RECORD_BODY_DUR, RECORD_END_DISSOLVE, RECORD_CARD,
  RECORD_BODY_LINES, RECORD_BODY_LINES_P2, RECORD_THREE_ROW,
  RECORD_VOICE_FILE, RECORD_VOICE_DEFAULT, RECORD_VOICE_LAST_WORD_MAX, RECORD_STAT_MAX,
} from './record-config';
import { buildReelCaption, shiftDate } from './reel-captions';
import { YT_SHORTS_SETS } from '../constants/socialPlatforms';
import { CARRIERS, CARRIER_KINDS, allCarrierFiles, PART1_DUR_TOLERANCE } from './carrier-config';
import { bedWindow } from './reel-bed';
import { available, sourcePath, builtPath, sha256, clearanceFor } from './reel-panels';
import { PANELS, PANEL_W } from './panel-config';
import { MODAL_COUNT, PANEL_BUCKET, panelUrl, panelSequence, rotationDegenerate } from '../constants/reelPanels';
import { STINGERS, STINGER_DUR, INTRO_XFADE, stingerFile } from './stinger-config';
import { ENDCARDS, PROMISE_WORDS } from './endcard-config';
import { scanProOffer } from './check-pro-offer';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../constants/proOffer';
import {
  stingerMotionSetFor, ENDCARD_MOTIONS, allMotionFiles, tierFor, endcardMotionSetFor, FIXED_ENDCARD_MOTION,
  ENDCARD_KINDS, STINGER_KINDS, SEAL_KINDS,
  builtEndcardName, builtStingerName, readMotionMeta, heldMotionReasons,
} from './brand-motion';
import { endcardCandidates } from './reel-endcard';
import { stingerCandidates } from './reel-stinger';
import { REEL_SCOPES, SCOPES, RETENTION_EXEMPT_KINDS, reelKind, captureModeFor } from './reel-scopes';
import { allIntroFiles, introCandidates, INTRO_ROTATION, VERIFY_INTROS, PUBLIC_INTROS, VERIFY_MIDDAY_INTROS } from './anchor-intros';
import { INTRO_MIN, INTRO_MAX } from './reel-intro';
import { CHIP_LABELS } from './intro-chip-config';
import { lintProRoomStrings, PRO_ROOM_STAMP_EYEBROW, PRO_BOARD_BRAND_LINE, PRO_ROOM_FROM, SEALED_KINDS } from './pro-room-config';
const CHIP_LABELS_HAS = (k: string): boolean => Boolean(CHIP_LABELS[k]);
import { LANES, dailyKinds, laneReport, comboDistinct, PERIOD_WARN_BELOW } from './reel-rotation-health';
import { STRIKE_OVERLAY, STRIKE_TRIM, STRIKE_SRC_W, STRIKE_SRC_H, STRIKE_TAIL_MAX, STRIKE_PEAK_MIN, strikeMaxLuma } from './strike-config';

// The app resolves panel URLs from EXPO_PUBLIC_SUPABASE_URL; load it so the
// bucket probe below checks the same origin the app will.
loadEnv({ path: resolve('.env'), quiet: true });

const ASSETS = resolve('assets/marketing');
/** ET date, no clock — the same basis the rotations use, so the reported
 *  selection is what a run this morning actually resolves. */
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const OPEN = 1.2, BODY = 19.0, CARD = 6.5; // assembler constants (body measured at runtime; 19.0 = current renderer)
// MKT-08: with an active anchor intro the VO enters at introDur−0.4, so the
// usable VO window (on the CARRIER's own timeline) shrinks 17.2 → 16.4s and
// the overlap fade-out deadline 18.3 → 17.5s. Set by checkAnchorIntro().
let INTRO_ACTIVE = false;
const voiceWindow = () => (INTRO_ACTIVE ? BODY + 0.4 : OPEN + BODY);
const voiceHardEnd = () => voiceWindow() + 1.1;

interface Finding { level: 'PASS' | 'WARN' | 'FAIL'; asset: string; msg: string }
const findings: Finding[] = [];
const add = (level: Finding['level'], asset: string, msg: string): void => { findings.push({ level, asset, msg }); };

function probe(file: string, args: string): string {
  return execSync(`ffprobe -v error ${args} "${file}"`).toString().trim();
}

interface Streams { vDur: number; aDur: number; w: number; h: number; fps: number; hasAudio: boolean }
function streams(file: string): Streams {
  const vd = probe(file, `-select_streams v:0 -show_entries stream=duration,width,height,r_frame_rate -of csv=p=0`);
  const [w, h, rate, dur] = vd.split(',');
  const [num, den] = (rate ?? '0/1').split('/').map(Number);
  let aDur = 0, hasAudio = false;
  try {
    const ad = probe(file, `-select_streams a:0 -show_entries stream=duration -of csv=p=0`);
    if (ad) { aDur = parseFloat(ad); hasAudio = Number.isFinite(aDur) && aDur > 0; }
  } catch { /* no audio stream */ }
  return { vDur: parseFloat(dur), aDur, w: parseInt(w, 10), h: parseInt(h, 10), fps: den ? num / den : 0, hasAudio };
}

/** Peak level (dB) within a time window — used to find the crack transient. */
function peakDb(file: string, from: number, to: number): number {
  const out = execSync(
    `ffmpeg -ss ${from} -to ${to} -i "${file}" -af volumedetect -f null - 2>&1 | grep max_volume || true`,
    { shell: '/bin/bash' },
  ).toString();
  const m = out.match(/max_volume:\s*(-?[\d.]+) dB/);
  return m ? parseFloat(m[1]) : -99;
}

/** Dev-server origin the renderers drive (BASE in render-allday-body.ts). */
const DEV_BASE = 'http://localhost:8081';

/** HTTP status / content-type / bytes for a URL. code 0 = unreachable. */
function httpProbe(url: string): { code: number; type: string; len: number } {
  try {
    const out = execSync(
      `curl -s -o /dev/null --max-time 6 -w "%{http_code} %{content_type} %{size_download}" "${url}" || true`,
      { shell: '/bin/bash' },
    ).toString().trim().split(/\s+/);
    return { code: parseInt(out[0], 10) || 0, type: out[1] ?? '', len: parseInt(out[2], 10) || 0 };
  } catch {
    return { code: 0, type: '', len: 0 };
  }
}

/** Silence windows (start,end) via silencedetect — for VO-end analysis. */
function silences(file: string): { start: number; end: number }[] {
  const out = execSync(
    `ffmpeg -i "${file}" -af "silencedetect=noise=-35dB:d=0.4" -f null - 2>&1 | grep -E "silence_(start|end)" || true`,
    { shell: '/bin/bash' },
  ).toString();
  const res: { start: number; end: number }[] = [];
  let cur: number | null = null;
  for (const line of out.split('\n')) {
    const s = line.match(/silence_start:\s*([\d.]+)/);
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (s) cur = parseFloat(s[1]);
    if (e && cur != null) { res.push({ start: cur, end: parseFloat(e[1]) }); cur = null; }
  }
  const total = parseFloat(probe(file, `-show_entries format=duration -of csv=p=0`));
  if (cur != null) res.push({ start: cur, end: total }); // trailing silence to EOF
  return res;
}

function exists(name: string): string | null {
  const p = join(ASSETS, name);
  if (!existsSync(p)) { add('FAIL', name, 'file missing'); return null; }
  const size = statSync(p).size;
  if (size < 100_000) { add('FAIL', name, `file is ${size} bytes — placeholder/corrupt (GitHub web-rename destroys binaries; recover from the upload commit)`); return null; }
  return p;
}

/** Avg per-frame luma spread (YHIGH−YLOW) over the file's final 0.5s. */
function tailLumaSpread(file: string): number {
  const out = execSync(
    `ffmpeg -sseof -0.5 -i "${file}" -vf "signalstats,metadata=print" -f null - 2>&1 | grep -oE "Y(HIGH|LOW)=[0-9.]+" || true`,
    { shell: '/bin/bash' },
  ).toString();
  const hi = [...out.matchAll(/YHIGH=([\d.]+)/g)].map(m => parseFloat(m[1]));
  const lo = [...out.matchAll(/YLOW=([\d.]+)/g)].map(m => parseFloat(m[1]));
  if (!hi.length || hi.length !== lo.length) return 999;
  return hi.reduce((a, v, i) => a + (v - lo[i]), 0) / hi.length;
}

/**
 * Ratio of the darker outer edge column to the centre, over the final 0.5s.
 *
 * Blind spot this exists to cover: `tailLumaSpread` measures UNIFORMITY, and
 * smoke rendered inside a phone screen is just as uniform as smoke filling the
 * frame — `anchor_intro_powerup` measured 105 at its candidate out-point,
 * comfortably inside the ≤120 pass band, while every frame still had the
 * handset bezel and notch around it. Dissolving from that would ghost a phone
 * outline through the UI body. The spread check cannot see it; a dark border
 * can be seen, because a bezel is two near-black columns the centre does not
 * have.
 *
 * Measured at each intro's own dissolve bed: powerup 0.41 (out 6.0s) / 0.36
 * (6.5s) against standard 1.17, public 0.90, deadpan 0.75.
 */
function tailEdgeRatio(file: string): number {
  const y = (crop: string): number => {
    const out = execSync(
      `ffmpeg -sseof -0.5 -i "${file}" -vf "crop=${crop},signalstats,metadata=print" -f null - 2>&1 | grep -oE "YAVG=[0-9.]+" || true`,
      { shell: '/bin/bash' },
    ).toString();
    const v = [...out.matchAll(/YAVG=([\d.]+)/g)].map(m => parseFloat(m[1]));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  };
  const centre = y('iw*0.5:ih*0.5:iw*0.25:ih*0.25');
  if (!Number.isFinite(centre) || centre <= 0) return 1;
  const edge = Math.min(y('iw*0.04:ih:0:0'), y('iw*0.04:ih:iw*0.96:0'));
  return Number.isFinite(edge) ? edge / centre : 1;
}

/**
 * MKT-08 intro contract, MKT-17 applied to EVERY file the rotation can reach.
 *
 * Checking only the legacy filename was safe when there was one intro. With a
 * rotating set a defective member is worse than a missing one: it drops for the
 * day with a log line nobody reads, and the reel quietly opens on something
 * else. So the split is deliberate —
 *   MISSING  → WARN. The resolver's ordered fallback handles it by design.
 *   DEFECTIVE→ FAIL. "A bad variant must fail preflight rather than silently
 *              degrading a run" (work order).
 *
 * Returns whether the intro lane will be ACTIVE for SLATE reels today, which is
 * what shifts the carrier VO window.
 */
function checkIntros(): boolean {
  const files = allIntroFiles();
  const usable = new Set<string>();

  for (const name of files) {
    const p = join(ASSETS, name);
    if (!existsSync(p)) {
      add('WARN', name, 'not delivered — drops from the intro selection; the resolver falls back (missing is degradable, defective is not)');
      continue;
    }
    const size = statSync(p).size;
    if (size < 100_000) { add('FAIL', name, `file is ${size} bytes — placeholder/corrupt`); continue; }
    const s = streams(p);
    let ok = true;
    if (!s.hasAudio) { add('FAIL', name, 'no audio stream — intro audio is load-bearing before the VO enters'); ok = false; }
    if (!Number.isFinite(s.vDur) || s.vDur < INTRO_MIN || s.vDur > INTRO_MAX) {
      add('FAIL', name, `video ${s.vDur?.toFixed(2)}s outside the ${INTRO_MIN}-${INTRO_MAX}s intro window — the generator's 10s preset is the usual cause; trim it`);
      ok = false;
    }
    if (s.w < 720 || s.h < 1280) { add('FAIL', name, `${s.w}x${s.h} — below the 720x1280 minimum`); ok = false; }
    const spread = tailLumaSpread(p);
    if (spread > 170) { add('FAIL', name, `final 0.5s luma spread ${spread.toFixed(0)} — not near-uniform smoke; the dissolve into the UI will pop`); ok = false; }
    if (!ok) continue;

    usable.add(name);
    // Reel total = intro + stinger(2.7 after its crossfade) + body(19.0) + outro(6.5).
    add('PASS', name, `video ${s.vDur.toFixed(2)}s · audio ${s.aDur.toFixed(2)}s · tail spread ${spread.toFixed(0)} — slate reel ${(s.vDur + 28.2).toFixed(2)}s`);
    if (s.h < 1920) add('WARN', name, `${s.w}x${s.h} — will be upscaled to 1080x1920`);
    if (s.fps < 30) add('WARN', name, `${s.fps.toFixed(0)}fps — duplicated to 60fps`);
    if (spread > 120) add('WARN', name, `final 0.5s luma spread ${spread.toFixed(0)} — dissolve source is busy (target: full-frame smoke)`);
    // WARN, never FAIL: this is a heuristic tuned against ONE known-bad file,
    // and a legitimately dark-edged smoke frame would trip it. It asks for the
    // eye check that actually caught powerup — it does not substitute for it.
    const edge = tailEdgeRatio(p);
    if (edge < 0.6) {
      add('WARN', name, `dissolve bed is ${(edge * 100).toFixed(0)}% as bright at the edges as at the centre (passing intros: 75-117%) — the smoke may be INSIDE a device frame rather than filling the frame. The luma-spread check cannot see this. Look at the last frame: if a bezel is visible it will ghost through the UI body and the clip needs regenerating, not trimming.`);
    }
  }

  // What actually plays today, per kind — the run-summary line the operator
  // reads. Resolved from the same registry the assembler uses, so it cannot
  // disagree with what gets built.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const shown: string[] = [];
  let slateActive = false;
  for (const kind of ['allday_pro', 'verify', 'allday_public']) {
    const pick = introCandidates(kind, today).find(c => usable.has(c.file));
    shown.push(`${kind} → ${pick ? `${pick.file} [${pick.label}]` : 'LEGACY OPEN'}`);
    if (kind === 'allday_pro' && pick) slateActive = true;
  }
  add('PASS', 'intro selection', `today (${today}): ${shown.join('  ·  ')}`);
  return slateActive;
}

/**
 * MKT-16 lesson, generalised: a carrier part whose name ALMOST matches the
 * multi-part pattern is a silent-drop class. `public_carrier_pt_.mp4` matched
 * neither `carrierParts` (`_pt2`…`_ptN`) nor `orphanedParts` (same pattern), so
 * it would have been dropped with preflight still reporting a healthy
 * single-file carrier. That is the second silent-drop this system has had, so
 * near-miss names are now a hard FAIL.
 */
function checkPartNaming(): void {
  const bad = readdirSync(ASSETS).filter(f => /_pt/i.test(f) && !/_pt\d+\.mp4$/.test(f));
  for (const f of bad) {
    add('FAIL', f, 'name contains "_pt" but does not match _pt<N>.mp4 — invisible to BOTH the joiner and the orphan scan, so its audio would be silently dropped. Rename it.');
  }
}

/**
 * Files nothing reads, on purpose. Listed WITH a reason so the exemption is
 * visible in the run summary instead of being an invisible allowlist that rots.
 * Remove an entry the moment its reason expires.
 */
const UNREFERENCED_OK: Record<string, string> = {
  // coffee's MKT-61 HELD entry left this list 2026-08-20 — RULED IN at
  // IN 0.0 / OUT 6.2 (silent head taken; see the INTRO_ROTATION entry).
  // MKT-59 (2026-08-19) — verify part-1 alternate HELD on the seam proxy
  // (exit f0 Δ12.3 vs pt2, non-overlapping IQR); registers with one line in
  // carrier-config.ts `verify.set` if the operator's cold listen passes it.
  // MKT-62/69 v5.7 (2026-09-04) — verif_carrier_sameday TWO-PART PAIR, HELD
  // pending the operator's two ear checks (seam; cross-kind narrator). Seam
  // f0 proxy on the MKT-59 windows FAILS (Δ29.2), on the seam-adjacent
  // windows passes (Δ2.2) — the measurement is split, so the ear decides.
  // VERDICT 2026-09-07 (ear delegated to the session, handoff v5.9 D): PAIR
  // REJECTED on the seam — re-measured Δ30.3 vs a calibrated fleet range of
  // Δ0.8–10.0 on every accepted pair (the ledger was rejected at Δ12.3).
  // Both 9/4 candidates stay parked here as evidence.
  // SAME EVENING (handoff v6.0): the operator regenerated BOTH parts in one
  // session from the v5.9 E/F prompts (narrator block verbatim, static bolt).
  // They landed OVER the 9/4 candidate names; the new bytes were moved to the
  // 20260907 candidate names and the 9/4 evidence restored from git. Gates:
  // part 1 last voiced 9.51s / energy end 9.66s (seam gap 0.345s — inside the
  // fleet's 0.305–0.355 on allday/midday/evening), pt2 speech 0.02–9.41 →
  // trimmed 9.417s, last word 9.37; seam Δ7.2 [IQR overlap +5 Hz] on the
  // MKT-59 windows; whole-take f0 117/110 Hz; timbre 0.007–0.030 vs every
  // serving carrier (baseline 0.012–0.040). REGISTERED: part 1 →
  // verif_carrier_sameday.mp4, trimmed pt2 → verif_carrier_sameday_pt2.mp4,
  // incumbent → verif_carrier_sameday_incumbent_backup.mp4; carrier-config
  // verify_midday.rest = [pt2]. First live draw owed on the next verify_midday.
  'verif_carrier_sameday_incumbent_backup.mp4':
    'MKT-62 INCUMBENT single-part sameday carrier (8/19–9/7), replaced 2026-09-07 by the v5.7 two-part pair — it says "board" singular (MKT-69 grades both) and left ~8.6s of holds silent. Kept as the rollback: copy back to verif_carrier_sameday.mp4 and set carrier-config verify_midday.rest to [] to restore.',
  'verif_carrier_sameday_signoff_20260907.mp4':
    'MKT-62/69 v5.7 pair — RAW pt2 MASTER of the 9/7 regeneration (10.005s; speech 0.02–9.41). ⚠ STUTTER BAKED IN BY THE GENERATOR (operator ear, 2026-10-01 after the 4th live cut): the master opens "Graded against the— / Graded against the midday draws…" — a false start of the first phrase (0.00–1.05s) that the 9/7 gate missed because the FULL-file transcript collapses it to one "Graded" with a 1.4s gap before "midday"; a seam-window transcript shows both. The registered verif_carrier_sameday_pt2.mp4 is now this file CUT from 1.05s (the −49…−61 dB floor between the two attempts; 20 ms fade-in, no click: max sample 37) to speech end = 8.379s, last word 8.16s, transcript once-clean; seam f0 proxy vs part 1 improved Δ5.9 → Δ1.6 Hz. Salvaged by EDIT per MKT-32, never regenerate. Kept as master/evidence; never register the raw 10s (name deliberately carries no _pt). Gate lesson: transcribe the FIRST 3s of every delivered carrier on its own — whole-file whisper hides repeated phrases.',
  'verif_carrier_sameday_boards_20260904.mp4':
    'MKT-62/69 v5.7 CANDIDATE part 1, HELD 2026-09-04 pending operator ear — "Now this is a rare one. / This mornin\'s boards — already checked against what drew. / Midday went up covered. All-Day, in full." 10.005s (law holds), speech 1.09–9.64s, last word 9.48s (≤~9.5), tail −61.8 dBFS RMS, transcript = copy, tier-2 lint clean. Seam vs the pt2 master: MKT-59 windows (last voiced 1.2s vs first 1.6s) 128.0 [108–139] vs 98.8 [92–109] = Δ29.2 FAIL; seam-adjacent (last 0.6s vs first 0.8s) 110.3 [108–122] vs 108.1 [97–115] = Δ2.2 pass. Landed as *_20260904,mp4.mp4 (comma) — CLI-renamed. Incumbent verif_carrier_sameday.mp4 untouched.',
  // MKT-78 (2026-09-09) — the purpose-written CTA voices, DELIVERED masters.
  'midday_free_carrier_cta_master_20260909.mp4':
    'MKT-78 DELIVERED MASTER (10.005s, 720x1280, aac 48k) — "Board\'s up. Six signals, ranked. / Digits are under that cover till mornin\'. / Pro\'s readin\' \'em right now — \'fore the draw. / Your call, partner." Whisper last word 9.46s (≤9.5 acceptance, margin 0.04s to the 9.8s budget); energy end 9.57s; tail room tone −59.6 dBFS. The registered midday_free_carrier_cta.mp4 is this file with the tail GATED to digital silence from 9.72s. Kept as master/evidence; never register the raw file.',
  'evening_free_carrier_cta_master_20260909.mp4':
    'MKT-78 DELIVERED MASTER (10.005s) — "Board\'s up. Six signals, ranked. / That cover comes off at sunup — for everybody. / Pro ain\'t waitin\'. They\'re readin\' \'em now. / Tonight\'s the one that counts, partner." Whisper last word 9.58s — OVER the 9.5s acceptance by 80 ms (energy end 9.68s) → the PRE-AGREED cut applied to the registered evening_free_carrier_cta.mp4: LINE ONE removed entirely (start 3.00s, the <−50 dBFS floor before line two\'s 3.02s onset), tail gated from 6.82s, padded to 10.005s; last word 6.60s on the serving file. Kept as master/evidence; never register the raw file.',
  'verif_carrier_sameday_signoff_master_10s.mp4':
    'MKT-62/69 v5.7 CANDIDATE pt2 MASTER, HELD 2026-09-04 pending operator ear — "Graded against the midday draws — hours before the evenin\' ones land. / Same day. Not tomorrow." 10.005s; speech starts at 0.00s (no leading silence), last word 9.18s; trim-to-speech = 0–9.35s (last word 9.18 ≤ 9.47 of the trimmed file), tail −62.5 dBFS. Never register this raw master — the trimmed copy becomes verif_carrier_sameday_pt2.mp4 on a pass (name deliberately carries no _pt: preflight rejects any _pt outside _pt<N>.mp4).',
  'verif_carrier_ledger.mp4':
    'MKT-59 REJECTED 2026-08-20 (content agent, operator-delegated) — seam f0 proxy Δ12.3 with NON-OVERLAPPING IQR (87-93 vs pt2 96-107): two voices meeting at a seam, the defect class the MKT-43 lane exists for. Root cause is the SCRIPT: part-1 ends on a descending cadence ("Nothin\' added. Nothin\' taken away.") into a level pt2 open — the pitch could not match because it was written not to. Parked with its measurement; a third verify variant gets a RESCRIPT with a level ending, never a regeneration of these lines. Standing rule recorded (handoff delivery spec): PART-1 CARRIER LINES END LEVEL OR SLIGHTLY RISING, NEVER DESCENDING.',
  // MKT-58's shutter attempt 1 was REJECTED here (paced for its 10s master);
  // the MKT-64 second attempt landed AT THE SAME NAME 2026-08-20, passed every
  // gate and is REGISTERED in STINGER_MOTIONS — entry deleted per its own
  // instruction. Attempt-1 bytes: commit 9241a44.
  // MKT-16 (2026-07-30): public_carrier.mp4 + _pt2 left this list — they are
  // registered under allday_public in carrier-config.ts and are now validated
  // like every other carrier pair.
  'stinger_motion_imprint.mp4':
    'RETIRED FROM THE ROTATION 2026-07-31 (MKT-42) — the SOURCE motion is kept deliberately so the decision stays reversible; its 8 built per-kind clips were deleted because they reached no reel. The clip itself is not defective: its bloom is full-frame through the lockup fade-in (95-100% of the text block above L40 at t=0.9-1.1s, clearing only at 1.5s), so no MOTION_LOCKUP value can place readable text over it — restoring it needs a per-motion TIMING override, not a placement one. See the commented entry in brand-motion.ts STINGER_MOTIONS.',
  'watermark_source.mp4':
    'PERMANENTLY UNREFERENCED (MKT-14 shipped 2026-07-31). This was the anchor-helmet badge for the Phase-2 watermark design, which the bolt ruling superseded: attribution rides the slate stamp\'s brand line, so no second overlay and no badge asset is ever read. Kept as delivery evidence only — this entry is NOT pending work, and the file can be deleted without affecting any reel.',
  'verif_carrier_part1_candidate_20260731.mp4':
    'UNGATED CANDIDATE — operator delivered a new verify part 1 via GitHub web 2026-07-31 (upload 1b55470, then two web renames that CORRUPTED both the delivery and the shelved incumbent to unreadable stubs; real bytes recovered from the upload commit). Probes clean, 10.005s law holds, VO end 9.568s, clean tail. NOT registered: content transcript + voice-family gate still owed (whisper env broke mid-session). Incumbent verif_carrier.mp4 restored from git and serving. Gate this file, then swap or reject.',
  // MKT-32 — the 2026-07-30/31 carrier drops, validated and gated 2026-07-31.
  // Rejections are kept as evidence for the respec, same as the MKT-21 bodies.
  'allday_free_carrier_part2_redelivery_20260730.mp4':
    'MKT-32 ADDENDUM SALVAGED 2026-07-31 — slow read, so the only edit lever was the two inter-line gaps: tightened 80ms each (room-tone crossfades, seam step ~0.0003; gaps remain ~1.00/1.06s) + tail gated. Joined margin +0.088 → +0.248s vs the +0.184s floor; words intact by transcript. Edited copy registered at allday_free_carrier_pt2.mp4 (incumbent kept as *_part2_20260728_backup). This raw take stays parked as master/evidence.',
  'midday_free_carrier_part2_rejected_20260730.mp4':
    'MKT-32 ADDENDUM SALVAGED 2026-07-31 — two largest inter-line gaps tightened 60ms each (gaps remain 0.51/0.65s ≥ the 0.35s floor) + tail gated. Joined margin +0.114 → +0.234s vs the +0.184s floor; words intact by transcript. Edited copy registered at midday_free_carrier_pt2.mp4 (incumbent kept as *_part2_20260729_backup). This raw take stays parked as master/evidence.',
  'evening_pro_carrier_part2_rejected_20260731.mp4':
    'MKT-32 ADDENDUM SALVAGED 2026-07-31 — tail gated to digital silence from last word +0.15s (gate-only margin +0.052s: the tail was NOT eating the margin, the read is long) + the two inter-line gaps tightened 80ms each (crossfades in room tone, seam step ~0.0003; gaps remain 0.85/0.79s). Joined margin +0.212s vs the +0.184s floor; words intact by transcript incl. the RECEIPTS AT SUNUP echo. Edited copy registered at evening_pro_carrier_pt2.mp4 (incumbent kept as *_part2_20260728_backup). This raw take stays parked as master/evidence.',
  'verif_carrier_signoff_short_rejected_20260731.mp4':
    'MKT-32 ADDENDUM SALVAGED 2026-07-31 — the defect was a 2.05s DEAD pause (no voice content), so an edit could remove it: spliced to a 0.215s beat + the natural inhale (40ms crossfade in room tone, max sample-step 0.005 at −53.8dBFS across the splice). Edited copy registered at verif_carrier_signoff_short.mp4, last word 2.218s ≤ the 2.3s line. This raw 10.005s take stays parked as the master/evidence per the delivery convention.',
  // MKT-48 — the 2026-08-03 nine-asset drop's non-registrations.
  // (endcard_motion_ad_open left this list 2026-08-03: operator ruled
  // (a) free shared, and it is registered in brand-motion.ts.)
  'endcard_motion_free_updraft_rejected_20260803.mp4':
    'MKT-48 REJECTED — form-bottom 54.5/54.8 breaches the 53 ceiling on both settle frames and luminous particles drift into the text band (band_max 232, brightest of family): the anvil intermittent-overlap failure mode. Independently bed-INELIGIBLE (−9.9dB vs the ±6dB clamp — never force-bed, the reveal precedent). Kept as evidence; tide and bloom from the same delivery registered.',
  'ad_body_covered_seg1_rejected_20260803.mp4':
    'MKT-48 PAIR REJECTED on Q1 — this seg1 is clean on its own (twin 5×2 cloche panels visibly identical pre-smoke, symmetric coverage at the end) but the verdict is PAIR-level by order and seg2 fails. Kept as evidence beside the MKT-21 bodies.',
  'ad_body_covered_seg2_rejected_20260803.mp4':
    'MKT-48 PAIR REJECTED on Q1 — the reveal resolves the port lights into eight serif letterform O/zero glyphs held ~40% of runtime on an ornate dark board: readable characters that pattern-match a digit board (the MKT-46 F3 fabricated-numerals precedent). The final bolt-emblem frame is fine; the path there is not pure light.',
  // MKT-21 — the generated-body class, assessed and REJECTED 2026-07-29. Listed
  // so four warnings read as a decision rather than a backlog, the same way
  // anchor_intro_powerup does. Deliberately NOT deleted: they are the evidence
  // for the ruling, and a future proposal to retry generated bodies should be
  // able to look at what actually came back.
  'public_body_pt1.mp4':
    'MKT-21 REJECTED — seven-segment readout legible 6.9-8.0s (reads 8.18), plus SYSTEM CONFIDENCE percentages and gibberish labels (NOWQ, CONSEET). Fails the any-legible-numeral standard. NB it would likely PASS the coded Q1/Q2 — 8.18 is not a 3-digit number — which is why the gate is not the control here.',
  'public_body_pt2.mp4':
    'MKT-21 REJECTED — first 4s render an investment-return dashboard (True Nots 5064, $61,1.82, +12.79% in gain-green), the four blocking terms (STRAIGHT, BOX, PLAY, digit rows) and a baked date (Jul 29, 2026 at 4:48 AM). Fails Q1 and Q2. Only ~5.0-10.0s of it is clean.',
  'group_body_pt1.mp4':
    'MKT-21 REJECTED — fabricated digits that DRIFT between frames (BOX SET {1,7,8}->{1,8,8}->{2,9,9}), STRAIGHT and BOX on screen. Named "group" but intended for CROSS-POST, where both Two-Question answers must be NO; fails both.',
  'group_body_pt2.mp4':
    'MKT-21 REJECTED — byte-identical to public_body_pt2 (placeholder made when generation budget ran out), so it inherits every failure above.',
};

/** Preserved generation masters and pre-swap backups — structurally unread. */
const ARCHIVE_RE = /(_master(_\d+s)?|_backup)\.mp4$/i;

/**
 * Stray-asset scan — the general form of the `_pt_` failure above.
 *
 * Every other check in this file starts from a REGISTRY and asks "is the file
 * it names healthy?". That direction cannot see a file the registries never
 * name, so a delivery landing as `allday_pro_endcard_final.mp4` produces a
 * clean preflight and a reel built from the previous week's endcard. Four
 * near-miss classes share that shape — endcard, stinger, carrier and intro —
 * and one is worse: if BOTH the carrier and endcard of a kind are misnamed,
 * checkScopes() reports it as healthy-DORMANT rather than missing.
 *
 * So this scans the other way: enumerate every filename the registries can
 * produce, diff it against what is on disk, and report the remainder. WARN not
 * FAIL — an unread file breaks nothing today; it means an asset was delivered
 * and is not reaching a reel, which is a question for the operator, not a
 * reason to block the daily run.
 */
function checkStrays(): void {
  const referenced = new Set<string>();

  for (const [kind, v] of Object.entries(ENDCARDS)) {
    referenced.add(v.out);        // pre-MKT-19 unversioned build (resolver's last resort)
    referenced.add(v.motion);
    // MKT-19: the built matrix. Derived with builtEndcardName from the registry
    // `out` field — the SAME call the resolver uses — so the expected set cannot
    // disagree with what the assembler reads. Constructing these independently
    // is how checkStrays would start reporting phantom strays for verify.
    for (const m of endcardMotionSetFor(kind)) {
      referenced.add(builtEndcardName(v.out, m.tag));
      // MKT-77: the CTA lockup is a second built matrix on the same motions.
      if (v.cta) referenced.add(builtEndcardName(v.cta.out, m.tag));
    }
  }
  for (const m of allMotionFiles()) referenced.add(m);
  // MKT-78: registered CTA voice files (the pt2 entries are carrier parts
  // already referenced through CARRIERS; the cta entries are standalone).
  for (const kv of Object.values(CTA_VOICE_FILES)) for (const m of Object.values(kv)) if (m) referenced.add(m.file);
  // MKT-79: the record reel's single-part voice is registered in
  // record-config (gated), not in CARRIERS — enumerate it here too.
  if (RECORD_VOICE_FILE) referenced.add(RECORD_VOICE_FILE.file);
  for (const [variant, cfg] of Object.entries(STINGERS)) {
    // Disabled variants included deliberately: a prebuilt stinger for a kind
    // whose flag is currently off is intended to sit there, not a stray.
    referenced.add(stingerFile(variant));   // pre-MKT-19 unversioned build
    referenced.add(cfg.motion);
    // Per-kind set: verify's includes its pinned seal (MKT-29).
    for (const m of stingerMotionSetFor(variant)) referenced.add(builtStingerName(variant, m.tag));
  }
  // MKT-20: enumerate the carrier REGISTRY — every part-1 rotation member plus
  // each kind's shared continuation. Deliberately NOT the old `_pt2…_pt9` sweep
  // per base: that swept name space pre-blessed any continuation number, so an
  // undeclared `_pt3` counted as referenced and reached no reel silently. It is
  // now a stray here and a FAIL in checkCarrierSet.
  for (const f of allCarrierFiles()) referenced.add(f);
  for (const f of allIntroFiles()) referenced.add(f);
  // MKT-63: the strike overlay — a source asset consumed by the verify
  // assembler through strike-config; checkStrikeOverlay() owns its health.
  referenced.add(STRIKE_OVERLAY);

  const known: string[] = [];
  for (const f of readdirSync(ASSETS)) {
    if (!f.endsWith('.mp4') || referenced.has(f) || ARCHIVE_RE.test(f)) continue;
    const reason = UNREFERENCED_OK[f];
    if (reason) { known.push(`${f} — ${reason}`); continue; }
    add('WARN', f, 'no registry references this file — it is delivered but reaches no reel. A near-miss filename (endcard/stinger/carrier/intro) lands here instead of erroring, so check the spelling against the registry; if it is deliberate, add it to UNREFERENCED_OK with a reason.');
  }
  for (const k of known) add('PASS', 'unreferenced (known)', k);

  // Same scan for panel source art, whose registry is PANELS.
  const panelDir = join(ASSETS, 'panels');
  if (existsSync(panelDir)) {
    const namedPanels = new Set(PANELS.map(p => p.file));
    for (const f of readdirSync(panelDir)) {
      if (!f.endsWith('.png') || namedPanels.has(f)) continue;
      add('WARN', `panels/${f}`, 'not in the panel registry — it will never enter the rotation. Add it to REEL_PANELS (with a clearance hash) or remove it.');
    }
  }
}

/**
 * MKT-19 — check EVERY built endcard the rotation can reach, not just today's.
 *
 * Checking only the resolved pick would leave tomorrow's endcard unvalidated
 * until tomorrow, which is a preflight that finds a defect on the morning it
 * ships rather than the morning before. Same MKT-17 asymmetry: MISSING is a WARN
 * (the ordered resolver walks past it) but DEFECTIVE is a FAIL, because a
 * defective member drops the day it comes up, with a log line nobody reads.
 */
function checkSlateEndcard(kind: string, carrierDur: number | null): void {
  const spec = ENDCARDS[kind];
  if (!spec) return;
  const needsBed = carrierDur != null && carrierDur < voiceWindow() - 0.05;
  const meta = readMotionMeta(ASSETS);
  const set = endcardMotionSetFor(kind);   // MKT-62: pinned kinds check their one motion
  // Bed viability is a property of the MOTION and is what the resolver filters
  // on, so a build-up motion must not be failed for lacking a bed on a hum-bed
  // day — it correctly drops out. Only the motions the resolver could actually
  // land on get the bed requirement applied.
  const bedViable = (m: { file: string }) => meta[m.file]?.bedUsable !== false;
  for (const m of set) {
    const built = builtEndcardName(spec.out, m.tag);
    if (!existsSync(join(ASSETS, built))) {
      add('WARN', built, `not built — ${m.label} drops from ${kind}'s rotation on the days it comes up. Run npm run endcard:build ${kind}`);
      continue;
    }
    checkOneEndcard(kind, built, needsBed && bedViable(m), needsBed && !bedViable(m) ? m.label : null);
  }
  // The pre-MKT-19 unversioned build is the resolver's last resort, so it is
  // still load-bearing while it exists and is still checked.
  if (existsSync(join(ASSETS, spec.out))) checkOneEndcard(kind, spec.out, needsBed, null);

  // What this kind actually closes on today — same candidate ordering the
  // assembler walks, taken from the resolver rather than re-derived here.
  const cands = endcardCandidates(ASSETS, kind, TODAY, needsBed) ?? [];
  const pick = cands.find(c => existsSync(join(ASSETS, c.name)));
  if (pick) {
    add('PASS', `${kind} endcard selection`, `today (${TODAY}): ${pick.name} [${pick.motion.label}]${needsBed ? ' · bed-aware (short carrier)' : ''}`);
  } else {
    add('FAIL', `${kind} endcard selection`, `nothing resolves — tried ${cands.map(c => c.name).join(', ')}. A reel cannot assemble without a close; the assembler will abort. Run npm run endcard:build ${kind}`);
  }
}

/**
 * `bedExempt` names the motion when a hum-bed day is expected to skip this file
 * rather than require a bed of it — reported so the drop is visible, not silent.
 */
function checkOneEndcard(kind: string, name: string, needsBed: boolean, bedExempt: string | null): void {
  const p = exists(name);
  if (!p) return;
  const s = streams(p);
  if (!Number.isFinite(s.vDur) || s.vDur < CARD) return add('FAIL', name, `video ${s.vDur?.toFixed(1)}s < ${CARD}s outro window`);
  if (!s.hasAudio) return add('FAIL', name, 'no audio stream — assembler filter graph requires one');
  // Audio requirement mirrors the assembler abort: the outro always needs CARD.
  // MKT-10: the bed palindrome-fills from a fixed window, so a short carrier
  // no longer inflates the requirement — only the window itself must exist.
  const audioNeed = CARD;
  if (s.aDur + 0.05 < audioNeed) return add('FAIL', name, `audio ${s.aDur.toFixed(1)}s < required ${audioNeed.toFixed(1)}s (outro/bed)`);
  add('PASS', name, `video ${s.vDur.toFixed(1)}s · audio ${s.aDur.toFixed(1)}s (need ${audioNeed.toFixed(1)}s)`);
  if (s.h < 1920) add('WARN', name, `${s.w}x${s.h} — will be upscaled to 1080x1920 (deliver native 1080x1920 for full sharpness)`);
  if (s.fps < 30) add('WARN', name, `${s.fps.toFixed(0)}fps — assembler duplicates to 60fps (motion slightly steppy; 30-60fps source preferred)`);
  const crack = peakDb(p, 0, CARD);
  if (crack < -12) add('WARN', name, `no strong transient in first ${CARD}s (peak ${crack.toFixed(1)}dB) — bolt-snap crack may be missing/weak`);
  // MKT-10: the bed window is DERIVED from this file, so the check is no longer
  // "does the crack avoid a fixed window" but "does a usable window exist at
  // all". Null means the crack is too early or the audio decays away — the
  // assembler aborts rather than replaying the bolt snap under the modals.
  if (bedExempt) {
    add('PASS', name, `no hum bed by design (${bedExempt} is a build-up) — MKT-19 drops it from ${kind}'s rotation on this short-carrier day rather than aborting`);
  } else if (needsBed) {
    const bed = bedWindow(p, CARD);
    if (!bed) {
      add('FAIL', name, `no usable hum-bed window (loudest transient at ${peakDb(p, 0, CARD).toFixed(1)}dB leaves no crack-free, level-steady stretch) — this variant needs a wall-to-wall carrier, not a shorter one`);
    } else {
      add('PASS', name, `hum bed ← ${bed.mode}-crack ${bed.start}-${bed.end}s · crack measured at ${bed.crackAt}s · mean ${bed.rms}dB`);
    }
  }
}

// MKT-09's `checkCarrierParts` was removed by MKT-20. It existed to report the
// derived join and to surface parts orphaned behind a gap — both of which were
// artefacts of derive-by-name. Under explicit pairing there is no gap to fall
// behind: the join is reported by checkSlateCarrier against the day's resolved
// part 1, and a continuation the config does not declare is caught by
// `undeclaredParts` as a FAIL rather than being silently swept up by a
// `_pt2…_pt9` name sweep. Verified by injection, not assumed (see MKT-20).

/**
 * MKT-20 — validate EVERY part 1 in a kind's set, plus the shared continuation.
 *
 * Three jobs, and the first two are new. (a) Every rotation member is checked,
 * not just the one today draws, for the same reason as the endcard matrix: a
 * defect found on the morning it ships is a preflight that ran too late.
 * (b) The DURATION INVARIANT is asserted — every part 1 in a set must be the
 * same length, because the continuation's offset in the join is part 1's FILE
 * duration. A variant delivered longer or shorter shifts the VO ceiling on the
 * one morning in four that it plays, and looks like nothing on the other three.
 * (c) The shared continuation is REQUIRED where declared: missing it does not
 * shorten the reel, it converts the run to hum-bed mode and publishes half a
 * narration, so it fails here rather than at assembly.
 */
function checkCarrierSet(kind: string): void {
  const spec = CARRIERS[kind];
  if (!spec) return;
  // Undeclared `_ptN` — MKT-09's orphan guard, re-pointed at explicit pairing.
  for (const f of undeclaredParts(ASSETS, kind)) {
    add('FAIL', f, `named as a continuation but NOT declared in carrier-config.ts for ${kind} — explicit pairing means it will simply never be read, and the reel ships missing that narration. Add it to the kind's \`rest\`, or rename it.`);
  }
  for (const f of spec.rest) {
    if (!existsSync(join(ASSETS, f))) {
      add('FAIL', f, `declared continuation for ${kind} is MISSING. This does not merely shorten the carrier: it drops the reel below the ${voiceWindow().toFixed(2)}s overlap threshold, engages hum-bed mode, and publishes a reel with roughly half its narration replaced by hum — with nothing erroring. Deliver it or remove it from carrier-config.ts.`);
    }
  }
  // Duration invariant, asserted against entry 0 (the incumbent) rather than a
  // hardcoded 10.005 so a future set delivered at another length still holds.
  //
  // NOTE the deliberate use of raw existsSync rather than the shared `exists()`
  // helper: that helper REPORTS a missing file as a FAIL, which is right for a
  // singleton asset and wrong for a rotation member. A missing member is a WARN
  // by contract — the resolver walks past it — and routing it through `exists()`
  // emitted both a FAIL and the WARN, blocking the run on an asset whose whole
  // point is to be optional. Caught by injection, not by reading.
  const refPath = spec.set[0] ? join(ASSETS, spec.set[0].file) : '';
  const refDur = refPath && existsSync(refPath) ? audioDur(refPath) : NaN;
  for (const v of spec.set) {
    const p = join(ASSETS, v.file);
    if (!existsSync(p)) {
      add('WARN', v.file, `not delivered — "${v.label}" drops from ${kind}'s rotation on the days it comes up; the next candidate is used`);
      continue;
    }
    // Corrupt/placeholder IS a hard failure even for an optional member: it
    // resolves as present and then produces a broken reel (MKT-06's 2-byte
    // endcard). Only ABSENCE is the tolerated state.
    const size = statSync(p).size;
    if (size < 100_000) { add('FAIL', v.file, `file is ${size} bytes — placeholder/corrupt`); continue; }
    const s = streams(p);
    if (!s.hasAudio) { add('FAIL', v.file, 'no audio stream — the carrier IS the voiceover'); continue; }
    const d = audioDur(p);
    if (Number.isFinite(refDur) && Math.abs(d - refDur) > PART1_DUR_TOLERANCE) {
      add('FAIL', v.file, `${d.toFixed(3)}s against the set's ${refDur.toFixed(3)}s (${spec.set[0].file}). Every part 1 in a set must match: the continuation's offset is part 1's FILE duration, so this variant silently moves the VO ceiling on the days it plays and looks correct on every other day.`);
    } else {
      add('PASS', v.file, `${d.toFixed(3)}s · "${v.label}"${spec.set.length > 1 ? ` — ${kind} rotation member` : ''}`);
    }
  }
  const pick = carrierCandidates(kind, TODAY).find(v => existsSync(join(ASSETS, v.file)));
  add(
    pick ? 'PASS' : 'FAIL',
    `${kind} carrier selection`,
    pick
      ? `today (${TODAY}): ${pick.file} [${pick.label}]${spec.rest.length ? ` + ${spec.rest.join(' + ')}` : ' (single part)'}`
      : `nothing resolves — the carrier IS the voiceover, so the assembler will abort. Deliver ${spec.set[0]?.file ?? 'a part 1'}.`,
  );
}

function checkSlateCarrier(kind: string): number | null {
  const spec = CARRIERS[kind];
  if (!spec) return null;
  checkCarrierSet(kind);
  // Validate what the assembler will ACTUALLY read for today — the join, using
  // today's resolved part 1, not the incumbent. Checking part 1 alone would
  // clear a carrier whose narration overruns the ceiling only after the join.
  const pick = carrierCandidates(kind, TODAY).find(v => existsSync(join(ASSETS, v.file)));
  if (!pick) return null;
  if (spec.rest.some(f => !existsSync(join(ASSETS, f)))) return null;  // already FAILed above
  const res = resolveCarrier(ASSETS, kind, TODAY);
  const p = res.path;
  let name = pick.file;
  if (res.joined) {
    add('PASS', name, `${res.parts.length} parts joined (${res.parts.map(x => x.split('/').pop()).join(' + ')}) — ${res.parts.map(x => audioDur(x).toFixed(1) + 's').join(' + ')}`);
    name = `${pick.file} + parts`;
  }
  const s = streams(p);
  if (!s.hasAudio) { add('FAIL', name, 'no audio stream — the carrier IS the voiceover'); return null; }
  const dur = s.aDur;
  const overlap = dur >= voiceWindow() - OVERLAP_EPSILON;
  const voiceSpan = overlap ? Math.min(dur - 0.1, voiceHardEnd()) : Math.min(dur - 0.2, voiceWindow());
  const mode = overlap ? `overlap (voice 0-${voiceSpan.toFixed(1)}s of carrier, wall-to-wall)` : `hum-bed (voice 0-${voiceSpan.toFixed(1)}s of carrier, endcard hum beds the rest)`;
  add('PASS', name, `audio ${dur.toFixed(1)}s → ${mode}${INTRO_ACTIVE ? ' · intro-shifted window' : ''}`);
  // MKT-21: proximity to the overlap/hum-bed flip. Thin slack is not a defect
  // today, but it means the mode is decided by a tie rather than a margin, and
  // a flip halves the narration with nothing else reporting it.
  const slack = carrierBoundarySlack(dur, voiceWindow());
  if (Math.abs(slack) < BOUNDARY_WARN_AT) {
    add('WARN', name, `only ${Math.abs(slack).toFixed(4)}s from the overlap/hum-bed boundary (threshold ${(voiceWindow() - OVERLAP_EPSILON).toFixed(3)}s) — "${overlap ? 'overlap' : 'hum-bed'}" is decided on a tie. A re-encode, a container rewrite or a slightly longer body would flip the reel into the other mode silently.`);
  }
  // VO-chop risk: is there actual signal (not silence) at the fade point?
  const sil = silences(p);
  const fadeStart = voiceSpan - 0.25;
  const inSilence = sil.some(x => x.start <= fadeStart && x.end >= voiceSpan);
  if (!inSilence && dur > voiceSpan + 0.05) {
    add('WARN', name, `audio still active at the ${voiceSpan.toFixed(1)}s fade — narration may cut mid-phrase (script the VO to finish by ${(overlap ? voiceHardEnd() - 0.5 : voiceWindow() - 0.5).toFixed(1)}s of carrier)`);
  }
  return dur;
}

/**
 * MKT-62 — the SAME-DAY MIDDAY VERIFY (`verify_midday`): a manual, rare kind
 * with a FIXED set. What must hold, and is asserted here rather than trusted:
 *   1. its three assets are present/usable and PINNED — none of them appears in
 *      any rotation pool (intro rotation / verify / public sets, tier endcard
 *      pools, any other kind's carrier set);
 *   2. the kind itself sits in NO lane list (CARRIER_KINDS, ENDCARD_KINDS,
 *      STINGER_KINDS, SEAL_KINDS) — registering it moved no live kind's offset;
 *   3. it has NO stinger entry (ruling) and NO public variant;
 *   4. the daily run cannot draw it (run-daily-reels.sh ORDER) and publish-reels
 *      exempts it from both retention functions.
 */
// ── MKT-63: the strike overlay — a SOURCE asset (never pruned; retention only
// touches marketing_reels rows + bucket objects). Everything here is WARN, not
// FAIL: the assembler's probeStrikeOverlay runs the same floor gate and goes
// DORMANT on any defect, so a bad overlay costs the strike, never the reel.
function checkStrikeOverlay(): void {
  const name = STRIKE_OVERLAY;
  const p = join(ASSETS, name);
  if (!existsSync(p)) { add('WARN', name, 'not delivered — the MKT-63 straight strike is dormant; assembly unaffected'); return; }
  const s = streams(p);
  if (s.w !== STRIKE_SRC_W || s.h !== STRIKE_SRC_H) {
    add('WARN', name, `${s.w}x${s.h} — the sparkle mask is measured in ${STRIKE_SRC_W}x${STRIKE_SRC_H} source coords, so the assembler refuses this delivery (strike dormant). Re-measure STRIKE_MASK in strike-config for the new file.`);
    return;
  }
  if (!(s.vDur >= STRIKE_TRIM)) { add('WARN', name, `video ${s.vDur.toFixed(2)}s < the ${STRIKE_TRIM}s played window — strike dormant`); return; }
  // Action really is a strike (a black/wrong file composites as nothing).
  const peak = strikeMaxLuma(p, 0, STRIKE_TRIM, true);
  if (peak < STRIKE_PEAK_MIN) { add('WARN', name, `peak luma ${peak} in the played window (< ${STRIKE_PEAK_MIN}) — no strike action detected; the composite would be invisible`); return; }
  // Floor outside the sparkle mask: the defect class that must never reach a
  // board. The 8/19 delivery's un-masked sparkle measured Y=85 here.
  const tail = s.vDur > STRIKE_TRIM + 0.2 ? strikeMaxLuma(p, STRIKE_TRIM, s.vDur, true) : -1;
  if (tail > STRIKE_TAIL_MAX) {
    add('WARN', name, `tail luma ${tail} OUTSIDE the sparkle mask (max ${STRIKE_TAIL_MAX}) — a moved/new glyph or real haze; the assembler's probe goes dormant on this. Re-measure the delivery before trusting the strike lane.`);
    return;
  }
  add('PASS', name, `strike ${s.vDur.toFixed(2)}s @${s.w}x${s.h} · played window ${STRIKE_TRIM}s (peak ${peak}) · masked tail floor ${tail < 0 ? 'n/a' : tail} ≤ ${STRIKE_TAIL_MAX}${s.hasAudio ? ' · carries audio (baked crack, max −0.2 dB vs silent-by-design spec) — NEVER mapped: the carrier VO is the bed (MKT-63 ruling)' : ''}`);
}

function checkVerifyMidday(): void {
  const K = 'verify_midday';
  // 1. intro — pinned set of one, never in a pool
  const intro = VERIFY_MIDDAY_INTROS[0];
  const pooled = [...INTRO_ROTATION.map(v => v.file), ...VERIFY_INTROS, ...PUBLIC_INTROS];
  if (pooled.includes(intro)) add('FAIL', intro, `MKT-62 pinned intro is ALSO in a rotation/fixed pool — the standing beat is false on a routine reel. Remove it from the pool.`);
  else add('PASS', intro, 'pinned to verify_midday only — in no rotation or shared fixed set');
  const ip = exists(intro);
  if (ip) {
    const st = streams(ip);
    if (!st.hasAudio) add('FAIL', intro, 'no audio stream (intro audio is load-bearing pre-VO)');
    else if (st.vDur < INTRO_MIN || st.vDur > INTRO_MAX) add('FAIL', intro, `video ${st.vDur.toFixed(2)}s outside the ${INTRO_MIN}–${INTRO_MAX}s intro contract`);
    else add('PASS', intro, `video ${st.vDur.toFixed(2)}s · audio ${st.aDur.toFixed(2)}s — the Anchor stands; IN 0.56 / OUT 6.45 of the master`);
    if (introCandidates(K, TODAY)[0]?.file !== intro) add('FAIL', `${K} intro selection`, `resolver does not put ${intro} first for ${K} — pin broken`);
  }
  // carrier — part 1 is a set of ONE (pinned, never rotates); since 2026-09-07
  // (MKT-62/69 v5.7 pair) it may carry exactly ONE pinned continuation, which
  // must be a `_pt<N>.mp4` referenced by no other kind. The "same day" lines
  // stay false anywhere else, so both files are leak-checked against every
  // other kind's set/rest/restShort.
  const cSpec = CARRIERS[K];
  if (!cSpec) { add('FAIL', K, 'no carrier config — the assembler aborts at resolveCarrier'); }
  else {
    if (cSpec.set.length !== 1) add('FAIL', K, `carrier part 1 must be a set of ONE (is ${cSpec.set.length}) — "same day" lines are false anywhere else`);
    if (cSpec.rest.length > 1) add('FAIL', K, `carrier may carry at most ONE pinned continuation (has ${cSpec.rest.length})`);
    const pinned = [cSpec.set[0].file, ...cSpec.rest];
    for (const cf of pinned) {
      const leak = Object.entries(CARRIERS).filter(([k, v]) => k !== K && (v.set.some(x => x.file === cf) || v.rest.includes(cf) || (v.restShort ?? []).includes(cf))).map(([k]) => k);
      if (leak.length) add('FAIL', cf, `MKT-62 pinned carrier file is referenced by other kind(s): ${leak.join(', ')}`);
      else add('PASS', cf, 'referenced by verify_midday only');
    }
    const cf = cSpec.set[0].file;
    const cp = exists(cf);
    if (cp) {
      const st = streams(cp);
      if (!st.hasAudio) add('FAIL', cf, 'no audio stream — the carrier IS the VO');
      else if (cSpec.rest.length === 0) add('PASS', cf, `audio ${st.aDur.toFixed(2)}s — single-part; the body's closing holds play under the endcard audio (MKT-27/41 ruling, as on verify)`);
      else {
        const pt = cSpec.rest[0];
        const pp = exists(pt);
        if (!/_pt\d+\.mp4$/.test(pt)) add('FAIL', pt, 'continuation must be named _pt<N>.mp4 or the joiner never sees it');
        else if (!pp) add('WARN', pt, 'declared continuation missing on disk — assembler falls back to the short-carrier hum-bed path (tail plays silent)');
        else {
          const ps = streams(pp);
          if (!ps.hasAudio) add('FAIL', pt, 'continuation has no audio stream');
          else add('PASS', cf, `audio ${st.aDur.toFixed(2)}s + ${pt} ${ps.aDur.toFixed(2)}s — two-part join (${(st.aDur + ps.aDur).toFixed(2)}s) covers the two-board body's holds (MKT-69 defect); hum-bed path remains the fallback`);
        }
      }
    }
    if (CARRIER_KINDS.includes(K)) add('FAIL', K, 'listed in CARRIER_KINDS — a set of one cannot de-phase and the lane order must not move');
  }
  // endcard — pinned motion, not in any tier pool; built file present
  const fixed = FIXED_ENDCARD_MOTION[K];
  if (!fixed) add('FAIL', K, 'no FIXED_ENDCARD_MOTION entry — the kind would fall into a tier pool');
  else {
    const inPool = [...ENDCARD_MOTIONS.pro, ...ENDCARD_MOTIONS.free].some(m => m.file === fixed.file);
    if (inPool) add('FAIL', fixed.file, 'MKT-62 pinned endcard motion is ALSO in a tier pool — a routine reel could close on the rarity motion');
    else add('PASS', fixed.file, 'pinned to verify_midday only — in neither tier pool');
    const ec = ENDCARDS[K];
    if (!ec) add('FAIL', K, 'no ENDCARDS entry');
    else {
      const built = builtEndcardName(ec.out, fixed.tag);
      const bp = exists(built);
      if (bp) {
        const st = streams(bp);
        if (!Number.isFinite(st.vDur) || st.vDur < 6.5) add('FAIL', built, `video ${st.vDur?.toFixed(1)}s < 6.5s outro window`);
        else add('PASS', built, `video ${st.vDur.toFixed(1)}s · "${ec.lines[1]}"`);
      } else add('WARN', built, `not built — run npm run endcard:build ${K}`);
    }
    for (const tier of ['pro', 'free'] as const) {
      if (ENDCARD_KINDS[tier].includes(K)) add('FAIL', K, `listed in ENDCARD_KINDS.${tier} — pinned kinds must not occupy a lane slot`);
    }
  }
  // 3. no stinger, no public variant
  if (STINGERS[K]) add('FAIL', K, 'has a STINGERS entry — NO STINGER on this kind by ruling (63.8% floor-day ratio; chip identifies at frame one)');
  else add('PASS', `${K} stinger`, 'none by ruling (MKT-62 #2) — intro dissolves straight into the covered board');
  if (STINGER_KINDS.includes(K) || SEAL_KINDS.includes(K)) add('FAIL', K, 'listed in a stinger lane');
  if (CHIP_LABELS_HAS(K)) add('PASS', `${K} chip`, "TODAY'S MIDDAY DRAWS · GRADED — chips TODAY (MKT-69: both boards) (inverse of verify's rule)");
  else add('FAIL', `${K} chip`, 'no CHIP_LABELS entry — the kind would assemble with no frame-one identification and it has no stinger to fall back on');
  // 4. daily run cannot draw it; retention exempt
  const daily = readFileSync(resolve('scripts/run-daily-reels.sh'), 'utf8');
  const orderLine = daily.split('\n').find(l => /^ORDER=\(/.test(l)) ?? '';
  if (/verify_midday/.test(orderLine)) add('FAIL', 'run-daily-reels.sh', `ORDER contains verify_midday — the same-day kind must NEVER be part of reel:daily (a midday verify built on a day with no midday grading is this kind's worst failure)`);
  else add('PASS', 'run-daily-reels.sh', `ORDER=${orderLine.replace(/^ORDER=/, '')} — verify_midday absent; manual trigger only (npm run reel:verify-midday)`);
  if (!RETENTION_EXEMPT_KINDS.includes(K)) add('FAIL', K, 'not in RETENTION_EXEMPT_KINDS — the 30d prune would delete it between runs');
  else {
    const pub = readFileSync(resolve('scripts/publish-reels.ts'), 'utf8');
    const supersedeOk = /async function supersedeOlder[\s\S]{0,400}RETENTION_EXEMPT_KINDS\.includes/.test(pub);
    const pruneOk = /async function prune[\s\S]{0,600}RETENTION_EXEMPT_KINDS/.test(pub);
    if (supersedeOk && pruneOk) add('PASS', `${K} retention`, 'exempt in supersedeOlder() AND prune() (MKT-46 pattern — kind test at the top of both)');
    else add('FAIL', `${K} retention`, `exemption missing from ${!supersedeOk ? 'supersedeOlder()' : ''}${!supersedeOk && !pruneOk ? ' and ' : ''}${!pruneOk ? 'prune()' : ''}`);
  }
}

function checkVerify(): void {
  checkCarrierSet('verify');
  const c0 = exists('verif_carrier.mp4');
  if (c0) {
    // ⚠ THERE IS NO SINGLE "NEED" FOR VERIFY ANY MORE (MKT-27). This asserted a
    // flat 9.2s, which was true while the body was a fixed 6.3s. The body is now
    // 8.6-14.0s built from the row selection, so the need is bodyDur+2.9 =
    // 11.5-16.9s and preflight CANNOT know which — the body has not been
    // rendered when this runs.
    //
    // So the check stops pretending to verify coverage and verifies the two
    // things it actually can: that part 1 exists with audio at roughly its
    // declared length, and that a declared continuation joins. The coverage
    // PICTURE is reported rather than asserted, because on short days the
    // uncovered tail is a deliberate ruling and failing on it would be noise.
    // The assembler prints the real number for the day it builds.
    const resolved = resolveCarrier(ASSETS, 'verify', TODAY);
    const s = streams(resolved.path);
    const P1_FLOOR = 9.0;
    if (!s.hasAudio) add('FAIL', 'verif_carrier.mp4', 'no audio stream — it supplies the reel soundtrack after the intro');
    else if (!resolved.joined && s.aDur + 0.05 < P1_FLOOR) {
      add('FAIL', 'verif_carrier.mp4', `audio ${s.aDur.toFixed(1)}s < ${P1_FLOOR.toFixed(1)}s — part 1 is short, the opening beats go silent`);
    } else {
      // Mirrors resolveCarrier's fits-whole gate: the join is used only when the
      // day's window can take it whole.
      const bodyCovered = +(s.aDur - 2.9).toFixed(1);
      add('PASS', 'verif_carrier.mp4',
        `audio ${s.aDur.toFixed(2)}s${resolved.joined ? ` (joined: ${resolved.parts.map(p => p.split('/').pop()).join(' + ')})` : ' (part 1 alone)'}` +
        ` — fully covers a body up to ${bodyCovered.toFixed(1)}s; longer bodies play the remainder in silence, ` +
        `and on days the window cannot take the join whole the continuation is dropped (MKT-27)`);
    }
    // The SHORT sign-off slot: optional by design, so absence is a WARN with
    // its reason, never a FAIL — the lane it upgrades already ships without it.
    for (const f of CARRIERS.verify.restShort ?? []) {
      // NOT exists(): that helper FAILs on absence, and the short slot is
      // optional by design — absence is a WARN with its budget-gated reason.
      if (!existsSync(join(ASSETS, f))) {
        add('WARN', f, 'declared but not delivered (budget-gated) — 0-straight days close in ~5.7s of silence until it lands');
        continue;
      }
      const e = join(ASSETS, f);
      const ss = streams(e);
      if (!ss.hasAudio) add('FAIL', f, 'no audio stream — the short sign-off IS audio');
      else if (ss.aDur > 5.0) add('FAIL', f, `audio ${ss.aDur.toFixed(2)}s — the short slot exists to fit windows the 16.02s full join cannot; trim to speech (~3.0s), master kept, same convention as verif_carrier_pt2`);
      else add('PASS', f, `audio ${ss.aDur.toFixed(2)}s — short sign-off; used when the full join cannot fit the day's window`);
    }
  }
  // MKT-19 — verify's endcard rotates too, and this was the eighth reader: a
  // hardcoded `verif_endcard.mp4`, the same literal the verify assembler used
  // twice. Left alone it would have validated the unversioned build while the
  // assembler read a motion-tagged one — a green preflight on a file the run
  // never opens, on the single reel whose job is to catch failures. Verify never
  // beds (its soundtrack is verif_carrier), so needsBed is false.
  // MKT-40: verify_public closes on its own endcard matrix (free motions,
  // shared-band lockup) — same validation, same rotation semantics.
  for (const vKind of ['verify', 'verify_public']) {
    const kCands = endcardCandidates(ASSETS, vKind, TODAY, false) ?? [];
    for (const c of kCands) {
      const e = exists(c.name);
      if (!e) {
        if (!c.legacy) add('WARN', c.name, `not built — ${c.motion.label} drops from ${vKind}'s rotation on the days it comes up. Run npm run endcard:build ${vKind}`);
        continue;
      }
      const s = streams(e);
      if (!Number.isFinite(s.vDur) || s.vDur < 6.5) add('FAIL', c.name, `video ${s.vDur?.toFixed(1)}s < 6.5s outro window (MKT-31 addendum)`);
      else add('PASS', c.name, `video ${s.vDur.toFixed(1)}s (first 6.5s used as the outro + tail frame for the legacy open; audio not used)`);
      if (s.h < 1920) add('WARN', c.name, `${s.w}x${s.h} — will be upscaled to 1080x1920`);
    }
    if (vKind === 'verify_public') {
      const kPick = kCands.find(c => existsSync(join(ASSETS, c.name)));
      add(kPick ? 'PASS' : 'FAIL', 'verify_public endcard selection',
        kPick ? `today (${TODAY}): ${kPick.name}` : `no verify_public endcard resolves — run npm run endcard:build verify_public`);
    }
  }
  const cands = endcardCandidates(ASSETS, 'verify', TODAY, false) ?? [];
  const pick = cands.find(c => existsSync(join(ASSETS, c.name)));
  add(
    pick ? 'PASS' : 'FAIL',
    'verify endcard selection',
    pick
      ? `today (${TODAY}): ${pick.name} [${pick.motion.label}] — supplies the close and, on the legacy path, the fallback open frame`
      : `nothing resolves — tried ${cands.map(c => c.name).join(', ')}. Run npm run endcard:build verify`,
  );
}

// MKT-11: panels render INSIDE the app's pick-detail modal during capture, so
// they are not a video layer — what must hold is that the app can load them
// (published under public/) and that their copy is still cleared. Clearance is
// manual and PINNED TO THE FILE HASH, because no OCR exists in-env and OCR
// misses stylized type; a changed PNG voids clearance here rather than shipping.
function checkPanels(): void {
  let usableCount = 0;
  for (const p of PANELS) {
    const src = sourcePath(ASSETS, p);
    if (!existsSync(src)) {
      // Non-blocking by contract: the app drops it from the rotation.
      add('WARN', p.file, `not delivered — dropped from the rotation (${p.label})`);
      continue;
    }
    const cl = clearanceFor(p);
    if (!cl?.sha256) {
      add('FAIL', p.file, 'no clearance hash pinned — review the copy, then run npm run panel:build -- --print-hashes');
      continue;
    }
    const actual = sha256(src);
    if (actual !== cl.sha256) {
      add('FAIL', p.file, `artwork changed since clearance ${cl.cleared} (hash ${actual.slice(0, 12)}… ≠ ${cl.sha256.slice(0, 12)}…) — re-review the copy and re-pin the hash`);
      continue;
    }
    const built = builtPath(ASSETS, p);
    if (!existsSync(built)) {
      add('WARN', p.file, `cleared but not built — run npm run panel:build (app drops it from the rotation until then)`);
      continue;
    }
    // ⚠ THE HOLE IN THE MIDDLE OF THE CLEARANCE CHAIN, found 2026-07-29 by
    // walking into it. The chain was: source hash == pinned hash (clearance),
    // and bucket bytes == built bytes (delivery). Both passed, and the artwork
    // being SERVED was still the old copy — because nothing checked that the
    // build was produced from the source that got cleared. Re-pinning a hash
    // without rebuilding therefore produced a fully green preflight while every
    // subscriber still read the superseded panel.
    //
    // FAIL, not WARN: a stale build means the cleared copy is not the copy on
    // screen, which is a clearance violation rather than a missing artifact —
    // and clearance failures are FAILs everywhere else in this function.
    // mtime rather than a content hash because the build re-encodes (crop,
    // feather, resize), so built bytes never equal source bytes by design;
    // freshness is the only comparable property. Same staleness test the
    // carrier join cache uses.
    if (statSync(built).mtimeMs < statSync(src).mtimeMs) {
      add('FAIL', p.file, `built artwork is OLDER than the cleared source — the copy that was reviewed is NOT the copy being served. Run npm run panel:build to rebuild and upload.`);
      continue;
    }
    const [w, h] = probe(built, `-select_streams v:0 -show_entries stream=width,height -of csv=p=0`).split(',').map(Number);
    if (w !== PANEL_W) { add('FAIL', p.file, `built ${w}x${h} — width must be ${PANEL_W}`); continue; }
    usableCount++;
    add('PASS', p.file, `${w}x${h} · cleared ${cl.cleared} · ${p.label}`);
  }
  if (usableCount === 0) {
    add('WARN', 'panels', 'none usable — the modal renders without a panel');
    return;
  }
  if (rotationDegenerate(usableCount)) {
    add('WARN', 'panels', `${usableCount} panels with a ${MODAL_COUNT}-modal stride cycles through only a couple of distinct subsets — add or remove one for daily variety`);
  }
  // On-disk presence is NOT enough: the APP loads panels from the public
  // `app-panels` bucket, so a panel can be built locally and still be missing
  // or stale in the bucket — in which case every user sees an empty slot and
  // nothing errors. Compare the served bytes against the local build.
  const usable = available(ASSETS).usable;
  const probeUrl = panelUrl(usable[0]?.file ?? '');
  if (!probeUrl) {
    add('WARN', 'panels', 'EXPO_PUBLIC_SUPABASE_URL not set — cannot verify the bucket; the app resolves panel URLs from it at runtime');
  } else if (httpProbe(probeUrl).code === 0) {
    add('WARN', 'panels', `${PANEL_BUCKET} bucket unreachable — cannot verify what the app will serve`);
  } else {
    let served = 0;
    for (const p of usable) {
      const u = panelUrl(p.file)!;
      const r = httpProbe(u);
      const localBytes = statSync(builtPath(ASSETS, p)).size;
      if (r.code !== 200) add('FAIL', p.file, `bucket returned HTTP ${r.code} — every user would see an empty panel slot and nothing would error`);
      else if (!r.type.startsWith('image/')) add('FAIL', p.file, `bucket served content-type "${r.type}" — not an image`);
      else if (Math.abs(r.len - localBytes) > 1024) add('FAIL', p.file, `bucket copy is ${r.len} bytes but the local build is ${localBytes} — STALE, re-run npm run panel:build to republish`);
      else served++;
    }
    if (served === usable.length) add('PASS', 'panels', `all ${served} served from the ${PANEL_BUCKET} bucket and byte-matching the local build`);
  }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const seq = panelSequence(today, usable);
  add('PASS', 'panels', `today's sequence: ${seq.map((p, i) => `${i + 1}·${p.label}`).join('  ')}`);
}

// MKT-07: smoke-render the slate stamp so a broken renderer (moved font files,
// playwright update) fails HERE instead of aborting the daily assembly.
function checkStamp(): void {
  const name = 'render-reel-stamp';
  const probePng = join(tmpdir(), 'reel-stamp-probe.png');
  try {
    execSync(`npx tsx scripts/render-reel-stamp.ts drop 20260101 ALL-DAY "${probePng}"`, { stdio: 'pipe' });
    const [w, h, fmt] = probe(probePng, `-select_streams v:0 -show_entries stream=width,height,pix_fmt -of csv=p=0`).split(',');
    if (w !== '1080' || h !== '1920') return add('FAIL', name, `probe stamp is ${w}x${h} — expected 1080x1920`);
    if (!fmt.includes('rgba')) return add('FAIL', name, `probe stamp pix_fmt ${fmt} — transparency lost, chip would blank the frame`);
    add('PASS', name, 'probe stamp rendered 1080x1920 rgba (JetBrains Mono loaded)');
  } catch (e) {
    add('FAIL', name, `stamp renderer errored — ${String((e as any).stderr ?? e).slice(0, 200)}`);
  } finally {
    try { execSync(`rm -f "${probePng}"`); } catch { /* best-effort */ }
  }
}

/**
 * MKT-12: a stinger that is configured-and-enabled but never built assembles
 * SILENTLY without branding (probeStinger never throws, by design). That is the
 * right runtime behaviour and the wrong preflight behaviour — the daily run
 * would just quietly lose the brand beat — so surface it here.
 */
/**
 * MKT-19 — validate every motion in every set, and guard the empty-set edge.
 *
 * Two jobs. First, the same reasoning as the intro set: with rotation a
 * defective member is worse than a missing one, because it degrades a day
 * quietly. Second, and this is the one that can only bite at 08:29 on a
 * short-carrier morning: the bed-aware resolver filters to bed-viable motions
 * when a hum bed is needed, and if a whole TIER has none the filtered set is
 * empty. It currently falls back to the incumbent, which only helps because the
 * pro incumbent happens to have a usable bed — luck, not a guarantee, and it
 * evaporates the day the incumbent is replaced. So assert it here, where it is
 * cheap, rather than discovering it there.
 */
function checkMotions(): void {
  const meta = readMotionMeta(ASSETS);
  // A held motion is a deliberate exemption, not a defect — report it with
  // its reason so the hold stays visible instead of reading as a stray.
  // MKT-49: sourced from every registry rather than the one seal file, so a
  // hold on any future member (seal variant, endcard motion) reports the same
  // way without this loop needing to know it exists.
  const held = heldMotionReasons();
  for (const f of allMotionFiles()) {
    const p = join(ASSETS, f);
    if (held[f]) {
      add('WARN', f, `REGISTERED BUT HELD — ${held[f]}`);
      continue;
    }
    if (!existsSync(p)) { add('WARN', f, 'not delivered — drops from its rotation; the resolver falls back'); continue; }
    if (statSync(p).size < 100_000) { add('FAIL', f, `${statSync(p).size} bytes — placeholder/corrupt`); continue; }
    const st = streams(p);
    if (!st.hasAudio) { add('FAIL', f, 'no audio stream — motion audio is load-bearing (stinger impact / endcard crack)'); continue; }
    const m = meta[f];
    const bedNote = m ? (m.bedUsable ? `bed ok @ ${m.bedRms}dB` : 'NO BED — drops on hum-bed days only') : 'bed not yet derived (run endcard:build)';
    add('PASS', f, `video ${st.vDur.toFixed(2)}s · audio ${st.aDur.toFixed(2)}s · ${bedNote}`);
    if (st.h < 1920) add('WARN', f, `${st.w}x${st.h} — will be upscaled to 1080x1920`);
  }
  // The empty-set guard, per tier.
  for (const tier of ['pro', 'free'] as const) {
    const set = ENDCARD_MOTIONS[tier];
    const delivered = set.filter(m => existsSync(join(ASSETS, m.file)));
    const viable = delivered.filter(m => meta[m.file]?.bedUsable !== false);
    if (!delivered.length) {
      add('FAIL', `${tier} endcard motions`, 'no motion in this tier is delivered — reels of this tier cannot close');
    } else if (!viable.length) {
      add('FAIL', `${tier} endcard motions`, `NONE of the ${delivered.length} delivered motions has a usable hum bed. A short carrier on a ${tier}-tier kind would leave the bed-aware resolver with an empty set and abort the run. Deliver a motion with a level-steady pre-crack window, or keep ${tier} carriers wall-to-wall.`);
    } else {
      add('PASS', `${tier} endcard motions`, `${viable.length}/${delivered.length} bed-viable (${viable.map(m => m.tag).join(', ')}) — short-carrier days can always resolve a close`);
    }
  }
}

function checkStingers(): void {
  for (const [variant, cfg] of Object.entries(STINGERS)) {
    if (!cfg.enabled) continue;
    // MKT-19: every built member of the rotation, plus the unversioned build
    // while it survives as the resolver's last resort. Checking only today's
    // pick would validate one of three files and call the set healthy.
    for (const m of stingerMotionSetFor(variant)) checkOneStinger(variant, cfg, builtStingerName(variant, m.tag), m.label);
    if (existsSync(join(ASSETS, stingerFile(variant)))) checkOneStinger(variant, cfg, stingerFile(variant), null);

    const cands = stingerCandidates(variant, TODAY);
    const pick = cands.find(c => existsSync(join(ASSETS, c.name)));
    add(
      pick ? 'PASS' : 'WARN',
      `${variant} stinger selection`,
      pick
        ? `today (${TODAY}): ${pick.name} [${pick.motion ? pick.motion.label : 'unversioned build'}]`
        : `nothing built (tried ${cands.map(c => c.name).join(', ')}) — the reel assembles without the branded beat. Run npm run stinger:build ${variant}`,
    );
  }
}

function checkOneStinger(variant: string, cfg: (typeof STINGERS)[string], file: string, label: string | null): void {
  const p = join(ASSETS, file);
  if (!existsSync(p)) {
    add('WARN', file, `not built — ${label ?? 'the unversioned build'} drops from ${variant}'s rotation on the days it comes up. Run npm run stinger:build ${variant}`);
    return;
  }
  if (statSync(p).size < 100_000) { add('FAIL', file, `${statSync(p).size} bytes — placeholder/corrupt`); return; }
  const s = streams(p);
  if (!Number.isFinite(s.vDur) || s.vDur < STINGER_DUR - 0.05) {
    add('FAIL', file, `video ${s.vDur?.toFixed(1)}s < the ${STINGER_DUR}s window the assembler trims to`);
  } else if (!s.hasAudio) {
    add('FAIL', file, 'no audio stream — the stinger impact is load-bearing');
  } else {
    add('PASS', file, `video ${s.vDur.toFixed(1)}s · "${cfg.lines[1]}"${label ? ` · ${label}` : ''} — adds ${(STINGER_DUR - INTRO_XFADE).toFixed(1)}s to ${variant}`);
  }
}

/**
 * MKT-13: every scope × variant the assemblers can build.
 *
 * DORMANT-SAFE, same contract as the MKT-08 intro and MKT-09 parts: a scope with
 * NO assets delivered is a note, not a failure — otherwise adding the session
 * registry would have started failing the daily All-Day preflight for assets
 * nobody has yet. A scope with SOME assets is checked in full, so a half
 * delivery is still a loud FAIL rather than a silent half-reel.
 */
// MKT-90 — THE PRO ROOM SEAL: the strings lint at tier 4 and both session Pro
// kinds carry the room on chip + stinger (allday_pro must NOT — its body is
// the free room's full board).
function checkProRoom(): void {
  const lint = lintProRoomStrings();
  if (lint.ok) add('PASS', 'pro-room', `seal "${PRO_ROOM_STAMP_EYEBROW}" · brand line "${PRO_BOARD_BRAND_LINE}" — tier-4 lint clean; live from ${PRO_ROOM_FROM}`);
  else add('FAIL', 'pro-room', `string lint: ${lint.problems.join(' · ')}`);
  for (const k of SEALED_KINDS) {
    if (!/^PRO ROOM · /.test(CHIP_LABELS[k]?.text ?? '')) add('FAIL', `${k} chip`, 'MKT-90: the session Pro chip must open PRO ROOM · (the thumbnail names the room)');
    if (!/MEMBERS' BOARD$/.test(STINGERS[k]?.lines[1] ?? '')) add('FAIL', `${k} stinger`, "MKT-90: the session Pro stinger headline is MEMBERS' BOARD");
  }
  if (/PRO ROOM/.test(CHIP_LABELS.allday_pro?.text ?? '') || /MEMBERS' BOARD/.test(STINGERS.allday_pro?.lines[1] ?? '')) add('FAIL', 'allday_pro', 'MKT-90: allday_pro must NOT carry the seal — its body is allday_free\'s full board (SOCIAL-13)');
}

function checkScopes(): void {
  for (const scope of SCOPES) {
    for (const v of REEL_SCOPES[scope].variants) {
      const kind = reelKind(scope, v);
      // MKT-20: resolve from the registry, never compose — a kind whose
      // incumbent is absent but whose rotation members are present still has a
      // carrier, and verify's file is `verif_carrier.mp4`.
      // ⚠ A KIND THE ASSEMBLER WILL ATTEMPT MUST HAVE A CARRIER CONFIG. This is
      // the gap that broke the daily run on 2026-07-29: `free` was added to the
      // midday/evening scope variants without a CARRIERS entry, so preflight
      // reported "dormant, 0 fail" — a missing config read as "no assets
      // delivered yet" — while `resolveCarrier` process.exit(1)'d at assembly,
      // AFTER the pro variant had already built and published.
      //
      // Dormant and unconfigured are NOT the same state. Dormant means the
      // registry knows about this kind and its files have not arrived; missing
      // config means the assembler will abort the moment it reaches this kind.
      // Every scope variant here is one the assembler WILL try to build, so a
      // missing entry is a hard FAIL rather than a note.
      if (!CARRIERS[kind]) {
        add('FAIL', kind, `registered as a scope variant but has NO carrier config — resolveCarrier aborts the run at this kind (after earlier variants have already built and published). Add it to CARRIERS in carrier-config.ts, or remove the variant from reel-scopes.ts until its carrier exists.`);
        continue;
      }
      const hasCarrier = CARRIERS[kind].set.some(cv => existsSync(join(ASSETS, cv.file)));
      // MKT-19: same fix — resolve, do not construct (see checkSlateEndcard).
      const ecSpec = ENDCARDS[kind];
      const hasEndcard = Boolean(ecSpec) && (
        existsSync(join(ASSETS, ecSpec.out)) ||
        endcardMotionSetFor(kind).some(m => existsSync(join(ASSETS, builtEndcardName(ecSpec.out, m.tag))))
      );
      if (!hasCarrier && !hasEndcard) {
        add('PASS', kind, `no assets delivered — dormant (npm run reel:${scope} would abort until a carrier + endcard land)`);
        continue;
      }
      const carrier = checkSlateCarrier(kind);
      checkSlateEndcard(kind, carrier);
    }
  }
}

/**
 * MKT-16 — a PUBLIC kind may not publish without its stored Q1/Q2 record:
 * who looked, at what density, and the classes searched (fabricated numerals ·
 * misspelled brand vocabulary · currency and gain framing · rendered dates ·
 * reconstructable values). The record is a property of the KIND's capture
 * pipeline, kept in assets/marketing/_public_gate_records.json and committed
 * with the change that registers the kind. Missing or hollow → hard FAIL,
 * because a public reel with no recorded inspection is exactly the
 * green-check-adjacent-to-the-real-thing failure this lane keeps paying for.
 * Classes guaranteed by code rather than by looking must SAY so in `basis` —
 * an inspection record that silently mixes the two overstates what was seen.
 */
const GATE_RECORDS_FILE = '_public_gate_records.json';
function checkPublicGateRecords(): void {
  const publicKinds = SCOPES.flatMap(scope =>
    REEL_SCOPES[scope].variants
      .filter(v => captureModeFor(scope, v) === 'public')
      .map(v => reelKind(scope, v)),
  );
  // MKT-40: verify_public lives OUTSIDE the scope registry (the verify
  // pipeline is its own renderer/assembler pair), so it must be named here
  // explicitly — deriving public kinds from REEL_SCOPES alone would leave
  // the one non-slate public kind ungated, which is precisely the
  // green-check-adjacent failure this check exists to prevent.
  publicKinds.push('verify_public');
  // MKT-79: record_public is the third public kind, also outside the scope
  // registry (its own renderer/assembler pair) — named explicitly for the
  // same reason.
  publicKinds.push(RECORD_KIND);
  if (publicKinds.length === 0) return;
  const p = join(ASSETS, GATE_RECORDS_FILE);
  let records: Record<string, { who?: string; density?: string; classes?: Record<string, string>; basis?: string }> = {};
  if (existsSync(p)) {
    try { records = JSON.parse(readFileSync(p, 'utf8')); } catch { /* handled below as missing */ }
  }
  for (const kind of publicKinds) {
    const r = records[kind];
    if (!r || !r.who || !r.density || !r.classes || Object.keys(r.classes).length < 5) {
      add('FAIL', kind, `public kind has no stored Q1/Q2 gate record (${GATE_RECORDS_FILE}) — who looked, at what density, and all five classes searched are required before this kind may publish.`);
    } else {
      add('PASS', kind, `Q1/Q2 gate record present (${r.who.slice(0, 60)}${r.who.length > 60 ? '…' : ''}; ${Object.keys(r.classes).length} classes).`);
    }
  }
}

/**
 * MKT-49 — does the schedule actually vary, or is every asset valid and the
 * rotation still on a short loop?
 *
 * Every other check here answers "is this asset usable". None answered "will a
 * viewer see the same arrangement twice this week", which is how the 2026-08-06
 * repetition was found — by watching, not by preflight. Warnings only: a short
 * cycle degrades the drop, it never breaks an assembly.
 */
function checkRotationHealth(): void {
  const kinds = dailyKinds();
  for (const lane of LANES) {
    const r = laneReport(lane, TODAY, 1, kinds);
    if (!r.rotating.length) {
      add('PASS', `${lane.name} rotation`, `no rotating kind — every consumer is pinned by ruling`);
      continue;
    }
    const pools = [...new Set(r.rotating.map(k => r.poolSizes[k]))].sort((a, b) => a - b).join('/');
    const cycle = r.period ? `${r.period}-day cycle` : 'no fixed cycle';
    const recur = r.minGap
      ? `closest identical arrangement ${r.minGap}d apart (${r.minGapAt?.[0]} → ${r.minGapAt?.[1]})`
      : 'never repeats a full arrangement';
    const detail = `${r.rotating.length} rotating kinds · pool ${pools} · ${cycle} · ${recur}`;

    // Driven by minGap, not period — see the LaneReport.minGap note for why the
    // period alone stopped being a sufficient signal.
    if (r.minGap && r.minGap < PERIOD_WARN_BELOW) {
      const forever = r.period && r.period === r.minGap
        ? ` and it does so on a FIXED ${r.period}-day cycle, without end`
        : ' (isolated — the schedule has no fixed cycle)';
      add('WARN', `${lane.name} rotation`, `${detail} — a daily viewer sees the same arrangement twice inside a week${forever}. Widen the pool or de-correlate the schedule.`);
    } else {
      add('PASS', `${lane.name} rotation`, detail);
    }

    const day = r.rows[0];
    for (const rep of day.repeated) {
      if (!lane.sharedPool) {
        add('WARN', `${lane.name} rotation`, `today ${rep.member} — ${rep.times} rotating kinds sit at the same set position, i.e. moving in lockstep`);
        continue;
      }
      // ⚠ DIAGNOSE, DO NOT ASSUME MORE ASSETS. A collision on a shared pool has
      // two quite different causes and the earlier message asserted the first
      // one unconditionally — telling the operator to generate 9 endcard
      // motions when the actual free-tier collision is a spread-axis defect
      // that no number of new assets would fix.
      const drewIt = kinds.filter(k => lane.poolSize(k) > 1 && lane.pick(k, TODAY) === rep.member);
      const pool = Math.max(...drewIt.map(k => lane.poolSize(k)));
      // Consumers competing for THIS member's pool — i.e. same pool size, since
      // the endcard lane's two tiers draw from separate pools of their own.
      const competing = r.rotating.filter(k => lane.poolSize(k) === pool).length;
      const why = pool < competing
        ? `pool of ${pool} serving ${competing} kinds — forced; ${competing} members needed for a distinct one each`
        : `pool of ${pool} is large enough for its ${competing} kinds, so this is NOT an asset shortage — the lane's spread axis maps two kinds to the same offset. Check the kind list feeding laneIndex for this lane`;
      add('WARN', `${lane.name} rotation`, `today ${rep.member} plays on ${drewIt.join(' + ')} — ${why}`);
    }
  }

  // Per-kind combination depth — how much variety a single room's follower
  // actually gets, which no per-lane number can show.
  //
  // ⚠ Reports DISTINCT arrangements, not the repeat period. They coincide only
  // under a fixed walk; after MKT-49's reshuffle a kind with four arrangements
  // can cycle them for years without repeating, and printing that period as
  // "distinct" claims variety the assets do not have.
  const combos = dailyKinds()
    .map(k => ({ k, n: comboDistinct(k, TODAY) }))
    .sort((a, b) => a.n - b.n);
  // A kind with fewer arrangements than a fortnight of drops is thin no matter
  // how well the schedule spaces them — that is an ASSET finding, not a
  // scheduling one, and it is the only lever left for the pinned kinds.
  const thin = combos.filter(c => c.n < 14);
  add(thin.length ? 'WARN' : 'PASS', 'rotation depth',
    `distinct full arrangements per kind — ${combos.map(c => `${c.k} ${c.n}`).join(' · ')}` +
    (thin.length ? ` — ${thin.map(c => c.k).join(', ')} below a fortnight; every lane they use is pinned by ruling, so only new assets move these` : ''));
}

// Intro FIRST — it sets INTRO_ACTIVE, which shifts the carrier VO window.
INTRO_ACTIVE = checkIntros();
/**
 * MKT-77 (2026-09-09) — the free session CTA cut (midday_free / evening_free).
 * Asserts the SOURCE-LEVEL invariants the assembler relies on, so the first
 * morning fails here and not at 8:14 AM:
 *   · every CTA kind is a REDACTED free session body (SOCIAL-13: allday_free is
 *     pure value and must never be listed);
 *   · the board hold shows the grid STILL only (CTA_BOARD_DUR ≤ GRID_DUR);
 *   · the CTA endcard matrix is built for every free motion, and its copy is
 *     IDENTICAL across the CTA kinds (a Midday/Evening divergence is the defect
 *     nobody notices for weeks) and tier-2 clean;
 *   · the pt2 voice fits WHOLE: last word + fade inside the voice window
 *     (CTA_BOARD_DUR + CTA_VO_LEAD + the 1.1s overlap allowance), and the pt2
 *     file has not been re-delivered since its last-word measurement;
 *   · the hook-card copy is tier-2 clean.
 */
function checkCtaCut(): void {
  const voiceBudget = +(CTA_BOARD_DUR + CTA_VO_LEAD + 1.1).toFixed(2);
  if (CTA_BOARD_DUR > GRID_DUR) add('FAIL', 'CTA_BOARD_DUR', `${CTA_BOARD_DUR}s exceeds the grid still (${GRID_DUR}s) — the CTA cut would show modal frames`);
  else add('PASS', 'CTA_BOARD_DUR', `${CTA_BOARD_DUR}s covered board ≤ ${GRID_DUR}s grid still · reel ≈ ${(HOOK_DUR + CTA_BOARD_DUR + 6.5).toFixed(1)}s · voice budget ${voiceBudget}s`);
  for (const s of [CTA_HOOK_COPY.eyebrow, ...CTA_HOOK_COPY.big, CTA_HOOK_COPY.sub]) {
    const bad = lintCaption(s, 2).violations.filter(x => x.blocking);
    if (bad.length) add('FAIL', `cta hook "${s}"`, `tier-2 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`);
  }
  // MKT-80: the public board-segment stamp eyebrow is a TIER-1 string that
  // ships automatically from PUBLIC_STAMP_HOOK_FROM — lint it every run so the
  // flip morning cannot be the first time it is checked.
  {
    const bad = lintCaption(PUBLIC_STAMP_HOOK_EYEBROW, 1).violations.filter(x => x.blocking);
    if (bad.length || /\d{3}/.test(PUBLIC_STAMP_HOOK_EYEBROW)) add('FAIL', `stamp hook "${PUBLIC_STAMP_HOOK_EYEBROW}"`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ') || '3-digit run'}`);
    else if (!/^\d{8}$/.test(PUBLIC_STAMP_HOOK_FROM)) add('FAIL', 'PUBLIC_STAMP_HOOK_FROM', `"${PUBLIC_STAMP_HOOK_FROM}" is not YYYYMMDD — the stamp hook would never flip (or flip immediately)`);
    else add('PASS', 'stamp hook (MKT-80)', `"${PUBLIC_STAMP_HOOK_EYEBROW}" tier-1 clean · allday_public board segment from ${PUBLIC_STAMP_HOOK_FROM}`);
  }
  let ctaLinesRef: string | null = null;
  for (const K of CTA_CUT_KINDS) {
    const [scope, variant] = K.split('_');
    const mode = captureModeFor(scope as any, variant as any);
    if (mode !== 'redacted') add('FAIL', K, `CTA-cut kind but its body mode is "${mode}" — the cut applies to REDACTED bodies only (SOCIAL-13)`);
    const ec = ENDCARDS[K];
    if (!ec?.cta) { add('FAIL', K, 'no ENDCARDS[kind].cta lockup — the CTA cut cannot close'); continue; }
    const sig = ec.cta.lines.join(' | ');
    if (ctaLinesRef == null) ctaLinesRef = sig;
    else if (sig !== ctaLinesRef) add('FAIL', K, `CTA endcard copy differs from the other CTA kind — the two must be IDENTICAL by order (MKT-77 item 5)`);
    for (const line of ec.cta.lines) {
      const bad = lintCaption(line, 2).violations.filter(x => x.blocking);
      if (bad.length) add('FAIL', `${K} cta endcard "${line}"`, `tier-2 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`);
    }
    const missing = endcardMotionSetFor(K).map(m => builtEndcardName(ec.cta!.out, m.tag)).filter(n => !exists(n));
    if (missing.length) add('FAIL', K, `CTA endcard(s) not built: ${missing.join(', ')} — run npm run endcard:build ${K}`);
    else add('PASS', `${K} cta endcards`, `${endcardMotionSetFor(K).length} built (one per free motion)`);
    // the measured voices (MKT-77 pt2, MKT-78 cta) — every registered entry
    // is checked, not only the default, so a switch never lands on a stale one.
    const rest = carrierRest(K);
    const voices = CTA_VOICE_FILES[K] ?? {};
    if (!rest.length) add('FAIL', K, 'declares no continuation — --cta-voice=pt2 cannot resolve');
    if (!voices.pt2 || voices.pt2.file !== rest[0]) add('FAIL', K, `CTA_VOICE_FILES.pt2 missing or not ${rest[0]} — measure the last word and record it`);
    if (!voices[CTA_VOICE_DEFAULT as 'pt2' | 'cta'] && (CTA_VOICE_DEFAULT === 'pt2' || CTA_VOICE_DEFAULT === 'cta')) add('FAIL', K, `CTA_VOICE_DEFAULT '${CTA_VOICE_DEFAULT}' has no registered file for this kind`);
    for (const [opt, meas] of Object.entries(voices)) {
      if (!meas) continue;
      const p = exists(meas.file);
      if (!p) { add('FAIL', meas.file, `${opt} voice missing`); continue; }
      const mtime = statSync(p).mtime.toISOString().slice(0, 10);
      if (mtime > meas.measuredAt) add('FAIL', meas.file, `re-delivered ${mtime}, after the last-word measurement (${meas.measuredAt}) — re-measure and update CTA_VOICE_FILES`);
      const d = audioDur(p);
      if (Math.abs(d - 10.005) > 0.02) add('WARN', meas.file, `${d.toFixed(3)}s — not the 10.005s master length (convention for standalone voices; the assembler discards past voiceSpan, but a SHORTER file pulls its own fade earlier: voiceSpan = min(dur − 0.1, budget))`);
      const need = +(meas.lastWord + 0.3).toFixed(2);
      if (need > voiceBudget) add('FAIL', meas.file, `last word ${meas.lastWord}s + 0.3s fade = ${need}s exceeds the ${voiceBudget}s voice budget`);
      else add('PASS', `${K} cta voice [${opt}${opt === CTA_VOICE_DEFAULT ? ', DEFAULT' : ''}]`, `${meas.file} last word ${meas.lastWord}s (+0.3 fade) inside the ${voiceBudget}s budget · margin ${(voiceBudget - need).toFixed(2)}s`);
    }
  }
  // SOCIAL-13 binding, stated as a check rather than assumed.
  if (CTA_CUT_KINDS.includes('allday_free')) add('FAIL', 'allday_free', 'listed in CTA_CUT_KINDS — the All-Day free drop is PURE VALUE (SOCIAL-13), never a CTA cut');
  else add('PASS', 'allday_free', `not a CTA kind (SOCIAL-13 pure value; body mode ${captureModeFor('allday', 'free')})`);
}

/**
 * MKT-79 (2026-09-11) — record_public, THE DAILY TRACK RECORD REEL. Asserts
 * the source-level invariants the renderer/assembler rely on, so the first
 * 7pm post fails here and not at assembly:
 *   · the anatomy adds up (card + body + dissolve + endcard = RECORD_TOTAL);
 *   · the hook copy is tier-1 clean with no 3-digit run;
 *   · the endcard entry exists, is FREE-tier, its matrix is built, a bed-
 *     viable motion resolves today (the bed is always needed on this kind);
 *   · the kind sits in ENDCARD_KINDS.free AHEAD of the dormant publics;
 *   · every caption template AND the fallback lint tier-1 clean on a sample
 *     context, with no 3-digit run; the YouTube 6/3 set is present;
 *   · the registered voice (if any) exists, was measured after its last
 *     delivery, and its last word is inside the budget — else "bed";
 *   · run-daily-reels.sh ORDER contains `record` (daily by ruling);
 *   · KIND_UI in ReelsView carries the kind (the MKT-13 crash class).
 * The stat gates themselves (three-digit assert, count gate, all-matched
 * reject) live in the renderer/assembler — they need the day's data.
 */
function checkRecordPublic(): void {
  const K = RECORD_KIND;
  const sum = +(HOOK_DUR + RECORD_BODY_DUR + RECORD_END_DISSOLVE + RECORD_CARD).toFixed(2);
  if (sum !== RECORD_TOTAL) add('FAIL', K, `anatomy does not add up: ${HOOK_DUR}+${RECORD_BODY_DUR}+${RECORD_END_DISSOLVE}+${RECORD_CARD} = ${sum} ≠ RECORD_TOTAL ${RECORD_TOTAL}`);
  else add('PASS', `${K} anatomy`, `card ${HOOK_DUR}s → body ${RECORD_BODY_DUR}s → dissolve ${RECORD_END_DISSOLVE}s → endcard ${RECORD_CARD}s = ${RECORD_TOTAL}s · furniture ${((RECORD_FURNITURE / RECORD_TOTAL) * 100).toFixed(1)}% (evidence-reel number) · window ${RECORD_WINDOW_DAYS} days · stats asserted ≤ ${RECORD_STAT_MAX}`);
  if (RECORD_WINDOW_DAYS !== 30) add('FAIL', K, `RECORD_WINDOW_DAYS is ${RECORD_WINDOW_DAYS} — the hook card says 30 DAYS and the strip has 30 tiles`);
  for (const str of [RECORD_HOOK_COPY.eyebrow, ...RECORD_HOOK_COPY.big, RECORD_HOOK_COPY.sub]) {
    const bad = lintCaption(str, 1).violations.filter(x => x.blocking);
    if (bad.length) add('FAIL', `${K} hook "${str}"`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`);
    if (/\d{3}/.test(str)) add('FAIL', `${K} hook "${str}"`, '3-digit run on a public card');
  }
  // 9/21 — the body line in both P2 forms, and the three-row scope labels.
  for (const str of [...RECORD_BODY_LINES, ...RECORD_BODY_LINES_P2, ...Object.values(RECORD_THREE_ROW.labels)]) {
    const bad = lintCaption(str, 1).violations.filter(x => x.blocking);
    if (bad.length) add('FAIL', `${K} body "${str}"`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`);
    if (/\d{3}/.test(str)) add('FAIL', `${K} body "${str}"`, '3-digit run on a public body');
  }
  const stackBottom = RECORD_THREE_ROW.blockTop + 2 * RECORD_THREE_ROW.blockPitch + RECORD_THREE_ROW.rows * RECORD_THREE_ROW.tile + (RECORD_THREE_ROW.rows - 1) * RECORD_THREE_ROW.gap;
  if (RECORD_THREE_ROW.blockTop - RECORD_THREE_ROW.label - 14 < 420 || stackBottom > 1500) add('FAIL', `${K} three-row`, `stack ${RECORD_THREE_ROW.blockTop}→${stackBottom} leaves the 1:1 keep band (420–1500)`);
  else add('PASS', `${K} three-row fit`, `blocks ${RECORD_THREE_ROW.blockTop}→${stackBottom} inside the keep band · tile ${RECORD_THREE_ROW.tile}px (≈${Math.round(RECORD_THREE_ROW.tile * 380 / 1080)}px at feed width)`);
  // endcard
  const ec = ENDCARDS[K];
  if (!ec) add('FAIL', K, 'no ENDCARDS entry — the assembler aborts at resolveEndcard');
  else {
    if (tierFor(K) !== 'free') add('FAIL', K, `tierFor = ${tierFor(K)} — public kinds are FREE-tier`);
    for (const line of ec.lines) {
      const bad = lintCaption(line, 1).violations.filter(x => x.blocking);
      if (bad.length) add('FAIL', `${K} endcard "${line}"`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`);
    }
    const meta = readMotionMeta(ASSETS);
    for (const m of endcardMotionSetFor(K)) {
      const built = builtEndcardName(ec.out, m.tag);
      if (!existsSync(join(ASSETS, built))) { add('WARN', built, `not built — ${m.label} drops from ${K}'s rotation. Run npm run endcard:build ${K}`); continue; }
      checkOneEndcard(K, built, meta[m.file]?.bedUsable !== false, meta[m.file]?.bedUsable === false ? m.label : null);
    }
    const cands = endcardCandidates(ASSETS, K, TODAY, true) ?? [];
    const pick = cands.find(c => existsSync(join(ASSETS, c.name)));
    add(pick ? 'PASS' : 'FAIL', `${K} endcard selection`, pick ? `today (${TODAY}): ${pick.name} [${pick.motion.label}] · bed-aware (the record reel always beds)` : `nothing bed-viable resolves — run npm run endcard:build ${K}`);
    const free = ENDCARD_KINDS.free;
    const i = free.indexOf(K);
    const firstDormant = Math.min(...['midday_public', 'evening_public'].map(k => free.indexOf(k)).filter(x => x >= 0));
    if (i < 0) add('FAIL', K, 'not in ENDCARD_KINDS.free — laneIndex would return 0 and it would shadow allday_free every day');
    else if (Number.isFinite(firstDormant) && i > firstDormant) add('FAIL', K, `sits AFTER a dormant public in ENDCARD_KINDS.free (index ${i}) — live kinds first (MKT-49 finding 4)`);
    else add('PASS', `${K} endcard lane`, `ENDCARD_KINDS.free index ${i}, ahead of the dormant publics (one same-day doubling on the 5-motion pool is forced with 6 live free kinds — different rooms, reported by rotation health)`);
  }
  // captions — every template + the fallback, tier 1, sample ctx
  const rec = { days: 29, of: RECORD_WINDOW_DAYS, exact: 18, juris: 38, range: 'AUG 12 – SEP 10' };
  const seen = new Set<string>();
  for (let d = 0; d < 8; d++) seen.add(buildReelCaption(K as any, shiftDate('2026-09-10', d), null, null, rec));
  seen.add(buildReelCaption(K as any, '2026-09-10', null, null, null));
  let capFail = 0;
  for (const cap of seen) {
    const text = cap.replace(/\{free_group_url\}/g, 'https://example.invalid/g');
    const bad = lintCaption(text, 1).violations.filter(x => x.blocking);
    if (bad.length) { capFail++; add('FAIL', `${K} caption`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')} — "${cap.slice(0, 70)}…"`); }
    if (/\d{3}/.test(text.replace(/https?:\S+/g, ''))) { capFail++; add('FAIL', `${K} caption`, `3-digit run — "${cap.slice(0, 70)}…"`); }
    if (/\{(days|of|exact|juris|range)\}/.test(cap)) { capFail++; add('FAIL', `${K} caption`, `unrendered slot — "${cap.slice(0, 70)}…"`); }
  }
  if (!capFail) add('PASS', `${K} captions`, `${seen.size - 1} templates + fallback tier-1 clean on the sample ctx (${rec.days} of ${rec.of} · ${rec.exact} · ${rec.juris}) · slots rendered · ⚠ PROVISIONAL family until the delivered eight are pasted (MKT-79)`);
  const yt = YT_SHORTS_SETS[K];
  if (!yt || yt.titles.length < 6 || yt.descriptions.length < 3) add('FAIL', K, 'YouTube set missing or short — the order names a 6/3 set');
  else {
    let ytBad = 0;
    for (const str of [...yt.titles, ...yt.descriptions]) {
      const bad = lintCaption(str.replace(/\{free_group_url\}/g, 'https://example.invalid/g'), 1).violations.filter(x => x.blocking);
      if (bad.length) { ytBad++; add('FAIL', `${K} youtube "${str.slice(0, 50)}"`, `tier-1 lint: ${bad.map(x => `${x.term} (${x.rule})`).join(', ')}`); }
    }
    if (!ytBad) add('PASS', `${K} youtube set`, `${yt.titles.length} titles / ${yt.descriptions.length} descriptions tier-1 clean · ⚠ PROVISIONAL until the delivered 6/3 set is pasted`);
  }
  // voice
  if (!RECORD_VOICE_FILE) add('PASS', `${K} voice`, `bed (default ${RECORD_VOICE_DEFAULT}) — no carrier registered; record_public_carrier.mp4 registers in record-config.ts when it clears its gates (last word ≤ ${RECORD_VOICE_LAST_WORD_MAX}s, silent tail, tier-1 transcript, voice family)`);
  else {
    const p = join(ASSETS, RECORD_VOICE_FILE.file);
    if (!existsSync(p)) add('FAIL', RECORD_VOICE_FILE.file, 'registered record carrier is missing');
    else {
      const mtime = statSync(p).mtime.toISOString().slice(0, 10);
      if (mtime > RECORD_VOICE_FILE.measuredAt) add('FAIL', RECORD_VOICE_FILE.file, `re-delivered ${mtime}, after the last-word measurement (${RECORD_VOICE_FILE.measuredAt}) — re-measure and update RECORD_VOICE_FILE`);
      else if (RECORD_VOICE_FILE.lastWord > RECORD_VOICE_LAST_WORD_MAX) add('FAIL', RECORD_VOICE_FILE.file, `last word ${RECORD_VOICE_FILE.lastWord}s > ${RECORD_VOICE_LAST_WORD_MAX}s`);
      else add('PASS', `${K} voice`, `${RECORD_VOICE_FILE.file} last word ${RECORD_VOICE_FILE.lastWord}s ≤ ${RECORD_VOICE_LAST_WORD_MAX}s (default ${RECORD_VOICE_DEFAULT})`);
    }
  }
  if (CARRIERS[K]) add('FAIL', K, 'has a CARRIERS entry — the record voice is registered in record-config.ts (single part, no pt2, gated), not the carrier registry');
  if (STINGERS[K]) add('FAIL', K, 'has a STINGERS entry — no stinger on this kind (cold open)');
  if (CHIP_LABELS_HAS(K)) add('FAIL', K, 'has a CHIP_LABELS entry — no shoulder chip on this kind (cold open)');
  const daily = readFileSync(resolve('scripts/run-daily-reels.sh'), 'utf8');
  const orderLine = daily.split('\n').find(l => /^ORDER=\(/.test(l)) ?? '';
  if (!/\brecord\b/.test(orderLine)) add('FAIL', 'run-daily-reels.sh', `ORDER lacks record — record_public is DAILY by ruling (both public cuts daily, MKT-79)`);
  else if (!/record\)$/.test(orderLine)) add('WARN', 'run-daily-reels.sh', `record is not LAST in ORDER — it should be, so an abort on its own gates never stops a slate kind`);
  else add('PASS', 'run-daily-reels.sh', `ORDER=${orderLine.replace(/^ORDER=/, '')} — record last (additive)`);
  const ui = readFileSync(resolve('components/admin/ReelsView.tsx'), 'utf8');
  if (!new RegExp(`^\\s*${K}:\\s*\\{`, 'm').test(ui)) add('FAIL', 'ReelsView.tsx', `KIND_UI has no ${K} entry (MKT-13: a kind without one crashed the Reels tab)`);
  else add('PASS', 'ReelsView.tsx', `KIND_UI carries ${K}`);
}

/**
 * MKT-95 — the Pro price and sign-up link. A retired price, a stale link or a
 * hard-coded value outside constants/proOffer.ts is a FAIL (it would ship in a
 * caption or on a card). Mirror ≠ app_config is a WARN, never a FAIL: the
 * captions follow the row at publish, the endcards say what they were built
 * with, and a price mismatch must not cost a day.
 */
function checkProOffer(): void {
  const hits = scanProOffer();
  for (const h of hits) add('FAIL', `${h.file}:${h.line}`, `${h.rule} — ${h.text}`);
  // REEL-OPEN-2 (2026-12-18): no price and no time-of-day promise on any card, hook or record line.
  const offCard = [...Object.values(ENDCARDS).flatMap(v => [...v.lines, ...(v.cta?.lines ?? [])]), CTA_HOOK_COPY.eyebrow, ...CTA_HOOK_COPY.big, CTA_HOOK_COPY.sub, ...RECORD_BODY_LINES, ...RECORD_BODY_LINES_P2].filter(l => PROMISE_WORDS.test(l));
  for (const l of offCard) add('FAIL', 'card words', `a price or a promised time of day (REEL-OPEN-2): "${l}"`);
  if (!hits.length && !offCard.length) add('PASS', 'pro-offer', `Pro ${PRO_PRICE_DISPLAY} · ${SOCIAL_PRO_URL} — one mirror, no price on any card, no retired price or stale link in code`);
  let out = '';
  try { out = execSync('npx tsx scripts/check-pro-offer.ts --live', { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).toString(); }
  catch (e: any) { out = String(e?.stdout ?? '') + String(e?.stderr ?? ''); }
  const liveLines = out.split('\n').filter(l => l.includes('pro-offer live'));
  if (liveLines.some(l => l.startsWith('✅'))) add('PASS', 'pro-offer live', 'app_config matches the mirror');
  else add('WARN', 'pro-offer live', liveLines.length ? liveLines.map(l => l.replace(/^⛔ pro-offer live — /, '')).join(' · ') : 'could not run the live comparison');
}

/**
 * MKT-85 — CAPTION SYSTEM v2 banks (constants/captionBanks.v2.json): every
 * hook / CTA / fact / question line linted at every tier it claims (the FACT
 * slot carries the operator's state-name carve-out), hooks ≤ 80 chars. A
 * finding is a FAIL — a line that fails is never assembled. live_kinds is
 * reported so a kind cannot go live unnoticed.
 */
function checkCaptionBanks(): void {
  const f = lintBanks();
  for (const x of f) add('FAIL', `captionBanks.v2 ${x.where}`, `tier ${x.tier}: ${x.violations.join(' · ')} — "${x.text.slice(0, 60)}"`);
  const lines = Object.values(CAPTION_BANKS.hooks).reduce((n, b) => n + b.lines.filter(l => l.text && !l.retired).length, 0)
    + Object.values(CAPTION_BANKS.ctas).reduce((n, b) => n + b.filter(l => l.text && !l.retired).length, 0)
    + CAPTION_BANKS.questions.filter(q => !q.retired).length;
  const live = CAPTION_BANKS.live_kinds;
  if (!f.length) add('PASS', 'captionBanks.v2', `v${CAPTION_BANKS.banks_version}: ${lines} lines lint-clean at every claimed tier · live_kinds ${live.length ? live.join(', ') : 'EMPTY (every kind on the old family)'}`);
  for (const k of live) if (!Object.values(CAPTION_BANKS.hooks).some(b => b.kinds?.includes(k) || Object.prototype.hasOwnProperty.call(CAPTION_BANKS.hooks, k))) add('FAIL', 'captionBanks.v2 live_kinds', `${k} is live but has no hook bank — v2 would refuse and the old family would run`);
}

checkProOffer();
checkPartNaming();
checkStrays();
checkMotions();
checkScopes();
checkProRoom();
checkPublicGateRecords();
checkStingers();
checkVerify();
checkVerifyMidday();
checkCtaCut();
checkRecordPublic();
checkStrikeOverlay();
checkPanels();
checkStamp();
checkRotationHealth();
checkCaptionBanks();

const ICON = { PASS: '✅', WARN: '⚠️ ', FAIL: '⛔' } as const;
for (const f of findings) console.log(`${ICON[f.level]} ${f.asset} — ${f.msg}`);
const fails = findings.filter(f => f.level === 'FAIL').length;
const warns = findings.filter(f => f.level === 'WARN').length;
console.log(`\n${fails ? '⛔ NOT SAFE TO ASSEMBLE' : warns ? '✅ safe to assemble (with warnings)' : '✅ all clear'} — ${fails} fail, ${warns} warn`);
if (fails > 0) process.exit(1);
