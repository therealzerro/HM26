// MKT-03 Phase 2 (rev 2) — dual All-Day reel assembly (Pro + Free), 12.5s.
//
// Per variant v ∈ {pro, free}:
//   [0.0-1.2s]   settled lockup frame from allday_<v>_endcard.mp4 tail,
//                1.2s smoothstep-eased dissolve into the body's frame 0.
//   [1.2-20.2s]  ui_allday_YYYYMMDD.mp4 (19.0s: 10.0s static grid still → six 1.5s modals; MKT-56).
//   [17.2-23.7s] the endcard's FIRST 6.5s as a true outro, hard cut in:
//                smoke rise → bolt snap (its resonant crack lands ON the snap,
//                endcard's own synced audio) → lockup resolves → calm hold.
//   Audio:       carrier VO (beats mapped to grid + first modals; ends ~9.6s)
//                → the endcard's HUM SWELL (its audio from t≈2s, AFTER the
//                crack) crossfades in as a low bed under modals #3-6 →
//                endcard native audio from t=0 at the outro (crack synced).
//                All real assets, no loops. Longer carriers auto-shrink the bed.
//
// MKT-08: when assets/marketing/anchor_intro.mp4 is present, it REPLACES the
// lockup open — intro plays full length, its final smoke dissolves (0.8s) into
// the body, intro's own audio runs until the carrier VO enters 0.4s before the
// dissolve completes. Everything downstream shifts by (introDur − 1.2); the
// endcard outro is untouched. Missing/unusable intro → legacy open, identical
// output (see scripts/reel-intro.ts).
//
// MKT-13: scope-parameterized. `--scope=midday|evening` assembles that session's
// reels; with no flag this is the All-Day assembler exactly as before, down to
// the output filenames.
//
// MKT-26: sessions are no longer pro-only. Their FREE variant assembles from a
// separate REDACTED body (`ui_<scope>_redacted_<stamp>.mp4`) — see resolveBody
// below, and scripts/reel-scopes.ts for the ruling that replaced MKT-13's.
//
// Usage: tsx scripts/assemble-allday-reels.ts [YYYYMMDD] [--scope=…]  (default today ET, allday)
import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { probeAnchorIntro, INTRO_DISSOLVE, INTRO_VO_LEAD } from './reel-intro';
import { resolveCarrier, carrierRest, OVERLAP_EPSILON, carrierBoundarySlack, BOUNDARY_WARN_AT } from './reel-carrier';
import { MODAL_COUNT, GRID_DUR, MODAL_HOLD, modalWindow } from '../constants/reelPanels';
import { probeStinger, stingerAdds } from './reel-stinger';
import { bedWindow, BED_TARGET_RMS, BED_MIX_DB, MAX_BED_CORRECTION, type BedWindow } from './reel-bed';
import { STINGERS, STINGER_DUR, INTRO_XFADE } from './stinger-config';
import { REEL_SCOPES, parseScopeFlag, parseVariantFlag, parseSkipVariantFlag, positionals, reelKind, bodyFile, captureModeFor, type Variant } from './reel-scopes';
import { TEXT_FADE_DUR, TEXT_FADE_IN } from './endcard-config';
import { REEL_OPEN_V2, ASK_FROM, boardStoredEarly, drawAsk, drawBoardLine, drawSignIn, isProKind, openLayers, type Layer, type Tier } from './reel-open';
import { PRO_ROOM_FROM, PRO_ROOM_STAMP_EYEBROW, isSealedKind } from './pro-room-config';
import { assertBodyDate, assertBodyRedaction, assertBodyPublic, readTriple, readHookCount } from './reel-provenance';
import { resolveEndcard } from './reel-endcard';
import { webLine, webLineOn, webLineSuffix, webTail } from './reel-web-line';
import { CHIP_LABELS } from './intro-chip-config';
import {
  HOOK_DUR, HOOK_DISSOLVE, CTA_CUT_KINDS, CTA_BOARD_DUR, CTA_VO_LEAD, CTA_VOICE_DEFAULT, CTA_VOICE_FILES, type CtaVoice,
  PUBLIC_STAMP_HOOK_FROM, PUBLIC_STAMP_HOOK_EYEBROW, PUBLIC_MIN_VERIFIED, publicReceiptsGate,
} from './public-hook-config';

const ASSETS = resolve('assets/marketing');
/** MKT-22 intro chip window, revised by MKT-35: FULL OPACITY FROM FRAME ONE —
 *  frame one is the camera-roll thumbnail, and a chip that fades in at 0.40s
 *  is invisible exactly where the operator picks a save. No fade-in; hold to
 *  2.65s, then the existing 0.25s fade. Still fully clear of the
 *  intro→stinger crossfade at openBase−0.3 (5.3s on the 5.6s intro). */
const CHIP_OUT = 2.65;
const SCOPE = parseScopeFlag(process.argv);
const SPEC = REEL_SCOPES[SCOPE];
const REELS = join(ASSETS, SPEC.dir);
const sh = (c: string) => execSync(c, { stdio: 'inherit' });
const EASED = `'st(0,(1-P)*(1-P)*(3-2*(1-P)));A*(1-ld(0))+B*ld(0)'`; // xfade P counts DOWN

/**
 * MKT-10: build a `bedLen`-second hum bed from the endcard's crack-free window.
 * The window (3.9s) is usually shorter than the gap it must fill, so it is
 * extended as a PALINDROME (segment + its reverse): the seam is level-matched
 * by construction, where a plain loop would click on the level discontinuity.
 * `inLabel` is the endcard audio input, `outLabel` the finished bed.
 */
function humBed(inLabel: string, bedLen: number, outLabel: string, bed: BedWindow): string {
  const seg = +(bed.end - bed.start).toFixed(2);
  const pairs = Math.max(1, Math.ceil(bedLen / (2 * seg)));
  let f =
    `${inLabel}atrim=${bed.start}:${bed.end},asetpts=PTS-STARTPTS,aresample=48000[bs];` +
    `[bs]asplit=2[bsa][bsb];[bsb]areverse[bsr];[bsa][bsr]concat=n=2:v=0:a=1[bp];`;
  if (pairs > 1) {
    const labels = Array.from({ length: pairs }, (_, i) => `[bq${i}]`);
    f += `[bp]asplit=${pairs}${labels.join('')};${labels.join('')}concat=n=${pairs}:v=0:a=1[bl];`;
  } else {
    f += `[bp]anull[bl];`;
  }
  // MKT-19: LEVEL-MATCH the bed instead of applying a flat gain.
  //
  // This was `volume=0.8` for every endcard. The final loudnorm runs on the
  // MIXED track, so it normalises the whole reel and cannot correct the bed's
  // level relative to the VO — meaning bed loudness varied with whichever motion
  // the date happened to select. Measured across the set: -24.5 to -29.3 dB, a
  // 4.8 dB swing on hum-bed days, for no reason a listener could attribute to
  // anything. bedWindow() already measures the window's RMS, so the correction
  // is arithmetic on data we compute anyway.
  const correction = clampDb(BED_TARGET_RMS - bed.rms);
  return (
    f +
    `[bl]atrim=0:${bedLen.toFixed(2)},asetpts=PTS-STARTPTS,volume=${(correction + BED_MIX_DB).toFixed(2)}dB,` +
    `afade=t=in:st=0:d=${XFADE_A},afade=t=out:st=${(bedLen - 0.25).toFixed(2)}:d=0.25${outLabel}`
  );
}

