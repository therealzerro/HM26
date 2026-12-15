/**
 * Page templates — Ledger design + copy v2 (docs/mkt107_design_copy_v2.md).
 *
 * THE COPY IN THIS FILE IS LEDGER'S, VERBATIM. If a line fails the site lint it
 * is reported to Ledger, never reworded here.
 *
 * One component carries the design: the digit cell. A signal is three cells;
 * grading is a mark on those cells plus its label (never color alone).
 *
 * Every page reads and every link works with scripts off. The one inline
 * script only shows/hides the sticky bar and plays the one grading motion.
 */
import { MEMBER_HELP_EMAIL } from '../constants/searchSite';
import { CONSENT_TEXT, CONSENT_VERSION, LIST_MAIL_LIVE, type SourcePage } from '../supabase/functions/_shared/webLead';
import { LEAD_COPY_NEXT } from '../constants/leadCopyNext';
import { FIRST_DRAW_ET, SITE, withUtm, type PageType, type Scope } from './config';
import { VERBATIM } from './lint';
import { STREAMS, streamByCode, streamLabel, type Stream } from './streams';
import type { BoardRow, MatchRow, ResultRow, SiteData } from './data';
import { maxFor } from '../lib/resultGuard';
import { STATS_CSS, MIN_DRAWS, NOT_ENOUGH, count, digitsTable } from './stats';

