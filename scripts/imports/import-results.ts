/**
 * import-results.ts — headless daily-results (ledger) importer.
 *
 * Mirrors the app's ledger import path exactly (app/ledger-import.tsx →
 * lib/parseLedger.parseRawLedgerData → useDataIngestion.importLedgerMutation):
 * same parser, same validation, same on_conflict merge-duplicates upsert into
 * `histories`, same imports/audit_logs records, same run-hit-detection trigger
 * per imported date. Exists so multi-day catch-up imports (e.g. post project
 * pause) don't require pasting each day through the app screen.
 *
 * Usage:
 *   npm run import:results -- <file> [<file>...]            # dry-run (parse + report only)
 *   npm run import:results -- <file> [<file>...] --apply    # write to DB
 *   flags: --no-hit-detect   skip run-hit-detection triggers after insert
 *
 * Input files: lottery-post state-header format (STATE NAME line, then
 * Game<TAB>Date<TAB>Result lines) — the same text the app screen accepts.
 */

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseRawLedgerData, ParsedLedgerRow } from '../../lib/parseLedger.js';
import { PAGE_ONLY_UPSERT, pageOnlyPayload } from '../../lib/pageOnlyResults.js';
import { sbGet, sbPost, sbPatch, invokeFunction } from '../backfill/write.js';
import { guardImport, recordHeld, type Io } from '../../lib/heldResults';

// MKT-107 B3: the typo guard. Paths arrive as /rest/v1/...; the helpers here take them without that prefix.
const strip = (p: string) => p.replace(/^\/rest\/v1/, '');
const io: Io = { get: p => sbGet(strip(p)), post: (p, b, prefer) => sbPost(strip(p), b, prefer), patch: (p, b) => sbPatch(strip(p), b) };
import { requestSiteBuild } from '../request-site-build';
import { gradeTargets, incrementLines, incrementReport } from '../../lib/importIncrement';

// imports.created_by / audit_logs.actor_id are uuid columns; the app sends
// null when no auth uuid exists (getActorId), so the CLI does the same and
// identifies itself in payload_meta.source instead.
const ACTOR = null;
const BATCH_SIZE = 50; // matches importLedgerMutation

function usage(): never {
  console.error('Usage: npm run import:results -- <file> [<file>...] [--apply] [--no-hit-detect]');
  process.exit(1);
}

const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const noHitDetect = argv.includes('--no-hit-detect');
const files = argv.filter((a) => !a.startsWith('--'));
if (files.length === 0) usage();

// ── Parse all files ──────────────────────────────────────────────────────────
// Vertical-format (Game/Date/Result triple-line) normalization now lives inside
// parseRawLedgerData (lib/parseLedger.ts, IMPORT-REHAB-01) — shared with the
// app's import screens, so both accept either lottery-post export shape.

interface FileReport { file: string; rows: ParsedLedgerRow[]; skipped: string[]; warnings: string[]; pageOnly: ParsedLedgerRow[] }

const reports: FileReport[] = files.map((f) => {
  const { rows, skipped, warnings, pageOnly } = parseRawLedgerData(readFileSync(f, 'utf8'));
  return { file: basename(f), rows, skipped, warnings, pageOnly };
});

// Cross-file dedupe on the histories unique key — the same key the upsert
// merges on, so this only affects the accepted-count arithmetic, not the DB.
const keyOf = (r: ParsedLedgerRow) => `${r.jurisdiction}|${r.game}|${r.date_et}|${r.session}|${r.result_digits}`;
const seen = new Set<string>();
const rows: ParsedLedgerRow[] = [];
let crossFileDupes = 0;
for (const rep of reports) {
  for (const r of rep.rows) {
    // Same validation gate as importLedgerMutation
    if (!r.jurisdiction || !r.game || !r.date_et || !r.session || !/^\d{3}$/.test(r.result_digits)) continue;
    const k = keyOf(r);
    if (seen.has(k)) { crossFileDupes++; continue; }
    seen.add(k);
    rows.push(r);
  }
}

