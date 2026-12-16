/** SPEED-01 steps C and D — what the member web build leaves out is really not asked for by any screen in it. */
import fs from 'fs';
import path from 'path';
import * as Shapes from '@/lib/memberSvg';
import Color from '@/lib/memberColor';

jest.mock('react-native', () => ({ unstable_createElement: () => null }));
const ROOT = path.join(__dirname, '..');
const RealColor = jest.requireActual('color') as (v: string) => any;

/** Every file of ours the member build can reach (admin parts and the stand-in loaders are swapped out by metro.config.js). */
function reached(): string[] {
  const at = (f: string) => ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].map(x => f + x).find(f2 => fs.existsSync(f2) && fs.statSync(f2).isFile());
  const todo = [...fs.readdirSync(path.join(ROOT, 'app/(member)')).map(f => path.join(ROOT, 'app/(member)', f)), ...['app/sign-in.tsx', 'app/auth-callback.tsx', 'app/+not-found.tsx', 'app/_layout.tsx'].map(f => path.join(ROOT, f))].filter(f => fs.existsSync(f) && fs.statSync(f).isFile());
  const seen = new Set<string>();
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f) || f.includes('/components/admin/')) continue;
    seen.add(f);
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import|require\()\s*['"]((?:@\/|\.)[^'"]+)['"]/g)) {
      const t = at(m[1].startsWith('@/') ? path.join(ROOT, m[1].slice(2)) : path.resolve(path.dirname(f), m[1]));
      if (t && /\.tsx?$/.test(t)) todo.push(t);
    }
  }
  return [...seen];
}
const files = reached().map(f => ({ f: path.relative(ROOT, f), src: fs.readFileSync(f, 'utf8') }));

test('the walk reaches the member screens', () => {
  expect(files.length).toBeGreaterThan(80);
  for (const f of ['components/member/MemberHome.tsx', 'components/member/MemberFrequency.tsx', 'components/pickVisuals.tsx']) expect(files.map(x => x.f)).toContain(f);
});

test('no member screen draws a FlatList, SectionList or VirtualizedList', () => {
  expect(files.filter(x => /<(Animated\.)?(FlatList|SectionList|VirtualizedList)\b/.test(x.src)).map(x => x.f)).toEqual([]);
});

test('every drawn shape is in the small svg file', () => {
  const asked = new Set<string>();
  for (const { src } of files) for (const m of src.matchAll(/import\s+([^;]*?)\s+from\s+'react-native-svg'/g)) {
    for (const n of (/\{([^}]*)\}/.exec(m[1])?.[1] ?? '').split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) asked.add(n);
  }
  expect(asked.size).toBeGreaterThan(4);
  expect([...asked].filter(n => !(n in Shapes))).toEqual([]);
  // And the tags the icon package uses, in the icons we import.
  const tags = new Set<string>();
  for (const { src } of files) for (const m of src.matchAll(/lucide-react-native\/dist\/esm\/icons\/([a-z0-9-]+)/g)) {
    const icon = fs.readFileSync(path.join(ROOT, `node_modules/lucide-react-native/dist/esm/icons/${m[1]}.js`), 'utf8');
    for (const t of icon.matchAll(/\[\s*"([a-z]+)",\s*\{/g)) tags.add(t[1][0].toUpperCase() + t[1].slice(1));
  }
  expect(tags.size).toBeGreaterThan(2);
  expect([...tags].filter(n => !(n in Shapes))).toEqual([]);
});

test('no member screen asks for a font weight that is not in the build', () => {
  const asks = (re: RegExp) => files.filter(x => !['constants/theme.ts', 'lib/memberFonts.ts', 'app/_layout.tsx'].includes(x.f) && re.test(x.src)).map(x => x.f);
  expect(asks(/fontFamily\.(regular|medium|semibold)\b|Inter_(400|500|600)/)).toEqual([]);
  const fonts = fs.readFileSync(path.join(ROOT, 'lib/memberFonts.ts'), 'utf8');
  for (const w of ['Inter_700Bold', 'JetBrainsMono_400Regular', 'JetBrainsMono_700Bold']) expect(fonts).toContain(`@/assets/member/${w}.woff2`);
});

test('the small colour helper gives the package\'s answers for the forms navigation uses', () => {
  for (const v of ['#0a0613', '#FFF', '#22d3ee', 'rgb(0, 122, 255)', 'rgba(10, 20, 30, 0.5)', '#11223380']) {
    expect(Color(v).alpha(0.12).rgb().string()).toBe(RealColor(v).alpha(0.12).rgb().string());
    expect(Color(v).fade(0.85).alpha()).toBeCloseTo(RealColor(v).fade(0.85).alpha(), 2);
    expect(Color(v).isDark()).toBe(RealColor(v).isDark());
    expect(Color(v).alpha()).toBeCloseTo(RealColor(v).alpha(), 2);
  }
  expect(Color('transparent').alpha()).toBe(0);
});