export interface Page { path: string; html: string; type: PageType; index: boolean; sample?: boolean }
export interface Ctx {
  data: SiteData; today: string; publishedClock: string; noindex: boolean; analyticsToken?: string;
  /** A Pro Brief whose three boards have ALL passed public release, copied into the site. */
  proBrief?: { date: string; src: string };
  /** True once today's All-Day release time (8:45 AM ET) has passed. */
  alldayDue?: boolean;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fmtDate = (d: string) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const fmtShortY = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const fmtDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

// ── Shared copy (Part 3.1) ──────────────────────────────────────────────────
const COPY = {
  button: 'Join the free group on Facebook',
  note: 'Free. The board is posted there every morning.',
  straight: 'STRAIGHT MATCH', straightExplain: 'Same three digits, same order.',
  box: 'BOX MATCH', boxExplain: 'Same three digits, any order.',
  release: '8:45 AM',
} as const;

// ── Styles (Part 1) ─────────────────────────────────────────────────────────
const CSS = `
@font-face{font-family:"Atkinson Hyperlegible";src:url(/fonts/atkinson-400.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Atkinson Hyperlegible";src:url(/fonts/atkinson-700.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:"Archivo Digits";src:url(/fonts/archivo-expanded-700-digits.woff2) format("woff2");font-weight:700;font-display:swap;unicode-range:U+30-39}
:root{--night:#1E1B4B;--deep:#0A0A0F;--paper:#F7F6FC;--ink:#15132E;--gold:#FBBF24;--cyan:#06B6D4;--cyanp:#0E7490;--violet:#A855F7;--link:#6D28D9;--rule:rgba(21,19,46,.1);--small:rgba(21,19,46,.8)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:400 18px/28px "Atkinson Hyperlegible",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-variant-numeric:tabular-nums}
a{color:var(--link)}a:focus-visible,button:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.night a:focus-visible,.top a:focus-visible,.sticky a:focus-visible{outline-color:var(--gold)}
.top{background:var(--night);height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 16px}
.top a{color:var(--paper);text-decoration:none;font-weight:700;display:flex;align-items:center;gap:10px;min-height:48px}
.top img{width:40px;height:40px;border-radius:50%;display:block}.top .t{font-weight:400;text-decoration:underline;padding:0 8px}
.night{background:linear-gradient(var(--night) 70%,var(--deep));color:var(--paper);padding:24px 16px 48px;text-align:left}
.wrap{max-width:680px;margin:0 auto}.wide{max-width:880px;margin:0 auto}
main.paper{padding:8px 16px 48px}
h1{font-size:34px;line-height:38px;font-weight:700;letter-spacing:-.01em;margin:16px 0}
h2{font-size:26px;line-height:32px;margin:48px 0 12px}h3{font-size:20px;line-height:26px;margin:24px 0 8px}
p{margin:0 0 16px}.small{font-size:16px;line-height:24px;color:var(--small)}.night .small{color:var(--paper)}
.sub{font-size:20px;line-height:26px;margin:-8px 0 16px}
.board{display:grid;grid-template-columns:repeat(2,max-content);justify-content:center;gap:24px 14px;margin:24px auto 16px}
.pick{display:flex;flex-direction:column;align-items:center;gap:6px}
.sig{display:inline-flex;gap:6px;position:relative;border-radius:14px}
.sig b{width:40px;height:48px;border-radius:10px;background:#fff;border:1.5px solid rgba(21,19,46,.12);color:var(--ink);display:flex;align-items:center;justify-content:center;font:700 26px/1 "Archivo Digits","Atkinson Hyperlegible",system-ui,sans-serif}
.hero .sig b{width:44px;height:60px;font-size:34px}
.s-straight b{background:var(--gold);border-color:var(--gold)}
.s-straight::after{content:"";position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;background:var(--ink) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M10 2 5 10h3l-1 6 6-8h-3z' fill='%23FBBF24'/%3E%3C/svg%3E") center/18px no-repeat}
.s-box{outline:3px solid var(--cyanp);outline-offset:3px}.night .s-box{outline-color:var(--cyan)}
.s-miss b{opacity:.38}
.lab{font-size:16px;line-height:20px;font-weight:700;min-height:20px;letter-spacing:.02em}
.stamp{margin:24px auto 24px;max-width:340px;text-align:center}.stamp::before{content:"";display:block;width:96px;height:2px;background:var(--violet);margin:0 auto 12px}
.center{text-align:center}
.btn{display:flex;align-items:center;justify-content:center;min-height:56px;padding:8px 20px;border-radius:14px;background:var(--gold);color:var(--ink);font-weight:700;text-decoration:none;text-align:center;width:100%;max-width:440px;margin:0 auto}
.btn.pro{background:var(--paper);border:2px solid var(--ink)}
.note{text-align:center;margin:10px 0 0}
.first h1{font-size:24px;line-height:28px;margin:0 0 8px}.first .sub{font-size:15px;line-height:21px;margin:0 0 4px}.first .notice{margin:10px 0 0;font-weight:700}.first h2{font-size:18px;line-height:22px;margin:10px 0 0;text-align:center}
.board.b3{grid-template-columns:repeat(3,max-content);gap:10px 14px;margin:12px auto 4px}.b3 .sig{gap:4px}.hero.b3 .sig b{width:30px;height:38px;font-size:22px;border-radius:8px}.b3 .pick{gap:3px}.b3 .lab{font-size:11px;line-height:14px;min-height:14px;letter-spacing:0}
.first .stamp{margin:8px auto 12px;font-size:15px;line-height:21px;max-width:none}.first .stamp::before{margin-bottom:8px}.first .btn{min-height:52px}.first .note{margin-top:8px}
.proof{display:block;text-align:center;margin:14px 0 0;color:var(--paper);font-weight:700;font-size:16px;line-height:22px}.night{padding-top:16px}
.brief{margin:16px 0 0}.brief img{display:block;width:100%;height:auto;border-radius:14px}.brief figcaption{margin-top:8px}.doors{margin-bottom:28px}.doors .btn{margin-top:12px}.btn.door{background:var(--paper);border:2px solid var(--ink)}.btn.soon{flex-direction:column;opacity:.6;cursor:default;border-style:dashed}.btn.soon small{font-weight:400;font-size:14px;line-height:18px}
.notice{border:2px solid var(--paper);border-radius:16px;padding:12px 16px;margin:0 0 8px}
.lead{border:2px solid var(--ink);border-radius:16px;padding:20px 16px;margin:24px 0}.lead h2,.lead h3{font-size:20px;line-height:26px;margin:0 0 12px}.leadf{display:none}.js .leadf{display:block}.leadf[hidden],.js .leadf[hidden]{display:none}.leadf label{display:block;font-weight:700;margin:0 0 6px}.leadf input{display:block;width:100%;box-sizing:border-box;min-height:52px;padding:8px 14px;border:2px solid var(--ink);border-radius:12px;font:inherit;color:var(--ink);background:#fff;margin:0 0 12px}.leadf [data-ts]:not(:empty){margin:0 0 12px}.leadf button{width:100%;border:0;cursor:pointer;font:inherit;font-weight:700}.leadf button[disabled]{opacity:.6}.lead-msg{font-weight:700;margin:12px 0 0}.lead-done{font-weight:700;margin:12px 0 0}.night .lead{border-color:var(--paper);margin:16px 0 0}.night .lead-msg,.night .lead-done,.night .leadf label{color:var(--paper)}
.card{border:2px solid var(--ink);border-radius:16px;padding:24px;margin:32px 0}.card p:first-child{margin-bottom:16px}
.strip{display:flex;flex-wrap:wrap;gap:8px 14px;margin:12px 0 16px}.day{display:inline-flex;gap:3px}
.tile{width:14px;height:22px;border-radius:4px;background:var(--ink);opacity:.2}.tile.m{opacity:1;background:var(--ink)}.tile.st{opacity:1;background:var(--gold);border:1.5px solid var(--ink)}
.rec{overflow-x:auto;margin:16px -16px;padding:0 16px;-webkit-mask-image:linear-gradient(90deg,#000 92%,transparent);mask-image:linear-gradient(90deg,#000 92%,transparent)}
.rec table{min-width:760px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:12px 8px 12px 0;border-bottom:1px solid var(--rule);vertical-align:middle}th{font-weight:700}
.rec td,.rec th{white-space:nowrap}.rec td .sig{margin:4px}.rec .sig{gap:3px}.rec .sig b{width:26px;height:34px;font-size:18px;border-radius:7px}.rec td .pick{display:inline-flex;margin-right:10px;vertical-align:top}.rec .lab{font-size:11px;line-height:14px;min-height:14px}
td .sig{margin:6px 14px 6px 4px}ol.steps{padding-left:24px}ol.steps li{margin:0 0 8px}ul.list{padding-left:22px}ul.list li{margin:0 0 8px}
${STATS_CSS}
.rec .late{white-space:normal;margin:4px 0 0;max-width:340px}
.tcard{margin:24px 0;padding:20px 16px}.tcard .board.b3{gap:10px 8px}.tcard h2{font-size:20px;line-height:26px;margin:0 0 12px}.tcard .notice{border-color:var(--ink);font-weight:700}.tcard .board{margin:0 0 8px}.tcard .stamp{margin:8px 0 12px}.soon-t{font-size:13px;border:1px solid currentColor;border-radius:8px;padding:1px 6px;white-space:nowrap}
.jump{display:flex;gap:0 13px;font-size:15px;white-space:nowrap;overflow-x:auto;margin:0 0 8px;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}.jump a{min-height:48px;line-height:48px}
details.more{margin:0 0 16px}details.more summary{min-height:48px;line-height:48px;cursor:pointer;font-weight:700;color:var(--link)}
.pair{display:grid;gap:12px}.pair .btn{margin-top:0}@media(min-width:720px){.pair{grid-template-columns:1fr 1fr}}
.cmp{margin:0 0 24px}.cmp-h{display:none}.cmp-r{border-top:1px solid var(--rule);padding:12px 0}.cmp-r h3{margin:0 0 6px;font-size:17px;line-height:24px}.cmp-r p{margin:0 0 4px}.cmp .who{display:inline-block;min-width:44px;font-weight:700}
@media(min-width:720px){.cmp-h,.cmp-r{display:grid;grid-template-columns:1.1fr 1fr 1.2fr;gap:0 20px;align-items:start}.cmp-h{font-weight:700;padding:0 0 8px}.cmp-r h3{margin:0}.cmp .who{display:none}}
.tease{display:grid;gap:12px;margin:0 0 24px}.tease>div{border:2px solid var(--ink);border-radius:16px;padding:16px 20px}.tease h3{margin:0 0 6px}.tease p{margin:0 0 8px}.tease p:last-child{margin:0}@media(min-width:720px){.tease{grid-template-columns:1fr 1fr}}
.h1row+.sub{margin-top:12px}.res td:first-child{white-space:nowrap}.nl{text-decoration:none;display:inline-block}.nl:focus-visible{outline-offset:1px}.res caption{text-align:left;padding:0 0 6px;caption-side:top}.res td,.res th{padding:6px 12px 6px 0}
.h1row{display:flex;flex-wrap:wrap;align-items:center;gap:16px}
footer{border-top:1px solid var(--rule);padding:32px 16px 96px;font-size:16px;line-height:24px;color:var(--small)}
footer nav a{display:inline-block;min-height:48px;line-height:48px;margin-right:18px}
.sticky{position:fixed;left:0;right:0;bottom:0;height:64px;background:var(--night);box-shadow:0 -2px 10px rgba(10,10,15,.35);display:flex;align-items:center;padding:0 16px;z-index:5}
.sticky[hidden]{display:none}.sticky .btn{min-height:48px}
.sample{background:var(--ink);color:var(--paper);text-align:center;font-weight:700;padding:6px}
.js .board.graded .pick.m .sig,.js .board.graded .pick.m .lab{opacity:0}
.js .board.graded.in .pick.m .sig{animation:mark .24s ease-out forwards;animation-delay:calc(var(--i)*.12s)}
.js .board.graded.in .pick.m .lab{animation:up .24s ease-out forwards;animation-delay:calc(var(--i)*.12s + .12s)}
@keyframes mark{from{opacity:0;clip-path:inset(0 100% 0 0)}to{opacity:1;clip-path:inset(-12px)}}
@keyframes up{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.js .board.graded .pick.m .sig,.js .board.graded .pick.m .lab,.js .board.graded.in .pick.m .sig,.js .board.graded.in .pick.m .lab{opacity:1!important;animation:none!important}}
@media (min-width:900px){body{font-size:19px;line-height:30px}h1{font-size:52px;line-height:56px}h2{font-size:32px;line-height:38px;margin-top:72px}h3{font-size:22px;line-height:28px}
.hero .sig b{width:64px;height:76px;font-size:56px}.hero.b3 .sig b{width:48px;height:60px;font-size:38px}.b3 .lab{font-size:14px;line-height:18px}.board.b3{gap:20px 32px}.first h1{font-size:40px;line-height:44px}.first .sub{font-size:18px;line-height:28px}.sig b{font-size:30px}.board{gap:32px 40px}.night{padding:48px 24px 72px}.sticky{display:none}}
@media (min-width:400px) and (max-width:899px){.hero .sig b{width:52px;height:68px;font-size:40px}.hero.b3 .sig b{width:32px;height:40px;font-size:23px}}
`.trim().replace(/\n/g, '');

/** The only script: sticky bar show/hide and the one grading motion (4.2). */
const JS = `document.documentElement.classList.add('js');(function(){var d=document,s=d.querySelector('.sticky'),h=d.querySelector('[data-hero-btn]'),f=d.querySelector('footer'),hv=!!h,fv=false;function u(){if(s)s.hidden=hv||fv}if(!('IntersectionObserver'in window)){d.querySelectorAll('.board.graded').forEach(function(b){b.classList.add('in')});return}if(s&&f){if(h)new IntersectionObserver(function(e){hv=e[0].isIntersecting;u()}).observe(h);new IntersectionObserver(function(e){fv=e[0].isIntersecting;u()}).observe(f)}var o=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');o.unobserve(e.target)}})},{threshold:.4});d.querySelectorAll('.board.graded').forEach(function(b){o.observe(b)})})();`;

// ── The email box (MKT-109, Ledger order 2026-12-15) ───────────────────────────
// It stands where "Create a free account — Opening soon" stood, until accounts open.
// One box a page. Copy is Ledger's, word for word. The bot check (Cloudflare Turnstile) is the
// only outside script and loads when the visitor first touches the field, never with the page.
const LEAD = {
  stream: 'Get {State} results and today\'s six numbers by email',
  other: "Get today's six numbers by email",
  field: 'Email address', button: 'Send them to me', consent: CONSENT_TEXT,
  done: LIST_MAIL_LIVE ? LEAD_COPY_NEXT.siteDone : "You're on the list. The daily email starts soon. Until then, today's numbers are on this page every morning.",
  bad: "That doesn't look like an email address. Check it and try again.",
  fail: 'Something went wrong. Try again in a minute.',
} as const;
/** The privacy paragraph for the list (MKT-109 Part 3). DRAFT until Ledger has read it; the join page carries the same one. */
const LEAD_PRIVACY_NOW = 'If you put your email address in the box, we keep the address, the state or province you chose or were reading (if any), which page the box was on, a short tag from the link that brought you (if it had one), the wording you agreed to, and the date and time. We keep it for one purpose: to send you the daily email once it starts. No email is sent yet. We do not sell the list or pass it to anyone. The box runs a bot check by Cloudflare when you use it, which may set a cookie of its own, and for one day we keep a scrambled form of your network address that cannot be read back, to stop repeat sign-ups. To be removed, write to {email} from the address you gave and we delete it. Every email will carry a link to unsubscribe.';
/** MKT-110 C2 draft: the same paragraph for the day email is sent (LIST_MAIL_LIVE). */
const LEAD_PRIVACY_NEXT = `If you put your email address in the box, we keep the address, the state or province you chose or were reading (if any), which page the box was on, a short tag from the link that brought you (if it had one), the wording you agreed to, and the date and time. ${LEAD_COPY_NEXT.why.replace('For one purpose: ', 'We keep it for one purpose: ')} ${LEAD_COPY_NEXT.delivery} The box runs a bot check by Cloudflare when you use it, which may set a cookie of its own, and for one day we keep a scrambled form of your network address that cannot be read back, to stop repeat sign-ups. ${LEAD_COPY_NEXT.remove}`;
export const leadPrivacy = (live: boolean = LIST_MAIL_LIVE) => (live ? LEAD_PRIVACY_NEXT : LEAD_PRIVACY_NOW);
export const LEAD_PRIVACY = leadPrivacy();
/** Shown only while accounts are not open (the box replaces that door) AND the build was handed a bot-check key. No key = the pages stay as they were. */
export const leadOpen = () => !SITE.siteDoors.freeAccountUrl && !!SITE.lead.siteKey;
export function emailBox(page: SourcePage, o: { stream?: Stream; level?: 'h2' | 'h3' } = {}): string {
  if (!leadOpen()) return '';
  const h = o.level ?? 'h2';
  return `<section class="lead" id="email"><${h}>${esc(o.stream ? LEAD.stream.replace('{State}', o.stream.name) : LEAD.other)}</${h}>
<form class="leadf" data-lead="${page}"${o.stream ? ` data-stream="${esc(o.stream.slug)}"` : ''} data-consent="${CONSENT_VERSION}" data-ep="${esc(SITE.lead.endpoint)}" data-key="${esc(SITE.lead.siteKey)}" data-bad="${esc(LEAD.bad)}" data-fail="${esc(LEAD.fail)}" novalidate>
<label for="lead-e">${LEAD.field}</label>
<input id="lead-e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<div data-ts></div>
<button class="btn" type="submit">${LEAD.button}</button>
<p class="lead-msg" role="alert" hidden></p>
</form>
<p class="note small">${esc(LEAD.consent)}</p>
<p class="lead-done" role="status" tabindex="-1" hidden>${esc(LEAD.done)}</p></section>`;
}
const LEAD_JS = String.raw`(function(){var d=document,f=d.querySelector('form[data-lead]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},ep=g('data-ep'),key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.lead-msg'),done=f.parentNode.querySelector('.lead-done'),btn=f.querySelector('button'),inp=f.querySelector('input'),tok='',wid=null,want=false,q='';try{q=new URLSearchParams(location.search).get('src')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'';function say(t){msg.textContent=t;msg.hidden=!t}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want){want=false;btn.disabled=false;say(g('data-fail'))}}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want){want=false;btn.disabled=false;say(g('data-fail'))}};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(ep,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),page:g('data-lead'),stream:g('data-stream')||null,src:src||null,consent:g('data-consent'),token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){f.hidden=true;done.hidden=false;done.focus()}else{say(j&&j.error==='email'?g('data-bad'):g('data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!ep||!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}})})();`;

// ── Links and asks ──────────────────────────────────────────────────────────
function freeUrl(ctx: Ctx, type: PageType, id: string): string {
  return withUtm(ctx.data.config.social_free_group_url || SITE.freeGroupFallback, type, id);
}
function button(ctx: Ctx, type: PageType, id: string, hero = false): string {
  return `<a class="btn"${hero ? ' data-hero-btn' : ''} href="${esc(freeUrl(ctx, type, id))}" rel="noopener">${COPY.button}</a>
<p class="note small">${COPY.note}</p>`;
}
// ── Two doors (MKT-108 copy 6.1 / 6.2; the site door is a link only once open) ──
const DOORS = {
  free: { heading: "Get tomorrow's numbers free", a: 'Create a free account', b: COPY.button, note: 'Same six numbers either way, posted before the draw.' },
  pro: { heading: 'Pro: all three boards before the draws', a: 'Go Pro on the site (pay with crypto)', b: 'Go Pro on Facebook (pay by card)', note: 'Pro is the same on both. Pick the way you like to pay.' },
  soon: 'Opening soon',
} as const;
function siteDoor(label: string, url: string, cls: string): string {
  return url
    ? `<a class="btn ${cls}" href="${esc(url)}">${label}</a>`
    : `<span class="btn ${cls} soon" role="link" aria-disabled="true">${label}<small>${DOORS.soon}</small></span>`;
}
export function freeDoors(ctx: Ctx, type: PageType, level: 'h1' | 'h2' = 'h2'): string {
  return `<section class="doors"><${level}>${esc(DOORS.free.heading)}</${level}>
${leadOpen() ? '' : siteDoor(DOORS.free.a, SITE.siteDoors.freeAccountUrl, 'door')}
<a class="btn" data-hero-btn href="${esc(freeUrl(ctx, type, 'doors'))}" rel="noopener">${DOORS.free.b}</a>
<p class="note small">${DOORS.free.note}</p></section>
${emailBox(type === 'free' ? 'site_free' : 'site_home')}`;
}
export function proDoors(ctx: Ctx, level: 'h1' | 'h2' = 'h2'): string {
  const price = ctx.data.config.pro_price_display;
  const link = ctx.data.config.social_pro_url;
  return `<section class="doors"><${level}>${esc(DOORS.pro.heading)}</${level}>
<p>Midday, Evening and All-Day.${price ? ` ${esc(price)}.` : ''}</p>
${siteDoor(DOORS.pro.a, SITE.siteDoors.proCheckoutUrl, 'pro')}
${link ? `<a class="btn pro" href="${esc(withUtm(link, 'pro', 'doors'))}" rel="noopener">${DOORS.pro.b}</a>` : ''}
<p class="note small">${DOORS.pro.note}</p></section>`;
}

function askCard(ctx: Ctx, type: PageType, sentence: string, link?: [string, string]): string {
  return `<div class="card"><p>${esc(sentence)}</p>${link ? `<p><a href="${link[1]}">${esc(link[0])}</a></p>` : ''}
${button(ctx, type, 'inline')}</div>`;
}

// ── The digit cell (1.5) ────────────────────────────────────────────────────
type Mark = 'plain' | 'straight' | 'box' | 'miss';
const spaced = (n: string) => n.split('').join(' ');
export function signal(digits: string, mark: Mark = 'plain', name?: string): string {
  const cls = mark === 'plain' ? 'sig' : `sig s-${mark}`;
  const label = name ?? `Signal ${spaced(digits)}`;
  return `<span class="${cls}" role="img" aria-label="${esc(label)}">${digits.split('').map(d => `<b>${esc(d)}</b>`).join('')}</span>`;
}

const rowsFor = (d: SiteData, date: string, scope: Scope) => d.boards.filter(b => b.slate_date === date && b.scope === scope).sort((a, b) => a.rank - b.rank);
const matchesFor = (d: SiteData, date: string, scope: Scope) => d.matches.filter(m => m.slate_date === date && m.scope === scope);
const isFinal = (d: SiteData, date: string, scope: Scope) => !!d.days.find(x => x.slate_date === date && x.scope === scope)?.graded_final;
const boardDates = (d: SiteData, scope: Scope) => [...new Set(d.boards.filter(b => b.scope === scope).map(b => b.slate_date))].sort();
const best = (ms: MatchRow[], rank: number) => { const r = ms.filter(m => m.rank === rank); return r.find(m => m.match_type === 'straight') ?? r[0]; };
const matchName = (m: MatchRow) => `Signal ${spaced(m.posted_order)}, ${m.match_type} match in ${streamLabel(m.jurisdiction)} ${m.session}`;
const labelOf = (m: MatchRow) => (m.match_type === 'straight' ? COPY.straight : COPY.box);

/** A board of six signals. `graded` shows the marks; `showMiss` dims misses (record only). */
function board(rows: BoardRow[], matches: MatchRow[], graded: boolean, o: { hero?: boolean; showMiss?: boolean; labels?: boolean; three?: boolean } = {}): string {
  if (!rows.length) return '';
  const { slate_date, scope } = rows[0];
  let i = 0;
  const picks = rows.map(r => {
    const m = graded ? best(matches, r.rank) : undefined;
    const mark: Mark = m ? (m.match_type === 'straight' ? 'straight' : 'box') : graded && o.showMiss ? 'miss' : 'plain';
    const name = `Signal ${spaced(r.posted_order)}${m ? `, ${m.match_type} match in ${streamLabel(m.jurisdiction)} ${m.session}` : graded ? ', no match' : ''}`;
    const lab = o.labels === false ? '' : `<span class="lab">${m ? labelOf(m) : ''}</span>`;
    return `<div class="pick${m ? ' m' : ''}"${m ? ` style="--i:${i++}"` : ''}>${signal(r.posted_order, mark, name)}${lab}</div>`;
  }).join('');
  // data-board is what the release guard and the release-time test read (R3 / E2).
  return `<div class="board${o.hero ? ' hero' : ''}${o.three ? ' b3' : ''}${graded ? ' graded' : ''}" data-board="${scope}:${slate_date}">${picks}</div>`;
}

// ── Layout (2.1, 2.10) ──────────────────────────────────────────────────────
interface LayoutIn {
  path: string; type: PageType; title: string; description: string; crumbs?: [string, string][];
  hero?: string; body: string; index?: boolean; sticky?: boolean; stickyLabel?: string; wide?: boolean; sample?: boolean;
}
function layout(ctx: Ctx, p: LayoutIn): Page {
  const canonical = SITE.origin + p.path;
  const index = (p.index ?? true) && !ctx.noindex && !p.sample;
  const crumbs = [['Home', '/'] as [string, string], ...(p.crumbs ?? [])];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.origin + '/' },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE.origin + href })) },
  ];
  const beacon = ctx.analyticsToken
    ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${esc(ctx.analyticsToken)}"}'></script>` : '';
  const sticky = p.sticky === false ? '' : `<div class="sticky" hidden><a class="btn" href="${esc(freeUrl(ctx, p.type, 'sticky'))}" rel="noopener">${p.stickyLabel ?? COPY.button}</a></div>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${esc(canonical)}">
${index ? '' : '<meta name="robots" content="noindex">\n'}<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${SITE.origin}/og.svg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${p.hero ? '<link rel="preload" href="/fonts/atkinson-700.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/archivo-expanded-700-digits.woff2" as="font" type="font/woff2" crossorigin>\n' : ''}<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head><body>
${p.sample ? '<div class="sample">SAMPLE — made-up rows, not a real page</div>\n' : ''}<header class="top"><a href="/"><img src="/anchor.jpg" alt="" width="40" height="40">HitMaster ZK6</a><a class="t" href="/today/">Today</a></header>
${p.hero ? `<div class="night"><div class="wrap">${p.hero}</div></div>\n` : ''}<main class="paper"><div class="${p.wide ? 'wide' : 'wrap'}">
${p.body}
</div></main>
<footer><div class="wrap">
<nav aria-label="Site"><a href="/today/">Today</a><a href="/record/">The record</a><a href="/how-it-works/">How it works</a><a href="/free/">Free group</a><a href="/pro/">Pro</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav>
<p>${esc(VERBATIM.notAffiliated)} ${esc(VERBATIM.reference)} ${esc(VERBATIM.helpline)}</p>
<p>${esc(VERBATIM.short)}</p>
</div></footer>
${sticky}
<script data-hm>${JS}${p.body.includes('data-lead=') || (p.hero ?? '').includes('data-lead=') ? LEAD_JS : ''}</script>
${beacon}</body></html>
`;
  return { path: p.path, html, type: p.type, index, sample: p.sample };
}

