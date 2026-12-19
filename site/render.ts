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
import { FREE_TIME, PRO_TIME } from '../constants/openTimes';
import { OG_SITE_PATH, OG_SIZE, ogPath } from './og';
import { createHash } from 'crypto';
import { ANALYTICS_PRIVACY, TAG_LINE } from '../constants/analytics';
import { MEMBER_HELP_EMAIL } from '../constants/searchSite';
import { CONSENT_TEXT, CONSENT_VERSION, LIST_MAIL_LIVE, type SourcePage } from '../supabase/functions/_shared/webLead';
import { LEAD_COPY_NEXT, LIST_PRIVACY } from '../constants/leadCopyNext';
import { FIRST_DRAW_ET, SITE, withUtm, type PageType, type Scope } from './config';
import { VERBATIM } from './lint';
import { trimStyles } from './css';
import { WELCOME_BACK } from '../constants/searchSite';
import { LISTED_DRAWS, NEIGHBORS, PAGE_ONLY, PAGE_ONLY_LINE, STREAMS, allDraws, drawName, streamByCode, streamLabel, titleDraws, type Stream } from './streams';
import { HAND_ON, READ_ON, byHand, drawSpanET, partTime, scheduleRows, scheduleSource, timeAnswer } from './drawTimes';
import { PLAIN_HELP_BEFORE, PLAIN_HELP_LINK, PLAIN_HELP_URL, PLAIN_PRO_LINE, PRO_WEEK_TIMELINE } from '../constants/plainLines';
import { LADDER } from '../constants/ladder';
import { VIDEO_CSS, VIDEO_JS } from './videos';
import { SOCIAL_ICON_PATHS, VIDEO_COPY, YOUTUBE_SUBSCRIBE_URL, publicAccounts } from '../constants/social';
import type { BoardRow, MatchRow, ResultRow, SiteData } from './data';
import { RECORD_COPY, scoredSheet } from '../constants/recordCopy';
import { JOIN_HOST, MEMBER_APP_HOST } from '../constants/searchSite';
import { RECORD_CSS, RECORD_JS, dayHtml, publicBest, recordDays, rowsHtml, type RecordDay } from './recordSlate';
import { BEST_COPY as B } from '../constants/bestBoardCopy';
import { isProBoard } from '../lib/bestBoard';
import type { GradedTile } from '../lib/homeGraded';
import { ROW, ROW_COPY, daySpan } from '../lib/recordRows';
import { ZK30_CTA, zk30Js, zk30Stamp } from '../constants/zk30Copy';
import { maxFor } from '../lib/resultGuard';
import { COUNT_LABEL, countTools, type Part } from '../lib/countTools';
import { type Draw, STATS_CSS, MIN_DRAWS, NOT_ENOUGH, count, digitsTable, pairsTable } from './stats';
import { BOLT, LOCK, SYMBOLS, V3_CSS, V3_JS } from './v3';
import { HOME_OPEN_JS, OPEN_JS } from './openBoard';
import { lighter } from './css';
import { releaseInstant } from './data';
import { PAY_COPY, cryptoUrl } from '../constants/payCopy';
import { annualLine } from '../constants/proOffer';
import { SEARCH, SEARCH_QUESTIONS, akaOf, leadOf, partOf, predictionQuestion } from './keywords';

