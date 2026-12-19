/**
 * publish-reels — MKT-04: push finished reel finals to Supabase so the admin
 * Reels view can preview + hand them to Facebook from any device.
 *
 * Runs automatically as the last step of `npm run reel:allday` / `reel:verify`.
 * Uploads ONLY the finals (9:16 + contact sheet — the 1:1 cut was RETIRED by
 * the MKT-39 addendum 2026-07-31, zero logged use; the video1x1 path below is
 * kept and existsSync-guarded so resurrecting the cut needs no change here)
 * to the public `marketing-reels` bucket and upserts one marketing_reels row per
 * variant with a lint-safe tier-2 caption draft. Re-running a date replaces
 * the files (x-upsert) and resets the row to 'ready' — a re-render IS a new
 * reel, so a stale caption edit or posted flag must not survive it.
 *
 * Retention: rows older than PRUNE_DAYS get their storage objects deleted and
 * flip to status='archived' (the log row itself is kept). Keeps the bucket at
 * a steady few hundred MB.
 *
 * Auth: service role from .env.backtest (same contract as the backfill
 * writer — never logged, never bundled).
 *
 * Captions (MKT-05): built per-run by scripts/reel-captions.ts — creative
 * daily rotation; real verification numbers appear ONLY in the pro caption
 * (operator ruling 2026-07-27, gambling-adjacent safety).
 *
 * Usage: tsx scripts/publish-reels.ts <allday|midday|evening|verify> [YYYYMMDD] [flags]
 *   the slate modes default to today ET; verify defaults to yesterday ET — the
 *   same stamps their assemblers write.
 *   --preview        print the captions that would ship, write nothing
 *   --captions-only  refresh captions on existing rows (no uploads, keeps
 *                    status/posted flags — for tweaking after the fact)
 *   --variant=free   publish ONE variant of the scope, leaving its sibling's row
 *                    untouched. Required whenever a sibling has already been
 *                    posted — see parseVariantFlag in reel-scopes.ts for why
 *                    re-upserting it is destructive.
 *
 * MKT-13: midday/evening publish exactly like allday, from the same scope
 * registry — pro variant only (see scripts/reel-scopes.ts).
 */
import { config as loadEnv } from 'dotenv';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { withWebApp } from '../lib/social/webAppCaption';
import { placeCaptions } from '../lib/social/placeCaptions';
import { FB_SITE_LINK_LIVE } from '../constants/searchSite';
import { proWeekNow } from './reel-web-line';
import { buildReelCaption, fetchReceiptsData, fetchSamedayFacts, receiptsToFacts, shiftDate, kindNeedsReceipts, ReceiptsData, ReelCaptionKind, SamedayCtx, RecordCtx } from './reel-captions';
import { fetchCaptionMetaRows, v2Draft, isV2Live, captionDayFor, captionMetaFor, type CaptionMetaRow, type CaptionMetaPair } from './reel-caption-v2';
import { formatCaptionMeta, tierForKind, type CaptionFacts } from '../lib/social/captionAssembler';
import { readRecordStats, readTriple } from './reel-provenance';
import { tripleCaptionLine } from './reel-triple-core';
import { bodyFile } from './reel-scopes';
import { lintCaption } from '../lib/social/brandLint';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { RECORD_DIR, RECORD_KIND } from './record-config';
import { fetchSamedayProvenance, fmtGap } from './reel-sameday';
import { REEL_SCOPES, RETENTION_EXEMPT_KINDS, isScope, reelKind, parseVariantFlag, parseSkipVariantFlag, type Scope } from './reel-scopes';
import { putReelFile } from './reel-upload';
import { reelRank } from '../constants/reelOrder';
import { generateAndUploadCaptionsPdf } from './render-captions-pdf';