// ── The hero board and its four states (3.3) ────────────────────────────────
interface Shown { date: string; isToday: boolean; final: boolean; rows: BoardRow[]; matches: MatchRow[] }
function shownBoard(ctx: Ctx): Shown | null {
  const dates = boardDates(ctx.data, 'allday');
  const date = dates.includes(ctx.today) ? ctx.today : dates.filter(d => d < ctx.today).pop();
  if (!date) return null;
  const final = isFinal(ctx.data, date, 'allday');
  return { date, isToday: date === ctx.today, final, rows: rowsFor(ctx.data, date, 'allday'), matches: final ? matchesFor(ctx.data, date, 'allday') : [] };
}
/**
 * The stamp (Ledger correction to R7): the board's OWN creation time, from the
 * stored slate. It never changes between builds. "before the day's draws" is
 * printed only when that time is earlier than the day's first draw.
 */
export interface SetAt { clock: string; before: boolean }
/**
 * Minutes after midnight Eastern before which a board counts as set "before the
 * day's draws": the earliest BET CUTOFF of any stream that day (a board set
 * before the cutoff is always set before the draw). Sunday skips the draws
 * that do not run on Sunday. With no cutoff table, the older first-draw time.
 */
export function beforeLimit(slateDate: string, cutoffs?: { cutoff_et: string; no_sunday: boolean }[]): number {
  const sunday = new Date(slateDate + 'T12:00:00Z').getUTCDay() === 0;
  const mins = (cutoffs ?? []).filter(c => !(sunday && c.no_sunday)).map(c => { const [h, m] = c.cutoff_et.split(':').map(Number); return h * 60 + m; }).filter(Number.isFinite);
  return mins.length ? Math.min(...mins) : FIRST_DRAW_ET.hour * 60 + FIRST_DRAW_ET.minute;
}
export function boardSetAt(rows: BoardRow[], cutoffs?: { cutoff_et: string; no_sunday: boolean }[]): SetAt | null {
  const iso = rows.map(r => r.board_set_at).filter((x): x is string => !!x).sort()[0];
  if (!iso || !rows.length) return null;
  const at = new Date(iso);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map(x => [x.type, x.value]));
  const etDay = `${p.year}-${p.month}-${p.day}`;
  const before = etDay < rows[0].slate_date || (etDay === rows[0].slate_date && +p.hour * 60 + +p.minute < beforeLimit(rows[0].slate_date, cutoffs));
  const clock = at.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  // A board set on another day says so; a bare clock time would read as that morning.
  return { clock: etDay === rows[0].slate_date ? clock : `${fmtDate(etDay)}, ${clock}`, before };
}
function stamp(s: Shown, cutoffs?: SiteData['cutoffs']): string {
  const set = boardSetAt(s.rows, cutoffs);
  if (!set) return '';
  const tail = s.final ? ' Eastern. Graded after the draws.' : set.before ? ' Eastern, before the day\'s draws.' : ' Eastern.';
  return `<p class="stamp">Board set ${esc(set.clock)}${tail}</p>`;
}
function heroBoard(ctx: Ctx, type: PageType): string {
  const s = shownBoard(ctx);
  if (!s) return `<p class="notice">Today's board is published here at ${COPY.release} Eastern.</p>\n${button(ctx, type, 'hero', true)}`;
  const notice = s.isToday ? '' : `<p class="notice">Today's board is published here at ${COPY.release} Eastern. This is yesterday's board.</p>\n`;
  return `${notice}${board(s.rows, s.matches, s.final, { hero: true })}
${stamp(s, ctx.data.cutoffs)}
${button(ctx, type, 'hero', true)}`;
}
function gradingRows(s: Shown): string {
  // Copy exists for today's board only (states C and D); yesterday's board in state A shows its marks alone.
  if (!s.final || !s.isToday) return '';
  const seen = new Set<string>();
  const lines = [...s.matches].sort((a, b) => a.rank - b.rank).filter(m => { const k = `${m.rank}|${m.jurisdiction}|${m.session}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map(m => `<tr><td>${signal(m.posted_order, m.match_type === 'straight' ? 'straight' : 'box', matchName(m))}</td><td>${labelOf(m)} in ${esc(streamLabel(m.jurisdiction))}, ${m.session}</td></tr>`);
  return `<h2>How today's board graded</h2>
${lines.length ? `<table><tbody>${lines.join('')}</tbody></table>` : `<p>No matches on this board. It stays on the record with every other day.</p>`}`;
}
const help = `<p class="small"><strong>${COPY.straight}:</strong> ${COPY.straightExplain} &nbsp; <strong>${COPY.box}:</strong> ${COPY.boxExplain}</p>`;

// ── Home (2.2, 3.2) ─────────────────────────────────────────────────────────
function weekStrip(ctx: Ctx): string {
  const days = boardDates(ctx.data, 'allday').filter(d => d < ctx.today && isFinal(ctx.data, d, 'allday')).slice(-7);
  if (!days.length) return '';
  return `<div class="strip">${days.map(d => {
    const ms = matchesFor(ctx.data, d, 'allday');
    const rows = rowsFor(ctx.data, d, 'allday');
    const n = rows.filter(r => best(ms, r.rank)).length;
    return `<span class="day" data-board="allday:${d}" role="img" aria-label="${fmtDay(d)}: ${n ? `${n} of 6 signals matched` : 'no match'}">${rows.map(r => { const m = best(ms, r.rank); return `<span class="tile${m ? (m.match_type === 'straight' ? ' st' : ' m') : ''}"></span>`; }).join('')}</span>`;
  }).join('')}</div>`;
}
const HOME = {
  h1: "Today's 6 Pick 3 numbers. Free, before the draw.",
  sub: 'Posted every morning at 8:45 Eastern. Checked the same day against Pick 3 and Cash 3 draws in 42 states and provinces. Every match and every miss stays on the record.',
  button: "Get tomorrow's numbers free",
  noClaim: 'HitMaster does not claim its numbers are more likely to draw than any other combination. Every combination is equally likely on every draw.',
} as const;
const fmtShort = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const dayBefore = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);

/**
 * The proof line (first screen, item 6): ONE match from the most recent fully
 * graded All-Day board. A straight match is preferred. Never a count or a rate.
 */
export function proofLine(ctx: Ctx): string {
  const day = boardDates(ctx.data, 'allday').filter(d => d <= ctx.today && isFinal(ctx.data, d, 'allday')).pop();
  if (!day) return '';
  const yesterday = day === dayBefore(ctx.today);
  const ms = matchesFor(ctx.data, day, 'allday').slice().sort((a, b) =>
    (a.match_type === 'straight' ? 0 : 1) - (b.match_type === 'straight' ? 0 : 1) || a.rank - b.rank || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session));
  const m = ms[0];
  const text = m
    ? `${yesterday ? 'Yesterday:' : `On ${fmtShort(day)}:`} ${m.posted_order} drew ${m.match_type === 'straight' ? 'straight' : 'in any order'} in ${streamLabel(m.jurisdiction)} ${m.session === 'midday' ? 'Midday' : 'Evening'}.`
    : yesterday ? "Yesterday's board is graded on the record." : `The ${fmtShort(day)} board is graded on the record.`;
  return `<a class="proof" href="/record/">${esc(text)}</a>`;
}

/** The first screen (docs/mkt107_first_screen.md): h1, sub, board, stamp, gold button, proof line. */
function firstScreen(ctx: Ctx): string {
  const s = shownBoard(ctx);
  const gold = `<a class="btn" href="${esc(freeUrl(ctx, 'home', 'hero'))}" rel="noopener">${HOME.button}</a>
<p class="note small">${COPY.note}</p>`;
  let mid = '';
  if (s && s.isToday) mid = board(s.rows, s.matches, s.final, { hero: true, three: true });
  else {
    // No board of today: before 8:45 it is simply not out yet; after, the run was missed. Never a made-up board.
    const line = ctx.alldayDue ? 'No board was posted today.' : `Today's numbers post at ${COPY.release} Eastern.`;
    const head = s ? (!ctx.alldayDue && s.date === dayBefore(ctx.today) ? "Yesterday's board" : fmtDate(s.date)) : '';
    mid = `<p class="notice">${line}</p>${s ? `\n<h2>${esc(head)}</h2>\n${board(s.rows, s.matches, s.final, { hero: true, three: true })}` : ''}`;
  }
  return `<div class="first"><h1>${esc(HOME.h1)}</h1>
<p class="sub">${esc(HOME.sub)}</p>
${mid}
<div data-hero-btn>${s ? stamp(s, ctx.data.cutoffs) : ''}
${gold}
${proofLine(ctx)}</div>
${emailBox('site_home')}</div>`;
}

export function homePage(ctx: Ctx, open: Stream[]): Page {
  const price = ctx.data.config.pro_price_display;
  const proUrl = ctx.data.config.social_pro_url;
  return layout(ctx, {
    path: '/', type: 'home', stickyLabel: HOME.button,
    title: "Today's 6 Pick 3 numbers, free before the draw | HitMaster ZK6",
    description: 'Six Pick 3 numbers posted every morning before the draw, then graded the same day against draws in 42 states and provinces. Every match and every miss stays on the record.',
    hero: firstScreen(ctx),
    body: `${open.length === STREAMS.length ? `<h2>Find your state</h2>
<p>${open.map(s => `<a href="/${s.slug}/">${esc(s.name)}</a>`).join(' &middot; ')}</p>
` : ''}${proUrl ? `<div class="card"><p>Pro gets all 18 numbers at 8:30 AM Eastern: Midday, Evening and All-Day. Free gets six.${price ? ` ${esc(price)}.` : ''}</p>
<a class="btn pro" href="${esc(withUtm(proUrl, 'home', 'pro'))}" rel="noopener">Go Pro on Facebook</a>
<p class="note"><a href="/pro/">See what Pro includes</a></p></div>
` : ''}<h2>Check our record</h2>
<p>Bright is a match. Dim is a miss. We keep both.</p>
${weekStrip(ctx)}
<p><a href="/record/">See all 30 days</a></p>
<h2>How it works</h2>
<ol class="steps"><li>Every morning we post six three-digit signals.</li><li>The draws happen in 42 states and provinces.</li><li>The same day, we mark every match and keep every miss.</li></ol>
<p><a href="/how-it-works/">Read the full explanation</a></p>
<h2>What a signal is</h2>
<p>${esc(VERBATIM.definition)}</p>
<p>${esc(HOME.noClaim)}</p>
<h2>Get the board every morning</h2>
<p>The free group on Facebook gets the six signals each morning and the graded board the next day.</p>
${button(ctx, 'home', 'footer')}`,
  });
}

// ── Today (2.3, 3.3) ────────────────────────────────────────────────────────
export function todayPage(ctx: Ctx): Page {
  const s = shownBoard(ctx);
  const price = ctx.data.config.pro_price_display;
  return layout(ctx, {
    path: '/today/', type: 'today', crumbs: [['Today', '/today/']],
    title: `Today's six signals, ${fmtDate(ctx.today)} | HitMaster ZK6`,
    description: 'Today\'s six signals, posted before the draw. Come back after the draws to see each one graded against results in 42 states and provinces.',
    hero: `<h1>Today's six signals</h1>
<p class="sub">${fmtDate(s ? s.date : ctx.today)}</p>
${heroBoard(ctx, 'today')}`,
    body: `${s && s.isToday && !s.final ? `<p>These six cover all of today's draws. We grade them after the draws and mark the matches on this page.</p>` : ''}
${s ? gradingRows(s) : ''}
${help}
<h2>Want it every morning?</h2>
${button(ctx, 'today', 'inline')}
${emailBox('site_today')}
<p class="center" style="margin-top:24px">Tomorrow's board is published here at ${COPY.release} Eastern.</p>
${price ? `<p>Pro members get every board for every session before the draw, for ${esc(price)}.</p>` : ''}
<p><a href="/pro/">See what Pro includes</a></p>`,
  });
}

// ── The record (2.4, 3.4) ───────────────────────────────────────────────────
/** Late-board rule (Ledger 2026-12-14, B2b / B4). Only /record/ says either line. */
const RECORD = {
  noBoard: 'No board was posted this day.',
  late: (clock: string) => `Board set ${clock} Eastern, after some draws had closed. Matches from those draws are not counted.`,
} as const;
export function recordPage(ctx: Ctx): Page {
  const posted = boardDates(ctx.data, 'allday').filter(d => d < ctx.today && isFinal(ctx.data, d, 'allday'));
  // Every day from the first board shown to the last: a day with no posted board says so (late-board rule, B2b).
  const span: string[] = [];
  for (let d = posted[0]; d && d <= posted[posted.length - 1]; d = new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10)) span.push(d);
  const days = span.slice(-30).reverse();
  const lines = days.map(d => {
    const rows = rowsFor(ctx.data, d, 'allday');
    if (!posted.includes(d)) return `<tr><th scope="row">${dateLink(d)}</th><td>${RECORD.noBoard}</td></tr>`;
    const set = boardSetAt(rows, ctx.data.cutoffs);
    const late = set && !set.before ? `<p class="small late">${esc(RECORD.late(set.clock))}</p>` : '';
    return `<tr><th scope="row">${dateLink(d)}</th><td data-board="allday:${d}">${rows.map(r => {
    const m = best(matchesFor(ctx.data, d, 'allday'), r.rank);
    const name = `Signal ${spaced(r.posted_order)}${m ? `, ${m.match_type} match in ${streamLabel(m.jurisdiction)} ${m.session}` : ', no match'}`;
    return `<span class="pick">${signal(r.posted_order, m ? (m.match_type === 'straight' ? 'straight' : 'box') : 'miss', name)}${m ? `<span class="lab">${labelOf(m)}</span>` : ''}</span>`;
  }).join('')}${late}</td></tr>`;
  }).join('');
  return layout(ctx, {
    path: '/record/', type: 'record', crumbs: [['The record', '/record/']], wide: true,
    title: 'The record: every match and every miss | HitMaster ZK6',
    description: 'The last 30 days of HitMaster boards, graded against the draws in 42 states and provinces. Matches and misses are both shown.',
    body: `<h1>The record</h1>
<p>The last 30 days, one line per board. Bright is a match. Dim is a miss. Nothing is removed.</p>
${help}
${lines ? `<div class="rec"><table><thead><tr><th scope="col">Date</th><th scope="col">The six signals</th></tr></thead><tbody>${lines}</tbody></table></div>` : ''}
<p>${esc(VERBATIM.fairness)}</p>
<div class="wrap" style="margin-left:0">${askCard(ctx, 'record', 'We post the next board tomorrow morning.')}</div>`,
  });
}

// ── Reading pages (2.8, 3.5–3.7) ────────────────────────────────────────────
export function howPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/how-it-works/', type: 'how', crumbs: [['How it works', '/how-it-works/']],
    title: 'How HitMaster ZK6 works: post, grade, keep the record',
    description: 'What a signal is, when the board is posted, how each signal is graded, and what HitMaster does not claim.',
    body: `<h1>How it works</h1>
<h2>1. We post six signals every morning</h2>
<p>A signal is a three-digit combination. We post six of them each morning, before the day's draws.</p>
<h2>2. The draws happen</h2>
<p>We follow 39 daily three-digit games across 42 states and provinces, midday and evening where a game has both.</p>
<h2>3. We grade every signal the same day</h2>
<p>After the draws, each signal is checked against the results. ${COPY.straight} means the same three digits in the same order. ${COPY.box} means the same three digits in any order.</p>
<h2>4. Everything stays on the record</h2>
<p>Matches and misses are both kept and both shown. You can check any day on the record page.</p>
${button(ctx, 'how', 'inline', true)}
<h2>What a signal is, exactly</h2>
<p>${esc(VERBATIM.definition)}</p>
<h2>What HitMaster does not do</h2>
<p>We do not sell tickets. We are not part of any state or provincial lottery. We do not promise an outcome, and nothing here is financial advice. ${esc(VERBATIM.fairness)}</p>
<h2>Why people follow it</h2>
<p>One place to see 42 states and provinces. A board that arrives every morning. A record you can check yourself. A community that follows the draws together.</p>
${button(ctx, 'how', 'footer')}`,
  });
}

export function freePage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/free/', type: 'free', crumbs: [['Free group', '/free/']],
    title: 'The free HitMaster board, every morning on Facebook',
    description: 'Join the free HitMaster ZK6 group on Facebook. Six signals every morning before the draw, and the graded board the next day.',
    body: `${freeDoors(ctx, 'free', 'h1')}
<h2>What you get, free</h2>
<ul class="list"><li>The day's six signals, each morning before the draws.</li><li>Yesterday's board, graded, with every match and every miss.</li><li>The midday and evening boards once they are released.</li><li>People who follow the draws in 42 states and provinces.</li></ul>
<h2>What it costs</h2>
<p>Nothing. You can leave the group whenever you like.</p>
<h2>What it is not</h2>
<p>${esc(VERBATIM.definition)}</p>
${button(ctx, 'free', 'footer')}`,
  });
}

/**
 * MKT-108: the newest released Pro Brief on /pro/. Shown only when the build was handed a released one.
 * The heading carries the brief's real date (Ledger 2026-12-14): never "yesterday" unless it was.
 */
function proBriefBlock(ctx: Ctx): string {
  const b = ctx.proBrief;
  if (!b) return '';
  const yesterday = new Date(Date.parse(ctx.today + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  const lead = b.date === yesterday ? "Yesterday's Pro Brief." : `The Pro Brief for ${fmtDate(b.date)}.`;
  return `<h2>What members got on ${esc(fmtShort(b.date))}</h2>
<figure class="brief"><img src="${esc(b.src)}" width="1080" height="1350" loading="lazy" decoding="async" alt="Pro Brief for ${esc(fmtDate(b.date))}: Midday, Evening and All-Day boards with the previous day's graded matches.">
<figcaption class="small">${lead} Members had these boards before the draws.</figcaption></figure>
<p>This is the whole product on one screen. Nothing on it was changed after the draws.</p>
`;
}

/**
 * /pro/ — Ledger's final copy of 2026-12-14 (docs/mkt108_pro_page_copy.md),
 * written from what a member receives today. Rules that came with it: the page
 * states the schedule, never a promise of delivery; app tools are named only in
 * the "Opening with the member app" section until the server enforces them (M5);
 * tier names are Free and Pro only; the price comes from config.
 */
const PRO = {
  title: 'HitMaster ZK6 Pro: all 18 numbers before the draws',
  h1: '18 numbers a day, before the draws. Free gets 6.',
  sub: 'Pro members get all three boards at 8:30 AM Eastern: Midday, Evening and All-Day, six numbers each.',
  doorFacebook: 'Go Pro on Facebook (pay by card)',
  doorSite: 'Go Pro on the site (pay with crypto)',
  doorNote: 'Pro is the same on both. Pick the way you like to pay.',
  compare: [
    ['Numbers before the draws', '6', '18'],
    ['Boards you can read', 'All-Day', 'Midday, Evening and All-Day'],
    ['When you get them', '8:45 AM Eastern', '8:30 AM Eastern'],
    ['Midday board', 'Covered until 4:30 PM Eastern, after its draws', 'Open at 8:30 AM'],
    ['Evening board', 'Covered until 8:30 AM the next day', 'Open at 8:30 AM'],
    ['Morning brief', 'The All-Day six', 'All 18 on one screen'],
    ['Yesterday, graded', 'Yes', 'Yes, with the states and exact-order matches written out'],
  ],
  covered: 'If you are in the free group, you see the Midday and Evening boards with the numbers covered. In Pro they are open at 8:30 AM Eastern, before either one\'s draws.',
  morning: [
    ['8:30 AM Eastern.', 'The Pro Brief: all 18 numbers on one screen, with yesterday\'s matches under them.'],
    ['The three boards.', 'Midday, Evening and All-Day, each posted in the Pro room with its six numbers typed out, in the exact order we post them.'],
    ['The next morning.', 'Yesterday\'s boards graded against the draws, with the states and the exact-order matches written out.'],
  ],
  appSub: 'These are built and will switch on for Pro when sign-in opens on the site.',
  /** Remove an item the day it is live and move it into the comparison. The full record line is in by the operator's match-history ruling of 2026-12-14.
   *  "Unlimited Signal Checks" was taken out 2026-12-14 (Ledger ruling 3c): the check has no limit at launch, for Free or Pro. */
  app: [
    'Pattern Explorer. Search past draws by pattern across every state we track.',
    'The full record back to April 9, 2026.',
    'Budget Planner. Set what you want to spend and split it across the numbers on your board.',
  ],
  noChange: [
    'Pro gives you more boards, earlier. It does not change how likely any combination is to draw. Every combination is equally likely on every draw.',
    'The order and rank on a board are how we post it. No ranking makes any combination more likely.',
  ],
  record: 'Every board is graded the same day. Matches and misses both stay on the record. A board set after a draw has closed is not counted for that draw.',
  costFacebook: 'On Facebook: billed by Facebook. Manage or cancel it in your Facebook settings.',
  costSite: 'On the site: a prepaid pass, paid once. It does not renew by itself.',
} as const;

function proDoorPair(ctx: Ctx, campaign: string): string {
  const link = ctx.data.config.social_pro_url;
  return `<div class="pair">${link ? `<a class="btn pro" href="${esc(withUtm(link, 'pro', campaign))}" rel="noopener">${PRO.doorFacebook}</a>` : ''}
${siteDoor(PRO.doorSite, SITE.siteDoors.proCheckoutUrl, 'pro')}</div>
<p class="note small">${PRO.doorNote}</p>`;
}

export function proPage(ctx: Ctx): Page {
  const price = ctx.data.config.pro_price_display;
  const priceLine = price ? ` ${esc(price)}.` : '';
  return layout(ctx, {
    path: '/pro/', type: 'pro', crumbs: [['Pro', '/pro/']], sticky: false,
    title: PRO.title,
    description: `Pro members get all three Pick 3 boards at 8:30 AM Eastern: Midday, Evening and All-Day, six numbers each. Free gets six.${price ? ` ${price}.` : ''}`,
    body: `<section class="doors"><h1>${esc(PRO.h1)}</h1>
<p>${esc(PRO.sub)}${priceLine}</p>
${proDoorPair(ctx, 'doors')}</section>
<h2>Free and Pro, side by side</h2>
<div class="cmp"><div class="cmp-h" aria-hidden="true"><span></span><span>Free</span><span>Pro</span></div>
${PRO.compare.map(([k, f, p]) => `<div class="cmp-r"><h3>${esc(k)}</h3><p><span class="who">Free</span> ${esc(f)}</p><p><span class="who">Pro</span> ${esc(p)}</p></div>`).join('\n')}</div>
${proBriefBlock(ctx)}<h2>The two boards you see covered</h2>
<p>${esc(PRO.covered)}</p>
<h2>A Pro morning</h2>
<ul class="list">${PRO.morning.map(([k, v]) => `<li><strong>${esc(k)}</strong> ${esc(v)}</li>`).join('')}</ul>
<h2>Opening with the member app</h2>
<p class="small">${esc(PRO.appSub)}</p>
<ul class="list" data-app-items>${PRO.app.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>What Pro does not change</h2>
${PRO.noChange.map(x => `<p>${esc(x)}</p>`).join('\n')}
<h2>Graded in the open</h2>
<p>${esc(PRO.record)}</p>
<p><a href="/record/">See the record</a></p>
${price ? `<h2>What it costs</h2>
<p>${esc(price)}.</p>
<ul class="list"><li>${esc(PRO.costFacebook)}</li><li>${esc(PRO.costSite)}${SITE.siteDoors.proCheckoutUrl ? '' : ` <span class="soon-t">${DOORS.soon}</span>`}</li></ul>
${proDoorPair(ctx, 'cost')}` : ''}
<p class="center" style="margin-top:16px"><a href="/free/">New here? Start with the free group.</a></p>`,
  });
}

// Privacy and terms: no Ledger copy yet. Template drafts, noindex.
const DRAFT = '<p class="card"><strong>Template draft.</strong> This page is a draft awaiting review and is not legal advice.</p>';
export function privacyPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/privacy/', type: 'legal', index: false, sticky: false, crumbs: [['Privacy', '/privacy/']],
    title: 'Privacy | HitMaster ZK6', description: 'What this site collects and what it does not.',
    body: `<h1>Privacy</h1>${DRAFT}<h2>What this site collects</h2><p>Pages on this site set no cookies. Visits are counted with Cloudflare Web Analytics, which records page views without cookies and without building a profile of a visitor.</p>
${leadOpen() ? `<h2>The daily email list</h2>
<p>${esc(LEAD_PRIVACY.replace('{email}', MEMBER_HELP_EMAIL))}</p>
` : ''}<h2>Links to other sites</h2><p>The free group and Pro are on Facebook. Facebook's own privacy policy applies there.</p>`,
  });
}
export function termsPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/terms/', type: 'legal', index: false, sticky: false, crumbs: [['Terms', '/terms/']],
    title: 'Terms | HitMaster ZK6', description: 'The terms for using this site.',
    body: `<h1>Terms</h1>${DRAFT}<h2>What this site is</h2><p>${esc(VERBATIM.definition)}</p><p>This site is for information. It is for adults aged 18 and over.</p>
<h2>Results</h2><p>${esc(VERBATIM.reference)}</p><p>${esc(VERBATIM.fairness)}</p>
<h2>No advice</h2><p>Nothing on this site is financial advice or a recommendation to buy a ticket.</p>`,
  });
}
export function notFoundPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/404.html', type: 'legal', index: false,
    title: 'Page not found | HitMaster ZK6', description: 'That page is not here.',
    body: `<h1>That page is not here.</h1><p>Today's board is, though.</p><p><a href="/today/">See today's six signals</a></p>`,
  });
}

