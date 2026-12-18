// MKT-110 Part C1 (Ledger 2026-12-15) — unsubscribe and delete-my-address. Files and tests only: nothing is deployed.
import { readFileSync } from 'fs';
import { join } from 'path';
import { leadAction, leadLink, leadToken, listUnsubscribeHeaders, readLeadToken, unsubPage, MIN_SECRET, UNSUB_COPY } from '../supabase/functions/_shared/leadLink';
import { renderLeadEmail } from '../lib/leadEmail';
import { SEARCH_SITE_HOST } from '../constants/searchSite';

const root = join(__dirname, '..');
const SECRET = 's'.repeat(MIN_SECRET);
const fn = readFileSync(join(root, 'supabase/functions/lead-unsubscribe/index.ts'), 'utf8');
const code = fn.replace(/^\s*\/\/.*$/gm, '');
const sql = readFileSync(join(root, 'supabase/migrations/2026_12_15_mkt110_c1_lead_unsubscribe.sql'), 'utf8');

describe('the signed per-address link', () => {
  it('names a row, verifies only with the right secret, and no changed token passes', async () => {
    const t = await leadToken(1234, SECRET);
    expect(t).toMatch(/^ya\.[A-Za-z0-9_-]{43}$/);
    expect(await readLeadToken(t, SECRET)).toBe(1234);
    expect(await readLeadToken(t, 'x'.repeat(MIN_SECRET))).toBeNull();
    const other = await leadToken(1235, SECRET);
    expect(await readLeadToken(`${other.split('.')[0]}.${t.split('.')[1]}`, SECRET)).toBeNull(); // another row's id with this row's signature
    expect(await readLeadToken(t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A'), SECRET)).toBeNull();
    for (const bad of [null, undefined, '', 'ya', 'ya.', '.abc', '0ya.' + t.split('.')[1], 'YA.' + t.split('.')[1], t + '=', 'x'.repeat(200)]) expect(await readLeadToken(bad, SECRET)).toBeNull();
  });
  it('refuses to sign without a real secret or a real row', async () => {
    await expect(leadToken(1, 'short')).rejects.toThrow(/secret/);
    await expect(leadToken(0, SECRET)).rejects.toThrow(/row/);
    await expect(leadToken(1.5, SECRET)).rejects.toThrow(/row/);
    expect(await readLeadToken(await leadToken(7, SECRET), 'short')).toBeNull();
  });
  it('holds no address, and the welcome email accepts it', async () => {
    const link = leadLink('https://example.supabase.co/functions/v1/lead-unsubscribe/', await leadToken(42, SECRET));
    expect(link).toMatch(/^https:\/\/example\.supabase\.co\/functions\/v1\/lead-unsubscribe\?t=16\.[A-Za-z0-9_-]{43}$/);
    expect(link).not.toMatch(/@|%40|email=/i);
    const mail = renderLeadEmail({
      date: '2026-12-15', today: '2026-12-15', numbers: ['681', '094', '640', '034', '843', '854'], webAppUrl: `https://${SEARCH_SITE_HOST}/sign-in`,
      freeGroupUrl: 'https://www.facebook.com/groups/3851453614997541', gradedUrl: 'https://site.example/today/', unsubscribeUrl: link, postalAddress: '100 Sample Street, Sample City, ST 00000',
    });
    expect(mail.html).toContain(`${link.replace(/&/g, '&amp;')}&amp;src=email"`);
  });
  it('gives mail apps their own one-click button', () => {
    expect(listUnsubscribeHeaders('https://x.example/u?t=abc')).toEqual({ 'List-Unsubscribe': '<https://x.example/u?t=abc>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
  });
});

describe('what a POST asks for', () => {
  it("a mail app's one-click POST unsubscribes; only the page's second button deletes", () => {
    expect(leadAction(new URLSearchParams('List-Unsubscribe=One-Click'))).toBe('unsubscribe');
    expect(leadAction(new URLSearchParams(''))).toBe('unsubscribe');
    expect(leadAction(new URLSearchParams('action=unsubscribe'))).toBe('unsubscribe');
    expect(leadAction(new URLSearchParams('action=anything'))).toBe('unsubscribe');
    expect(leadAction(new URLSearchParams('action=delete'))).toBe('delete');
  });
});

describe('the page', () => {
  it('asks with two buttons that POST back to the same link, and loads nothing from anywhere', () => {
    const p = unsubPage('ask', 'ya.sig');
    expect((p.match(/<form method="post" action="\?t=ya\.sig">/g) ?? []).length).toBe(2);
    expect(p).toContain('name="action" value="unsubscribe"'); expect(p).toContain('name="action" value="delete"');
    expect(p).toContain(UNSUB_COPY.unsubscribe); expect(p).toContain(UNSUB_COPY.remove);
    for (const k of ['ask', 'unsubscribed', 'deleted', 'bad', 'failed'] as const) {
      const x = unsubPage(k, 'ya.sig');
      expect(x).not.toMatch(/<script|<img|<link|<iframe|https?:\/\/|href=/i);
      expect(x).toContain('noindex,nofollow');
    }
    expect(unsubPage('unsubscribed', 'ya.sig')).toContain('value="delete"'); // delete is still offered after unsubscribing
    expect(unsubPage('deleted', 'ya.sig')).not.toContain('<form');
    expect(unsubPage('ask', '"><b>')).not.toContain('"><b>');
  });
  it('its words name no site, app, price or outcome', () => {
    expect(Object.values(UNSUB_COPY).join(' ')).not.toMatch(/hitmasterzk|\.com|pro\b|\$|lottery|pick|win|bet|luck|prediction/i);
  });
});

describe('the function file', () => {
  it('a GET changes no setting: unsubscribe, delete and a settings change are reached only after the method is known to be POST', () => {
    const get = code.indexOf("if (req.method === 'GET') return page(200, unsubPage('ask'");
    expect(get).toBeGreaterThan(0);
    expect(code.indexOf("rpc(action === 'delete' ? 'web_lead_delete' : 'web_lead_unsubscribe'")).toBeGreaterThan(get);
    // MAIL-2, the settings page: its GET reads the setting and returns; the change sits after it.
    const settings = code.slice(code.indexOf('if (settings) {'));
    expect(settings.indexOf("rpc('web_lead_cadence'")).toBeGreaterThan(settings.indexOf("return page(200, settingsPage('ask', token ?? '', s));"));
    // The one thing a GET may write is the day of a click (MAIL-2). One fetch in the file: the database call.
    expect((code.match(/fetch\(/g) ?? []).length).toBe(1);
    expect([...code.matchAll(/rpc\('([a-z_]+)'/g)].map(m => m[1]).sort()).toEqual(['roster_mail_address', 'roster_mail_stop', 'web_lead_cadence', 'web_lead_clicked', 'web_lead_setting']);
    // ROSTER-MAIL-1: its GETs return before its one change, and the address is answered to a POST from the app only.
    const roster = code.slice(code.indexOf("if (token?.startsWith('R.')) {"), code.indexOf('const id = await readLeadToken'));
    expect(roster.indexOf("rpc('roster_mail_stop'")).toBeGreaterThan(roster.indexOf("if (req.method === 'GET') return page(200, rosterPage('ask', token));"));
    expect(roster.indexOf("rpc('roster_mail_address'")).toBeGreaterThan(roster.indexOf("if (req.method !== 'POST' || !APP_ORIGINS.includes(origin) || sendId === null) return said(400, null);"));
  });
  it('checks the signed link before the database is touched, and refuses every call without the secret', () => {
    expect(code).toMatch(/LINK_SECRET\.length < MIN_SECRET\) return page\(503/);
    const list = code.slice(code.indexOf('const id = await readLeadToken'));
    expect(list.indexOf('await rpc(')).toBeGreaterThan(0);   // the list links: after the check
    expect(code.indexOf('readRosterToken(token, LINK_SECRET)')).toBeLessThan(code.indexOf('await rpc('));   // ROSTER-MAIL-1's: the same
    expect(code).toContain("if (id === null) return page(400, unsubPage('bad'));");
    // A test email's token names no row: its branch ends before any database call.
    const test = code.slice(code.indexOf('if (token === TEST_TOKEN) {'), code.indexOf("if (token?.startsWith('R.')) {"));
    expect(test).not.toMatch(/rpc\(/); expect(test).toMatch(/settingsPage\('test'\)/);
  });
  it('writes only through its database functions, reads no table, never sends', () => {
    expect(code).toMatch(/rpc\(action === 'delete' \? 'web_lead_delete' : 'web_lead_unsubscribe', \{ p_id: id \}\)/);
    expect(code).not.toMatch(/rest\/v1\/web_leads|select=|\.email|amazonaws|smtp|sendEmail/i);
    expect((code.match(/console\.(log|error)\(([^)]*)\)/g) ?? []).join(' ')).not.toMatch(/\bid\b|token|email/);
  });
  it('is listed for deploy with no JWT (it is opened from an email)', () => {
    expect(readFileSync(join(root, 'supabase/config.toml'), 'utf8')).toMatch(/\[functions\.lead-unsubscribe\]\nverify_jwt = false/);
  });
});

describe('the migration draft', () => {
  const body = sql.replace(/^\s*--.*$/gm, '');
  it('is marked applied, adds two functions and touches nothing else', () => {
    expect(sql).toContain('STATUS: APPLIED 2026-12-15');
    expect((body.match(/create or replace function/g) ?? []).length).toBe(2);
    expect(body).not.toMatch(/create table|alter table|drop |create policy|grant .* on (public\.)?web_lead(s|_attempts)\b/i);
  });
  it('one row at a time, by id, for the service role only', () => {
    expect(body).toContain('update web_leads set unsubscribed_at = coalesce(unsubscribed_at, now()) where id = p_id;');
    expect(body).toContain('delete from web_leads where id = p_id;');
    for (const f of ['web_lead_unsubscribe', 'web_lead_delete']) {
      expect(body).toContain(`revoke all on function public.${f}(bigint) from public, anon, authenticated;`);
      expect(body).toContain(`grant execute on function public.${f}(bigint) to service_role;`);
    }
  });
});