export interface Page { path: string; html: string; type: PageType; index: boolean; sample?: boolean; title: string; description: string; /** ISO instant or date of the page's own data (sitemap lastmod). */ lastmod?: string }
export interface Ctx {
  data: SiteData; today: string; publishedClock: string; noindex: boolean; analyticsToken?: string; /** GA-1: the operator's switch (ANALYTICS_LIVE). */ analytics?: boolean;
  /** A Pro Brief whose three boards have ALL passed public release, copied into the site. */
  proBrief?: { date: string; src: string };
  /** True once today's All-Day board has opened to Free (constants/openTimes.ts). */
  alldayDue?: boolean;
  /** PRO-WEEK-1: the launch offer's window was open at build time. The first door offers the Pro week. */
  proWeek?: boolean;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fmtDate = (d: string) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const fmtShortY = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const fmtDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

// ── Shared copy (Part 3.1) ──────────────────────────────────────────────────
/** OPEN-TIMES-1 §7: Pro's value line, said the same on the home page and /pro/. */
const VALUE = `Pro: all three boards at ${PRO_TIME}. Free: the All-Day board at ${FREE_TIME.allday}. Eastern time.`;
const COPY = {
  button: 'Join the free group on Facebook',
  note: 'Free. The board is posted there.',
  straight: 'STRAIGHT MATCH', straightExplain: 'Same three digits, same order.',
  box: 'BOX MATCH', boxExplain: 'Same three digits, any order.',
  release: FREE_TIME.allday,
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
.s-miss b{opacity:.62}
.lab{font-size:16px;line-height:20px;font-weight:700;min-height:20px;letter-spacing:.02em}
.stamp{margin:24px auto 24px;max-width:340px;text-align:center}.stamp::before{content:"";display:block;width:96px;height:2px;background:var(--violet);margin:0 auto 12px}
.center{text-align:center}
.btn{display:flex;align-items:center;justify-content:center;min-height:56px;padding:8px 20px;border-radius:14px;background:var(--gold);color:var(--ink);font-weight:700;text-decoration:none;text-align:center;width:100%;max-width:440px;margin:0 auto}
.tb{display:flex;align-items:center;justify-content:center;min-height:44px;margin:8px 0 0;font-weight:700;text-decoration:underline;text-align:center}
.note{text-align:center;margin:10px 0 0}
.first h1{font-size:24px;line-height:28px;margin:0 0 8px}.first .sub{font-size:15px;line-height:21px;margin:0 0 4px}.first .notice{margin:10px 0 0;font-weight:700}.first h2{font-size:18px;line-height:22px;margin:10px 0 0;text-align:center}
.board.b3{grid-template-columns:repeat(3,max-content);gap:10px 14px;margin:12px auto 4px}.b3 .sig{gap:4px}.hero.b3 .sig b{width:30px;height:38px;font-size:22px;border-radius:8px}.b3 .pick{gap:3px}.b3 .lab{font-size:11px;line-height:14px;min-height:14px;letter-spacing:0}
.first .stamp{margin:8px auto 12px;font-size:15px;line-height:21px;max-width:none}.first .stamp::before{margin-bottom:8px}.first .btn{min-height:52px}.first .note{margin-top:8px}
.proof{display:block;text-align:center;margin:14px 0 0;color:var(--paper);font-weight:700;font-size:16px;line-height:22px}.night{padding-top:16px}
a[href^=tel]{white-space:nowrap}.brief{margin:16px 0 0}.brief img{display:block;width:100%;height:auto;border-radius:14px}.brief figcaption{margin-top:8px}.doors{margin-bottom:28px}.sdoor{margin:12px 0 20px}.pwl{margin:10px 0 0}.wl{margin:10px 0 0}.wl a,.tlink{font-weight:700;text-decoration:underline}.plain{margin:10px 0 0;opacity:.85}.doors .btn{margin-top:12px}.btn.door{background:var(--paper);border:2px solid var(--ink)}.btn.soon{flex-direction:column;opacity:.6;cursor:default;border-style:dashed}.btn.soon small{font-weight:400;font-size:14px;line-height:18px}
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
footer nav a{display:inline-block;min-height:48px;line-height:48px;margin-right:18px}footer nav.sts{margin-top:8px}
.sticky{position:fixed;left:0;right:0;bottom:0;height:64px;background:var(--night);box-shadow:0 -2px 10px rgba(10,10,15,.35);display:flex;align-items:center;padding:0 16px;z-index:5}
.sticky{gap:8px}.sticky[hidden]{display:none}.sticky .btn{min-height:48px;margin:0;padding:4px 10px;max-width:none;font-size:15px;line-height:18px}.sticky .btn.app{flex:0 0 auto;width:auto;padding:4px 14px;white-space:nowrap}.sticky .tb{flex:1 1 0;min-width:0;min-height:48px;margin:0;font-size:15px;line-height:18px;color:var(--paper)}
.res.lat{table-layout:fixed;width:100%}.res.lat th,.res.lat td{padding:6px 0;vertical-align:middle;white-space:normal}.res.lat tbody tr{height:72px}.res.lat th:first-child{width:35%;padding-right:6px}.res.lat td:nth-child(2),.res.lat thead th:nth-child(2){padding-right:16px}.res.lat td:nth-child(3),.res.lat thead th:nth-child(3){padding-left:0;padding-right:16px}.res.lat tbody th{font-size:clamp(14px,4.4vw,18px);line-height:20px}.lat .gm,.lat .dt{display:block;font-weight:400;font-size:13px;line-height:17px;color:var(--small);white-space:nowrap}
.res.lat td .sig{display:flex;flex-wrap:nowrap;gap:3px;margin:0}.res.lat td .sig b{flex:0 1 34px;width:auto;min-width:0;height:36px;font-size:20px;border-radius:8px}.lat .dt{margin-top:3px;font-size:clamp(11px,3.5vw,13px)}.lat .none{font-size:20px;color:var(--small)}
.sample{background:var(--ink);color:var(--paper);text-align:center;font-weight:700;padding:6px}
@media (min-width:900px){body{font-size:19px;line-height:30px}h1{font-size:52px;line-height:56px}h2{font-size:32px;line-height:38px;margin-top:72px}h3{font-size:22px;line-height:28px}
.hero .sig b{width:64px;height:76px;font-size:56px}.hero.b3 .sig b{width:48px;height:60px;font-size:38px}.b3 .lab{font-size:14px;line-height:18px}.board.b3{gap:20px 32px}.first h1{font-size:40px;line-height:44px}.first .sub{font-size:18px;line-height:28px}.sig b{font-size:30px}.board{gap:32px 40px}.night{padding:48px 24px 72px}.sticky{display:none}}
@media (min-width:400px) and (max-width:899px){.hero .sig b{width:52px;height:68px;font-size:40px}.hero.b3 .sig b{width:32px;height:40px;font-size:23px}}
`.trim().replace(/\n/g, '') + V3_CSS + RECORD_CSS;
/** JOIN-PROOF-1: the record's one door. The join page reads ?src= and carries it on. */
const RECORD_JOIN = `https://${JOIN_HOST}/?src=record`;

/** The only script: sticky bar show/hide. */
/** 8d: a device whose member is signed in to the web app. Its first door, the header and the bottom bar say so; the offer's own line gives way. */
const ACCT_JS = String.raw`(function(){var d=document,l=d.querySelector('.top .t');if(!l||!/(?:^|; )hm_acct=m2\./.test(d.cookie)||/[?&]welcome\b/.test(location.search))return;var u=l.getAttribute('href');d.documentElement.classList.add('acct');[].forEach.call(d.querySelectorAll('.top .t,a[data-hero-btn],.sticky .app'),function(a){if(a.getAttribute('href')!==u&&!a.hasAttribute('data-open'))return;a.textContent='Open the web app';a.setAttribute('href',u);a.removeAttribute('data-open')});[].forEach.call(d.querySelectorAll('.wl a'),function(a){if(a.getAttribute('href')===u)a.parentNode.hidden=true})})();`;
const JS = `document.documentElement.classList.add('js');(function(){var d=document,s=d.querySelector('.sticky'),h=d.querySelector('[data-hero-btn]'),f=d.querySelector('footer'),hv=!!h,fv=false;function u(){if(s)s.hidden=hv||fv}if(!('IntersectionObserver'in window))return;if(s&&f){if(h)new IntersectionObserver(function(e){hv=e[0].isIntersecting;u()}).observe(h);new IntersectionObserver(function(e){fv=e[0].isIntersecting;u()}).observe(f)}})();`;

// ── The email box (MKT-109, Ledger order 2026-12-15) ───────────────────────────
// It stands where "Create a free account — Opening soon" stood, until accounts open.
// One box a page. Copy is Ledger's, word for word. The bot check (Cloudflare Turnstile) is the
// only outside script and loads when the visitor first touches the field, never with the page.
const LEAD = {
  // MKT-111 (Ledger 2026-12-15): the field under the board card. Words are Ledger's.
  /** CTA-2 item 7: asked once, optional, only where the page is not a state's own. */
  state: 'Your state (optional)', stateNone: 'Choose',
  field: 'Email address', button: 'Open all six, free', consent: CONSENT_TEXT,
  small: 'No password. No card.', // Ledger 12/15 2:57 PM: the consent line already says "Unsubscribe any time."; say it once
  door: 'or join the free group on Facebook',
  /** LAUNCH-1 3b, Ledger's words: the first door from the second welcome on. */
  again: 'Log in free. Your six stay open.',
  noScript: ['Turn on JavaScript to open all six, or ', 'join the free group on Facebook', '.'],
  done: LIST_MAIL_LIVE ? LEAD_COPY_NEXT.siteDone : "You're on the list. Today's numbers are on this page.",
  bad: "That doesn't look like an email address. Check it and try again.",
  fail: 'Something went wrong. Try again in a minute.',
} as const;
/** The privacy paragraph for the list (MKT-109 Part 3). Ruled 12/18 (CONSENT-WORDS-1); the join page carries the same one. */
const LEAD_PRIVACY_NOW = `If you put your email address in the box, we keep the address, the state or province you chose or were reading (if any), which page the box was on, a short tag from the link that brought you (if it had one), the wording you agreed to, and the date and time. ${LIST_PRIVACY.why.replace('For one purpose: ', 'We keep it for one purpose: ')} ${LIST_PRIVACY.delivery} The box runs a bot check by Cloudflare when you use it, which may set a cookie of its own, and for one day we keep a scrambled form of your network address that cannot be read back, to stop repeat sign-ups. ${LIST_PRIVACY.remove}`;
/** MKT-110 C2 draft: the same paragraph for the day email is sent (LIST_MAIL_LIVE). */
const LEAD_PRIVACY_NEXT = `If you put your email address in the box, we keep the address, the state or province you chose or were reading (if any), which page the box was on, a short tag from the link that brought you (if it had one), the wording you agreed to, and the date and time. ${LEAD_COPY_NEXT.why.replace('For one purpose: ', 'We keep it for one purpose: ')} ${LEAD_COPY_NEXT.delivery} The box runs a bot check by Cloudflare when you use it, which may set a cookie of its own, and for one day we keep a scrambled form of your network address that cannot be read back, to stop repeat sign-ups. ${LEAD_COPY_NEXT.remove}`;
export const leadPrivacy = (live: boolean = LIST_MAIL_LIVE) => (live ? LEAD_PRIVACY_NEXT : LEAD_PRIVACY_NOW);
export const LEAD_PRIVACY = leadPrivacy();
/** Shown only while accounts are not open (the box replaces that door) AND the build was handed a bot-check key. No key = the pages stay as they were. */
export const leadOpen = () => !!SITE.lead.siteKey;
/**
 * CTA-2 item 6 (Ledger 12/16 11:13 PM): the state page's email box speaks to the moment, by the visitor's own clock in Eastern.
 *   before  today's board is on this page and the state's first draw has not run   "See today's six for {state}"
 *   after   from the first draw on        "Email me {state} results"      ONLY while list mail is on: it promises an email
 *   night   10 PM to 6 AM                 "Get last night's results ..."  ONLY while list mail is on
 * Anything else, and scripts off: the standing words. A state with no full set of times on file uses the day's earliest bet cutoff for
 * "before" and has no "after". Counted apart: a sign-up with no ?src= of its own carries the moment as its source tag.
 * LEDGER CHECK: "after" and "night" wait for list mail, because no email is sent yet.
 */
export const MOMENTS = {
  before: { tag: 'm_before', h: (s: Stream) => `See today's ${s.game === 'Cash 3' ? 'Cash 3 ' : ''}six for ${s.name}`, b: (s: Stream) => `See today's ${s.game === 'Cash 3' ? 'Cash 3 ' : ''}six`, p: 'Posted this morning. Free by email.' },
  after: { tag: 'm_after', h: (s: Stream) => `Email me ${s.name} results`, b: () => 'Email me the results', p: 'Every draw, every day. Free.' },
  night: { tag: 'm_night', h: () => "Get last night's results and today's six", b: () => 'Email me both', p: 'In your inbox.' },
} as const;
export function momentsOf(ctx: Ctx, s: Stream, mail: boolean = LIST_MAIL_LIVE) {
  const x = drawSpanET(s.code, new Date(ctx.today + 'T17:00:00Z')), w = (k: keyof typeof MOMENTS) => [MOMENTS[k].tag, MOMENTS[k].h(s), MOMENTS[k].b(s), MOMENTS[k].p];
  return { f: x ? x.first : beforeLimit(ctx.today, ctx.data.cutoffs), before: w('before'), ...(mail ? { ...(x ? { after: w('after') } : {}), night: w('night') } : {}) };
}
/**
 * SEO-2 step 1 (Ledger 12/17 11:30 PM): the page's own script is ONE shared file, not up to 9.6 KB inside every page. A state page
 * had 1.4 KB of room under the 60 KB mark; this gives back about 8 KB a page, and a returning reader's browser already holds the file.
 * Inline stays only what must run before the first paint: the `js` class, the header's account link and the sticky bar (1.3 KB).
 * Each part runs only on a page that carries its mark, exactly as the build chose before. The address carries the file's own
 * fingerprint, so a changed file is a new address and the old one can be kept for a year.
 */
/**
 * CONTENT-LEDGER-1 part B: the FIRST source wins. The tag a visitor arrives with is kept in this browser once, for 90 days, and goes with an
 * email sign-up (LEAD_JS) and on the links to the join page and the web app. An invite is a person's own link, so it is the one thing that
 * replaces it. A browser that asks not to be tracked keeps nothing: the tag then lives for that one page only.
 */
export const SRC_DAYS = 90;
export const SRC_JS = String.raw`(function(){var d=document,n=navigator,K='hm_src',ok=/^[A-Za-z0-9_]{1,24}$/,q=new URLSearchParams(location.search),v=q.get('src')||'',o='';if(!ok.test(v))v=[q.get('utm_source'),q.get('utm_medium')].filter(Boolean).join('_').replace(/\W/g,'_').slice(0,24);try{var s=(localStorage.getItem(K)||'').split('|');if(ok.test(s[0])&&+s[1]>Date.now()-${SRC_DAYS}*864e5)o=s[0]}catch(e){}if(v&&(!o||/^inv_/.test(v))){o=v;if(n.globalPrivacyControl!==true&&n.doNotTrack!=='1')try{localStorage.setItem(K,v+'|'+Date.now())}catch(e){}}if(!o)return;window.hmSrc=o;[].forEach.call(d.querySelectorAll('a[href^="https://${JOIN_HOST}/"],a[href^="https://${MEMBER_APP_HOST}/"]'),function(a){var u=new URL(a.href);u.searchParams.set('src',o);a.setAttribute('href',u.toString())})})();`;
/**
 * PRO7 hotfix: an address that looks like one of ours is never a dead end. Capitals or a full stop after it: the right address. Letters and 4 digits we do not
 * know: the sign-up page, with the code kept as the first source (`unknown_xx1219`). The host's own rules cannot match a pattern, so the page does it.
 */
export const LOST_JS = String.raw`(function(){var p=location.pathname.slice(1),c=p.toLowerCase().replace(/[^a-z0-9]+$/,'');if(!/^(pro7|ig|yt|[a-z]{1,8}\d{4})$/.test(c))return;if(c!==p.replace(/\/$/,''))location.replace('/'+c);else if(/\d{4}$/.test(c))location.replace('https://${JOIN_HOST}/login/?src=unknown_'+c)})();`;
const part = (mark: string, js: string) => `if(document.querySelector('${mark}')){${js}}`;
export const pageJs = (): string => [part('[data-lost]', LOST_JS), SRC_JS, part('[data-vid]', VIDEO_JS), part('[data-card],[data-gate]', V3_JS), part('[data-bo]', OPEN_JS + HOME_OPEN_JS), part('form[data-lead]', LEAD_JS), part('form[data-mo]', MOMENT_JS), part('[data-rk]', RECORD_JS), part('[data-zk]', zk30Js(ZK30_CTA.site))].join('\n') + '\n';
export const PAGE_JS_FILE = 'hm.js';
let lineMemo = '';
export const pageJsLine = (): string => (lineMemo ||= `<script defer src="/${PAGE_JS_FILE}?v=${createHash('sha256').update(pageJs()).digest('hex').slice(0, 8)}"></script>`);
const MOMENT_JS = String.raw`(function(){var d=document,f=d.querySelector('form[data-mo]');if(!f)return;var M;try{M=JSON.parse(f.getAttribute('data-mo'))}catch(e){return}var h=f.querySelector('.moh'),p=f.querySelector('.mop'),b=f.querySelector('button'),c=d.querySelector('[data-card]'),std=b.textContent;function go(){var q={};new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).forEach(function(x){q[x.type]=x.value});var m=+q.hour*60+ +q.minute,t=c&&c.querySelector('[data-board="allday:'+q.year+'-'+q.month+'-'+q.day+'"]'),k=t&&m<M.f&&c.getAttribute('data-st')==='b'?M.before:(m>=1320||m<360)?M.night:m>=M.f?M.after:null;f.setAttribute('data-mt',k?k[0]:'m_plain');h.hidden=p.hidden=!k;h.textContent=k?k[1]:'';p.textContent=k?k[3]:'';b.textContent=k?k[2]:std}go();setInterval(go,60000);if(c&&window.MutationObserver)new MutationObserver(go).observe(c,{attributes:true,attributeFilter:['data-st']})})();`;
/** The field and its button (one a page). Scripts off: the one ruled line stands in its place (Q1). */
export function emailBox(ctx: Ctx, page: SourcePage, type: PageType, o: { stream?: Stream; door?: boolean } = {}): string {
  const fb = esc(freeUrl(ctx, type, 'door2'));
  // Ledger 12/16 11:02 PM A3: on a state page the door above is the one filled button; this one is drawn in outline.
  const cls = o.stream || o.door ? 'btn o' : 'btn';
  if (!leadOpen() && o.door) return '';   // FIX-2: the door above already carries the Facebook group
  if (!leadOpen()) return `<a class="${cls}" data-hero-btn href="${esc(freeUrl(ctx, type, 'hero'))}" rel="noopener">${COPY.button}</a>\n<p class="note small">${COPY.note}</p>`;
  const app = SITE.siteDoors.freeAccountUrl;
  return `<div class="lead v3" id="email">
${app ? `<p class="agn wl small"><a href="${esc(app)}">${LEAD.again}</a></p>\n` : ''}<form class="leadf" data-lead="${page}"${o.stream ? ` data-stream="${esc(o.stream.slug)}" data-mo="${esc(JSON.stringify(momentsOf(ctx, o.stream)))}"` : ''} data-consent="${CONSENT_VERSION}" data-ep="${esc(SITE.lead.endpoint)}" data-key="${esc(SITE.lead.siteKey)}" data-bad="${esc(LEAD.bad)}" data-fail="${esc(LEAD.fail)}" novalidate>${o.stream ? '\n<p class="moh" hidden></p><p class="mop small" hidden></p>' : ''}
<label for="lead-e">${LEAD.field}</label>
<input id="lead-e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
${o.stream ? '' : `<label for="lead-s">${LEAD.state}</label>
<select id="lead-s"><option value="">${LEAD.stateNone}</option>${[...STREAMS].sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('')}</select>
`}<div data-ts></div>
<button class="${cls}" data-hero-btn type="submit">${LEAD.button}</button>
<p class="lead-msg" role="alert" hidden></p>
${o.door ? '' : `<p class="door2 small"><a href="${fb}" rel="noopener">${LEAD.door}</a></p>\n`}</form>
<noscript><p class="ns">${LEAD.noScript[0]}<a href="${fb}" rel="noopener">${LEAD.noScript[1]}</a>${LEAD.noScript[2]}</p></noscript>
<p class="note small lcons">${esc(LEAD.consent)} ${LEAD.small}</p>
<p class="lead-done" role="status" tabindex="-1" hidden>${esc(LEAD.done)}</p></div>`;
}
const LEAD_JS = String.raw`(function(){var d=document,f=d.querySelector('form[data-lead]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},ep=g('data-ep'),key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.lead-msg'),done=f.parentNode.querySelector('.lead-done'),btn=f.querySelector('button'),inp=f.querySelector('input'),se=f.querySelector('select'),tok='',wid=null,want=false,q='';try{q=new URLSearchParams(location.search).get('src')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'';function say(t){msg.textContent=t;msg.hidden=!t}function sl(){return g('data-stream')||(se&&se.value)||null}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want){want=false;btn.disabled=false;say(g('data-fail'))}}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want){want=false;btn.disabled=false;say(g('data-fail'))}};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(ep,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),page:g('data-lead'),stream:sl(),src:window.hmSrc||src||g('data-mt')||null,consent:g('data-consent'),token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){window.hmv&&hmv('join_submit');f.hidden=true;var sh=function(){done.hidden=false;done.focus()};if(j.token&&window.hmIn){window.hmDone=sh;window.hmIn(j.token,sl()||'')}else sh()}else{say(j&&j.error==='email'?g('data-bad'):g('data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!ep||!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}})})();`;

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
  free: { heading: "Get tomorrow's numbers free", a: 'Create a free account', b: COPY.button, note: 'Same six numbers either way.' },
  pro: { heading: 'Pro: all three boards before the draws' },   // PAY-2: the doors are payDoors()
  soon: 'Opening soon',
} as const;
export function freeDoors(ctx: Ctx, type: PageType, level: 'h1' | 'h2' = 'h2'): string {
  return `<section class="doors"><${level}>${esc(DOORS.free.heading)}</${level}>
${boardCard(ctx, type === 'free' ? 'site_free' : 'site_home', type)}
<p class="note small">${DOORS.free.note}</p></section>`;
}
/**
 * ORDER PAY-2: every Pro offer = ONE main button (card, through Facebook) + the card line, then ONE text link
 * "or pay with crypto" only while payments are live (PAYMENTS_LIVE and a checkout address). Until then it is not drawn.
 */
export function payDoors(ctx: Ctx, campaign: string, place: PageType = 'pro', cls = 'btn pro'): string {
  const link = ctx.data.config.social_pro_url, crypto = cryptoUrl(SITE.siteDoors.proCheckoutUrl);
  return `${link ? `<a class="${cls}" data-pro href="${esc(withUtm(link, place, campaign))}" rel="noopener">${esc(PAY_COPY.main)}</a>
<p class="note small">${esc(PAY_COPY.cardLine)}</p>` : ''}${crypto ? `
<p class="center"><a class="tlink" href="${esc(crypto)}">${esc(PAY_COPY.crypto)}</a></p>
<p class="note small">${esc(annualLine(crypto)!)}</p>` : ''}`;
}
export function proDoors(ctx: Ctx, level: 'h1' | 'h2' = 'h2'): string {
  const price = ctx.data.config.pro_price_display;
  return `<section class="doors"><${level}>${esc(DOORS.pro.heading)}</${level}>
<p>Midday, Evening and All-Day.${price ? ` ${esc(price)}.` : ''}</p>
${payDoors(ctx, 'doors')}
${PLAIN_HTML}</section>`;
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

// MKT-111 header, footer band and covered-numbers bar. Words are Ledger's.
const HEADER = { since: 'On the record', login: 'Log in' } as const;
const FOOTER = { line: 'Six signals a day. Every match and every miss on the record.' } as const;
/** The bottom bar: two doors, the web app first, the same on every page that carries it (SITE-FIX-1, item 2). */
const STICKY = { app: 'Log in free' } as const;

// ── Layout (2.1, 2.10) ──────────────────────────────────────────────────────
interface LayoutIn {
  path: string; type: PageType; title: string; description: string; crumbs?: [string, string][];
  hero?: string; /** less room under the hero */ tight?: boolean; body: string; index?: boolean; sticky?: boolean; /** the bottom bar's one button, in place of the two doors */ bar?: string; wide?: boolean; sample?: boolean;
  /** SEO-2 A: the page's visible questions and answers, as plain text, for the questions markup. Never a question the page does not show. */
  faq?: [string, string][];
  /** SEO-2 C: this page's own share picture (a path of the build). Without it the page carries the site's general one. */
  og?: string | null;
  /** MKT-111: the board card's state on this page (a, b, d, e). Pages with a card get the covered-numbers bar. */
  st?: string;
  /** SEO order 6: the instant (or, for a page of fixed words, the date) the page's own data was last stored. Printed and used as lastmod. */
  updated?: string;
  /** RECORD-2 Part 5: the state this page is about, so its ZK30 stamp opens with that outline. */
  zk?: string;
}
/** Class on every SOFT-gated block: in the page for everyone, opened in place for a member. Named by the paywalled-content markup. */
export const GATED_CLASS = 'mg';
/** The date the fixed-word pages were last revised. */
const REVISED = '2026-12-15';
/** "Updated Dec 15, 7:42 PM Eastern" from a stored instant; a date alone for a page of fixed words. */
const fmtUpdated = (v: string) => (v.length <= 10
  ? `Updated ${new Date(v + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })}`
  : `Updated ${new Date(v).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} Eastern`);
/** When the site's data last changed: the latest import of any stream, or the latest board set, whichever is later. */
function dataAt(ctx: Ctx): string | undefined {
  const xs = [...(ctx.data.streams ?? []).map(x => x.last_import_at), ...ctx.data.boards.map(b => b.board_set_at)].filter((x): x is string => !!x).map(x => new Date(x).toISOString()).sort();
  return xs[xs.length - 1];
}
/**
 * When these very rows last changed: the sitemap's date, and the Updated line, of a number or a date page. A database whose view does not carry
 * the stored time yet gives the last draw day; a number never drawn has the day its fixed words were last revised.
 */
const rowsAt = (rows: ResultRow[]): string => { const t = rows.reduce((m, r) => Math.max(m, r.stored_at ? Date.parse(r.stored_at) : 0), 0); return t ? new Date(t).toISOString() : rows.reduce((m, r) => (r.date_et > m ? r.date_et : m), '') || REVISED; };
const streamAt = (ctx: Ctx, code: string) => { const v = ctx.data.streams?.find(x => x.jurisdiction === code)?.last_import_at; return v ? new Date(v).toISOString() : dataAt(ctx); };
/** The streams whose state page is built: the ones with a result on record. A link is never written to a page that is not there. */
const OPEN = new WeakMap<SiteData, Stream[]>();
/** MD-PAGE-01: page-only states with a result on record, so with a page. Never part of openStreams: no count, list or record line reads this. */
export const pageOnlyOpen = (ctx: Ctx): Stream[] => PAGE_ONLY.filter(x => (ctx.data.pageOnly ?? []).some(r => r.jurisdiction === x.code));
function openStreams(ctx: Ctx): Stream[] {
  let v = OPEN.get(ctx.data);
  if (!v) { const have = new Set(ctx.data.results.map(r => r.jurisdiction)); v = STREAMS.filter(x => have.has(x.code)); OPEN.set(ctx.data, v); }
  return v;
}
/** MKT-114 S3a: our accounts, small, in every footer. Plain links; our own line icons. */
const SOCIAL_ROW = `<nav class="soc" aria-label="HitMaster elsewhere">${publicAccounts().map(a => `<a href="${a.url}" target="_blank" rel="noopener" aria-label="${a.name} (new tab)"><svg><use href="/soc.svg#${a.icon}"/></svg></a>`).join('')}</nav>`;
/** The icons, one small file the browser keeps, so a state page near its size limit does not carry them. */
export const SOCIAL_SPRITE = `<svg xmlns="http://www.w3.org/2000/svg">${publicAccounts().map(a => `<symbol id="${a.icon}" viewBox="0 0 24 24"><path d="${SOCIAL_ICON_PATHS[a.icon]}"/></symbol>`).join('')}</svg>`;
/**
 * CTA-2 item 5: ONE filled button per page. The page's own main button (data-hero-btn) keeps its fill, or the first button when none is
 * marked; every other link becomes a text link and every other form control an outline. Applied here, to every page, so no page can
 * grow a second one. The bar at the foot shows only while the main button is off screen; its second door is a text link.
 */
const BTN = /<(a|button)\b([^>]*?)class="([^"]*)"([^>]*)>/g;
const isBtn = (cls: string) => cls.split(' ').includes('btn');
export function oneButton(html: string): string {
  const all = [...html.matchAll(BTN)].filter(m => isBtn(m[3]));
  if (!all.length) return html;
  const main = all.find(m => m[0].includes('data-hero-btn')) ?? all[0];
  return html.replace(BTN, (m0, tag: string, a: string, cls: string, b: string, at: number) => {
    if (!isBtn(cls)) return m0;
    const rest = cls.split(' ').filter(c => c !== 'o' && c !== 'pro' && c !== 'btn');
    const out = at === main.index ? ['btn', ...rest] : tag === 'a' ? ['tb', ...rest] : ['btn', 'o', ...rest];
    return `<${tag}${a}class="${out.join(' ')}"${b}>`;
  });
}

