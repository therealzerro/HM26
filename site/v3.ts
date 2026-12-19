/**
 * MKT-111 (Ledger 2026-12-15) — landing pages v3: "one number open, email opens six".
 * The look (matched to the reels) and the page script. No copy lives here.
 *
 * THE GATE IS NOT HERE. Covered numbers are never in a page (site/data.ts hardGate drops them before
 * any page is drawn). This script only ASKS the site-board function, which answers a visitor with the
 * number posted 1st and a member's device with all six, and only once the board has opened to Free (constants/openTimes.ts). An open page waits for that minute and asks then;
 * a page built on an earlier day asks for today's board too (OPEN-TIMES-1), so no opening needs a publish.
 * Soft gates (extra result days, the record past the open days, the member statistics) ARE in the page,
 * covered until the device is a member: that is the ruled difference between the two kinds.
 */

/** One lock and one bolt, drawn once per page and reused. */
export const SYMBOLS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="lk" viewBox="0 0 12 12"><path fill="currentColor" d="M3 5V3.6a3 3 0 0 1 6 0V5h1v6H2V5zm1.5 0h3V3.6a1.5 1.5 0 0 0-3 0z"/></symbol><symbol id="bo" viewBox="0 0 12 16"><path fill="currentColor" d="M7 0 0 9h4.5L3.5 16 12 6H7z"/></symbol></svg>';
export const LOCK = '<svg class="lk" role="img" aria-label="Locked" width="11" height="11"><use href="#lk"/></svg>';
export const BOLT = '<svg class="bo" aria-hidden="true" width="12" height="16"><use href="#bo"/></svg>';

