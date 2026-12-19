/**
 * CONSOLE-REELS-1 part B (Ledger 12/18 11:12 AM): what the reel run on GitHub may ask of the database and the file store. Nothing else.
 * The repo is public, so the run holds no service key. It holds REEL_RUN_KEY, which opens only the requests below, and only while a run
 * the operator started in the console is open. The scripts ask for the same addresses as on the operator's own machine.
 * Pure, so the tests read the real rule.
 */
/** The lanes of scripts/run-daily-reels.sh and the kinds each one makes. REEL-MIDDAY-1: `verify_midday` is a run of its own. */
export const LANE_KINDS: Readonly<Record<string, readonly string[]>> = { verify: ['verify', 'verify_public'], allday: ['allday_pro', 'allday_free', 'allday_public'], midday: ['midday_pro', 'midday_free'], evening: ['evening_pro', 'evening_free'], record: ['record_public'], verify_midday: ['verify_midday'] };
/** Is the run's own key long enough to be one? The gate opens for nothing shorter; the console says so before a run is started. */
export const runKeyOk = (key: string | undefined): boolean => (key ?? '').length >= 32;
export const REEL_KINDS = ['verify', 'verify_public', 'allday_pro', 'allday_free', 'allday_public', 'midday_pro', 'midday_free', 'evening_pro', 'evening_free', 'record_public', 'verify_midday'] as const;
export const REEL_BUCKET = 'marketing-reels';
/** Read whole: boards, drawn numbers and the reel rows. No member, lead or subscriber table is here. */
const READ_TABLES = new Set(['histories', 'slate_snapshots', 'adaptive_tracking', 'marketing_reels']);
const READ_FUNCTIONS = new Set(['board_after_draw', 'pro_week_window']);
const CONFIG_READ = 'in.(social_free_group_url,social_pro_url,pro_price_display)';
const ROW_FIELDS = new Set(['reel_date', 'kind', 'video_path', 'video_1x1_path', 'sheet_path', 'duration_s', 'caption', 'caption_pro', 'caption_meta', 'status', 'posted_at', 'target_name', 'updated_at']);
const KIND = REEL_KINDS.join('|');
const REEL_FILE = new RegExp(`^(${KIND})/(\\d{8})/[A-Za-z0-9_]+\\.(mp4|png)$`);
const PDF_FILE = /^captions\/(\d{8})\.pdf$/;
/** The two framed briefs of today, in their own PRIVATE store: the Pro one shows all three boards. */
export const BRIEF_BUCKET = 'operator-briefs';
const BRIEF_FILE = /^(\d{8})\/(pro|free)\.png$/;

export type GateAnswer =
  | { go: 'pass' }                                                  // the same request, with the function's own key
  | { go: 'row'; kind: string; date: string }                       // a reel row: pass unless that reel is already posted
  | { go: 'sign'; path: string; kind: string | null; date: string; bucket: string; keep: boolean } // a one-file upload address
  | { go: 'no'; why: string };

const no = (why: string): GateAnswer => ({ go: 'no', why });
const iso = (stamp: string) => `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6)}`;
const dayBefore = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);