function layout(ctx: Ctx, raw: LayoutIn): Page {
  const CUT = '<!--cut-->', [hero, body] = oneButton(`${raw.hero ?? ''}${CUT}${raw.body}`).split(CUT);
  const p: LayoutIn = { ...raw, hero: raw.hero === undefined ? undefined : hero, body };
  const canonical = SITE.origin + p.path;
  const index = (p.index ?? true) && !ctx.noindex && !p.sample;
  const crumbs = [['Home', '/'] as [string, string], ...(p.crumbs ?? [])];
  const all = (p.hero ?? '') + p.body;
  // SEO order 1 and 2. Home: WebSite and Organization. Every other page: its breadcrumb. A page with a SOFT-gated block:
  // the paywalled-content markup naming that block's class. The HARD gate (numbers 2 to 6) has no markup and no content.
  const gated = new RegExp(`class="[^"]*\\b${GATED_CLASS}\\b`).test(all);
  const ld: object[] = p.type === 'home' ? [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: SITE.origin + '/' },
    { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.origin + '/', logo: SITE.origin + '/anchor.jpg', contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: MEMBER_HELP_EMAIL }, sameAs: publicAccounts().filter(a => a.profile).map(a => a.url) },
  ] : [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE.origin + href })) },
  ];
  if (gated) ld.push({ '@context': 'https://schema.org', '@type': 'WebPage', url: canonical, name: p.title, isAccessibleForFree: false, hasPart: [{ '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: `.${GATED_CLASS}` }] });
  if (p.faq?.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const upd = p.updated && !all.includes('class="upd') ? `<p class="upd small">${esc(fmtUpdated(p.updated))}</p>\n` : '';
  const beacon = ctx.analyticsToken
    ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${esc(ctx.analyticsToken)}"}'></script>` : '';
  const app = SITE.siteDoors.freeAccountUrl;
  const sticky = p.sticky === false ? '' : p.bar ? `<div class="sticky" hidden>${p.bar}</div>`
    : `<div class="sticky" hidden>${app ? `<a class="btn app" href="${esc(app)}">${STICKY.app}</a>` : ''}<a class="${app ? 'tb' : 'btn'}" href="${esc(freeUrl(ctx, p.type, 'sticky'))}" rel="noopener">${COPY.button}</a></div>`;
  // SEO-2 step 1: the parts of the shared script this page's marks call for. Their words keep the same style rules as when they were inline.
  const shared = `${all.includes('data-vid=') ? VIDEO_JS : ''}${all.includes('data-card') || all.includes('data-gate') ? V3_JS : ''}${all.includes('data-lead=') ? LEAD_JS : ''}${all.includes('data-mo=') ? MOMENT_JS : ''}${all.includes('data-rk=') ? RECORD_JS : ''}`;
  const html = `<!doctype html>
<html lang="en"${p.st ? ` data-st="${p.st}"` : ''}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${esc(canonical)}">
${index ? '' : '<meta name="robots" content="noindex">\n'}<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${SITE.origin}${p.og ?? OG_SITE_PATH}"><meta property="og:image:width" content="${OG_SIZE.width}"><meta property="og:image:height" content="${OG_SIZE.height}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${p.hero ? '<link rel="preload" href="/fonts/atkinson-700.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/jetbrains-mono-700-subset.woff2" as="font" type="font/woff2" crossorigin>\n' : ''}<style>${CSS}${p.body.includes('data-vid=') ? VIDEO_CSS : ''}</style>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head><body>
${p.sample ? '<div class="sample">SAMPLE — made-up rows, not a real page</div>\n' : ''}${SYMBOLS}<header class="top"><a href="/"><img src="/anchor.jpg" alt="" width="40" height="40"><span class="w">HitMaster ZK6<small class="mono">${HEADER.since}</small></span></a>${SITE.siteDoors.freeAccountUrl ? `<a class="t" href="${esc(SITE.siteDoors.freeAccountUrl)}">${HEADER.login}</a>` : ''}</header>
${all.includes('data-zk=') ? '' : `<div class="zkf">${zk30Stamp(p.type, p.zk)}</div>\n`}${p.hero ? `<div class="night${p.tight ? ' tn' : ''}"><div class="${p.tight ? 'wide' : 'wrap'}">${p.hero}</div></div>\n` : ''}<main class="paper"><div class="${p.wide ? 'wide' : 'wrap'}">
${p.body}
${upd}</div></main>
<footer><div class="wrap">
<p class="ft">${BOLT}${FOOTER.line}</p>
<p>${esc(VERBATIM.definition)}</p>
<nav aria-label="Site"><a href="/today/">Today</a><a href="/results/">Results</a><a href="/record/">The record</a><a href="/how-it-works/">How it works</a><a href="/how-we-grade/">How we grade</a><a href="/about/">About</a><a href="/free/">Free group</a><a href="/pro/">Pro</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav>
${openStreams(ctx).length ? `<nav class="sts" aria-label="Results by state">${openStreams(ctx).map(x => `<a href="/${x.slug}/">${esc(`${x.name} ${x.game}`)}</a>`).join('')}</nav>` : ''}
${SOCIAL_ROW}
<p>${esc(VERBATIM.notAffiliated)} ${esc(VERBATIM.reference)} ${esc(VERBATIM.helpline)}</p>
<p>${esc(VERBATIM.short)}</p>
</div></footer>
${sticky}
<script data-hm>${SITE.siteDoors.freeAccountUrl ? ACCT_JS : ''}${JS}</script>
${pageJsLine()}${ctx.analytics ? '\n' + TAG_LINE : ''}
${beacon}</body></html>
`;
  return { path: p.path, html: lighter(trimStyles(html, shared)), type: p.type, index, sample: p.sample, title: p.title, description: p.description, lastmod: p.updated };
}

// ── The hero board and its four states (3.3) ────────────────────────────────
interface Shown { date: string; isToday: boolean; final: boolean; rows: BoardRow[]; matches: MatchRow[] }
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
/**
 * Ledger 2026-12-16, 10:35 AM: every graded board counts and no page says when a late one was set. A board that came after a draw
 * shows no time; the pages that say what stood before a draw (the stand-in card, the proof) use on-time boards only.
 */
export const onTime = (rows: BoardRow[], cutoffs?: { cutoff_et: string; no_sunday: boolean }[]): boolean => !rows.some(r => r.after_draw) && boardSetAt(rows, cutoffs)?.before !== false;
// ── The board card (MKT-111, Ledger 2026-12-15): one number open, email opens six ──
// States: a = not posted yet today (yesterday's graded board stands in); b = posted, one open, five covered;
// c = a member's device, all six (painted by the page script from site-board, never built into a page);
// d = the day is fully graded, all six open to everyone with their marks; e = no board was posted today.
// The open number is the one POSTED 1ST. It is never called top, best or first choice.
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'] as const;
const CARD = {
  title: 'All-Day board',
  notYet: `Today's board opens to Free at ${COPY.release} Eastern.`,
  notPosted: 'No board was posted today.',
  yesterday: "Yesterday's board, graded",
  covered: 'Free members',
  setBefore: "Set {t} Eastern, before the day's draws.",
  set: 'Set {t} Eastern.',
  graded: 'Set {t} Eastern. Graded after the draws.', gradedOnly: 'Graded after the draws.',
  stateBefore: (state: string) => `Set before today's ${state} draws. {open}`,
  stateSet: 'Set {t} Eastern. {open}', stateOpen: '{open}',
  memberBefore: (state: string) => `Set before today's ${state} draws.`,
} as const;
function openTile(r: BoardRow, m: MatchRow | undefined, graded: boolean): string {
  const name = `Number posted ${ORD[r.rank - 1]}: ${spaced(r.posted_order)}${m ? `, ${m.match_type} match in ${streamLabel(m.jurisdiction)} ${m.session}` : graded ? ', no match' : ''}`;
  const cls = m ? (m.match_type === 'straight' ? ' st' : ' bx') : graded ? ' ms' : '';
  const under = m ? labelOf(m) : graded ? '' : r.energy ? `Energy ${Math.round(r.energy)}` : '';
  return `<div class="tl${cls}" role="img" aria-label="${esc(name)}"><i>#${r.rank}</i><b>${esc(r.posted_order)}</b><u>${under}</u></div>`;
}
/** A covered tile: three blank blocks, the lock and its label. No digit, blurred or otherwise, is in it. */
const coveredTile = (n: number) => `<div class="tl cv"><span class="vh">Number posted ${ORD[n - 1]}, covered.</span><i>#${n}</i><b><s></s><s></s><s></s></b><u>${LOCK}${CARD.covered}</u></div>`;
function tiles(s: Shown): string {
  // Belt and braces: the loader already dropped rows 2 to 6 of an ungraded board (site/data.ts hardGate).
  // Before the day is final it holds the 1st and any number that has made a straight match (the one exception).
  const open = s.final ? s.rows : s.rows.filter(r => r.rank === 1 || s.matches.some(m => m.rank === r.rank && m.match_type === 'straight'));
  return `<div class="tiles" data-tiles data-board="allday:${s.date}">${[1, 2, 3, 4, 5, 6].map(n => {
    const r = open.find(x => x.rank === n);
    return r ? openTile(r, best(s.matches, n), s.final) : coveredTile(n);
  }).join('')}</div>`;
}
const cardHead = (s: Shown | null, set: SetAt | null, today: string) =>
  `<p class="bh"><span>${CARD.title}</span><b data-bt>${esc(`${set?.before ? `${set.clock} · ` : ''}${fmtShort(s ? s.date : today)}`)}</b></p>`;
interface CardState { st: 'a' | 'b' | 'd' | 'e'; today: Shown | null; last: Shown | null }
function shownOn(ctx: Ctx, date: string): Shown {
  const final = isFinal(ctx.data, date, 'allday');
  const all = matchesFor(ctx.data, date, 'allday');
  return { date, isToday: date === ctx.today, final, rows: rowsFor(ctx.data, date, 'allday'), matches: final ? all : all.filter(m => m.match_type === 'straight' && !m.after_draw) };
}
export function cardState(ctx: Ctx): CardState {
  const dates = boardDates(ctx.data, 'allday');
  const lastDate = dates.filter(d => d < ctx.today && isFinal(ctx.data, d, 'allday') && onTime(rowsFor(ctx.data, d, 'allday'), ctx.data.cutoffs)).pop();
  const last = lastDate ? shownOn(ctx, lastDate) : null;
  if (dates.includes(ctx.today)) { const today = shownOn(ctx, ctx.today); return { st: today.final ? 'd' : 'b', today, last }; }
  return { st: ctx.alldayDue ? 'e' : 'a', today: null, last };
}
export function boardCard(ctx: Ctx, page: SourcePage, type: PageType, o: { stream?: Stream; door?: boolean } = {}): string {
  const k = cardState(ctx);
  const shown = k.today ?? (k.st === 'a' ? k.last : null);
  const set = shown ? boardSetAt(shown.rows, ctx.data.cutoffs) : null;
  // Ledger 9:36 PM: a page-only state has no graded record, so its card says when the board was set and nothing about that state's draws.
  const po = !!o.stream?.pageOnly;
  // l1, m1 = the board is on time; l0, m0 = it is not, and no time is said.
  // A1 (Ledger 12/16 11:02 PM): the open/covered words come from coveredN, the same figure as the "{n} of today's 6 are covered" line.
  const ol = openLine(coveredN(k.today));
  const l1 = (po ? CARD.stateSet : o.stream ? CARD.stateBefore(o.stream.name) : CARD.setBefore).replace('{open}', ol), l0 = o.stream ? CARD.stateOpen.replace('{open}', ol) : '';
  const m1 = po ? CARD.set : o.stream ? CARD.memberBefore(o.stream.name) : CARD.setBefore;
  const stampText = shown && set ? (shown.final ? (set.before ? (po ? CARD.set : CARD.graded) : po ? '' : CARD.gradedOnly) : set.before ? l1 : l0).replace('{t}', set.clock) : '';
  const old = k.st === 'a' || k.st === 'e';
  const label = k.last && k.last.date === dayBefore(ctx.today) ? CARD.yesterday : k.last ? `The board for ${fmtShort(k.last.date)}, graded` : ''; // Ledger 2:57 PM: never "Yesterday's" unless it is
  return `<section class="bc" data-card data-st="${k.st}" data-day="${ctx.today}" data-rel="${releaseInstant(ctx.today, 'allday').getTime()}" data-ep="${esc(SITE.lead.boardEndpoint)}" data-l1="${esc(l1)}" data-l0="${esc(l0)}" data-m1="${esc(m1)}" data-m0="">
<div class="bcard">${cardHead(shown, set, ctx.today)}
${old ? `<p class="bn" data-old>${k.st === 'a' ? CARD.notYet : CARD.notPosted}</p>` : ''}${k.st === 'a' && shown ? `<p class="by mono" data-old>${esc(label)}</p>` : ''}
${shown ? tiles(shown) : '<div class="tiles" data-tiles></div>'}${old ? `<template>${coveredTile(2)}</template>` : ''}</div>
<p class="stamp" data-stamp${stampText ? '' : ' hidden'}>${esc(stampText)}</p>
${leadOpen() ? `<p class="covl"><span>${BOLT}${coveredLine(k.today)}</span><a class="tlink" href="#email" data-open>${WELCOME.open}</a></p>` : ''}
${o.door ? searchDoor(ctx, type) : ''}${emailBox(ctx, page, type, o)}</section>`;
}
/** How many of today's six are still covered: 5, less any number already opened by a straight match. ONE figure for every line that says it. */
export const coveredN = (s: Shown | null): number => (s && !s.final ? 6 - new Set([1, ...s.matches.filter(m => m.match_type === 'straight').map(m => m.rank)]).size : 5);
/** "5 of today's 6 are covered" (Ledger 12/16 11:02 PM A1: from coveredN, always agreeing with openLine). */
const coveredLine = (s: Shown | null) => WELCOME.covered.replace('5', String(coveredN(s)));
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];
/** "One is open; your email opens the other five." from the same figure: open = 6 - covered. */
export const openLine = (covered: number): string => {
  const open = 6 - covered, cap = (w: string) => w[0].toUpperCase() + w.slice(1);
  return `${cap(WORDS[open])} ${open === 1 ? 'is' : 'are'} open; your email opens the other ${WORDS[covered]}.`;
};
const gateRow = (label: string, id: string) => `<button class="grow" type="button" data-gate aria-expanded="false" aria-controls="${id}"><span>${esc(label)}</span><span class="tag">${LOCK}Free members</span></button>`;
const proRow = (label: string) => `<a class="grow" href="/pro/"><span>${esc(label)}</span><span class="tag p">${LOCK}Pro</span></a>`;

// What the email opens, in place (state c). Words are Ledger's. Shown by the page script only when today's six are open on this device.
const AFTER = {
  in: "You're in. All six are open.", tomorrow: `Tomorrow's board arrives by email at ${FREE_TIME.allday} Eastern.`,
  pickH: 'One more tap: pick your state', pickP: 'We show its results and statistics first, every time you come back.', save: 'Save my state',
  accountEyebrow: 'Your free account is ready', accountH: 'The whole record lives in the web app',
  accountItems: ['The 45-day record: every match and every miss', 'Save numbers and check any number'],
  accountButton: 'Log in to the web app', accountNote: 'Use this email. We send a one-time link, no password.',
  proEyebrow: `Pro · ${PRO_TIME} Eastern`, proH: 'Two more boards were posted this morning',
  proP: 'Pro members get Midday and Evening before their draws. Free sees them after their draws.',
  midday: `Opens to Free at ${FREE_TIME.midday} Eastern, after the midday draws.`, evening: `Opens to Free at ${FREE_TIME.evening} tomorrow, after the evening draws.`,
  proLine: (price: string) => `Pro gets all 18 numbers at ${PRO_TIME} Eastern, plus Pattern Explorer and the full record.${price ? ` ${price}${/4\.99/.test(price) ? ', about 17 cents a day' : ''}.` : ''}`,
  proGraded: "See yesterday's three Pro boards, graded",
} as const;
const sixBlank = `<div class="six">${'<s></s>'.repeat(6)}</div><u>${LOCK}Pro</u>`;
/** MKT-114 P1: empty and hidden until the after-email part is shown; the page script fills it from /v/latest.json. */
const videoBlock = (type: PageType) => `
<div class="vid" data-vid="${type}" hidden><h2>${VIDEO_COPY.latest}</h2><p class="small" data-vd></p><button type="button"></button>
<p><a class="lnk" href="${YOUTUBE_SUBSCRIBE_URL}" target="_blank" rel="noopener">${VIDEO_COPY.subscribe}</a></p></div>`;
function afterBlock(ctx: Ctx, type: PageType, built: Stream[]): string {
  if (!leadOpen()) return '';
  // MD-PAGE-01: the picker may list a page-only state once its page is built. It is a link to a page, nothing more.
  const open = [...built, ...pageOnlyOpen(ctx)].sort((a, b) => a.name.localeCompare(b.name));
  const price = ctx.data.config.pro_price_display ?? '';
  const fb = ctx.data.config.social_pro_url;
  const site = SITE.siteDoors.proCheckoutUrl, app = SITE.siteDoors.freeAccountUrl;
  const crypto = cryptoUrl(site);   // PAY-2: the card door first; crypto only while payments are live
  const doors = [fb ? `<a class="lnk" href="${esc(withUtm(fb, type, 'after'))}" rel="noopener">${esc(PAY_COPY.main)}</a>` : '', crypto ? `<a class="lnk" href="${esc(crypto)}">${esc(PAY_COPY.crypto)}</a>` : ''].filter(Boolean).join(' &middot; ');
  const briefIsYesterday = ctx.proBrief?.date === dayBefore(ctx.today);
  // ONTIME-1 (Ledger 12/17 5:40 PM): "were posted this morning" only when this build can see today's Midday and Evening boards. The build is
  // sent a board only after its release to Free, so today that is never the case and the heading stays out.
  const bothPosted = (['midday', 'evening'] as const).every(sc => ctx.data.boards.some(b => b.slate_date === ctx.today && b.scope === sc));
  return `<section class="after" data-after hidden>
<div class="gband" data-just hidden><h2>${AFTER.in}</h2>${LIST_MAIL_LIVE ? `<p>${AFTER.tomorrow}</p>` : ''}</div>
${open.length ? `<p><a class="mine" data-mystate hidden></a></p>
<div data-pick><h2>${AFTER.pickH}</h2><p>${AFTER.pickP}</p>
<select data-states aria-label="Your state or province">${open.map(x => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('')}</select>
<button class="btn" type="button" data-save>${AFTER.save}</button></div>` : ''}
${app ? `<div><p class="eyebrow mono">${AFTER.accountEyebrow}</p><h2>${AFTER.accountH}</h2><ul class="list">${AFTER.accountItems.map(x => `<li>${x}</li>`).join('')}</ul>
<a class="btn" href="${esc(app)}">${AFTER.accountButton}</a><p class="note small">${AFTER.accountNote}</p></div>` : ''}
<div class="pb"><p class="eb mono">${AFTER.proEyebrow}</p>${bothPosted ? `<h2>${AFTER.proH}</h2>` : ''}<p>${AFTER.proP}</p>
<div class="pcov">${sixBlank}<p>${AFTER.midday}</p></div>
<div class="pcov">${sixBlank}<p>${AFTER.evening}</p></div>
<p>${esc(AFTER.proLine(price))}</p>
${doors ? `<p>${doors}</p>` : ''}${briefIsYesterday ? `<p><a class="lnk" href="/pro/">${AFTER.proGraded}</a></p>` : ''}</div>${videoBlock(type)}
<p><a class="lnk" href="/?welcome">${WELCOME_BACK}</a></p></section>`;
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
/**
 * WELCOME-2 (Ledger 2026-12-16 3:35 PM): the visitor page. Ledger's words, except the ones the engine does not bear out as it runs
 * today. Ledger asked for those to be checked and the exact words proposed; they are marked EXACT here and listed in MASTER_AUDIT (WELCOME-2).
 */
const WELCOME = {
  /** Ledger 12/16 4:52 PM. Was "for every Pick 3 state", which is not true. The count is the live one, as in `sub`. */
  h1: (places: number) => `Six numbers a day for Pick 3 in ${places} states and provinces.`,
  /** EXACT: was "then posts the six with the top scores". Limits on repeats and doubles also decide which six post. */
  sub: (places: number) => `The ZK6 engine scores every three-digit combination against the draws from ${places} states and provinces, then posts six of the top scores. Free.`,
  doorSix: "See today's six free", doorApp: 'Log in free',
  /** PRO-WEEK-1 (Ledger 12/16 10:18 PM), while the offer window is open: the first door, and one plain line under the doors. */
  doorProWeek: 'Get 7 days of Pro free', proWeekLine: 'No card. Ends by itself after 7 days.',
  proofH: 'Recent straight matches', proofOn: "on that morning's board", proofToday: "Today, on this morning's board", proofNote: 'Every match and every miss is on the record.',
  boardH: "Today's board", covered: "5 of today's 6 are covered", open: 'Open them',
  howH: 'How it works',
  steps: (games: number, places: number, draws: number): [string, string][] => [
    ['Reads every draw.', games && draws ? `Results from ${games} daily games in ${places} states and provinces go in each day. ${draws.toLocaleString('en-US')} draws on record.` : 'Results from every daily game we follow go in each day.'],
    /** EXACT: was "how often a set has drawn, how its pairs are moving, and which digits draw together". */
    ['Scores every combination.', 'Three measures: how often and how recently a set has drawn, how often its pairs have drawn in each position, and which pairs came up in the latest draws. Each set gets a ZK6 score from 0 to 100.'],
    /** EXACT: was "The six top scores post before the first draw. That night each is marked". */
    ['Posts six, then grades them.', 'Six of the top scores are posted, with limits on repeats and doubles. Once the results are in, each is marked: straight match, any-order match, or no match.'],
  ],
  planH: 'Free and Pro',
  free: [`Today's All-Day six at ${COPY.release} Eastern`, 'Results for every state, and the graded record', `Your log, the last ${LADDER.logDays} days`, `${LADDER.trackedFree} tracked numbers in your own states`],
  /** CTA-2 item 1: the ladder's order. */
  pro: ['Your whole log, every play you logged', `Up to ${LADDER.trackedPro} tracked numbers, in any state`, 'Search every state, the full history', `All three boards at ${PRO_TIME} Eastern, and the Triple Board Signal`],
  proMore: 'See what Pro includes',
  statesH: 'Find your state',
  topLine: (name: string) => `${name}: today's board and results.`,
  topText: (places: number) => `HitMaster's ZK6 engine scores every combination against draws from ${places} states and provinces and posts six numbers. Free.`,
} as const;
/** The states and provinces our games cover: a shared game counts each member; the District of Columbia is neither. */
export const PLACES = STREAMS.reduce((n, s) => n + (s.covers ? s.covers.length : s.code === 'DC' ? 0 : 1), 0);
const HOME = { proofH: "Yesterday's board, graded", recordLink: RECORD_COPY.link } as const;
const MISSES = ['', 'One did not match.', 'Two did not match.', 'Three did not match.', 'Four did not match.', 'Five did not match.', 'None of the six matched.'] as const;
const fmtShort = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const dayBefore = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);

/**
 * The proof line (first screen, item 6): ONE match from the most recent fully
 * graded All-Day board. A straight match is preferred. Never a count or a rate.
 */
export function proofLine(ctx: Ctx, of?: string): string {
  const day = of ?? boardDates(ctx.data, 'allday').filter(d => d <= ctx.today && isFinal(ctx.data, d, 'allday')).pop();
  if (!day) return '';
  const yesterday = day === dayBefore(ctx.today);
  const ms = matchesFor(ctx.data, day, 'allday').filter(m => !m.after_draw).sort((a, b) =>   // never the featured match: the board came after this draw
    (a.match_type === 'straight' ? 0 : 1) - (b.match_type === 'straight' ? 0 : 1) || a.rank - b.rank || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session));
  const m = ms[0];
  const text = m
    ? `${yesterday ? 'Yesterday:' : `On ${fmtShort(day)}:`} ${m.posted_order} drew ${m.match_type === 'straight' ? 'straight' : 'in any order'} in ${streamLabel(m.jurisdiction)} ${m.session === 'midday' ? 'Midday' : 'Evening'}.`
    : yesterday ? "Yesterday's board is graded on the record." : `The ${fmtShort(day)} board is graded on the record.`;
  return `<a class="proof" href="/record/">${esc(text)}</a>`;
}

const STAR = '<svg class="star" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="m12 2 3 6.6 7.2.8-5.3 4.9 1.4 7.1L12 17.8 5.7 21.4l1.4-7.1L1.8 9.4 9 8.6z"/></svg>';
/**
 * The newest straight matches: All-Day boards only, set before that day's draws, fully graded, in the last 30 days.
 * A list of days, never a count or a rate.
 */
export function straightRows(ctx: Ctx, most: number, codes?: string[]): MatchRow[] {
  const from = dayMinus(ctx.today, 30), seen = new Set<string>();
  return ctx.data.matches
    .filter(m => m.scope === 'allday' && m.match_type === 'straight' && !m.after_draw && m.slate_date >= from && (!codes || codes.includes(m.jurisdiction))
      && onTime(rowsFor(ctx.data, m.slate_date, 'allday'), ctx.data.cutoffs))   // not only fully graded days: a straight match shows once its draw is in (operator, 2026-12-16)
    .sort((a, b) => b.slate_date.localeCompare(a.slate_date) || a.session.localeCompare(b.session) || a.rank - b.rank || a.jurisdiction.localeCompare(b.jurisdiction))
    .filter(m => { const k = `${m.slate_date}|${m.rank}|${m.jurisdiction}|${m.session}`; return !seen.has(k) && !!seen.add(k); })
    .slice(0, most);
}
/** One gold row. It opens that day's whole graded board in place, matches and misses the same size. Works with scripts off. */
function straightRow(ctx: Ctx, m: MatchRow): string {
  const s = shownOn(ctx, m.slate_date);
  return `<details class="pm"><summary>${STAR}<b class="pn" aria-label="${spaced(m.posted_order)}, straight match">${esc(m.posted_order)}</b><span class="pw"><b>${esc(streamByCode(m.jurisdiction)?.name ?? streamLabel(m.jurisdiction))} ${SESSION[m.session]}</b><small>${m.slate_date === ctx.today ? WELCOME.proofToday : `${fmtShort(m.slate_date)}, ${WELCOME.proofOn}`}</small></span><i class="pv" aria-hidden="true"></i></summary>
<div class="bcard">${cardHead(s, boardSetAt(s.rows, ctx.data.cutoffs), ctx.today).replace(' data-bt', '')}${tiles(s).replace(' data-tiles', '')}</div></details>`;
}
/** Two doors: today's six (the email box, or the board itself where the box is closed), then the web app. `away` = from a page with no board card. */
/** Ledger 12/16 11:02 PM A4: the two plain lines, small, under a Pro offer's button. */
export const PLAIN_HTML = `<p class="plain small">${esc(PLAIN_PRO_LINE)} ${esc(PLAIN_HELP_BEFORE)} <a href="${esc(PLAIN_HELP_URL)}">${esc(PLAIN_HELP_LINK)}</a>.</p>`;
function welcomeDoors(away = false, proWeek = false): string {
  const app = SITE.siteDoors.freeAccountUrl, to = leadOpen() ? '#email' : '#board';
  const six = `href="${away ? '/' : ''}${to}"${leadOpen() && !away ? ' data-open' : ''}`;
  // Ledger 12/16 11:02 PM A3: ONE filled button; the other door is a small text link under it.
  // PRO-WEEK-1: while the offer is open the Pro week is the button (to sign-in), with its line and A4's plain lines under it.
  if (proWeek && app) return `<div class="wd"><a class="btn" data-hero-btn href="${esc(app)}">${WELCOME.doorProWeek}</a></div>
<p class="pwl small">${WELCOME.proWeekLine}</p>
<p class="wl small"><a ${six}>${WELCOME.doorSix}</a></p>
${PLAIN_HTML}`;
  return `<div class="wd"><a class="btn" data-hero-btn ${six}>${WELCOME.doorSix}</a></div>${app ? `\n<p class="wl small"><a href="${esc(app)}">${WELCOME.doorApp}</a></p>` : ''}`;
}
/**
 * SEO-1 FIX-2 (Ledger 12/17 2:24 AM): the four search pages' main button is the site's current door, to the web app:
 * the Pro week while the offer window is open, the free account after. The Facebook group is the second link under it.
 */
function searchDoor(ctx: Ctx, type: PageType): string {
  const app = SITE.siteDoors.freeAccountUrl;
  return `<div class="sdoor"><a class="btn" data-hero-btn href="${esc(app)}">${ctx.proWeek ? WELCOME.doorProWeek : DOORS.free.a}</a>
${ctx.proWeek ? `<p class="pwl small">${WELCOME.proWeekLine}</p>\n` : ''}<p class="wl small"><a href="${esc(freeUrl(ctx, type, 'door2'))}" rel="noopener">${COPY.button}</a></p>
${ctx.proWeek ? PLAIN_HTML : ''}</div>
`;
}
/** WELCOME-2 E: the compact top of a state page and a game page, above the results. */
function compactTop(ctx: Ctx, name: string, codes: string[], away = false): string {
  const m = straightRows(ctx, 1, codes)[0];
  return `<section class="wtop"><p class="wh">${esc(WELCOME.topLine(name))}</p>
<p>${esc(WELCOME.topText(PLACES))}</p>
${m ? straightRow(ctx, m) : ''}
${welcomeDoors(away || !leadOpen(), ctx.proWeek)}</section>`;   // SWEEP-1: these pages carry the email box but no board, so with the box closed the door goes to the home page's board
}
const gradedHead = (ctx: Ctx, date: string) => (date === dayBefore(ctx.today) ? HOME.proofH : `The board for ${fmtShort(date)}, graded`);

/** The first screen: the headline, what the engine does, two doors, the newest straight matches (or the last graded board). */
function firstScreen(ctx: Ctx, strip: MatchRow[]): string {
  const l = cardState(ctx).last;
  const proof = strip.length ? `<h2>${WELCOME.proofH}</h2>
${strip.map(m => straightRow(ctx, m)).join('\n')}
<p class="pnote">${WELCOME.proofNote}</p>`
    : bestCard(ctx) ?? (l ? `<h2>${esc(gradedHead(ctx, l.date))}</h2>
<div class="bcard">${cardHead(l, boardSetAt(l.rows, ctx.data.cutoffs), ctx.today).replace(' data-bt', '')}${tiles(l).replace(' data-tiles', '')}</div>
<p class="pnote">${WELCOME.proofNote}</p>` : '');
  return `<div class="first w2"><h1>${esc(WELCOME.h1(PLACES))}</h1>
<p class="sub">${esc(WELCOME.sub(PLACES))}</p>
${welcomeDoors(false, ctx.proWeek)}
${proof}</div>`;
}
/**
 * BEST-BOARD-1 item 3: yesterday's best of three boards. A Pro board (Midday, Evening) wears the gold frame and sells Pro; until it has opened
 * to Free its tiles are covered, with the matches marked. No count, in any form (R-A). Null = not known: the old card stands.
 */
function bestCard(ctx: Ctx): string | null {
  const b = publicBest(ctx.data, ctx.today, provenEarly(ctx));
  if (!b) return null;
  const pro = isProBoard(b.scope), name = B.board[b.scope], set = b.rows ? boardSetAt(b.rows, ctx.data.cutoffs) : null;
  const tile = (t: GradedTile, i: number) => {
    const under = t.place ? `${t.place}${t.more ? ' and more' : ''}` : '', cls = t.type ? (t.type === 'straight' ? ' st' : ' bx') : ' ms';
    return t.digits ? `<div class="tl${cls}" role="img" aria-label="${esc(`Number posted ${ORD[i]}: ${spaced(t.digits)}, ${under ? under.replace(/^Straight · /, 'straight match in ').replace(/^Box · /, 'box match in ') : 'no match'}`)}"><i>#${i + 1}</i><b>${esc(t.digits)}</b><u>${esc(under)}</u></div>`
      : `<div class="tl cv${t.type ? cls : ''}"><span class="vh">Covered.</span><b><s></s><s></s><s></s></b><u>${esc(under) || `${LOCK}${B.coveredTile}`}</u></div>`;
  };
  return `<h2>${esc(gradedHead(ctx, b.date))}</h2>
<div class="bcard bb${pro ? ' pf' : ''}" data-best="${b.scope}:${b.date}"${b.covered ? ` data-bo="${releaseInstant(b.date, b.scope).getTime()}" data-bu="${esc(SITE.lead.boardEndpoint)}"` : ''}><p class="bh"><span>${esc((pro ? B.labelPro : B.label).replace('{Board}', name))}</span><b>${esc(`${set?.before && b.early ? `${set.clock} · ` : ''}${fmtShort(b.date)}`)}</b></p>
${b.three ? `<p class="bn">${b.date === dayBefore(ctx.today) ? B.of3 : B.of3Day}</p>` : ''}<div class="tiles">${b.tiles.map(tile).join('')}</div>${b.spot ? `<p class="bs">${esc(b.spot)}</p>` : ''}${pro && b.early ? `<p class="bs">${B.proHad}</p>` : ''}</div>
${pro ? `<a class="btn" href="https://${JOIN_HOST}/?src=best_board">${B.six}</a><p class="bl"><a class="lnk" href="/pro/">${B.seePro}</a></p>` : ''}`;
}
/** The proof: the last fully graded board, the one ruled proof line, and the plain count of that day's misses. */
function proofSection(ctx: Ctx): string {
  const best3 = bestCard(ctx);
  if (best3) return `<section class="proofs">${best3}\n<p><a class="lnk" href="/record/">${HOME.recordLink}</a></p></section>`;
  const l = cardState(ctx).last;
  if (!l) return '';
  const misses = 6 - l.rows.filter(r => best(l.matches, r.rank)).length;
  return `<section class="proofs"><h2>${esc(gradedHead(ctx, l.date))}</h2>
<div class="bcard">${cardHead(l, boardSetAt(l.rows, ctx.data.cutoffs), ctx.today)}${tiles(l)}</div>
${proofLine(ctx, l.date)}
${MISSES[misses] ? `<p>${MISSES[misses]}</p>` : ''}
<p><a class="lnk" href="/record/">${HOME.recordLink}</a></p></section>`;
}
/** WELCOME-2 D: Free and Pro side by side, two doors under each. The Pro price is the live one; unread, it is left out. */
function plans(ctx: Ctx): string {
  const price = ctx.data.config.pro_price_display;
  const list = (xs: readonly string[]) => `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<h2>${WELCOME.planH}</h2>
<p>${VALUE}</p>
<div class="lad two"><div class="fm"><h3><span class="mono">Free</span></h3>${list(WELCOME.free)}${welcomeDoors().replace(' data-hero-btn', '')}</div>
<div><h3><span class="mono">Pro</span>${price ? `<span>${esc(price)}</span>` : ''}</h3>${list(WELCOME.pro)}<div class="wd">${payDoors(ctx, 'plans', 'home', 'btn')}<a class="btn o" href="/pro/">${WELCOME.proMore}</a></div>\n${PLAIN_HTML}</div></div>`;
}

export function homePage(ctx: Ctx, open: Stream[]): Page {
  const rows = straightRows(ctx, 5), strip = rows.length >= 3 ? rows : [];
  const all = openStreams(ctx).length === STREAMS.length;
  const steps = WELCOME.steps(all ? STREAMS.length : 0, PLACES, all ? ctx.data.results.filter(r => r.date_et >= SITE.historyStart).length : 0);
  return layout(ctx, {
    path: '/', type: 'home', updated: dataAt(ctx), st: cardState(ctx).st,
    title: "Today's 6 Pick 3 numbers, free before the draw | HitMaster ZK6",
    description: 'Six Pick 3 numbers a day, graded against draws in 42 states and provinces. Every match and every miss stays on the record.',
    hero: firstScreen(ctx, strip),
    body: `<h2 id="board">${WELCOME.boardH}</h2>
${boardCard(ctx, 'site_home', 'home')}
${recordLine}
${strip.length ? proofSection(ctx) : ''}${afterBlock(ctx, 'home', open)}
${open.length === STREAMS.length ? `<h2>${WELCOME.statesH}</h2>
<nav class="fs" aria-label="${WELCOME.statesH}">${[...open].sort((a, b) => a.name.localeCompare(b.name)).map(s => `<a href="/${s.slug}/">${esc(s.name)}</a>`).join('')}</nav>
` : ''}${open.length ? `<p class="picker"><a href="/results/">Every state's latest results</a>${gameLinks(ctx) ? ` &middot; ${gameLinks(ctx)}` : ''}</p>
` : ''}<h2>${WELCOME.howH}</h2>
<ol class="w3">${steps.map(([h, p]) => `<li><b>${esc(h)}</b><span>${esc(p)}</span></li>`).join('')}</ol>
<p>${esc(VERBATIM.definition)}</p>
<p><a class="lnk" href="/how-it-works/">Read the full explanation</a></p>
${plans(ctx)}`,
  });
}

// ── Today (2.3, 3.3) ────────────────────────────────────────────────────────
export function todayPage(ctx: Ctx, open: Stream[] = []): Page {
  const k = cardState(ctx);
  const price = ctx.data.config.pro_price_display;
  return layout(ctx, {
    path: '/today/', type: 'today', updated: dataAt(ctx), crumbs: [['Today', '/today/']], st: k.st,
    title: `Today's six signals, ${fmtDate(ctx.today)} | HitMaster ZK6`,
    description: 'Today\'s six signals, posted before the draw. Come back after the draws to see each one graded against results in 42 states and provinces.',
    hero: `<h1>Today's six signals</h1>
<p class="sub" data-td>${fmtDate(ctx.today)}</p>
${boardCard(ctx, 'site_today', 'today')}`,
    body: `${afterBlock(ctx, 'today', open)}
${k.today && gradingRows(k.today) ? `<div data-old>${gradingRows(k.today)}</div>` : ''}
${help}
<p class="center" style="margin-top:24px">Tomorrow's board is published here at ${COPY.release} Eastern.</p>
${price ? `<p>Pro members get all three of today's boards, for ${esc(price)}.</p>` : ''}
<p><a href="/pro/">See what Pro includes</a></p>`,
  });
}

// ── The record (2.4, 3.4; rebuilt by JOIN-PROOF-1, Ledger 12/18 7:25 PM and 7:40 PM) ──────────────────────
/** A board known to have been set before every draw of its day. Not known = no claim (ONTIME-1). */
export const provenEarly = (ctx: Pick<Ctx, 'data'>) => (rows: BoardRow[]): boolean => !rows.some(r => r.after_draw) && boardSetAt(rows, ctx.data.cutoffs)?.before === true;
export const RECORD_DAYS = ROW.load;
const RECORD_MEMO = new WeakMap<SiteData, { at: string; days: RecordDay[] }>();
export function recordDaysOf(ctx: Pick<Ctx, 'data' | 'today'>): RecordDay[] {
  const m = RECORD_MEMO.get(ctx.data);
  if (m?.at === ctx.today) return m.days;
  const days = recordDays(ctx.data, ctx.today); RECORD_MEMO.set(ctx.data, { at: ctx.today, days });
  return days;
}
export const recordHref = (s: Pick<Stream, 'slug'>) => `/record/${s.slug}/`;
/** The state pages of the record: only streams whose own results are on file, and only once a day is graded. */
export const recordStreams = (ctx: Ctx): Stream[] => (recordDaysOf(ctx).length ? openStreams(ctx) : []);
/**
 * /record/ (all states, the last 30 days) and /record/{state}/ (every graded day; only that state's draws light a number).
 * One page, two modes. It shows no count, rate or run (R-A; site/lint.ts stops the build), and never the app's where-to-play stamp.
 */
export const recordPages = (ctx: Ctx): number => Math.ceil(recordDaysOf(ctx).length / RECORD_DAYS);
/** Page 1 is /record/{state}/; the older days are pages of their own, /2/, /3/ …, so a reader and a search engine can open every one of them. */
export const recordPageHref = (s: Pick<Stream, 'slug'>, n: number) => `${recordHref(s)}${n > 1 ? `${n}/` : ''}`;
export function recordPage(ctx: Ctx, s?: Stream, n = 1): Page {
  const days = recordDaysOf(ctx), early = provenEarly(ctx), shown = days.slice((n - 1) * RECORD_DAYS, n * RECORD_DAYS), last = s ? recordPages(ctx) : 1;
  const span = shown.length ? `${daySpan(shown[shown.length - 1].date, shown[0].date)}, ${shown[0].date.slice(0, 4)}` : '';
  const states = [...recordStreams(ctx)].sort((a, b) => a.name.localeCompare(b.name));
  const door = `<a class="btn" data-hero-btn data-jr href="${RECORD_JOIN}">${RECORD_COPY.door}</a>`;
  const top = RECORD_COPY.top.replace('{places}', String(PLACES)), first = days.length ? days[days.length - 1].date : SITE.historyStart;
  const fill = (t: string) => t.replace('{State}', s?.name ?? '').replace('{since}', fmtDate(first)).replace('{span}', span);
  return layout(ctx, {
    path: s ? recordPageHref(s, n) : '/record/', type: 'record', zk: s?.slug, updated: dataAt(ctx), wide: true,
    crumbs: [['The record', '/record/'], ...(s ? [[s.name, recordHref(s)] as [string, string]] : []), ...(s && n > 1 ? [[span, recordPageHref(s, n)] as [string, string]] : [])],
    title: s && n > 1 ? `${s.name} ${s.game} record, ${span} | HitMaster` : s ? `${s.name} ${s.game} record: every match, every miss | HitMaster` : 'The record: every match and every miss | HitMaster ZK6',
    description: s && n > 1 ? `HitMaster All-Day boards of ${span}, checked against ${s.name} ${s.game} draws, day by day. Matches and misses are both shown.`
      : s ? `Every HitMaster All-Day board checked against ${s.name} ${s.game} draws, day by day. Matches and misses are both shown.`
      : `Every HitMaster All-Day board of the last ${RECORD_DAYS} days, checked against every draw in ${PLACES} states and provinces. Matches and misses are both shown.`,
    bar: door.replace(' data-hero-btn', ''),
    tight: true,
    hero: `<div class="rh"><h1>${esc(s ? fill(RECORD_COPY.h1State) : RECORD_COPY.h1)}</h1>${door}</div>
<p>${esc(RECORD_COPY.scope)}</p>
<p>${esc(top)}</p>
${states.length ? `<div class="rm"><a href="/record/"${s ? '' : ' class="on" aria-current="page"'}>${RECORD_COPY.all}</a><details><summary${s ? ' class="on"' : ''}>${RECORD_COPY.mine}${s ? `: ${esc(s.name)}` : ''}</summary><nav aria-label="${s ? RECORD_COPY.change : RECORD_COPY.choose}">${states.map(x => `<a data-s="${x.slug}" href="${recordHref(x)}">${esc(x.name)}</a>`).join('')}</nav></details></div>` : ''}
${s ? `${zk30Stamp('state_record', s.slug)}\n` : ''}${scoredSheet()}`,
    body: `<p class="small">${esc(s ? fill(RECORD_COPY.subState) : RECORD_COPY.sub)}</p>
${shown.length ? `<div class="rk" data-rk="${s?.slug ?? ''}">${s ? rowsHtml(shown, ctx.today, early, s) : shown.map(x => dayHtml(x, ctx.today, !!x.rows && early(x.rows))).join('')}</div>` : '<p>No graded board is on record yet.</p>'}
${s && last > 1 ? `<nav class="pgs" aria-label="${RECORD_COPY.pages}">${n > 1 ? `<a class="lnk" rel="prev" href="${recordPageHref(s, n - 1)}">‹ ${ROW_COPY.newer}</a>` : '<span></span>'}${n < last ? `<a class="lnk" rel="next" href="${recordPageHref(s, n + 1)}">${ROW_COPY.older} ›</a>` : ''}</nav>` : ''}
${s ? `<p><a class="lnk" href="/${s.slug}/">${esc(`${s.name} ${s.game} results`)}</a></p>` : ''}
${help}
<p>${esc(VERBATIM.fairness)}</p>`,
  });
}
/** Near the board on home and on every state page. */
const recordLine = `<p class="center"><a class="lnk" href="/record/">${RECORD_COPY.link}</a></p>`;

// ── Reading pages (2.8, 3.5–3.7) ────────────────────────────────────────────
export function howPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/how-it-works/', type: 'how', updated: REVISED, crumbs: [['How it works', '/how-it-works/']],
    title: 'How HitMaster ZK6 works: post, grade, keep the record',
    description: 'What a signal is, when the board is posted, how each signal is graded, and what HitMaster does not claim.',
    body: `<h1>How it works</h1>
<h2>1. We post six signals</h2>
<p>A signal is a three-digit combination. We post six signals a day.</p>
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
<p>One place to see 42 states and provinces. A new board each day. A record you can check yourself. A community that follows the draws together.</p>
${button(ctx, 'how', 'footer')}`,
  });
}

export function freePage(ctx: Ctx, open: Stream[] = []): Page {
  return layout(ctx, {
    path: '/free/', type: 'free', updated: REVISED, crumbs: [['Free group', '/free/']], st: cardState(ctx).st,
    title: 'The free HitMaster board',
    description: 'Six signals a day, free in the web app or in the HitMaster ZK6 group on Facebook, and the graded board the next day.',
    body: `${freeDoors(ctx, 'free', 'h1')}
${afterBlock(ctx, 'free', open)}
<h2>What you get, free</h2>
<ul class="list"><li>The day's six signals.</li><li>Yesterday's board, graded, with every match and every miss.</li><li>The midday and evening boards once they are released.</li><li>People who follow the draws in 42 states and provinces.</li></ul>
<h2>What it costs</h2>
<p>Nothing. You can leave whenever you like.</p>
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
 * /pro/ — CTA-2 item 1 (Ledger 12/16 11:13 PM): Pro is keeping and extending the member's own records. The order is the Pro
 * sheet's (constants/ladder.ts). Was Ledger's copy of 2026-12-14 (docs/mkt108_pro_page_copy.md), whose rules stand: the page states
 * the schedule, never a promise of delivery; tier names are Free and Pro only; the price comes from config.
 * LEDGER CHECK (wording): title, headline, the line under it, "What Pro keeps for you". "Opening with the member app" is gone: the web
 * app is open, so its tools stand in the comparison.
 */
const PRO = {
  title: 'HitMaster ZK6 Pro: your log, your numbers, every state',
  h1: 'Keep your log. Track your numbers. Search every state.',
  sub: `Pro keeps every play you log, shows you when a number you track is drawn, and searches the full history. All three boards at ${PRO_TIME} Eastern come with it.`,
  /** CTA-2 item 1: the member's own records first, the boards last. Every limit is read from constants/ladder.ts. */
  compare: [
    ['Your log', `The last ${LADDER.logDays} days. Older plays are kept.`, 'Every play you logged'],
    ['Tracked numbers', `${LADDER.trackedFree}, in your own states`, `Up to ${LADDER.trackedPro}, in any state or every state`],
    ['Search by number', `Your own state, the last ${LADDER.searchDays} days`, 'Every state, the full history'],
    ['Boards you can read', 'All-Day', 'Midday, Evening and All-Day'],
    ['When you get them', `${FREE_TIME.allday} Eastern`, `${PRO_TIME} Eastern`],
    ['Midday board', `Covered until ${FREE_TIME.midday} Eastern, after its draws`, `Open at ${PRO_TIME}`],
    ['Evening board', `Covered until ${FREE_TIME.evening} the next day`, `Open at ${PRO_TIME}`],
    ['Triple Board Signal', 'How many there are today', 'Which numbers they are'],
  ],
  covered: `If you are in the free group, you see the Midday and Evening boards with the numbers covered. In Pro they are open at ${PRO_TIME} Eastern, before either one's draws.`,
  keepH: 'What Pro keeps for you',
  keep: [
    ['Your log.', 'Tap "I played this" on any number. Each play is graded when its draw is in, and stays on your log.'],
    ['Your tracked numbers.', 'When one is drawn, it is on your Home screen with the state and the date.'],
    ['Search.', 'Type any number and see each time it was drawn, in every state we follow.'],
    ['Every board graded:', 'Midday, Evening and All-Day, the full history.'],   // Ledger 12/18 9:22 PM
    ['Pattern Explorer and the Budget Planner.', 'Past draws by pattern, and a limit you set split across the numbers on a board.'],
  ],
  morning: [
    [`${PRO_TIME} Eastern.`, 'The Pro Brief: the three boards on one screen, with yesterday\'s matches under them.'],
    ['The three boards.', 'Midday, Evening and All-Day, each posted in the Pro room with its six numbers typed out, in the exact order we post them.'],
    ['The next morning.', 'Yesterday\'s boards graded against the draws, with the states and the exact-order matches written out.'],
  ],
  noChange: [
    'Pro keeps more of your own record and opens more boards, earlier. It does not change how likely any combination is to draw. Every combination is equally likely on every draw.',
    'The order and rank on a board are how we post it. No ranking makes any combination more likely.',
  ],
  record: 'Every board is graded the same day. Matches and misses both stay on the record.',
  costFacebook: 'On Facebook: billed by Facebook. Manage or cancel it in your Facebook settings.',
  costSite: 'On the site: a prepaid pass, paid once. It does not renew by itself.',
} as const;

/** CTA-2 items 1 and 5: while the offer window is open the Pro week is the page's one filled button; paying is the text link under it. */
function proTop(ctx: Ctx): string {
  const app = SITE.siteDoors.freeAccountUrl;
  if (!ctx.proWeek || !app) return proDoorPair(ctx, 'doors');
  return `<a class="btn" data-hero-btn href="${esc(app)}">${WELCOME.doorProWeek}</a>
${PRO_WEEK_TIMELINE.map(l => `<p class="pwl small">${esc(l)}</p>`).join('')}
${proDoorPair(ctx, 'doors')}`;
}
function proDoorPair(ctx: Ctx, campaign: string): string {
  return `${payDoors(ctx, campaign)}
<p class="note small">${esc(PAY_COPY.roster)}</p>
${PLAIN_HTML}`;
}

export function proPage(ctx: Ctx): Page {
  const price = ctx.data.config.pro_price_display;
  const priceLine = price ? ` ${esc(price)}.` : '';
  return layout(ctx, {
    path: '/pro/', type: 'pro', updated: REVISED, crumbs: [['Pro', '/pro/']], sticky: false,
    title: PRO.title,
    description: `Pro keeps your full log, tracks up to ${LADDER.trackedPro} numbers in any state, searches the full history, and opens all three Pick 3 boards at ${PRO_TIME} Eastern.${price ? ` ${price}.` : ''}`,
    body: `<section class="doors"><h1>${esc(PRO.h1)}</h1>
<p>${esc(PRO.sub)}${priceLine}</p>
${proTop(ctx)}</section>
<h2>Free and Pro, side by side</h2>
<div class="cmp"><div class="cmp-h" aria-hidden="true"><span></span><span>Free</span><span>Pro</span></div>
${PRO.compare.map(([k, f, p]) => `<div class="cmp-r"><h3>${esc(k)}</h3><p><span class="who">Free</span> ${esc(f)}</p><p><span class="who">Pro</span> ${esc(p)}</p></div>`).join('\n')}</div>
<h2>${PRO.keepH}</h2>
<ul class="list">${PRO.keep.map(([k, v]) => `<li><strong>${esc(k)}</strong> ${esc(v)}</li>`).join('')}</ul>
${proBriefBlock(ctx)}<h2>The two boards you see covered</h2>
<p>${esc(PRO.covered)} ${VALUE}</p>
<h2>A Pro morning</h2>
<ul class="list">${PRO.morning.map(([k, v]) => `<li><strong>${esc(k)}</strong> ${esc(v)}</li>`).join('')}</ul>
<h2>What Pro does not change</h2>
${PRO.noChange.map(x => `<p>${esc(x)}</p>`).join('\n')}
<h2>Graded in the open</h2>
<p>${esc(PRO.record)}</p>
<p><a href="/record/">See the record</a></p>
${price ? `<h2>What it costs</h2>
<p>${esc(price)}.</p>
<ul class="list"><li>${esc(PRO.costFacebook)}</li>${cryptoUrl(SITE.siteDoors.proCheckoutUrl) ? `<li>${esc(PRO.costSite)}</li>` : ''}</ul>
${proDoorPair(ctx, 'cost')}` : ''}
<p class="center" style="margin-top:16px"><a href="/free/">New here? Start with the free group.</a></p>`,
  });
}

/** MKT-111, ruling Q6, and LAUNCH-1 3a: what the browser keeps. DRAFT until Ledger has read it. */
export const MEMBER_MARKER = 'After you give your email, your browser keeps a marker for 4 hours so the six numbers stay open on that device, and after that only a note that they were opened there before. Neither holds an email address or anything about you, and removing your address from our list does not clear them from your device.';
/** 8d. LEDGER CHECK (words). */
/** MINE (LEDGER CHECK): true of SRC_JS above and of the web app's own copy of the tag. */
export const SRC_PRIVACY = `If you come from one of our posts, your browser keeps a short tag that names the post, for ${SRC_DAYS} days. If you then join the email list or make an account, we store that tag with it, so we know which post brought you. The tag names the post, not you. If your browser sends Do Not Track or Global Privacy Control, this site does not keep it.`;
export const ACCOUNT_MARKER = 'If you are signed in to the HitMaster web app, it sets one cookie that tells this site only that: this device has an account. It holds an end date and a signature, nothing about you. It lasts 30 days from your last visit to the web app, and signing out removes it.';
// Privacy and terms: no Ledger copy yet. Template drafts, noindex.
const DRAFT = '<p class="card"><strong>Template draft.</strong> This page is a draft awaiting review and is not legal advice.</p>';
export function privacyPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/privacy/', type: 'legal', index: false, sticky: false, updated: REVISED, crumbs: [['Privacy', '/privacy/']],
    title: 'Privacy | HitMaster ZK6', description: 'What this site collects and what it does not.',
    body: `<h1>Privacy</h1>${DRAFT}<h2>What this site collects</h2>${ctx.analytics ? `<p>Visits are counted with Cloudflare Web Analytics, which records page views without cookies.</p>
<h2>${esc(ANALYTICS_PRIVACY[0])}</h2><p>${esc(ANALYTICS_PRIVACY[1])}</p>` : '<p>Pages on this site set no cookies. Visits are counted with Cloudflare Web Analytics, which records page views without cookies and without building a profile of a visitor.</p>'}
${leadOpen() ? `<h2>The email list</h2>
<p>${esc(LEAD_PRIVACY.replace('{email}', MEMBER_HELP_EMAIL))}</p>
<p>${esc(MEMBER_MARKER)}</p>
` : ''}<h2>If one of our posts brought you</h2>
<p>${esc(SRC_PRIVACY)}</p>
<h2>If you have a web app account</h2>
<p>${esc(ACCOUNT_MARKER)}</p>
<h2>Links to other sites</h2><p>The free group and Pro are on Facebook. Facebook's own privacy policy applies there.</p>`,
  });
}
export function termsPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/terms/', type: 'legal', index: false, sticky: false, updated: REVISED, crumbs: [['Terms', '/terms/']],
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
    body: `<h1 data-lost>That page is not here.</h1><p>Today's six is, though. It's free, and graded in the open.</p>
<p><a class="btn" href="https://${JOIN_HOST}/login/?src=not_found">Join free</a></p><p><a class="btn o" href="/record/">See the record</a></p>
<p><a class="lnk" href="/today/">See today's six signals</a></p>
${proofSection(ctx)}`,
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
/** State page v3 (MKT-111). Row names and the closing card are Ledger's; "in exact order", the sort labels and "No match" lines follow the ruled forms. */
/** CTA-2 item 10, the short form on a state page. The full one, with every state, is Pattern Explorer's Counts tab. Dates, never "days since": the page is a file and a day count would go stale. */
const COUNTS = { h: 'Counts from past draws', after: 'What came after the last result', digits: 'The day each digit was last drawn', dt: 'Doubles and triples', more: 'Every time, the full lists, every state' } as const;
function countsShort(s: Stream, rs: Draw[], today: string): string {
  const c = countTools(rs, today);
  if (!c.last || !c.from) return '';
  const at = (p: Part) => `${fmtShortY(p.date)}${s.sessions.length > 1 ? `, ${drawName(s, p.session)}` : ''}`, since = fmtDate(c.from);
  const after = c.after.map(a => `<p>${esc(a.times.length
    ? `${a.digits} was drawn on ${at(c.last!)}. The time before that, in any order: ${at(a.times[0].at)}. Next on record, ${at(a.times[0].next)}: ${a.times[0].next.digits.join(' and ')}.`
    : `${a.digits} was drawn on ${at(c.last!)}. It is not on record here before that, in any order, since ${since}.`)}</p>`).join('');
  const label = `<p class="small">${COUNT_LABEL}</p>`;   // on every part, each time (Ledger 12/17 4:25 PM; lintCounts stops the build without it)
  return `<h3>${COUNTS.h}</h3><div data-cnt><h4>${COUNTS.after}</h4>${label}${after}
<h4>${COUNTS.digits}</h4>${label}<ul class="dl">${c.digitLast.map((d, i) => `<li><b>${i}</b> ${d ? esc(fmtDay(d).replace(/^\w+, /, '')) : 'none'}</li>`).join('')}</ul>
<h4>${COUNTS.dt}</h4>${label}<p>${esc(`Since ${since}, in any order: ${c.doubles.drawn} of the 90 doubles and ${c.triples.drawn} of the 10 triples have been drawn.${c.triples.not.length ? ` Triples not drawn in that time: ${c.triples.not.join(', ')}.` : ''}`)}</p></div>
${proRow(COUNTS.more)}`;
}

const STATE = {
  openDays: 7, recordDays: 3,
  all30: 'All 30 days, sortable', oldest: 'Oldest first', newest: 'Newest first',
  digits: 'Digit counts by position', pairs: 'Pairs drawn together', sets: 'All 220 sets, with counts',
  none: 'No match', any: 'in any order', exact: 'in exact order',
  closeH: 'One email opens all of it',
} as const;

// ── State pages keyed to how each state's players search (Ledger 2026-12-15 5:12 PM) ──────────────────────
/** B3 and ruling 1a (Ledger 8:06 PM): New York's game is Numbers, so its headings and captions read "New York Numbers results", never "Numbers winning numbers". */
const wnOf = (s: Stream) => `${s.name} ${s.game} ${s.game === 'Numbers' ? 'results' : 'winning numbers'}`;
const NO_ARTICLE = new Set(['OLG', 'Loto-Québec']);
/** "the Ohio Lottery" / "OLG". Empty when the lottery's own name could not be read on its site. */
const theLottery = (s: Stream) => (s.naming ? (NO_ARTICLE.has(s.naming.lotteryName) ? s.naming.lotteryName : `the ${s.naming.lotteryName}`) : '');
/** The required line, naming the agency where its name was read on its own site. */
const refLine = (s: Stream) => (s.naming ? `Results shown for reference. Always confirm with ${theLottery(s)}.`
  : CANADA.has(s.code) ? VERBATIM.reference.replace('state lottery', 'provincial lottery') : VERBATIM.reference);
const COUNT_WORD = ['', 'one', 'two', 'three', 'four'];
/** Title, 60 characters or fewer: the ruled form, then the one-draw form, then the postal form. */
/** SEO-1: the part-of-day word players type ("Day" in North Carolina), else the page's own. */
const partWord = (s: Stream, z: 'midday' | 'evening') => SEARCH[s.code]?.parts?.[z] ?? drawName(s, z);
const searchDraws = (s: Stream) => { const d = titleDraws(s); return d.length ? [SEARCH[s.code]?.parts?.midday ?? d[0], SEARCH[s.code]?.parts?.evening ?? d[1]] : d; };
export function streamTitle(s: Stream): string {
  // SEO-1: the title opens with the phrase people type, then "Results Today".
  if (SEARCH[s.code]?.title) return SEARCH[s.code].title!;
  if (!s.covers) {
    const lead = leadOf(s), d = searchDraws(s);
    const multi = allDraws(s).length > 2 ? allDraws(s) : [];
    const forms = [
      ...(multi.length ? [`${lead} Results Today: ${multi.slice(0, -1).join(', ')} & ${multi[multi.length - 1]}`] : []),
      ...(d.length ? [`${lead} Results Today: ${d[0]} & ${d[1]}`] : []),
      ...(s.game === 'Numbers' ? [] : [`${lead} Results Today & Winning Numbers`]),
      `${lead} Results Today`,
    ];
    return forms.find(t => t.length <= 60) ?? forms[forms.length - 1];
  }
  const d = titleDraws(s);
  // Ledger 7:39 PM, B2: a stream with three or more draws a day (GA, DC, TX, TN) lists its draw names when the title fits.
  const multi = allDraws(s).length > 2 ? allDraws(s) : [];
  // B3: New York's game is Numbers. Its title says "Results" and does not say "Winning Numbers".
  const wn = s.game === 'Numbers' ? '' : ' Winning Numbers';
  const forms = [
    ...(multi.length ? [`${s.name} ${s.game} Results: ${multi.slice(0, -1).join(', ')} & ${multi[multi.length - 1]}`] : []),
    ...(d.length ? [`${s.name} ${s.game} Results: ${d[0]} & ${d[1]}${wn}`] : []),
    wn ? `${s.name} ${s.game} Results & Winning Numbers` : `${s.name} ${s.game} Results`,
    ...(s.abbr && wn ? [`${s.abbr} ${s.game} Results & Winning Numbers`] : []),
  ];
  return forms.find(t => t.length <= 60) ?? forms[forms.length - 1];
}
/** Meta description, 155 characters or fewer. */
export function streamDescription(s: Stream): string {
  const d = searchDraws(s);
  // SEO-1: opens with the phrase people type.
  const head = `${s.covers ? `${s.name} ${s.game}` : leadOf(s)} results today: ${d.length ? `${d[0]} and ${d[1]} ` : ''}winning numbers, updated after every draw, with 30 days of results`;
  const short = `${s.covers ? `${s.name} ${s.game}` : leadOf(s)} results today: winning numbers, updated after every draw, with 30 days of results`;
  const forms = [`${head} and statistics. Plus today's six HitMaster numbers, free.`, `${head}. Plus today's six HitMaster numbers, free.`, `${short}. Plus today's six HitMaster numbers, free.`, `${short}.`];
  return forms.find(t => t.length <= 155) ?? forms[forms.length - 1];
}
const fmtMonth = (ym: string) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const streamMonthHref = (s: Stream, ym: string) => `/${s.slug}/${ym}/`;
/** Month-page title, 60 characters or fewer. */
export function streamMonthTitle(s: Stream, ym: string): string {
  // SEO-1 item 2: "past winning numbers" on the archive. New York's game is Numbers (B3): "results", never "winning numbers".
  const forms = [...(s.covers ? [] : [s.game === 'Numbers' ? `${leadOf(s)} Past Results, ${fmtMonth(ym)}` : `${leadOf(s)} Past Winning Numbers, ${fmtMonth(ym)}`]),...(s.game === 'Numbers' ? [] : [`${s.name} ${s.game} Winning Numbers, ${fmtMonth(ym)}`]), ...(s.abbr && s.game !== 'Numbers' ? [`${s.abbr} ${s.game} Winning Numbers, ${fmtMonth(ym)}`] : []), `${s.name} ${s.game} Results, ${fmtMonth(ym)}`];
  return forms.find(t => t.length <= 60) ?? forms[forms.length - 1];
}
/** The game-name pages (SEO order 5b): a name several lotteries use. A name one lottery uses has no page of its own. */
export const GAME_PAGES = [{ slug: 'pick-3', name: 'Pick 3' }, { slug: 'cash-3', name: 'Cash 3' }, { slug: 'daily-3', name: 'Daily 3' }, { slug: 'play-3', name: 'Play 3' }] as const;
const gameKey = (g: string) => g.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/plus$/, '');
export const gamePageOf = (s: Stream) => GAME_PAGES.find(g => gameKey(g.name) === gameKey(s.game));
function drawNamesLine(s: Stream): string {
  const n = s.naming;
  if (!n) {
    const l = LISTED_DRAWS[s.code] ?? [];   // the agency is not named for these: the state is
    if (l.length > 2) return `${s.name} holds ${COUNT_WORD[l.length]} ${s.game} draws a day: ${listNames(l)}. This page groups them into midday and evening.`;
    if (l.length === 2 && s.sessions.length === 2 && (l[0] !== 'Midday' || l[1] !== 'Evening')) return `${s.name} calls its draws ${l[0]} and ${l[1]}.`;
    return '';
  }
  if (n.draws.length > 2) return `${theLottery(s).replace(/^t/, 'T')} holds ${COUNT_WORD[n.draws.length]} ${s.game} draws a day: ${listNames(n.draws)}. This page groups them into midday and evening.`;
  if (s.sessions.length === 2 && (n.label?.midday !== 'Midday' || n.label?.evening !== 'Evening')) return `${s.name} calls its draws ${n.label!.midday} and ${n.label!.evening}.`;
  return '';
}


/**
 * One stream, one month (SEO order 2026-12-15 7:14 PM: one page for one purpose, no page per draw). Every draw of the month,
 * linked from the state page's results rows. It carries no board card: "winning numbers" never stands near HitMaster's own numbers.
 */
/** Ruling 1f. MINE, flagged: the gate row's label and the line under it (a month page has no email box of its own). */
const MONTH_GATE = { all: 'All of {Month}', how: 'One email opens every row.', where: 'Enter it on the {State} page.' } as const;
/**
 * Ledger 12/16 11:02 PM A2: what an empty results cell says. Never "Not on record" for a draw that has not happened or has not been
 * entered yet: today with a time on file → "Draws at {time}"; today or yesterday otherwise → "Result coming". Older → "Not on record".
 */
export function noResult(ctx: Pick<Ctx, 'today'>, s: Pick<Stream, 'code'>, date: string, z: 'midday' | 'evening'): string {
  if (date < dayBefore(ctx.today)) return 'Not on record';
  const t = date === ctx.today ? partTime(s.code, z, date) : null;
  return t ? `Draws at ${t}` : 'Result coming';
}
export function streamMonthPage(ctx: Ctx, s: Stream, ym: string, rows: ResultRow[], o: { sample?: boolean; prev?: string; next?: string; open?: ReadonlySet<string> } = {}): Page {
  const dates = [...new Set(rows.map(r => r.date_et))].sort().reverse();
  // Ruling 1f (Ledger 8:06 PM): month pages follow the state-page gate. The stream's last 7 draw days are open; older rows are in the HTML, soft gated.
  const shut = (d: string) => !!o.open && !o.open.has(d);
  const anyShut = dates.some(shut);
  const of = (d: string, sess: 'midday' | 'evening') => rows.filter(r => r.date_et === d && r.session === sess).sort(byDraw);
  // MD-PAGE-01: a page-only state's draws are in no count, so its numbers do not link to the number pages (which would not list them).
  const cell = (rs: ResultRow[], d: string, z: 'midday' | 'evening') => rs.map(r => (s.pageOnly ? cellRow(r) : `<a class="nl" href="/number/${r.result_digits}/">${cellRow(r)}</a>`)).join('') || `<span class="small">${esc(noResult(ctx, s, d, z))}</span>`;
  const nav = [o.prev ? `<a href="${streamMonthHref(s, o.prev)}">${fmtMonth(o.prev)}</a>` : '', o.next ? `<a href="${streamMonthHref(s, o.next)}">${fmtMonth(o.next)}</a>` : ''].filter(Boolean).join(' &middot; ');
  const g = gamePageOf(s);
  return layout(ctx, {
    path: streamMonthHref(s, ym), type: 'statemonth', zk: s.slug, crumbs: [[s.name, `/${s.slug}/`], [fmtMonth(ym), streamMonthHref(s, ym)]], sample: o.sample, updated: streamAt(ctx, s.code),
    title: streamMonthTitle(s, ym),
    description: `${s.name} ${s.game} winning numbers for every draw in ${fmtMonth(ym)}${titleDraws(s).length ? `, ${titleDraws(s).join(' and ')}` : ''}. Shown for reference.`,
    body: `<p class="eyebrow mono">${esc(s.abbr ? `${s.abbr} ${s.game}` : `${s.name} · ${s.game}`)}</p>
<h1>${esc(`${s.name} ${s.game} results, ${fmtMonth(ym)}`)}</h1>
<div id="rs"><div class="tw"><table class="res"><caption class="small" data-rl>${esc(`${wnOf(s)}, ${fmtMonth(ym)}`)}</caption><thead><tr><th scope="col">Date</th>${s.sessions.map(z => `<th scope="col">${esc(drawName(s, z))}</th>`).join('')}</tr></thead><tbody>${dates.map(d => `<tr id="d${d.slice(8)}"${shut(d) ? ` class="x ${GATED_CLASS}"` : ''}><th scope="row">${dateLink(d)}</th>${s.sessions.map(z => `<td>${cell(of(d, z), d, z)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
${anyShut ? `${gateRow(MONTH_GATE.all.replace('{Month}', fmtMonth(ym)), 'rs')}<p class="small">${esc(MONTH_GATE.how)} <a href="/${s.slug}/">${esc(MONTH_GATE.where.replace('{State}', s.name))}</a></p>` : ''}
${s.sessions.some(z => dates.some(d => of(d, z).length > 1)) ? `<p class="small">${esc(multiLine(s.name))}</p>` : ''}
<p class="small">${esc(refLine(s))}</p>
${nav ? `<p>${nav}</p>` : ''}
<p><a href="/${s.slug}/">${esc(`${s.name} ${s.game} results, last 30 days`)}</a> &middot; <a href="/results/">Every state's latest results</a>${g && !s.pageOnly ? ` &middot; <a href="/${g.slug}/">${esc(`${g.name} in every state`)}</a>` : ''}</p>`,
  });
}

export function streamPage(ctx: Ctx, s: Stream, results: ResultRow[], o: { sample?: boolean } = {}): Page {
  const rs = results.filter(r => r.jurisdiction === s.code && s.sessions.includes(r.session))
    .sort((a, b) => (a.date_et !== b.date_et ? (a.date_et < b.date_et ? 1 : -1) : a.session !== b.session ? (a.session === 'midday' ? -1 : 1) : (a.draw_no ?? 1) - (b.draw_no ?? 1)));
  const state = s.covers ? s.covers.slice(0, -1).join(', ') + ' and ' + s.covers[s.covers.length - 1] : s.name;
  // SEO-1: the first line opens with the phrase people type, then "results today".
  const h1 = s.covers ? `${state} ${s.game} results, and today's 6 numbers (${s.name})` : SEARCH[s.code]?.h1 ?? `${leadOf(s)} results today, and today's 6 numbers`;
  const both = s.sessions.length === 2;
  /** MD-PAGE-01: results, the board card and the email gate, the results table and month pages. No statistics, no record section, no match or proof line. */
  const po = !!s.pageOnly;
  const multi = (sess: 'midday' | 'evening') => maxFor(s.code, sess) > 1;
  const anyMulti = s.sessions.some(multi);
  const info = ctx.data.streams?.find(x => x.jurisdiction === s.code);
  const cells = (rows: ResultRow[], d: string, z: 'midday' | 'evening') => rows.map(cellRow).join('') || `<span class="small">${esc(noResult(ctx, s, d, z))}</span>`;
  const of = (date: string, sess: 'midday' | 'evening') => rs.filter(r => r.date_et === date && r.session === sess);
  const dates = [...new Set(rs.map(r => r.date_et))];
  // The footer keeps the required line as written; in the page body a Canadian stream names its provincial lottery.
  const ref = `<p class="small">${esc(refLine(s))}</p>`;
  const SN = (z: 'midday' | 'evening') => drawName(s, z);
  const td = titleDraws(s);
  const sdLink = (d: string) => (d >= SITE.historyStart ? `<a href="${streamMonthHref(s, d.slice(0, 7))}#d${d.slice(8)}">${fmtDay(d)}</a>` : fmtDay(d));
  const months = [...new Set(rs.filter(r => r.date_et >= SITE.historyStart).map(r => r.date_et.slice(0, 7)))];
  const gp = gamePageOf(s);
  const cap = `<caption class="small" data-rl>${esc(`${wnOf(s)}, by date`)}</caption>`;
  // First paragraph: the phrase players type, once; a shared draw names every member; Canada keeps its own wording.
  // SEO-1 item 2: "results for today" in the first screen, and the other names people type, once.
  const sd = searchDraws(s), aka = akaOf(s);
  const opener = SEARCH[s.code] ? leadOf(s) : s.naming?.stateLottery ? `${s.naming.stateLottery} ${s.game}` : `${s.name} ${s.game}`;
  const intro = s.covers ? `${s.name} ${s.game} is one draw shared by ${state}.`
    : `${opener} results for today and the past 30 days${sd.length && !drawNamesLine(s) ? `, ${sd[0]} and ${sd[1]}` : s.naming && !s.naming.stateLottery ? `, from ${theLottery(s)}` : ''}.${aka.length ? ` Also called ${listNames(aka)}.` : ''}`;
  const os = openStreams(ctx); const i = os.indexOf(s);
  // SEO-2 A: the states next door (geography), where we follow them; a stream with none keeps the two next in the list.
  const beside = (NEIGHBORS[s.code] ?? []).map(c => os.find(x => x.code === c)).filter((x): x is Stream => !!x).slice(0, 5);
  const near = beside.length ? beside : i < 0 || os.length < 3 ? [] : [os[(i + os.length - 1) % os.length], os[(i + 1) % os.length]];
  const qa = stateQA(s);

  // Two result cards: the most recent date on record for each part of the day.
  const latest = s.sessions.map(sess => {
    const d = rs.find(r => r.session === sess)?.date_et;
    return d ? `<div class="rc"><h3>${esc(s.covers ? SN(sess) : `${partOf(s)} ${partWord(s, sess)}`)}, ${fmtDay(d)}</h3>${multi(sess) ? `<p class="small">${esc(multiLine(s.name))}</p>` : ''}<p class="res">${cells(of(d, sess), d, sess)}</p></div>` : '';
  }).join('');

  // Results: all 30 draw days are in the page; a visitor sees the latest 7, the rest and the sort open for a member (soft gate, ruling Q3).
  const d30 = dates.slice(0, 30);
  const x = (d: string) => (d30.indexOf(d) >= STATE.openDays ? ` class="x ${GATED_CLASS}"` : '');
  const table = (ds: string[]) => (!ds.length ? '' : anyMulti
    ? s.sessions.map(sess => `<h3>${esc(SN(sess))}</h3><div class="tw"><table class="res"><thead><tr><th scope="col">Date</th><th scope="col">${multi(sess) ? 'Results' : 'Result'}</th></tr></thead><tbody>${ds.filter(d => of(d, sess).length).map(d => `<tr${x(d)}><th scope="row">${sdLink(d)}</th><td>${cells(of(d, sess), d, sess)}</td></tr>`).join('')}</tbody></table></div>`).join('')
    : `<div class="tw"><table class="res">${cap}<thead><tr><th scope="col">Date</th>${s.sessions.map(z => `<th scope="col">${esc(SN(z))}</th>`).join('')}</tr></thead><tbody>${ds.map(d => `<tr${x(d)}><th scope="row">${sdLink(d)}</th>${s.sessions.map(z => `<td>${cells(of(d, z), d, z)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  const multiNote = anyMulti ? `<p class="small">${esc(multiLine(s.name))}</p>` : '';
  const resultsHtml = d30.length
    ? `<div id="rs">${multiNote}<p class="x"><button class="sbtn" type="button" data-sort="rs" data-alt="${STATE.newest}">${STATE.oldest}</button></p>${table(d30)}</div>${d30.length > STATE.openDays ? gateRow(STATE.all30, 'rs') : ''}`
    : '<p>No result on record yet.</p>';

  // At a glance: the last 30 days, ending on the stream's latest draw day. Draws are counted, never days.
  const end = rs.length ? rs[0].date_et : ctx.today;
  const win = rs.filter(r => r.date_et > dayMinus(end, 30));
  const c = count(win);
  const enough = c.n >= MIN_DRAWS;
  const glance = `<p>${c.n} draws on record in the last 30 days${both ? (td.length && (td[0] !== 'Midday' || td[1] !== 'Evening') ? `: ${c.midday} ${esc(td[0])} and ${c.evening} ${esc(td[1])}` : `: ${c.midday} at midday and ${c.evening} in the evening`) : ''}.</p>
<p>${c.type[1] + c.type[2]} of them had a repeated digit.</p>
${gateRow(STATE.digits, 'gd')}<div id="gd" class="${GATED_CLASS}" data-h hidden>${enough ? digitsTable(c, 'Digits by position, all draws, last 30 days') : `<p>${NOT_ENOUGH}</p>`}</div>
${gateRow(STATE.pairs, 'gp')}<div id="gp" class="${GATED_CLASS}" data-h hidden>${enough ? pairsTable(win, 'Pairs drawn together, all draws, last 30 days') : `<p>${NOT_ENOUGH}</p>`}</div>
${proRow(STATE.sets)}
${countsShort(s, rs, ctx.today)}`;

  // The record in this state: one line a day. The last 3 fully graded days; every day is on /record/{state}/ (JOIN-PROOF-1), open, so nothing here is covered.
  const graded = boardDates(ctx.data, 'allday').filter(d => isFinal(ctx.data, d, 'allday')).reverse().slice(0, STATE.recordDays);
  const dayLine = (d: string) => {
    const seen = new Set<string>();
    const hits = matchesFor(ctx.data, d, 'allday').filter(m => m.jurisdiction === s.code).sort((a, b) => a.rank - b.rank || a.session.localeCompare(b.session))
      .map(m => `${m.posted_order} ${m.match_type === 'straight' ? STATE.exact : STATE.any}, ${SN(m.session)}`).filter(t => !seen.has(t) && !!seen.add(t));
    return `<li><b>${fmtDay(d)}</b> ${hits.length ? esc(hits.join('; ')) : STATE.none}</li>`;
  };
  const record = graded.length ? `<ul class="recl">${graded.map(dayLine).join('')}</ul>
<p><a class="lnk" href="${recordHref(s)}">${esc(`Every graded day in ${s.name}`)}</a></p>` : `<p>No graded board is on record yet.</p>`;

  return layout(ctx, {
    path: `/${s.slug}/`, type: 'state', zk: s.slug, crumbs: [[s.name, `/${s.slug}/`]], wide: true, sample: o.sample, st: cardState(ctx).st, updated: streamAt(ctx, s.code),
    title: streamTitle(s),
    description: streamDescription(s),
    faq: qa.map(([q, a]) => [q, a.replace(/<[^>]+>/g, '')] as [string, string]),
    og: ogPath(s),
    body: `<p class="eyebrow mono">${esc(s.abbr ? `${s.abbr} ${s.game}` : `${s.name} · ${s.game}`)}</p>
<h1>${esc(h1)}</h1>
${compactTop(ctx, `${s.name} ${s.game}`, po ? [] : [s.code])}
<p>${esc(intro)}${drawNamesLine(s) ? ` ${esc(drawNamesLine(s))}` : ''}</p>
${info?.last_import_at ? `<p class="upd sub">${esc(fmtUpdated(new Date(info.last_import_at).toISOString()))}</p>` : ''}
${info?.checked_through ? `<p>Checked against the state source through ${fmtDate(info.checked_through)}.</p>` : ''}
${s.code === 'OK' ? '<p>Evening draw on record. Midday draw not on record here.</p>' : ''}
${latest ? `<div class="rcs">${latest}</div>` : '<p>No result on record yet.</p>'}
${partsOf(s, results).length ? `<p class="small">By part of the day: ${partsOf(s, results).map(z => `<a href="${partHref(s, z)}">${esc(partName(s, z))}</a>`).join(' &middot; ')}</p>` : ''}
${ref}
${boardCard(ctx, 'site_stream', 'state', { stream: s })}
${recordLine}
${po ? `<p>${esc(PAGE_ONLY_LINE.replace('{State}', s.name))}</p>` : ''}
${scheduleBlock(s)}
<nav class="jump" aria-label="On this page"><a href="#results">Results</a>${po ? '' : '<a href="#glance">At a glance</a><a href="#record">Our record</a>'}<a href="#how">How to read this page</a></nav>
<h2 id="results" data-rl>${esc(wnOf(s))}</h2>
<p>${esc(`The numbers ${theLottery(s) ? `${theLottery(s)} drew` : 'drawn'}${td.length ? `, ${td[0]} and ${td[1]}` : ''}.`)}</p>
${resultsHtml}
${ref}
${po ? '' : `<h2 id="glance">${esc(s.name)} at a glance</h2>
<p class="small">Last 30 days, through ${esc(fmtShortY(end))}.</p>
<p>These are counts of past draws. ${esc(VERBATIM.fairness)}</p>
${glance}
<h2 id="record">HitMaster on the record in ${esc(s.name)}</h2>
${record}`}
${leadOpen() ? `<div class="card close"><h2>${STATE.closeH}</h2><a class="btn" href="#email" data-open>${LEAD.button}</a></div>` : ''}
<h2 id="how">How to read this page</h2>
<ul class="list">${[...HOW_TO_READ, ...(s.naming?.former ? [`${s.game} was called ${s.naming.former.name} until ${s.naming.former.until}.`] : [])].map(l => `<li>${esc(l)}</li>`).join('')}</ul>
<h2 id="questions">${esc(`Questions about ${s.name} ${s.game}`)}</h2>
${qa.map(([q, a, rl]) => `<h3${rl ? ' data-rl' : ''}>${esc(q)}</h3>\n<p>${a}</p>`).join('\n')}
${months.length ? `<h2 id="past" data-rl>${esc(s.covers ? `Past ${s.name} ${s.game} winning numbers` : s.game === 'Numbers' ? `Past ${leadOf(s)} results` : `Past ${leadOf(s)} winning numbers`)}</h2>
<p class="small">By month: ${months.map(m => `<a href="${streamMonthHref(s, m)}">${fmtMonth(m)}</a>`).join(' &middot; ')}</p>` : ''}
<p class="small">${SEARCH_LINKS.filter(([p]) => p !== '/win-3-today/' || s.code === 'NY').map(([p, t]) => `<a href="${p}">${esc(t)}</a>`).join(' &middot; ')}</p>
<p class="small"><a href="/results/">Every state's latest results</a>${gp && !po ? ` &middot; <a href="/${gp.slug}/">${esc(`${gp.name} in every state`)}</a>` : ''}${near.length ? ` &middot; ${beside.length ? 'Nearby' : 'Next in the list'}: ${near.map(n => `<a href="/${n.slug}/">${esc(`${n.name} ${n.game}`)}</a>`).join(' &middot; ')}` : ''}</p>`,
  });
}

/**
 * SEO order 4: plain-text questions, visible, no markup, answered only from confirmed facts. The time question is there only
 * where site/drawTimes.ts holds a time read on the lottery's own page. The count question is left out where the number of draws a day was not confirmed (Oklahoma).
 */
/**
 * SEO-2 B (Ledger 12/17 9:55 PM): people search by part of the day ("cash 3 midday", "nc pick 3 evening", "nc pick 3 day").
 * In the states Ledger listed, each part of the day has its own page: the phrase leads the title and the first line, then the
 * latest result of that part, its last 30 draw days, the state's schedule, and one door (the board card).
 * NO THIN PAGE: a part has a page only when it has rows on at least PART_MIN_DAYS draw days.
 * Our rows hold two parts of the day (midday, evening). A state with three or four draws (Georgia's Night, Texas's four) keeps
 * them inside those two, as its state page does and says; no row is labelled with a draw name we do not hold. LEDGER CHECK.
 */
export const PART_STATES = ['GA', 'NC', 'SC', 'TN', 'KY', 'VA', 'OH', 'FL', 'TX', 'NJ', 'NY'] as const;
export const PART_MIN_DAYS = 7;
type DayPart = 'midday' | 'evening';
const partSlug = (s: Stream, z: DayPart) => partWord(s, z).toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const partHref = (s: Stream, z: DayPart) => `/${s.slug}/${partSlug(s, z)}/`;
const partName = (s: Stream, z: DayPart) => `${partOf(s)} ${partWord(s, z)}`;
/** The parts of the day that get a page for this stream, from its own rows. */
export function partsOf(s: Stream, results: ResultRow[]): DayPart[] {
  if (!(PART_STATES as readonly string[]).includes(s.code) || s.sessions.length !== 2 || s.pageOnly) return [];
  const days = (z: DayPart) => new Set(results.filter(r => r.jurisdiction === s.code && r.session === z).map(r => r.date_et)).size;
  const out = (['midday', 'evening'] as DayPart[]).filter(z => s.sessions.includes(z) && days(z) >= PART_MIN_DAYS);
  return new Set(out.map(z => partSlug(s, z))).size === out.length ? out : [];   // two parts never share an address
}
export function partTitle(s: Stream, z: DayPart): string {
  const n = partName(s, z);
  return [`${n} Results Today and the Last 30 Draws`, `${n} Results Today, Last 30 Draws`, `${n} Results Today`].find(t => t.length <= 60) ?? `${n} Results Today`;
}
export function partPage(ctx: Ctx, s: Stream, z: DayPart, results: ResultRow[]): Page {
  const rs = results.filter(r => r.jurisdiction === s.code && r.session === z)
    .sort((a, b) => (a.date_et !== b.date_et ? (a.date_et < b.date_et ? 1 : -1) : (a.draw_no ?? 1) - (b.draw_no ?? 1)));
  const n = partName(s, z), many = maxFor(s.code, z) > 1, other = partsOf(s, results).find(p => p !== z);
  const dates = [...new Set(rs.map(r => r.date_et))].slice(0, 30);
  const of = (d: string) => rs.filter(r => r.date_et === d);
  const info = ctx.data.streams?.find(x => x.jurisdiction === s.code);
  const ref = `<p class="small">${esc(refLine(s))}</p>`;
  const x = (d: string) => (dates.indexOf(d) >= STATE.openDays ? ` class="x ${GATED_CLASS}"` : '');
  const day = (d: string) => (d >= SITE.historyStart ? `<a href="${streamMonthHref(s, d.slice(0, 7))}#d${d.slice(8)}">${fmtDay(d)}</a>` : fmtDay(d));
  const months = [...new Set(rs.filter(r => r.date_et >= SITE.historyStart).map(r => r.date_et.slice(0, 7)))].slice(0, 3);
  const desc = [`${n} results today and the last 30 draws, updated after every draw. Plus today's six HitMaster numbers, free.`, `${n} results today and the last 30 draws, updated after every draw.`].find(t => t.length <= 155)!;
  return layout(ctx, {
    path: partHref(s, z), type: 'statepart', zk: s.slug, crumbs: [[s.name, `/${s.slug}/`], [partWord(s, z), partHref(s, z)]], wide: true, st: cardState(ctx).st, updated: streamAt(ctx, s.code),
    title: partTitle(s, z), description: desc, og: ogPath(s),
    body: `<p class="eyebrow mono">${esc(s.abbr ? `${s.abbr} ${s.game}` : `${s.name} · ${s.game}`)}</p>
<h1>${esc(`${n} results today`)}</h1>
<p>${esc(`${n} results for today and the last 30 draws, from ${theLottery(s) || 'the lottery'}.`)}${drawNamesLine(s) ? ` ${esc(drawNamesLine(s))}` : ''}</p>
${info?.last_import_at ? `<p class="upd sub">${esc(fmtUpdated(new Date(info.last_import_at).toISOString()))}</p>` : ''}
<div class="rcs"><div class="rc"><h3>${esc(n)}, ${fmtDay(dates[0])}</h3>${many ? `<p class="small">${esc(multiLine(s.name))}</p>` : ''}<p class="res">${of(dates[0]).map(cellRow).join('')}</p></div></div>
${ref}
${boardCard(ctx, 'site_stream', 'statepart', { stream: s })}
${scheduleBlock(s)}
<h2 id="results" data-rl>${esc(`${n}: the last 30 draws`)}</h2>
<div id="rs"><p class="x"><button class="sbtn" type="button" data-sort="rs" data-alt="${STATE.newest}">${STATE.oldest}</button></p><div class="tw"><table class="res"><thead><tr><th scope="col">Date</th><th scope="col">${many ? 'Results' : 'Result'}</th></tr></thead><tbody>${dates.map(d => `<tr${x(d)}><th scope="row">${day(d)}</th><td>${of(d).map(cellRow).join('')}</td></tr>`).join('')}</tbody></table></div></div>${dates.length > STATE.openDays ? gateRow(STATE.all30, 'rs') : ''}
${ref}
<p class="small"><a href="/${s.slug}/">${esc(`${leadOf(s)} results, both parts of the day`)}</a>${other ? ` &middot; <a href="${partHref(s, other)}">${esc(partName(s, other))}</a>` : ''}${months.length ? ` &middot; By month: ${months.map(m => `<a href="${streamMonthHref(s, m)}">${fmtMonth(m)}</a>`).join(' &middot; ')}` : ''}</p>
<p class="small">${SEARCH_LINKS.filter(([p]) => p !== '/win-3-today/' || s.code === 'NY').map(([p, t]) => `<a href="${p}">${esc(t)}</a>`).join(' &middot; ')}</p>`,
  });
}

/**
 * SEO-2 A: the draw schedule, above the archive. Each draw's name, its time as the lottery itself writes it (the state's own time),
 * and its days. From site/drawTimes.ts only: no build reads a lottery site. Bet cutoffs are NOT on file, so none is shown and the
 * page says so. A stream with no time on file lists its draws by name and says the times are not on file. LEDGER CHECK (both).
 */
const SCHEDULE = {
  byHand: "Times entered by hand on {date}, not read from the lottery's page. The lottery's own site is the authority.", noCutoff: 'The cutoff to buy a ticket for each draw is set by the lottery and is not listed here.',
  noTimes: 'The times of the draws are not on file here.',
  noTime: 'not on file',
} as const;
function scheduleBlock(s: Stream): string {
  const rows = scheduleRows(s.code), names = allDraws(s);
  if (!rows.length && !names.length) return '';
  const days = rows.some(r => r.days);   // the column is there only where the lottery states the days
  const h = `<h2 id="schedule">${esc(`${leadOf(s)} draw schedule`)}</h2>`;
  const foot = `<p class="small">${esc(SCHEDULE.noCutoff)} ${esc(VERBATIM.notAffiliated.replace(/^18\+ only\. /, ''))}</p>`;
  if (!rows.length) return `${h}\n<p>${esc(`${names.length === 1 ? 'One draw a day' : `${names.length} draws a day`}: ${listNames(names)}. ${SCHEDULE.noTimes}`)}</p>\n${foot}`;
  return `${h}
<div class="tw"><table class="res sch"><thead><tr><th scope="col">Draw</th><th scope="col">Time, ${esc(s.name)} time</th>${days ? '<th scope="col">Days</th>' : ''}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${esc(r.time ?? SCHEDULE.noTime)}</td>${days ? `<td>${esc(r.days)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
<p class="small">${esc(byHand(s.code) ? SCHEDULE.byHand.replace('{date}', fmtDate(HAND_ON)) : `Times as written on ${scheduleSource(s.code)}, read ${fmtDate(READ_ON)}.`)} ${esc(SCHEDULE.noCutoff)} ${esc(VERBATIM.notAffiliated.replace(/^18\+ only\. /, ''))}</p>`;
}
/** SEO-2 A: the four search pages, linked from every state page (the New York one from New York's). */
const SEARCH_LINKS: [string, string][] = [['/pick-3-numbers-today/', 'Pick 3 numbers for today'], ['/all-states-lottery-results/', 'All states lottery results'], ['/3-digit-lottery/', '3 digit lottery'], ['/win-3-today/', 'Win 3 today']];

/**
 * SEO-2 A (Ledger 12/17 9:55 PM): the questions people type, two lines each, with the questions markup. Added: how straight and box
 * read, where the record starts, and the searcher's own "prediction" question with our standing answer (the one place the word may be).
 */
function stateQA(s: Stream): [string, string, boolean?][] {
  const draws = allDraws(s);
  const known = s.naming || LISTED_DRAWS[s.code];
  const count = !known || s.code === 'OK' ? '' : draws.length > 2 ? `${COUNT_WORD[draws.length].replace(/^./, c => c.toUpperCase())} a day.`
    : draws.length === 2 ? `Two: ${draws[0]} and ${draws[1]}.` : s.sessions.length === 1 ? 'One.' : '';
  const qs: [string, string, boolean?][] = [
    [`What are the ${wnOf(s)}?`, `The latest results are in the <a href="#results">results table</a> on this page, with the last 30 days of draws.`, true],
    ...(count ? [[`How many ${s.game} drawings are there each day in ${s.name}?`, esc(count)] as [string, string]] : []),
    ...(timeAnswer(s.code) ? [[`What time is the ${s.name} ${s.game} drawing?`, esc(timeAnswer(s.code))] as [string, string]] : []),
    [`How do straight and box work in ${s.game}?`, 'Straight: your three digits in the exact order drawn. Box: the same three digits in any order.'],
    [`What does HitMaster post for ${s.name}?`, `${esc(VERBATIM.definition)} The six numbers are the same for every state.`],
    ['How far back does the HitMaster record go?', '<a href="/record/">The record</a> holds the full history: every board, every match and every miss.'],
    [predictionQuestion(s.game), esc(SEARCH_PAGES.today.answer)],
  ];
  return qs;
}

/**
 * Every stream's latest draws on record, one row a stream, each linked to its state page. SITE-FIX-1 (Ledger 12/16 2:57 PM):
 * State and game | Midday | Evening. A draw is its three tiles with the date under them, in one cell; a part of the day with no draw is a dash.
 */
function latestTable(ctx: Ctx, list: Stream[], caption: string): string {
  const row = (s: Stream) => {
    const rs = ctx.data.results.filter(r => r.jurisdiction === s.code && s.sessions.includes(r.session));
    const cell = (z: Stream['sessions'][number]) => {
      const d = rs.filter(r => r.session === z).map(r => r.date_et).sort().pop();
      if (!d) return `<td><span class="none" role="img" aria-label="${s.sessions.includes(z) ? 'Not on record' : 'No draw'}">-</span></td>`;
      const on = rs.filter(r => r.session === z && r.date_et === d).sort(byDraw);   // the last one of that part of the day; the state page has them all
      return `<td>${cellRow(on[on.length - 1])}<span class="dt">${fmtShort(d)}${on.length > 1 ? `, +${on.length - 1} more` : ''}</span></td>`;
    };
    return `<tr><th scope="row"><a href="/${s.slug}/">${esc(s.name)}</a><span class="gm">${esc(s.game)}</span></th>${cell('midday')}${cell('evening')}</tr>`;
  };
  return `<div class="tw"><table class="res lat"><caption class="small" data-rl>${esc(caption)}</caption><thead><tr><th scope="col">State and game</th><th scope="col">Midday</th><th scope="col">Evening</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>`;
}
const gameLinks = (ctx: Ctx) => GAME_PAGES.filter(g => openStreams(ctx).some(s => gamePageOf(s) === g)).map(g => `<a href="/${g.slug}/">${esc(g.name)}</a>`).join(' &middot; ');

/** SEO order 5a: every stream's latest draws in one table. */
export function resultsIndexPage(ctx: Ctx): Page {
  const os = openStreams(ctx);
  return layout(ctx, {
    path: '/results/', type: 'results', crumbs: [['Results', '/results/']], wide: true, updated: dataAt(ctx),
    title: 'Pick 3 Results Today, All States | HitMaster ZK6',
    description: `The latest daily three-digit draw on record for ${os.length === STREAMS.length ? `all ${STREAMS.length} games we follow` : `${os.length} of the ${STREAMS.length} games we follow`}, in one table, with a link to each state's last 30 days. Shown for reference.`,
    body: `<h1>Pick 3 results today, all states</h1>
<p>The latest draw on record for each daily three-digit game we follow, under the name its lottery gives it. Each state links to its own page.</p>
<p>See every state on one screen. <a href="${esc(SITE.siteDoors.freeAccountUrl)}">Log in.</a></p>
${os.length ? latestTable(ctx, os, 'Latest winning numbers, by state') : '<p>No result on record yet.</p>'}
<p class="small">${esc(VERBATIM.reference)}</p>
${gameLinks(ctx) ? `<p>By game name: ${gameLinks(ctx)}</p>` : ''}
<p><a href="/record/">HitMaster's record</a> &middot; <a href="/how-we-grade/">How we grade</a></p>`,
  });
}

/**
 * ORDER SEO-1 item 3: four search pages. Each answers the searcher in its first line, then our board, then results.
 * "Prediction" appears only as the searcher's question (SEARCH_QUESTIONS), with our answer after it.
 */
const SEARCH_PAGES = {
  today: {
    path: '/pick-3-numbers-today/', crumb: 'Pick 3 numbers for today',
    title: 'Pick 3 Numbers for Today: 6 Free, Before the Draw',
    description: "Pick 3 numbers for today: HitMaster's six, free. Pick 3 today in every state, and Pick 3 for today graded the same day.",
    h1: 'Pick 3 numbers for today',
    first: "Today's six Pick 3 numbers from HitMaster are below: posted before the draw, free, and graded the same day against every state's results.",
    resultsH: 'Pick 3 today: the latest results',
    answer: 'No. Every combination is equally likely on every draw, and nobody can tell which one will come up. Our six are entries on the record: posted before the draw and graded the same day, every match and every miss kept.',
  },
  all: {
    path: '/all-states-lottery-results/', crumb: 'All states lottery results',
    title: 'All States Lottery Results Today: Pick 3, Cash 3, Daily 3',
    description: 'All states lottery results for the daily three-digit game: the latest midday and evening draw in every state we follow, in one table, with each state\'s past 30 days.',
    h1: 'All states lottery results today',
    first: 'The latest daily three-digit results in every state we follow, midday and evening, are in the table below. Each state links to its past 30 days.',
  },
  digit: {
    path: '/3-digit-lottery/', crumb: '3 digit lottery',
    title: '3 Digit Lottery: Pick 3, Cash 3 and Daily 3 Results Today',
    description: 'A 3 digit lottery draws three digits, 0 to 9 each: 1,000 possible numbers. Pick 3, Cash 3, Daily 3, Play 3 and Numbers results today, by state.',
    h1: '3 digit lottery',
    first: 'A 3 digit lottery game draws three digits, each from 0 to 9, so there are 1,000 possible numbers. Each lottery we follow holds one under its own name: Pick 3, Cash 3, Daily 3, Play 3 or Numbers.',
  },
  win3: {
    path: '/win-3-today/', crumb: 'Win 3 today',
    title: 'Win 3 Today: Midday and Evening, NY Numbers Results',
    description: "Win 3 today: New York Numbers results, midday and evening, updated after every draw, with the past 30 days. Plus today's six HitMaster numbers, free.",
    h1: 'Win 3 today: midday and evening',
    first: "Win 3 is what many players call New York's Numbers game. Today's New York Numbers results, midday and evening, are below.",
  },
} as const;

export function searchPages(ctx: Ctx): Page[] {
  const os = openStreams(ctx);
  if (!os.length) return [];
  const ref = `<p class="small">${esc(VERBATIM.reference)}</p>`;
  const page = (k: keyof typeof SEARCH_PAGES, src: SourcePage, rest: string, o: { stream?: Stream } = {}): Page => {
    const P = SEARCH_PAGES[k];
    return layout(ctx, {
      path: P.path, type: 'guide', crumbs: [[P.crumb, P.path]], wide: true, updated: dataAt(ctx),
      title: P.title, description: P.description,
      body: `<h1>${esc(P.h1)}</h1>
<p>${esc(P.first)}</p>
${boardCard(ctx, src, 'guide', { ...o, door: !!SITE.siteDoors.freeAccountUrl })}
${rest}
${ref}`,
    });
  };
  const T = SEARCH_PAGES.today;
  const out = [
    page('today', 'site_today', `<h2>${esc(T.resultsH)}</h2>
${latestTable(ctx, os, 'Latest winning numbers, by state')}
<h2>${esc(SEARCH_QUESTIONS[0])}</h2>
<p>${esc(T.answer)} <a href="/how-we-grade/">How we grade</a></p>
<p><a href="/all-states-lottery-results/">All states lottery results</a> &middot; <a href="/record/">HitMaster's record</a></p>`),
    page('all', 'site_today', `${latestTable(ctx, os, 'Latest winning numbers, by state')}
${gameLinks(ctx) ? `<p>By game name: ${gameLinks(ctx)}</p>` : ''}
<p><a href="/pick-3-numbers-today/">Pick 3 numbers for today</a> &middot; <a href="/3-digit-lottery/">3 digit lottery</a></p>`),
    page('digit', 'site_today', `<h2>3 digit lottery results today, by state</h2>
${latestTable(ctx, os, 'Latest winning numbers, by state')}
${gameLinks(ctx) ? `<p>By game name: ${gameLinks(ctx)}</p>` : ''}
<p>${esc(VERBATIM.fairness)}</p>
<p><a href="/pick-3-numbers-today/">Pick 3 numbers for today</a> &middot; <a href="/all-states-lottery-results/">All states lottery results</a></p>`),
  ];
  const ny = os.find(x => x.code === 'NY');
  if (ny) out.push(page('win3', 'site_stream', `${latestTable(ctx, [ny], 'New York Numbers results, latest')}
<p><a href="/${ny.slug}/">${esc('New York Numbers results, past 30 days')}</a> &middot; <a href="/pick-3-numbers-today/">Pick 3 numbers for today</a></p>`, { stream: ny }));
  return out;
}

/** SEO order 5b: one page per game NAME that more than one lottery uses. */
export function gamePage(ctx: Ctx, g: (typeof GAME_PAGES)[number]): Page | null {
  const list = openStreams(ctx).filter(s => gamePageOf(s) === g);
  if (!list.length) return null;
  const all = STREAMS.filter(s => gamePageOf(s) === g);
  const names = listNames(all.map(s => s.name));
  const d1 = `${g.name} results for ${names}: the latest draw on record for each, with a link to 30 days of results. Shown for reference.`;
  return layout(ctx, {
    path: `/${g.slug}/`, type: 'game', crumbs: [[g.name, `/${g.slug}/`]], wide: true, updated: dataAt(ctx),
    title: `${g.name} Results Today, by State | HitMaster ZK6`,
    description: d1.length <= 155 ? d1 : `${g.name} results for the ${all.length} states and provinces that use the name: the latest draw on record for each, with 30 days of results.`,
    body: `<h1>${esc(`${g.name} results today, by state`)}</h1>
${compactTop(ctx, g.name, all.map(s => s.code), true)}
${latestTable(ctx, list, `Latest ${g.name} winning numbers, by state`)}
<p>${esc(`${all.length} lotteries we follow call their daily three-digit game ${g.name}: ${names}. Each row shows the name as that lottery writes it.`)}</p>
<p class="small">${esc(VERBATIM.reference)}</p>
<p><a href="/results/">Every state's latest results</a> &middot; Other game names: ${GAME_PAGES.filter(x => x !== g && openStreams(ctx).some(s => gamePageOf(s) === x)).map(x => `<a href="/${x.slug}/">${esc(x.name)}</a>`).join(' &middot; ')}</p>`,
  });
}

/** SEO order 5c: DRAFT for Ledger. No personal name without the operator's word. */
export function aboutPage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/about/', type: 'about', crumbs: [['About', '/about/']], updated: REVISED,
    title: 'About HitMaster ZK6: what it is and what it is not',
    description: 'What HitMaster ZK6 is and is not, how results get onto this site, and how to reach us.',
    body: `<h1>About HitMaster ZK6</h1>
<h2>What it is</h2>
<p>${esc(VERBATIM.definition)}</p>
<p>We post six three-digit numbers a day, then grade them against the results of 39 daily three-digit games in 42 states and provinces. Every match and every miss stays on the record.</p>
<h2>What it is not</h2>
<p>We do not sell tickets. HitMaster ZK6 is independent: it is not part of, affiliated with or endorsed by any state or provincial lottery, retailer or ticket seller. We do not promise an outcome. ${esc(VERBATIM.fairness)}</p>
<h2>How results get here</h2>
<p>Results are entered by hand each day from published results. They are shown for reference. Always confirm with your state or provincial lottery.</p>
<h2>Contact</h2>
<p>Write to <a href="mailto:${MEMBER_HELP_EMAIL}">${MEMBER_HELP_EMAIL}</a>.</p>
<h2>HitMaster elsewhere</h2>
<ul class="list">${publicAccounts().map(a => `<li><a href="${a.url}" target="_blank" rel="noopener">${a.name}</a>${a.profile ? `, ${a.handle}` : ', on Facebook'}</li>`).join('')}</ul>
<p><a href="/how-it-works/">How it works</a> &middot; <a href="/how-we-grade/">How we grade</a> &middot; <a href="/record/">The record</a></p>`,
  });
}

/** SEO order 5d: DRAFT for Ledger. The grading and late-board rules in plain words (the rules the site's views apply). */
export function gradePage(ctx: Ctx): Page {
  return layout(ctx, {
    path: '/how-we-grade/', type: 'grade', crumbs: [['How we grade', '/how-we-grade/']], updated: REVISED,
    title: 'How HitMaster ZK6 grades a board',
    description: 'The rules behind the record: what counts as a match, which draws a board is graded against, and when a match is not shown.',
    body: `<h1>How we grade</h1>
<h2>What counts as a match</h2>
<p>${COPY.straight}: ${COPY.straightExplain} ${COPY.box}: ${COPY.boxExplain} A number that matched no draw is a miss. Misses are kept and shown the same as matches.</p>
<h2>Which draws a board is graded against</h2>
<p>The All-Day board is graded against every draw on record that day, midday and evening, in every state and province we follow. The Midday board is graded against that day's midday draws. The Evening board is graded against that day's evening draws.</p>
<h2>Boards completed late</h2>
<p>Some past boards were completed after their draws. They are graded the same way and count in the totals.</p>
<h2>When a match is not shown</h2>
<p>Where we have no closing time on file for a draw, its match is not shown. A board that could have been built with its own draw's result is given no marks.</p>
<h2>When a day is final</h2>
<p>A day is marked fully graded once its results are on record. Until then the record says the day is still being graded.</p>
<h2>Where the results come from</h2>
<p>Results are entered by hand each day from published results. ${esc(VERBATIM.reference)}</p>
<p><a href="/record/">The record</a> &middot; <a href="/how-it-works/">How it works</a> &middot; <a href="/about/">About</a></p>`,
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
    path: dateHref(date), type: 'date', updated: rowsAt(rs), crumbs: [[fmtDate(date), dateHref(date)]], wide: true, sample: o.sample,
    index: n >= SITE.indexableAtStreams,
    title: `${fmtDate(date)}: three-digit draws by state | HitMaster ZK6`,
    description: `Every three-digit draw on record for ${fmtDate(date)}, by state and session. ${covers(n)}`,
    body: `<h1>Three-digit draws for ${fmtDate(date)}</h1>
<p class="sub">${covers(n)}</p>
<h2>Midday draws</h2>
${group('midday')}
<p class="small">${esc(VERBATIM.reference)}</p>
<div class="wrap" style="margin-left:0">${askCard(ctx, 'date', 'We post six signals a day and grade them against draws like these.')}</div>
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
    path: `/number/${nnn}/`, type: 'number', updated: rowsAt(any), crumbs: [[dashed, `/number/${nnn}/`]], wide: true, sample: o.sample,
    index: n >= SITE.indexableAtStreams,
    title: `${nnn}: every draw on record`,
    description: `Where and when ${dashed} drew, by state and session, exact order and any order.`,
    body: `<div class="h1row"><h1>${dashed}: where and when it drew</h1><span class="hero">${signal(nnn, 'plain', spaced(nnn))}</span></div>
<p class="sub">${covers(n)}</p>
<p>${esc(VERBATIM.fairness)}</p>
<h2>Drawn in this exact order</h2>
${table(exact, `${times(exact.length)} on record in the order ${dashed}.`, false)}
<div class="wrap" style="margin-left:0">${askCard(ctx, 'number', 'Following a number? We post six signals a day and grade them in the open.', ["See today's six signals", '/today/'])}</div>
<h2>Drawn in any order</h2>
${table(any, `${times(any.length)} on record with the digits ${dashed} in any order.`, true)}
<p class="small">${esc(VERBATIM.reference)}</p>`,
  });
}

export { STREAMS };
