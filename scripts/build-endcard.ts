// MKT-10 — build an endcard from a text-free motion file + a config entry.
//
// WHY: endcards are generated at 720x1280 with the wordmark BAKED into the
// pixels. Reels assemble at 1080x1920, so every run stretched that type 1.5x —
// inventing more than half the pixels of the one element that must read as
// premium, immediately after native-1080 UI footage. Smoke hides resampling;
// thin white letterforms do not.
//
// So: motion stays generated and soft (invisible on smoke), type is rendered
// natively at 1080x1920 and composited. Copy becomes a config string rather
// than a regeneration, which is the real return — the session wave reuses the
// pro motion file verbatim.
//
// Output is the same filename the assemblers already read. No assembler
// changes. Motion audio is passed through UNTOUCHED (-c:a copy) so the crack
// stays sample-aligned to the visual snap.
//
// Usage: tsx scripts/build-endcard.ts <variant|all>
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ENDCARD_MOTIONS, endcardMotionSetFor, tierFor, builtEndcardName, readMotionMeta,
  MOTION_META_FILE, type MotionVariant, type MotionMeta,
} from './brand-motion';
import { bedWindow, bedLevelReachable, BED_TARGET_RMS } from './reel-bed';
import {
  ENDCARDS, LOCKUP_TOP, ENDCARD_MOTION_LOCKUP, CROP_SAFE_BOTTOM, TEXT_FADE_IN, TEXT_FADE_DUR, OUT_W, OUT_H,
  ENDCARD_TAP_LINE, ENDCARD_TAP_KINDS, ENDCARD_SCRIM_MOTIONS, ENDCARD_SCRIM_ALPHA,
  type EndcardVariant,
} from './endcard-config';

import { checkLive } from './check-pro-offer';

const ASSETS = resolve('assets/marketing');
// MKT-94 H6 / MKT-102 — `--preview=<dir>`: build with the PROPOSED text timing
// and the tap line into <dir>. Shipped endcards, backups and motion metadata are
// not touched; this exists to make the eyeball set Ledger asked for.
const PREVIEW_DIR = process.argv.find(a => a.startsWith('--preview='))?.slice('--preview='.length) || null;
const FADE_IN = TEXT_FADE_IN;
const sh = (c: string) => execSync(c, { stdio: 'inherit' });

/** Minimum clear margin either side of any lockup line (MKT-82 F4 width guard). */
const LOCKUP_SIDE_MARGIN = 72;
/** Outro window the bed must be found within — mirrors the assembler's CARD. */
const CARD_WINDOW = 6.5;
/** Date-only stamp; no clock, so a rebuild of the same day is reproducible. */
const STAMP = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const DERIVED: Record<string, MotionMeta> = {};

const FONT_DIR = resolve('node_modules/@expo-google-fonts/inter');
const BOLD = `${FONT_DIR}/700Bold/Inter_700Bold.ttf`;
const MED = `${FONT_DIR}/500Medium/Inter_500Medium.ttf`;

/**
 * Render the three-line lockup as a transparent 1080x1920 PNG in the app's
 * brand face (Inter — theme.typography.fontFamily.bold/medium).
 *
 * Loads via a real file:// page, NOT setContent: file:// @font-face URLs are
 * blocked from setContent's about:blank origin and Chromium silently falls
 * back to a serif. That failure is visually plausible and completely wrong, so
 * the font is asserted before the screenshot is trusted.
 */
