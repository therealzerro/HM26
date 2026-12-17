/** MKT-109 — the join page and its privacy page. Two files of HTML, one inline style, one inline script, no font file. */
import { COPY, CONSENT, JOIN, LOGIN, LOGIN_OPEN, PRIVACY, PRO_WEEK_DOOR, STATES } from './config';
import { PLAIN_HELP_LINE, PLAIN_HELP_URL, PLAIN_JOIN_LINE } from '../constants/plainLines';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:#1E1B4B;background:linear-gradient(#1E1B4B 70%,#0A0A0F);min-height:100vh;color:#F7F6FC;font:17px/25px system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main,footer{max-width:520px;margin:0 auto;padding:0 20px}header{max-width:520px;margin:0 auto;padding:14px 20px 6px;display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px}header a{display:flex;align-items:center;gap:10px;min-height:48px;color:inherit;text-decoration:none}header img{border-radius:50%}
h1{font-size:30px;line-height:34px;margin:8px 0 8px}h2{font-size:19px;line-height:25px;margin:24px 0 6px}p{margin:0 0 14px}.sub{font-size:16px;line-height:23px;margin:0 0 14px}
label{display:block;font-weight:700;font-size:15px;line-height:20px;margin:0 0 4px}input,select{display:block;width:100%;min-height:48px;padding:6px 12px;border:2px solid #F7F6FC;border-radius:12px;font:inherit;color:#15132E;background:#fff;margin:0 0 10px}
button,.btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;padding:8px 20px;border:0;border-radius:14px;background:#FBBF24;color:#15132E;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.btn.two{margin-top:12px;background:none;color:#F7F6FC;border:2px solid #F7F6FC}button[disabled]{opacity:.6}
[data-ts]:not(:empty){margin:0 0 10px}.consent{font-size:14px;line-height:20px;text-align:center;margin:8px 0 0}.msg{font-weight:700;margin:10px 0 0}.done{font-weight:700;font-size:19px;line-height:27px;margin:8px 0 16px}
.below{font-size:14px;line-height:21px;margin:18px 0 0;opacity:.92}footer{padding-top:14px;padding-bottom:24px;font-size:13px;line-height:19px;opacity:.85}footer p{margin:0 0 6px}a{color:#F7F6FC}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #FBBF24;outline-offset:2px}[hidden]{display:none!important}.nojs{font-weight:700}.js .nojs{display:none}form{display:none}.js form{display:block}.chk{display:flex;align-items:center;gap:12px;font-weight:400;font-size:16px;line-height:22px;min-height:48px;margin:0 0 10px}.chk input{display:inline-block;flex:none;width:24px;height:24px;min-height:0;padding:0;margin:0;border:0;accent-color:#FBBF24}`;

/** The one script: reads ?src=, loads the bot check when a field is first touched, posts to this host's own /lead, swaps the form for the message in place. */
const JS = String.raw`document.documentElement.className='js';(function(){var d=document,f=d.querySelector('form'),done=d.querySelector('[data-done]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.msg'),btn=f.querySelector('button'),inp=f.querySelector('input'),sel=f.querySelector('select'),tok='',wid=null,want=false,q='';try{q=new URLSearchParams(location.search).get('src')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'';function say(t){msg.textContent=t;msg.hidden=!t}function stop(){want=false;btn.disabled=false;say(g('data-fail'))}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want)stop()}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want)stop()};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(g('data-ep'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),page:'join',stream:sel.value||null,src:src||null,consent:g('data-consent'),token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){d.querySelector('[data-form]').hidden=true;done.hidden=false;done.querySelector('p').focus();window.scrollTo(0,0)}else{say(j&&j.error==='email'?g('data-bad'):g('data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);sel.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}})})();`;

const DESCRIPTION = 'Six signals a day, posted before the draw and graded the same day. Get on the list for the daily board email.';

function shell(o: { path: string; title: string; description: string; body: string; index: boolean; script?: string; og?: string }): string {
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
<style>${CSS}</style>
</head><body>
<header><a href="/"><img src="/anchor.jpg" alt="" width="32" height="32">HitMaster ZK6</a></header>
<main>
${o.body}
</main>
<footer><p>${esc(COPY.footer)}</p><p>${o.path === '/privacy/' ? '<a href="/">Back</a>' : '<a href="/privacy/">Privacy</a>'}</p></footer>
${o.script ? `<script>${o.script}</script>\n` : ''}</body></html>
`;
}

export function joinPage(index: boolean, proWeek = false): string {
  return shell({
    path: '/', title: COPY.title, description: DESCRIPTION, index, script: JS,
    body: `<div data-form>${proWeek ? `<a class="btn" href="/login/">${esc(PRO_WEEK_DOOR.button)}</a>\n<p class="sub">${esc(PRO_WEEK_DOOR.line)}</p>\n<p class="consent">${esc(PLAIN_JOIN_LINE)} ${esc(PLAIN_HELP_LINE.replace(/ Help: 1-800-GAMBLER\.$/, ''))} <a href="${esc(PLAIN_HELP_URL)}" rel="noopener noreferrer">Help: 1-800-GAMBLER</a>.</p>\n` : ''}<h1>${esc(COPY.h1)}</h1>
<p class="sub">${esc(COPY.sub)}</p>
<p class="nojs">This form needs JavaScript turned on.</p>
<form data-ep="${esc(JOIN.endpoint)}" data-key="${esc(JOIN.siteKey)}" data-consent="${CONSENT}" data-bad="${esc(COPY.bad)}" data-fail="${esc(COPY.fail)}" novalidate>
<label for="e">${COPY.email}</label>
<input id="e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<label for="s">${COPY.state}</label>
<select id="s" name="state"><option value=""></option>${STATES.map(s => `<option value="${s.slug}">${esc(s.name)}</option>`).join('')}</select>
<div data-ts></div>
<button type="submit">${COPY.button}</button>
<p class="msg" role="alert" hidden></p>
</form>
<p class="consent">${esc(COPY.consent)}</p></div>
<div data-done hidden><p class="done" role="status" tabindex="-1">${esc(COPY.done)}</p>
<a class="btn" href="/login/">${COPY.doneLogin}</a>
<a class="btn two" href="${esc(JOIN.freeGroup)}" rel="noopener noreferrer">${COPY.doneButton}</a></div>
<p class="below">${esc(COPY.below)}</p>`,
  });
}

/**
 * The log-in page's one script (Part B). Same shape as the join page's: reads ?src=, loads the bot check when the
 * field is first touched, posts to this host's own /login-link, swaps the form for the message in place.
 */
const LOGIN_JS = String.raw`document.documentElement.className='js';(function(){var d=document,f=d.querySelector('form'),done=d.querySelector('[data-done]');if(!f||!window.fetch)return;var g=function(n){return f.getAttribute(n)||''},key=g('data-key'),box=f.querySelector('[data-ts]'),msg=f.querySelector('.msg'),btn=f.querySelector('button'),inp=f.querySelector('input[type=email]'),chk=f.querySelector('input[type=checkbox]'),tok='',wid=null,want=false,q='',k='';try{var u=new URLSearchParams(location.search);q=u.get('src')||'';k=u.get('k')||''}catch(e){}var src=/^[A-Za-z0-9_]{1,24}$/.test(q)?q:'';function say(t){msg.textContent=t;msg.hidden=!t}function stop(){want=false;btn.disabled=false;say(g('data-fail'))}function load(){if(!key||window.hmTs)return;window.hmTs=function(){wid=window.turnstile.render(box,{sitekey:key,callback:function(t){tok=t;if(want){want=false;send()}},'expired-callback':function(){tok=''},'error-callback':function(){tok='';if(want)stop()}})};var s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=hmTs&render=explicit';s.async=true;s.onerror=function(){if(want)stop()};d.head.appendChild(s)}function send(){btn.disabled=true;fetch(g('data-ep'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp.value.trim(),src:src||null,k:k||null,also:!!chk.checked,consent:chk.checked?g('data-consent'):null,token:tok})}).then(function(r){return r.json()}).then(function(j){btn.disabled=false;if(j&&j.ok){d.querySelector('[data-form]').hidden=true;done.hidden=false;done.querySelector('p').focus();window.scrollTo(0,0)}else{say(g({email:'data-bad',many:'data-many',day:'data-day'}[j&&j.error]||'data-fail'));tok='';if(window.turnstile&&wid!==null)window.turnstile.reset(wid)}}).catch(function(){btn.disabled=false;say(g('data-fail'))})}inp.addEventListener('focus',load);f.addEventListener('submit',function(e){e.preventDefault();say('');if(!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(inp.value.trim())){say(g('data-bad'));return}if(!key){say(g('data-fail'));return}if(tok){send()}else{want=true;btn.disabled=true;load()}})})();`;

/** /login/ — the Facebook door to the web app (Part B). It names and links nothing but this host: no main site, no app, no free group. */
export function loginPage(index: boolean, open: boolean = LOGIN_OPEN.on): string {
  return shell({
    path: '/login/', title: LOGIN.title, description: LOGIN.description, index, script: LOGIN_JS, og: '/og-login.png',
    body: `<div data-form><h1>${esc(open ? LOGIN_OPEN.h1 : LOGIN.h1)}</h1>
${open ? `<p><b>${esc(LOGIN_OPEN.line)}</b></p>\n` : ''}<p class="sub">${esc(LOGIN.sub)}</p>
<p class="nojs">This form needs JavaScript turned on.</p>
<form data-ep="${esc(JOIN.loginEndpoint)}" data-key="${esc(JOIN.loginSiteKey)}" data-consent="${LOGIN.alsoVersion}" data-bad="${esc(LOGIN.bad)}" data-fail="${esc(LOGIN.fail)}" data-many="${esc(LOGIN.many)}" data-day="${esc(LOGIN.day)}" novalidate>
<p>${esc(LOGIN.line)}</p>
<label for="e">${LOGIN.email}</label>
<input id="e" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required>
<label class="chk" for="a"><input id="a" name="also" type="checkbox">${esc(LOGIN.also)}</label>
<div data-ts></div>
<button type="submit">${LOGIN.button}</button>
<p class="msg" role="alert" hidden></p>
</form></div>
<div data-done hidden><p class="done" role="status" tabindex="-1">${esc(LOGIN.after)}</p></div>
<p class="below">${esc(COPY.below)}</p>`,
  });
}

export function privacyPage(): string {
  return shell({
    path: '/privacy/', title: PRIVACY.title, description: 'What this page collects, why, and how to be removed.', index: false,
    body: `<h1>${PRIVACY.h1}</h1>
${PRIVACY.paras.map(([h, p]) => `<h2>${esc(h)}</h2>\n<p>${esc(p.replace('{email}', PRIVACY.contact))}</p>`).join('\n')}`,
  });
}

/** The share image, drawn as a page and photographed once (npm run join:og). Same rules as the page: no number, no board. */
export const OG_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:1200px;height:630px;background:linear-gradient(#1E1B4B 70%,#0A0A0F);color:#F7F6FC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}b{font-size:40px;display:flex;align-items:center;gap:20px}img{border-radius:50%}h1{font-size:96px;line-height:104px;margin:36px 0 28px}p{font-size:40px;line-height:52px;margin:0;color:#FBBF24;font-weight:700}</style></head><body><b><img src="anchor.jpg" width="72" height="72" alt="">HitMaster ZK6</b><h1>${esc(COPY.h1)}</h1><p>Six signals a day. Every match and every miss on the record.</p></body></html>`;
/** The log-in page's own share image (npm run join:og → og-login.png). */
export const OG_LOGIN_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:1200px;height:630px;background:linear-gradient(#1E1B4B 70%,#0A0A0F);color:#F7F6FC;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}b{font-size:40px;display:flex;align-items:center;gap:20px}img{border-radius:50%}h1{font-size:96px;line-height:104px;margin:36px 0 28px}p{font-size:40px;line-height:52px;margin:0;color:#FBBF24;font-weight:700}</style></head><body><b><img src="anchor.jpg" width="72" height="72" alt="">HitMaster ZK6</b><h1>${esc(LOGIN.h1)}</h1><p>${esc(LOGIN.ogLine)}</p></body></html>`;
