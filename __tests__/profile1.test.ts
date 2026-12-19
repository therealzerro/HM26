/** PROFILE-1 (Ledger 12/17 2:35 AM ET): Contact support, email (see-only + request), photo, member since, plan line. */
import fs from 'fs';
import path from 'path';
import { centreSquare, colorFor, initials, memberSince, photoPath, planLine, sendSupport } from '@/lib/memberProfile';
import { PROFILE_COPY } from '@/constants/profileCopy';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ses = { access_token: 't', refresh_token: 'r', expires_at: 9e9, user_id: '11111111-2222-4333-8444-555555555555', email: 'jo.smith@example.com' };
const deps = (status: number, body: unknown) => {
  const calls: { url: string; init: any }[] = [];
  return { calls, d: { url: 'https://x.supabase.co', anonKey: 'anon', now: () => 0, storage: {} as any,
    fetch: (async (url: string, init: any) => { calls.push({ url, init }); return { ok: status < 300, status, json: async () => body }; }) as any } };
};

describe('Contact support', () => {
  it('the live fault is gone: no mail link on Profile; the row opens the form', () => {
    const a = read('components/member/MemberAccount.tsx');
    expect(a).not.toMatch(/mailto:/);
    expect(a).toContain("L.rowHelp, () => setSupport({ topic: 'other' })");
  });
  it('the ordered topics, 1,000 characters, and the confirmation without a reply time', () => {
    expect(PROFILE_COPY.topics.map(t => t[1])).toEqual(['Sign-in', 'Pro or payment', 'Results', 'Something else', 'Delete my account']);
    expect(PROFILE_COPY.sent).toBe("Sent. We'll reply to {email}.");
    expect(JSON.stringify(PROFILE_COPY)).not.toMatch(/\b(hours?|within|business days?)\b/i);
    expect(read('components/member/ProfileParts.tsx')).toContain('maxLength={1000}');
  });
  it('sends through the signed-in function; says the limit; never sends an empty message', async () => {
    let t = deps(200, { ok: true, email: 'jo.smith@example.com' });
    expect(await sendSupport(ses, 'signin', ' The link does nothing. ', t.d)).toEqual({ ok: true, email: 'jo.smith@example.com' });
    expect(t.calls[0].url).toBe('https://x.supabase.co/rest/v1/rpc/member_support_send');
    expect(JSON.parse(t.calls[0].init.body)).toEqual({ p_topic: 'signin', p_body: 'The link does nothing.' });
    expect(t.calls[0].init.headers.Authorization).toBe('Bearer t');
    t = deps(200, { ok: false, limit: true });
    expect(await sendSupport(ses, 'other', 'x', t.d)).toEqual({ ok: false, why: 'limit' });
    t = deps(500, null);
    expect(await sendSupport(ses, 'other', 'x', t.d)).toEqual({ ok: false, why: 'failed' });
    expect(await sendSupport(ses, 'other', '   ', t.d)).toEqual({ ok: false, why: 'failed' });
    expect(await sendSupport(ses, 'other', 'x'.repeat(1001), t.d)).toEqual({ ok: false, why: 'failed' });
  });
  it('the server: signed in only, 5 a day, the email read from the account, closed to browser roles', () => {
    const m = read('supabase/migrations/2026_12_17_profile1_support.sql');
    expect(m).toContain("IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.'");
    expect(m).toContain('IF v_n >= 5 THEN');
    expect(m).toContain('SELECT u.email INTO v_email FROM auth.users u WHERE u.id = me;');
    expect(m).toContain('REVOKE ALL ON public.member_support FROM PUBLIC, anon, authenticated;');
    expect(m).toContain('GRANT EXECUTE ON FUNCTION public.member_support_send(text, text) TO authenticated;');
    expect(m).toContain("kind        text NOT NULL DEFAULT 'support'");
    expect(m).toContain('ON DELETE CASCADE');
  });
  it('the console reads it through console-pro, operator only', () => {
    expect(read('supabase/functions/console-pro/index.ts')).toContain("support_list: () => ['console_support_list', {}],");
    expect(read('console/app.ts')).toContain('requests: requestsTab');
  });
});

