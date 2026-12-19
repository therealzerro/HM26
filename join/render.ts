/** MKT-109 — the join page and its privacy page. Two files of HTML, one inline style, one inline script, no font file. */
import { BEST_COPY as BB } from '../constants/bestBoardCopy';
import { BOARD_ORDER, isProBoard } from '../lib/bestBoard';
import { SLOW_MAIL_DOMAIN } from '../constants/slowMail';
import { COPY, CONSENT, JOIN, LOGIN, PRIVACY, PRO7_PAGE, PRO_WEEK_DOOR, SINCE, STATES } from './config';
import { ANALYTICS_PRIVACY, TAG_STATIC_JS } from '../constants/analytics';
import { GRADED_COPY } from '../constants/homeGradedCopy';
import { RECORD_COPY, SCORED_CSS, scoredSheet } from '../constants/recordCopy';
import { OPEN_JS } from '../site/openBoard';
import { ZK30_CTA, ZK30_STAMP_CSS, zk30Js, zk30Stamp } from '../constants/zk30Copy';
import { PLAIN_HELP_BEFORE, PLAIN_HELP_LINK, PLAIN_HELP_URL, PLAIN_JOIN_LINE } from '../constants/plainLines';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:#1E1B4B;background:linear-gradient(#1E1B4B 70%,#0A0A0F);min-height:100vh;color:#F7F6FC;font:17px/25px system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main,footer{max-width:520px;margin:0 auto;padding:0 20px}header{max-width:520px;margin:0 auto;padding:14px 20px 6px;display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px}header a{display:flex;align-items:center;gap:10px;min-height:48px;color:inherit;text-decoration:none}header img{border-radius:50%}
h1{font-size:30px;line-height:34px;margin:8px 0 8px}h2{font-size:19px;line-height:25px;margin:24px 0 6px}p{margin:0 0 14px}.sub{font-size:16px;line-height:23px;margin:0 0 14px}
label{display:block;font-weight:700;font-size:15px;line-height:20px;margin:0 0 4px}input,select{display:block;width:100%;min-height:48px;padding:6px 12px;border:2px solid #F7F6FC;border-radius:12px;font:inherit;color:#15132E;background:#fff;margin:0 0 10px}
button,.btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;padding:8px 20px;border:0;border-radius:14px;background:#FBBF24;color:#15132E;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.btn.two{margin-top:12px;background:none;color:#F7F6FC;border:2px solid #F7F6FC}button[disabled]{opacity:.6}
[data-ts]:not(:empty){margin:0 0 10px}.consent{font-size:14px;line-height:20px;text-align:center;margin:8px 0 0}.consent a[href^=tel]{white-space:nowrap}.msg{font-weight:700;margin:10px 0 0}.done{font-weight:700;font-size:19px;line-height:27px;margin:8px 0 16px}
.below{font-size:14px;line-height:21px;margin:18px 0 0;opacity:.92}footer{padding-top:14px;padding-bottom:24px;font-size:13px;line-height:19px;opacity:.85}footer p{margin:0 0 6px}a{color:#F7F6FC}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #FBBF24;outline-offset:2px}[hidden]{display:none!important}.nojs{font-weight:700}.js .nojs{display:none}form{display:none}.js form{display:block}.chk{display:flex;align-items:center;gap:12px;font-weight:400;font-size:16px;line-height:22px;min-height:48px;margin:0 0 10px}.chk input{display:inline-block;flex:none;width:24px;height:24px;min-height:0;padding:0;margin:0;border:0;accent-color:#FBBF24}
header small{display:block;font-size:13px;line-height:18px;font-weight:400;opacity:.85}.six{display:flex;gap:6px;margin:4px 0 14px}.six i{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:34px;border:1px solid rgba(251,191,36,.45);border-radius:8px;background:#141228}.six s{width:7px;height:10px;border-radius:2px;background:rgba(244,242,255,.28)}
.alt{margin:26px 0 0;padding:4px 0 0;border-top:1px solid rgba(244,242,255,.25)}.tag{display:inline-block;font-size:14px;line-height:20px;font-weight:800;padding:3px 10px;border-radius:8px;color:#15132E;background:#B9A6FF}.tag.n{background:#6EE7B7}[data-mode=create] .si,[data-mode=signin] .cr{display:none}.x{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;margin:10px 0 0}.x a,button.l{display:inline-flex;align-items:center;width:auto;min-height:48px;padding:0;background:none;color:#B9A6FF;font-weight:700;text-decoration:underline}`;

/** The one script: reads ?src=, loads the bot check when a field is first touched, posts to this host's own /lead, swaps the form for the message in place. */
const JS = String.raw`document.documentElement.className='js';(function(){var d=document,f=d.querySelector('form'),done=d.querySelector('[data-done]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.msg'),btn=f.querySelector('button'),inp=f.querySelector('input'),sel=f.querySelector('select'),tok='',wid=null,want=false,q='';try{q=new URLSearchParams(location.search).get('src')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'';d.querySelectorAll('a[data-acc]').forEach(function(a){var h=a.getAttribute('href');a.setAttribute('href',h+(h.indexOf('?')<0?'?':'&')+'src='+(src||'join_front'))});function say(t){msg.textContent=t;msg.hidden=!t}function stop(){want=false;btn.disabled=false;say(g('data-fail'))}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want)stop()}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want)stop()};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(g('data-ep'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),page:'join',stream:sel.value||null,src:src||null,consent:g('data-consent'),token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){window.hmv&&hmv('join_submit');d.querySelector('[data-form]').hidden=true;done.hidden=false;done.querySelector('p').focus();window.scrollTo(0,0)}else{say(j&&j.error==='email'?g('data-bad'):g('data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);sel.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}})})();`;

const DESCRIPTION = LOGIN.description;
/**
 * JOIN-PROOF-1: Home's graded card for a visitor. The words are in the page; the board comes from the site's public file when the page
 * opens (yesterday's best board, never today's). A board covered in that file is asked for once it has opened to Free (OPEN-TIMES-1). No file, a bad one or one older than 3 days: the card stays away.
 * It never opens over someone who is already typing. Everything from the file is checked and set as text.
 */
const PF_CSS = `.pf{margin:22px 0 0;padding:14px 12px 8px;border:1.5px solid rgba(251,191,36,.5);border-radius:16px;background:#120A1F}.pf h2{margin:0 0 4px}.pf .s{font-size:14px;line-height:20px;margin:0 0 12px;color:#C9C3DA}.pf ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.pf ol li{min-height:96px;border:1.5px solid rgba(167,139,250,.45);border-radius:10px;padding:5px;display:flex;flex-direction:column;color:#B9B0D0}.pf ol u{align-self:flex-start;font-size:10px;line-height:14px;font-weight:800;text-decoration:none;border:1px solid;border-radius:6px;padding:0 5px}.pf ol b{font:800 24px/30px ui-monospace,Menlo,Consolas,monospace;letter-spacing:2px;text-align:center;margin:auto 0}.pf ol p{margin:0;font-size:11px;line-height:14px;font-weight:700;text-align:center}.pf .x{display:flex;margin:0;background:#ffd93d;border-color:#ffd93d;color:#0A0613}.pf .y{background:#34c759;border-color:#34c759;color:#0A0613}.pf .k{margin:12px 0;border-left:3px solid #2bffcc;background:rgba(43,255,204,.08);border-radius:8px;padding:10px 12px;font-weight:800;font-size:15px;line-height:21px}.pf .how{text-align:left}.pf .bl{margin:0 0 4px;font-size:15px;line-height:21px;font-weight:800;color:#FBBF24}.pf ol+*{margin-top:12px}.pf [data-pc] .btn{margin-top:12px}.gp{border:3px solid #FBBF24;box-shadow:0 0 0 3px rgba(251,191,36,.22)}.pf ol b.cv{letter-spacing:3px;opacity:.45;font-size:20px}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}${SCORED_CSS}`;
const PF_JS = OPEN_JS + String.raw`;(function(){var d=document,c=d.querySelector('[data-pf]'),f=d.querySelector('form');if(!c||!window.fetch)return;function q(n){return c.querySelector('['+n+']')}function el(t,k,x){var e=d.createElement(t);if(k)e.className=k;if(x)e.textContent=x;return e}function day(n){return new Date(Date.now()-n*864e5).toLocaleDateString('en-CA',{timeZone:'America/New_York'})}fetch(c.getAttribute('data-pf')).then(function(r){return r.ok?r.json():null}).then(function(j){hmOpen(j,'/board',draw)}).catch(function(){});function draw(j){if(!j||[day(1),day(2),day(3)].indexOf(j.d)<0||!Array.isArray(j.t)||j.t.length!==6)return;var o=q('data-pl'),N={allday:1,midday:1,evening:1},b=N[j.b]?j.b:'allday',pro=b!=='allday',cv=j.c===1;if(cv&&!pro)return;for(var i=0;i<6;i++){var t=j.t[i];if(!(cv?t[0]==='':/^\d{3}$/.test(t[0])))return;var k=t[2]==='x'||t[2]==='y'?t[2]:'',l=el('li',k);if(typeof t[1]==='number')l.appendChild(el('u','','ZK6 '+t[1]));l.appendChild(el('b',cv?'cv':'',cv?'▮▮▮':t[0]));l.appendChild(k?el('p','',(k==='x'?'★ ':'◎ ')+String(t[3]).slice(0,60)):el('em','vh',c.getAttribute(cv?'data-cov':'data-miss')));o.appendChild(l)}q('data-ph').textContent=j.d===day(1)?c.getAttribute('data-y'):String(j.h).slice(0,80);var y=j.d===day(1);q('data-ps').textContent=(j.n===1?c.getAttribute(y?'data-of3':'data-of3d')+' ':'')+(pro?(j.on===1?c.getAttribute('data-had'):''):c.getAttribute(j.on===1?'data-on':'data-late'));q('data-pb').textContent=c.getAttribute('data-b-'+b);if(pro){c.className='pf gp';q('data-pc').hidden=false}if(j.s){q('data-pk').textContent=String(j.s).slice(0,120);q('data-pk').hidden=false}if(f&&f.contains(d.activeElement))return;c.hidden=false}})();`;
const proofCard = (): string => `<section class="pf" data-pf="${esc(JOIN.proof)}" data-y="${esc(GRADED_COPY.title)}" data-on="${esc(GRADED_COPY.subOn)}" data-late="${esc(GRADED_COPY.subLate)}" data-miss="${RECORD_COPY.miss}" data-cov="${BB.coveredTile}" data-of3="${esc(BB.of3)}" data-of3d="${esc(BB.of3Day)}" data-had="${esc(BB.proHad)}" ${BOARD_ORDER.map(s => `data-b-${s}="${esc((isProBoard(s) ? BB.labelPro : BB.label).replace('{Board}', BB.board[s]))}"`).join(' ')} hidden>
<h2 data-ph></h2><p class="bl" data-pb></p><p class="s" data-ps></p><ol data-pl></ol><p class="k" data-pk hidden></p>
<p data-pc hidden><a class="two btn" data-acc href="/login/">${esc(BB.six)}</a></p>
<p class="s" style="margin-top:12px">${esc(GRADED_COPY.line)}</p>
<a class="btn two" data-rec href="${esc(JOIN.record)}">${RECORD_COPY.link}</a>
${scoredSheet()}</section>`;

function shell(o: { path: string; title: string; description: string; body: string; index: boolean; script?: string; css?: string; og?: string; /** GA-1: the operator's switch. */ analytics?: boolean }): string {
  const abs = (p: string) => (JOIN.origin ? JOIN.origin + p : p);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
${o.index ? '' : '<meta name="robots" content="noindex">\n'}${JOIN.origin ? `<link rel="canonical" href="${esc(abs(o.path))}">\n<meta property="og:url" content="${esc(abs(o.path))}">\n` : ''}<meta property="og:type" content="website">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:image" content="${esc(abs(o.og ?? '/og.png'))}">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="/anchor.jpg">
<style>${CSS}${o.css ?? ''}</style>
</head><body>
<header><a href="/"><img src="/anchor.jpg" alt="" width="32" height="32"><span>HitMaster ZK6<small>${esc(SINCE)}</small></span></a></header>
<main>
<div class="six" aria-hidden="true">${'<i><s></s><s></s><s></s></i>'.repeat(6)}</div>
${o.body}
</main>
<footer><p>${esc(COPY.footer)}</p><p>${o.path === '/privacy/' ? '<a href="/">Back</a>' : '<a href="/privacy/">Privacy</a>'}</p></footer>
${o.script ? `<script>${o.script}</script>\n` : ''}${o.analytics ? `<script>${TAG_STATIC_JS}</script>\n` : ''}</body></html>
`;
}

export function joinPage(index: boolean, proWeek = false, analytics = false): string {
  return shell({
    path: '/', title: COPY.title, description: DESCRIPTION, index, script: `${JS}${PF_JS}${zk30Js(ZK30_CTA.join)}`, css: PF_CSS + ZK30_STAMP_CSS, analytics,
    body: `<div data-form><span class="tag n">${esc(LOGIN.tagNew)}</span><h1>${esc(COPY.h1)}</h1>
<p class="sub">${esc(COPY.sub)}</p>
<a class="btn" data-acc href="/login/">${esc(proWeek ? PRO_WEEK_DOOR.button : COPY.account)}</a>
${proWeek ? `<p class="consent">${esc(PRO_WEEK_DOOR.line)}</p>\n<p class="consent">${esc(PLAIN_JOIN_LINE)} ${esc(PLAIN_HELP_BEFORE)} <a href="${esc(PLAIN_HELP_URL)}">${esc(PLAIN_HELP_LINK)}</a>.</p>\n` : ''}<p class="x">${esc(LOGIN.lead)} <a data-acc href="/login/?mode=signin">${esc(LOGIN.cross)}</a></p>
${proofCard()}
<p class="zkp">${zk30Stamp('join')}</p>
<div class="alt"><h2>${esc(COPY.listHead)}</h2>
<p class="sub">${esc(COPY.list)}</p>
<p class="nojs">This form needs JavaScript turned on.</p>
<form data-ep="${esc(JOIN.endpoint)}" data-key="${esc(JOIN.siteKey)}" data-consent="${CONSENT}" data-bad="${esc(COPY.bad)}" data-fail="${esc(COPY.fail)}" novalidate>
<label for="e">${COPY.email}</label>
<input id="e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<label for="s">${COPY.state}</label>
<select id="s" name="state"><option value=""></option>${STATES.map(s => `<option value="${s.slug}">${esc(s.name)}</option>`).join('')}</select>
<div data-ts></div>
<button type="submit" class="two btn">${COPY.button}</button>
<p class="msg" role="alert" hidden></p>
</form>
<p class="consent">${esc(COPY.consent)}</p></div></div>
<div data-done hidden><p class="done" role="status" tabindex="-1">${esc(COPY.done)}</p>
<a class="btn two" href="${esc(JOIN.freeGroup)}" rel="noopener noreferrer">${COPY.doneButton}</a>
<p class="x"><a data-acc href="/login/">${esc(COPY.doneLogin)}</a></p></div>
<p class="below">${esc(COPY.below)}</p>`,
  });
}

/**
 * The log-in page's one script (Part B). Same shape as the join page's: reads ?src=, loads the bot check when the
 * field is first touched, posts to this host's own /login-link, swaps the form for the message in place.
 */
const LOGIN_JS = String.raw`document.documentElement.className='js';(function(){var d=document,f=d.querySelector('form'),done=d.querySelector('[data-done]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.msg'),btn=f.querySelector('button'),inp=f.querySelector('input[type=email]'),chk=f.querySelector('input[type=checkbox]'),tok='',wid=null,want=false,q='',k='';try{var u=new URLSearchParams(location.search);q=u.get('src')||'';k=u.get('k')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:g('data-src');function say(t){msg.textContent=t;msg.hidden=!t}function stop(){want=false;btn.disabled=false;say(g('data-fail'))}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want)stop()}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want)stop()};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(g('data-ep'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),src:src||null,k:k||null,offer:g('data-offer')||null,also:!!chk.checked,consent:chk.checked?g('data-consent'):null,token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){d.querySelector('[data-form]').hidden=true;done.hidden=false;var w=d.querySelector('[data-sent]');w.textContent=w.getAttribute('data-sent').replace('{email}',inp.value.trim());var sl=d.querySelector('[data-slow]');if(sl)sl.hidden=!new RegExp(sl.getAttribute('data-slow')).test((inp.value.trim().split('@').pop()||'').toLowerCase());done.querySelector('p').focus();window.scrollTo(0,0)}else{say(g({email:'data-bad',many:'data-many',day:'data-day'}[j&&j.error]||'data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}});var M=d.querySelector('[data-mode]');if(/[?&]mode=signin(&|$)/.test(location.search))M.setAttribute('data-mode','signin');var X=d.querySelector('[data-x]');X&&X.addEventListener('click',function(){M.setAttribute('data-mode',M.getAttribute('data-mode')==='create'?'signin':'create');say('')});function back(clear){done.hidden=true;d.querySelector('[data-form]').hidden=false;tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid);if(clear)inp.value='';inp.focus()}d.querySelector('[data-again]').addEventListener('click',function(){back(false)});d.querySelector('[data-change]').addEventListener('click',function(){back(true)})})();`;

const both = (create: string, signin: string) => `<span class="cr">${esc(create)}</span><span class="si">${esc(signin)}</span>`;
/**
 * /login/ — the Facebook door to the web app (Part B). It names and links nothing but this host: no main site, no app, no free group.
 * AUTH-ID-1: two faces of one form. It opens on "create"; ?mode=signin or the cross link shows "sign in". The request is the same.
 */
export function loginPage(index: boolean, proWeek = false, analytics = false): string {
  return shell({
    path: '/login/', title: LOGIN.title, description: LOGIN.description, index, script: LOGIN_JS, og: '/og-login.png', analytics,
    body: `<div data-mode="create"><span class="tag n cr">${esc(LOGIN.tagNew)}</span><span class="tag si">${esc(LOGIN.tagIn)}</span>
<div data-form><h1>${both(LOGIN.h1, LOGIN.h1In)}</h1>
<p class="sub">${both(LOGIN.sub, LOGIN.subIn)}</p>
<p class="nojs">This form needs JavaScript turned on.</p>
<form data-ep="${esc(JOIN.loginEndpoint)}" data-key="${esc(JOIN.loginSiteKey)}" data-consent="${LOGIN.alsoVersion}" data-bad="${esc(LOGIN.bad)}" data-fail="${esc(LOGIN.fail)}" data-many="${esc(LOGIN.many)}" data-day="${esc(LOGIN.day)}" novalidate>
<label for="e">${LOGIN.email}</label>
<input id="e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<label class="chk" for="a"><input id="a" name="also" type="checkbox">${esc(LOGIN.also)}</label>
<div data-ts></div>
<button type="submit">${both(proWeek ? PRO_WEEK_DOOR.button : LOGIN.button, LOGIN.buttonIn)}</button>
<p class="msg" role="alert" hidden></p>
${proWeek ? `<p class="consent cr">${esc(PRO_WEEK_DOOR.line)}</p>\n` : ''}</form>
<p class="x">${both(LOGIN.lead, LOGIN.leadIn)} <button class="l" type="button" data-x>${both(LOGIN.cross, LOGIN.crossIn)}</button></p></div>
<div data-done hidden><p class="done" role="status" tabindex="-1">${both(LOGIN.after, LOGIN.afterIn)}</p>
<p data-sent="${esc(LOGIN.sent)}"></p><p>${esc(LOGIN.life)}</p>
<p data-slow="${esc(SLOW_MAIL_DOMAIN.source)}" hidden><b>${esc(LOGIN.slow)}</b></p>
<p class="x"><button class="l" type="button" data-again>${esc(LOGIN.again)}</button></p>
<p class="x">${esc(LOGIN.wrong)} <button class="l" type="button" data-change>${esc(LOGIN.change)}</button></p></div></div>
<p class="below">${esc(COPY.below)}</p>`,
  });
}

/** PRO7-1: asks this host's own /offer whether the offer is on (and so counts the visit). Off: the same form becomes the Free sign-up. No answer: the offer stands and the server decides. */
const PRO7_JS = String.raw`;(function(){var d=document,r=d.querySelector('[data-pro7]'),f=d.querySelector('form'),q='';if(!r||!window.fetch)return;try{q=new URLSearchParams(location.search).get('src')||''}catch(e){}fetch('/offer?src='+(/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'pro7')).then(function(x){return x.ok?x.json():null}).then(function(j){if(!j||j.on!==false)return;f.removeAttribute('data-offer');r.querySelectorAll('[data-off]').forEach(function(e){e.textContent=e.getAttribute('data-off')})}).catch(function(){})})();`;
/**
 * /pro7/ — "Pro free for 7 days" (PRO7-1, Ledger 12/19 11:00 AM). The log-in page's form with the offer's words and its mark; the front page's proof card and record link.
 * One address box and one button. The switch is read when the page opens, so turning it off needs no publish.
 */
export function pro7Page(index: boolean, analytics = false): string {
  const P = PRO7_PAGE, two = (on: string, off: string) => `data-off="${esc(off)}">${esc(on)}`;
  return shell({
    path: '/pro7/', title: P.title, description: P.description, index, script: `${LOGIN_JS}${PF_JS}${PRO7_JS}`, css: PF_CSS, og: '/og-pro7.png', analytics,
    body: `<div data-mode="create" data-pro7><div data-form><h1 ${two(P.h1, P.offH1)}</h1>
<p class="sub" ${two(P.sub, P.offSub)}</p>
<p class="nojs">This form needs JavaScript turned on.</p>
<form data-ep="${esc(JOIN.loginEndpoint)}" data-key="${esc(JOIN.loginSiteKey)}" data-consent="${LOGIN.alsoVersion}" data-offer="pro7" data-src="pro7" data-bad="${esc(LOGIN.bad)}" data-fail="${esc(LOGIN.fail)}" data-many="${esc(LOGIN.many)}" data-day="${esc(LOGIN.day)}" novalidate>
<label for="e">${LOGIN.email}</label>
<input id="e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<label class="chk" for="a"><input id="a" name="also" type="checkbox">${esc(LOGIN.also)}</label>
<div data-ts></div>
<button type="submit" ${two(P.button, LOGIN.button)}</button>
<p class="msg" role="alert" hidden></p>
<p class="consent" ${two(P.line, P.offLine)}</p></form>
<p class="consent">${esc(PLAIN_JOIN_LINE)} ${esc(PLAIN_HELP_BEFORE)} <a href="${esc(PLAIN_HELP_URL)}">${esc(PLAIN_HELP_LINK)}</a>.</p></div>
<div data-done hidden><p class="done" role="status" tabindex="-1">${esc(LOGIN.after)}</p>
<p data-sent="${esc(LOGIN.sent)}"></p><p>${esc(LOGIN.life)}</p>
<p data-slow="${esc(SLOW_MAIL_DOMAIN.source)}" hidden><b>${esc(LOGIN.slow)}</b></p>
<p class="x"><button class="l" type="button" data-again>${esc(LOGIN.again)}</button></p>
<p class="x">${esc(LOGIN.wrong)} <button class="l" type="button" data-change>${esc(LOGIN.change)}</button></p></div></div>
${proofCard()}
<p class="below">${esc(COPY.below)}</p>`,
  });
}

export function privacyPage(analytics = false): string {
  return shell({
    path: '/privacy/', title: PRIVACY.title, description: 'What this page collects, why, and how to be removed.', index: false, analytics,
    body: `<h1>${PRIVACY.h1}</h1>
${(analytics ? [...PRIVACY.paras.map(([h, p]): [string, string] => [h, p.replace(' This page sets no other cookie and carries no tracking code.', '')]), ANALYTICS_PRIVACY] : PRIVACY.paras).map(([h, p]) => `<h2>${esc(h)}</h2>\n<p>${esc(p.replace('{email}', PRIVACY.contact))}</p>`).join('\n')}`,
  });
}

/** The share image, drawn as a page and photographed once (npm run join:og). Same rules as the page: no number, no board. */
export const OG_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:1200px;height:630px;background:linear-gradient(#1E1B4B 70%,#0A0A0F);color:#F7F6FC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}b{font-size:40px;display:flex;align-items:center;gap:20px}img{border-radius:50%}h1{font-size:96px;line-height:104px;margin:36px 0 28px}p{font-size:40px;line-height:52px;margin:0;color:#FBBF24;font-weight:700}</style></head><body><b><img src="anchor.jpg" width="72" height="72" alt="">HitMaster ZK6</b><h1>${esc(COPY.h1)}</h1><p>Six signals a day. Every match and every miss on the record.</p></body></html>`;
/** The log-in page's own share image (npm run join:og → og-login.png). */
export const OG_LOGIN_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:1200px;height:630px;background:linear-gradient(#1E1B4B 70%,#0A0A0F);color:#F7F6FC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}b{font-size:40px;display:flex;align-items:center;gap:20px}img{border-radius:50%}h1{font-size:96px;line-height:104px;margin:36px 0 28px}p{font-size:40px;line-height:52px;margin:0;color:#FBBF24;font-weight:700}</style></head><body><b><img src="anchor.jpg" width="72" height="72" alt="">HitMaster ZK6</b><h1>${esc(LOGIN.h1)}</h1><p>${esc(LOGIN.ogLine)}</p></body></html>`;
/** PRO7-1: the offer page's share image (npm run join:og → og-pro7.png). */
export const OG_PRO7_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:1200px;height:630px;background:linear-gradient(#1E1B4B 70%,#0A0A0F);color:#F7F6FC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}b{font-size:40px;display:flex;align-items:center;gap:20px}img{border-radius:50%}h1{font-size:96px;line-height:104px;margin:36px 0 28px}p{font-size:40px;line-height:52px;margin:0;color:#FBBF24;font-weight:700}</style></head><body><b><img src="anchor.jpg" width="72" height="72" alt="">HitMaster ZK6</b><h1>${esc(PRO7_PAGE.h1)}</h1><p>${esc(PRO7_PAGE.ogLine)}</p></body></html>`;
