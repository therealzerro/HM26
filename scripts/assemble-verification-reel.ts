// MKT-02 Phase 2 — daily "Yesterday's Receipts" reel assembly.
//
//   [0.0-1.2s] bolt open: settled lockup frame from verif_endcard.mp4 tail,
//              1.2s smoothstep-eased dissolve into the UI segment's frame 0.
//              (Chosen over the endcard's first 1.2s, which is smoke only —
//              the bolt hasn't formed yet; a formation cut joined poorly.)
//   [1.2-7.5s] ui_verify_YYYYMMDD.mp4 (6.3s, from render-verification-reel).
//   [then]     the endcard's FIRST 6.5s as a true outro (MKT-31 addendum) —
//              formation fills the frame, text fades in 4.5-5.2s, settled
//              hold to the cut. The old window was the LAST 2.5s: a hard cut
//              to the settled composition, whose bolt ends ~y756 while the
//              text band starts 1150 — ~500px of static dead frame on every
//              proven motion, which is why the close read as stranded. The
//              endcard's audio stays unused (verify's ruling: carrier, then
//              silence); the settled tail frame still serves the legacy open.
//   Audio:     verif_carrier.mp4 track across the full 10.0s, -14 LUFS,
//              10ms de-click edge fades — no other sound.
//
// MKT-08: when assets/marketing/anchor_intro.mp4 is present it REPLACES the
// bolt open — intro plays full length (own audio), final smoke dissolves
// (0.8s) into the UI segment, carrier enters 0.4s before the dissolve
// completes and covers the rest. Total becomes introDur + 8.8s. Missing or
// unusable intro → legacy 10.0s reel, identical output (scripts/reel-intro.ts).
//
// Usage: tsx scripts/assemble-verification-reel.ts [YYYYMMDD]
//   (defaults to yesterday ET; expects ui_verify_<stamp>.mp4 already rendered)
import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { assertBodyDate, assertBodyPublic, readStrikeAt, readLanded, readStraightState, readBest } from './reel-provenance';
import { HOOK_DUR, HOOK_DISSOLVE, VERIFY_PUBLIC_COLD_OPEN_FROM, PUBLIC_MIN_VERIFIED, publicReceiptsGate } from './public-hook-config';
import { probeStrikeOverlay, strikeFilter } from './strike-config';
import { resolveEndcard } from './reel-endcard';
import { CHIP_LABELS } from './intro-chip-config';
import { webLine, webLineOn, webLineSuffix, webTail } from './reel-web-line';
import { REEL_OPEN_V2, ASK_FROM, OPEN_BEAT, drawAsk, drawTile, openLayers } from './reel-open';
import { join, resolve } from 'node:path';
import { probeAnchorIntro, INTRO_DISSOLVE, INTRO_VO_LEAD } from './reel-intro';
import { resolveCarrier, audioDur } from './reel-carrier';
import { probeStinger, stingerAdds } from './reel-stinger';
import { STINGER_DUR, INTRO_XFADE } from './stinger-config';
import { COVER_LIFT_SECONDS } from './render-verify-slate';

const ASSETS = resolve('assets/marketing');
const REELS = join(ASSETS, 'verify_reels');

/**
 * ⚠ NO `timeZone` ON THE OUTPUT FORMAT — see the long note on the identical
 * function in render-verification-reel.ts. Line 1 already rebases into ET
 * wall-clock, so formatting with the timezone shifts a second time and returns
 * D−2 below 04:00 ET. Fixed 2026-08-01, when this and the renderer agreed on
 * 07-30 while publish-reels correctly wanted 07-31 — the renderer, the
 * assembler and the publisher must all compute the same day.
 */
function yesterdayET(): string {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  now.setDate(now.getDate() - 1);
  return now.toLocaleDateString('en-CA').replace(/-/g, '');
}
function todayET(): string {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  return now.toLocaleDateString('en-CA').replace(/-/g, '');
}

