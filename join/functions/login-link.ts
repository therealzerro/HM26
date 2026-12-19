/**
 * The join host's own /login-link (a Cloudflare Pages Function) — Ledger's queued order of
 * 2026-12-15 12:47 PM, Part B3/B4/B5. The log-in page posts here, on its own host, so the visitor's
 * browser never talks to any address but this one and the bot check.
 *
 *   1. asks the sign-in service to email a one-time link to the address. The link returns to the
 *      web app's sign-in landing address, which lives ONLY in this project's settings (LOGIN_RETURN):
 *      neither this file nor the page names it. The sign-in service checks the bot-check token.
 *      The cleaned ?src= tag rides along and is kept with a NEW account only.
 *      LAUNCH-1 6c: a claim key (?k=, from the Pro room's link) is added to the return address as ?claim=, and nothing else is.
 *   2. only if that worked AND the box was ticked: passes the address to our one sign-up function,
 *      marked as already checked (the token cannot be checked twice), with the box's own consent version.
 *      A failure here never fails the log-in: the link is already on its way.
 * It stores nothing and logs nothing.
 *
 * Project settings (operator): AUTH_ENDPOINT   = the sign-in service's "email me a link" address
 *                              AUTH_PUBLIC_KEY = the sign-in service's public key
 *                              LOGIN_RETURN    = the web app's sign-in landing address (must be on the service's allow-list)
 *                              LEAD_ENDPOINT, LEAD_PROXY_SECRET = as for /lead
 */
interface Env { AUTH_ENDPOINT?: string; AUTH_PUBLIC_KEY?: string; LOGIN_RETURN?: string; LEAD_ENDPOINT?: string; LEAD_PROXY_SECRET?: string }
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
/** The log-in page's box: its consent version, the same value as LOGIN_CONSENT_VERSION in the sign-up function's rules (a test holds them equal). */
export const LOGIN_BOX_CONSENT = 'login-2026-12-17a';
const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24}$/;
const TAG = /^[A-Za-z0-9_]{1,24}$/;
const KEY = /^[a-f0-9]{24}$/;

/**
 * LAUNCH-1 2c. 429 = the hourly limit or the one-minute wait ("many"). When the mail provider refuses, the service answers with a
 * fault like any other, so our own count of links sent today decides between "day" and the plain failure. Any doubt = plain failure.
 */
async function refused(status: number, env: Env): Promise<Response> {
  if (status === 429) return answer(429, { error: 'many' });
  if (status >= 500) {
    try {
      const r = await fetch(`${new URL(env.AUTH_ENDPOINT!).origin}/rest/v1/rpc/sign_in_links_full`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: env.AUTH_PUBLIC_KEY! }, body: '{}' });
      if (r.ok && (await r.json()) === true) return answer(503, { error: 'day' });
    } catch { /* the plain line */ }
  }
  return answer(400, { error: 'try_again' });
}

export const onRequestPost = async (ctx: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = ctx;
  if (!env.AUTH_ENDPOINT || !env.AUTH_PUBLIC_KEY || !env.LOGIN_RETURN) return answer(503, { error: 'try_again' });
  // Same-host only: a form on another site cannot use this door.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return answer(403, { error: 'try_again' });
  const raw = await request.text();
  if (raw.length > 8192) return answer(400, { error: 'try_again' });
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return answer(400, { error: 'try_again' }); }
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (email.length < 6 || email.length > 254 || email.includes('..') || !EMAIL.test(email)) return answer(400, { error: 'email' });
  const token = typeof b.token === 'string' ? b.token : '';
  if (!token || token.length > 4096) return answer(400, { error: 'try_again' });
  const src = typeof b.src === 'string' && TAG.test(b.src) ? b.src : null;

  // PRO7-1: the offer page's mark, on the return address (any account, any browser) and on a NEW account's sign-up. It gives nothing: the server decides.
  const offer = b.offer === 'pro7';
  const back = env.LOGIN_RETURN + (typeof b.k === 'string' && KEY.test(b.k) ? `?claim=${b.k}` : offer ? `?offer=pro7${src === 'ig' || src === 'yt' ? `_${src}` : ''}` : '');

  let sent: Response;
  try {
    sent = await fetch(`${env.AUTH_ENDPOINT}?redirect_to=${encodeURIComponent(back)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: env.AUTH_PUBLIC_KEY },
      body: JSON.stringify({ email, create_user: true, gotrue_meta_security: { captcha_token: token }, ...(src || offer ? { data: { ...(src ? { src } : {}), ...(offer ? { offer: 'pro7' } : {}) } } : {}) }),
    });
  } catch { return answer(502, { error: 'try_again' }); }
  // Too many, a refused bot check, or anything else: one plain line for the visitor, never the service's own words.
  if (!sent.ok) return refused(sent.status, env);

  if (b.also === true && b.consent === LOGIN_BOX_CONSENT && env.LEAD_ENDPOINT && env.LEAD_PROXY_SECRET) {
    try {
      await fetch(env.LEAD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-lead-proxy': env.LEAD_PROXY_SECRET, 'x-lead-ip': request.headers.get('cf-connecting-ip') ?? '', 'x-lead-checked': 'login' },
        body: JSON.stringify({ email, page: 'join_login', stream: null, src, consent: LOGIN_BOX_CONSENT }),
      });
    } catch { /* the log-in link is already sent; the list can be joined from the join page */ }
  }
  return answer(200, { ok: true });
};