function clampDb(db: number): number {
  return Math.max(-MAX_BED_CORRECTION, Math.min(MAX_BED_CORRECTION, db));
}

const stamp = positionals(process.argv.slice(2))[0]
  ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
const isoDate = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
/** MKT-19 gate overrides: --stinger-motion=<tag> / --endcard-motion=<tag>. */
const flagVal = (name: string): string | undefined =>
  process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const FORCE_STING = flagVal('stinger-motion');
const FORCE_CARD = flagVal('endcard-motion');
/** MKT-20: --carrier=<part-1 filename> forces one carrier open, for review. */
const FORCE_CARRIER = flagVal('carrier');
if (FORCE_STING || FORCE_CARD || FORCE_CARRIER) {
  console.log(`NOTE: rotation override — stinger=${FORCE_STING ?? 'rotation'} endcard=${FORCE_CARD ?? 'rotation'} carrier=${FORCE_CARRIER ?? 'rotation'}`);
}
// MKT-77 (2026-09-09) — FREE SESSION REELS AS CTA CUTS. midday_free and
// evening_free assemble as: covered hook card (2.0s, silent) → the body's
// covered grid STILL for CTA_BOARD_DUR (modals dropped) → the kind's CTA
// endcard (6.5s). ~16.0s, ~53% furniture — correct for a CTA cut. The classic
// ~34s anatomy is the ESCAPE HATCH (`--classic-cut`), required by the order so a
// bad first morning falls back to today's cut. `--cta-preview` writes suffixed
// outputs (never published) for gating. `--cta-voice=pt2|part1|bed` picks the
// carrier audio (ruling pending; see public-hook-config.ts).
const CLASSIC_CUT = process.argv.includes('--classic-cut');
const CTA_PREVIEW = process.argv.includes('--cta-preview');
const CTA_VOICE = (flagVal('cta-voice') ?? CTA_VOICE_DEFAULT) as CtaVoice;
if (!['pt2', 'cta', 'part1', 'bed'].includes(CTA_VOICE)) {
  console.error(`ABORT: --cta-voice=${CTA_VOICE} — known: pt2 | cta | part1 | bed.`);
  process.exit(1);
}
if (CTA_BOARD_DUR > GRID_DUR) {
  console.error(`ABORT: CTA_BOARD_DUR ${CTA_BOARD_DUR}s exceeds the body's grid still (${GRID_DUR}s) — the CTA cut would show modal frames.`);
  process.exit(1);
}
// MKT-80 (2026-09-13) — THE HOOK ON THE BODY STAMP, allday_public only, HELD
// to 9/23. From PUBLIC_STAMP_HOOK_FROM the public cut's BOARD SEGMENT (the
// GRID_DUR still) carries a stamp whose eyebrow is the measured scale hook
// ("SCORED ACROSS 40+ STATES & PROVINCES" since 9/20, STAT-01 G6; the bare
// "40+ STATES" form is retired); the modal segment keeps the standard public
// drop stamp (date + brand, "TODAY'S DATA DROP"), crossfaded at the grid→modal
// boundary. Before the date `--stamp-hook` = PREVIEW build (suffixed output,
// never published); after it `--classic-stamp` = escape hatch. Recorded switch
// date, not a scheduler (OPS-01) — the MKT-75 pattern.
const FORCE_STAMP_HOOK = process.argv.includes('--stamp-hook');
const CLASSIC_STAMP = process.argv.includes('--classic-stamp');
const todayET = (): string =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })).toLocaleDateString('en-CA').replace(/-/g, '');
const stampHookFlipped = todayET() >= PUBLIC_STAMP_HOOK_FROM;
if (FORCE_STAMP_HOOK && CLASSIC_STAMP) { console.error('ABORT: --stamp-hook and --classic-stamp are mutually exclusive (MKT-80).'); process.exit(1); }
// MKT-90 (2026-10-16) — THE PRO ROOM SEAL on the session Pro cuts (midday_pro,
// evening_pro — never allday_pro, whose body is the free room's full board)
// from PRO_ROOM_FROM: violet body stamp "PRO ROOM ONLY · EVERY MORNING" for
// the whole body. The PRO ROOM chip, the MEMBERS' BOARD stinger and the
// coffee-mode brand line are config / capture-side and not gated here.
// Before the date `--pro-seal` = PREVIEW build (suffixed, never published);
// after it `--classic-pro` = escape hatch (drop stamp, as before).
const FORCE_PRO_SEAL = process.argv.includes('--pro-seal');
const CLASSIC_PRO = process.argv.includes('--classic-pro');
const proSealFlipped = todayET() >= PRO_ROOM_FROM;
if (FORCE_PRO_SEAL && CLASSIC_PRO) { console.error('ABORT: --pro-seal and --classic-pro are mutually exclusive (MKT-90).'); process.exit(1); }
/**
 * MKT-26 — THE BODY IS RESOLVED PER VARIANT, not once per scope.
 *
 * It used to be a single `ui_<scope>_<stamp>.mp4` read by every variant, which
 * was correct while pro and free showed the same board. It stopped being correct
 * the moment a free session reel had to show a REDACTED one: `reel:midday`
 * renders a full-fidelity capture, and the old code would have handed that same
 * file to `midday_free` and published the board's digits to the free group.
 *
 * ⚠ AND NOTHING WOULD HAVE CAUGHT IT. The carrier resolves, the endcard
 * resolves, the stamp renders, the contact sheet generates, preflight reports
 * 0 fail — because every one of those validates an ASSET, and the defect is
 * inside the capture. It is the same shape as the six redaction failures this
 * lane already paid for: a check adjacent to the real thing, reporting success.
 *
 * So the resolution moved into the loop and both properties of the body are now
 * asserted against the kind consuming it — the date (MKT-18) and the redaction
 * state (MKT-26), each read from the file's own container metadata.
 */
function resolveBody(v: Variant): { path: string; dur: number } {
  // MKT-16: three capture modes now, not two — full / redacted / public
  // (redacted + relabelled). The mode decides the filename AND which container
  // tags must hold; both come from the same registry call so they cannot drift.
  const mode = captureModeFor(SCOPE, v);
  const path = join(REELS, bodyFile(SCOPE, v, stamp));
  const rerun = mode === 'public'
    ? `npx tsx scripts/render-allday-body.ts --scope=${SCOPE} --redact --relabel`
    : `npm run reel:${SCOPE}`;
  if (!existsSync(path)) {
    console.error(
      `ABORT: ${path} not found — run the body render first (${rerun}).` +
      (mode === 'redacted'
        ? `\n       ${reelKind(SCOPE, v)} needs the REDACTED capture:\n` +
          `       npx tsx scripts/render-allday-body.ts --scope=${SCOPE} --redact`
        : mode === 'public'
        ? `\n       ${reelKind(SCOPE, v)} needs the PUBLIC capture:\n` +
          `       npx tsx scripts/render-allday-body.ts --scope=${SCOPE} --redact --relabel`
        : ''),
    );
    process.exit(1);
  }
  // MKT-18: the existence check above is not enough — it validates a FILENAME.
  // Assert the body's own recorded capture date matches the date about to be
  // burned onto it, so a copied or renamed body cannot be published wearing
  // someone else's day. See scripts/reel-provenance.ts for the incident.
  assertBodyDate(path, isoDate, rerun);
  // MKT-26: and the same for redaction — a filename can be renamed into place,
  // the tag cannot. The public cut is redact + relabel, so it must carry BOTH
  // tags (MKT-16): a redacted-but-not-relabelled body posing as public would
  // put tier-1 vocabulary on a public feed.
  assertBodyRedaction(path, mode !== 'full', rerun);
  if (mode === 'public') assertBodyPublic(path, rerun);
  const dur = parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${path}"`).toString());
  return { path, dur };
}
const OPEN = 1.2, CARD = 6.5;          // endcard outro: formation + lockup resolve + hold
// MKT-10: the hum-bed window is DERIVED from each endcard (scripts/reel-bed.ts)
// rather than hardcoded. The previous constant was measured on the Pro endcard
// and generalised — and was already wrong for Free, whose crack lands at ~1.0s
// inside it. Deriving means a replaced motion file cannot silently poison the
// bed by moving its snap.
const XFADE_A = 0.4;                    // voice→bed audio crossfade-ish join fades

