/** CONSOLE-3 B: no field in the console may have text under 16 px (an iPhone zooms the page on focus). */
import { readFileSync } from 'fs';
import { join } from 'path';

const css = readFileSync(join(__dirname, '..', 'console', 'console.css'), 'utf8');
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));
const FIELD = /(^|[\s,>+~(])(input|select|textarea)\b/;

describe('console fields never make an iPhone zoom', () => {
  test('the last rule that sizes fields says 16 px, for all three kinds', () => {
    const sized = rules.filter(r => FIELD.test(r.sel) && /(^|;)\s*font(-size)?\s*:/.test(r.body));
    const last = sized[sized.length - 1];
    expect(last.body.replace(/\s/g, '')).toBe('font-size:16px');
    for (const kind of ['input', 'select', 'textarea']) expect(last.sel.split(',').map(s => s.trim())).toContain(kind);
    // every selector that sets a field's font anywhere is named again in that last rule, so none is more specific than it
    for (const r of sized.slice(0, -1)) for (const s of r.sel.split(',').map(x => x.trim()).filter(x => FIELD.test(x))) {
      if (s.includes('[type=') || s.includes('.check')) continue;   // checkboxes and file inputs hold no typed text
      expect(last.sel.split(',').map(x => x.trim())).toContain(s);
    }
  });
  test('no field rule sets a size under 16 px after it', () => {
    const at = css.lastIndexOf('font-size:16px');
    expect(css.slice(at)).not.toMatch(/font(-size)?\s*:\s*(1[0-5]|[0-9])px/);
  });
  test('the page keeps the plain viewport line: zoom by hand stays allowed', () => {
    const build = readFileSync(join(__dirname, '..', 'console', 'build.ts'), 'utf8');
    expect(build).toContain('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">');
    expect(build).not.toMatch(/user-scalable|maximum-scale/);
  });
});
