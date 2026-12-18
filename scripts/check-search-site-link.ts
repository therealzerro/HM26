/**
 * check-search-site-link.ts — MKT-107 R1c/R1f (Ledger ruling 2026-12-13).
 *
 * The one-way valve: no Meta- or YouTube-bound string in this repo names or
 * links the search site. lintCaption blocks it at run time (rule
 * `no-search-site-link`); this scan blocks it at rest:
 *
 *   - the host spelled anywhere in code or a living operator doc outside /site
 *     and the one mirror (constants/searchSite.ts);
 *   - any read of `app_config.brand_domain` outside /site (R1f).
 *
 * RULE CHANGE 2026-12-15: the same scan now also blocks the member app's addresses
 * (`no-member-app-link`) and the join address until the operator turns it on
 * (`join-link-not-live`); constants/searchSite.ts valveHits() is the one rule.
 *
 * A comment line may mention the host (history and rules have to be writable).
 * NOT scanned: /site (the search site itself), MASTER_AUDIT.md, the handoff,
 * docs/, supabase/migrations/, HITMASTER5-main/.
 *
 * Usage:  npm run check:search-site      Exit 1 on any finding.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { valveHits } from '../constants/searchSite';

export interface SiteLinkFinding { file: string; line: number; rule: string; text: string }

const CODE_RE = /^(app|components|constants|hooks|lib|scripts|engines|supabase\/functions|\.github)\/.*\.(ts|tsx|js|mjs|json|sh|py|yml|yaml)$|^(app\.json|app\.config\.ts)$/;
/** Living operator docs whose text is pasted onto Meta surfaces or read while posting. */
const DOC_FILES = ['REEL_COMMANDS.txt', 'assets/marketing/POSTING_SCHEDULE.txt'];
// lib/sitePublish.ts holds the site's preview address for the operator's Publish button (an admin tool, never a caption).
// supabase/functions/web-lead/index.ts lists the pages allowed to call the sign-up function (a server allow-list, never a caption).
// supabase/functions/_shared/switches.ts lists the three addresses the console's launch checks open (OPS-15 C; a server allow-list, never a caption).
// supabase/functions/lead-unsubscribe/index.ts lists the two addresses the member app's sign-in page asks from (ROSTER-MAIL-1; a server allow-list, never a caption).
const SKIP = new Set([
  'supabase/functions/lead-unsubscribe/index.ts',
  // MAIL-2: a built file (scripts/build-list-mail.ts). It is the list-mail function's code, never Meta- or YouTube-bound; its sources are scanned.
  'supabase/functions/_shared/listMail.gen.js','constants/searchSite.ts', 'scripts/check-search-site-link.ts', 'lib/sitePublish.ts', 'supabase/functions/web-lead/index.ts', 'supabase/functions/_shared/switches.ts']);
/** The join page's own generator: it has its own, stricter lint (join/lint.ts). */
const JOIN_DIR = /^join\//;
const SITE_DIR = /^site\//;
const COMMENT_LINE = /^\s*(\/\/|\*|\/\*|#)/;
const BRAND_DOMAIN_RE = /\bbrand_domain\b/;

export function scanText(file: string, body: string): SiteLinkFinding[] {
  const out: SiteLinkFinding[] = [];
  body.split('\n').forEach((text, i) => {
    if (COMMENT_LINE.test(text)) return;
    const hit = (rule: string) => out.push({ file, line: i + 1, rule, text: text.trim().slice(0, 140) });
    for (const h of valveHits(text, undefined, false)) hit(h.rule);   // at rest the host stays in constants/searchSite.ts only
    if (BRAND_DOMAIN_RE.test(text)) hit('brand-domain-unused');
  });
  return out;
}

export function scanSearchSiteLinks(root = process.cwd()): SiteLinkFinding[] {
  const tracked = execSync('git ls-files', { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString().split('\n').filter(Boolean);
  const out: SiteLinkFinding[] = [];
  for (const file of tracked) {
    if (SKIP.has(file) || SITE_DIR.test(file) || JOIN_DIR.test(file)) continue;
    if (!CODE_RE.test(file) && !DOC_FILES.includes(file)) continue;
    if (!existsSync(`${root}/${file}`)) continue;
    out.push(...scanText(file, readFileSync(`${root}/${file}`, 'utf8')));
  }
  return out;
}

if (require.main === module) {
  const findings = scanSearchSiteLinks();
  if (findings.length) {
    console.error(`check:search-site FAIL — ${findings.length} finding(s). No Meta or YouTube string may name the search site or the member app (MKT-107 R1; rule of 2026-12-15).`);
    for (const f of findings) console.error(`  ${f.file}:${f.line}  [${f.rule}]  ${f.text}`);
    process.exit(1);
  }
  console.log('check:search-site OK — the search site is named only in /site and constants/searchSite.ts');
}
