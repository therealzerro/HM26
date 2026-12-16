/**
 * MD-PAGE-01 (Ledger 2026-12-15 7:39 PM, D) — where a page-only state's results are written.
 * Maryland draws are NOT engine inputs and are never written to `histories`: they go to their own table,
 * read only by the search site's Maryland page. This file is the one place the write path is spelled.
 */
import type { ParsedLedgerRow } from './parseLedger';

export const PAGE_ONLY_TABLE = 'page_only_results';
/** The upsert address under /rest/v1 (same conflict key as the table's unique key). */
export const PAGE_ONLY_UPSERT = `/${PAGE_ONLY_TABLE}?on_conflict=jurisdiction,game,date_et,session,result_digits`;
export const PAGE_ONLY_CODES: readonly string[] = ['MD'];

/** The rows to store. Anything that is not a page-only state's three digits is dropped here, whatever the caller passed. */
export function pageOnlyPayload(rows: readonly ParsedLedgerRow[], importId: string | null): Record<string, unknown>[] {
  return rows.filter(r => PAGE_ONLY_CODES.includes(r.jurisdiction) && /^\d{3}$/.test(r.result_digits) && /^\d{4}-\d{2}-\d{2}$/.test(r.date_et))
    .map(r => ({ jurisdiction: r.jurisdiction, game: r.game, date_et: r.date_et, session: r.session, result_digits: r.result_digits, comboset_sorted: r.comboset_sorted, source: 'lotterypost_manual', import_id: importId }));
}