describe('Email: see-only, change by request (the ruled fallback)', () => {
  it('shows the email; Change email opens the request with its own topic and the Pro line', () => {
    const a = read('components/member/MemberAccount.tsx');
    expect(a).toContain('testID="profile-email"'); expect(a).toContain('{session.email ?? L.profile}');   // WEBAPP-UI-3 item 3: the email stands in the profile row itself
    expect(a).toContain("setSupport({ topic: 'email_change', body: PC.changeEmailStart })");
    expect(PROFILE_COPY.changeEmailNote).toContain('your Pro through Facebook stays on this account');
    expect(read('lib/memberProfile.ts')).not.toMatch(/auth\/v1\/user['`][^)]*PUT|method: 'PUT'/);   // no email change call from the app
  });
});

describe('Photo', () => {
  it('square 256, WebP first, 5 MB in, re-drawn (no photo data kept), own folder', () => {
    expect(centreSquare(400, 300)).toEqual({ sx: 50, sy: 0, side: 300 });
    expect(centreSquare(300, 500)).toEqual({ sx: 0, sy: 100, side: 300 });
    expect(photoPath(ses.user_id)).toBe(`${ses.user_id}/photo`);
    const p = read('lib/memberProfile.ts');
    expect(p).toContain('export const PHOTO_SIZE = 256;'); expect(p).toContain('export const PHOTO_MAX_IN = 5 * 1024 * 1024;');
    expect(p).toContain("await as('image/webp')"); expect(p).toContain('drawImage(bmp, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)');
  });
  it('the bucket is private and every policy is owner-only', () => {
    const m = read('supabase/migrations/2026_12_17_profile1_photo_storage.sql');
    expect(m).toContain("VALUES ('member-photos', 'member-photos', false,");
    const policies = m.match(/CREATE POLICY[\s\S]*?;/g) ?? [];
    expect(policies).toHaveLength(4);
    for (const x of policies) { expect(x).toContain('TO authenticated'); expect(x).toContain("(storage.foldername(name))[1] = (SELECT auth.uid())::text"); expect(x).not.toMatch(/\banon\b|public/); }
  });
  it('initials on a fixed color when there is no photo', () => {
    expect(initials('jo.smith@example.com')).toBe('JS'); expect(initials('max@example.com')).toBe('MA'); expect(initials(null)).toBe('?');
    expect(colorFor(ses.user_id)).toBe(colorFor(ses.user_id)); expect(colorFor(ses.user_id)).toMatch(/^#[0-9A-F]{6}$/);
  });
  it('never on a public screen: only the Profile screen uses it', () => {
    const users = require('child_process').execSync("git grep -l -e ProfilePhoto -e 'photoUrl(' -- app components lib site join console || true", { cwd: path.join(__dirname, '..') }).toString().trim().split('\n').filter(Boolean);
    const untracked = ['components/member/MemberAccount.tsx', 'components/member/ProfileParts.tsx', 'lib/memberProfile.ts'];
    for (const f of users) expect(untracked).toContain(f);
  });
});

describe('Member since and the plan line', () => {
  it('month and year; Free / Pro trial ends {date} / Pro', () => {
    expect(memberSince('2026-12-17T12:00:00Z')).toBe('Member since December 2026');
    expect(planLine(false, null)).toBe('Plan: Free');
    expect(planLine(true, null)).toBe('Plan: Pro');
    expect(planLine(true, { until: '2026-12-23T23:59:00-05:00' })).toBe('Plan: Pro trial, ends Dec 23');
    expect(read('components/member/MemberAccount.tsx')).toMatch(/L\.rowOut, \(\) => \{ void out\(\); \}, true\],\n  \];/);   // sign out still last
  });
});
