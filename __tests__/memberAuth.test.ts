/** MKT-108 M2 — free accounts: emailed link, no password, the member's own row only. */
import { cleanEmail, getHomeStream, getSession, MemberAuthError, requestSignInLink, saveSession, sessionFromUrl, setHomeStream, signOut, validEmail, type Deps, type MemberSession } from '../lib/memberAuth';
import { BOT_CHECK_ON, botCheckToken, loadBotCheck } from '../lib/botCheck';

const NOW = 1_800_000_000_000; // ms
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims: object) => `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`;
function deps(handler: (url: string, init: any) => { status?: number; body?: unknown } | Error) {
  const calls: { url: string; init: any }[] = [];
  const mem = new Map<string, string>();
  const d: Deps = {
    url: 'https://example.test', anonKey: 'anon', now: () => NOW,
    storage: { getItem: async k => mem.get(k) ?? null, setItem: async (k, v) => { mem.set(k, v); }, removeItem: async k => { mem.delete(k); } },
    fetch: (async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      const r = handler(String(url), init);
      if (r instanceof Error) throw r;
      return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body } as any;
    }) as any,
  };
  return { d, calls, mem };
}
const session = (over: Partial<MemberSession> = {}): MemberSession => ({ access_token: 'a', refresh_token: 'r', expires_at: NOW / 1000 + 3600, user_id: 'u-1', email: 'x@example.test', ...over });

describe('asking for a sign-in link', () => {
  it('sends the cleaned address with the public key only, and the return address', async () => {
    const { d, calls } = deps(() => ({ body: {} }));
    await requestSignInLink('  Person@Example.TEST ', 'https://app.example.test/auth-callback', d);
    expect(calls[0].url).toBe('https://example.test/auth/v1/otp?redirect_to=https%3A%2F%2Fapp.example.test%2Fauth-callback');
    expect(JSON.parse(calls[0].init.body)).toEqual({ email: 'person@example.test', create_user: true });
    expect(calls[0].init.headers.Authorization).toBeUndefined();
  });
  it('carries the bot-check token when there is one, and no such field when there is none', async () => {
    const { d, calls } = deps(() => ({ body: {} }));
    await requestSignInLink('a@b.co', 'x', d, 'tok-123');
    expect(JSON.parse(calls[0].init.body)).toEqual({ email: 'a@b.co', create_user: true, gotrue_meta_security: { captcha_token: 'tok-123' } });
    await requestSignInLink('a@b.co', 'x', d, null);
    expect(JSON.parse(calls[1].init.body)).toEqual({ email: 'a@b.co', create_user: true });
  });
  it('the bot check is off, and loads nothing, when the build has no site key', () => {
    expect(BOT_CHECK_ON).toBe(false);
    expect(loadBotCheck()).toBeNull();
    return expect(botCheckToken()).resolves.toBeNull();
  });
  it('refuses a bad address before any request', async () => {
    const { d, calls } = deps(() => ({ body: {} }));
    for (const e of ['', 'nope', 'a@b', 'a b@c.com']) await expect(requestSignInLink(e, 'x', d)).rejects.toThrow("That doesn't look like an email address. Check it and try again.");
    expect(calls).toHaveLength(0);
    expect(validEmail('a@b.co')).toBe(true);
    expect(cleanEmail(' A@B.Co ')).toBe('a@b.co');
  });
  it('speaks plainly on failure and never repeats the server text', async () => {
    await expect(requestSignInLink('a@b.co', 'x', deps(() => ({ status: 429, body: { msg: 'email rate limit exceeded' } })).d)).rejects.toThrow("We can't send another link right now. Check your inbox for one already sent, or try again in an hour.");
    await expect(requestSignInLink('a@b.co', 'x', deps(() => ({ status: 500, body: { msg: 'smtp: 535 auth failed' } })).d)).rejects.toThrow("We couldn't send the link. Try again in a minute.");
    await expect(requestSignInLink('a@b.co', 'x', deps(() => new Error('net')).d)).rejects.toThrow("We couldn't send the link. Try again in a minute.");
  });
});

describe('LAUNCH-1 2c: the day the links run out', () => {
  const asked = (status: number, full: unknown, fullStatus = 200) => deps(u => (u.includes('sign_in_links_full') ? (full instanceof Error ? full : { status: fullStatus, body: full }) : { status, body: {} }));
  const DAY = "Today's sign-in links are all sent. Yours will work tomorrow morning.";
  it('says so only when the mail was refused AND our own count says the day is full', async () => {
    await expect(requestSignInLink('a@b.co', 'x', asked(500, true).d)).rejects.toThrow(DAY);
    for (const x of [asked(500, false), asked(500, true, 404), asked(500, new Error('net')), asked(500, { yes: 1 })]) await expect(requestSignInLink('a@b.co', 'x', x.d)).rejects.toThrow("We couldn't send the link. Try again in a minute.");
  });
  it('the hourly limit and a refused request keep their own lines, and a good send never asks for the count', async () => {
    const many = asked(429, true); await expect(requestSignInLink('a@b.co', 'x', many.d)).rejects.toThrow('try again in an hour'); expect(many.calls).toHaveLength(1);
    const bad = asked(400, true); await expect(requestSignInLink('a@b.co', 'x', bad.d)).rejects.toThrow('Try again in a minute'); expect(bad.calls).toHaveLength(1);
    const good = asked(200, true); await requestSignInLink('a@b.co', 'x', good.d); expect(good.calls).toHaveLength(1);
  });
});