loadEnv({ path: '.env.backtest' });

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, '');
const SVC_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SVC_KEY) {
  console.error('[publish-reels] Missing .env.backtest credentials (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  process.exit(1);
}

const BUCKET = 'marketing-reels';
const PRUNE_DAYS = 30;
const ASSETS = resolve('assets/marketing');

/**
 * Every kind is a caption-registry key — the two lists cannot drift apart.
 *
 * ⚠ THE `Extract` PROTECTS ONE DIRECTION ONLY, and MKT-26 got caught by the
 * other. A name listed here but absent from the registry is silently dropped
 * from the union (that is the guard working). But `reelFiles()` builds its kind
 * with `reelKind(...) as Kind` — a CAST — so a scope variant enabled in
 * reel-scopes.ts without an entry here type-checks clean and then dies in
 * buildReelCaption reading `.realNumbers` off undefined, at PUBLISH time, after
 * the render and assembly have already succeeded. Widen this union in the same
 * change as the registry entry, never after.
 */
type Kind = Extract<
  ReelCaptionKind,
  'allday_pro' | 'allday_free' | 'verify' | 'midday_pro' | 'evening_pro' | 'midday_free' | 'evening_free' | 'allday_public' | 'verify_public' | 'verify_midday' | 'record_public'
>;



function etDate(offsetDays: number): string {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  now.setDate(now.getDate() + offsetDays);
  return now.toLocaleDateString('en-CA');
}

const mode = process.argv[2] ?? '';
// MKT-62: `verify_midday` is a MODE of its own, never a variant of verify —
// different day (today), different scope (midday), different trigger (manual).
// run-daily-reels.sh's ORDER does not contain it, so a daily run cannot reach
// this branch by accident.
const MIDDAY_VERIFY = mode === 'verify_midday';
// MKT-79: `record` is a MODE of its own — one kind (record_public), stamp D−1
// (the window's last complete day, like verify), its own directory. Daily
// (last in run-daily-reels.sh's ORDER), purely additive.
const RECORD = mode === 'record';
if (mode !== 'verify' && !MIDDAY_VERIFY && !RECORD && !isScope(mode)) {
  console.error('Usage: tsx scripts/publish-reels.ts <allday|midday|evening|verify|verify_midday|record> [YYYYMMDD] [--preview] [--captions-only]');
  process.exit(1);
}
const restArgs = process.argv.slice(3);
const PREVIEW = restArgs.includes('--preview');
const CAPTIONS_ONLY = restArgs.includes('--captions-only');
const ONLY_VARIANT = parseVariantFlag(process.argv);
// MKT-94: `--skip-variant=public` publishes everything EXCEPT the public cut —
// the runner's group-first step. Still a full run for the local sweep.
const SKIP_VARIANT = parseSkipVariantFlag(process.argv);
if (SKIP_VARIANT && SKIP_VARIANT !== 'public') {
  console.error('ABORT: --skip-variant supports "public" only (the isolated public cut, MKT-94).');
  process.exit(1);
}
// MKT-40: verify HAS a variant now — `--variant=public` publishes ONLY
// verify_public, leaving the verify row untouched (the MKT-26 upsert trap:
// re-upserting an already-posted sibling wipes its posted stamp). `--variant=pro`
// keeps the inverse meaning: the group cut alone.
if (ONLY_VARIANT === 'free' && mode === 'verify') {
  console.error('ABORT: verify has no "free" variant — use --variant=public or --variant=pro (the group cut).');
  process.exit(1);
}
// MKT-62: FREE GROUP ONLY, NO PUBLIC VARIANT, NO CROSS-POST — the body renders
// real posted and drawn digits with state attribution; it fails Q1 honestly
// and no relabel fixes it. A variant flag here is a request for a kind that
// must not exist (a masked build would be a separate MKT with its own rig).
if (MIDDAY_VERIFY && ONLY_VARIANT) {
  console.error('ABORT: verify_midday has no variants — free-group only by ruling (MKT-62). Drop --variant.');
  process.exit(1);
}
if (RECORD && ONLY_VARIANT) {
  console.error('ABORT: record has no variants — record_public is the one kind (MKT-79). Drop --variant.');
  process.exit(1);
}
const stampArg = restArgs.find((a) => !a.startsWith('--'));
// verify grades D−1; verify_midday grades TODAY (the same-day cut) — its date
// default is the one thing that must never be inherited from verify.
const defaultIso = mode === 'verify' || RECORD ? etDate(-1) : etDate(0);
const stamp = stampArg ?? defaultIso.replace(/-/g, '');
const isoDate = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;

interface ReelFiles { kind: Kind; video: string; video1x1: string; sheet: string }

function reelFiles(): ReelFiles[] {
  if (RECORD) {
    const dir = join(ASSETS, RECORD_DIR);
    return [{
      kind: RECORD_KIND as Kind,
      video: join(dir, `${RECORD_KIND}_${stamp}.mp4`),
      video1x1: join(dir, `${RECORD_KIND}_${stamp}_1x1.mp4`),
      sheet: join(dir, `${RECORD_KIND}_${stamp}_contact.png`),
    }];
  }
  if (MIDDAY_VERIFY) {
    const dir = join(ASSETS, 'verify_reels');
    return [{
      kind: 'verify_midday',
      video: join(dir, `verify_midday_${stamp}.mp4`),
      video1x1: join(dir, `verify_midday_${stamp}_1x1.mp4`),
      sheet: join(dir, `verify_midday_${stamp}_contact.png`),
    }];
  }
  if (mode === 'verify') {
    const dir = join(ASSETS, 'verify_reels');
    const both: ReelFiles[] = [{
      kind: 'verify',
      video: join(dir, `verify_reel_${stamp}.mp4`),
      video1x1: join(dir, `verify_reel_${stamp}_1x1.mp4`),
      sheet: join(dir, `verify_reel_${stamp}_contact.png`),
    }, {
      // MKT-40 — the public grading half. existsSync-filtered downstream, so
      // a day where the public variant wasn't assembled publishes verify
      // alone rather than aborting.
      kind: 'verify_public',
      video: join(dir, `verify_public_${stamp}.mp4`),
      video1x1: join(dir, `verify_public_${stamp}_1x1.mp4`),
      sheet: join(dir, `verify_public_${stamp}_contact.png`),
    }];
    if (ONLY_VARIANT === 'public') return both.filter((t) => t.kind === 'verify_public');
    if (ONLY_VARIANT === 'pro' || SKIP_VARIANT === 'public') return both.filter((t) => t.kind === 'verify');
    return both;
  }
  const spec = REEL_SCOPES[mode as Scope];
  const dir = join(ASSETS, spec.dir);
  const variants = (ONLY_VARIANT ? spec.variants.filter((v) => v === ONLY_VARIANT) : spec.variants).filter((v) => v !== SKIP_VARIANT)
    .sort((a, b) => reelRank(reelKind(spec.scope, a)) - reelRank(reelKind(spec.scope, b)));   // REEL-ORDER-1: Free is stored before Pro
  if (variants.length === 0) {
    console.error(`ABORT: scope "${mode}" declares no "${ONLY_VARIANT}" variant.`);
    process.exit(1);
  }
  return variants.map((v) => {
    const kind = reelKind(spec.scope, v) as Kind;
    return {
      kind,
      video: join(dir, `${kind}_${stamp}.mp4`),
      video1x1: join(dir, `${kind}_${stamp}_1x1.mp4`),
      sheet: join(dir, `${kind}_${stamp}_contact.png`),
    };
  });
}

function svcHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: SVC_KEY!, Authorization: `Bearer ${SVC_KEY}`, ...extra };
}