async function renderLockup(lines: [string, string, string], out: string, line3Accent?: string, lockupTop?: number, tapLine?: string, scrim?: boolean): Promise<void> {
  for (const f of [BOLD, MED]) {
    if (!existsSync(f)) throw new Error(`brand font missing: ${f}`);
  }
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html><html><head><style>
    @font-face { font-family: BRAND; src: url('file://${BOLD}'); font-weight: 700; }
    @font-face { font-family: BRAND; src: url('file://${MED}');  font-weight: 500; }
    * { margin: 0; padding: 0; }
    body { width: ${OUT_W}px; height: ${OUT_H}px; background: transparent; overflow: hidden; }
    .lockup {
      position: absolute; top: ${lockupTop ?? LOCKUP_TOP}px; left: 0; width: ${OUT_W}px;
      text-align: center; font-family: BRAND; color: #ffffff;
    }
    .l1 { font-weight: 700; font-size: 58px; letter-spacing: 1.5px; }
    .l2 { font-weight: 500; font-size: 30px; letter-spacing: 2.6px; margin-top: 16px; }
    .l3 { font-weight: 500; font-size: 24px; letter-spacing: 2.2px; margin-top: 13px; opacity: .86;
          ${line3Accent ? `color: ${line3Accent}; opacity: 1;` : ''} }
    .l4 { font-weight: 700; font-size: 34px; letter-spacing: 2.2px; margin-top: 30px; }
    /* Scrim: full-width vertical gradient, feathered top and bottom, no box. */
    .scrim { position: absolute; left: 0; width: ${OUT_W}px; top: ${(lockupTop ?? LOCKUP_TOP) - 190}px; height: 620px;
             background: linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,${ENDCARD_SCRIM_ALPHA}) 30%, rgba(0,0,0,${ENDCARD_SCRIM_ALPHA}) 68%, rgba(0,0,0,0) 100%); }
  </style></head><body>
    ${scrim ? '<div class="scrim"></div>' : ''}
    <div class="lockup">
      <div class="l1">${esc(lines[0])}</div>
      <div class="l2">${esc(lines[1])}</div>
      <div class="l3">${esc(lines[2])}</div>
      ${tapLine ? `<div class="l4">${esc(tapLine)}</div>` : ''}
    </div>
  </body></html>`;

  const tmpHtml = join(tmpdir(), `endcard-lockup-${process.pid}.html`);
  writeFileSync(tmpHtml, html);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: OUT_W, height: OUT_H } });
    await page.goto(`file://${tmpHtml}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => (document as any).fonts.ready);
    const loaded = await page.evaluate(() => (document as any).fonts.check('700 58px BRAND'));
    if (!loaded) throw new Error('Inter failed to load — lockup would render in a fallback face');
    // Guard the defect this lane exists to fix: the baked endcards put line 3
    // below the 1:1 crop line and the square cut sliced it. Measure the real
    // laid-out block rather than trusting the constants to stay in sync.
    const bottom = await page.evaluate(() => {
      const el = document.querySelector('.lockup') as HTMLElement;
      const r = el.getBoundingClientRect();
      return r.top + r.height;
    });
    if (bottom > CROP_SAFE_BOTTOM) {
      throw new Error(
        `lockup extends to y=${Math.round(bottom)}, past the 1:1 crop line ${CROP_SAFE_BOTTOM} — ` +
          `line 3 would be sliced in the square cutdown. Shorten the copy or raise LOCKUP_TOP.`,
      );
    }
    // MKT-82 F4 (2026-10-10): measure each line's laid-out TEXT width (the
    // divs are full-width, so the range is the only honest measurement) and
    // refuse a line that would run past the side margin — a copy change must
    // fail here, with the width in the message, not ship clipped. The config
    // entry names the shorter fallback to use when this throws.
    const widths = await page.evaluate(() =>
      ['.l1', '.l2', '.l3', '.l4'].filter(sel => document.querySelector(sel)).map(sel => {
        const r = document.createRange();
        r.selectNodeContents(document.querySelector(sel) as HTMLElement);
        return Math.round(r.getBoundingClientRect().width);
      }),
    );
    const maxTextW = OUT_W - 2 * LOCKUP_SIDE_MARGIN;
    widths.forEach((w, i) => {
      if (w > maxTextW) {
        throw new Error(`lockup line ${i + 1} "${lines[i] ?? tapLine}" measures ${w}px wide — over the ${maxTextW}px text width (${LOCKUP_SIDE_MARGIN}px side margins). Use the shorter fallback copy.`);
      }
    });
    await page.screenshot({ path: out, omitBackground: true });
    console.log(`  lockup rendered natively at ${OUT_W}x${OUT_H} · block ends y=${Math.round(bottom)} (crop line ${CROP_SAFE_BOTTOM}) · line widths ${widths.join('/')}px (max ${maxTextW})`);
  } finally {
    await browser.close();
    rmSync(tmpHtml, { force: true });
  }
}