// ── Search pages (2.5–2.7, 3.8). Not open yet: built only as SAMPLE pages. ──
const cellRow = (r: ResultRow) => signal(r.result_digits, 'plain', `${spaced(r.result_digits)}`);
const games = (rs: ResultRow[]) => new Set(rs.map(r => r.jurisdiction)).size;
const SESSION = { midday: 'Midday', evening: 'Evening' } as const;

const dayMinus = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
const fmtStamp = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
/** One line, where a stream holds more than one draw in that part of the day (Ledger 12/14). */
const multiLine = (name: string) => `${name} holds more than one draw in this part of the day. Each result is shown.`;

/**
 * A stream page, v2 (Ledger 2026-12-14, after the operator's review of the live
 * Texas page): results first, today's numbers card, ONE statistics table, a
 * teaser for the member statistics, the record, and a plain "how to read" box.
 * The 90-day and full-history windows, the session splits, sums and odd/even
 * tables are NOT on the public page: they move behind sign-in at M5.
 * A session that holds more than one draw lists every result in draw_no
 * order; no draw name is printed, because the stored row carries none.
 * "Draw times" is left out until the operator supplies real draw times.
 */
const CANADA = new Set(['ON', 'QC', 'W.Canada']);
const HOW_TO_READ = [
  'Straight match: our number came up in the exact order drawn.',
  'Box match: the same three digits came up in any order.',
  'Midday and evening are the two parts of the day a state draws in. Some states draw more than once in each.',
  'Counts show what was drawn. They do not show what will be drawn.',
] as const;
/** Per-stream Pattern Explorer and pair tables are built at M5. Until then the Pro row lists only what a member gets today. */
const MEMBER_STATS_BUILT = false;