async function sbGet<T = any>(path: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}${path}`, { headers: svcHeaders() });
  if (!res.ok) throw new Error(`GET ${path.split('?')[0]} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/**
 * Captions for this run. Receipts feed the pro captions (real numbers) and
 * the free verify caption (qualitative descriptors only). Receipts date:
 * verify grades its own reel date; allday uses the day before (today's
 * board isn't resolved when the reel ships). A receipts failure degrades to
 * fallbacks — never blocks the upload.
 *
 * Verify rows carry TWO drafts (MKT-05b): `caption` = free group,
 * `caption_pro` = pro group. Allday rows are already split per variant.
 */
/**
 * MKT-85 build 4: `caption_meta` carries the v2 bank ids behind each draft
 * (`free` = caption, `pro` = caption_pro) and is NULL when the old family
 * wrote the draft. --preview reads it to name the source under each draft.
 */
interface CaptionSet { caption: string; caption_pro: string | null; caption_meta: CaptionMetaPair | null }

async function buildCaptions(kinds: Kind[]): Promise<Record<string, CaptionSet>> {
  // MKT-85: a kind on captionBanks.v2.json live_kinds is drafted by the v2
  // assembler (verify's pro draft is its own kind, verify_pro); everything
  // else runs the old family below, unchanged. live_kinds is EMPTY until the
  // operator has eyeballed a week of previews per kind.
  const v2Kinds = kinds.flatMap((k) => (k === 'verify' ? [k, 'verify_pro'] : [k])).filter((k) => isV2Live(k));
  let receipts: ReceiptsData | null = null;
  if (kinds.some(kindNeedsReceipts) || v2Kinds.length) {
    const receiptsDate = mode === 'verify' || MIDDAY_VERIFY ? isoDate : shiftDate(isoDate, -1);
    try {
      receipts = await fetchReceiptsData(receiptsDate, sbGet);
    } catch (e) {
      console.warn('[publish-reels] receipts fetch failed — captions use fallbacks:', String(e).slice(0, 200));
    }
  }
  // MKT-40: {free_group_url} substitution — verify_public's delivered
  // templates carry the token so the stored drafts are final text everywhere
  // they surface (UI, captions PDF, handoff). Sourced from app_config, never
  // hardcoded; on a fetch failure the token-bearing tail degrades to a clean
  // sentence end rather than shipping a literal "{free_group_url}".
  // MKT-77 addendum (2026-09-09): {pro_url} on the free SESSION kinds — line
  // one of midday_free / evening_free is the Pro-group link (the free room's
  // funnel), from app_config.social_pro_url. On a fetch failure the whole
  // lead line is dropped rather than shipping a literal token.
  let freeUrl = '';
  let proUrl = '';
  let proPrice = PRO_PRICE_DISPLAY;
  // MKT-85: a live v2 kind needs {link_free} on tier 1 and {link_pro} on tier 2.
  const needFree = kinds.some((k) => k.endsWith('_public')) || v2Kinds.some((k) => tierForKind(k) === 1);
  // MKT-89 (2026-10-16): verify_midday's hard-sell CTA carries the same token.
  const needPro = kinds.some((k) => k === 'midday_free' || k === 'evening_free' || k === 'verify_midday') || v2Kinds.some((k) => tierForKind(k) === 2);
  if (needFree || needPro) {
    try {
      const rows = await sbGet<{ key: string; value: string }[]>(
        `/rest/v1/app_config?key=in.(social_free_group_url,social_pro_url,pro_price_display)&select=key,value`,
      );
      const val = (k: string) => String(rows?.find((r) => r.key === k)?.value ?? '').replace(/^"|"$/g, '').trim();
      if (needFree) freeUrl = val('social_free_group_url');
      if (needPro) proUrl = val('social_pro_url');
      // MKT-95: the row is the truth, the mirror is the fallback. A differing row
      // wins here (the caption follows config) and check:pro-offer --live fails
      // until the mirror is brought back in step.
      proPrice = val('pro_price_display') || PRO_PRICE_DISPLAY;
      if (proPrice !== PRO_PRICE_DISPLAY) console.warn(`[publish-reels] app_config.pro_price_display "${proPrice}" differs from the code mirror "${PRO_PRICE_DISPLAY}" — captions use the row; update constants/proOffer.ts.`);
    } catch (e) {
      console.warn('[publish-reels] social_*_url fetch failed — captions degrade:', String(e).slice(0, 120));
    }
  }
  const subUrl = (text: string): string => {
    let t = freeUrl
      ? text.replace(/\{free_group_url\}/g, freeUrl)
      : text.replace(/[:\s]*\{free_group_url\}/g, '.').replace(/\.\./g, '.');
    t = proUrl
      ? t.replace(/\{pro_url\}/g, proUrl)
      : t.replace(/^[^\n]*\{pro_url\}[^\n]*\n\n?/m, '');   // drop the lead line whole
    if (proPrice !== PRO_PRICE_DISPLAY) t = t.split(PRO_PRICE_DISPLAY).join(proPrice);
    return t;
  };

  // MKT-62: the verify_midday family headlines the elapsed gap — fetched
  // through the SAME join the renderer burns into the summary band
  // (reel-sameday.ts), so the caption and the pixels cannot disagree. A
  // failed or not-ok read (e.g. a --captions-only rerun after the evening
  // ledger re-stamped result_at) degrades to the kind's gap-less fallback
  // rather than blocking the upload.
  let sameday: SamedayCtx | null = null;
  if (kinds.includes('verify_midday')) {
    try {
      const sp = await fetchSamedayProvenance(sbGet, isoDate);
      // MKT-69: straights + straightBoard now span BOTH morning boards.
      if (sp.ok && sp.by === 'posted') sameday = { elapsed: fmtGap(sp.gradedAt.getTime() - sp.publishedAt.getTime()), straights: sp.straights, straightBoard: sp.straightBoard };
      else console.warn(`[publish-reels] same-day provenance ${sp.ok ? 'has no posted times' : `not ok (${sp.why})`} — verify_midday caption uses the fallback.`);
    } catch (e) {
      console.warn('[publish-reels] same-day provenance fetch failed — verify_midday caption uses the fallback:', String(e).slice(0, 160));
    }
  }

  // MKT-79: the record family's figures come from the FINAL's own container
  // tags — the same summary object that painted the strip — never a
  // re-computation. No final / no tags (a --preview before assembly, or a
  // stray --captions-only against a missing file) → the figure-less fallback.
  let record: RecordCtx | null = null;
  if (kinds.includes(RECORD_KIND as Kind)) {
    const video = reelFiles().find((t) => t.kind === RECORD_KIND)?.video ?? '';
    const st = existsSync(video) ? readRecordStats(video) : null;
    if (st) record = { days: st.days, of: st.of, exact: st.exact, juris: st.juris, range: st.range };
    else console.warn(`[publish-reels] record_public: no hm_record_* tags readable from ${basename(video)} — caption uses the figure-less fallback.`);
  }

  // MKT-85 build 4: the v2 memory (last 8 days of caption_meta) and facts.
  // Facts = the receipts join as distinct draw events ("yesterday" relative to
  // the post day: verify grades its reel date, slate kinds the day before);
  // verify_midday's same-day facts come from `histories`, never stored flags.
  // Any read failure → facts null → the fact line is omitted (silence is safe).
  let metaRows: CaptionMetaRow[] = [];
  let samedayFacts: CaptionFacts | null = null;
  if (v2Kinds.length) {
    try {
      metaRows = await fetchCaptionMetaRows(sbGet, captionDayFor(v2Kinds[0], isoDate));
    } catch (e) {
      console.warn('[publish-reels] caption_meta read failed — v2 rotation runs without memory:', String(e).slice(0, 160));
    }
    if (v2Kinds.includes('verify_midday')) {
      try {
        samedayFacts = await fetchSamedayFacts(isoDate, sbGet);
      } catch (e) {
        console.warn('[publish-reels] same-day facts read failed — verify_midday v2 fact line omitted:', String(e).slice(0, 160));
      }
    }
  }
  const inRun: string[] = [];   // question ids drafted earlier in THIS run (once-per-day across the run's kinds)
  const links = { free: freeUrl || undefined, pro: proUrl || undefined, price: proPrice };
  const v2 = (k: string) => {
    const d = v2Draft({ kind: k, reelDate: isoDate, facts: k === 'verify_midday' ? samedayFacts : receiptsToFacts(receipts), links, rows: metaRows, inRun, warn: (m) => console.warn(`[publish-reels] ${m}`) });
    if (d) inRun.push(d.meta.q);
    return d;
  };

  // REEL-WEB-02: the web app block and the one link (lib/social/webAppCaption.ts). The Pro week line follows the same
  // window the site reads (public.pro_week_window); closed on any read error.
  const week = FB_SITE_LINK_LIVE ? await proWeekNow() : null;
  const proWeek = week?.open === true, day = etDate(0);   // FB-PLAN-1: the Page prompt belongs to the day it is posted
  console.log(`[publish-reels] captions: web app block ${FB_SITE_LINK_LIVE ? 'ON' : 'off'}${FB_SITE_LINK_LIVE ? `, Pro week line ${proWeek ? 'ON (offer open)' : 'off (offer closed)'}` : ''}`);
  const out: Record<string, CaptionSet> = {};
  for (const k of kinds) {
    const free = v2(k);
    const pro = k === 'verify' ? v2('verify_pro') : null;
    // ROUTES-1: one text per place he posts it to, each with that place's own code (lib/social/postLink.ts holds the places).
    const text = (free ? free.text : subUrl(buildReelCaption(k, isoDate, receipts, k === 'verify_midday' ? sameday : null, k === RECORD_KIND ? record : null))) + tripleCaptionSuffix(k);
    const places = placeCaptions({ kind: k, caption: text, day, proWeek, warn: (m) => console.warn(`[publish-reels] ${m}`) });
    const meta = captionMetaFor(free?.meta, pro?.meta);
    out[k] = {
      caption: places[0].text,
      caption_pro: k === 'verify' ? withWebApp(pro ? pro.text : buildReelCaption('verify_pro', isoDate, receipts), { kind: 'verify_pro', proWeek, day }) : null,
      caption_meta: places.length > 1 ? { ...meta, places } : meta,
    };
  }
  return out;
}

