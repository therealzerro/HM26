/**
 * SPEED-01 step A — writes the member web app's first view into the built page, before the script.
 *   npx tsx scripts/member-first-view.ts <built-dir>      (run by scripts/build-member-web.sh)
 * Signed out: the sign-in page, word for word (constants/memberCopy.ts), with a working field. Signed in: the frame
 * (background and tab bar). Nothing here knows a board, a result or a member; the sign-in wall is unchanged.
 * The look copies components/member/SignInPage.tsx; __tests__/memberFirst.test.ts holds the words and the keys together.
 */
import fs from 'fs';
import path from 'path';
import { MEMBER_COPY as C } from '../constants/memberCopy';
import { WELCOME_BACK, WELCOME_URL } from '../constants/searchSite';
import { theme } from '../constants/theme';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TABS = ['Home', 'Slates', 'Results', 'My Numbers', 'Profile'];

export const FIRST_CSS = `#hmf{position:fixed;top:0;right:0;bottom:0;left:0;z-index:99;overflow-y:auto;overflow-x:hidden;background:#0A0A14;color:#F4F2FF;font:18px/28px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
#hmf *{box-sizing:border-box}#hmf p,#hmf h1{margin:0}#hmf .b{display:flex;align-items:center;background:#141228;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08)}#hmf .b a{display:flex;align-items:center;gap:10px;min-height:48px;color:#F4F2FF;font-weight:700;text-decoration:none;line-height:normal}#hmf .b img{width:36px;height:36px;border-radius:18px}
#hmf .c{display:flex;flex-direction:column;max-width:520px;margin:0 auto;padding:16px 16px 48px}#hmf .b small{display:block;color:#C9C5E6;font-size:13px;line-height:18px;font-weight:400}#hmf .x{display:flex;gap:6px;margin-bottom:14px}#hmf .x i{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:34px;border:1px solid rgba(251,191,36,.45);border-radius:8px;background:#141228}#hmf .x s{width:7px;height:10px;border-radius:2px;background:rgba(244,242,255,.28)}#hmf .k{align-self:flex-start;font-size:14px;line-height:20px;font-weight:800;padding:3px 10px;border-radius:8px;color:#15132E;background:#B9A6FF}#hmf .k.n{background:#6EE7B7}
#hmf h1{font-size:28px;line-height:34px;font-weight:800;margin:12px 0 8px}#hmf .p{margin-bottom:12px}#hmf .w{font-weight:700}#hmf .o{font-weight:700;margin-top:16px}#hmf label{font-size:16px;font-weight:700;line-height:normal;margin:12px 0 6px}#hmf input{display:block;width:100%;border:2px solid rgba(255,255,255,.55);border-radius:12px;padding:0 14px;min-height:52px;font:inherit;line-height:normal;color:#15132E;background:#fff;margin:0}
#hmf button{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;border:0;border-radius:14px;padding:0 20px;background:#FBBF24;color:#15132E;font:inherit;font-weight:700;line-height:normal;cursor:pointer;margin-top:28px}#hmf[data-send="1"] form button{opacity:.6}#hmf .f{font-size:15px;line-height:22px;color:#C9C5E6;margin-top:12px}#hmf .e{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;margin-top:20px;padding-top:12px;border-top:1px solid rgba(255,255,255,.15)}#hmf .e button{width:auto;min-height:48px;margin:0;padding:0;background:none;color:#B9A6FF;text-decoration:underline}#hmf .l{display:flex;align-items:center;align-self:flex-start;min-height:48px;margin-top:24px;color:#B9A6FF;text-decoration:underline;line-height:normal}
#hmf form{display:flex;flex-direction:column;margin:0}#hmf[data-mode=create] .si,#hmf[data-mode=signin] .cr,#hmf:not([data-out]) .o,#hmf[data-in] .g,#hmf:not([data-in]) .t{display:none}
#hmf[data-in]{background:${theme.colors.background}}#hmf .t{position:absolute;left:0;right:0;bottom:0;display:flex;height:64px;background:${theme.colors.surface2};border-top:1.5px solid rgba(168,85,247,.2)}#hmf .t span{flex:1;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;font-size:9px;line-height:12px;font-weight:700;text-transform:uppercase;color:${theme.colors.textTertiary}}`.replace(/\n/g, '');

/** Runs at once, before the app. The keys are the app's own (lib/memberAuth.ts, lib/webMember.ts).
 *  CONTENT-LEDGER-1: it also keeps the ?src= of a post's short link, which the hop to the sign-in page would drop.
 *  GIFT-PRO-1: a gift link's token leaves the address the same way and is kept for after the sign-in (lib/memberGift.ts).
 *  BUG-191: on the return page it takes the one-time code out of the address before the router can read it (lib/memberReturn.ts). */
