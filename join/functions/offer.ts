/**
 * PRO7-1: the join host's own /offer (a Cloudflare Pages Function), so the visitor's browser still talks to this host only. The offer page asks here whether the
 * 7-day offer is on. This file passes that one question, with the short tag of the link, to our board reader, which counts the visit by link and nothing else.
 * It sends no address, no cookie and no key, stores nothing and logs nothing. No new setting: the reader sits beside LEAD_ENDPOINT.
 */
interface Env { LEAD_ENDPOINT?: string }
const answer = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const onRequestGet = async (ctx: { request: Request; env: Env }): Promise<Response> => {
  const src = new URL(ctx.request.url).searchParams.get('src') ?? '';
  const at = (ctx.env.LEAD_ENDPOINT ?? '').replace(/\/web-lead\/?$/, '/site-board');
  if (!at.endsWith('/site-board')) return answer(404, '{"error":"none"}');
  try {
    const r = await fetch(`${at}?offer=pro7&src=${/^[A-Za-z0-9_]{1,24}$/.test(src) ? src : ''}`);
    return r.ok ? answer(200, await r.text()) : answer(404, '{"error":"none"}');
  } catch { return answer(404, '{"error":"none"}'); }
};