/**
 * MKT-88 (operator, 2026-10-16: "yes caption line") — on a triple day the
 * slate-reel captions carry one trailing line, read from the BODY'S OWN
 * hm_triple tag (the pixels' truth, never a re-computation): Pro kinds and
 * allday_free name the digits; the redacted free session kinds get the
 * digit-free tease; public kinds get nothing. Linted at the kind's tier
 * before it ships — a block drops the line and says so, never the upload.
 */
function tripleCaptionSuffix(kind: string): string {
  const m = /^(allday|midday|evening)_(pro|free)$/.exec(kind);
  if (!m || !isScope(m[1])) return '';
  const body = join(resolve('assets/marketing', REEL_SCOPES[m[1]].dir), bodyFile(m[1], m[2] as 'pro' | 'free', stamp));
  if (!existsSync(body)) return '';
  const line = tripleCaptionLine(kind, readTriple(body));
  if (!line) return '';
  const tier = m[2] === 'pro' ? 4 : 2;
  const lint = lintCaption(line, tier);
  if (lint.violations.some((v) => v.blocking)) {
    console.warn(`[publish-reels] ${kind}: triple caption line BLOCKED by tier-${tier} lint (${lint.violations.filter((v) => v.blocking).map((v) => v.rule).join(', ')}) — line dropped.`);
    return '';
  }
  console.log(`  🔥 ${kind}: triple caption line appended (from ${basename(body)} hm_triple).`);
  return `\n\n${line}`;
}

