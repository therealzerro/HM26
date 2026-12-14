/** MKT-108 M3 — the Account page's Pro line by source, the roster warning, and the member-side Pro calls. */
import { fmtProDate, proStatus, type EntitlementRow } from '../lib/proStatus';
import { claimFacebook, getEntitlements, type Deps, type MemberSession } from '../lib/memberAuth';
import { MEMBER_COPY as C } from '../constants/memberCopy';

jest.mock('../lib/subscriberAdminClient', () => ({ getStoredAdminKey: async () => null, AdminKeyMissingError: class extends Error {}, AdminKeyInvalidError: class extends Error {} }));
// eslint-disable-next-line import/first
import { rosterAgeDays, rosterWarning } from '../lib/proAdmin';

const NOW = Date.parse('2026-12-14T15:00:00Z');
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const fb = (over: Partial<EntitlementRow> = {}): EntitlementRow => ({ source: 'facebook', starts_at: iso(NOW - 40 * DAY), expires_at: null, status: 'active', ...over });
const pass = (endMs: number, over: Partial<EntitlementRow> = {}): EntitlementRow => ({ source: 'crypto', starts_at: iso(endMs - 30 * DAY), expires_at: iso(endMs), status: 'active', ...over });

describe('proStatus', () => {
  it('no rows is Free', () => { expect(proStatus([], NOW)).toEqual({ kind: 'free' }); });
  it('Facebook with no end date is Pro with no date, however old it is', () => {
    expect(proStatus([fb({ starts_at: iso(NOW - 400 * DAY) })], NOW)).toEqual({ kind: 'pro', source: 'facebook', until: null, ending: false });
  });
  it('Facebook with an end scheduled is still Pro, and never "ending"', () => {
    expect(proStatus([fb({ expires_at: iso(NOW + 2 * DAY) })], NOW)).toMatchObject({ kind: 'pro', source: 'facebook', ending: false });
  });
  it('Facebook past its scheduled end is ended, Facebook', () => {
    expect(proStatus([fb({ expires_at: iso(NOW - 1) })], NOW)).toMatchObject({ kind: 'ended', source: 'facebook' });
  });
  it('a pass is Pro through its date; an open Facebook row beside it wins', () => {
    const p = pass(NOW + 20 * DAY);
    expect(proStatus([p], NOW)).toEqual({ kind: 'pro', source: 'crypto', until: p.expires_at, ending: false });
    expect(proStatus([p, fb()], NOW)).toMatchObject({ kind: 'pro', source: 'facebook', until: null });
  });
  it('the latest end wins when dated rows stack', () => {
    const a = pass(NOW + 3 * DAY), b = pass(NOW + 33 * DAY, { source: 'admin' });
    expect(proStatus([a, b], NOW)).toMatchObject({ kind: 'pro', until: b.expires_at, source: 'admin', ending: false });
  });
  it('a pass inside its last five days is ending; at five days and a minute it is not', () => {
    expect(proStatus([pass(NOW + 5 * DAY)], NOW)).toMatchObject({ kind: 'pro', ending: true });
    expect(proStatus([pass(NOW + 5 * DAY + 60_000)], NOW)).toMatchObject({ kind: 'pro', ending: false });
  });
  it('an expired pass reads as ended on the very next read, to the millisecond', () => {
    const r = pass(NOW);
    expect(proStatus([r], NOW)).toEqual({ kind: 'ended', source: 'crypto', at: r.expires_at });
    expect(proStatus([r], NOW - 1)).toMatchObject({ kind: 'pro' });
  });
  it('revoked: not Pro; "revoked" when it is the newest row, else the older ended row speaks', () => {
    expect(proStatus([fb({ status: 'revoked' })], NOW)).toEqual({ kind: 'revoked' });
    const old = pass(NOW - 2 * DAY);
    expect(proStatus([pass(NOW + 20 * DAY, { status: 'revoked', starts_at: iso(NOW - 50 * DAY) }), old], NOW)).toMatchObject({ kind: 'ended', source: 'crypto' });
  });
  it('dates are shown on the Eastern calendar', () => { expect(fmtProDate('2027-01-01T03:30:00Z')).toBe('Dec 31, 2026'); });
  it('the second After line is the ruled sentence', () => {
    expect(C.claimAfter2).toBe(['Subscribed with a different email? Write to zerro@', 'hitmasterzk', '.com from that address.'].join(''));
  });
  it('no Facebook line carries a date', () => {
    for (const line of [C.proFacebook, C.endedFacebook]) expect(line).not.toContain('{date}');
  });
});

describe('roster warning (Admin)', () => {
  it('is silent under 30 days and with no import on record', () => {
    expect(rosterWarning(rosterAgeDays(iso(NOW - 29 * DAY - 23 * 3_600_000), NOW))).toBeNull();
    expect(rosterWarning(rosterAgeDays(null, NOW))).toBeNull();
  });
  it('speaks at 30 days, in the ruled words', () => {
    expect(rosterWarning(rosterAgeDays(iso(NOW - 30 * DAY), NOW))).toBe('Roster last imported 30 days ago. Facebook members keep Pro until you import.');
    expect(rosterWarning(rosterAgeDays(iso(NOW - 47 * DAY), NOW))).toBe('Roster last imported 47 days ago. Facebook members keep Pro until you import.');
  });
});

describe('member-side Pro calls', () => {
  const s: MemberSession = { access_token: 'tok', refresh_token: 'r', expires_at: NOW / 1000 + 3600, user_id: 'u-1', email: 'x@example.test' };
  function deps(status: number, body: unknown) {
    const calls: { url: string; init: any }[] = [];
    const d: Deps = {
      url: 'https://example.test', anonKey: 'anon', now: () => NOW,
      storage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
      fetch: (async (url: any, init: any) => { calls.push({ url: String(url), init }); return { ok: status < 400, status, json: async () => body } as any; }) as any,
    };
    return { d, calls };
  }
  it("reads only the member's own rows, with their own token", async () => {
    const { d, calls } = deps(200, [fb()]);
    expect(await getEntitlements(s, d)).toHaveLength(1);
    expect(calls[0].url).toContain('/rest/v1/pro_entitlements?user_id=eq.u-1&');
    expect(calls[0].init.headers.Authorization).toBe('Bearer tok');
  });
  it('the claim sends the token and nothing else: no email, no input', async () => {
    const { d, calls } = deps(200, { ok: true });
    await claimFacebook(s, d);
    expect(calls[0].url).toBe('https://example.test/functions/v1/pro-claim');
    expect(calls[0].init.body).toBe('{}');
    expect(JSON.stringify(calls[0].init)).not.toContain('x@example');
  });
  it('a refused claim shows a plain line', async () => {
    await expect(claimFacebook(s, deps(500, {}).d)).rejects.toThrow('We could not send that. Try again.');
  });
});
