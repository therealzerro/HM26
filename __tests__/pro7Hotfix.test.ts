/** The /pro7 hotfix (Ledger 12/19 11:12 and 11:15 AM ET). */
import { pro7Lines } from '@/lib/social/postLink';
import { JOIN_HOST } from '@/constants/searchSite';
import { LOST_JS } from '../site/render';
import { buildSite } from '../site/build';
import path from 'path';

const go = (p: string): string | null => { let to: string | null = null; new Function('location', LOST_JS)({ pathname: p, replace: (u: string) => { to = u; } }); return to; };
it('/pro7 opens the sign-up page, its code kept', () => { expect(pro7Lines('https://j.test/login/').map(l => l.split(' ').slice(0, 2).concat(l.slice(-3)))).toEqual(['/pro7', '/pro7/'].map(a => [a, 'https://j.test/login/?src=pro7&utm_source=facebook&utm_medium=offer&utm_campaign=pro7&utm_content=pro7', '302'])); });
it('an unknown code goes to the sign-up page with its name; a mistyped one is put right; anything else stays', () => {
  expect(go('/zz9999')).toBe(`https://${JOIN_HOST}/login/?src=unknown_zz9999`); expect(go('/zz9999/')).toBe(`https://${JOIN_HOST}/login/?src=unknown_zz9999`);
  expect([go('/PRO7'), go('/pro7.'), go('/AF1219'), go('/Yt')]).toEqual(['/pro7', '/pro7', '/af1219', '/yt']);
  for (const p of ['/', '/nope', '/record/xx/', '/wp-admin/install.php', '/pro7', '/pro7/', '/ig', '/a"><b>1234']) expect([p, go(p)]).toEqual([p, null]);
  expect('unknown_abcdefgh1234'.length).toBeLessThanOrEqual(24);
});
it('the built site: the lines are in, the page is no dead end, the words pass', () => {
  const r = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json') }), p = r.files['404.html'];
  expect(r.findings).toEqual([]); expect(r.files['_redirects']).toContain(`/pro7 https://${JOIN_HOST}/login/?src=pro7`); expect(r.files['_redirects'].trim().split('\n').length).toBeLessThan(2000);
  for (const t of ['Join free', 'See the record', 'class="bcard', '?src=not_found']) expect(p).toContain(t);
});
