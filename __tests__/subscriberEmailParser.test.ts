import { parseSubscriberEmailExport } from '@/lib/subscriberEmailParser';
import { planNameLinks } from '@/lib/subscriberNameLink';

// Synthetic rows only — never a real member.
const OFFICIAL = [
  'Email address,First subscribed,Subscriber name',
  'alpha@example.com,2026-11-21,Alpha One',
  'Bravo.Two@example.com,2026-10-04,Bravo Two-Three',
  'charlie@example.com,2026-08-07,C. D. Charlie Jr.',
  'delta@example.com,2026-05-01,"Delta, Four"',
].join('\n');

describe('official subscriber export (email, first subscribed, name)', () => {
  const r = parseSubscriberEmailExport(OFFICIAL);
  it('parses every row with email, ISO date and name', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.format).toBe('email');
    expect(r.subscribers).toEqual([
      { email: 'alpha@example.com', date_subscribed: '2026-11-21', facebook_name: 'Alpha One' },
      { email: 'bravo.two@example.com', date_subscribed: '2026-10-04', facebook_name: 'Bravo Two-Three' },
      { email: 'charlie@example.com', date_subscribed: '2026-08-07', facebook_name: 'C. D. Charlie Jr.' },
      { email: 'delta@example.com', date_subscribed: '2026-05-01', facebook_name: 'Delta, Four' },
    ]);
  });
  it('accepts the same columns tab-separated and in another order', () => {
    const t = parseSubscriberEmailExport('Echo Five\t2026-09-12\techo@example.com');
    expect(t.subscribers).toEqual([{ email: 'echo@example.com', date_subscribed: '2026-09-12', facebook_name: 'Echo Five' }]);
  });
  it('flags a repeated email once', () => {
    const d = parseSubscriberEmailExport(OFFICIAL + '\nalpha@example.com,2026-11-22,Alpha Again');
    expect(d.subscribers).toHaveLength(4);
    expect(d.warnings).toHaveLength(1);
  });
  it('rows that carry an email are not sent through name linking', () => {
    expect(planNameLinks(r.subscribers, [], e => e).rows).toEqual([]);
  });
});

describe('older layouts still parse', () => {
  it('email + M/D/YYYY', () => {
    expect(parseSubscriberEmailExport('alpha@example.com\t9/2/2026').subscribers)
      .toEqual([{ email: 'alpha@example.com', date_subscribed: '2026-09-02' }]);
  });
  it('email,ISO date CSV', () => {
    expect(parseSubscriberEmailExport('alpha@example.com,2026-09-02').subscribers)
      .toEqual([{ email: 'alpha@example.com', date_subscribed: '2026-09-02' }]);
  });
  it('vertical name + Mon D, YYYY pairs', () => {
    const v = parseSubscriberEmailExport('Alpha One\nSep 12, 2026\n\nBravo Two\nSep 11, 2026');
    expect(v.format).toBe('name');
    expect(v.subscribers).toEqual([
      { facebook_name: 'Alpha One', date_subscribed: '2026-09-12' },
      { facebook_name: 'Bravo Two', date_subscribed: '2026-09-11' },
    ]);
  });
  it('name, Mon D, YYYY on one line stays a name row', () => {
    expect(parseSubscriberEmailExport('Alpha One, Sep 12, 2026').subscribers)
      .toEqual([{ facebook_name: 'Alpha One', date_subscribed: '2026-09-12' }]);
  });
});
