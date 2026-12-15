/** MKT-108 M5 — the member web build: which addresses are open, where sign-in returns to, what never ships. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { isPublicPath, safeNext, signInAddress, MEMBER_BUILD_EXCLUDED_ROUTES, MEMBER_BUILD_STUBBED, MEMBER_ONLY_ROUTES, PUBLIC_PATHS } from '../lib/webMember';

describe('the sign-in wall', () => {
  it('only sign-in and the link landing page are open', () => {
    expect([...PUBLIC_PATHS]).toEqual(['/sign-in', '/auth-callback']);
    for (const p of ['/sign-in', '/sign-in/', '/sign-in?out=1', '/auth-callback', '/auth-callback#access_token=x']) expect(isPublicPath(p)).toBe(true);
    for (const p of ['/', '/explore', '/track-record', '/my-account', '/sign-in/x', '/sign-inx', '/admin', '/replay']) expect(isPublicPath(p)).toBe(false);
  });
  it('returns only to an address on this host', () => {
    expect(safeNext('/track-record')).toBe('/track-record');
    expect(safeNext('/replay?date=2026-12-12')).toBe('/replay?date=2026-12-12');
    for (const bad of [null, undefined, '', 'track-record', '//evil.example', '/\\evil.example', 'https://evil.example/', '/x?u=https://evil.example', '/a\nb', '/sign-in', '/auth-callback', '/' + 'a'.repeat(400)]) expect(safeNext(bad as any)).toBeNull();
  });
  it('builds the sign-in address a signed-out visitor is sent to', () => {
    expect(signInAddress('/')).toBe('/sign-in');
    expect(signInAddress('/track-record')).toBe('/sign-in?next=%2Ftrack-record');
    expect(signInAddress('//evil.example')).toBe('/sign-in');
  });
});

describe('what never ships in the member build', () => {
  const root = join(__dirname, '..');
  const covered = (f: string) => MEMBER_BUILD_EXCLUDED_ROUTES.some(x => (x.endsWith('/') ? f.startsWith(x) : f === x));
  it('every operator route and every classic screen is left out, and the bundler blocks the same list', () => {
    for (const f of ['app/(tabs)/admin.tsx', 'app/(tabs)/admin-imports.tsx', 'app/(tabs)/intelligence.tsx', 'app/(tabs)/coverage.tsx', 'app/(tabs)/zk30.tsx', 'app/brief-capture.tsx', 'app/admin-image-export.tsx', 'app/zk30-import.tsx', 'app/paywall.tsx', 'app/coming-soon.tsx',
      'app/(tabs)/index.tsx', 'app/(tabs)/account.tsx', 'app/(tabs)/explore.tsx', 'app/(tabs)/results.tsx', 'app/(tabs)/book.tsx', 'app/(tabs)/learn.tsx', 'app/track-record.tsx', 'app/replay.tsx', 'app/pattern-explorer.tsx']) {
      expect(covered(f)).toBe(true);
      expect(() => readFileSync(join(root, f))).not.toThrow(); // a renamed route would slip past the block
    }
    const metro = readFileSync(join(root, 'metro.config.js'), 'utf8');
    for (const f of [...MEMBER_BUILD_EXCLUDED_ROUTES, ...MEMBER_ONLY_ROUTES, ...MEMBER_BUILD_STUBBED]) expect(metro).toContain(`'${f}'`);
    expect(metro).toContain("process.env.EXPO_PUBLIC_WEB_MEMBER !== '1'");
  });
  it('only the member pages are routes of the member build', () => {
    const { readdirSync } = require('fs');
    const rootRoutes = (readdirSync(join(root, 'app')) as string[]).filter(f => /\.tsx$/.test(f) && !f.startsWith('_') && !f.startsWith('+')).map(f => `app/${f}`).filter(f => !covered(f));
    expect(rootRoutes.sort()).toEqual(['app/auth-callback.tsx', 'app/sign-in.tsx']);
    expect((readdirSync(join(root, 'app/(member)')) as string[]).sort()).toEqual(['_layout.tsx', 'budget.tsx', 'check.tsx', 'home.tsx', 'learn.tsx', 'my-account.tsx', 'number.tsx', 'numbers.tsx', 'patterns.tsx', 'replay.tsx', 'results.tsx', 'slates.tsx', 'track-record.tsx']);
  });
  it('the role is never set from the device in the member build, and the wall sits above the data providers', () => {
    const auth = readFileSync(join(root, 'hooks/useAuth.tsx'), 'utf8');
    expect(auth).toMatch(/if \(WEB_MEMBER\) return; \/\/ the device never sets a role/);
    const layout = readFileSync(join(root, 'app/_layout.tsx'), 'utf8');
    // BUG-190 (2026-12-15): the toast and scope providers mount ABOVE the wall, so the screen a sign-in link moves on to
    // always has them; both keep device state only and read no board, record or result. Nothing else may sit above it.
    expect(layout).toContain('{WEB_MEMBER ? <ToastProvider><ScopeProvider><MemberGate><Stack screenOptions={{ headerShown: false }} /></MemberGate></ScopeProvider></ToastProvider> : app}');
    for (const f of ['hooks/useScope.tsx', 'components/Toast.tsx']) expect(readFileSync(join(root, f), 'utf8')).not.toMatch(/fetchFromSupabase|rest\/v1|lib\/supabase|memberData/);
    expect(layout).toContain('const app = WEB_MEMBER ? null : ('); // no classic data provider mounts in the member build
    // the reel rig films other builds: there a failed font must still hold the loading frame
    expect(layout).toContain('const fontsLoaded = fontsOk || (WEB_MEMBER && !!fontsFailed);');
    const gate = readFileSync(join(root, 'components/member/MemberGate.tsx'), 'utf8');
    expect(gate).not.toMatch(/SnapshotProvider|fetchFromSupabase/);
  });
});
