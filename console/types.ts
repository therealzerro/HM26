/** OPS-13 — the shapes the console-pro function answers with (see supabase/migrations/2026_12_15_ops13_console_pro.sql). */
export interface Claim { id: string; created_at: string; email: string; account: string }
export interface ActiveRow { id: string; email: string; account: string; source: string; starts_at: string; expires_at: string | null; linked: boolean; note: string | null }
export interface Overview { claims: Claim[]; active: ActiveRow[]; by_source: Record<string, number>; left_out: number }
export interface HistoryRow { id: string; source: string; status: string; starts_at: string; expires_at: string | null; created_at: string; created_by: string; note: string | null }
export type History = { found: false } | { found: true; account: string; email: string; internal: boolean; pro_now: boolean; rows: HistoryRow[] };

/** One door to the server. The live one calls console-pro; the sample one is in console/sample.ts. */
export interface ConsoleApi {
  whoami(): Promise<{ operator: boolean; account: string }>;
  overview(): Promise<Overview>;
  history(q: string): Promise<History>;
  decide(claim: string, approve: boolean, reason: string): Promise<unknown>;
  grant(account: string, days: number, reason: string): Promise<unknown>;
  end(entitlement: string, reason: string): Promise<unknown>;
}
/** A refusal the operator may read as written ("A reason is required."). */
export class Refused extends Error { constructor(message: string, readonly status: number) { super(message); } }
