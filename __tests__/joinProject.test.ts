/** MKT-110 Part B, project files (Ledger 2026-12-15 8:57 PM, Q6): the upload job and its settings sheet. */
import fs from 'fs';
import path from 'path';
import { JOIN_LINK_LIVE } from '../constants/searchSite';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const job = read('.github/workflows/join-deploy.yml');
const sheet = read('docs/mkt110_join_project.md');

it('started by hand only, never on a timer, never indexable', () => {
  const yaml = job.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  expect(yaml).toContain('workflow_dispatch:');
  expect(yaml).not.toMatch(/schedule:|cron|push:|pull_request|--index/);
  expect(yaml).toContain('X-Robots-Tag: noindex');
});
it('uploads from inside join/, where the form functions are, and the tests and build come first', () => {
  const up = job.indexOf('- name: Upload to Cloudflare Pages');
  expect(job.slice(up, up + 80)).toContain('working-directory: join');
  expect(job.indexOf('npx jest')).toBeLessThan(job.indexOf('join:build')); expect(job.indexOf('npm run -s join:build')).toBeLessThan(up);
  for (const t of job.match(/__tests__\/\w+\.test\.ts/g)!) expect(`${t} ${fs.existsSync(path.join(__dirname, '..', t))}`).toBe(`${t} true`);
  expect(fs.readdirSync(path.join(__dirname, '../join/functions')).sort()).toEqual(['board.ts', 'lead.ts', 'login-link.ts']);
});
it('the sheet names every setting the form functions and the build read, and no others', () => {
  const need = new Set<string>();
  for (const f of ['join/functions/lead.ts', 'join/functions/login-link.ts']) for (const m of /interface Env \{([^}]*)\}/.exec(read(f))![1].matchAll(/(\w+)\?:/g)) need.add(m[1]);
  for (const m of read('join/config.ts').matchAll(/process\.env\.(\w+)/g)) need.add(m[1]);
  for (const n of need) expect(`${n} ${sheet.includes('`' + n + '`')}`).toBe(`${n} true`);
  expect(sheet).not.toMatch(/https?:\/\/|eyJ|0x4/);          // names only: no address, no key
});
it('the valve is as the operator set it (PW8 2026-12-17: on)', () => { expect(JOIN_LINK_LIVE).toBe(true); });
