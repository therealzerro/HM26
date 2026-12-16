/**
 * OPS-16 — docs/ledger_digest.md, the part of the audit Ledger can read whole (Ledger 2026-12-16 11:00 AM ET).
 *   npm run digest            rewrite the audit list and the reel changelog inside the digest
 *   npm run digest -- --check fail if the digest is out of date, over 40 KB, or holds an address or key
 * The rules, the approval list and the open questions in it are written by hand; the two parts between AUTO marks are not.
 * Reads the STAGED audit and handoff (git index), so the digest says what GitHub will hold after the commit.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';

const FILE = 'docs/ledger_digest.md', MAX = 40_000, HANDOFF = 'assets/marketing/Reel_System_Handoff.txt', DAYS = 7, VERSIONS = 3;
const staged = (p: string) => execFileSync('git', ['show', `:${p}`], { maxBuffer: 64e6 }).toString('utf8');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const check = process.argv.includes('--check');

/** The newest date a text names, as YYYY-MM-DD; null when none. Future days are ignored. */
const newest = (t: string, upTo: string): string | null =>
  [...t.matchAll(/\b(2026-\d\d-\d\d)\b/g)].map(m => m[1]).filter(d => d <= upTo).sort().pop() ?? null;

/** Open security detail and account ids stay out of this file: the repo is public and this one is written to be read. */
const tidy = (t: string, max: number): string => {
  const x = t.replace(/[*`]/g, '').replace(/\baccount [0-9A-F]{8}\b/g, 'the operator\'s account').replace(/\s+/g, ' ').trim();
  if (/^SEC-\d+/.test(x)) return `${/^SEC-\d+/.exec(x)![0]} — security entry, read it in the audit`;
  return x.length > max ? `${x.slice(0, max - 3).trimEnd()}...` : x;
};

/** Entries (### headings), and dated notes added inside older entries (a bullet whose bold lead names a day in the window). */
export function auditList(md: string, upTo: string): string {
  const from = new Date(Date.parse(`${upTo}T12:00:00Z`) - (DAYS - 1) * 864e5).toISOString().slice(0, 10);
  const lines = md.split('\n'), heads = lines.flatMap((l, i) => (/^### /.test(l) ? [i] : []));
  let last: string | null = null;
  const rows: { at: number; date: string; text: string }[] = [];
  heads.forEach((at, k) => {
    const h = lines[at].slice(4), body = lines.slice(at + 1, heads[k + 1] ?? lines.length);
    last = newest(h, upTo) ?? newest(body.join('\n').slice(0, 3000), upTo) ?? last;   // an undated entry stands with the one above it
    const own = last && last >= from ? last : null;
    if (own) rows.push({ at: at + 1, date: own, text: tidy(h, 190) });
    const id = /^[A-Z][A-Z0-9]*-[A-Z0-9-]+/.exec(h.replace(/[*`]/g, ''))?.[0] ?? '';
    body.forEach((l, n) => {
      const lead = /^- \*\*(.+?)\*\*/.exec(l)?.[1], d = lead && newest(lead, upTo);
      // In a security entry only the late-board notes are listed; they are filed there by accident of place.
      if (!d || d < from || (own && d <= own) || (id.startsWith('SEC-') && !/^LATE BOARDS/.test(lead!))) return;
      rows.push({ at: at + n + 2, date: d, text: id.startsWith('SEC-') ? tidy(lead!, 150) : `(in ${id || 'an older entry'}) ${tidy(lead!, 150)}` });
    });
  });
  rows.sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? 1 : -1));
  return rows.map(r => `- ${r.date} · line ${r.at} · ${r.text}`).join('\n');
}

export function changelog(txt: string): string {
  const at = [...txt.matchAll(/^v\d+\.\d+ \(/gm)].map(m => m.index!);
  return `\`\`\`text\n${txt.slice(at[0], at[VERSIONS] ?? undefined).trimEnd()}\n\`\`\``;
}

const fill = (s: string, name: string, body: string): string => {
  const a = `<!-- AUTO ${name} -->`, b = `<!-- /AUTO ${name} -->`, i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error(`${FILE}: marks for ${name} are missing`);
  return `${s.slice(0, i + a.length)}\n${body}\n${s.slice(j)}`;
};

function main(): void {
  const old = fs.readFileSync(FILE, 'utf8');
  const upTo = check ? /^Audit list up to (\S+)\.$/m.exec(old)?.[1] ?? today : today;
  let next = old.replace(/^Audit list up to .*$/m, `Audit list up to ${upTo}.`);
  next = fill(next, 'audit', auditList(staged('MASTER_AUDIT.md'), upTo));
  next = fill(next, 'reel', changelog(staged(HANDOFF)));
  const bad: string[] = [], size = Buffer.byteLength(next);
  if (size >= MAX) bad.push(`${size} bytes; the limit is ${MAX}`);
  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(next)) bad.push('it holds an email address');
  if (/eyJ[\w-]{10}|sb_(secret|publishable)_|postgres(ql)?:\/\/|AKIA[A-Z0-9]{8}/.test(next)) bad.push('it holds a key or connection string');
  if (check && next !== old) bad.push('it is out of date: run npm run digest');
  if (bad.length) { console.error(`✗ ${FILE}: ${bad.join('; ')}`); process.exit(1); }
  if (!check) fs.writeFileSync(FILE, next);
  console.log(`${FILE} OK — ${size} bytes, audit list up to ${upTo}`);
}
if (/ledger-digest\.ts$/.test(process.argv[1] ?? '')) main();