// MKT-40: `--variant=public` assembles the PUBLIC grading half — masked body,
// public intro, its own endcard copy — sharing verify's carrier, stinger
// (seal) and ribbon. Everything else in this file is common to both kinds.
const PUBLIC = process.argv.includes('--variant=public');
// MKT-62 — `--kind=verify_midday`: the SAME-DAY MIDDAY VERIFY. A new KIND, not
// a variant: today's date, its own FIXED set (rise intro / sameday carrier /
// sameday endcard — pinned, never pooled), NO STINGER by ruling (the chip
// identifies at frame one; the standing-Anchor beat lands straight into the
// covered board; the 1-box floor day measured 63.8% with one = the number that
// barred verify's stinger), free group only.
const MIDDAY = process.argv.includes('--kind=verify_midday');
if (MIDDAY && PUBLIC) { console.error('ABORT: verify_midday has no public variant (MKT-62 ruling).'); process.exit(1); }
void (async () => {
const KIND = MIDDAY ? 'verify_midday' : PUBLIC ? 'verify_public' : 'verify';
const stamp = process.argv.slice(2).find(a => !a.startsWith('--')) ?? (MIDDAY ? todayET() : yesterdayET());
// MKT-75 — verify_public COLD OPEN (MKT-66's treatment on the receipts cut).
// Content agent ruling 2026-09-08: build during the 9/9→9/23 bundle window,
// go live 2026-09-24 so its effect reads in isolation. Until the flip date the
// public half keeps the MKT-40 classic open; `--cold-open` forces a PREVIEW
// build (suffixed output, never published — for gating and eyeballing);
// `--classic-open` restores the old open after the flip. Group verify and
// verify_midday are untouched (members open those on purpose; MKT-62 has its
// own open ruling).
const FORCE_COLD = process.argv.includes('--cold-open');
const CLASSIC = process.argv.includes('--classic-open');
const flipped = todayET() >= VERIFY_PUBLIC_COLD_OPEN_FROM;
let coldOpen = PUBLIC && !MIDDAY && !CLASSIC && (FORCE_COLD || flipped);
const PREVIEW = coldOpen && !flipped;
if (FORCE_COLD && !PUBLIC) { console.error('ABORT: --cold-open applies to --variant=public only (MKT-75).'); process.exit(1); }
const ui = join(REELS, MIDDAY ? `ui_verify_midday_${stamp}.mp4` : `ui_verify${PUBLIC ? '_public' : ''}_${stamp}.mp4`);
if (!existsSync(ui)) {
  console.error(`ABORT: ${ui} not found — run the render step first (${MIDDAY ? 'npm run reel:verify-midday' : 'npm run reel:verify'}).`);
  process.exit(1);
}
// MKT-18: the check above validates a FILENAME, not the pixels. Verify had the
// identical gap as the slate assembler — a body copied to another day's name
// would be stamped with that day's "✓ VERIFIED RESULTS" chip, which on a
// receipts reel means publishing one day's outcomes as another's.
assertBodyDate(ui, `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`, MIDDAY ? 'npm run reel:verify-midday' : 'npm run reel:verify');
// ⛔ OPERATOR RULING 2026-09-21 (overrides the content agent's close ruling 1,
// the "miss-day hook"): THE OPERATOR WILL NEVER POST A VERIFY THAT SHOWS A
// NO-MATCH DAY. So a verify_public whose All-Day board landed 0 of N is not
// built at all — classic open or cold open. This is a SKIP (exit 0), not an
// abort: `reel:verify` is an &&-chain and the group verify (which has its own
// rows on such a day — 9/20 had one) must still reach publish-reels, which is
// existsSync-filtered and registers verify alone. Any earlier same-stamp
// public final is removed so a re-run can never publish a stale zero-day cut.
// Group verify is untouched: a day with zero matches on EVERY board already
// aborts at the renderer (no confirmed matches → no reel).
// ⛔ OPERATOR RULING 2026-10-19 (MKT-91) raises the floor: verify_public is
// built only when the All-Day board landed PUBLIC_MIN_VERIFIED (3) or more.
// 1 or 2 of 6 is now the same SKIP as 0 of 6. A body with no hm_landed tag
// (pre-MKT-75 render) is below the floor too — fail-closed, same as the
// COUNT GATE below would have refused it.
if (PUBLIC && !MIDDAY) {
  const landed0 = readLanded(ui);
  const gate = publicReceiptsGate(landed0?.landed ?? null, landed0?.total ?? null);
  if (!gate.ok) {
    for (const stale of [join(REELS, `verify_public_${stamp}.mp4`), join(REELS, `verify_public_${stamp}_contact.png`), join(REELS, `verify_public_${stamp}_1x1.mp4`)]) {
      if (existsSync(stale)) { rmSync(stale, { force: true }); console.log(`NOTE(${KIND}): removed stale ${stale} (a below-floor cut must not be published).`); }
    }
    console.log(`SKIP(${KIND}): ${gate.why} for ${stamp} — OPERATOR RULING 2026-10-19 (MKT-91, supersedes the 9/21 zero-day rule): the public receipts cut is built only on a ${PUBLIC_MIN_VERIFIED}-or-more day. Group verify continues; no verify_public today.`);
    process.exit(0);
  }
  console.log(`NOTE(${KIND}): PUBLIC RECEIPTS FLOOR PASS (MKT-91) — ${gate.why}.`);
}
// MKT-40: a full-fidelity body posing as public would carry real digits onto
// a public feed — the tag is written by the renderer's --public path only.
if (PUBLIC) assertBodyPublic(ui, 'tsx scripts/render-verification-reel.ts --public');
// MKT-19: the two reads below were inline `verif_endcard.mp4` literals — the
// close AND the legacy fallback open, which takes the endcard's final frame.
// Both now resolve through the shared resolver. Verify never uses a hum bed (its
// soundtrack is verif_carrier), so needsBed is false.
const vEndcard = resolveEndcard(ASSETS, KIND, `${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}`, false);
console.log(`NOTE(${KIND}): endcard motion → ${vEndcard.motion.label} [${vEndcard.name}].`);
const outBase = (MIDDAY ? `verify_midday_${stamp}` : PUBLIC ? `verify_public_${stamp}` : `verify_reel_${stamp}`) + (PREVIEW ? '_coldopen_preview' : '');
if (PREVIEW) console.log(`NOTE(${KIND}): COLD-OPEN PREVIEW build — output suffixed _coldopen_preview; the registered cut is untouched. Live from ${VERIFY_PUBLIC_COLD_OPEN_FROM}.`);
const out = join(REELS, `${outBase}${webLineSuffix}.mp4`);
const out1x1 = join(REELS, `${outBase}_1x1.mp4`);
const bolt = join(REELS, `_bolt_lockup.png`);
const sheet = join(REELS, `${outBase}${webLineSuffix}_contact.png`);
const sh = (c: string) => execSync(c, { stdio: 'inherit' });

// xfade P counts DOWN 1→0 — ease on q=(1-P) so the dissolve runs bolt→ui.
const EASED = `'st(0,(1-P)*(1-P)*(3-2*(1-P)));A*(1-ld(0))+B*ld(0)'`;

// MKT-07 slate stamp: "✓ VERIFIED RESULTS" + yesterday's date, burned over the
// UI segment (cross-scope page, so no scope tag). Overlay layer only — the
// rotating carrier/endcard assets stay date-agnostic.
// MKT-62: the same-day kind has its own ribbon purpose (TODAY'S MIDDAY ·
// GRADED) — verify's YESTERDAY'S RECEIPTS is wrong on it. Own PNG name too, so
// a same-stamp verify re-run never picks up the other kind's ribbon.
const stampPng = join(REELS, MIDDAY ? `_stamp_midday_${stamp}.png` : `_stamp_${stamp}.png`);
sh(`npx tsx scripts/render-reel-stamp.ts ${MIDDAY ? 'verify_midday' : 'verify'} ${stamp} - "${stampPng}"`);

const uiDur = +parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${ui}"`).toString()).toFixed(2);
// Board segment length — F_SLATE's 2.5s, plus the cover-lift on verify_midday.
// MKT-69: verify_midday carries TWO boards — Midday (cover-lift + 2.5s graded)
// then All-Day (2.5s graded) — so its board segment is 2.5 + cover-lift + 2.5.
// Mirrors the renderer's F_BOARD; the ribbon rides the whole segment.
const BOARD_SEG = 2.5 + (MIDDAY ? COVER_LIFT_SECONDS + 2.5 : 0);
// MKT-31 addendum: the outro takes the endcard's FIRST 6.5s (All-Day's proven
// window) instead of its last 2.5s. 6.5 covers formation + text fade (4.5-5.2)
// + a settled hold, and matches assemble-allday-reels' CARD.
const CARD = 6.5;
// ⚠ THE INTRO IS DELIBERATELY DATE-LESS AND THE STINGER IS NOT. Verify draws a
// FIXED intro by MKT-17 ruling (its own anchor_intro_verify.mp4, never a
// rotation member), so passing a date here would be wrong. The stinger has no
// such ruling — and omitting the date was a real divergence, caught by preflight
// on 2026-07-29: `reel:check` reported "verify stinger selection → imprint"
// while this assembler was resolving the unversioned fallback, because
// stingerCandidates builds its rotation from dateISO and gets an empty list
// without one. Preflight reporting a beat the assembler will not use is exactly
// the failure the "check the RESOLVED file, not the incumbent" rule exists to
// prevent, so verify now rotates like every other kind.
// MKT-40: the public half opens on the cold-audience public intro; the group
// half keeps verify's own fixed file. Both are FIXED_INTRO entries.
const best = REEL_OPEN_V2 ? readBest(ui) : null;
// A body that cannot name its match opens the old way: the day never loses its reel to the opening.
const v2 = best != null && (PUBLIC || !!best.number);
if (REEL_OPEN_V2 && !v2) console.log(`FALLBACK(${KIND}): the body does not say where its best match landed; opening the old way (REEL-OPEN-1).`);
if (v2) coldOpen = false;   // REEL-OPEN-1: the match tile is frame one; no card, presenter clip, stinger or chip
let intro = coldOpen || v2 ? null : probeAnchorIntro(ASSETS, KIND);
if (coldOpen) {
  // The hook card: YESTERDAY'S RECEIPTS · "N of 6" · SIGNALS VERIFIED, gold,
  // computed independently (histories comboset match) for the SAME All-Day
  // board this body grades. verify's stamp IS the receipts date (no shift).
  const hook = join(REELS, `_hook_${KIND}_${stamp}.mp4`);
  // MKT-94 (Ledger ruling 2026-12-12): a hook card that cannot RENDER (tier-1
  // lint, browser, ffmpeg) falls back to the classic open instead of aborting.
  // The COUNT GATE below is NOT softened — a card that renders with the wrong
  // count still stops the public cut (which is isolated from the group verify).
  try {
    sh(`npx tsx scripts/render-public-hook.ts ${stamp} "${hook}" --kind=verify_public`);
  } catch {
    coldOpen = false;
    console.log(`FALLBACK(${KIND}): the hook card failed to render — opening CLASSIC today (anchor intro + stinger), MKT-94.`);
  }
}
if (!coldOpen && !intro && !v2) intro = probeAnchorIntro(ASSETS, KIND);
if (coldOpen) {
  const hook = join(REELS, `_hook_${KIND}_${stamp}.mp4`);
  // ⛔ THE COUNT GATE — HARD, FAIL-CLOSED (content agent ruling 2026-09-08).
  // The card's count and the board segment's "N OF 6 LANDED" come from two
  // computations. If either is missing or they disagree, THE REEL MUST NOT
  // BUILD: a verification reel that contradicts itself in its first three
  // seconds is the worst defect this product can ship.
  const tag = (k: string) => execSync(`ffprobe -v error -show_entries format_tags=${k} -of default=nw=1:nk=1 "${hook}"`).toString().trim();
  const hookVerified = parseInt(tag('hm_hook_verified'), 10), hookTotal = parseInt(tag('hm_hook_total'), 10);
  const body = readLanded(ui);
  if (!Number.isFinite(hookVerified) || !Number.isFinite(hookTotal)) {
    console.error(`ABORT(${KIND}): COUNT GATE — the hook card carries no count (30d/no-data shape or receipts fetch failed); a cold open needs "N of M" on both sides. Re-run with --classic-open, or fix the receipts read.`);
    process.exit(1);
  }
  if (!body) {
    console.error(`ABORT(${KIND}): COUNT GATE — the body carries no ${'hm_landed'} tag (pre-MKT-75 render). Re-run: tsx scripts/render-verification-reel.ts --public`);
    process.exit(1);
  }
  if (hookVerified !== body.landed || hookTotal !== body.total) {
    console.error(`ABORT(${KIND}): COUNT GATE — hook card says ${hookVerified} of ${hookTotal}, body says ${body.landed} of ${body.total} for ${stamp}. The reel would contradict itself; not building. Reconcile histories vs adaptive_tracking for this date first.`);
    process.exit(1);
  }
  console.log(`NOTE(${KIND}): COUNT GATE PASS — hook ${hookVerified} of ${hookTotal} = body ${body.landed} of ${body.total}.`);
  intro = { path: hook, dur: HOOK_DUR, label: 'cold open · receipts hook, gold (MKT-75)' };
  console.log(`NOTE(${KIND}): COLD OPEN — board on screen at ${HOOK_DUR}s (classic open ≈ 8.7s); no anchor intro, no stinger, no shoulder chip.`);
}
// MKT-12 wired this; MKT-27 ENABLED it, once the readable-holds body made the
// branding ratio defensible (64% → 44%). See stinger-config for the ordering.
// MKT-40: DELIBERATELY 'verify' for both kinds — verify_public SHARES the
// built stinger files (identical text "HITMASTER ZK6 / YESTERDAY'S RECEIPTS",
// same seal pin, same headline-dominant layout). A per-kind build here would
// duplicate byte-identical clips and widen the stray-scan surface for nothing.
// MKT-62: NO STINGER on verify_midday — a ruling, not a missing asset. Stated
// here rather than as an absent STINGERS entry so nobody "fixes" it by adding
// one: ratio (63.8% on the 1-box floor day = the barred number), the chip
// already identifies at frame one, and intro → covered board reads better
// direct than through a branded interstitial.
// MKT-75: no stinger on the cold open either — the hook dissolves straight
// into the board (same shape as allday_public's MKT-66 open).
const isoDay = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
if (v2 && best) {
  intro = { path: await drawTile(join(REELS, `_open_tile_${KIND}_${stamp}.png`), best, isoDay, PUBLIC), dur: OPEN_BEAT, label: 'the best match (REEL-OPEN-1)' };
  console.log(`NOTE(${KIND}): OPENS ON THE MATCH (REEL-OPEN-1), ${best.straight ? 'straight' : 'box'}.`);
}
const sting = v2 || MIDDAY || coldOpen ? null : probeStinger(ASSETS, 'verify', `${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}`);
const openBase = intro ? intro.dur : 1.2;
const openDur = +(openBase + stingerAdds(sting)).toFixed(2);
const dissolve = intro ? (coldOpen || v2 ? HOOK_DISSOLVE : INTRO_DISSOLVE) : 1.2;
const total = +(openDur + uiDur + CARD).toFixed(2);
// MKT-94 / H3 (Ledger R15): on the public cold open the voice starts at frame
// 0, over the hook card (was HOOK_DUR − INTRO_VO_LEAD = 1.6s of silence).
// `--classic-vo` restores the old entry point.
const voFromZero = (coldOpen || v2) && !process.argv.includes('--classic-vo');
const voiceStart = intro ? (voFromZero ? 0 : +(openDur - INTRO_VO_LEAD).toFixed(2)) : 0;
if (voFromZero) console.log(`NOTE(${KIND}): VOICE FROM FRAME 0 (H3, MKT-94).`);
// uiDur + CARD + INTRO_VO_LEAD. ⚠ The wider window changes pt2 eligibility:
// days whose join was dropped against the old uiDur+2.5 window can now take it
// whole, so the sign-off plays out over the endcard formation — ending before
// the lockup settles (text opaque at openDur+uiDur+5.2).
const carrierNeed = +(total - voiceStart).toFixed(2);
// MKT-27: THE CARRIER NO LONGER COVERS THE WHOLE REEL, AND THAT IS A RULING, NOT
// A BUG. The readable-holds rewrite put the body at 8.6-14.0s, so `carrierNeed`
// (11.5-16.9s) now exceeds the 10.005s verif_carrier on every day. The atrim
// below simply yields the whole track and the reel plays out under the closing
// holds in silence — the operator's stated option, on the grounds that on a
// receipts reel the footage is the argument.
//
// Two consequences worth stating rather than discovering:
//   • The gap is INDEPENDENT OF THE STINGER. carrierNeed derives from uiDur and
//     the VO lead, not from openDur, and the stinger carries its own audio over
//     the intro — so enabling it does not widen the silence by a frame.
//   • apad in the filtergraph is what keeps the AUDIO STREAM as long as the
//     container. Without it the stream ended ~6.5s early, which is legal mp4 but
//     is the kind of thing a platform transcoder is entitled to mishandle.
// `verif_carrier_pt2` (landed 2026-07-29) closes most of it — see below.
//
// MKT-09/MKT-20: resolved from the carrier registry by KIND.
// MKT-27: `carrierNeed` is passed so the pt2 sign-off plays WHOLE or is dropped
// — see resolveCarrier's needSec note for why verify is the only kind that does.
// MKT-40: 'verify' for both kinds — the carrier pair is SHARED (Phase 0 free
// win: the spoken lines transcribe Q2-clean at tier 1, so the public half
// costs zero generation).
// MKT-62: verify_midday resolves ITS OWN pinned carrier (set of one, no pt2).
const verifCarrier = resolveCarrier(
  ASSETS, MIDDAY ? 'verify_midday' : 'verify', `${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}`, undefined, carrierNeed,
);
if (verifCarrier.joined) {
  console.log(`NOTE: carrier joined from ${verifCarrier.parts.length} parts (${verifCarrier.parts.map(p => p.split('/').pop()).join(' + ')}).`);
}
// Report the ACTUAL uncovered tail, from the carrier that resolved rather than
// from an assumed part-1 length — the whole point of the pt2 lane is that this
// number changes, and a hardcoded 10.005 would keep printing the old gap.
{
  const covered = Math.min(audioDur(verifCarrier.path), carrierNeed);
  const gap = +(carrierNeed - covered).toFixed(2);
  console.log(
    gap > 0.05
      ? `NOTE(${KIND}): VO covers ${(voiceStart + covered).toFixed(2)}s of a ${total}s reel — ` +
        `the last ${gap.toFixed(2)}s carries the endcard's own audio (MKT-41; it was silence until then).`
      : `NOTE(${KIND}): VO covers the full ${total}s reel (${verifCarrier.joined ? 'joined' : 'single-part'} carrier).`,
  );
}
// MKT-22: intro identity chip — "YESTERDAY'S RESULTS", green accent to match
// the verify stamp. Only with an intro active; the legacy open is a bolt still.
// MKT-35: dated from `stamp` — which for verify IS yesterday (the receipts'
// content date, provenance-asserted above), so the chip's date line agrees
// with its own YESTERDAY'S RESULTS heading and distinguishes the save from
// the same morning's All-Day drop in a camera roll.
// MKT-75: no shoulder chip on the cold open — the card IS frame one.
const chipPng = intro && !coldOpen && !v2 && CHIP_LABELS[KIND] ? join(REELS, `_chip_${KIND}_${stamp}.png`) : null;
if (chipPng) sh(`npx tsx scripts/render-intro-chip.ts ${KIND} "${chipPng}" ${stamp}`);

// MKT-63 — THE STRIKE. Fires on ALL THREE verify kinds when (a) the overlay
// resolves (probe refuses missing/defective/wrong-resolution — the reel then
// assembles byte-identical to a strike-less day) and (b) the body carries the
// renderer's STRIKE_TAG, written only when the FIRST hold is a STRAIGHT row.
// Once per reel by construction: one overlay, one window, and straights-first
// featuring makes the first straight the first hold. On the public cut the
// strike carries no data (marks exact order visually over a masked row); the
// asset's rendered-glyph risk is handled by the sparkle mask in strike-config
// and asserted by preflight's checkStrikeOverlay.
const strikeOv = probeStrikeOverlay(ASSETS);
const bodyStrikeAt = strikeOv ? readStrikeAt(ui) : null;
const strike = strikeOv && bodyStrikeAt != null
  ? { path: strikeOv.path, t0: +(openDur + bodyStrikeAt).toFixed(2) }
  : null;
if (strike) console.log(`NOTE(${KIND}): STRAIGHT MATCH strike at ${strike.t0}s (first hold; once per reel — MKT-63).`);
// ⚠ Input LAST so the sting/chip index arithmetic above stays untouched.
const strikeIdx = 5 + (sting ? 1 : 0) + (chipPng ? 1 : 0);

// MKT-86 — THE STRAIGHT STATE STAMP (operator order 2026-10-15). On verify and
// verify_midday ONLY: when the strike fires AND the body names the state of
// that first straight hold (STRAIGHT_STATE_TAG, written beside the strike
// offset by the renderer), an exaggerated "STRAIGHT MATCH · <STATE>" plate is
// rendered per build (like the chip) and composited over the hold from
// 0.35s after the bolt to the hold's end. Never on the public cut — tier 1
// forbids state names and the STRAIGHT word (MKT-30/MKT-40) — and never
// without the strike, so the two conditional beats can only land together.
const straightState = strike && !PUBLIC ? readStraightState(ui) : null;
const stateStampPng = straightState ? join(REELS, `_straight_${KIND}_${stamp}.png`) : null;
if (stateStampPng) sh(`npx tsx scripts/render-straight-stamp.ts "${straightState}" "${stateStampPng}"`);
const stateStamp = stateStampPng && strike
  ? { path: stateStampPng, a: +(strike.t0 + 0.35).toFixed(2), b: +(strike.t0 + 2.0).toFixed(2) }
  : null;
if (strike && !PUBLIC && !stateStamp) console.log(`NOTE(${KIND}): strike fires but the body carries no state for the first hold — no state stamp (MKT-86).`);
if (stateStamp) console.log(`NOTE(${KIND}): STRAIGHT MATCH state stamp "${straightState}" over the first hold ${stateStamp.a}–${stateStamp.b}s (MKT-86).`);
// Input after the strike (which is itself input LAST above): index = strikeIdx + 1.
const stateIdx = strikeIdx + 1;

const msVoice = Math.round(voiceStart * 1000);
const wl = v2 ? await verifyLayers(5 + [strike, stateStamp].filter(Boolean).length) : webLine(total, openDur + uiDur, 5 + [sting, chipPng, strike, stateStamp].filter(Boolean).length, 'v', REELS);   // null while the switch is off

// 1. Settled lockup frame from the endcard tail (legacy open only).
if (!intro) sh(`ffmpeg -y -loglevel error -sseof -0.1 -i "${vEndcard.path}" -frames:v 1 -vf "scale=1080:1920:flags=lanczos" "${bolt}"`);

// 2. Single-pass assembly: open+body (xfade) ++ endcard tail, carrier audio.
sh(
  `ffmpeg -y -loglevel error ` +
  (intro
    ? `${v2 ? `-loop 1 -framerate 60 -t ${OPEN_BEAT} ` : ''}-i "${intro.path}" `                                  // [0] anchor intro
    : `-loop 1 -framerate 60 -t 1.2 -i "${bolt}" `) +        // [0] bolt still
  `-i "${ui}" ` +                                           // [1] ui segment 6.3s
  `-i "${vEndcard.path}" ` + // [2] endcard — first CARD seconds (MKT-31 addendum)
  `-i "${verifCarrier.path}" ` +                            // [3] carrier (audio, MKT-09 parts-aware)
  `-loop 1 -framerate 60 -t ${total} -i "${stampPng}" ` +    // [4] slate stamp
  (sting ? `-i "${sting.path}" ` : ``) +                     // [5] stinger (MKT-12)
  // MKT-22: chip LAST, index computed — the stinger input is conditional, so a
  // hardcoded index would take the stinger's slot on a stinger-less build.
  (chipPng ? `-loop 1 -framerate 60 -t ${total} -i "${chipPng}" ` : ``) +
  (strike ? `-i "${strike.path}" ` : ``) +                   // [strikeIdx] strike overlay (MKT-63; video only, audio NEVER mapped)
  (stateStamp ? `-loop 1 -framerate 60 -t ${total} -i "${stateStamp.path}" ` : ``) + // [stateIdx] straight state stamp (MKT-86)
  (wl ? wl.inputs : ``) +
  `-filter_complex "` + (wl ? wl.graph : ``) +
  (intro
    ? `[0:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${openBase},setpts=PTS-STARTPTS[bolt0];`
    : `[0:v]format=yuv420p,setsar=1,fps=60,settb=AVTB[bolt0];`) +
  (sting
    ? `[5:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${STINGER_DUR},setpts=PTS-STARTPTS[stg];` +
      `[bolt0][stg]xfade=transition=fade:duration=${INTRO_XFADE}:offset=${+(openBase - INTRO_XFADE).toFixed(2)}[bolt];`
    : `[bolt0]null[bolt];`) +
  // Pad = dissolve only (see assemble-allday-reels.ts); legacy is unchanged.
  `[1:v]tpad=start_duration=${dissolve}:start_mode=clone,format=yuv420p,setsar=1,fps=60,settb=AVTB[uix];` +
  `[bolt][uix]xfade=transition=custom:expr=${EASED}:duration=${dissolve}:offset=${+(openDur - dissolve).toFixed(2)}[openbody];` +
  `[2:v]scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1,fps=60,settb=AVTB,trim=duration=${CARD},setpts=PTS-STARTPTS[card];` +
  `[openbody][card]concat=n=2:v=1:a=0[vraw];` +
  // MKT-63: the strike blends over the assembled timeline BEFORE the ribbon/
  // chip layers (they are furniture; the strike is content-adjacent). Outside
  // its window the padded top layer is true black and screen-with-black is
  // identity — no enable= timeline, no EOF race. Strike-less days take the
  // null path and the graph is byte-identical to pre-MKT-63.
  (strike ? strikeFilter(strikeIdx, 'vraw', 'vsk', strike.t0, total) : `[vraw]null[vsk];`) +
  // MKT-86: the state stamp rides AFTER the strike (content-adjacent, like the
  // bolt) and BEFORE the ribbon/chip furniture; alpha fade in 0.15s at its
  // window start, out 0.2s before the hold ends, enable= bounds the window.
  (stateStamp
    ? `[${stateIdx}:v]format=rgba,fade=t=in:st=${stateStamp.a}:d=0.15:alpha=1,fade=t=out:st=${+(stateStamp.b - 0.2).toFixed(2)}:d=0.2:alpha=1[sst];` +
      `[vsk][sst]overlay=0:0:enable='between(t,${stateStamp.a},${stateStamp.b})',format=yuv420p[vss];`
    : `[vsk]null[vss];`) +
  // RIBBON RULE (operator ruling 2026-08-19, superseding MKT-31 item 2's
  // every-body-frame span): on BOTH verify kinds the ribbon rides the BOARD
  // SEGMENT ONLY, UNCONDITIONALLY — never a collision-day conditional. The
  // featured row IS the proof — digits, badge and attribution are the one
  // thing a viewer must read cleanly, and nothing may cross it on ANY day
  // (verify_midday's first live build measured the spec y=470 ribbon covering
  // "STRAIGHT · Midday / Drew 618 in NC" through the whole hold; the same
  // geometry is latent on verify on first-row-featured days, 8/18's sheet
  // shows it). A conditional that fires rarely is exactly the defect shape
  // this system keeps discovering months later (the straight-match
  // classifier, the .mov class, the unpaired-carrier hum-bed) — a uniform
  // rule cannot silently mis-fire. What's lost is small and already covered:
  // after the board the "Yesterday"/"Today" header and the dated group carry
  // the date, and the chip carried it at frame one at full opacity. The
  // ribbon's job is identification during the opening beat.
  // MKT-35 P4: PER-SEGMENT PLACEMENT still holds for the segment the ribbon
  // rides. During the BOARD segment the ribbon at its spec y=470 crossed the
  // #1/#2 cards, so it rides at y-370 (plate y 100-220) inside the band the
  // board renderer reserves (clear y 0-300 through the push-in, measured).
  `[4:v]format=rgba,split=2[st0][st1];` +
  `[st0]fade=t=in:st=${+(openDur - 0.3).toFixed(2)}:d=0.4:alpha=1[stA];` +
  // The fade-out begins AT the board→summary/ledger cut on both kinds; the
  // 0.45s dissolve tail rides at spec placement past the cut (the shipped
  // verify_midday shape, measured and accepted 8/19). On verify_midday the
  // BOARD segment is longer by the cover-lift (covered hold + lift precede
  // the graded board's 2.5s).
  `[st1]fade=t=out:st=${+(openDur + BOARD_SEG).toFixed(2)}:d=0.45:alpha=1[stB];` +
  `[vss][stA]overlay=0:-370:enable='lt(t,${+(openDur + BOARD_SEG).toFixed(2)})'[vbrd];` +
  `[vbrd][stB]overlay=0:0:enable='gte(t,${+(openDur + BOARD_SEG).toFixed(2)})',format=yuv420p[vst];` +
  // MKT-22/MKT-35: chip rides the intro only — FULL OPACITY FROM FRAME ONE
  // (frame one is the camera-roll thumbnail; no fade-in by ruling), hold to
  // 2.65s, then the existing fade, out well before the crossfade.
  (chipPng
    ? `[${sting ? 6 : 5}:v]format=rgba,` +
      `fade=t=out:st=2.65:d=0.25:alpha=1[chip];[vst][chip]overlay=0:0,format=yuv420p[v];`
    : `[vst]null[v];`) +
  (intro
    // Intro audio 0→openDur, carrier enters 0.4s before the dissolve completes.
    ? (v2 ? `` : `[0:a]atrim=0:${openBase},asetpts=PTS-STARTPTS,aresample=48000,apad=whole_dur=${openBase},` +
      `afade=t=in:st=0:d=0.01,afade=t=out:st=${(openBase - 0.3).toFixed(2)}:d=0.3[introaud];`) +
      (sting
        ? `[5:a]atrim=0:${STINGER_DUR},asetpts=PTS-STARTPTS,aresample=48000,` +
          `afade=t=out:st=${(STINGER_DUR - 0.25).toFixed(2)}:d=0.25,` +
          `adelay=${Math.round((openBase - INTRO_XFADE) * 1000)}|${Math.round((openBase - INTRO_XFADE) * 1000)}[stgaud];`
        : ``) +
      `[3:a]atrim=0:${carrierNeed},asetpts=PTS-STARTPTS,aresample=48000,` +
      `afade=t=in:st=0:d=0.01,afade=t=out:st=${(carrierNeed - 0.01).toFixed(2)}:d=0.01,` +
      `adelay=${msVoice}|${msVoice}[carr];` +
      // MKT-41 — THE ENDCARD'S OWN AUDIO, mixed at the outro cut. MKT-31 ruled
      // "carrier, then silence" when the close was a 2.5s STATIC tail with
      // nothing to hear. Addendum 1 replaced it with the endcard's first 6.5s
      // — a formation with its own sting — so that ruling started discarding a
      // real beat and left up to 4.5s of dead air at the close. Slate reels
      // have always mixed this ([outroaud], 4-input amix); verify was the only
      // kind that did not. Same shape as assemble-allday-reels.
      `[2:a]atrim=0:${CARD},asetpts=PTS-STARTPTS,aresample=48000,` +
      `afade=t=in:st=0:d=0.05,afade=t=out:st=${(CARD - 0.4).toFixed(2)}:d=0.4,` +
      `adelay=${Math.round((openDur + uiDur) * 1000)}|${Math.round((openDur + uiDur) * 1000)}[outroaud];` +
      `${v2 ? '' : '[introaud]'}${sting ? '[stgaud]' : ''}[carr][outroaud]amix=inputs=${v2 ? 2 : sting ? 4 : 3}:duration=longest:normalize=0,` +
      `loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${total}[a]" `
    : `[3:a]atrim=0:${carrierNeed},asetpts=PTS-STARTPTS,aresample=48000,` +
      `afade=t=in:st=0:d=0.01,afade=t=out:st=${(carrierNeed - 0.01).toFixed(2)}:d=0.01,` +
      `loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${total}[a]" `) +
  `-map "[${wl ? wl.out : 'v'}]" -map "[a]" -t ${total} -r 60 -c:v libx264 -profile:v high -crf 18 -pix_fmt yuv420p ` +
  `-c:a aac -ar 48000 -movflags +faststart "${out}"`,
);
webTail(out, `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`);   // REEL-WEB-02: the web app beat and the last card; no-op while the switch is off

// 3. 1:1 feed cut — RETIRED (MKT-39 addendum, operator, 2026-07-31): zero
// logged use across 48 posts; consumers are all null-tolerant. See the
// matching note in assemble-allday-reels.ts for the resurrect recipe.
void out1x1;

// 4. Contact sheet — open, the board, a featured hold, the close.
//
// MKT-27: the third stamp was a fixed `openDur + 3.8`, chosen when the body was
// always 6.3s and 3.8s in landed on a hold. The body is now 8.6-14.0s depending
// on the row selection, and that offset would land in the pan on every day —
// making the storyboard show motion blur where the evidence should be. Taken as
// a FRACTION of the body instead: 0.62 sits inside the second hold across the
// whole range, which is the frame most worth reviewing.
// Fourth stamp: the settled close (text opaque from +5.2s of the outro), not
// the formation smoke the old tail-window stamp landed on.
// MKT-62: five frames on the same-day kind — open (frame one), the COVERED
// board, the board after the lift (with the timestamp pair visible on the
// next beat, so stamp 3 lands on the summary band), a featured hold, the close.
// MKT-63: on strike days one extra stamp lands just after the bolt's peak
// (~0.25s in), sorted into place — the frame the operator most needs to
// eyeball on a NEW conditional mechanic.
// MKT-69: SIX frames on the same-day kind — the All-Day board gets its own
// stamp between the covered Midday board and the summary band.
const stampTimes = MIDDAY
  ? [0, openDur + 0.3, openDur + COVER_LIFT_SECONDS + 2.5 + 0.3, openDur + BOARD_SEG + 0.3, openDur + uiDur * 0.66, total - 0.7]
  : [0, openDur + 0.3, openDur + uiDur * 0.62, total - 0.7];
if (strike) stampTimes.push(strike.t0 + 0.25);
// MKT-86: one frame with the state stamp fully up, for the operator's eyeball.
if (stateStamp) stampTimes.push(strike!.t0 + 0.9);
const STAMPS = stampTimes.sort((a, b) => a - b).map(t => +t.toFixed(1));
STAMPS.forEach((t, i) => sh(`ffmpeg -y -loglevel error -ss ${t} -i "${out}" -frames:v 1 -vf "scale=270:480" "${join(REELS, `_cs${i}.png`)}"`));
sh(`ffmpeg -y -loglevel error ${STAMPS.map((_, i) => `-i "${join(REELS, `_cs${i}.png`)}"`).join(' ')} -filter_complex "${STAMPS.map((_, i) => `[${i}]`).join('')}hstack=${STAMPS.length}" "${sheet}"`);

const dur = execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${out}"`).toString().trim();
console.log(`reel: ${out} · duration ${dur}s · contact sheet written (1:1 retired, MKT-39)`);

/** REEL-OPEN-1: the ask. Over the board it sits in the clear band under the date ribbon (every row there is proof); after it, low; lower on the closing card. */
async function verifyLayers(first: number) {
  if (!webLineOn()) return null;
  const f = (n: string) => join(REELS, `_open_${n}_${KIND}_${stamp}.png`), tier = PUBLIC ? 1 : 2;
  const ledger = +(openDur + BOARD_SEG).toFixed(2), card = +(openDur + uiDur).toFixed(2);
  return openLayers([
    { path: await drawAsk(f('ask_board'), KIND, 300, tier), from: ASK_FROM, to: ledger },
    { path: await drawAsk(f('ask'), KIND, 1462, tier, true), from: ledger, to: card },
    { path: await drawAsk(f('askcard'), KIND, 1540, tier), from: card, to: total },
  ], first, 'v', total);
}
})().catch(e => { console.error(String(e?.message ?? e)); process.exit(1); });