// MKT-11: promo panels are NOT composited here. They render inside the app's
// pick-detail modal (capture-gated) and are captured as part of the UI by
// render-allday-body.ts, so the assembler needs no panel layer at all — it only
// needs the modal segment plan for contact-sheet sampling.
// MKT-12: the branded stinger sits between the intro and the body. It is
// per-variant (the headline differs), so openDur/total are resolved inside the
// variant loop below rather than once here.
// MKT-17: the INTRO is per-variant too now — slate kinds rotate, public kinds
// take a fixed file — so it resolves in the loop alongside the stinger.

// MKT-07 slate stamp: day·scope·purpose chip burned over the body (shared by
// both variants). Derived from the same `stamp` the body was rendered for, so
// it can never disagree with the on-screen data. Overlay layer only — the
// rotating carriers/endcards/VOs stay date-agnostic.
const stampPng = join(REELS, `_stamp_${stamp}.png`);
sh(`npx tsx scripts/render-reel-stamp.ts drop ${stamp} ${SPEC.stampLabel} "${stampPng}"`);
// MKT-16: the PUBLIC cut's stamp drops the scope tag — session words are
// blocking on public surfaces (the same ruling that makes the chip say THE
// FULL BOARD, and the same scope-less form the verify stamp already uses).
// The stamp is composited at assembly, AFTER every capture-time audit, so
// this is the one layer those audits structurally cannot see.
const publicStampPng = join(REELS, `_stamp_public_${stamp}.png`);

// MKT-16: same --variant filter publish-reels carries, one step earlier — a
// one-off assembly of a single sibling must not rebuild the others' finals
// (and then tempt a full re-publish, which resets their posted rows).
const ONLY_VARIANT = parseVariantFlag(process.argv);
// MKT-94: `--skip-variant=public` = the group cuts only (the runner builds the
// public cut afterwards, isolated). A scope with no such variant is a no-op.
const SKIP_VARIANT = parseSkipVariantFlag(process.argv);
// REEL-OPEN-1: may this board say "Posted before the draw."? Read once, before any encode.
const storedEarlyP = REEL_OPEN_V2 ? boardStoredEarly(SCOPE, isoDate) : Promise.resolve(false);
const VARIANTS = (ONLY_VARIANT ? SPEC.variants.filter(v => v === ONLY_VARIANT) : SPEC.variants).filter(v => v !== SKIP_VARIANT);
if (VARIANTS.length === 0) {
  console.error(`ABORT: scope "${SCOPE}" declares no "${ONLY_VARIANT ?? `non-${SKIP_VARIANT}`}" variant.`);
  process.exit(1);
}
if (VARIANTS.some(v => captureModeFor(SCOPE, v) === 'public')) {
  sh(`npx tsx scripts/render-reel-stamp.ts drop ${stamp} - "${publicStampPng}"`);
}
// MKT-80: the board-segment hook stamp for the public cut — rendered only when
// a public variant will use it (flipped, or forced for a preview). Tier-1
// linted fail-closed inside the renderer.
const publicHookStampPng = join(REELS, `_stamp_public_hook_${stamp}.png`);
// MKT-94 (Ledger ruling 2026-12-12): a hook-stamp or hook-card render that
// fails (tier-1 lint, renderer crash) FALLS BACK to the classic stamp / classic
// open instead of aborting — a gate failure must never cost the day its reel.
let stampHookFailed = false;
const wantsStampHook = (v: Variant): boolean =>
  captureModeFor(SCOPE, v) === 'public' && !stampHookFailed && !CLASSIC_STAMP && !process.argv.includes('--classic-open') && (FORCE_STAMP_HOOK || stampHookFlipped);
if (VARIANTS.some(wantsStampHook)) {
  try {
    sh(`npx tsx scripts/render-reel-stamp.ts drop_public ${stamp} - "${publicHookStampPng}"`);
  } catch {
    stampHookFailed = true;
    console.log(`FALLBACK(stamp): the MKT-80 hook stamp failed to render — the public cut keeps the classic drop stamp today (MKT-94).`);
  }
}
// MKT-77: the CTA cut's stamp names the cover as deliberate on every body
// frame ("COVERED UNTIL TOMORROW · <scope> · <date>") — the still has no
// modals, no notation strip and no shoulder chip to carry that meaning.
const coveredStampPng = join(REELS, `_stamp_covered_${stamp}.png`);
const isCtaCut = (v: Variant): boolean =>
  CTA_CUT_KINDS.includes(reelKind(SCOPE, v)) && captureModeFor(SCOPE, v) === 'redacted' && !CLASSIC_CUT;
if (VARIANTS.some(isCtaCut)) {
  sh(`npx tsx scripts/render-reel-stamp.ts covered ${stamp} ${SPEC.stampLabel} "${coveredStampPng}"`);
}
// MKT-90: the seal stamp — rendered only when a sealed kind in this run will
// wear it; lints fail-closed at tier 4 inside the renderer.
const proSealStampPng = join(REELS, `_stamp_pro_${stamp}.png`);
const wantsProSeal = (v: Variant): boolean => isSealedKind(reelKind(SCOPE, v)) && !CLASSIC_PRO && (FORCE_PRO_SEAL || proSealFlipped);
if (VARIANTS.some(wantsProSeal)) sh(`npx tsx scripts/render-reel-stamp.ts pro_room ${stamp} ${SPEC.stampLabel} "${proSealStampPng}"`);