describe('the link coming back', () => {
  const token = jwt({ sub: 'u-9', email: 'p@example.test', exp: NOW / 1000 + 3600 });
  it('reads the session from the address', () => {
    const s = sessionFromUrl(`https://app.example.test/auth-callback#access_token=${token}&refresh_token=rt&expires_in=3600&type=magiclink`, NOW)!;
    expect(s).toEqual({ access_token: token, refresh_token: 'rt', expires_at: NOW / 1000 + 3600, user_id: 'u-9', email: 'p@example.test' });
  });
  it('no session in the address is not an error; a refused link is', () => {
    expect(sessionFromUrl('https://app.example.test/auth-callback', NOW)).toBeNull();
    expect(() => sessionFromUrl('https://app.example.test/auth-callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid', NOW)).toThrow('expired or was already used');
    expect(() => sessionFromUrl('https://app.example.test/auth-callback#access_token=garbage&refresh_token=rt', NOW)).toThrow(MemberAuthError);
  });
});

describe('the stored session', () => {
  it('is returned as is while it has time left', async () => {
    const { d, calls } = deps(() => ({ body: {} }));
    await saveSession(session(), d);
    expect(await getSession(d)).toEqual(session());
    expect(calls).toHaveLength(0);
  });
  it('is refreshed inside its last minute, and the new one is stored', async () => {
    const { d, calls } = deps(() => ({ body: { access_token: 'a2', refresh_token: 'r2', expires_in: 3600, user: { id: 'u-1', email: 'x@example.test' } } }));
    await saveSession(session({ expires_at: NOW / 1000 + 30 }), d);
    const s = await getSession(d);
    expect(s).toMatchObject({ access_token: 'a2', refresh_token: 'r2', expires_at: NOW / 1000 + 3600 });
    expect(calls[0].url).toContain('/auth/v1/token?grant_type=refresh_token');
    expect(await getSession(d)).toMatchObject({ access_token: 'a2' });
    expect(calls).toHaveLength(1);
  });
  it('a refused refresh signs the device out; being offline keeps a session that is still good', async () => {
    const refused = deps(() => ({ status: 400, body: {} }));
    await saveSession(session({ expires_at: NOW / 1000 - 10 }), refused.d);
    expect(await getSession(refused.d)).toBeNull();
    expect(refused.mem.size).toBe(0);
    const offline = deps(() => new Error('net'));
    await saveSession(session({ expires_at: NOW / 1000 + 30 }), offline.d);
    expect(await getSession(offline.d)).toMatchObject({ access_token: 'a' });
  });
  it('LAUNCH-1 2a: a busy or broken server, or an answer that is not its own, never signs the member out', async () => {
    for (const status of [429, 500, 502, 503]) for (const [left, kept] of [[30, 'a'], [-10, null]] as const) {
      const x = deps(() => ({ status, body: {} }));
      await saveSession(session({ expires_at: NOW / 1000 + left }), x.d);
      expect((await getSession(x.d))?.access_token ?? null).toBe(kept);
      expect(x.mem.size).toBe(1); // still stored: the next try can refresh it, with no new email
    }
    const odd = deps(() => ({ body: { hello: 1 } }));
    await saveSession(session({ expires_at: NOW / 1000 - 10 }), odd.d);
    expect(await getSession(odd.d)).toBeNull(); expect(odd.mem.size).toBe(1);
    for (const status of [400, 401, 403]) {
      const no = deps(() => ({ status, body: {} }));
      await saveSession(session({ expires_at: NOW / 1000 - 10 }), no.d);
      expect(await getSession(no.d)).toBeNull(); expect(no.mem.size).toBe(0);
    }
  });
  it('sign out clears the device even when the server cannot be reached', async () => {
    const { d, mem } = deps(() => new Error('net'));
    await saveSession(session(), d);
    await signOut(d);
    expect(mem.size).toBe(0);
    expect(await getSession(d)).toBeNull();
  });
});

describe("the member's own profile row", () => {
  const KNOWN = ['FL', 'TX', 'ME,NH,VT'];
  it('reads with the member token and asks only for their own row', async () => {
    const { d, calls } = deps(() => ({ body: [{ home_stream: 'FL' }] }));
    expect(await getHomeStream(session(), d)).toBe('FL');
    expect(calls[0].url).toBe('https://example.test/rest/v1/profiles?user_id=eq.u-1&select=home_stream');
    expect(calls[0].init.headers).toMatchObject({ apikey: 'anon', Authorization: 'Bearer a' });
    expect(await getHomeStream(session(), deps(() => ({ body: [] })).d)).toBeNull();
  });
  it('first choice creates the row; a later choice updates it', async () => {
    const first = deps((_u, init) => (init.method === 'PATCH' ? { body: [] } : { status: 201, body: null }));
    await setHomeStream(session(), 'TX', KNOWN, first.d);
    expect(first.calls.map(c => c.init.method)).toEqual(['PATCH', 'POST']);
    expect(JSON.parse(first.calls[1].init.body)).toEqual({ user_id: 'u-1', home_stream: 'TX' });
    const later = deps(() => ({ body: [{ home_stream: 'FL' }] }));
    await setHomeStream(session(), 'FL', KNOWN, later.d);
    expect(later.calls.map(c => c.init.method)).toEqual(['PATCH']);
  });
  it('refuses a stream that is not one of the 39, with no request', async () => {
    const { d, calls } = deps(() => ({ body: [] }));
    await expect(setHomeStream(session(), 'PR', KNOWN, d)).rejects.toThrow(MemberAuthError);
    expect(calls).toHaveLength(0);
  });
});
