/**
 * MKT-109 — the join host's own /lead (a Cloudflare Pages Function). The page posts here, on its
 * own host, so the visitor's browser never talks to any address but this one and the bot check.
 * This file passes the form on, unchanged, to our one sign-up function, with the visitor's network
 * address (for the rate limit) and a shared secret that proves the call came from here.
 * It stores nothing and logs nothing.
 *
 * Project settings (operator): LEAD_ENDPOINT = the web-lead function's address,
 *                              LEAD_PROXY_SECRET = the same value as WEB_LEAD_PROXY_SECRET on the function.
 */
interface Env { LEAD_ENDPOINT?: string; LEAD_PROXY_SECRET?: string }
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const onRequestPost = async (ctx: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = ctx;
  if (!env.LEAD_ENDPOINT || !env.LEAD_PROXY_SECRET) return answer(503, { error: 'try_again' });
  // Same-host only: a form on another site cannot use this door.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return answer(403, { error: 'try_again' });
  const body = await request.text();
  if (body.length > 8192) return answer(400, { error: 'try_again' });
  try {
    const r = await fetch(env.LEAD_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-lead-proxy': env.LEAD_PROXY_SECRET, 'x-lead-ip': request.headers.get('cf-connecting-ip') ?? '' },
      body,
    });
    return answer(r.status, await r.json().catch(() => ({ error: 'try_again' })));
  } catch { return answer(502, { error: 'try_again' }); }
};
