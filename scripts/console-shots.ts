/** OPS-13 — pictures of the SAMPLE console build. Usage: tsx scripts/console-shots.ts <out-dir>. Serves console/dist from memory; no network. WK=1 runs Safari's engine. */
import { chromium, webkit } from 'playwright';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { JOIN_HOST } from '../constants/searchSite';

const out = process.argv[2]; if (!out) { console.error('usage: console-shots.ts <out-dir>'); process.exit(1); }
const dist = join(__dirname, '..', 'console', 'dist');
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  mkdirSync(out, { recursive: true });
  const b = await (process.env.WK ? webkit : chromium).launch();
  const report: Record<string, unknown>[] = [];
  for (const [w, hgt] of [[1280, 900], [820, 1180], [390, 844]] as const) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: w === 390 ? 2 : 1 });
    await ctx.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
    const page = await ctx.newPage();
    const errors: string[] = []; const outside: string[] = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.host !== 'console.test') { outside.push(u.host); return r.abort(); }
      const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
      try { return r.fulfill({ body: readFileSync(join(dist, f)), contentType: types[f.split('.').pop()!] ?? 'text/plain', headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'" } }); } catch { return r.fulfill({ status: 404, body: '' }); }
    });
    const shot = async (name: string) => {
      const file = join(out, `${name}__${w}.png`); await page.screenshot({ path: file, fullPage: true }).catch(() => page.screenshot({ path: file }));   // Safari's engine refuses a picture taller than 32767 px: take the window
      const m = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll('button,input,select')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).length,
        // CONSOLE-3 B: an iPhone zooms the page when a focused field's text is under 16 px. Every field on the screen is measured.
        fields: document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea').length,
        tiny: [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length,
        scale: window.visualViewport ? window.visualViewport.scale : 1 }));
      report.push({ name, w, ...m });
    };
    // CONSOLE-3: a tab of 12/17 is now a section inside one of five places: tap the place, then the section.
    const HOME: Record<string, [string, string]> = { TODAY: ['Today', ''], REQUESTS: ['Members', 'Requests'], PRO: ['Members', 'Pro'], MEMBERS: ['Members', 'Members'], ROSTER: ['Members', 'Roster'], IMPORT: ['Results', 'Import'], 'HOW TO PLAY': ['Results', 'How to play'], LIST: ['Growth', 'Email list'], SWITCHES: ['Settings', 'Switches'], PAYMENTS: ['Settings', 'Payments'], LOG: ['Settings', 'Log'] };
    const openTab = async (old: string) => { const [place, section] = HOME[old]; await page.getByRole('navigation').getByRole('button', { name: place }).click(); if (section) await page.getByRole('tab', { name: new RegExp('^' + section) }).click(); };
    await page.goto('http://console.test/');
    // OPS-15 B: TODAY opens first
    await page.getByText('Last 14 days, by day of sign-up').waitFor(); await shot('00_today');
    await page.getByRole('button', { name: 'Send a new link' }).first().click(); await page.getByRole('button', { name: 'Send it' }).click(); await page.getByText(/^Sent to sample\.typo/).waitFor(); await shot('00s_today_link_sent');
    // CONSOLE-2 part B: REQUESTS. A filter, done and undo, a reply opened, and a message's way to its member.
    await openTab('REQUESTS'); await page.getByText('3 waiting').waitFor(); await page.locator('summary').first().click(); await shot('00r_requests');
    await page.getByRole('button', { name: 'Done', exact: true }).first().click(); await page.getByText('2 waiting').waitFor(); await page.getByRole('button', { name: 'Undo' }).first().click(); await page.getByText('3 waiting').waitFor();
    await page.locator('main').getByRole('button', { name: 'Results', exact: true }).click(); await page.getByText('Ohio evening is missing.').waitFor(); await shot('00r2_requests_filter');
    await openTab('TODAY'); await page.getByText('Last five faults').waitFor();
    await page.getByRole('button', { name: 'Refresh' }).click(); await page.getByText('Last five faults').waitFor();
    // OPS-15 D1: IMPORT preview over an invented paste (one repeat, one Maryland row, one dropped line, one other draw).
    await openTab('IMPORT'); await page.getByText('Preview only. No result is written.', { exact: false }).waitFor();
    const d = await page.getByLabel('Draw date').first().inputValue();
    const us = new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    await page.getByLabel('Paste the results').fill(['Florida', `Pick 3 Midday\t${us}\t1-2-3`, `Pick 3 Evening\t${us}\t6-5-6`, 'Georgia', `Cash 3 Midday\t${us}\t4-5-6`,
      'Texas', `Pick 3 Morning\t${us}\t1-1-2`, `Pick 3 Day\t${us}\t6-3-2`, 'Maryland', `Pick 3 Midday\t${us}\t1-1-1`, 'Florida', 'Pick 3 Midday\tnot a date\t9-9-9'].join('\n'));
    await page.getByRole('button', { name: 'Preview' }).click(); await page.getByText('Rows per state').waitFor(); await shot('00a_import_preview');
    // OPS-15 D3: look up one state's result; the switch is off, so the screen says so and offers no write.
    await page.getByLabel('State code (FL, TX, ME,NH,VT)').fill('FL'); await page.getByRole('button', { name: 'Look up' }).click();
    await page.getByRole('button', { name: /Pick 3 · 123/ }).click(); await page.getByText(/^Writing is off/).last().waitFor(); await shot('00a2_import_correct_off');
    // OPS-15 C: SWITCHES. A refused turn-on, then a turn-on that passes (join link, sample), then off again.
    await openTab('SWITCHES'); await page.getByText('Launch check').first().waitFor(); await shot('00b_switches');
    await page.getByRole('button', { name: 'Turn on' }).first().click(); await page.getByLabel(/^Reason for/).fill('launch day'); await page.getByLabel('A new 6-digit authenticator code').fill('123456'); await page.getByRole('button', { name: 'Confirm' }).click(); await page.getByText('Type TURN ON to confirm. Nothing was changed.').waitFor(); await shot('00b2_switch_typed'); await page.getByLabel('Type TURN ON to confirm').fill('turn on'); await page.getByLabel('A new 6-digit authenticator code').fill('123456'); await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByText('The switch stays off: its launch check did not pass.').waitFor(); await shot('00c_switch_refused');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Turn on' }).nth(1).click(); await page.getByLabel(/^Reason for/).fill('join page is up'); await page.getByLabel('Type TURN ON to confirm').fill('TURN ON'); await page.getByLabel('A new 6-digit authenticator code').fill('123456'); await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByText(/^Last changed/).first().waitFor(); await shot('00d_switch_on');
    // CONSOLE-2 part B: the Pro week opened (sample), with its closing time and the two publishes owed after it.
    await page.getByRole('button', { name: /^Open the offer/ }).click(); await page.getByLabel(/^Reason for/).fill('launch'); await page.getByLabel('Type OPEN to confirm').fill('open'); await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByText('After it closes, two publishes are owed:').waitFor(); await shot('00e_pro_week_open');
    await openTab('PRO');
    await page.getByText('Claims queue').waitFor();
    await shot('01_pro');
    await page.getByRole('button', { name: 'Reject' }).first().click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await shot('02_reject_needs_reason');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Approve' }).first().click();
    await shot('02b_approve_prefilled');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByText('Claims queue').waitFor();
    await page.getByLabel('Email or 8-character account id').last().fill('member4@example.com');
    await page.locator('main').getByRole('button', { name: 'Find', exact: true }).click();
    await page.getByText('Free now').or(page.getByText('Pro now').last()).first().waitFor();
    await shot('03_after_approve_and_history');
    const tab = async (name: string, wait: string) => { await openTab(name); await page.getByText(wait, { exact: true }).first().waitFor(); };
    await tab('MEMBERS', 'Last sign-in'); await shot('04_members');
    // CONSOLE-2 part A: filters, search, one member's page, its actions, the two-step delete, the clean-up.
    // MEMBERS-VIEW-1: the filters are the numbers at the top; each heads its own list.
    const filter = async (words: string, head: string) => { await page.locator('.who-now button', { hasText: words }).first().click(); await page.locator('#who-list', { hasText: head }).waitFor(); };
    await filter('asked for a link, never signed in', 'Asked for a link, never signed in'); await shot('04b_members_never');
    await filter('Members', 'All members'); await page.getByLabel('Part of an email, or the 8-character account id').fill('member4@'); await page.getByRole('button', { name: 'Search' }).click();
    await page.getByText('1 found').waitFor(); await shot('04c_members_search');
    await page.getByRole('button', { name: 'member4@example.com' }).first().click(); await page.getByText('Stored for this account').waitFor(); await shot('04e_member_page');
    const act = async (n: string, file: string) => { await page.locator('.acts, .zone').getByRole('button', { name: n }).click(); await page.locator('form.act').waitFor(); await shot(file); await page.getByRole('button', { name: 'Cancel' }).click(); };
    await act('Change email', '04f_change_email'); await act('Give Pro', '04g_give_pro'); await act('Block sign-in', '04h_block');
    await page.locator('.zone').getByRole('button', { name: 'Delete this member' }).click(); await shot('04i_delete_confirm');
    await page.getByLabel("Type the member's email to confirm").fill('member4@example.com'); await page.getByLabel(/^Reason/).fill('asked by message'); await page.getByLabel('A new 6-digit authenticator code').fill('123456');
    await page.getByRole('button', { name: 'Delete for good' }).click(); await page.getByText(/^Deleted\. Removed:/).waitFor(); await shot('04j_member_deleted');
    await page.getByLabel('Part of an email, or the 8-character account id').fill(''); await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('button', { name: /^Delete accounts that never signed in/ }).click(); await page.getByText(/^Accounts this would delete now/).waitFor(); await shot('04k_clean_up');
    await page.getByRole('button', { name: 'Cancel' }).click();
    // the shortcut beside a "Delete my account" message
    await openTab('REQUESTS'); await page.getByRole('button', { name: 'Delete this member' }).first().click(); await page.getByLabel("Type the member's email to confirm").waitFor(); await shot('04l_from_message');
    await openTab('LIST'); await page.getByLabel('Email address', { exact: true }).fill('someone@example.com'); await page.locator('main').getByRole('button', { name: 'Find', exact: true }).click();
    await page.getByRole('button', { name: 'Mark unsubscribed' }).click(); await page.getByRole('button', { name: 'Mark unsubscribed' }).scrollIntoViewIfNeeded(); await shot('04g_list_address');
    await tab('ROSTER', 'Pro roster'); await shot('05_roster');
    await tab('LIST', 'Daily email list'); await shot('06_list');
    await tab('LOG', 'Every operator action'); await page.getByRole('button', { name: 'Older' }).click(); await page.getByRole('button', { name: 'Older' }).waitFor({ state: 'detached' }); await shot('07_log_all');
    await tab('PAYMENTS', 'Pass catalog'); await page.getByRole('button', { name: 'Mark paid' }).first().click(); await shot('08_payments_reason');
    await page.getByLabel(/^Reason for/).fill('late but whole'); await page.getByRole('button', { name: 'Confirm' }).click(); await page.getByText('Reason for').waitFor({ state: 'detached' });
    await shot('09_payments_after');
    // LAUNCH-1 7b: the one Where to play link. Off as the migration leaves it; then a sample link entered, paid box ticked, saved with a reason.
    await tab('HOW TO PLAY', 'Where to play link'); await shot('10_howto_off');
    await page.getByLabel('Link (https only)').fill(`https://${JOIN_HOST}/`); await page.getByText('A link to our own site or app is refused.').waitFor(); await shot('11_howto_own_domain_refused');
    await page.getByLabel('Link (https only)').fill('https://play.example.com/'); await page.getByLabel('On', { exact: true }).check(); await page.getByLabel('Paid or affiliate link').check();
    await page.getByRole('button', { name: 'Save' }).click(); await page.getByRole('button', { name: 'Confirm' }).click(); await page.getByText(/^Last changed/).waitFor();
    await shot('12_howto_on_paid');
    report.push({ w, errors, outside });
    await ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(report));
})();