void (async () => {
for (const v of VARIANTS) {
  const kind = reelKind(SCOPE, v);
  const proSeal = wantsProSeal(v);
  const PRO_SEAL_PREVIEW = proSeal && !proSealFlipped;
  if (proSeal) console.log(`NOTE(${v}): PRO ROOM SEAL (MKT-90) — body stamp "${PRO_ROOM_STAMP_EYEBROW}", violet${PRO_SEAL_PREVIEW ? `; PREVIEW output (live from ${PRO_ROOM_FROM})` : ''}. --classic-pro restores the drop stamp.`);
  // MKT-26: per-variant body — see resolveBody. Pro and free session reels read
  // DIFFERENT captures (full-fidelity vs redacted); All-Day's variants both
  // resolve to the same unchanged file, so nothing about that path moves.
  const { path: body, dur: bodyDurFull } = resolveBody(v);
  const bodyMode = captureModeFor(SCOPE, v);
  // MKT-77 — the CTA cut, bound to REDACTED free session bodies only. The mode
  // check is the SOCIAL-13 guard: allday_free's body is 'full' (pure value, no
  // Pro pitch), so even if its kind were ever listed the cut could not apply.
  if (CTA_CUT_KINDS.includes(kind) && bodyMode !== 'redacted') {
    console.error(`ABORT(${v}): ${kind} is a CTA-cut kind but its body mode is "${bodyMode}" — the CTA cut applies to REDACTED bodies only (SOCIAL-13).`);
    process.exit(1);
  }
  const ctaCut = isCtaCut(v);
  if (ctaCut && bodyDurFull < CTA_BOARD_DUR) {
    console.error(`ABORT(${v}): body ${bodyDurFull}s is shorter than CTA_BOARD_DUR ${CTA_BOARD_DUR}s.`);
    process.exit(1);
  }
  // The CTA body is the grid still ONLY: the first CTA_BOARD_DUR seconds of the
  // redacted capture (GRID_DUR of static still precede the modals).
  const bodyDur = ctaCut ? CTA_BOARD_DUR : bodyDurFull;
  if (ctaCut) console.log(`NOTE(${v}): CTA CUT (MKT-77) — covered board ${CTA_BOARD_DUR}s (still only, modals dropped), voice=${CTA_VOICE}${CTA_PREVIEW ? ', PREVIEW output' : ''}. --classic-cut restores the full anatomy.`);
  if (bodyMode === 'redacted') {
    console.log(`NOTE(${v}): REDACTED body — ${body.split('/').pop()} (digits masked; tag verified).`);
  } else if (bodyMode === 'public') {
    console.log(`NOTE(${v}): PUBLIC body — ${body.split('/').pop()} (redacted + relabelled; both tags verified).`);
  }
  // MKT-88: the fire is baked into the body's pixels (grid tile + band +
  // the triple's modal plate, flicker included); nothing is composited here.
  // The tag is how the build log says which finals carry it.
  const triple = readTriple(body);
  if (triple.length) console.log(triple[0] === 'ring'
    ? `NOTE(${v}): TRIPLE BOARD SIGNAL (MKT-88) — RING-ONLY tease on the masked tile (no band, no digits).`
    : `NOTE(${v}): TRIPLE BOARD SIGNAL (MKT-88) — body burns ${triple.join(' · ')} (ember tile + band on the still, plate on its modal; never gold).`);
  // MKT-17: resolved per kind and per DATE (not "today"), so re-running an old
  // stamp reproduces that day's intro exactly, the same contract the caption
  // and panel rotations already honour.
  // MKT-66 (2026-09-02) — PUBLIC COLD OPEN. Meta's page analytics put average
  // watch time at 5–8s while the public cut's board did not appear until 8.7s
  // (6.0s anchor intro + 2.7s stinger): the median cold viewer never saw data.
  // The public kind now opens on a 2.0s receipts hook card (yesterday's
  // All-Day result, structural stats only, tier-1 linted fail-closed) and
  // dissolves into the board at 2.0s. No anchor intro, no stinger, no shoulder
  // chip — the brand lives on the stamp (whole body) and the endcard. The hook
  // clip carries a silent audio track so it rides the UNCHANGED intro graph
  // below: everything downstream (VO lead, stamp fades, outro) is untouched.
  // Group cuts (pro/free) keep the full open — members open those on purpose.
  // Escape hatch: --classic-open restores the intro+stinger public open.
  // ⛔ MKT-91 (OPERATOR RULING 2026-10-19) — THE PUBLIC RECEIPTS FLOOR. The
  // public cut opens on yesterday's All-Day receipts; on a day that board
  // verified fewer than PUBLIC_MIN_VERIFIED (3) the cut is NOT BUILT. The hook
  // card is rendered first (classic open included — the card is the count's
  // source of record, the same number the viewer would see) and its own tag
  // is read back; a card with no count (no-data / process shape, receipts
  // fetch failed) is below the floor. This is a SKIP of the variant
  // (`continue`), never an abort: allday_free / allday_pro in the same loop
  // must still build, and publish-reels is existsSync-filtered so the chain
  // registers two cuts instead of three. Any same-stamp public final is
  // removed so a re-run can never publish a below-floor cut.
  // ⛔ MKT-94 / R5 (LEDGER RULING 2026-12-12) — allday_public IS BUILT EVERY
  // DAY. The MKT-91 floor no longer skips this kind (it still skips
  // verify_public, whose whole hook is the receipts count). On a day below
  // PUBLIC_MIN_VERIFIED the hook card renders its NO-COUNT shape (the renderer
  // decides, same threshold) and writes no count tag; the cut builds anyway.
  // The floor stays a property of the COUNT: a 1-of-6 or 2-of-6 number is
  // never shown on a cold feed.
  // MKT-94 fallback: if the hook card cannot render at all (tier-1 lint,
  // browser, ffmpeg), the cut opens CLASSIC (anchor intro + stinger) instead
  // of aborting.
  const publicHook = bodyMode === 'public' ? join(REELS, `_hook_${kind}_${stamp}.mp4`) : null;
  let hookFailed = false;
  if (publicHook && !REEL_OPEN_V2 && !process.argv.includes('--classic-open')) {
    try {
      sh(`npx tsx scripts/render-public-hook.ts ${stamp} "${publicHook}"`);
      const count = readHookCount(publicHook);
      const gate = publicReceiptsGate(count?.verified ?? null, count?.total ?? null);
      console.log(gate.ok
        ? `NOTE(${v}): receipts hook card — ${gate.why}.`
        : `NOTE(${v}): NO-COUNT hook card (R5, MKT-94) — ${gate.why}; ${kind} builds every day, the count is simply not shown.`);
    } catch {
      hookFailed = true;
      console.log(`FALLBACK(${v}): the hook card failed to render — ${kind} opens CLASSIC today (anchor intro + stinger), MKT-94.`);
    }
  }
  const coldOpen = bodyMode === 'public' && !hookFailed && !process.argv.includes('--classic-open');
  // MKT-77: the CTA cut opens on a hook card too — the same machinery, a
  // different card (--kind=cta: fixed copy, tier-2 lint, drop cyan).
  // REEL-OPEN-1: the board is frame one. No card, presenter clip, stinger or chip on any kind.
  const v2 = REEL_OPEN_V2;
  const hookOpen = !v2 && (coldOpen || ctaCut);
  let intro = hookOpen || v2 ? null : probeAnchorIntro(ASSETS, kind, isoDate);
  let dissolve = intro ? INTRO_DISSOLVE : OPEN;
  if (hookOpen) {
    const hook = join(REELS, `_hook_${kind}_${stamp}.mp4`);
    // The public receipts card was already rendered (and read) by the MKT-91
    // floor above — same file; only the CTA card is rendered here.
    if (ctaCut) sh(`npx tsx scripts/render-public-hook.ts ${stamp} "${hook}" --kind=cta`);
    intro = { path: hook, dur: HOOK_DUR, label: ctaCut ? 'cold open · covered hook card (MKT-77)' : 'cold open · receipts hook (MKT-66)' };
    dissolve = HOOK_DISSOLVE;
    console.log(`NOTE(${v}): COLD OPEN — board on screen at ${HOOK_DUR}s (was intro + stinger ≈ 8.7s); no anchor intro, no stinger, no shoulder chip.`);
  }
  // MKT-80: the board-segment hook stamp rides the COLD-OPEN public cut only
  // (the classic open keeps the classic stamp — one variable at a time).
  const stampHook = coldOpen && wantsStampHook(v);
  const STAMP_HOOK_PREVIEW = stampHook && !stampHookFlipped;
  if (stampHook && bodyDur <= GRID_DUR) {
    console.error(`ABORT(${v}): body ${bodyDur}s has no modal segment after the ${GRID_DUR}s grid still — the MKT-80 stamp swap has nowhere to land.`);
    process.exit(1);
  }
  if (stampHook) console.log(`NOTE(${v}): STAMP HOOK (MKT-80) — board segment (${GRID_DUR}s) stamped "${PUBLIC_STAMP_HOOK_EYEBROW}", modals keep the drop stamp${STAMP_HOOK_PREVIEW ? `; PREVIEW output (live from ${PUBLIC_STAMP_HOOK_FROM})` : ''}.`);
  // The board is held as long as the voice used to lead it, so every word still fits and lands where it did.
  const openBase = v2 ? (ctaCut ? CTA_VO_LEAD : bodyMode === 'public' ? HOOK_DUR : INTRO_VO_LEAD) : intro ? intro.dur : OPEN;
  // MKT-12: prebuilt per-variant stinger. Missing/disabled → null and the reel
  // assembles exactly as before. Crossfaded into, so it adds dur − INTRO_XFADE.
  const sting = hookOpen || v2 ? null : probeStinger(ASSETS, kind, isoDate, FORCE_STING);
  const openDur = +(openBase + stingerAdds(sting)).toFixed(3);
  const total = +(openDur + bodyDur + CARD).toFixed(3);
  if (sting) console.log(`NOTE(${v}): stinger ${STINGERS[kind].lines[1]} — open ${openBase}s + ${stingerAdds(sting)}s = ${openDur}s, reel ${total}s.`);
  // MKT-19: resolved through the shared resolver, never composed from `kind` —
  // the built names are not uniform (verify's is `verif_endcard.mp4`). Whether
  // the day needs a bed is a property of the CARRIER, so it is decided below and
  // the endcard re-resolved if the narrowed set differs.
  const ecCut = ctaCut ? 'cta' as const : undefined;
  let ec = resolveEndcard(ASSETS, kind, isoDate, false, FORCE_CARD, ecCut);
  let endcard = ec.path;
  // MKT-09: a carrier delivered as parts is joined first.
  // MKT-20: keyed on the KIND, not a composed `${kind}_carrier` base — part 1
  // rotates and its continuation is looked up explicitly, because deriving the
  // continuation from a rotating part-1 name resolves to nothing and degrades
  // into a published half-narration reel rather than an error.
  const carrierRes = resolveCarrier(ASSETS, kind, isoDate, FORCE_CARRIER);
  let carrier = carrierRes.path;
  // MKT-77: the CTA cut voices ONE part, or none. The joined pair (~17s of VO)
  // cannot fit a ~16s reel; pt2 alone is the gap-selling copy and matches the
  // covered board on screen. `bed` = no voice at all, hum bed under the board.
  let voiceOff = false;
  if (ctaCut) {
    if (CTA_VOICE === 'pt2' || CTA_VOICE === 'cta') {
      // Measured voices only: a file with no last-word measurement cannot be
      // proven to fit the window, so it does not assemble (MKT-78).
      const m = CTA_VOICE_FILES[kind]?.[CTA_VOICE];
      if (!m) { console.error(`ABORT(${v}): --cta-voice=${CTA_VOICE} has no CTA_VOICE_FILES entry for ${kind} — measure the last word and register it.`); process.exit(1); }
      if (CTA_VOICE === 'pt2' && carrierRest(kind)[0] !== m.file) { console.error(`ABORT(${v}): CTA_VOICE_FILES.pt2 (${m.file}) disagrees with carrier-config rest[0] (${carrierRest(kind)[0]}).`); process.exit(1); }
      carrier = join(ASSETS, m.file);
      if (!existsSync(carrier)) { console.error(`ABORT(${v}): CTA voice file missing — ${m.file}.`); process.exit(1); }
      const budget = +(CTA_BOARD_DUR + CTA_VO_LEAD + 1.1).toFixed(2);
      if (m.lastWord + 0.3 > budget) { console.error(`ABORT(${v}): ${m.file} last word ${m.lastWord}s + 0.3s fade exceeds the ${budget}s voice budget.`); process.exit(1); }
    } else if (CTA_VOICE === 'part1') {
      carrier = carrierRes.parts[0];
    } else {
      voiceOff = true;
    }
    console.log(`NOTE(${v}): CTA voice = ${CTA_VOICE}${voiceOff ? ' (no voice — hum bed)' : ` [${basename(carrier)}]`}.`);
  } else if (carrierRes.joined) {
    console.log(`NOTE(${v}): carrier joined from ${carrierRes.parts.length} parts (${carrierRes.parts.map(p => p.split('/').pop()).join(' + ')}).`);
  }
  // Voice spans min(carrier length, open+body); the endcard's hum (audio from
  // BED_SRC_START, after its crack) beds any remaining gap before the outro.
  const carrierDur = voiceOff ? 0 : parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${carrier}"`).toString());
  // OVERLAP MODE (long carriers): voice may finish naturally over the rising
  // smoke (up to 1.1s past the scene cut, always ending before the bolt snap);
  // the endcard's synced outro audio is MIXED in from the scene cut. Any
  // carrier content after the voice window is discarded (generated tracks have
  // proven unreliable past their VO).
  // With the intro, the VO enters at (openDur − 0.4) instead of 0, so the
  // usable VO window is bodyDur+0.4 (+1.1 overlap allowance) — 17.5s ceiling.
  // MKT-77: on the CTA cut the voice enters CTA_VO_LEAD before the dissolve
  // completes — 0.8s into the silent card, over the words it is saying.
  // MKT-94 / H3 (Ledger R15, 2026-12-12): on the PUBLIC COLD OPEN the voice
  // starts at frame 0, over the hook card — the card used to play 1.6s of
  // silence (HOOK_DUR − INTRO_VO_LEAD) while 3-second holds were being decided.
  // `--classic-vo` restores the old entry point.
  const voFromZero = coldOpen && !process.argv.includes('--classic-vo');
  const voiceStart = intro ? (voFromZero ? 0 : +(openDur - (ctaCut ? CTA_VO_LEAD : INTRO_VO_LEAD)).toFixed(2)) : 0;
  if (voFromZero) console.log(`NOTE(${v}): VOICE FROM FRAME 0 (H3, MKT-94) — was ${+(openDur - INTRO_VO_LEAD).toFixed(2)}s.`);
  const voiceWindow = +(openDur + bodyDur - voiceStart).toFixed(2);
  // MKT-21: named epsilon, and exact equality resolves to OVERLAP by decision —
  // see OVERLAP_EPSILON. The slack is logged whenever it is thin, because a
  // silent flip to hum-bed mode halves the narration and nothing else reports it.
  const overlap = !voiceOff && carrierDur >= voiceWindow - OVERLAP_EPSILON;
  const slack = carrierBoundarySlack(carrierDur, voiceWindow);
  if (!voiceOff && Math.abs(slack) < BOUNDARY_WARN_AT) {
    console.log(`NOTE(${v}): carrier is ${slack >= 0 ? '' : '-'}${Math.abs(slack).toFixed(4)}s from the overlap/hum-bed boundary — mode "${overlap ? 'overlap' : 'hum-bed'}" is decided on a tie. A re-encode or a slightly longer body would flip it.`);
  }
  const voiceSpan = voiceOff ? 0 : overlap
    ? +Math.min(carrierDur - 0.1, voiceWindow + 1.1).toFixed(2)
    : +Math.min(carrierDur - 0.2, voiceWindow).toFixed(2);
  const bedLen = overlap ? 0 : +(voiceWindow - voiceSpan).toFixed(2);
  const endcardAudioDur = parseFloat(execSync(`ffprobe -v error -select_streams a:0 -show_entries format=duration -of csv=p=0 "${endcard}"`).toString());
  if (endcardAudioDur < CARD) {
    console.error(`ABORT(${v}): endcard audio ${endcardAudioDur}s too short for the ${CARD}s outro.`);
    process.exit(1);
  }
  // Derived per endcard; null means no crack-free, level-steady stretch exists
  // (true of the Free endcard today). Fail rather than replay the bolt crack
  // under the modals — the fix is a long wall-to-wall carrier, not a worse bed.
  // MKT-19: whether a bed is needed is a property of the CARRIER, and it is only
  // known here. Re-resolve against the bed-viable subset so a build-up motion
  // (no level-steady stretch — endcard_motion_pro_alt) drops out for the day
  // instead of aborting the run. On wall-to-wall days nothing changes.
  if (bedLen > 0.05) {
    const bedEc = resolveEndcard(ASSETS, kind, isoDate, true, FORCE_CARD, ecCut);
    if (bedEc.path !== endcard) {
      console.log(`NOTE(${v}): short carrier needs a hum bed — endcard re-resolved ${ec.name} → ${bedEc.name} (${bedEc.motion.label}).`);
      ec = bedEc;
      endcard = ec.path;
    }
  }
  const bed = bedLen > 0.05 ? bedWindow(endcard, CARD) : null;
  if (bedLen > 0.05 && !bed) {
    console.error(`ABORT(${v}): ${basename(endcard)} has no usable hum-bed window (crack too early, or its audio decays away). No motion in this tier could supply one — deliver a wall-to-wall carrier, or a motion with a level-steady pre-crack window.`);
    process.exit(1);
  }
  // MKT-19/MKT-20 run summary: the day's FOUR independently rotating beats, in
  // one line. They are deliberately uncorrelated — the combinatorial spread is
  // the point — so this line is the only place the day's actual combination is
  // visible, and it is what an operator reads back when a reel sounds wrong.
  console.log(
    `NOTE(${v}): rotation → intro ${intro ? intro.label : 'legacy open'}` +
    ` · stinger ${sting?.motion ? sting.motion.label : (sting ? 'unversioned' : 'none')}` +
    ` · endcard ${ec.motion.label} [${ec.name}]` +
    ` · carrier ${carrierRes.variant.label} [${carrierRes.variant.file}].`,
  );
  if (bed) console.log(`NOTE(${v}): hum bed ← ${bed.mode}-crack ${bed.start}-${bed.end}s (crack measured at ${bed.crackAt}s, mean ${bed.rms}dB).`);
  if (overlap) {
    console.log(`NOTE(${v}): long carrier (${carrierDur.toFixed(1)}s) — voice plays ${voiceStart}-${(voiceStart + voiceSpan).toFixed(1)}s (tail rides the smoke rise), endcard outro audio mixed from ${(openDur + bodyDur).toFixed(1)}s; carrier content beyond ${voiceSpan}s discarded.`);
  } else if (bedLen > 0.05) {
    console.log(`NOTE(${v}): carrier VO covers ${voiceStart}-${(voiceStart + voiceSpan).toFixed(1)}s; endcard hum beds to ${(openDur + bodyDur).toFixed(1)}s (modals after the VO). A full ~${total}s track would replace all reel audio.`);
  }
  const lockup = join(REELS, `_lockup_${v}.png`);
  // MKT-77: a preview build never lands on the serving name (the verify_public
  // cold-open precedent — held builds leave no serving-name collision behind).
  const outSuffix = ctaCut && CTA_PREVIEW ? '_cta_preview' : STAMP_HOOK_PREVIEW ? '_stamphook_preview' : PRO_SEAL_PREVIEW ? '_proseal_preview' : webLineSuffix;
  const out = join(REELS, `${kind}_${stamp}${outSuffix}.mp4`);
  const out1x1 = join(REELS, `${kind}_${stamp}_1x1.mp4`);
  const sheet = join(REELS, `${kind}_${stamp}${outSuffix}_contact.png`);

  if (!intro && !v2) sh(`ffmpeg -y -loglevel error -sseof -0.1 -i "${endcard}" -frames:v 1 -vf "scale=1080:1920:flags=lanczos" "${lockup}"`);

  // MKT-22: the intro identity chip. Rendered per kind, and ONLY when an intro
  // is active — the legacy 1.2s open is a bolt still with no anchor and nothing
  // to sit a shoulder chip on.
  // MKT-35: the chip is DATED from the same provenance-asserted `stamp` as the
  // body — never the render clock. Per-day PNG name so a stale same-kind chip
  // from a prior day can never be picked up by -y overwrite races.
  const chipPng = intro && !hookOpen && CHIP_LABELS[kind] ? join(REELS, `_chip_${kind}_${stamp}.png`) : null;
  if (chipPng) sh(`npx tsx scripts/render-intro-chip.ts ${kind} "${chipPng}" ${stamp}`);

  const wl = v2 ? await boardLayers(v, kind, bodyMode === 'public' ? 1 : isProKind(kind) ? 4 : 2, total, openDur + bodyDur, 6 + (stampHook ? 1 : 0)) : webLine(total, openDur + bodyDur, 6 + (sting ? 1 : 0) + (chipPng ? 1 : 0) + (stampHook ? 1 : 0), 'vid', REELS);   // null while the switch is off
  const stampIn = v2 ? '' : `fade=t=in:st=${+(openDur - 0.1).toFixed(2)}:d=0.45:alpha=1,`;   // on from frame one
  const msVoice = Math.round(voiceStart * 1000);
  const msBed = Math.round((voiceStart + voiceSpan) * 1000);
  const msOutro = Math.round((openDur + bodyDur) * 1000);
  sh(
    `ffmpeg -y -loglevel error ` +
    (v2
      ? `-f lavfi -t 0.1 -i anullsrc=r=48000:cl=stereo -i "${body}" -i "${endcard}" `   // [0] unused: keeps every index below
      : intro
      ? `-i "${intro.path}" -i "${body}" -i "${endcard}" `
      : `-loop 1 -framerate 60 -t ${OPEN} -i "${lockup}" -i "${body}" -i "${endcard}" `) +
    `-i "${carrier}" -i "${endcard}" ` +
    `-loop 1 -framerate 60 -t ${total} -i "${bodyMode === 'public' ? publicStampPng : ctaCut ? coveredStampPng : proSeal ? proSealStampPng : stampPng}" ` +
    // MKT-12: stinger takes input [6] — appended so [0]-[5] and every hardcoded
    // index in the graph below are undisturbed.
    (sting ? `-i "${sting.path}" ` : ``) +
    // MKT-22: chip appended LAST and its index computed, because the stinger
    // input above is conditional — a hardcoded [7] would silently become the
    // stinger's slot on a stinger-less kind and overlay the wrong stream.
    (chipPng ? `-loop 1 -framerate 60 -t ${total} -i "${chipPng}" ` : ``) +
    // MKT-80: hook stamp appended LAST, index computed like the chip's — the
    // stinger and chip inputs above are both conditional (and both null on the
    // cold-open public cut, but the index is derived, not assumed).
    (stampHook ? `-loop 1 -framerate 60 -t ${total} -i "${publicHookStampPng}" ` : ``) +
    (wl ? wl.inputs : ``) +
    `-filter_complex "` + (wl ? wl.graph : ``) +
    (v2 ? `` : intro
      ? `[0:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${openBase},setpts=PTS-STARTPTS[lk0];`
      : `[0:v]format=yuv420p,setsar=1,fps=60,settb=AVTB[lk0];`) +
    // Intro smoke → stinger smoke. Both are full-frame smoke but NOT the same
    // smoke (saturation 98.5 vs 119.8, different texture), so a hard cut pops —
    // hence a short dissolve rather than the butt-cut Phase 0 assumed.
    (v2 ? `` : sting
      ? `[6:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${STINGER_DUR},setpts=PTS-STARTPTS[stg];` +
        `[lk0][stg]xfade=transition=fade:duration=${INTRO_XFADE}:offset=${+(openBase - INTRO_XFADE).toFixed(2)}[lk];`
      : `[lk0]null[lk];`) +
    // Pad = dissolve only: xfade aligns input2's t=0 at `offset`, so the clone
    // covers exactly the crossfade window and real body motion starts at
    // openDur. Legacy (dissolve=OPEN, offset=0) is byte-identical to before.
    // MKT-77: the CTA cut trims the body to its grid still BEFORE the pad.
    `[1:v]${ctaCut ? `trim=duration=${bodyDur},setpts=PTS-STARTPTS,` : ''}tpad=start_duration=${v2 ? openDur : dissolve}:start_mode=clone,format=yuv420p,setsar=1,fps=60,settb=AVTB[${v2 ? 'openbody' : 'uix'}];` +
    (v2 ? `` : `[lk][uix]xfade=transition=custom:expr=${EASED}:duration=${dissolve}:offset=${+(openDur - dissolve).toFixed(2)}[openbody];`) +
    `[2:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${CARD},setpts=PTS-STARTPTS[cardv];` +
    `[openbody][cardv]concat=n=2:v=1:a=0[vraw];` +
    // Stamp rides the body only: in as the open dissolve settles, out before
    // the endcard cut so the lockup stays clean.
    // MKT-80: on the public cut the BOARD SEGMENT (openDur → openDur+GRID_DUR)
    // carries the hook stamp and the drop stamp takes over at the grid→modal
    // boundary. HARD CUT (2 frames), not a crossfade: the two plates share the
    // date and brand lines, only the eyebrow differs, and a 0.3s alpha cross
    // superimposed the two eyebrows into an unreadable smear (seen on the
    // 9/13 preview). The eyebrow snaps where the body content snaps.
    (stampHook
      ? `[5:v]format=rgba,fade=t=in:st=${(openDur + GRID_DUR).toFixed(2)}:d=0.034:alpha=1,fade=t=out:st=${(openDur + bodyDur - 0.55).toFixed(2)}:d=0.5:alpha=1[stmp];` +
        `[${6 + (sting ? 1 : 0) + (chipPng ? 1 : 0)}:v]format=rgba,${stampIn}fade=t=out:st=${(openDur + GRID_DUR - 0.034).toFixed(3)}:d=0.034:alpha=1[hstmp];` +
        `[vraw][hstmp]overlay=0:0[vidh];[vidh][stmp]overlay=0:0,format=yuv420p[vidst];`
      : `[5:v]format=rgba,${stampIn}fade=t=out:st=${(openDur + bodyDur - 0.55).toFixed(2)}:d=0.5:alpha=1[stmp];` +
        `[vraw][stmp]overlay=0:0,format=yuv420p[vidst];`) +
    // MKT-22/MKT-35: chip rides the INTRO only — FULL OPACITY FROM FRAME ONE
    // (frame one is the thumbnail; no fade-in by ruling), out well before the
    // intro→stinger crossfade at openBase−0.3 so it can never ghost through
    // the dissolve.
    (chipPng
      ? `[${sting ? 7 : 6}:v]format=rgba,` +
        `fade=t=out:st=${CHIP_OUT}:d=0.25:alpha=1[chip];` +
        `[vidst][chip]overlay=0:0,format=yuv420p[vid];`
      : `[vidst]null[vid];`) +
    (intro || v2
      // Intro mode: everything positioned by adelay and amixed — intro's own
      // audio 0→openDur, VO enters at openDur−0.4, hum bed fills any VO gap,
      // endcard outro audio from the scene cut (crack stays synced).
      ? (v2 ? `` : `[0:a]atrim=0:${openBase},asetpts=PTS-STARTPTS,aresample=48000,apad=whole_dur=${openBase},` +
        `afade=t=in:st=0:d=0.01,afade=t=out:st=${(openBase - 0.3).toFixed(2)}:d=0.3[introaud];`) +
        // Stinger keeps its own impact at its native position; it lands well
        // before the VO enters and ~22-25s clear of the endcard crack.
        (sting
          ? `[6:a]atrim=0:${STINGER_DUR},asetpts=PTS-STARTPTS,aresample=48000,` +
            `afade=t=out:st=${(STINGER_DUR - 0.25).toFixed(2)}:d=0.25,` +
            `adelay=${Math.round((openBase - INTRO_XFADE) * 1000)}|${Math.round((openBase - INTRO_XFADE) * 1000)}[stgaud];`
          : ``) +
        // MKT-77 `bed` voice: no [voice] stream at all — the hum bed spans the
        // whole window and the mix drops one input.
        (voiceOff ? `` :
          `[3:a]atrim=0:${voiceSpan},asetpts=PTS-STARTPTS,aresample=48000,` +
          `afade=t=in:st=0:d=0.01,afade=t=out:st=${(voiceSpan - 0.25).toFixed(2)}:d=0.25,` +
          `adelay=${msVoice}|${msVoice}[voice];`) +
        (bed ? humBed('[4:a]', bedLen, `,adelay=${msBed}|${msBed}[bed];`, bed) : ``) +
        `[2:a]atrim=0:${CARD},asetpts=PTS-STARTPTS,aresample=48000,` +
        `afade=t=in:st=0:d=0.05,afade=t=out:st=${(CARD - 0.4).toFixed(2)}:d=0.4,` +
        `adelay=${msOutro}|${msOutro}[outroaud];` +
        `${v2 ? '' : '[introaud]'}${sting ? '[stgaud]' : ''}${voiceOff ? '' : '[voice]'}${bedLen > 0.05 ? '[bed]' : ''}[outroaud]amix=inputs=${(v2 ? 1 : 2) + (voiceOff ? 0 : 1) + (bedLen > 0.05 ? 1 : 0) + (sting ? 1 : 0)}:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]" `
      : overlap
      ? `[3:a]atrim=0:${voiceSpan},asetpts=PTS-STARTPTS,aresample=48000,` +
        `afade=t=in:st=0:d=0.01,afade=t=out:st=${(voiceSpan - 0.25).toFixed(2)}:d=0.25[voice];` +
        `[2:a]atrim=0:${CARD},asetpts=PTS-STARTPTS,aresample=48000,` +
        `afade=t=in:st=0:d=0.05,afade=t=out:st=${(CARD - 0.4).toFixed(2)}:d=0.4,` +
        `adelay=${Math.round((OPEN + bodyDur) * 1000)}|${Math.round((OPEN + bodyDur) * 1000)}[outroaud];` +
        `[voice][outroaud]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]" `
      : `[3:a]atrim=0:${voiceSpan},asetpts=PTS-STARTPTS,aresample=48000,` +
    `afade=t=in:st=0:d=0.01,afade=t=out:st=${(voiceSpan - XFADE_A).toFixed(2)}:d=${XFADE_A}[voice];` +
    (bed ? humBed('[4:a]', bedLen, `[bed];`, bed) : ``) +
    `[2:a]atrim=0:${CARD},asetpts=PTS-STARTPTS,aresample=48000,` +
    `afade=t=in:st=0:d=0.05,afade=t=out:st=${(CARD - 0.4).toFixed(2)}:d=0.4[cardaud];` +
    (bedLen > 0.05
      ? `[voice][bed][cardaud]concat=n=3:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[a]" `
      : `[voice][cardaud]concat=n=2:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[a]" `)) +
    `-map "[${wl ? wl.out : 'vid'}]" -map "[a]" -t ${total} -r 60 -c:v libx264 -profile:v high -crf 18 -pix_fmt yuv420p ` +
    // MKT-77: the CTA cut records itself in the final's container (hm_cut +
    // the voice choice) so a published file can be told from a classic one.
    `-c:a aac -ar 48000 -movflags +faststart${v2 || ctaCut || stampHook || proSeal ? '+use_metadata_tags' : ''} ` +
    // MKT-90: the final records the seal so a published file can be told from
    // a classic-stamp one (the hm_cut / hm_stamp_hook rule).
    (proSeal ? `-metadata hm_pro_seal="${PRO_ROOM_STAMP_EYEBROW || 'on'}" ` : ``) +
    (v2 ? `-metadata hm_open="v2" ` : ``) +
    (ctaCut ? `-metadata hm_cut="cta" -metadata hm_cta_voice="${CTA_VOICE}" ` : ``) +
    // MKT-80: the final records the stamp hook so a published file can be told
    // from a classic-stamp one (same reason as hm_cut).
    (stampHook ? `-metadata hm_stamp_hook="${PUBLIC_STAMP_HOOK_EYEBROW}" ` : ``) +
    `"${out}"`,
  );
  webTail(out, isoDate);   // REEL-WEB-02: the web app beat and the last card; no-op while the switch is off

  // MKT-39 addendum (operator, 2026-07-31): the 1:1 feed cut is RETIRED from
  // assembly — 0 of 48 logged posts ever referenced one, and it was 37% of
  // bucket storage plus 8 encodes per daily run. Every consumer is
  // null-tolerant (publish existsSync-guards it, retention filters null,
  // ReelsView hides the button), so nothing else changes. To resurrect for a
  // platform that genuinely needs 1:1, re-add:
  //   sh(`ffmpeg -y -loglevel error -i "${out}" -vf "crop=1080:1080:0:420"
  //       -c:v libx264 -profile:v high -crf 18 -pix_fmt yuv420p -c:a copy
  //       -movflags +faststart "${out1x1}"`);
  void out1x1;

  // Same beats relative to the (possibly intro-shifted) timeline — legacy
  // openDur=1.2 reproduces the original [0, 3, 6.5, 12, 18.6, 23.3].
  // MKT-11: sample the MIDPOINT of every modal (the old 6-wide strip caught
  // only modals 1 and 4), so all six in-UI panel placements are verifiable in
  // one artifact. Intro + endcard bookend it, keeping the reel arc visible; the
  // grid tile was dropped as least informative — no panel, no stamp change.
  // MKT-77: the CTA cut has no modals — sample the card (frame one + settled),
  // the dissolve, the covered board (three points), the endcard's arrival and
  // its settled lockup. Same 4x2 sheet geometry, so KIND_UI needs nothing.
  const STAMPS = (ctaCut
    ? [0, 1.0, openDur + 0.2, openDur + 0.8, openDur + bodyDur / 2, openDur + bodyDur - 0.3, total - 1.3, total - 0.4]
    : [
      0,
      ...Array.from({ length: MODAL_COUNT }, (_, i) => modalWindow(openDur, GRID_DUR, MODAL_HOLD, i)[0] + MODAL_HOLD / 2),
      total - 0.4,
    ]).map(t => +t.toFixed(1));
  STAMPS.forEach((t, i) => sh(`ffmpeg -y -loglevel error -ss ${t} -i "${out}" -frames:v 1 -vf "scale=270:480" "${join(REELS, `_cs_${v}${i}.png`)}"`));
  const inputs = STAMPS.map((_, i) => `-i "${join(REELS, `_cs_${v}${i}.png`)}"`).join(' ');
  sh(`ffmpeg -y -loglevel error ${inputs} -filter_complex "[0][1][2][3]hstack=4[r0];[4][5][6][7]hstack=4[r1];[r0][r1]vstack=2" "${sheet}"`);

  const dur = execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${out}"`).toString().trim();
  console.log(`${kind.toUpperCase()} reel: ${out} · duration ${dur}s · contact sheet written (1:1 retired, MKT-39)`);
  if (ctaCut) {
    const furniture = HOOK_DUR + CARD;
    console.log(
      `NOTE(${v}): CTA CUT totals — card ${HOOK_DUR}s + board ${bodyDur}s + endcard ${CARD}s = ${total}s · ` +
      `furniture ${furniture.toFixed(1)}s = ${((furniture / total) * 100).toFixed(1)}% (a CTA cut's number, not the 38–44% information band) · ` +
      `voice ${voiceOff ? 'none (bed)' : `${voiceStart}–${(voiceStart + voiceSpan).toFixed(2)}s`}.`,
    );
  }
}
})().catch(e => { console.error(String(e?.message ?? e)); process.exit(1); });