export const FIRST_JS = `(function(){var d=document,f=d.getElementById('hmf'),l=location,p=l.pathname.replace(/\\/+$/,'')||'/',q=new URLSearchParams(l.search),s='',n='';try{s=localStorage.getItem('hm:member-session')||'';n=localStorage.getItem('hm_member_seen')||'';var c=q.get('src')||'';if(/^[A-Za-z0-9_]{1,24}$/.test(c)&&(/^inv_/.test(c)||!localStorage.getItem('hm:signup-src')))localStorage.setItem('hm:signup-src',c)}catch(e){}
if(p==='/auth-callback'){if(/[#?&]token_hash=/.test(l.href)){window.__hmr=l.href;history.replaceState(null,'',l.pathname)}f.remove();return}if(p==='/sign-in'&&(l.hash||'').indexOf('#r=')===0){window.__hmf=l.hash;history.replaceState(null,'',l.pathname+l.search)}if(p==='/gift'&&(l.hash||'').indexOf('#g=')===0){var g=/^#g=([A-Za-z0-9_-]{43})/.exec(l.hash);if(g)try{localStorage.setItem('hm:gift',JSON.stringify({t:g[1],at:Date.now()}))}catch(e){}history.replaceState(null,'',l.pathname+l.search)}if(!s&&p!=='/sign-in'){l.replace('/sign-in'+(p==='/'?'':'?next='+encodeURIComponent(l.pathname+l.search)));return}if(s){f.setAttribute('data-in','1');return}
var m=q.get('mode');f.setAttribute('data-mode',m==='create'||m==='signin'?m:q.get('out')||n==='1'?'signin':'create');if(q.get('out'))f.setAttribute('data-out','1');
f.querySelector('form').addEventListener('submit',function(e){e.preventDefault();f.setAttribute('data-send','1')});f.querySelector('input').addEventListener('input',function(){f.removeAttribute('data-send')});f.querySelector('.e button').addEventListener('click',function(){f.setAttribute('data-mode',f.getAttribute('data-mode')==='create'?'signin':'create')})})();`.replace(/\n/g, '');

const both = (create: string, signin: string) => `<span class="cr">${esc(create)}</span><span class="si">${esc(signin)}</span>`;
export const firstView = (helmet: string) => `<style>${FIRST_CSS}</style><div id="hmf" data-mode="create"><div class="g"><div class="b"><a href="${esc(WELCOME_URL)}" aria-label="HitMaster ZK6. ${esc(WELCOME_BACK)}"><img src="${helmet}" alt=""><span>HitMaster ZK6<small>${esc(C.since)}</small></span></a></div><div class="c">
<div class="x">${'<i><s></s><s></s><s></s></i>'.repeat(6)}</div><span class="k n cr">${esc(C.tagNew)}</span><span class="k si">${esc(C.tagSignIn)}</span>
<p class="o">${esc(C.signedOut)}</p><h1>${both(C.createTitle, C.signInTitle)}</h1><p class="p">${both(C.createSub, C.signInSub)}</p>
<form novalidate><label for="hmf-e">${esc(C.emailLabel)}</label><input id="hmf-e" type="email" autocomplete="email" inputmode="email" autocapitalize="none" autocorrect="off" enterkeyhint="send"><button type="submit">${both(C.createButton, C.sendButton)}</button></form>
<p class="f">${esc(C.finePrint)}</p><div class="e"><p>${both(C.haveAccountLead, C.newHereLead)}</p><button type="button">${both(C.haveAccount, C.newHere)}</button></div><a class="l" href="${esc(WELCOME_URL)}">${esc(WELCOME_BACK)}</a></div></div>
<div class="t" aria-hidden="true">${TABS.map(t => `<span>${t}</span>`).join('')}</div></div><script>${FIRST_JS}</script>`;

if (require.main === module) {
  const out = process.argv[2];
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const helmet = walk(path.join(out, 'assets')).find(f => /\/helmet\.[^/]*webp$/.test(f));
  if (!helmet) throw new Error('first view: the helmet picture is not in the build');
  const file = path.join(out, 'index.html'), html = fs.readFileSync(file, 'utf8');
  if (html.split('<div id="root"></div>').length !== 2) throw new Error('first view: the page has no single empty root');
  fs.writeFileSync(file, html.replace('<div id="root"></div>', () => `${firstView('/' + path.relative(out, helmet))}<div id="root"></div>`));
  console.log(`✓ first view written into ${file} (${(fs.statSync(file).size / 1024).toFixed(1)} KB page)`);
}
