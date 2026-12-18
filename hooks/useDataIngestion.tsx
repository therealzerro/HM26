import createContextHook from '@nkzw/create-context-hook';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { fetchFromSupabase, countFromSupabase } from '@/lib/supabase';
import { adminOpsFetch } from '@/lib/adminOps';
import { guardImport, recordHeld } from '@/lib/heldResults';
import { appIo } from '@/lib/heldResultsClient';
import { useAuth } from '@/hooks/useAuth';
import { Scope, HorizonLabel, Import, AuditLog, ImportSummary, RegenerateResult } from '@/types/core';
import { runHitDetectionForDates, runHitDetectionForTargets } from '@/lib/hitDetection';
import { gradeTargets, incrementLines, incrementReport } from '@/lib/importIncrement';
import { requestSiteBuild } from '@/lib/sitePublish';
import { listMailAfterImport } from '@/lib/listMailRun';
// HitDetectionResult from lib: { totalHits, scopeResults, ran }
type HitDetectionResult = { totalHits: number; scopeResults: Record<string, number>; ran: boolean };
import { useScope } from '@/hooks/useScope';
import { computeSlate } from '@/engines/zk6';
import { storage } from '@/lib/storage';
import { getTodayET, getYesterdayET } from '@/lib/dateUtils';
import { useToast } from '@/components/Toast';
import type { ParsedLedgerRow } from '@/lib/parseLedger';
import { PAGE_ONLY_UPSERT, pageOnlyPayload } from '@/lib/pageOnlyResults';

interface DataIngestionState {
  importHistory: (data: HistoryImportData) => Promise<ImportSummary>;
  importLedger: (data: LedgerImportData) => Promise<ImportSummary>;
  softDeleteImport: (id: string) => Promise<void>;
  undoSoftDeleteImport: (id: string) => Promise<void>;
  hardDeleteImport: (id: string, importType?: string) => Promise<string>;
  clearAllImports: () => Promise<string>;
  imports: Import[];
  auditLogs: AuditLog[];
  isLoading: boolean;
  healthMetrics: HealthMetrics | null;
  refreshHealth: () => Promise<void>;
  checkSlateLock: (scope: Scope, date?: string) => Promise<boolean>;
  /** SCRUB-01: weightsKey retained for backward-compat; always 'balanced' in production. */
  regenerateSlate: (scope: Scope, weightsKey?: 'balanced', force?: boolean, date?: string) => Promise<RegenerateResult>;
  lastImportSummary: ImportSummary | null;
  runHitDetectionAndRefresh: (dates?: string[]) => Promise<HitDetectionResult>;
}

interface HistoryImportData {
  type: 'box_history' | 'pair_history';
  classId: number;
  horizonLabel: HorizonLabel;
  scope: Scope;
  jurisdiction?: string;
  rows: {
    key: string;
    timesDrawn: number;
    lastSeen: string;
    drawsSince: number;
  }[];
}

interface LedgerImportData {
  scope: Scope;
  entries: {
    jurisdiction: string;
    game: string;
    date_et: string;
    session: 'midday' | 'evening';
    result_digits: string;
  }[];
  /** MD-PAGE-01: a page-only state's rows (Maryland). Stored in their own table for the site's page; never in histories. */
  pageOnly?: ParsedLedgerRow[];
}

interface HealthMetrics {
  lastPercentileRefresh: string | null;
  winsorizedCounts: Record<string, number>;
  missingHorizons: { classId: number; scope: Scope; missing: HorizonLabel[] }[];
  recentErrors: string[];
  datasetCounts: {
    boxEntries: number;
    pairEntries: number;
  };
}

