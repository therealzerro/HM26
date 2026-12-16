/**
 * MKT-114: the newest videos, read once per site build from the channel's public uploads feed. No key, no login.
 * The site keeps its OWN copy of each cover, so no page or screen asks another company for anything before a tap.
 * Any failure (feed down, slow, odd) gives an empty list: the build never fails on this.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { VIDEO_KEEP, YOUTUBE_CHANNEL_ID, isVideoEntry, type VideoEntry } from '../constants/social';
import { lintText } from './lint';

const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`;
const COVERS = ['oardefault', 'hqdefault']; // the upright cover a Short has, else the wide one
const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

/** Newest first, titles that pass the site's word rules only, at most five. The title itself goes no further. */
export function parseFeed(xml: string): VideoEntry[] {
  const out: VideoEntry[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const tag = (t: string) => new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(m[1])?.[1]?.trim() ?? '';
    const e = { id: tag('yt:videoId'), published: tag('published') };
    const title = unxml(tag('title'));
    if (isVideoEntry(e) && title && lintText('/v/', 'title', title, { headline: true }).length === 0) out.push(e);
  }
  return out.sort((a, b) => Date.parse(b.published) - Date.parse(a.published)).slice(0, VIDEO_KEEP);
}

export interface SiteVideo extends VideoEntry { cover: string }
export async function fetchVideos(dir: string, get: typeof fetch = fetch): Promise<SiteVideo[]> {
  const signal = AbortSignal.timeout(5000); // one limit for the feed and the covers together
  try {
    const res = await get(FEED, { signal });
    if (!res.ok) return [];
    const list = parseFeed(await res.text());
    const withCover = await Promise.all(list.map(async (e): Promise<SiteVideo | null> => {
      for (const c of COVERS) {
        try {
          const r = await get(`https://i.ytimg.com/vi/${e.id}/${c}.jpg`, { signal });
          if (!r.ok) continue;
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 2000 || buf.length > 600_000 || buf.readUInt16BE(0) !== 0xffd8) continue; // not a usable JPEG
          mkdirSync(dir, { recursive: true });
          const cover = join(dir, `${e.id}.jpg`);
          writeFileSync(cover, buf);
          return { ...e, cover };
        } catch { /* next size, or no cover */ }
      }
      return null; // no cover of our own: the entry is left out
    }));
    return withCover.filter((v): v is SiteVideo => !!v);
  } catch { return []; }
}
export const latestJson = (list: readonly VideoEntry[]) => JSON.stringify(list.map(({ id, published }) => ({ id, published }))) + '\n';

/**
 * The page side (site only, P1). The block is in the page with no video in it; the list is asked for only when the
 * after-email part is shown: an email just given (home, /today/, /free/), or a member's device on the home page.
 * A visitor's page asks for nothing. No state page carries the part.
 */
export const VIDEO_CSS = `.vid{max-width:270px;margin:20px 0}.vid button,.vid iframe{display:block;width:100%;aspect-ratio:9/16;border:0;border-radius:14px;padding:0;background:#14102B;position:relative;overflow:hidden;cursor:pointer}.vid img{width:100%;height:100%;object-fit:cover;display:block}.vid button:after{content:"";position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:rgba(10,10,15,.78);border:2px solid #FBBF24;box-sizing:border-box}.vid button:before{content:"";position:absolute;z-index:1;left:50%;top:50%;margin:-12px 0 0 -7px;border:solid transparent;border-width:12px 0 12px 20px;border-left-color:#FBBF24}`;
export const VIDEO_JS = String.raw`(function(){var d=document,done=0;window.hmVid=function(just){var b=d.querySelector('[data-vid]');if(!b||done||!window.fetch||!(just||b.getAttribute('data-vid')==='home'))return;done=1;fetch('/v/latest.json').then(function(r){return r.ok?r.json():[]}).then(function(l){var e=l&&l[0],t=e&&Date.parse(e.published);if(!e||!/^[\w-]{11}$/.test(e.id)||!t||Date.now()-t>12096e5)return;var day=new Date(t).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'}),p=b.querySelector('button'),i=d.createElement('img');i.src='/v/'+e.id+'.jpg';i.alt='';i.loading='lazy';i.width=270;i.height=480;p.appendChild(i);p.setAttribute('aria-label','Play the video posted '+day);b.querySelector('[data-vd]').textContent='Posted '+day+'. Under a minute.';p.addEventListener('click',function(){var f=d.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+e.id+'?rel=0&playsinline=1&autoplay=1';f.title='HitMaster video, posted '+day;f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;p.replaceWith(f);f.focus()});b.hidden=false}).catch(function(){})}})();`;