/** Today's numbers card (v2 item 3): the All-Day board after its release, else the one line. Never an older board. */
function todayCard(ctx: Ctx, s: Stream): string {
  const shown = shownBoard(ctx);
  const today = shown && shown.isToday ? shown : null;
  const mid = today
    ? `${board(today.rows, today.matches, today.final, { hero: true, three: true })}\n${stamp(today, ctx.data.cutoffs)}`
    : `<p class="notice">${ctx.alldayDue ? 'No board was posted today.' : `Today's numbers post at ${COPY.release} Eastern.`}</p>`;
  // While accounts are not open the email box under this card stands in for the account line (MKT-109).
  const account = SITE.siteDoors.freeAccountUrl ? `<a href="${esc(SITE.siteDoors.freeAccountUrl)}">${DOORS.free.a}</a>` : COPY.note;
  return `<section class="card tcard"><h2>Today's 6 Pick 3 numbers, posted before the ${esc(s.name)} draw</h2>
${mid}
<a class="btn" data-hero-btn href="${esc(freeUrl(ctx, 'state', 'card'))}" rel="noopener">${HOME.button}</a>
<p class="note small">${account}</p></section>
${emailBox('site_stream', { stream: s })}`;
}

export function streamPage(ctx: Ctx, s: Stream, results: ResultRow[], o: { sample?: boolean } = {}): Page {
  const rs = results.filter(r => r.jurisdiction === s.code && s.sessions.includes(r.session))
    .sort((a, b) => (a.date_et !== b.date_et ? (a.date_et < b.date_et ? 1 : -1) : a.session !== b.session ? (a.session === 'midday' ? -1 : 1) : (a.draw_no ?? 1) - (b.draw_no ?? 1)));
  const state = s.covers ? s.covers.slice(0, -1).join(', ') + ' and ' + s.covers[s.covers.length - 1] : s.name;
  const h1 = s.covers ? `${state} ${s.game} results and statistics (${s.name})` : `${s.name} ${s.game} results and statistics`;
  const both = s.sessions.length === 2;
  const multi = (sess: 'midday' | 'evening') => maxFor(s.code, sess) > 1;
  const anyMulti = s.sessions.some(multi);
  const info = ctx.data.streams?.find(x => x.jurisdiction === s.code);
  const cells = (rows: ResultRow[]) => rows.map(cellRow).join('') || '<span class="small">Not on record</span>';
  const of = (date: string, sess: 'midday' | 'evening') => rs.filter(r => r.date_et === date && r.session === sess);
  const dates = [...new Set(rs.map(r => r.date_et))];
  // The footer keeps the required line as written; in the page body a Canadian stream names its provincial lottery.
  const ref = `<p class="small">${esc(CANADA.has(s.code) ? VERBATIM.reference.replace('state lottery', 'provincial lottery') : VERBATIM.reference)}</p>`;

  // Latest results: the most recent date on record for each part of the day.
  const latest = s.sessions.map(sess => {
    const d = rs.find(r => r.session === sess)?.date_et;
    return d ? `<h3>${SESSION[sess]}, ${fmtDay(d)}</h3>${multi(sess) ? `<p class="small">${esc(multiLine(s.name))}</p>` : ''}<p class="res">${cells(of(d, sess))}</p>` : '';
  }).join('');

  // Results: the last 7 draw days, then the rest of the 30 inside <details> (all 30 stay in the HTML).
  const table = (ds: string[]) => (!ds.length ? '' : anyMulti
    ? s.sessions.map(sess => `<h3>${SESSION[sess]}</h3><div class="tw"><table class="res"><thead><tr><th scope="col">Date</th><th scope="col">${multi(sess) ? 'Results' : 'Result'}</th></tr></thead><tbody>${ds.filter(d => of(d, sess).length).map(d => `<tr><th scope="row">${dateLink(d)}</th><td>${cells(of(d, sess))}</td></tr>`).join('')}</tbody></table></div>`).join('')
    : `<div class="tw"><table class="res"><thead><tr><th scope="col">Date</th>${s.sessions.map(x => `<th scope="col">${SESSION[x]}</th>`).join('')}</tr></thead><tbody>${ds.map(d => `<tr><th scope="row">${dateLink(d)}</th>${s.sessions.map(x => `<td>${cells(of(d, x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  const d30 = dates.slice(0, 30);
  const multiNote = anyMulti ? `<p class="small">${esc(multiLine(s.name))}</p>` : '';
  const resultsHtml = d30.length
    ? `${multiNote}${table(d30.slice(0, 7))}${d30.length > 7 ? `<details class="more"><summary>Show all 30 days</summary>${table(d30.slice(7))}</details>` : ''}`
    : '<p>No result on record yet.</p>';

  // At a glance: the last 30 days, ending on the stream's latest draw day. Draws are counted, never days.
  const first = rs.length ? rs[rs.length - 1].date_et : SITE.historyStart;
  const since = first < SITE.historyStart ? first : SITE.historyStart;
  const end = rs.length ? rs[0].date_et : ctx.today;
  const c = count(rs.filter(r => r.date_et > dayMinus(end, 30)));
  const glance = c.n < MIN_DRAWS ? `<p>${NOT_ENOUGH}</p>` : `<p>${both ? `${c.n} draws in the last 30 days: ${c.midday} at midday and ${c.evening} in the evening.` : `${c.n} draws in the last 30 days.`}</p>
<p>${c.type[0]} had three different digits, ${c.type[1]} had two the same and ${c.type[2]} had all three the same.</p>
${digitsTable(c, 'Digits by position, all draws, last 30 days')}`;

  // Teaser: what sits behind the two doors. Only what is built is listed.
  const price = ctx.data.config.pro_price_display;
  const proLink = ctx.data.config.social_pro_url;
  const freeLine = `90 days and the full record back to ${fmtDate(since)}.${both ? ' Midday and evening separately.' : ''} Sums. Odd and even.`;
  const proLine = `All 18 numbers at 8:30 AM Eastern, Midday and Evening boards included. Free gets six.${price ? ` ${price}.` : ''}`;
  const soon = (label: string, url: string) => (url ? `<a href="${esc(url)}">${label}</a>` : `<span>${label} <span class="soon-t">${DOORS.soon}</span></span>`);
  const teaser = `<div class="tease"><div><h3>Free account</h3><p>${esc(freeLine)}</p><p class="small">${leadOpen() ? '<a href="#email">Get the numbers by email</a>' : soon(DOORS.free.a, SITE.siteDoors.freeAccountUrl)}</p></div>
<div><h3>Pro</h3><p>${esc(proLine)}</p><p class="small">${proLink ? `<a href="${esc(withUtm(proLink, 'state', 'teaser'))}" rel="noopener">Go Pro on Facebook</a> · ` : ''}${soon('Go Pro on the site', SITE.siteDoors.proCheckoutUrl)}</p></div></div>`;

  const ms = ctx.data.matches.filter(m => m.jurisdiction === s.code && m.scope === 'allday').sort((a, b) => (a.slate_date < b.slate_date ? 1 : a.slate_date > b.slate_date ? -1 : a.rank - b.rank));
  return layout(ctx, {
    path: `/${s.slug}/`, type: 'state', crumbs: [[s.name, `/${s.slug}/`]], wide: true, sample: o.sample,
    title: `${s.name} ${s.game} results and statistics | HitMaster ZK6`,
    description: `${s.name} ${s.game} results, updated after every draw day, with the last 30 days of draws and digit counts.`,
    body: `<h1>${esc(h1)}</h1>
${info?.last_import_at ? `<p class="sub">Last updated ${esc(fmtStamp(info.last_import_at))} Eastern.</p>` : ''}
${info?.checked_through ? `<p>Checked against the state source through ${fmtDate(info.checked_through)}.</p>` : ''}
${s.code === 'OK' ? '<p>Evening draw on record. Midday draw not on record here.</p>' : ''}
<h2>Latest results</h2>
${latest || '<p>No result on record yet.</p>'}
${ref}
${todayCard(ctx, s)}
<nav class="jump" aria-label="On this page"><a href="#results">Results</a><a href="#glance">At a glance</a><a href="#record">Our record</a><a href="#how">How to read this page</a></nav>
<h2 id="results">Results</h2>
${resultsHtml}
${ref}
<h2 id="glance">At a glance</h2>
<p class="small">Last 30 days, through ${esc(fmtShortY(end))}.</p>
<p>These are counts of past draws. ${esc(VERBATIM.fairness)}</p>
${glance}
<h2>More ${esc(s.name)} statistics</h2>
${teaser}
<h2 id="record">On the record in ${esc(s.name)}</h2>
<p>Each date in the last 45 days that one of our six signals matched a ${esc(s.name)} draw.</p>
${ms.length ? `<table class="res"><tbody>${ms.map(m => `<tr><td>${fmtDay(m.slate_date)}</td><td>${signal(m.posted_order, m.match_type === 'straight' ? 'straight' : 'box', matchName(m))}</td><td>${labelOf(m)}, ${m.session}</td></tr>`).join('')}</tbody></table>` : `<p>No signal has matched a ${esc(s.name)} draw in the last 45 days.</p>`}
<h2 id="how">How to read this page</h2>
<ul class="list">${HOW_TO_READ.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`,
  });
}

const covers = (n: number) => (n >= STREAMS.length ? `Covers all ${STREAMS.length} games.` : `Covers ${n} of ${STREAMS.length} games.`);
const dateHref = (d: string) => `/results/${d}/`;
/** A date as a link to its date page, when that page exists (dates from the history start). */
const dateLink = (d: string, label = fmtDay(d)) => (d >= SITE.historyStart ? `<a href="${dateHref(d)}">${label}</a>` : label);
const byDraw = (a: ResultRow, b: ResultRow) => (a.draw_no ?? 1) - (b.draw_no ?? 1);
const listNames = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

/**
 * A date page (2.6, statistics ruling D3): every draw on record for one day,
 * grouped by part of the day, one line per stream. A stream that holds more
 * than one draw in that part of the day shows every result, unnamed.
 */
export function datePage(ctx: Ctx, date: string, results: ResultRow[], o: { sample?: boolean; prev?: string; next?: string } = {}): Page {
  const rs = results.filter(r => r.date_et === date);
  const n = games(rs);
  const cell = (r: ResultRow) => `<a class="nl" href="/number/${r.result_digits}/">${cellRow(r)}</a>`;
  const group = (session: 'midday' | 'evening') => {
    const mine = rs.filter(r => r.session === session);
    if (!mine.length) return '<p>No draw on record for this part of the day yet.</p>';
    const codes = [...new Set(mine.map(r => r.jurisdiction))].sort((a, b) => streamLabel(a).localeCompare(streamLabel(b)));
    const many = codes.filter(c => maxFor(c, session) > 1).map(c => streamByCode(c)?.name ?? c);
    return `${many.length ? `<p class="small">${esc(listNames(many))} ${many.length > 1 ? 'hold' : 'holds'} more than one draw in this part of the day. Each result is shown.</p>` : ''}
<table class="res"><tbody>${codes.map(c => `<tr><th scope="row">${esc(streamLabel(c))}</th><td>${mine.filter(r => r.jurisdiction === c).sort(byDraw).map(cell).join('')}</td></tr>`).join('')}</tbody></table>`;
  };
  const bySet = new Map<string, ResultRow[]>();
  for (const r of rs) bySet.set(r.result_digits, [...(bySet.get(r.result_digits) ?? []), r]);
  const multi = [...bySet.entries()].filter(([, v]) => v.length > 1).sort(([a], [b]) => (a < b ? -1 : 1));
  const nav = o.prev || o.next ? `<p>${o.prev ? `<a href="${dateHref(o.prev)}">${fmtDate(o.prev)}</a>` : ''}${o.prev && o.next ? ' &middot; ' : ''}${o.next ? `<a href="${dateHref(o.next)}">${fmtDate(o.next)}</a>` : ''}</p>` : '';
  return layout(ctx, {
    path: dateHref(date), type: 'date', crumbs: [[fmtDate(date), dateHref(date)]], wide: true, sample: o.sample,
    index: n >= SITE.indexableAtStreams,
    title: `${fmtDate(date)}: three-digit draws by state | HitMaster ZK6`,
    description: `Every three-digit draw on record for ${fmtDate(date)}, by state and session. ${covers(n)}`,
    body: `<h1>Three-digit draws for ${fmtDate(date)}</h1>
<p class="sub">${covers(n)}</p>
<h2>Midday draws</h2>
${group('midday')}
<p class="small">${esc(VERBATIM.reference)}</p>
<div class="wrap" style="margin-left:0">${askCard(ctx, 'date', 'We post six signals every morning and grade them against draws like these the same day.')}</div>
<h2>Evening draws</h2>
${group('evening')}
<p class="small">${esc(VERBATIM.reference)}</p>
${multi.length ? `<h2>Drew in more than one place</h2><table class="res"><tbody>${multi.map(([d, v]) => `<tr><td>${signal(d, 'plain', spaced(d))}</td><td>${v.map(r => `${esc(streamLabel(r.jurisdiction))} ${SESSION[r.session]}`).join(', ')}</td></tr>`).join('')}</tbody></table>` : ''}
${nav}`,
  });
}

/**
 * A number page (2.7, D3): where and when one combination drew, exact order and
 * any order, since the history start. Two lists and their plain counts; no
 * other statistic. Rows are in date order, newest first.
 * `rows` may be only the rows of this number's set; `coverage` is then the
 * count of streams on record over the whole period.
 */
export function numberPage(ctx: Ctx, nnn: string, rows: ResultRow[], o: { sample?: boolean; coverage?: number } = {}): Page {
  const sorted = nnn.split('').sort().join('');
  const since = rows.filter(r => r.date_et >= SITE.historyStart);
  const any = since.filter(r => r.result_digits.split('').sort().join('') === sorted)
    .sort((a, b) => (a.date_et !== b.date_et ? (a.date_et < b.date_et ? 1 : -1) : streamLabel(a.jurisdiction).localeCompare(streamLabel(b.jurisdiction)) || (a.session === b.session ? byDraw(a, b) : a.session === 'midday' ? -1 : 1)));
  const exact = any.filter(r => r.result_digits === nnn);
  const n = o.coverage ?? games(since);
  const dashed = nnn.split('').join('-');
  const times = (k: number) => (k === 1 ? '1 draw' : `${k} draws`);
  const table = (list: ResultRow[], cap: string, withResult: boolean) => list.length
    ? `<div class="tw"><table class="res"><caption class="small">${cap}</caption><thead><tr><th scope="col">Date</th><th scope="col">Where</th><th scope="col">Draw</th>${withResult ? '<th scope="col">Result</th>' : ''}</tr></thead><tbody>${list.map(r => `<tr><td>${dateLink(r.date_et, fmtShortY(r.date_et))}</td><td>${esc(streamByCode(r.jurisdiction)?.name ?? r.jurisdiction)}</td><td>${SESSION[r.session]}</td>${withResult ? `<td>${cellRow(r)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
    : '<p>None on record in the period shown.</p>';
  return layout(ctx, {
    path: `/number/${nnn}/`, type: 'number', crumbs: [[dashed, `/number/${nnn}/`]], wide: true, sample: o.sample,
    index: n >= SITE.indexableAtStreams,
    title: `${nnn}: every draw on record since ${SITE.historyStartLabel}`,
    description: `Where and when ${dashed} drew, by state and session, exact order and any order. On record since ${SITE.historyStartLabel}.`,
    body: `<div class="h1row"><h1>${dashed}: where and when it drew</h1><span class="hero">${signal(nnn, 'plain', spaced(nnn))}</span></div>
<p class="sub">On record since ${SITE.historyStartLabel}. ${covers(n)}</p>
<p>${esc(VERBATIM.fairness)}</p>
<h2>Drawn in this exact order</h2>
${table(exact, `${times(exact.length)} on record in the order ${dashed}.`, false)}
<div class="wrap" style="margin-left:0">${askCard(ctx, 'number', 'Following a number? We post six signals every morning and grade them in the open.', ["See today's six signals", '/today/'])}</div>
<h2>Drawn in any order</h2>
${table(any, `${times(any.length)} on record with the digits ${dashed} in any order.`, true)}
<p class="small">${esc(VERBATIM.reference)}</p>`,
  });
}

export { STREAMS };
