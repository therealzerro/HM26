/**
 * GA-1 (Ledger 2026-12-17 11:35 AM, OPS-11) — visit counts with Google Analytics on the site, the join page and the web app.
 * NEVER on the console, and never on the sign-in return page (/auth-callback), whose address carries the one-time code.
 *
 * THE SWITCH is the operator's: the repo variable ANALYTICS_LIVE = 1, read by the three deploys. Unset (every sample build,
 * picture and preview) = no tag, and the privacy pages say nothing about it. The measurement id is public (it shows in page source).
 *
 * TAG_JS is the one implementation, used by all three hosts. It:
 *   - does nothing on a host that does not end in .com (previews, local), or when the browser sends Global Privacy Control or Do Not Track;
 *   - loads Google's file after the page has loaded and the browser is idle, so nothing a visitor reads waits for it;
 *   - sends the address without its # part and without any query value but the campaign tags; in the web app a state's results
 *     page is sent as /results/state; ?src=fb_... also reads as a Facebook visit;
 *   - sends page views and four event names, no values: join_submit (an email-list form accepted), join_account_click (the join page's
 *     account door), sign_in_complete, pro_offer_click;
 *   - keeps Google's documented off switch (ga-disable-<id>) ON and opens it only for the length of our own call. Without that,
 *     Google's file sends a page view of its own with the FULL address, and scroll, form and link events, whatever we ask for
 *     (seen 12/17: the property's settings win over ours). The 60 ms after the file loads is for its own set-up: an event sent sooner is lost. Never replace this with send_page_view:false alone.
 * What Google's file really sends was read in a browser: scripts/ga-check.ts.
 */
export const GA_ID = 'G-LL3MX5M9BM';
export const GA_EVENTS = ['join_submit', 'join_account_click', 'sign_in_complete', 'pro_offer_click', 'record_view', 'record_join_click', 'join_proof_record_click',
  'record_open', 'yesterday_open', 'zk30_explainer_open', 'zk30_explainer_cta', 'best_get_pro', 'board_open_view'] as const;
/** RECORD-2: the small words an event may carry (record_open: from, mode; zk30_explainer_*: from). Set words of ours, never a state, a number or an account. */
/** OPEN-TIMES-1: board_open_view carries the tier, the board and the whole minutes since it opened to that tier. */
/** BEST-BOARD-1: yesterday_open and best_get_pro carry the board's name and whether the member is Pro. */
export type GaExtra = { from?: string; mode?: 'all' | 'state'; board?: 'allday' | 'midday' | 'evening'; pro?: 'true' | 'false'; tier?: 'pro' | 'free'; min?: string };
export type GaEvent = (typeof GA_EVENTS)[number];

export const TAG_JS = String.raw`(function(){var w=window,d=document,l=location,n=navigator,q=[],on=false,wait=false,seen=false;if(w.hmv)return;
function back(){return /^\/auth-callback/.test(l.pathname)}
function no(){return n.globalPrivacyControl===true||n.doNotTrack==='1'||w.doNotTrack==='1'||!/\.com$/.test(l.hostname)}
function addr(){var a=new URLSearchParams(l.search),k=new URLSearchParams();['utm_source','utm_medium','utm_campaign','utm_content','src'].forEach(function(x){var v=a.get(x);if(v&&/^[\w.-]{1,40}$/.test(v))k.set(x,v)});var s=k.get('src');if(s&&/^fb_/.test(s)&&!k.get('utm_source')){k.set('utm_source','facebook');k.set('utm_medium','social');k.set('utm_campaign',s)}k=k.toString();var p=l.pathname;if(/^app\./.test(l.hostname))p=p.replace(/^\/results\/(?!states$)[^\/]+/,'/results/state');return l.origin+p+(k?'?'+k:'')}
function ref(){try{var r=new URL(d.referrer);return r.origin+(r.hostname===l.hostname?'/':r.pathname)}catch(e){return ''}}
function g(){w.dataLayer.push(arguments)}
function off(v){w['ga-disable-${GA_ID}']=v}
function send(x){off(false);var o={page_location:x[1]||addr(),page_title:x[2],page_referrer:x[3]||''},p=x[4]||{};['from','mode','board','pro','tier','min'].forEach(function(k){if(/^[a-z0-9_]{1,20}$/.test(p[k]||''))o[k]=p[k]});g('event',x[0],o);off(true)}
function load(){if(wait==='on'||back())return;wait='on';off(true);w.dataLayer=w.dataLayer||[];g('js',new Date());g('set',{page_location:addr(),page_referrer:'',page_title:title()});g('config','${GA_ID}',{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});var s=d.createElement('script');s.async=true;s.onload=function(){setTimeout(function(){on=true;q.forEach(send);q=[]},60)};s.src='https://www.googletagmanager.com/gtag/js?id=${GA_ID}';d.head.appendChild(s)}
function title(){return /^app\./.test(l.hostname)?'HitMaster ZK6 web app':d.title}
function soon(){if(wait)return;wait=true;var go=function(){setTimeout(function(){if(back()){wait=false;return}if(w.requestIdleCallback)requestIdleCallback(load,{timeout:3000});else load()},300)};if(d.readyState==='complete')go();else w.addEventListener('load',go)}
w.hmv=function(e,p){if(no())return;if(back()){if(e!=='page_view')q.push([e,'',title(),'',p]);return}var x=[e,addr(),title(),seen?'':ref(),p];if(e==='page_view')seen=true;if(on)send(x);else{q.push(x);soon()}}})();`;

/** For the two static hosts: the tag, the first view, and the Pro doors (links marked data-pro) and the join page's account door (data-acc).
 * JOIN-PROOF-1: a record page opened (data-rk; ?src= travels in the address), its door to the join page (data-jr), the join card's door to the record (data-rec). */
export const TAG_STATIC_JS = `${TAG_JS}hmv('page_view');document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;if(t.closest('a[data-pro]'))hmv('pro_offer_click');else if(t.closest('a[data-acc]'))hmv('join_account_click');else if(t.closest('a[data-jr]'))hmv('record_join_click');else if(t.closest('a[data-rec]'))hmv('join_proof_record_click')});if(document.querySelector('[data-rk]'))hmv('record_view');`;

/**
 * SITE-SIZE-1 (Ledger 12/17 11:15 PM): on the site the tag is ONE shared file the browser keeps, not 2.4 KB inside each of 1,663
 * pages. With it inline, the first build with the switch on put two state pages over the 60 KB mark and nothing was published.
 * A page carries this one line and nothing else for analytics. The join page (three small pages) keeps the tag inline.
 */
export const TAG_FILE = 'hmv.js';
/** The file's own mark: a changed file has a new address, so no browser and no Cloudflare copy can hand out yesterday's (BUG-196). */
const mark = (t: string): string => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) >>> 0; return h.toString(16); };
export const TAG_LINE = `<script defer src="/${TAG_FILE}?v=${mark(TAG_STATIC_JS)}"></script>`;
/** The most the switch may add to any site page, in bytes: the line above and the two marks on the Pro doors. */
export const TAG_PAGE_COST_MAX = 256;

/** The privacy section, word for word on both privacy pages. LEDGER CHECK. */
export const ANALYTICS_PRIVACY: [string, string] = ['Counting visits',
  'We use Google Analytics to count visits. It sets a cookie and records which of our pages were opened, the kind of device, a rough location, and the page that sent you here. The site, the join page and the web app share it, so one visitor is counted once. We never send it your email, your account, the state saved in your account, or any number you saved. To opt out, turn on Do Not Track or Global Privacy Control in your browser: then we do not load it at all.'];
