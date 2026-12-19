/**
 * MKT-109 — builds the join host into join/dist. `npm run join:build` (noindex) · `--index` only on the operator's launch word.
 * Nothing is written unless every file passes join/lint.ts. This script publishes nothing.
 */
import fs from 'fs';
import path from 'path';
import { JOIN } from './config';
import { assertBotSiteKey } from '../site/config';
import { lintCode, lintPage, lintWords, type JoinFinding } from './lint';
import { joinPage, loginPage, privacyPage, pro7Page } from './render';
import { outlinesJson } from '../lib/stateOutline';
import { readProWeekFromDatabase } from '../site/data';

export interface JoinBuild { files: Record<string, string>; assets: Record<string, string>; findings: JoinFinding[]; bytes: number; loginBytes: number }

export function buildJoin(o: { index?: boolean; proWeek?: boolean; analytics?: boolean } = {}): JoinBuild {
  assertBotSiteKey('JOIN_TURNSTILE_SITE_KEY', JOIN.siteKey);
  assertBotSiteKey('JOIN_LOGIN_TURNSTILE_SITE_KEY', JOIN.loginSiteKey);
  const index = !!o.index, ga = o.analytics === true;
  const files: Record<string, string> = { 'index.html': joinPage(index, o.proWeek === true, ga), 'login/index.html': loginPage(index, o.proWeek === true, ga), 'pro7/index.html': pro7Page(index, ga), 'privacy/index.html': privacyPage(ga) };
  files['zk30-states.json'] = outlinesJson();   // RECORD-2 Part 5: the outline behind the ZK30 tiles
  files['robots.txt'] = index ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n';
  if (index && JOIN.origin) files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${JOIN.origin}/</loc></url><url><loc>${JOIN.origin}/login/</loc></url></urlset>\n`;
  // The browser is told the same thing the lint checks: our own files, the bot check, and nothing else.
  // GA-1: Google's file and its counters join the list only while the operator's switch is on.
  const gs = ga ? ' https://www.googletagmanager.com' : '', gc = ga ? `${gs} https://*.google-analytics.com https://*.analytics.google.com` : '';
  const csp = "default-src 'none'; script-src 'unsafe-inline' https://challenges.cloudflare.com" + gs + "; style-src 'unsafe-inline'; img-src 'self'" + gc + "; connect-src 'self' " + new URL(JOIN.proof).origin + gc + "; frame-src https://challenges.cloudflare.com; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
  files['_headers'] = `/*\n  Content-Security-Policy: ${csp}\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n${index ? '' : '  X-Robots-Tag: noindex\n'}\nhttps://:project.pages.dev/*\n  X-Robots-Tag: noindex\n\nhttps://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex\n`;
  const assets: Record<string, string> = {};
  for (const a of ['anchor.jpg', 'og.png', 'og-login.png', 'og-pro7.png']) { const p = path.join(__dirname, 'assets', a); if (fs.existsSync(p)) assets[a] = p; }

  const findings: JoinFinding[] = [];
  for (const [f, body] of Object.entries(files)) {
    if (f.endsWith('.html')) findings.push(...lintPage(f, body, { index }));
    else { findings.push(...lintCode(f, body.replace(/^\s*Content-Security-Policy:.*$/m, '').replace(/^https:\/\/:(version\.:)?project\.pages\.dev\/\*$/gm, ''))); if (f !== '_headers') findings.push(...lintWords(f, body)); }
  }
  for (const a of ['og.png', 'og-login.png', 'og-pro7.png']) if (!assets[a]) findings.push({ file: a, rule: 'og-image-missing', term: 'run npm run join:og' });
  return { files, assets, findings, bytes: Buffer.byteLength(files['index.html']), loginBytes: Buffer.byteLength(files['login/index.html']) };
}

if (require.main === module) {
  // PRO-WEEK-1: the offer window, read with the site's read-only login (SITE_DB_URL); none or any error = closed.
  const r = buildJoin({ index: process.argv.includes('--index'), proWeek: readProWeekFromDatabase().open, analytics: process.env.ANALYTICS_LIVE === '1' });
  const out = path.join(__dirname, 'dist');
  if (r.findings.length) {
    console.error(`JOIN BUILD: lint FAILED (${r.findings.length})`);
    for (const f of r.findings) console.error(`  BLOCKED ${f.file} [${f.rule}] ${f.term}`);
    console.error('Nothing was written.');
    process.exit(1);
  }
  fs.rmSync(out, { recursive: true, force: true });
  for (const [f, body] of Object.entries(r.files)) { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); }
  for (const [f, src] of Object.entries(r.assets)) fs.copyFileSync(src, path.join(out, f));
  console.log(`JOIN BUILD: ${Object.keys(r.files).length} files + ${Object.keys(r.assets).length} assets to ${out}; page ${r.bytes} bytes, log-in page ${r.loginBytes} bytes (limit ${JOIN.budgetBytes} each); ${process.argv.includes('--index') ? 'INDEXABLE' : 'noindex'}; bot-check key ${JOIN.siteKey ? 'set' : 'NOT set (form answers "Something went wrong")'}; log-in key ${JOIN.loginSiteKey ? 'set' : 'NOT set'}; lint clean`);
}