async function build(key: string, v: EndcardVariant, mv: MotionVariant): Promise<void> {
  const motion = join(ASSETS, mv.file);
  const outName = builtEndcardName(v.out, mv.tag);
  const OUT_DIR = PREVIEW_DIR ? resolve(PREVIEW_DIR) : ASSETS;
  const out = join(OUT_DIR, outName);
  const tapLine = ENDCARD_TAP_KINDS.includes(key) ? ENDCARD_TAP_LINE : undefined;
  if (!existsSync(motion)) {
    console.log(`SKIP ${key}/${mv.tag}: ${mv.file} not delivered yet — leaving ${outName} as-is.`);
    return;
  }
  console.log(`${key}/${mv.tag} → ${outName}  (motion: ${mv.file} — ${mv.label})`);

  // One-time preservation of a delivered baked endcard before it is replaced
  // by a built one; the motion file becomes the source of truth from here.
  const backup = join(ASSETS, v.out.replace(/\.mp4$/, '_baked_backup.mp4'));
  if (!PREVIEW_DIR && existsSync(join(ASSETS, v.out)) && !existsSync(backup)) {
    copyFileSync(join(ASSETS, v.out), backup);
    console.log(`  preserved previous baked endcard → ${v.out.replace(/\.mp4$/, '_baked_backup.mp4')}`);
  }

  // MKT-77: a kind may carry a second lockup (`cta`) — same motion, own copy,
  // own built name. Both are composited from the same motion file in one pass.
  const lockups: { lines: [string, string, string]; outName: string; tag: string }[] = [
    { lines: v.lines, outName, tag: '' },
    ...(v.cta ? [{ lines: v.cta.lines, outName: builtEndcardName(v.cta.out, mv.tag), tag: ' [cta]' }] : []),
  ];
  for (const L of lockups) {
    const png = join(tmpdir(), `endcard-lockup-${key}${L.tag ? '-cta' : ''}.png`);
    const outFile = join(OUT_DIR, L.outName);
    // MKT-44 — motion first: the strand is a property of the motion clip, not
    // the reel kind. Keyed by FILE because endcard tags repeat across tiers.
    await renderLockup(L.lines, png, v.line3Accent, ENDCARD_MOTION_LOCKUP[mv.file] ?? v.lockupTop, tapLine, ENDCARD_SCRIM_MOTIONS.includes(mv.file));

    // Motion upscaled with lanczos: the sharpness that matters is the type, and
    // that is native. An ML upscaler would add a heavy dependency to improve
    // pixels (smoke, glow) where resampling is invisible — deliberately not used.
    sh(
      `ffmpeg -y -loglevel error -i "${motion}" -loop 1 -i "${png}" -filter_complex ` +
        `"[0:v]scale=${OUT_W}:${OUT_H}:flags=lanczos,format=yuv420p,setsar=1[mot];` +
        `[1:v]format=rgba,fade=t=in:st=${FADE_IN}:d=${TEXT_FADE_DUR}:alpha=1[txt];` +
        `[mot][txt]overlay=0:0:format=auto,format=yuv420p[v]" ` +
        `-map "[v]" -map 0:a -c:v libx264 -profile:v high -crf 17 -pix_fmt yuv420p ` +
        `-c:a copy -shortest -movflags +faststart "${outFile}.part.mp4"`,
    );
    // Atomic swap: a reel assembling while the set rebuilds never reads a half-written endcard.
    renameSync(`${outFile}.part.mp4`, outFile);
    const dur = execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${outFile}"`).toString().trim();
    console.log(`  ✔ ${L.outName}${L.tag} · ${(+dur).toFixed(2)}s · text fades ${FADE_IN}-${+(FADE_IN + TEXT_FADE_DUR).toFixed(2)}s, opaque to final frame${tapLine ? ' · tap line' : ''}`);
  }

  // MKT-19: DERIVE the hum-bed verdict here, at build time, and cache it per
  // MOTION. The resolver has to know whether a motion can bed BEFORE it picks
  // one, and bedWindow() is a two-pass ffmpeg profile — far too expensive to run
  // across the whole set on every assembly. Keyed by motion (not by built file)
  // because the built endcard copies the motion's audio unchanged, so every
  // variant sharing a motion shares its verdict.
  if (!PREVIEW_DIR && !DERIVED[mv.file]) {
    const b = bedWindow(out, CARD_WINDOW);
    // MKT-23: a window that EXISTS is not enough — it must also be reachable
    // from the reference level within the clamp, or it ships audibly quiet.
    const reachable = b ? bedLevelReachable(b.rms) : false;
    DERIVED[mv.file] = {
      bedUsable: Boolean(b) && reachable,
      bedRms: b ? b.rms : null,
      crackAt: b ? b.crackAt : null,
      derivedAt: STAMP,
      bedNote: !b ? 'no crack-free level-steady window'
        : !reachable ? `window at ${b.rms}dB needs ${(BED_TARGET_RMS - b.rms).toFixed(1)}dB to reach the reference — beyond the clamp, would ship quiet`
        : undefined,
    };
    console.log(
      b && reachable
        ? `  bed: ${b.mode} ${b.start}-${b.end}s @ ${b.rms}dB (crack ${b.crackAt}s)`
        : b
        ? `  bed: INELIGIBLE — ${b.rms}dB needs ${(BED_TARGET_RMS - b.rms).toFixed(1)}dB, beyond the clamp. Drops on hum-bed days; plays normally on wall-to-wall ones.`
        : `  bed: NONE — this motion drops from the rotation on hum-bed days (MKT-19). Wall-to-wall carriers are unaffected.`,
    );
  }
}