export const [DataIngestionProvider, useDataIngestion] = createContextHook<DataIngestionState>(() => {
  const { user } = useAuth();
  const { scope: selectedScope } = useScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v);
  const getActorId = (): string | null => {
    const id = user?.id;
    if (!id) return null;
    if (id === 'default') return null;
    return isUuid(id) ? id : null;
  };

  const safeDateOrNull = (value: string | null | undefined): string | null => {
    const s = String(value ?? '').trim();
    if (!s) return null;
    
    // If already in YYYY-MM-DD format, return as is
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

    const MONTH_MAP: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    
    try {
      // 1. Handle "Fri, Sep 26, 2025" or "Sep 26, 2025"
      const alphaMatch = s.match(/(?:[A-Za-z]{3,},?\s+)?([A-Za-z]{3,})\s+(\d{1,2}),?\s*(\d{4})/i);
      if (alphaMatch) {
        const month = MONTH_MAP[alphaMatch[1].toLowerCase().slice(0, 3)];
        if (month) {
          return `${alphaMatch[3]}-${month}-${alphaMatch[2].padStart(2, '0')}`;
        }
      }
      
      // 2. Handle "YYYY-MM-DD" or "YYYY/MM/DD"
      const isoMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (isoMatch) {
        return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
      }
      
      // 3. Handle "MM/DD/YYYY" or "MM-DD-YYYY"
      const usMatch = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (usMatch) {
        return `${usMatch[3]}-${usMatch[1].padStart(2, '0')}-${usMatch[2].padStart(2, '0')}`;
      }
      
      // 4. Fallback to native Date but use local components to avoid UTC shifts
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
    } catch (e) {
      console.log('[safeDateOrNull] Exception:', s, e);
    }
    
    return null;
  };

  const importsQuery = useQuery<Import[]>({
    queryKey: ['imports', isAdmin],
    queryFn: async () => {
      if (!isAdmin) return [];
      try {
        const url = `/rest/v1/imports?select=*&order=created_at.desc&limit=100`;
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Imports fetch timeout')), 2000);
        });
        return await Promise.race([
          fetchFromSupabase<Import[]>({ path: url }),
          timeoutPromise,
        ]);
      } catch (error) {
        console.log('[useDataIngestion] Imports fetch error:', error);
        return [];
      }
    },
    enabled: isAdmin,
    staleTime: 30 * 1000,
    retry: 0,
    networkMode: 'offlineFirst',
  });

  const auditQuery = useQuery<AuditLog[]>({
    queryKey: ['audit_logs', isAdmin],
    queryFn: async () => {
      if (!isAdmin) return [];
      try {
        const url = '/rest/v1/audit_logs?select=*&order=created_at.desc&limit=100';
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Audit logs fetch timeout')), 2000);
        });
        return await Promise.race([
          fetchFromSupabase<AuditLog[]>({ path: url }),
          timeoutPromise,
        ]);
      } catch (error) {
        console.log('[useDataIngestion] Audit logs fetch error:', error);
        return [];
      }
    },
    enabled: isAdmin,
    staleTime: 30 * 1000,
    retry: 0,
    networkMode: 'offlineFirst',
  });

  const healthQuery = useQuery<HealthMetrics | null>({
    queryKey: ['health_metrics', isAdmin, selectedScope],
    queryFn: async (): Promise<HealthMetrics | null> => {
      if (!isAdmin) return null;
      try {
        const scopeFilter = `&scope=eq.${encodeURIComponent(selectedScope)}`;
        const deletedFilter = `&deleted_at=is.null`;
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Health metrics fetch timeout')), 3000);
        });
        // IMPORT-REHAB-01: counts via Prefer: count=exact head requests — the
        // previous array-length pattern silently capped at PostgREST's 1000-row
        // ceiling regardless of the limit param, understating every count.
        const [boxCount, pairCount] = await Promise.race([
          Promise.allSettled([
            countFromSupabase(`/rest/v1/datasets_box?select=id${scopeFilter}${deletedFilter}`),
            countFromSupabase(`/rest/v1/datasets_pair?select=id${scopeFilter}${deletedFilter}`),
          ]),
          timeoutPromise,
        ]);
        let errorLogs: AuditLog[] = [];
        try {
          const auditTimeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('Audit logs timeout')), 1000);
          });
          errorLogs = await Promise.race([
            fetchFromSupabase<AuditLog[]>({ path: `/rest/v1/audit_logs?select=*&order=created_at.desc&limit=50` }),
            auditTimeoutPromise,
          ]);
        } catch (auditError) {
          console.log('[useDataIngestion] Audit logs fetch error:', auditError);
        }
        return {
          lastPercentileRefresh: null,
          winsorizedCounts: {},
          missingHorizons: [],
          recentErrors: errorLogs.map(log => log.payload_meta?.error || 'Unknown error'),
          datasetCounts: {
            boxEntries: boxCount.status === 'fulfilled' ? boxCount.value : 0,
            pairEntries: pairCount.status === 'fulfilled' ? pairCount.value : 0,
          }
        };
      } catch (error) {
        console.log('[useDataIngestion] Health metrics error:', error);
        return null;
      }
    },
    enabled: isAdmin,
    staleTime: 60 * 1000,
    retry: 0,
    networkMode: 'offlineFirst',
  });

  const toCanonicalH = (h: string): HorizonLabel => {
    const upper = String(h ?? '').toUpperCase().trim();
    const m = upper.match(/^H0*([0-9]{1,2})Y$/);
    if (!m) throw new Error(`Invalid horizon_label: ${h}`);
    const n = parseInt(m[1], 10);
    if (!Number.isFinite(n) || n < 1 || n > 10) throw new Error(`Invalid horizon number: ${h}`);
    return (`H${String(n).padStart(2, '0')}Y`) as HorizonLabel;
  };

  const importHistoryMutation = useMutation<ImportSummary, Error, HistoryImportData>({
    mutationFn: async (data: HistoryImportData) => {
      if (!isAdmin) throw new Error('Admin access required');
      const canonH = toCanonicalH(data.horizonLabel);
      console.log('[useDataIngestion] Importing history:', data.type, data.classId, canonH, data.scope);

      const importRecord = {
        type: data.type,
        class_id: data.classId,
        horizon_label: canonH,
        scope: data.scope,
        file_meta: { rowCount: data.rows.length },
        counts: data.rows.length,
        status: 'processing',
        created_by: getActorId()
      };

      const importRes = await adminOpsFetch<Import[] | Import>({
        path: '/rest/v1/imports',
        method: 'POST',
        prefer: 'return=representation',
        body: importRecord
      });
      const importId = Array.isArray(importRes) ? importRes[0]?.id : (importRes as Import | undefined)?.id;
      if (!importId) throw new Error('Import creation did not return an ID');

      try {
        if (data.type === 'box_history' || data.type === 'pair_history') {
          const dsValues = data.rows.map(row => row.drawsSince);
          const sorted = [...dsValues].sort((a, b) => a - b);
          const p99Cap = Math.ceil(sorted[Math.floor(sorted.length * 0.99)] || 100);
          const maxDs = Math.max(...dsValues);

          const targetClassId = data.type === 'box_history' ? 1 : data.classId;
          console.log('[import] override-delete previous horizon datasets', { classId: targetClassId, scope: data.scope, horizon: canonH });
          try {
            if (data.type === 'box_history') {
              await adminOpsFetch({ path: `/rest/v1/datasets_box?class_id=eq.1&scope=eq.${encodeURIComponent(data.scope)}&horizon_label=eq.${encodeURIComponent(canonH)}&jurisdiction=${data.jurisdiction ? `eq.${data.jurisdiction}` : 'is.null'}`, method: 'DELETE' });
            } else {
              await adminOpsFetch({ path: `/rest/v1/datasets_pair?class_id=eq.${targetClassId}&scope=eq.${encodeURIComponent(data.scope)}&horizon_label=eq.${encodeURIComponent(canonH)}&jurisdiction=${data.jurisdiction ? `eq.${data.jurisdiction}` : 'is.null'}`, method: 'DELETE' });
            }
          } catch (preDelErr) {
            console.log('[import] pre-delete warning (continuing):', preDelErr);
          }
          const makeRecords = () => data.rows.map(row => {
            const clampedDs = Math.min(row.drawsSince, p99Cap);
            const normalized = maxDs > 0 ? 1 - (clampedDs / maxDs) : 0;
            return data.type === 'box_history' ? {
              import_id: importId,
              class_id: 1,
              scope: data.scope,
              horizon_label: canonH,
              key: row.key,
              jurisdiction: data.jurisdiction ?? null,
              ds_raw: row.drawsSince,
              ds_normalized: normalized,
              times_drawn: row.timesDrawn,
              last_seen: safeDateOrNull(row.lastSeen),
            } : {
              import_id: importId,
              class_id: data.classId,
              scope: data.scope,
              horizon_label: canonH,
              key: row.key,
              jurisdiction: data.jurisdiction ?? null,
              ds_raw: row.drawsSince,
              ds_normalized: normalized,
              times_drawn: row.timesDrawn,
              last_seen: safeDateOrNull(row.lastSeen),
            };
          });

          const records = makeRecords();
          const chunkSize = data.type === 'pair_history' ? 500 : 1500;
          const chunks: typeof records[] = [];
          for (let i = 0; i < records.length; i += chunkSize) {
            chunks.push(records.slice(i, i + chunkSize));
          }

          // BUG-154 (2026-05-22): on_conflict must match the actual unique
          // index which is 5 columns (class_id, scope, horizon_label, key,
          // jurisdiction). The previous 4-column spec triggered Postgres 42P10
          // ("no unique or exclusion constraint matching the ON CONFLICT
          // specification") at plan time, regardless of whether any row would
          // conflict. ImportWizardView.tsx:353 has the correct 5-column
          // spec for box; this is the parallel fix for the pair_history flow
          // that delegates to importHistory() through this code path.
          const postPath = data.type === 'box_history'
            ? '/rest/v1/datasets_box?on_conflict=class_id,scope,horizon_label,key,jurisdiction'
            : '/rest/v1/datasets_pair?on_conflict=class_id,scope,horizon_label,key,jurisdiction';

          const tryBatch = async (batch: typeof records, attempt: number): Promise<void> => {
            const started = Date.now();
            try {
              const payloadBytes = new Blob([JSON.stringify(batch)]).size;
              console.log('[import] batch start', { rows: batch.length, payloadBytes });
              await adminOpsFetch({
                path: postPath,
                method: 'POST',
                prefer: 'resolution=merge-duplicates',
                body: batch,
              });
              console.log('[import] batch ok', { rows: batch.length, ms: Date.now() - started });
            } catch (e) {
              const msg = String(e instanceof Error ? e.message : e);
              const isRetryable = /429|5\d\d/.test(msg);
              console.log('[import] batch failed', { attempt, msg });
              if (isRetryable && attempt < 3) {
                const backoff = Math.pow(2, attempt) * 500;
                await new Promise(r => setTimeout(r, backoff));
                return tryBatch(batch, attempt + 1);
              }
              await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${importId}`, method: 'PATCH', body: { status: 'failed', error_text: msg } });
              throw e;
            }
          };

          for (const batch of chunks) {
            await tryBatch(batch, 0);
          }

          // IMPORT-REHAB-01 (2026-07-09): percentile_maps + horizon_blends writes
          // removed. Grep-verified zero readers in the engine, edge fns, backfill,
          // or any screen — the engine blends horizons live from HORIZON_WEIGHTS /
          // app_config.horizon_weights. The tables remain in the DB (frozen) in
          // case a rollback is ever needed; see MASTER_AUDIT IMPORT-REHAB-01.

          // Post-write tripwire (pair sibling of BUG-160's box check): the pair
          // universe is fixed — 100 keys for position classes 2-4, 55 for
          // co-occurrence classes 5-11. A count above that after upsert means
          // duplicate/contaminated rows the engine would silently read.
          if (data.type === 'pair_history') {
            const expectedMax = targetClassId >= 2 && targetClassId <= 4 ? 100 : 55;
            const jurFilter = data.jurisdiction ? `&jurisdiction=eq.${encodeURIComponent(data.jurisdiction)}` : '&jurisdiction=is.null';
            const verifyRows = await fetchFromSupabase<{ id: string }[]>({
              path: `/rest/v1/datasets_pair?select=id&class_id=eq.${targetClassId}&scope=eq.${encodeURIComponent(data.scope)}&horizon_label=eq.${encodeURIComponent(canonH)}&deleted_at=is.null${jurFilter}&limit=1100`,
            });
            const finalCount = Array.isArray(verifyRows) ? verifyRows.length : 0;
            if (finalCount > expectedMax) {
              throw new Error(
                `Pair import wrote ${finalCount} rows for (class ${targetClassId}, ${data.scope}, ${canonH}); ` +
                `expected ≤${expectedMax} unique pairs. Possible contamination — review datasets_pair before regenerating slates.`,
              );
            }
          }

          await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${importId}`, method: 'PATCH', body: { status: 'completed' } });

          const dates = data.rows.map(r => r.lastSeen).filter(Boolean);
          const sortedDates = [...dates].sort();
          const summary: ImportSummary = {
            id: importId,
            type: data.type,
            class_id: data.classId,
            horizon_label: canonH,
            scope: data.scope,
            accepted: data.rows.length,
            rejected: 0,
            fixed: 0,
            warnings: [],
            p99_cap: p99Cap,
            first_seen: sortedDates[0],
            last_seen: sortedDates[sortedDates.length - 1],
          };

          await adminOpsFetch({
            path: '/rest/v1/audit_logs',
            method: 'POST',
            body: {
              actor_id: getActorId(),
              action: 'import_history',
              target: `${data.type}-${data.classId}-${canonH}-${data.scope}`,
              payload_meta: { counts: data.rows.length, overrideDelete: true },
            }
          });

          return summary;
        }
        throw new Error('Unsupported history import type');
      } catch (e) {
        const message = String(e instanceof Error ? e.message : e);
        try {
          await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${importId}`, method: 'PATCH', body: { status: 'failed', error_text: message } });
        } catch {}
        throw new Error(message);
      }
    },
    onSuccess: (data) => {
      console.log('[useDataIngestion] Import successful, invalidating caches for scope:', data.scope);
      queryClient.invalidateQueries({ queryKey: ['imports'] });
      queryClient.invalidateQueries({ queryKey: ['imports', true, data.scope] });
      queryClient.invalidateQueries({ queryKey: ['audit_logs'] });
      queryClient.invalidateQueries({ queryKey: ['health_metrics'] });
      queryClient.invalidateQueries({ queryKey: ['snapshot', data.scope] });
      queryClient.invalidateQueries({ queryKey: ['coverage', data.scope] });
      queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
      queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
      // Force refetch coverage specifically for the imported scope
      queryClient.refetchQueries({ queryKey: ['coverage', data.scope] });
    }
  });

  // IMPORT-REHAB-02 (2026-07-09): importDailyMutation removed. Daily Input
  // wrote no engine data since BUG-130 (checklist marker only); the type is
  // retired app-wide. Historic imports rows of type='daily_input' remain in
  // the DB and stay visible/deletable in Import History.

  // ── runHitDetectionAndRefresh ─────────────────────────────────────────────────
  // Delegates to lib/hitDetection.ts for the core hit/snapshot/intelligence logic.
  // BUG-131 (2026-05-12): the `update_pair_draws_since_from_results` RPC was
  // mutating `datasets_pair.draws_since` across ALL horizons / classes /
  // jurisdictions in one undifferentiated sweep, with no idempotency check.
  // Engine math reads `ds_raw` (untouched), so this was cosmetic — but the
  // RPC is also neutered server-side. Call site removed here so we don't
  // continue to fire a known-broken function.
  const runHitDetectionAndRefresh = useCallback(async (dates?: string[]): Promise<HitDetectionResult> => {
    const today = getTodayET();
    const checkDates = (dates && dates.length > 0) ? dates : [today];
    try {
      const result = await runHitDetectionForDates(checkDates);

      if (result.totalHits > 0) {
        queryClient.invalidateQueries({ queryKey: ['snapshot'] });
        queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
      }

      return result;
    } catch (e) {
      console.log('[hitDetect] error:', e);
      return { totalHits: 0, scopeResults: {}, ran: false };
    }
  }, [queryClient]);

  const importLedgerMutation = useMutation<ImportSummary, Error, LedgerImportData>({
    mutationFn: async (data: LedgerImportData) => {
      if (!isAdmin) throw new Error('Admin access required');
      console.log('[useDataIngestion] Importing ledger:', data.scope, data.entries.length);

      const importRec = await adminOpsFetch<Import[] | Import>({
        path: '/rest/v1/imports',
        method: 'POST',
        prefer: 'return=representation',
        body: {
          type: 'ledger',
          scope: data.scope,
          counts: data.entries.length,
          status: 'processing',
          created_by: getActorId(),
        }
      });
      const importRecId = Array.isArray(importRec) ? importRec[0]?.id : (importRec as Import | undefined)?.id;
      if (!importRecId) throw new Error('Import creation did not return an ID');

      let accepted = 0;
      let rejected = 0;
      const errors: string[] = [];
      const rejectedSamples: string[] = [];
      
      try {
        const validEntries: any[] = [];
        const seenDates = new Set<string>();

        for (const entry of data.entries) {
          // Validate entry has required fields
          if (!entry.jurisdiction || !entry.game || !entry.date_et || !entry.session || !entry.result_digits) {
            console.warn('[importLedger] Skipping entry with missing fields:', entry);
            rejected++;
            errors.push(`Missing required fields: ${JSON.stringify(entry)}`);
            if (rejectedSamples.length < 3) rejectedSamples.push(`Row missing fields: ${JSON.stringify(entry)}`);
            continue;
          }

          // Validate result_digits is exactly 3 digits
          if (!/^\d{3}$/.test(entry.result_digits)) {
            console.warn('[importLedger] Skipping entry with invalid result_digits:', entry.result_digits);
            rejected++;
            errors.push(`Invalid result_digits "${entry.result_digits}" - must be exactly 3 digits`);
            if (rejectedSamples.length < 3) rejectedSamples.push(`Bad digits "${entry.result_digits}" (${entry.date_et})`);
            continue;
          }

          const dateEt = safeDateOrNull(entry.date_et);
          if (!dateEt) {
            rejected++;
            errors.push(`Invalid date format: "${entry.date_et}"`);
            if (rejectedSamples.length < 3) rejectedSamples.push(`Bad date "${entry.date_et}"`);
            continue;
          }
          
          seenDates.add(dateEt);
          // Preserve morning/night sessions as-is (no coercion). The engine
          // ignores them for scoring + hit detection; coercing them to
          // midday/evening previously caused TN Morning + TN Midday to
          // collapse onto the same (j, g, d, session) key, silently losing
          // one of the two draws on insert.
          validEntries.push({
            jurisdiction: entry.jurisdiction,
            game: entry.game,
            date_et: dateEt,
            session: entry.session,
            result_digits: entry.result_digits,
            comboset_sorted: `{${entry.result_digits.split('').sort().join(',')}}`,
            // ARCH-09 (2026-09-21): provenance. Every ledger paste is a
            // Lottery Post transcription (operator-confirmed 9/20); the
            // CHECK reserves official_<state> for feeds. import_id ties the
            // row to its imports record (column existed, was never written).
            source: 'lotterypost_manual',
            import_id: importRecId,
          });
        }

        // Dedupe on the histories unique key BEFORE batching — Postgres rejects
        // an entire INSERT ... ON CONFLICT DO UPDATE statement if the same
        // conflict key appears twice in one payload, which previously poisoned
        // the whole 50-row batch (IMPORT-REHAB-01; the wizard and CLI already
        // deduped, this shared path did not).
        const seenKeys = new Set<string>();
        const uniqueEntries = validEntries.filter(e => {
          const k = `${e.jurisdiction}|${e.game}|${e.date_et}|${e.session}|${e.result_digits}`;
          if (seenKeys.has(k)) return false;
          seenKeys.add(k);
          return true;
        });
        const inputDupes = validEntries.length - uniqueEntries.length;
        if (inputDupes > 0) errors.push(`${inputDupes} duplicate row(s) in pasted input merged before insert`);

        // MKT-107 B3: the typo guard. Each row is checked against its stream's
        // schedule and the rows already stored. A failing row is HELD (logged
        // for the Admin "Held results" list) and the rest of the import goes
        // through. If the stored rows cannot be read this throws and the
        // import stops: nothing unguarded is stored.
        const guard = await guardImport(appIo, uniqueEntries as any[]);
        const toStore: any[] = guard.accepted;
        if ((guard as any).off) errors.unshift('Result guard is OFF: rows stored as pasted, none checked.');
        if (guard.held.length > 0) {
          await recordHeld(appIo, guard.held, { importId: importRecId, source: 'admin import' });
          errors.unshift(`${guard.held.length} row(s) HELD, not stored. See Admin, "Held results".`);
          for (const h of guard.held.slice(0, 3)) rejectedSamples.push(`HELD ${h.row.jurisdiction} ${h.row.date_et} ${h.row.session} ${h.row.result_digits}: ${h.detail}`);
        }

        // Batch insert in chunks of 50 with retry/backoff on transient errors
        // (parity with the box/pair import path — a single 429 no longer
        // silently drops 50 draw results).
        const BATCH_SIZE = 50;
        const landedRows: any[] = [];   // IMPORT-INC-1: exactly the rows that went in, for the report and the grading
        for (let i = 0; i < toStore.length; i += BATCH_SIZE) {
          const chunk = toStore.slice(i, i + BATCH_SIZE);
          let landed = false;
          for (let attempt = 0; attempt < 3 && !landed; attempt++) {
            try {
              if (attempt > 0) await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 500));
              await adminOpsFetch({
                path: '/rest/v1/histories?on_conflict=jurisdiction,game,date_et,session,result_digits',
                method: 'POST',
                // IMPORT-INC-1: a row already stored is never written again (was merge-duplicates, which rewrote it).
                prefer: 'resolution=ignore-duplicates,return=minimal',
                body: chunk
              });
              landed = true;
              accepted += chunk.length;
              landedRows.push(...chunk);
            } catch (insertError) {
              const msg = String(insertError instanceof Error ? insertError.message : insertError);
              const isRetryable = /429|5\d\d|timed out/i.test(msg);
              console.error(`[importLedger] Batch insert failed (attempt ${attempt + 1}):`, msg);
              if (!isRetryable || attempt === 2) {
                rejected += chunk.length;
                errors.push(`Batch of ${chunk.length} rows FAILED after ${attempt + 1} attempt(s): ${msg.slice(0, 200)}`);
                break;
              }
            }
          }
        }

        await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${importRecId}`, method: 'PATCH', body: { status: 'completed' } });
        
        const importedDates = Array.from(seenDates);
        // IMPORT-INC-1: new, already in, conflicts held, states still missing, per draw. Only stored rows are graded.
        const landed = landedRows;
        const inc = incrementReport({ accepted: landed, held: guard.held, repeats: guard.repeats }, (guard as any).existing ?? []);
        errors.unshift(...incrementLines(inc));
        const summary: ImportSummary = {
          id: importRecId,
          type: 'ledger',
          accepted,
          rejected,
          fixed: 0,
          warnings: errors.slice(0, 10),
          importedDates,
          rejectedSamples: rejectedSamples.length > 0 ? rejectedSamples : undefined,
          heldCount: guard.held.length,
          alreadyStored: guard.repeats.length,
          increment: inc,
        } as ImportSummary;
        await adminOpsFetch({ 
          path: '/rest/v1/audit_logs', 
          method: 'POST', 
          body: { 
            actor_id: getActorId(), 
            action: 'import_ledger', 
            target: data.scope, 
            payload_meta: { 
              entryCount: data.entries.length, 
              accepted, 
              rejected, 
              errors: errors.slice(0, 5),
              // Ledger 2026-12-14: every import says what the guard did, so "nothing held" is read, not inferred.
              guard: (guard as any).off ? 'off' : 'on',
              guard_checked: uniqueEntries.length,
              guard_held: guard.held.length,
            } 
          } 
        });

        // MD-PAGE-01 (Ledger 2026-12-15, D): Maryland's rows go to their own table, for its page on the site only.
        // They are not engine inputs and are never in `histories`. A failure here never fails the import.
        const pagePayload = pageOnlyPayload(data.pageOnly ?? [], importRecId);
        if (pagePayload.length) {
          try {
            await adminOpsFetch({ path: `/rest/v1${PAGE_ONLY_UPSERT}`, method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: pagePayload });
            (summary as any).pageOnlyStored = pagePayload.length;
          } catch (e) {
            console.log('[importLedger] page-only rows not stored:', String(e instanceof Error ? e.message : e).slice(0, 160));
            (summary as any).pageOnlyStored = 0;
          }
        }

        // ── B. Hit detection — MUST be awaited to avoid race condition ──
        // This ensures detectHits only fires after successful 200 OK from DB.
        // Result is attached to the summary so callers (wizard done-step) can
        // show the outcome without firing a second detection pass.
        // IMPORT-INC-1: only the draws that got new rows; a repeat paste grades nothing and publishes nothing. Never a board regen.
        try {
          const targets = gradeTargets(landed);
          if (targets.length === 0) {
            (summary as any).hitDetectionRan = false;
            (summary as any).nothingNew = true;
          } else {
            const hd = await runHitDetectionForTargets(targets);
            (summary as any).hitDetectionRan = hd.ran;
            (summary as any).totalHits = hd.totalHits;
            if (hd.totalHits > 0) {
              queryClient.invalidateQueries({ queryKey: ['snapshot'] });
              queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
            }
            requestSiteBuild('import'); // MKT-107 R3: rebuild the search site after import + grading (best effort)
            listMailAfterImport(targets.map(t => t.scope)); // MAIL-2: the import is the evening and Sunday trigger; nothing sends while MAIL1_ON is all false
          }
        } catch (e) {
          console.log('[importLedger] hit detection error:', e);
          (summary as any).hitDetectionRan = false;
        }

        console.log('[importLedger] Import completed:', { accepted, rejected, total: data.entries.length });
        return summary;
      } catch (e) {
        const message = String(e instanceof Error ? e.message : e);
        try {
          await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${importRecId}`, method: 'PATCH', body: { status: 'failed', error_text: message } });
        } catch {}
        throw new Error(message);
      }
    },
    onSuccess: () => {
      console.log('[importLedger] Success, invalidating caches');
      queryClient.invalidateQueries({ queryKey: ['audit_logs'] });
      queryClient.invalidateQueries({ queryKey: ['snapshot'] });
      queryClient.invalidateQueries({ queryKey: ['coverage'] });
      queryClient.invalidateQueries({ queryKey: ['histories'] });
      queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
      queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
      queryClient.refetchQueries({ queryKey: ['histories'] });
    }
  });

  const checkSlateLock = useCallback(async (scope: Scope, date?: string): Promise<boolean> => {
    const checkDate = date || getTodayET();
    try {
      const rows = await fetchFromSupabase<any[]>({
        path: `/rest/v1/daily_intelligence?select=id&slate_date=eq.${checkDate}&scope=eq.${scope}&or=(hit_box.eq.true,hit_straight.eq.true)&limit=1`
      });
      return Array.isArray(rows) && rows.length > 0;
    } catch (e) {
      console.log('[checkSlateLock] error:', e);
      return false;
    }
  }, []);

  const regenerateMutation = useMutation<RegenerateResult, Error, { scope: Scope; weightsKey?: string; force?: boolean; date?: string }>({
    mutationFn: async ({ scope: _rawScope, weightsKey = 'balanced', force = false, date }): Promise<RegenerateResult> => {
      // Normalize scope to DB canonical form (allday/midday/evening) before any query
      const scope: Scope = (_rawScope.toLowerCase().replace(/[-\s_]/g, '') || 'allday') as Scope;
      if (!isAdmin) return { status: 'error', message: 'Admin access required', scope };
      
      const today = date || getTodayET();
      if (!force) {
        const isLocked = await checkSlateLock(scope, today);
        if (isLocked) {
          return { status: 'error', message: `SLATE LOCKED: Hits already recorded for ${scope} on ${today}. Use force to overwrite.`, scope };
        }
      }

      console.log(`[useDataIngestion] ${force ? 'FORCED ' : ''}Regenerating slate for scope:`, scope, '(raw:', _rawScope, ')');

      const scopeFilter = `eq.${encodeURIComponent(scope)}`;

      try {
        const active = await fetchFromSupabase<Import[]>({ path: `/rest/v1/imports?select=id,status&status=eq.processing&scope=${scopeFilter}&limit=1` });
        if (Array.isArray(active) && active.length > 0) return { status: 'busy', message: 'Materializer busy with active imports', scope };
      } catch (e) {
        console.log('[regenerate] busy-check warn', e);
      }

      const classChecks = await Promise.all(
        Array.from({ length: 11 }, (_, i) => i + 1).map(async (cid) => {
          const basePath = cid === 1 ? 'datasets_box' : 'datasets_pair';
          const classFilter = cid === 1 ? 'class_id=eq.1' : `class_id=eq.${cid}`;
          const url = `/rest/v1/${basePath}?select=id&${classFilter}&scope=${scopeFilter}&horizon_label=eq.H01Y&deleted_at=is.null&jurisdiction=is.null&limit=1`;
          try {
            const rows = await fetchFromSupabase<any[]>({ path: url });
            return { cid, ok: Array.isArray(rows) && rows.length > 0 };
          } catch (e) {
            console.log('[regenerate] coverage check error', cid, e);
            return { cid, ok: false };
          }
        })
      );
      const missing = classChecks.filter(c => !c.ok).map(c => c.cid);
      if (missing.length > 0) {
        const labels: Record<number, string> = {
          1: 'Box Combination', 2: 'Front Pair Straight', 3: 'Back Pair Straight', 4: 'Split Pair Straight', 5: 'Front Pair Box', 6: 'Back Pair Box', 7: 'Split Pair Box', 8: 'Front from Box', 9: 'Back from Box', 10: 'Split from Box', 11: 'Any-Position Box'
        };
        const missLabels = missing.map(cid => labels[cid] ?? `Class ${cid}`);
        return { status: 'missing', message: `Missing H01Y: ${missLabels.join(', ')}`, scope, details: { missingH01Y: missLabels, missingClassIds: missing } };
      }

      let lastSnapshotAt: string | null = null;
      try {
        const snap = await fetchFromSupabase<any[]>({ path: `/rest/v1/v_latest_slate_snapshots?select=updated_at_et&scope=${scopeFilter}&order=updated_at_et.desc&limit=1` });
        if (Array.isArray(snap) && snap.length > 0) lastSnapshotAt = snap[0]?.updated_at_et ?? null;
      } catch (e) {
        console.log('[regenerate] snapshot lookup error', e);
      }

      const sinceCreated = lastSnapshotAt ? `&created_at=gt.${encodeURIComponent(lastSnapshotAt)}` : '';
      let changed = true;
      try {
        const checks = await Promise.all([
          fetchFromSupabase<any[]>({ path: `/rest/v1/datasets_box?select=id&scope=${scopeFilter}${sinceCreated}&limit=1` }),
          fetchFromSupabase<any[]>({ path: `/rest/v1/datasets_pair?select=id&scope=${scopeFilter}${sinceCreated}&limit=1` }),
          fetchFromSupabase<any[]>({ path: `/rest/v1/imports?select=id&scope=${scopeFilter}&type=eq.ledger&status=eq.completed${lastSnapshotAt ? `&created_at=gt.${encodeURIComponent(lastSnapshotAt)}` : ''}&limit=1` }),
        ]);
        const anyNew = checks.some(arr => Array.isArray(arr) && arr.length > 0);
        changed = lastSnapshotAt ? anyNew : true;
      } catch (e) {
        console.log('[regenerate] delta-check warn', e);
        changed = true;
      }
      // Delta-check is advisory only — admin can always force-regenerate.

      const excluded = new Set<string>();
      const excludedComboSets = new Set<string>();
      try {
        // Exclude results from SAME DAY and PREVIOUS DAY only
        // This prevents recently drawn numbers from appearing in new slates
        const todayStr = getTodayET();
        const yesterdayStr = getYesterdayET();
        
        console.log('[regenerate] Fetching same day and previous day results for exclusion:', {
          scope,
          today: todayStr,
          yesterday: yesterdayStr
        });
        
        const winners = await fetchFromSupabase<any[]>({
          path: `/rest/v1/histories?select=result_digits,comboset_sorted,date_et,jurisdiction,session&date_et=gte.${yesterdayStr}&date_et=lte.${todayStr}&limit=500&jurisdiction=not.in.(ME,NH,VT,MS,PR,MD,MS2)`
        });

        if (Array.isArray(winners)) {
          let excludedCount = 0;
          let todayCount = 0;
          let yesterdayCount = 0;

          winners.forEach(w => {
            if (typeof w?.result_digits === 'string' && w.result_digits.length === 3) {
              excluded.add(w.result_digits);
              excludedCount++;
              if (w.date_et === todayStr) todayCount++;
              else if (w.date_et === yesterdayStr) yesterdayCount++;
            }
            // Collect comboSets so BOX hits are also excluded (not just exact straights)
            if (typeof w?.comboset_sorted === 'string' && w.comboset_sorted) {
              excludedComboSets.add(w.comboset_sorted);
            }
          });

          console.log('[regenerate] Excluded same day and previous day results:', {
            totalResults: winners.length,
            excludedCombos: excludedCount,
            excludedComboSets: excludedComboSets.size,
            todayResults: todayCount,
            yesterdayResults: yesterdayCount,
          });
        }
      } catch (e) {
        console.log('[regenerate] winners exclusion warn', e);
      }

      try {
        const snapshot = await computeSlate({
          scope,
          weightsKey: weightsKey as any,
          targetDate: date,
          excludedCombos: excluded,
          excludeComboSets: [...excludedComboSets],
          skipHistoriesExclusion: true,  // caller already populated excluded sets
        });

        try {
          await adminOpsFetch({ path: '/rest/v1/audit_logs', method: 'POST', body: { actor_id: getActorId(), action: force ? 'regenerate_forced' : 'regenerate_slate', target: scope, payload_meta: { hash: snapshot.hash, top: snapshot.top_k_straights_json?.slice(0, 6), snapshotId: snapshot.id, forced: force } } });
        } catch (e) {
          console.log('[regenerate] audit log error', e);
        }

        // Store the snapshot ID for fetch-by-id optimization immediately
        try { await storage.setItem(`lastSnapshotId-${scope}`, snapshot.id); } catch {}

        // Deterministic handshake: bounded polling until snapshot is visible
        const encodedId = encodeURIComponent(snapshot.id);
        let latest: any[] | null = null;
        let attempts = 0;
        const maxAttempts = 8;
        
        console.log('[regenerate] Starting bounded polling for snapshot visibility', { id: snapshot.id, hash: snapshot.hash?.slice(0, 8) });
        
        while (attempts < maxAttempts) {
          attempts++;
          const delay = attempts * 400; // 400ms, 800ms, 1200ms, etc.
          
          if (attempts > 1) {
            console.log(`[regenerate] Polling attempt ${attempts}/${maxAttempts}, waiting ${delay}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
          
          try {
            // Try with snapshot_hash first
            latest = await fetchFromSupabase<any[]>({ path: `/rest/v1/slate_snapshots?select=id,scope,updated_at_et,top_k_straights_json,snapshot_hash&deleted_at=is.null&id=eq.${encodedId}&limit=1` });
          } catch (e) {
            const errorMsg = String(e instanceof Error ? e.message : e);
            if (errorMsg.includes('snapshot_hash') || errorMsg.includes('PGRST204')) {
              console.log('[regenerate] snapshot_hash column not found in PostgREST cache, trying without it');
              // Fallback without snapshot_hash
              try {
                latest = await fetchFromSupabase<any[]>({ path: `/rest/v1/slate_snapshots?select=id,scope,updated_at_et,top_k_straights_json&deleted_at=is.null&id=eq.${encodedId}&limit=1` });
              } catch (fallbackError) {
                console.log(`[regenerate] Attempt ${attempts} failed:`, fallbackError);
                continue;
              }
            } else {
              console.log(`[regenerate] Attempt ${attempts} failed:`, e);
              continue;
            }
          }
          
          const hasK = Array.isArray(latest) && latest[0] && ((Array.isArray(latest[0].top_k_straights_json) ? latest[0].top_k_straights_json.length : 0) > 0);
          
          console.log(`[regenerate] Attempt ${attempts} result:`, {
            found: !!latest?.[0],
            hasK,
            topKLength: Array.isArray(latest?.[0]?.top_k_straights_json) ? latest[0].top_k_straights_json.length : 0,
            hash: latest?.[0]?.snapshot_hash?.slice(0, 8)
          });
          
          if (hasK) {
            console.log(`[regenerate] Snapshot visible on attempt ${attempts}`);
            break;
          }
        }
        
        const hasK = Array.isArray(latest) && latest[0] && ((Array.isArray(latest[0].top_k_straights_json) ? latest[0].top_k_straights_json.length : 0) > 0);
        
        if (!hasK) {
          console.log('[regenerate] Warning: Snapshot not visible after polling, but continuing');
        }

        // Clear all scope storage caches so useSnapshot fetches fresh data
        for (const sc of ['allday', 'midday', 'evening']) {
          try { await storage.removeItem(`snapshot-${sc}`); } catch {}
          try { await storage.removeItem(`lastSnapshotId-${sc}`); } catch {}
        }

        // Invalidate React Query caches after storage is cleared
        queryClient.removeQueries({ queryKey: ['snapshot'] });
        queryClient.invalidateQueries({ queryKey: ['snapshot'] });
        queryClient.invalidateQueries({ queryKey: ['audit_logs'] });
        queryClient.invalidateQueries({ queryKey: ['coverage'] });

        console.log('[regenerate] regen ok', { id: snapshot.id, hash: snapshot.hash?.slice(0,8), visible: hasK, attempts });

        return { status: 'success', message: `Slate regenerated for ${scope} • hash: ${snapshot.hash?.slice(0, 8) ?? '—'}`, scope, hash: snapshot.hash, snapshotId: snapshot.id, details: { lastRun: snapshot.updated_at_et, changes: ['datasets updated'] } };
      } catch (e) {
        const raw = String(e instanceof Error ? e.message : e);
        const msg = /RLS|denied|policy/i.test(raw) ? raw : `Regeneration failed: ${raw}`;
        return { status: 'error', message: msg, scope };
      }
    },
  });

  const refreshHealth = async () => { await healthQuery.refetch(); };
  const importHistory = (data: HistoryImportData) => importHistoryMutation.mutateAsync(data);
  const importLedger = (data: LedgerImportData) => importLedgerMutation.mutateAsync(data);
  const regenerateSlate = async (scope: Scope, weightsKey?: 'balanced', force?: boolean, date?: string): Promise<RegenerateResult> => {
    try {
      return await regenerateMutation.mutateAsync({ scope, weightsKey, force, date });
    } catch (e) {
      // mutateAsync re-throws when mutationFn rejects — convert to a result so
      // the UI always gets a RegenerateResult instead of an unhandled exception.
      const raw = String(e instanceof Error ? e.message : e);
      return { status: 'error', message: `Regeneration failed: ${raw}`, scope };
    }
  };

  const isLoading = useMemo(() => {
    return importHistoryMutation.isPending || importLedgerMutation.isPending || regenerateMutation.isPending;
  }, [importHistoryMutation.isPending, importLedgerMutation.isPending, regenerateMutation.isPending]);

  const softDeleteImport = useCallback(async (id: string) => {
    const nowIso = new Date().toISOString();
    try { await adminOpsFetch({ path: `/rest/v1/datasets_box?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: nowIso } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/datasets_pair?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: nowIso } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/percentile_maps?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: nowIso } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/horizon_blends?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: nowIso } }); } catch {}
    await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${id}`, method: 'PATCH', body: { status: 'deleted', deleted_at: nowIso } });
    try { await adminOpsFetch({ path: `/rest/v1/audit_logs`, method: 'POST', body: { actor_id: getActorId(), action: 'SoftDelete', target: id } }); } catch {}
    queryClient.invalidateQueries({ queryKey: ['imports'] });
    queryClient.invalidateQueries({ queryKey: ['health_metrics'] });
    queryClient.invalidateQueries({ queryKey: ['coverage'] });
    queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
    queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
  }, [queryClient]);

  const undoSoftDeleteImport = useCallback(async (id: string) => {
    try { await adminOpsFetch({ path: `/rest/v1/datasets_box?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: null } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/datasets_pair?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: null } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/percentile_maps?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: null } }); } catch {}
    try { await adminOpsFetch({ path: `/rest/v1/horizon_blends?import_id=eq.${id}`, method: 'PATCH', body: { deleted_at: null } }); } catch {}
    await adminOpsFetch({ path: `/rest/v1/imports?id=eq.${id}`, method: 'PATCH', body: { status: 'completed', deleted_at: null } });
    try { await adminOpsFetch({ path: `/rest/v1/audit_logs`, method: 'POST', body: { actor_id: getActorId(), action: 'UndoSoftDelete', target: id } }); } catch {}
    queryClient.invalidateQueries({ queryKey: ['imports'] });
    queryClient.invalidateQueries({ queryKey: ['health_metrics'] });
    queryClient.invalidateQueries({ queryKey: ['coverage'] });
    queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
    queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
  }, [queryClient]);

  const hardDeleteImport = useCallback(async (id: string, importType?: string): Promise<string> => {
    const del = (path: string) => adminOpsFetch({ path, method: 'DELETE' });

    let msg = '';
    if (importType === 'box_history') {
      await del(`/rest/v1/datasets_box?import_id=eq.${id}`);
      await del(`/rest/v1/percentile_maps?import_id=eq.${id}`);
      await del(`/rest/v1/horizon_blends?import_id=eq.${id}`);
      msg = 'Deleted box dataset rows and associated aggregates.';
    } else if (importType === 'pair_history') {
      await del(`/rest/v1/datasets_pair?import_id=eq.${id}`);
      await del(`/rest/v1/percentile_maps?import_id=eq.${id}`);
      await del(`/rest/v1/horizon_blends?import_id=eq.${id}`);
      msg = 'Deleted pair dataset rows and associated aggregates.';
    } else if (importType === 'ledger') {
      await del(`/rest/v1/histories?import_id=eq.${id}`);
      msg = 'Deleted ledger result entries.';
    } else if (importType === 'daily_input') {
      msg = 'Daily input imports are checklist/audit markers only (BUG-130) — no dataset rows exist to delete. Import record removed.';
    } else {
      await del(`/rest/v1/datasets_box?import_id=eq.${id}`);
      await del(`/rest/v1/datasets_pair?import_id=eq.${id}`);
      await del(`/rest/v1/percentile_maps?import_id=eq.${id}`);
      await del(`/rest/v1/horizon_blends?import_id=eq.${id}`);
      msg = 'Deleted import and all associated dataset rows.';
    }

    await del(`/rest/v1/imports?id=eq.${id}`);
    try { await adminOpsFetch({ path: `/rest/v1/audit_logs`, method: 'POST', body: { actor_id: getActorId(), action: 'HardDelete', target: id } }); } catch {}
    queryClient.invalidateQueries({ queryKey: ['imports'] });
    queryClient.invalidateQueries({ queryKey: ['health_metrics'] });
    queryClient.invalidateQueries({ queryKey: ['coverage'] });
    queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
    queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });
    return msg;
  }, [queryClient]);

  const clearAllImports = useCallback(async (): Promise<string> => {
    const tables = [
      '/rest/v1/datasets_box?id=not.is.null',
      '/rest/v1/datasets_pair?id=not.is.null',
      '/rest/v1/percentile_maps?id=not.is.null',
      '/rest/v1/horizon_blends?id=not.is.null',
      '/rest/v1/histories?id=not.is.null',
      '/rest/v1/slate_snapshots?id=not.is.null',
      '/rest/v1/imports?id=not.is.null',
    ];

    const results = await Promise.allSettled(
      tables.map(path => adminOpsFetch({ path, method: 'DELETE' }))
    );

    const errors = results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map(r => String(r.reason instanceof Error ? r.reason.message : r.reason));

    try {
      await adminOpsFetch({
        path: '/rest/v1/audit_logs',
        method: 'POST',
        body: { actor_id: getActorId(), action: 'ClearAllImports', target: 'all' },
      });
    } catch {}

    queryClient.invalidateQueries({ queryKey: ['imports'] });
    queryClient.invalidateQueries({ queryKey: ['health_metrics'] });
    queryClient.invalidateQueries({ queryKey: ['coverage'] });
    queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    queryClient.invalidateQueries({ queryKey: ['live_ticker'] });
    queryClient.invalidateQueries({ queryKey: ['v_recent_ledger'] });
    queryClient.invalidateQueries({ queryKey: ['daily_intelligence_hits'] });

    if (errors.length > 0) {
      throw new Error(`Partial clear — ${errors.length} table(s) failed:\n${errors.slice(0, 3).join('\n')}`);
    }
    return 'All imports and associated data cleared successfully.';
  }, [queryClient]);

  return useMemo(() => ({
    importHistory,
    importLedger,
    imports: importsQuery.data || [],
    auditLogs: auditQuery.data || [],
    isLoading,
    healthMetrics: healthQuery.data ?? null,
    refreshHealth,
    checkSlateLock,
    regenerateSlate,
    softDeleteImport,
    undoSoftDeleteImport,
    hardDeleteImport,
    clearAllImports,
    lastImportSummary: importHistoryMutation.data ?? importLedgerMutation.data ?? null,
    runHitDetectionAndRefresh,
  }), [
    importHistory,
    importLedger,
    importsQuery.data,
    auditQuery.data,
    isLoading,
    healthQuery.data,
    refreshHealth,
    checkSlateLock,
    regenerateSlate,
    softDeleteImport,
    undoSoftDeleteImport,
    hardDeleteImport,
    clearAllImports,
    importHistoryMutation.data,
    importLedgerMutation.data,
    runHitDetectionAndRefresh,
  ]);
});