export const V3_CSS = `
@font-face{font-family:"JBM";src:url(/fonts/jetbrains-mono-700-subset.woff2) format("woff2");font-weight:700;font-display:swap}
.mono{font:700 11px/14px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.top{height:auto;min-height:60px;padding:6px 16px}.top img{border:2px solid var(--violet)}
.top .w{display:flex;flex-direction:column;line-height:22px}.top .w small{color:#C4B5FD;font-size:11px}
.top .t{min-height:48px;font-weight:700;white-space:nowrap;flex:none}
.bc{margin:12px 0 0}.bcard{background:var(--deep);border-radius:18px;padding:14px 12px 12px}
main .bc{margin:24px 0}
.bh{margin:0 0 10px;text-align:center;color:#A78BFA;font-family:"JBM",ui-monospace,Menlo,Consolas,monospace;font-weight:700;text-transform:uppercase}
.bh span{display:block;font-size:11px;line-height:14px;letter-spacing:.18em}.bh b{display:block;font-size:20px;line-height:26px}
.bn{color:var(--paper);font-weight:700;text-align:center;margin:0 0 10px;font-size:16px;line-height:22px}
.by{color:#A78BFA;text-align:center;margin:0 0 8px}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:420px;margin:0 auto}
.tl{background:#14102B;border:1px solid #5B2333;border-radius:14px;padding:6px 2px 7px;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;position:relative}
.tl i,.tl b,.tl u{font-family:"JBM",ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-style:normal;text-decoration:none;text-transform:uppercase}
.tl i{font-size:11px;line-height:14px;color:#A78BFA}
.tl b{font-size:30px;line-height:34px;letter-spacing:.06em;color:#FF5A4F;text-shadow:0 0 12px rgba(255,90,79,.55)}
.tl u{font-size:10px;line-height:14px;min-height:14px;letter-spacing:.06em;color:#FF7A70;text-align:center}
.tl.cv b{display:flex;gap:4px;height:34px;align-items:center;text-shadow:none}.tl.cv s{display:block;width:17px;height:24px;border-radius:5px;background:#2A2550}
.tl.cv u,.pcov u{color:var(--gold);display:flex;align-items:center;gap:3px;font-size:9px}
.tl.st{border-color:var(--gold)}.tl.st b{color:var(--gold);text-shadow:0 0 12px rgba(251,191,36,.5)}.tl.st u{color:var(--gold)}
.tl.bx{box-shadow:0 0 0 2px var(--cyan)}.tl.bx u{color:#67E8F9}
.tl.ms b{color:#A9A4C8;text-shadow:none}.tl.ms u{color:#A9A4C8}
.bc .stamp{margin:10px auto 0;font-size:15px;line-height:21px;max-width:none;text-align:center}.bc .stamp::before{display:none}
.lead.v3{border:0;padding:0;margin:12px 0 0}.lead.v3 .note{margin-top:8px}
.door2{text-align:center;margin:0}.door2 a{display:inline-block;min-height:44px;line-height:44px}.night .door2 a{color:var(--paper)}
.member .lead.v3 .leadf,.member .lead.v3 .lcons,.member .lead.v3 .door2{display:none}
.agn{display:none;margin:0 0 16px}.again .agn{display:block}.acct .pwl{display:none}.acct .top .t{font-size:14px;line-height:18px;max-width:84px;text-align:right;white-space:normal}.again .leadf .btn{background:none;color:inherit;border:2px solid currentColor}
.proofs{margin:0 0 8px}.proofs .proof{color:var(--link);text-align:left;margin:12px 0 0}.proofs .bcard{margin:12px 0 0}
[data-st=a] .proofs .bcard:not(.bb){display:none}.pf{border:3px solid #FBBF24;box-shadow:0 0 0 3px rgba(251,191,36,.22)}.bb .bn,.bb .bs{margin:0 0 10px;color:#F4F2FF;font-size:15px;line-height:21px;text-align:center}.bb .bs{margin:10px 0 0;font-weight:700}.bl{text-align:center;margin:6px 0 0}.tl.cv.st{border-color:#FBBF24}.tl.cv.bx{border-color:#22D3EE}.ns{font-weight:700;margin:12px 0 0;text-align:center}.night .ns a{color:var(--paper)}.lcons{display:none}.js .lcons{display:block}
.lad{display:grid;gap:12px;margin:0 0 24px}.lad>div{border:2px solid var(--ink);border-radius:16px;padding:16px 18px;background:#fff}
.lad h3{margin:0 0 8px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:14px;line-height:20px;letter-spacing:.1em}
.lad h3 span{letter-spacing:0;font-size:16px}.lad ul{margin:0 0 12px;padding-left:20px}.lad li{margin:0 0 6px}.lad p{margin:0}
.lad .fm{background:var(--night);color:var(--paper);border-color:var(--night)}
@media(min-width:720px){.lad{grid-template-columns:1fr 1.2fr 1.2fr}}
.grow{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:52px;padding:8px 14px;margin:8px 0;border:2px solid var(--ink);border-radius:12px;background:#fff;color:var(--ink);font:inherit;font-weight:700;text-align:left;text-decoration:none;cursor:pointer}
.tag{font:700 10px/14px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;background:var(--ink);color:var(--gold);border-radius:6px;padding:4px 7px;white-space:nowrap;display:inline-flex;gap:4px;align-items:center}
.tag.p{background:var(--deep);color:#C4B5FD}
#rs:not(.op) .x{display:none}.sbtn{min-height:44px;padding:6px 14px;border:2px solid var(--ink);border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-weight:700;cursor:pointer;margin:0 0 8px}
.eyebrow{margin:16px 0 -8px;color:var(--link)}
.rcs{display:grid;gap:12px;margin:0 0 12px}@media(min-width:560px){.rcs{grid-template-columns:1fr 1fr}}
.rc{border:2px solid var(--ink);border-radius:16px;padding:12px 16px;background:#fff}.rc h3{margin:0 0 6px;font-size:16px;line-height:22px}.rc p{margin:0}
.recl{list-style:none;padding:0;margin:0 0 8px}.recl li{border-bottom:1px solid var(--rule);padding:10px 0}.recl b{display:inline-block;min-width:112px}
.cday{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;border-bottom:1px solid var(--rule);padding:8px 0}.cday b{min-width:104px}.cday span{white-space:nowrap}.cday .n{opacity:.62}.cday em{font-style:normal;font-size:12px;font-weight:700;margin-left:4px}
.after{margin:24px 0}.gband{background:var(--gold);color:var(--ink);border-radius:16px;padding:16px 18px;margin:0 0 16px}.gband h2{margin:0 0 4px;font-size:22px;line-height:28px}.gband p{margin:0}
.after h2{margin:24px 0 8px}.after select{display:block;width:100%;min-height:52px;padding:8px 12px;border:2px solid var(--ink);border-radius:12px;font:inherit;color:var(--ink);background:#fff;margin:0 0 12px}
.after button.btn{border:0;cursor:pointer;font:inherit;font-weight:700}
.pb{background:var(--deep);color:var(--paper);border-radius:18px;padding:18px 16px;margin:24px 0 0}.pb h2{margin:4px 0 8px;font-size:22px;line-height:28px}.pb .eb{color:#A78BFA;margin:0}.pb a{color:#C4B5FD}.pb a:focus-visible{outline-color:var(--gold)}
.pcov{background:#14102B;border:1px solid #5B2333;border-radius:14px;padding:10px;margin:12px 0 4px}.pcov p{margin:8px 0 0;font-size:15px;line-height:21px}
.pcov .six{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.pcov .six s{display:block;height:26px;border-radius:6px;background:#2A2550}.pcov u{text-decoration:none;font:700 10px/14px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.1em;margin-top:8px;text-transform:uppercase}
.lnk,.mine{display:inline-block;min-height:44px;line-height:44px}
.close{background:var(--night);color:var(--paper);border-color:var(--night)}.close h2{margin:0 0 12px;font-size:22px;line-height:28px}
footer{background:var(--deep);color:var(--paper);border-top:0}footer a{color:#C4B5FD}.night a:not(.btn),.card.close a:not(.btn),.hero a:not(.btn),.lad .fm a:not(.btn){color:#C4B5FD}footer a:focus-visible{outline-color:var(--gold)}
.soc{display:flex;gap:4px;margin:8px 0 12px -10px}footer nav.soc a{width:48px;height:48px;min-height:48px;margin:0;display:flex;align-items:center;justify-content:center}.soc svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ft{display:flex;align-items:center;gap:8px;font-weight:700;margin:0 0 12px}.ft svg,.sl svg{color:var(--gold);flex:none}


.leadf select{display:block;width:100%;min-height:52px;padding:8px 12px;margin:0 0 12px;border:2px solid var(--ink);border-radius:14px;background:#fff;color:var(--ink);font:inherit;font-size:16px}.moh{font-weight:700;font-size:20px;line-height:26px;margin:0 0 4px}.mop{margin:0 0 12px}.covl{display:none}.bc[data-st=b] .covl{display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:700;font-size:16px;line-height:21px;margin:14px 0 0}.covl span{display:flex;align-items:center;gap:8px}.covl .bo{flex:none;color:var(--violet)}.covl .btn{width:auto;margin:0;min-height:48px;padding:6px 18px;white-space:nowrap}
.wd{display:grid;grid-template-columns:1fr;gap:8px;margin:14px 0 0}.wd .btn{margin:0;max-width:none;min-height:52px;padding:6px 8px;font-size:16px;line-height:20px}.btn.o{background:none;color:inherit;border:2px solid currentColor}
.w2 h1{font-size:30px;line-height:33px}.w2 .sub{font-size:16px;line-height:23px}.w2 h2{font-size:17px;line-height:22px;margin:18px 0 8px;text-align:left}.pnote{margin:10px 0 0;font-size:15px;line-height:21px}
.pm{background:var(--deep);color:var(--paper);border:1px solid #3A3566;border-radius:14px;margin:0 0 6px;padding:0}.pm summary{display:flex;align-items:center;gap:10px;min-height:54px;padding:4px 14px;cursor:pointer;list-style:none}.pm summary::before,.pm summary::after{display:none}.pm summary::-webkit-details-marker{display:none}.pm .star{color:var(--gold);flex:none}.pn{font:700 26px/30px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;color:var(--gold)}.pw{flex:1;min-width:0;font-size:15px;line-height:20px}.pw b,.pw small{display:block}.pw small{font-size:13px;line-height:17px;font-weight:400;color:#C9C5E4}.pv{flex:none;width:9px;height:9px;border:solid #A78BFA;border-width:0 2px 2px 0;transform:rotate(45deg);margin:-4px 4px 0 0}.pm[open] .pv{transform:rotate(225deg);margin-top:4px}.pm summary:focus-visible{outline:3px solid var(--gold);outline-offset:2px;border-radius:14px}
.wtop{margin:0 0 20px}.wtop p{margin:0 0 10px;font-size:16px;line-height:23px}.wtop .wh{font-weight:700;margin:0 0 4px}
.fs{display:flex;flex-wrap:wrap;gap:0 18px;margin:0 0 12px}.fs a{min-height:44px;line-height:44px}
.w3{list-style:none;counter-reset:w;margin:0 0 16px;padding:0;display:grid;gap:16px}.w3 li{counter-increment:w;position:relative;padding-left:48px}.w3 li::before{content:counter(w);position:absolute;left:0;top:0;width:34px;height:34px;border-radius:50%;background:var(--night);color:var(--gold);font:700 17px/34px "JBM",ui-monospace,Menlo,Consolas,monospace;text-align:center}.w3 b,.w3 span{display:block}
.lad .wd .btn{font-size:15px;line-height:18px}
@media(min-width:720px){.lad.two{grid-template-columns:1fr 1fr}}
@media(min-width:900px){.w2 h1{font-size:44px;line-height:48px}.w2 .sub{font-size:19px;line-height:29px;max-width:60ch}.w2 .wd,.wtop .wd{max-width:480px}}
@media(min-width:900px){.tl b{font-size:40px;line-height:46px}.tl.cv b{height:46px}.tl.cv s{width:24px;height:32px}.tl u{font-size:11px}.tl.cv u{font-size:10px}}
`.trim().replace(/\n/g, '');