/** `path` starts after the function's own name. `today` is the Eastern day, YYYY-MM-DD. `lanes` = what the open run was started for, as the database stored it. */
export function gateRule(method: string, path: string, query: URLSearchParams, body: unknown, today: string, lanes: readonly string[]): GateAnswer {
  if (path.includes('..') || path.includes('//') || path.includes('%')) return no('path');
  const live = (d: string) => d === today || d === dayBefore(today);
  // A run makes the kinds of its own lanes and no other. The same-day run makes one reel, of today, and puts nothing away.
  const sameday = lanes.includes('verify_midday'), may = (kind: string, date: string) => lanes.some(l => LANE_KINDS[l]?.includes(kind)) && (kind !== 'verify_midday' || date === today);
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;
  const rest = /^\/rest\/v1\/([a-z_0-9]+)$/.exec(path)?.[1], fn = /^\/rest\/v1\/rpc\/([a-z_0-9]+)$/.exec(path)?.[1];

  if (fn) return READ_FUNCTIONS.has(fn) && (method === 'GET' || method === 'POST') ? { go: 'pass' } : no('function');
  if (rest && method === 'GET') {
    // A select may not walk from an open table into another one: "select=id,members(email)".
    if (READ_TABLES.has(rest)) return /[()]/.test(query.get('select') ?? '') ? no('select') : { go: 'pass' };
    if (rest === 'app_config') return query.get('key') === CONFIG_READ && query.getAll('key').length === 1 && !query.has('or') ? { go: 'pass' } : no('setting');
    return no('table');
  }
  if (sameday && (method === 'PATCH' || method === 'DELETE' || (rest === 'app_config' && method === 'POST'))) return no('lane');
  if (rest === 'app_config' && method === 'POST') return b?.key === 'reel_last_run_summary' && Object.keys(b).sort().join() === 'key,value' ? { go: 'pass' } : no('setting');
  if (rest === 'marketing_reels' && method === 'POST') {
    if (!b || Object.keys(b).some(k => !ROW_FIELDS.has(k))) return no('row');
    const kind = String(b.kind), date = String(b.reel_date);
    if (!(REEL_KINDS as readonly string[]).includes(kind) || !live(date) || b.status !== 'ready' || b.posted_at !== null) return no('row');
    if (!may(kind, date)) return no('lane');
    for (const p of [b.video_path, b.video_1x1_path, b.sheet_path]) if (p !== null && !(typeof p === 'string' && REEL_FILE.exec(p)?.[1] === kind)) return no('row');
    return { go: 'row', kind, date };
  }
  // A newer day's reel puts the older one away: the row is kept, its file goes. Only that change, only on named rows.
  if (rest === 'marketing_reels' && method === 'PATCH') {
    if (!/^in\.\(("[0-9a-f-]{36}",?)+\)$/.test(query.get('id') ?? '') || [...query.keys()].join() !== 'id') return no('rows');
    return b && b.status === 'archived' && Object.keys(b).every(k => k === 'status' || k === 'updated_at') ? { go: 'pass' } : no('change');
  }
  if (path === `/storage/v1/object/list/${REEL_BUCKET}` && method === 'POST') return b?.prefix === 'captions/' ? { go: 'pass' } : no('list');
  if (path === `/storage/v1/object/${REEL_BUCKET}` && method === 'DELETE') {
    const old = (p: unknown) => { const m = typeof p === 'string' ? REEL_FILE.exec(p)?.[2] ?? PDF_FILE.exec(p)?.[1] : undefined; return !!m && iso(m) < today; };
    return Array.isArray(b?.prefixes) && b.prefixes.length > 0 && b.prefixes.length <= 300 && b.prefixes.every(old) ? { go: 'pass' } : no('delete');
  }
  if (path === '/sign' && method === 'POST') {
    const p = String(b?.path ?? ''), reel = REEL_FILE.exec(p), pdf = PDF_FILE.exec(p), brief = BRIEF_FILE.exec(p);
    if (reel && !may(reel[1], iso(reel[2])) || brief && sameday) return no('lane');
    if (reel && live(iso(reel[2]))) return { go: 'sign', path: p, kind: reel[1], date: iso(reel[2]), bucket: REEL_BUCKET, keep: false };
    if (pdf && iso(pdf[1]) === today) return { go: 'sign', path: p, kind: null, date: today, bucket: REEL_BUCKET, keep: false };
    if (brief && iso(brief[1]) === today) return { go: 'sign', path: p, kind: null, date: today, bucket: BRIEF_BUCKET, keep: b?.keep === true };
    return no('file');
  }
  return no('request');
}

/** What the runner says it built, from its own lines: kind|built|, kind|skipped|why, kind|failed|why. */
export function readOutcomes(text: string): { kind: string; status: string; why: string }[] {
  return text.split('\n').flatMap(l => { const [kind, status, ...why] = l.trim().split('|');
    return (REEL_KINDS as readonly string[]).includes(kind) && /^(built|skipped|failed)$/.test(status ?? '') ? [{ kind, status, why: why.join('|').slice(0, 200) }] : []; }).slice(0, 20);
}
export const RUN_STAGES = ['setup', 'data', 'server', 'assemble', 'log', 'done'] as const;
