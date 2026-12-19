/**
 * OPS-13 — builds the operator console into console/dist: one page, one script, one _headers file.
 *   npm run console:build -- --sample    sample data, no server address compiled in
 *   npm run console:build                the live door (needs EXPO_PUBLIC_SUPABASE_URL and the public key in the environment)
 * It publishes nothing. The build stops if the script holds a member-screen marker, a service key name, or (in a
 * live build) any sample account.
 */
import { createHash } from 'crypto';
import { buildSync } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { assertBotSiteKey } from '../site/config';

const sample = process.argv.includes('--sample');
const out = join(__dirname, 'dist');
const url = sample ? '' : process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = sample ? '' : process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
// The sign-in service refuses a request without a bot-check token, and the page cannot tell why: no key, no build.
const bot = sample ? '' : process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';
if (!sample && !bot) { console.error('console build stopped: the sign-in bot-check key (EXPO_PUBLIC_TURNSTILE_SITE_KEY) is not in the environment'); process.exit(1); }
if (!sample) assertBotSiteKey('EXPO_PUBLIC_TURNSTILE_SITE_KEY', bot);
if (!sample && (!url || !key)) { console.error('console build stopped: the project address and public key are not in the environment'); process.exit(1); }

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
buildSync({ entryPoints: [join(__dirname, 'app.ts')], bundle: true, minify: true, loader: { '.webp': 'dataurl' }, format: 'iife', target: 'es2020', outfile: join(out, 'console.js'),
  define: { __SAMPLE__: String(sample), __SUPABASE_URL__: JSON.stringify(url), __SUPABASE_ANON_KEY__: JSON.stringify(key), 'process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(bot) } });

const js = readFileSync(join(out, 'console.js'), 'utf8');
const banned = ['Number Book', 'Pattern Explorer', 'Budget Planner', 'service_role', 'SERVICE_ROLE', 'admin_ops_key', 'googletagmanager', 'google-analytics', ...(sample ? [] : ['@example.com', 'SAMPLE00'])];
const hit = banned.filter(b => js.includes(b));
if (hit.length) { console.error('console build stopped: the script holds ' + hit.join(', ')); process.exit(1); }

// Each file's address carries its own fingerprint, so a new page can never run with an older style sheet or script (Ledger 12/18 1:45 AM).
const css = readFileSync(join(__dirname, 'console.css'), 'utf8');
const v = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);
writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Operator console</title>
<link rel="stylesheet" href="console.css?v=${v(css)}"></head><body><div id="app"></div><script src="console.js?v=${v(js)}"></script></body></html>
`);
writeFileSync(join(out, 'console.css'), css);
const check = sample ? '' : ' https://challenges.cloudflare.com';
const connect = sample ? "'none'" : new URL(url).origin;
writeFileSync(join(out, '_headers'), `/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Cache-Control: no-store
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'none'; script-src 'self'${check}; ${sample ? '' : 'frame-src https://challenges.cloudflare.com; '}style-src 'self'; img-src data:${sample ? '' : ' ' + connect}; media-src ${sample ? 'data:' : connect}; connect-src ${connect}; form-action 'none'; frame-ancestors 'none'; base-uri 'none'
`);
writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`✓ console build (${sample ? 'SAMPLE' : 'live door'}) in ${out}: script ${(js.length / 1024).toFixed(1)} KB`);
