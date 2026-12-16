/**
 * SPEED-01 step C — the member WEB build only. metro.config.js points the `color` package here. Only the navigation
 * package asks for it, for default tints the member tab bar already sets itself. Same answers for the forms it uses
 * (#rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba()); darken works on the channels, which is the same hue and close to the package's shade.
 */
export interface MemberColor { alpha(): number; alpha(a: number): MemberColor; fade(r: number): MemberColor; darken(r: number): MemberColor; isDark(): boolean; isLight(): boolean; rgb(): MemberColor; string(): string }

function parse(v: string): [number, number, number, number] {
  const s = v.trim();
  if (s === 'transparent') return [0, 0, 0, 0];
  const h = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s)?.[1];
  if (h) {
    const x = h.length < 5 ? h.replace(/./g, '$&$&') : h;
    const n = (i: number) => parseInt(x.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), x.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1];
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(s)?.[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (m && m.length >= 3 && m.every(Number.isFinite)) return [m[0], m[1], m[2], m[3] ?? 1];
  return [0, 0, 0, 1];
}

const make = ([r, g, b, a]: [number, number, number, number]): MemberColor => {
  const dark = (r * 2126 + g * 7152 + b * 722) / 10000 < 128;
  const round = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000;
  const me: MemberColor = {
    alpha: ((x?: number) => (x === undefined ? a : make([r, g, b, round(x)]))) as MemberColor['alpha'],
    fade: x => make([r, g, b, round(a - a * x)]), darken: x => make([r * (1 - x), g * (1 - x), b * (1 - x), a]),
    isDark: () => dark, isLight: () => !dark, rgb: () => me,
    string: () => { const c = [r, g, b].map(Math.round).join(', '); return a === 1 ? `rgb(${c})` : `rgba(${c}, ${a})`; },
  };
  return me;
};
export default function Color(v: unknown): MemberColor { return make(parse(String(v))); }