// ── Dry-run report ───────────────────────────────────────────────────────────

const byDateSession = new Map<string, number>();
for (const r of rows) {
  const k = `${r.date_et} ${r.session}`;
  byDateSession.set(k, (byDateSession.get(k) ?? 0) + 1);
}

console.log('── parse report ──────────────────────────────────────────');
for (const rep of reports) {
  console.log(`${rep.file}: ${rep.rows.length} rows parsed, ${rep.skipped.length} lines skipped`);
  for (const s of rep.skipped.slice(0, 5)) console.log(`   skip: ${s}`);
  if (rep.skipped.length > 5) console.log(`   … ${rep.skipped.length - 5} more skips`);
  // PARSER-HARDEN-01: CONFLICT / DUPLICATE skips and SUSPECT warnings are always shown in full.
  for (const s of rep.skipped.slice(5)) if (/^(CONFLICT|DUPLICATE)/.test(s)) console.log(`   skip: ${s}`);
  for (const w of rep.warnings) console.log(`   WARN: ${w}`);
}
if (crossFileDupes > 0) console.log(`cross-file duplicates dropped: ${crossFileDupes}`);
console.log(`total unique rows: ${rows.length}`);
console.log('\ndate        session   rows');
for (const k of [...byDateSession.keys()].sort()) {
  const [d, s] = k.split(' ');
  console.log(`${d}  ${s.padEnd(8)} ${String(byDateSession.get(k)).padStart(4)}`);
}

const dates = [...new Set(rows.map((r) => r.date_et))].sort();
if (dates.length === 0) {
  console.error('\nNo valid rows parsed — nothing to import.');
  process.exit(1);
}
console.log(`\ndate range: ${dates[0]} → ${dates[dates.length - 1]} (${dates.length} days)`);

// Gap check inside the parsed range — a missing day in the middle usually
// means a file didn't copy fully from the source.
const missing: string[] = [];
for (let t = new Date(`${dates[0]}T12:00:00Z`); ; t.setUTCDate(t.getUTCDate() + 1)) {
  const iso = t.toISOString().slice(0, 10);
  if (iso > dates[dates.length - 1]) break;
  if (!dates.includes(iso)) missing.push(iso);
}
if (missing.length > 0) console.log(`⚠ days missing inside range: ${missing.join(', ')}`);

// ── Apply (and the typo guard, which also reports on a dry run) ─────────────────