/** REEL-OPEN-1: the line over the board, then the ask (in the gap under the date stamp on the board and the pick pages, lower on the closing card). */
async function boardLayers(v: string, kind: string, tier: Tier, total: number, cardAt: number, first: number) {
  const f = (n: string) => join(REELS, `_open_${n}_${v}_${stamp}.png`);
  const layers: Layer[] = [{ path: await drawBoardLine(f('line'), await storedEarlyP, tier), from: 0, to: ASK_FROM }];
  if (webLineOn()) {
    layers.push({ path: await drawAsk(f('ask'), kind, 1284, tier), from: ASK_FROM, to: cardAt });
    // The closing card of every other kind carries the address itself (endcard-config ENDCARD_TAP_LINE).
    if (isProKind(kind)) {
      layers.push({ path: await drawAsk(f('askcard'), kind, 1580, tier), from: cardAt, to: total });
      layers.push({ path: await drawSignIn(f('signin')), from: +(cardAt + TEXT_FADE_IN).toFixed(2), to: total, fade: TEXT_FADE_DUR });   // with the card's own text
    }
  }
  console.log(`NOTE(${v}): OPENS ON THE BOARD (REEL-OPEN-1), "${(await storedEarlyP) ? "Today's six. Posted before the draw." : "Today's six."}"`);
  return openLayers(layers, first, 'vid', total);
}
