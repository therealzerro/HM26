/**
 * check-pro-offer.ts — MKT-95 (Ledger order 2026-12-12).
 *
 * The Pro price and the Pro sign-up link live in app_config and are mirrored
 * ONCE in constants/proOffer.ts. This check keeps it that way:
 *
 *   static (default, part of `npm run lint` and reel:check)
 *     no retired price, no stale Pro link, and — in code — no hard-coded
 *     current price or sign-up URL anywhere but the mirror.
 *   --live (reel:check, build-endcard)
 *     the mirror equals the app_config rows.
 *
 * Usage:  npm run check:pro-offer [-- --live]
 * Exit 1 on any finding.
 *
 * NOT scanned (history stays true): MASTER_AUDIT.md, the handoff changelog,
 * docs/, supabase/migrations/, HITMASTER5-main/, dated briefs. The two
 * ALLOW entries are payout ACCOUNTING for renewals already billed, not offer
 * copy — see the reasons on each.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import {
  RETIRED_PRICE_RES, STALE_PRO_LINK_RES, FB_SIGNUP_URL_RE, PRO_ANNUAL_USD, PRO_PRICE_USD, PRO_OFFER_CONFIG,
} from '../constants/proOffer';

export interface OfferFinding { file: string; line: number; rule: string; text: string }

const MIRROR = 'constants/proOffer.ts';
/** Code: retired values AND hard-coded current values are both findings. */
const CODE_RE = /^(app|components|constants|hooks|lib|scripts|engines|__tests__|supabase\/functions)\/.*\.(ts|tsx|js|mjs|json|sh|py)$|^(app\.json|app\.config\.ts|package\.json)$/;
/** Living operator docs: retired values and stale links only (prose may state the price). */
const DOC_FILES = [
  'CLAUDE.md', 'REEL_COMMANDS.txt', 'assets/HitMaster_Brand_Rehab_Skill_Brief_v2.md',
  'assets/HitMaster_Master_Marketing_Brand_Reference.md', 'assets/marketing/POSTING_SCHEDULE.txt',
];
const ALLOW: Record<string, string> = {
  'supabase/functions/_shared/proPrice.ts': 'accounting: what a new member paid on the day they joined, for the console\'s revenue card; a test holds its last step equal to the mirror',
  'lib/earningsParser.ts': 'comment documents the per-renewal amounts found in past Meta earnings exports',
  // MAIL-2: a built file, not a source. scripts/build-list-mail.ts bundles lib/listMail.ts into it, the price mirror included; a test holds it equal to its sources to the byte.
  'supabase/functions/_shared/listMail.gen.js': 'built bundle of lib/listMail.ts; holds the mirror by copy',
};
/** F1 (order §F): these show the APP-STORE product (trial / monthly / yearly), a different product
 *  from the Facebook Pro subscription. Report-only — never edited by a Pro price change. */
const STORE_PRODUCT_FILES = ['app/paywall.tsx', 'app/(tabs)/account.tsx', 'app/(tabs)/explore.tsx', 'app/(tabs)/index.tsx'];
/** A line may carry this marker to record a dated, historical statement in a living doc. */
const HISTORY_MARK = /\(history\)|<!-- history -->/i;

const CURRENT_PRICE_RE = new RegExp(`\\$\\s?(?:${String(PRO_PRICE_USD).replace('.', '\\.')}|${String(PRO_ANNUAL_USD).replace('.', '\\.')})(?!\\d)`);

export function scanProOffer(root = process.cwd()): OfferFinding[] {
  const tracked = execSync('git ls-files', { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString().split('\n').filter(Boolean);
  const out: OfferFinding[] = [];
  for (const file of tracked) {
    if (file === MIRROR || file === 'scripts/check-pro-offer.ts' || ALLOW[file]) continue;
    const isCode = CODE_RE.test(file);
    if (!isCode && !DOC_FILES.includes(file)) continue;
    if (!existsSync(`${root}/${file}`)) continue;
    const lines = readFileSync(`${root}/${file}`, 'utf8').split('\n');
    lines.forEach((text, i) => {
      if (HISTORY_MARK.test(text)) return;
      const hit = (rule: string) => out.push({ file, line: i + 1, rule, text: text.trim().slice(0, 140) });
      if (RETIRED_PRICE_RES.some(re => re.test(text))) hit('no-old-price');
      if (STALE_PRO_LINK_RES.some(re => re.test(text))) hit('no-stale-pro-link');
      if (isCode) {
        if (CURRENT_PRICE_RE.test(text) && !STORE_PRODUCT_FILES.includes(file)) hit('hard-coded-price');
        if ((text.match(FB_SIGNUP_URL_RE) ?? []).length) hit('hard-coded-pro-link');
      }
    });
  }
  return out;
}

export interface LiveResult { ok: boolean; reachable: boolean; diffs: string[] }

/** Mirror vs app_config. `reachable:false` = could not read (callers decide; never a silent pass). */
export async function checkLive(): Promise<LiveResult> {
  const env = (k: string) => process.env[k] ?? (() => {
    for (const f of ['.env.backtest', '.env']) {
      if (!existsSync(f)) continue;
      const m = new RegExp(`^${k}=(.*)$`, 'm').exec(readFileSync(f, 'utf8'));
      if (m) return m[1].trim().replace(/^["']|["']$/g, '');
    }
    return '';
  })();
  const url = env('SUPABASE_URL') || env('EXPO_PUBLIC_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY') || env('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  if (!url || !key) return { ok: false, reachable: false, diffs: ['no Supabase URL/key in the environment'] };
  try {
    const keys = Object.keys(PRO_OFFER_CONFIG);
    const r = await fetch(`${url}/rest/v1/app_config?key=in.(${keys.join(',')})&select=key,value`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return { ok: false, reachable: false, diffs: [`app_config read → HTTP ${r.status}`] };
    const rows = (await r.json()) as { key: string; value: unknown }[];
    const diffs: string[] = [];
    for (const k of keys) {
      const row = rows.find(x => x.key === k);
      const v = row ? String(row.value ?? '').replace(/^"|"$/g, '').trim() : null;
      if (v === null) diffs.push(`${k}: row missing (mirror "${PRO_OFFER_CONFIG[k]}")`);
      else if (v !== PRO_OFFER_CONFIG[k]) diffs.push(`${k}: app_config "${v}" ≠ mirror "${PRO_OFFER_CONFIG[k]}"`);
    }
    return { ok: diffs.length === 0, reachable: true, diffs };
  } catch (e) {
    return { ok: false, reachable: false, diffs: [String(e).slice(0, 160)] };
  }
}

if (require.main === module) {
  (async () => {
    const findings = scanProOffer();
    for (const f of findings) console.log(`⛔ ${f.file}:${f.line} — ${f.rule} — ${f.text}`);
    let bad = findings.length;
    if (!findings.length) console.log('✅ pro-offer static scan — no retired price, no stale Pro link, no hard-coded price or sign-up link outside constants/proOffer.ts');
    if (process.argv.includes('--live')) {
      const live = await checkLive();
      if (live.ok) console.log(`✅ pro-offer live — app_config matches the mirror (${Object.keys(PRO_OFFER_CONFIG).join(', ')})`);
      else { bad++; for (const d of live.diffs) console.log(`⛔ pro-offer live — ${live.reachable ? '' : 'UNREADABLE: '}${d}`); }
    }
    process.exit(bad ? 1 : 0);
  })();
}