async function uploadFile(localPath: string, storagePath: string, contentType: string): Promise<void> {
  const body = readFileSync(localPath);
  await putReelFile({ url: SUPABASE_URL!, key: SVC_KEY!, bucket: BUCKET, path: storagePath, type: contentType, body: new Uint8Array(body) });
  console.log(`  ↑ ${storagePath} (${(body.length / 1e6).toFixed(1)}MB)`);
}

async function upsertRow(row: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/marketing_reels?on_conflict=reel_date,kind`, {
    method: 'POST',
    headers: svcHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const full = await res.text();
    const body = full.slice(0, 300);
    // MKT-62: the kind CHECK is the late-failure point (MKT-16/40 precedent).
    // Name the migration instead of leaving a bare 400 after a successful upload.
    // (23514 = check_violation; the constraint name sits past the 300-char cut.)
    if (/marketing_reels_kind_check/.test(full) || /"code":"23514"/.test(full)) {
      throw new Error(`marketing_reels upsert rejected by marketing_reels_kind_check — apply the newest scripts/migrations/*_kind.sql (2026_09_11_mkt79_record_public_kind.sql; via the Supabase MCP or the SQL editor), then re-run publish. ${body}`);
    }
    throw new Error(`marketing_reels upsert → HTTP ${res.status}: ${body}`);
  }
}

/**
 * MKT-38 — supersession retention (operator directive 2026-07-31: storage
 * pressure from the reels system — "always delete yesterday's reel when a new
 * day's version is created").
 *
 * When a kind's new-day publish succeeds, every OLDER row of that same kind
 * loses its storage objects and flips to 'archived' (the row itself is kept —
 * posted history survives, the video does not). ⚠ Per-kind and relative to the
 * NEW row's own reel_date, NEVER a today-based date window: verify rows are
 * dated D−1 by design, so a 1-day date-window rule would delete the verify
 * reel the very morning it ships. The 30-day prune below stays as the backstop
 * for kinds that stop publishing.
 */
async function supersedeOlder(kind: Kind, newIso: string): Promise<void> {
  // MKT-62: rare manual kinds keep every cut — nothing supersedes a same-day
  // midday verify but the operator. (Per-kind query means this was already a
  // no-op against OTHER kinds; the test makes the exemption explicit.)
  if (RETENTION_EXEMPT_KINDS.includes(kind)) { console.log(`  (retention-exempt kind ${kind}: no supersession)`); return; }
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/marketing_reels?kind=eq.${kind}&reel_date=lt.${newIso}&status=neq.archived&select=id,video_path,video_1x1_path,sheet_path`,
    { headers: svcHeaders() },
  );
  if (!res.ok) { console.warn(`[publish-reels] supersede query failed (${res.status}) — skipping.`); return; }
  const rows: { id: string; video_path: string; video_1x1_path: string | null; sheet_path: string | null }[] = await res.json();
  if (rows.length === 0) return;
  const paths = rows.flatMap((r) => [r.video_path, r.video_1x1_path, r.sheet_path]).filter(Boolean) as string[];
  const del = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: svcHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!del.ok) { console.warn(`[publish-reels] supersede delete failed (${del.status}) — rows left for the 30d prune to retry.`); return; }
  const patch = await fetch(`${SUPABASE_URL}/rest/v1/marketing_reels?id=in.(${rows.map((r) => `"${r.id}"`).join(',')})`, {
    method: 'PATCH',
    headers: svcHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ status: 'archived', updated_at: new Date().toISOString() }),
  });
  if (!patch.ok) console.warn(`[publish-reels] supersede archive-flag failed (${patch.status}).`);
  else console.log(`  🧹 superseded ${rows.length} older ${kind} reel(s) (${paths.length} objects deleted).`);
}

/**
 * MKT-38 — local-disk half of supersession. The codespace was at 86% with
 * ~880MB of accumulated finals/bodies; deleting the bucket copy while the
 * working tree keeps every day's mp4 solves nothing locally.
 *
 * Deletes any file in the scope dir whose name embeds an 8-digit stamp OLDER
 * than this run's stamp, in two classes:
 *   • per-kind finals (`<kind>_<stamp>*`, verify's `verify_reel_<stamp>*`) —
 *     only for kinds that just PUBLISHED, so a --variant run can never sweep a
 *     sibling that wasn't rebuilt;
 *   • shared per-day artifacts (`ui_*`, `_stamp_*`, `_chip_*`) — only on FULL
 *     runs, same reasoning.
 * Masters/backups are safe by construction: they live in assets/marketing
 * root, not the scope dirs, and carry no stamp older than today's run there.
 */
function sweepLocal(dir: string, publishedKinds: Kind[], curStamp: string, fullRun: boolean): void {
  let removed = 0;
  for (const f of readdirSync(dir)) {
    const m = f.match(/(\d{8})/);
    if (!m || m[1] >= curStamp) continue;
    const isKindFile = publishedKinds.some((k) =>
      k === 'verify' ? f.startsWith('verify_reel_') : f.startsWith(`${k}_`));
    const isShared = /^(ui_|_stamp_|_chip_)/.test(f);
    if (isKindFile || (fullRun && isShared)) {
      rmSync(join(dir, f), { force: true });
      removed++;
    }
  }
  if (removed > 0) console.log(`  🧹 removed ${removed} stale local file(s) from ${basename(dir)}/`);
}

async function prune(): Promise<void> {
  const cutoff = etDate(-PRUNE_DAYS);
  // MKT-62: kind-agnostic by design, so the exemption is in the QUERY — a
  // rare kind's rows never enter the candidate set, whichever kind's publish
  // triggered the prune.
  const exempt = RETENTION_EXEMPT_KINDS.length ? `&kind=not.in.(${RETENTION_EXEMPT_KINDS.map((k) => `"${k}"`).join(',')})` : '';
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/marketing_reels?reel_date=lt.${cutoff}&status=neq.archived${exempt}&select=id,video_path,video_1x1_path,sheet_path`,
    { headers: svcHeaders() },
  );
  if (!res.ok) { console.warn(`[publish-reels] prune query failed (${res.status}) — skipping.`); return; }
  const rows: { id: string; video_path: string; video_1x1_path: string | null; sheet_path: string | null }[] = await res.json();
  if (rows.length === 0) return;
  const paths = rows.flatMap((r) => [r.video_path, r.video_1x1_path, r.sheet_path]).filter(Boolean) as string[];
  const del = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: svcHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!del.ok) { console.warn(`[publish-reels] prune delete failed (${del.status}) — rows left unarchived for retry.`); return; }
  const patch = await fetch(`${SUPABASE_URL}/rest/v1/marketing_reels?id=in.(${rows.map((r) => `"${r.id}"`).join(',')})`, {
    method: 'PATCH',
    headers: svcHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ status: 'archived', updated_at: new Date().toISOString() }),
  });
  if (!patch.ok) console.warn(`[publish-reels] prune archive-flag failed (${patch.status}).`);
  else console.log(`  🧹 pruned ${rows.length} reel(s) older than ${PRUNE_DAYS}d (${paths.length} objects).`);
}