(async () => {
  // MKT-107 B3: every row is checked against the stream's schedule and the rows
  // already stored. A failing row is HELD (listed in Admin), the rest go in.
  // If the stored rows cannot be read the import stops: nothing unguarded goes in.
  const guard = await guardImport(io, rows);
  console.log(`\n── typo guard ────────────────────────────────────────────`);
  if ((guard as any).off) console.log('RESULT GUARD IS OFF (Admin switch): no schedule checks; a different value is still held, never written.');
  console.log(`to store: ${guard.accepted.length}   already stored: ${guard.repeats.length}   HELD: ${guard.held.length}`);
  // IMPORT-INC-1: the same report as Admin and the console. On a dry run "New" is what --apply would store.
  for (const l of incrementLines(incrementReport(guard, (guard as any).existing ?? []))) console.log(l);
  for (const h of guard.held) console.log(`   HELD ${h.row.jurisdiction} ${h.row.date_et} ${h.row.session} ${h.row.result_digits}: ${h.detail}${h.action ? `  [Admin: ${h.action}]` : ''}`);
  if (!apply) {
    console.log('\nDRY RUN — no writes. Re-run with --apply to import.');
    process.exit(0);
  }

  const importRec = (await sbPost(
    '/imports',
    { type: 'ledger', scope: 'allday', counts: rows.length, status: 'processing', created_by: ACTOR },
    'return=representation',
  )) as Array<{ id: string }> | null;
  const importId = importRec?.[0]?.id;
  if (!importId) throw new Error('imports insert did not return an ID');
  console.log(`\nimports record: ${importId}`);

  let accepted = 0;
  try {
    const payload = guard.accepted.map((r) => ({
      jurisdiction: r.jurisdiction,
      game: r.game,
      date_et: r.date_et,
      session: r.session,
      result_digits: r.result_digits,
      comboset_sorted: r.comboset_sorted,
      // ARCH-09 (2026-09-21): provenance — same values the app path writes.
      source: 'lotterypost_manual',
      import_id: importId,
    }));
    for (let i = 0; i < payload.length; i += BATCH_SIZE) {
      const chunk = payload.slice(i, i + BATCH_SIZE);
      await sbPost(
        '/histories?on_conflict=jurisdiction,game,date_et,session,result_digits',
        chunk,
        'resolution=ignore-duplicates,return=minimal',   // IMPORT-INC-1: a stored row is never written again
      );
      accepted += chunk.length;
      process.stdout.write(`\rinserted ${accepted}/${payload.length}`);
    }
    console.log();

    // MD-PAGE-01 (Ledger 2026-12-15, D): Maryland's rows go to their own table, for its page on the site only.
    // Never to histories. A failure here never fails the import.
    const pagePayload = pageOnlyPayload(reports.flatMap((r) => r.pageOnly), importId);
    if (pagePayload.length) {
      try { await sbPost(PAGE_ONLY_UPSERT, pagePayload, 'resolution=merge-duplicates,return=minimal'); console.log(`page-only rows stored (Maryland, site page only): ${pagePayload.length}`); }
      catch (e) { console.log(`page-only rows NOT stored (Maryland): ${String(e).slice(0, 160)}`); }
    }

    if (guard.held.length) console.log(`held rows written to the Admin list: ${await recordHeld(io, guard.held, { importId, source: 'import-results.ts' })}`);
    await sbPatch(`/imports?id=eq.${importId}`, { status: 'completed' });
    await sbPost('/audit_logs', {
      actor_id: ACTOR,
      action: 'import_ledger',
      target: 'allday',
      payload_meta: { entryCount: rows.length, accepted, rejected: 0, held: guard.held.length, alreadyStored: guard.repeats.length, guard: (guard as any).off ? 'off' : 'on', guard_checked: rows.length, guard_held: guard.held.length, source: 'import-results.ts', files: files.map((f) => basename(f)) },
    });
  } catch (e) {
    await sbPatch(`/imports?id=eq.${importId}`, { status: 'failed', error_text: String(e).slice(0, 500) }).catch(() => {});
    throw e;
  }

  // IMPORT-INC-1: grade only the draws that got new rows (that part of the day + All-Day). Nothing new → nothing graded,
  // nothing published. Never a board regen.
  const targets = gradeTargets(guard.accepted);
  if (!targets.length) {
    console.log('\nNothing new: nothing graded, nothing published, no board touched.');
    return;
  }
  if (!noHitDetect) {
    for (const t of targets) {
      try {
        const res = await invokeFunction('run-hit-detection', { date: t.date, scope: t.scope });
        console.log(`hit-detection ${t.date} ${t.scope}:`, JSON.stringify(res).slice(0, 200));
      } catch (e) {
        console.warn(`hit-detection ${t.date} ${t.scope} failed (non-fatal — Daily Workflow re-runs it):`, String(e).slice(0, 200));
      }
    }
  } else {
    console.log('hit detection skipped (--no-hit-detect)');
  }

  console.log(`\nDone. ${accepted} new rows stored, ${targets.length} draw grading(s).${guard.held.length ? ` ${guard.held.length} row(s) HELD — see Admin, "Held results".` : ''}`);
  console.log('Reminder: datasets_box/datasets_pair rebuild + slate generation only run via the Daily Workflow button.');
  // MKT-107 R3: rebuild the search site after an import + grading (best effort, never fails the import).
  console.log(`[site] ${await requestSiteBuild('cli import')}`);
})().catch((e) => {
  console.error('\nIMPORT FAILED:', e);
  process.exit(1);
});