(async () => {
  const arg = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'all';
  if (PREVIEW_DIR) { mkdirSync(resolve(PREVIEW_DIR), { recursive: true }); console.log(`PREVIEW BUILD → ${resolve(PREVIEW_DIR)} · text fade-in ${FADE_IN}s · tap line on ${ENDCARD_TAP_KINDS.join(', ')} · nothing shipped is touched`); }
  const keys = arg === 'all' ? Object.keys(ENDCARDS) : [arg];
  // MKT-95: the price on a card is pixels — refuse to bake one that disagrees
  // with app_config. An unreadable config is not a mismatch: say so and build
  // from the mirror.
  const live = await checkLive();
  if (live.reachable && !live.ok) {
    console.error(`ABORT: the Pro offer mirror (constants/proOffer.ts) differs from app_config — ${live.diffs.join(' · ')}. Bring them back in step, then rebuild.`);
    process.exit(1);
  }
  console.log(live.ok ? 'pro offer: app_config matches the mirror' : `pro offer: app_config unreadable (${live.diffs.join(' · ')}) — building from the mirror`);
  for (const k of keys) {
    const v = ENDCARDS[k];
    if (!v) {
      console.error(`ABORT: unknown variant "${k}". Known: ${Object.keys(ENDCARDS).join(', ')}`);
      process.exit(1);
    }
    // MKT-19: one built artifact per (variant x motion), tier-locked. Strategy
    // (a) — prebuild the matrix so the daily run, which is operator-triggered
    // before 08:30 ET and is the only trigger, pays nothing for rotation.
    // MKT-62: pinned kinds build their one fixed motion, never the tier pool.
    for (const mv of endcardMotionSetFor(k)) await build(k, v, mv);
  }
  // Merge rather than overwrite: building a single variant must not discard
  // verdicts derived for motions this run did not touch.
  if (PREVIEW_DIR) return;
  const merged = { ...readMotionMeta(ASSETS), ...DERIVED };
  writeFileSync(join(ASSETS, MOTION_META_FILE), JSON.stringify(merged, null, 2) + '\n');
  console.log(`\nmotion metadata → ${MOTION_META_FILE} (${Object.keys(merged).length} motions)`);
})();
