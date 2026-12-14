/** MKT-108 M5 — the member web build: which addresses are open, where sign-in returns to, what never ships. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { isPublicPath, safeNext, signInAddress, MEMBER_BUILD_EXCLUDED_ROUTES, PUBLIC_PATHS } from '../lib/webMember';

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
  it('every operator route is on the list and the bundler blocks the same list', () => {
    for (const f of ['app/(tabs)/admin.tsx', 'app/(tabs)/admin-imports.tsx', 'app/(tabs)/intelligence.tsx', 'app/(tabs)/coverage.tsx', 'app/(tabs)/zk30.tsx', 'app/brief-capture.tsx', 'app/admin-image-export.tsx', 'app/zk30-import.tsx', 'app/paywall.tsx', 'app/coming-soon.tsx']) {
      expect(MEMBER_BUILD_EXCLUDED_ROUTES).toContain(f);
      expect(() => readFileSync(join(root, f))).not.toThrow(); // a renamed route would slip past the block
    }
    const metro = readFileSync(join(root, 'metro.config.js'), 'utf8');
    for (const f of MEMBER_BUILD_EXCLUDED_ROUTES) expect(metro).toContain(`'${f}'`);
    expect(metro).toContain("process.env.EXPO_PUBLIC_WEB_MEMBER === '1'");
  });
  it('the role is never set from the device in the member build, and the wall sits above the data providers', () => {
    const auth = readFileSync(join(root, 'hooks/useAuth.tsx'), 'utf8');
    expect(auth).toMatch(/if \(WEB_MEMBER\) return; \/\/ the device never sets a role/);
    const layout = readFileSync(join(root, 'app/_layout.tsx'), 'utf8');
    expect(layout).toContain('{WEB_MEMBER ? <MemberGate>{app}</MemberGate> : app}');
    expect(layout.indexOf('<MemberGate>')).toBeGreaterThan(layout.indexOf('<SnapshotProvider>')); // app is built first, mounted only inside the gate
    // the reel rig films other builds: there a failed font must still hold the loading frame
    expect(layout).toContain('const fontsLoaded = fontsOk || (WEB_MEMBER && !!fontsFailed);');
    const gate = readFileSync(join(root, 'components/member/MemberGate.tsx'), 'utf8');
    expect(gate).not.toMatch(/SnapshotProvider|fetchFromSupabase/);
  });
});