/**
 * LAUNCH-1 section 3: the email opens the six for 4 hours on this device. Then the page forgets and reloads as the visitor's page.
 * A device that has opened them before gets class "again": the free log-in is its first door. `/?welcome` shows the visitor's page
 * once without ending the 4 hours.
 * The page script for v3. It: marks a member's device; asks site-board and paints the board card in
 * place (number 1 for a visitor once the board is out, all six for a member); opens the soft gates for
 * a member and sends a visitor to the email field; saves the chosen state on the device.
 * Everything it paints from the network is checked first (three digits, a small whole number) and set
 * as text, never as markup.
 */
export const V3_JS = String.raw`(function(){var d=document,H=d.documentElement,c=d.querySelector('[data-card]'),K='hm_site_member',S='hm_state',O=['1st','2nd','3rd','4th','5th','6th'];function g(k){try{return localStorage.getItem(k)||''}catch(e){return''}}function p(k,v){try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}}function el(t,n,x){var e=d.createElement(t);if(n)e.className=n;if(x!=null)e.textContent=x;return e}var tok=g(K);if(!/^m1\.[0-9a-z]+\.[\w-]{43}$/.test(tok))tok='';var A='hm_site_at',B='hm_site_before',L=144e5,wel=/[?&]welcome\b/.test(location.search),tm=0,wt=0;function left(){var a=+g(A),n=Date.now();return a>0&&n>=a-6e4?a+L-n:0}function again(){H.classList.remove('member');H.classList.add('again')}function drop(){tok='';p(K,'');p(A,'')}var ck=(/(?:^|; )hm_acct=(m2\.[0-9a-z]+\.[\w-]{43})(?:;|$)/.exec(d.cookie)||[])[1]||'';if(wel)ck='';function watch(){clearTimeout(tm);tm=setTimeout(over,Math.max(left(),0)+500)}function over(){if(tok&&!ck&&left()<=0){drop();location.reload()}}function inn(){H.classList.remove('again');H.classList.add('member');var w=d.querySelector('.top a');if(w)w.setAttribute('href','/?welcome')}if(tok&&left()<=0){p(B,'1');drop()}if(ck){tok=ck;inn()}else if(tok&&!wel){inn();watch()}else{tok='';if(g(B))again()}d.addEventListener('visibilitychange',over);window.addEventListener('pageshow',over);
function cover(){var t=el('div','tl cv'),b=el('b'),n=3;while(n--)b.appendChild(el('s'));[el('span','vh'),el('i'),b,el('u','','Free members')].forEach(function(x){t.appendChild(x)});return t}
function paint(j){var box=c.querySelector('[data-tiles]'),tp=c.querySelector('template'),cv=c.querySelector('.tl.cv')||(tp&&tp.content.firstElementChild)||cover(),f=d.createDocumentFragment(),i,r,t;for(i=0;i<6;i++){r=j.rows[i];if(r&&/^\d{3}$/.test(r.n)){t=el('div','tl');t.setAttribute('role','img');t.setAttribute('aria-label','Number posted '+O[i]+': '+r.n.split('').join(' '));t.appendChild(el('i','','#'+(i+1)));t.appendChild(el('b','',r.n));t.appendChild(el('u','',r.e>0&&r.e<1000?'ENERGY '+Math.round(r.e):''))}else if(cv){t=cv.cloneNode(true);t.querySelector('i').textContent='#'+(i+1);t.querySelector('.vh').textContent='Number posted '+O[i]+', covered.'}else continue;f.appendChild(t)}box.textContent='';box.appendChild(f);box.setAttribute('data-board','allday:'+j.date);var at=new Date(j.set_at),tm=at.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}),dy=new Date(j.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});c.querySelector('[data-bt]').textContent=(j.before?tm+' · ':'')+dy;var s=c.querySelector('[data-stamp]');s.textContent=(c.getAttribute((j.member?'data-m':'data-l')+(j.before?'1':'0'))||'').replace('{t}',tm);s.hidden=!s.textContent;[].forEach.call(d.querySelectorAll('[data-old]'),function(x){x.hidden=true});c.setAttribute('data-day',j.date);var td=d.querySelector('[data-td]');if(td)td.textContent=new Date(j.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'});var st=j.member?'c':'b';H.setAttribute('data-st',st);c.setAttribute('data-st',st)}
function fin(just,m){var a=d.querySelector('[data-after]');if(m&&ck)return;if(m&&a){a.hidden=false;my();if(window.hmVid)window.hmVid(just);if(just){var b=a.querySelector('[data-just]');if(b){b.hidden=false;b.setAttribute('tabindex','-1');b.focus()}}}else if(just&&window.hmDone)window.hmDone()}
function ask(just){if(!c||!window.fetch)return fin(just,0);var st=c.getAttribute('data-st'),ep=c.getAttribute('data-ep');var dy=c.getAttribute('data-day')||'',td=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'}),old=/^\d{4}-\d\d-\d\d$/.test(dy)&&td>dy,w=+c.getAttribute('data-rel')+(old?Math.round((Date.parse(td)-Date.parse(dy))/864e5)*864e5:0)-Date.now();if(!ep||(st==='d'&&!old))return fin(just,0);if(w>0&&w<864e5&&(old||st==='a')&&!wt)wt=setTimeout(function(){wt=0;ask(0)},w+1500);if(!tok&&((st==='b'&&!old)||w>0))return;fetch(ep,tok?{headers:{Authorization:'Bearer '+tok}}:{}).then(function(r){if(r.status===401&&ck){d.cookie='hm_acct=; Max-Age=0; Path=/; Secure; Domain=.'+location.hostname.replace(/^www\./,'');if(d.cookie.indexOf('hm_acct=m2')<0)location.reload();return null}if(r.status===401&&tok){drop();again();ask(0);return null}return r.ok?r.json():null}).then(function(j){if(j&&j.rows&&j.rows.length&&/^\d{4}-\d\d-\d\d$/.test(j.date)&&j.set_at){paint(j);fin(just,j.member===true)}else fin(just,0)}).catch(function(){fin(just,0)})}
function foc(){var m=H.classList.contains('member'),i=m?c:d.getElementById('lead-e');if(i){i.scrollIntoView({block:m?'start':'center'});i.focus()}}
function my(){var v=g(S);if(!/^[a-z0-9-]{2,40}$/.test(v))return;var a=d.querySelector('[data-mystate]'),o=d.querySelector('[data-states] option[value="'+v+'"]'),k=d.querySelector('[data-pick]');if(o&&a){a.href='/'+v+'/';a.textContent=o.textContent+': results and numbers';a.hidden=false;if(k)k.hidden=true}}
window.hmIn=function(t,s){tok=t;p(K,t);p(A,String(Date.now()));p(B,'1');if(s)p(S,s);inn();watch();ask(1)};
d.addEventListener('click',function(e){var t=e.target&&e.target.closest?e.target.closest('[data-gate],[data-sort],[data-save],[data-open]'):null;if(!t)return;if(t.hasAttribute('data-open')){e.preventDefault();foc();return}if(t.hasAttribute('data-gate')){if(!H.classList.contains('member')){foc();return}var x=d.getElementById(t.getAttribute('aria-controls')),o=t.getAttribute('aria-expanded')!=='true';t.setAttribute('aria-expanded',o?'true':'false');x.classList.toggle('op',o);if(x.hasAttribute('data-h'))x.hidden=!o;return}if(t.hasAttribute('data-sort')){[].forEach.call(d.querySelectorAll('#'+t.getAttribute('data-sort')+' tbody'),function(b){[].slice.call(b.rows).reverse().forEach(function(r){b.appendChild(r)})});var n=t.getAttribute('data-alt');t.setAttribute('data-alt',t.textContent);t.textContent=n;return}if(t.hasAttribute('data-save')){var s=d.querySelector('[data-states]');if(s&&s.value){p(S,s.value);my()}}});
my();ask(0)})();`.replace(/\n/g, '');