/** --captions-only: refresh the drafts on an existing row; status untouched. */
async function updateCaptionOnly(kind: Kind, set: CaptionSet): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/marketing_reels?reel_date=eq.${isoDate}&kind=eq.${kind}`, {
    method: 'PATCH',
    headers: svcHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({ caption: set.caption, caption_pro: set.caption_pro, caption_meta: set.caption_meta, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`caption update ${kind} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const rows = await res.json();
  console.log(Array.isArray(rows) && rows.length > 0
    ? `  ✔ caption refreshed (${kind} · ${isoDate})`
    : `  – no row for ${kind} · ${isoDate} (run the full publish first)`);
}

async function main(): Promise<void> {
  const kinds: Kind[] = reelFiles().map((t) => t.kind);
  const captions = await buildCaptions(kinds);

  if (PREVIEW) {
    // MKT-85: the meta ids ride next to each draft — `v2.0.0 · hook V3 · cta C2 · q Q7 · fact straight`,
    // or the reason the old family ran (not on live_kinds).
    const metaLine = (k: string, m: CaptionMetaPair | null, side: 'free' | 'pro') =>
      m?.[side] ? `   ↳ caption v2 · ${formatCaptionMeta(m[side])}` : `   ↳ old family (${k} not on live_kinds)`;
    for (const k of kinds) {
      console.log(`\n── ${k} · ${isoDate} ──\n${captions[k].caption}\n${metaLine(k, captions[k].caption_meta, 'free')}`);
      for (const p of captions[k].caption_meta?.places?.slice(1) ?? []) console.log(`\n── ${k} for ${p.room} · ${isoDate} ──\n${p.title ? `title: ${p.title}\n` : ''}${p.text}`);
      if (captions[k].caption_pro) console.log(`\n── ${k} (PRO draft) · ${isoDate} ──\n${captions[k].caption_pro}\n${metaLine('verify_pro', captions[k].caption_meta, 'pro')}`);
    }
    return;
  }
  if (CAPTIONS_ONLY) {
    for (const k of kinds) await updateCaptionOnly(k, captions[k]);
    await refreshCaptionsPdf(); // the refresh that changes captions is exactly the one that must re-render the sheet
    return;
  }

  const targets = reelFiles().filter((t) => {
    if (!existsSync(t.video)) {
      console.warn(`[publish-reels] skip ${t.kind}: ${basename(t.video)} not found (assembler not run for ${stamp}?).`);
      return false;
    }
    return true;
  });
  if (targets.length === 0) { console.error('[publish-reels] nothing to publish — aborting.'); process.exit(1); }

  for (const t of targets) {
    console.log(`${t.kind} · ${isoDate}`);
    const prefix = `${t.kind}/${stamp}`;
    const videoPath = `${prefix}/${basename(t.video)}`;
    await uploadFile(t.video, videoPath, 'video/mp4');

    let video1x1Path: string | null = null;
    if (existsSync(t.video1x1)) {
      video1x1Path = `${prefix}/${basename(t.video1x1)}`;
      await uploadFile(t.video1x1, video1x1Path, 'video/mp4');
    }
    let sheetPath: string | null = null;
    if (existsSync(t.sheet)) {
      sheetPath = `${prefix}/${basename(t.sheet)}`;
      await uploadFile(t.sheet, sheetPath, 'image/png');
    }

    const duration = parseFloat(
      execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${t.video}"`).toString(),
    );
    await upsertRow({
      reel_date: isoDate,
      kind: t.kind,
      video_path: videoPath,
      video_1x1_path: video1x1Path,
      sheet_path: sheetPath,
      duration_s: Number.isFinite(duration) ? +duration.toFixed(2) : null,
      caption: captions[t.kind].caption,
      caption_pro: captions[t.kind].caption_pro,
      caption_meta: captions[t.kind].caption_meta,   // MKT-85: NULL unless v2 drafted it
      status: 'ready',
      posted_at: null,
      target_name: null,
      updated_at: new Date().toISOString(),
    });
    console.log(`  ✔ registered — visible in Admin → Reels`);
    // MKT-38: the new day's version is up — the older ones are superseded.
    await supersedeOlder(t.kind, isoDate);
  }

  // MKT-38: local half. dir is common to every target in a run (one scope).
  const dir = mode === 'verify' || MIDDAY_VERIFY ? join(ASSETS, 'verify_reels') : RECORD ? join(ASSETS, RECORD_DIR) : join(ASSETS, REEL_SCOPES[mode as Scope].dir);
  // MKT-62: a verify_midday publish never sweeps the SHARED per-day artifacts
  // (ui_/stamp/chip) in verify_reels — the daily verify's D−1 body lives there.
  sweepLocal(dir, targets.map((t) => t.kind), stamp, !ONLY_VARIANT && !MIDDAY_VERIFY);

  await prune();
  await refreshCaptionsPdf();
}

/** MKT-33 — day captions sheet. Best-effort: a sheet failure never fails a publish. */
async function refreshCaptionsPdf(): Promise<void> {
  try {
    await generateAndUploadCaptionsPdf();
  } catch (e) {
    console.warn('[publish-reels] captions PDF refresh failed (non-blocking):', String(e).slice(0, 200));
  }
}

main().catch((e) => { console.error('[publish-reels]', e); process.exit(1); });
