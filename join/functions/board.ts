/**
 * OPEN-TIMES-1: the join host's own /board (a Cloudflare Pages Function), so the visitor's browser still talks to this host only. The front page's card asks here
 * for yesterday's Midday or Evening board once it has opened to Free. This file passes that one question to our board reader, which answers nothing before
 * the time. It sends no address, no cookie and no key, stores nothing and logs nothing. No new setting: the reader sits beside LEAD_ENDPOINT.
 */
interface Env { LEAD_ENDPOINT?: string }
const answer = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store' } });

export const onRequestGet = async (ctx: { request: Request; env: Env }): Promise<Response> => {
  const best = new URL(ctx.request.url).searchParams.get('best') ?? '';
  const at = (ctx.env.LEAD_ENDPOINT ?? '').replace(/\/web-lead\/?$/, '/site-board');
  if (!['midday', 'evening'].includes(best) || !at.endsWith('/site-board')) return answer(404, '{"error":"none"}');
  try {
    const r = await fetch(`${at}?best=${best}`);
    return r.ok ? answer(200, await r.text()) : answer(404, '{"error":"none"}');
  } catch { return answer(404, '{"error":"none"}'); }
};
