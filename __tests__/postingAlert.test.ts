import {
  ALERT_MINUTES_ET, PRO_CUTOFF_MINUTES_ET, alertKind, buildReminderIcs, etDay, etMinutes, etWallTime, evaluatePosting, nextAlertInstants,
} from '@/lib/postingAlert';

describe('ET clock helpers', () => {
  it('reads minutes and day in New York, winter and summer', () => {
    expect(etMinutes(new Date('2026-12-13T14:15:00Z'))).toBe(9 * 60 + 15); // EST = UTC-5
    expect(etMinutes(new Date('2026-07-01T13:15:00Z'))).toBe(9 * 60 + 15); // EDT = UTC-4
    expect(etDay('2026-12-13T03:30:00Z')).toBe('2026-12-12'); // 10:30 PM ET the day before
    expect(etDay('2026-12-13T05:00:00Z')).toBe('2026-12-13');
  });
  it('etWallTime lands on 10:00 ET on both sides of each DST change', () => {
    for (const day of ['2026-12-13', '2026-07-01', '2026-03-07', '2026-03-08', '2026-03-09', '2026-10-31', '2026-11-01', '2026-11-02']) {
      const at = etWallTime(day, ALERT_MINUTES_ET);
      expect(etDay(at)).toBe(day);
      expect(etMinutes(at)).toBe(ALERT_MINUTES_ET);
    }
    expect(etWallTime('2026-12-13', ALERT_MINUTES_ET).toISOString()).toBe('2026-12-13T15:00:00.000Z');
    expect(etWallTime('2026-07-01', ALERT_MINUTES_ET).toISOString()).toBe('2026-07-01T14:00:00.000Z');
  });
});

describe('evaluatePosting', () => {
  const today = '2026-12-13';
  it('nothing logged → nothing handed off', () => {
    expect(evaluatePosting([], [], today)).toEqual({ any: false, pro: false });
  });
  it('yesterday evening ET does not count for today', () => {
    expect(evaluatePosting([{ kind: 'evening_pro', posted_at: '2026-12-13T02:00:00Z' }], [], today)).toEqual({ any: false, pro: false });
  });
  it('a free reel today is a hand-off but not a Pro one', () => {
    expect(evaluatePosting([{ kind: 'allday_free', posted_at: '2026-12-13T13:40:00Z' }], [], today)).toEqual({ any: true, pro: false });
  });
  it('a Pro reel, a tier-4 post, or a pro destination each count for Pro', () => {
    expect(evaluatePosting([{ kind: 'allday_pro', posted_at: '2026-12-13T13:40:00Z' }], [], today).pro).toBe(true);
    expect(evaluatePosting([], [{ tier: 4, destination: null, created_at: '2026-12-13T13:40:00Z' }], today).pro).toBe(true);
    expect(evaluatePosting([], [{ tier: 2, destination: 'Pro group', created_at: '2026-12-13T13:40:00Z' }], today)).toEqual({ any: true, pro: true });
  });
  it('a reel that is built but not posted is not a hand-off', () => {
    expect(evaluatePosting([{ kind: 'allday_pro', posted_at: null }], [], today).any).toBe(false);
  });
});

describe('alertKind', () => {
  const none = { any: false, pro: false }, free = { any: true, pro: false }, both = { any: true, pro: true };
  it('is silent before 10:00 ET', () => {
    expect(alertKind(ALERT_MINUTES_ET - 1, none)).toBe('none');
  });
  it('fires the zero-day alarm from 10:00 when nothing is out', () => {
    expect(alertKind(ALERT_MINUTES_ET, none)).toBe('nothing');
    expect(alertKind(17 * 60, none)).toBe('nothing');
  });
  it('shows the Pro reminder from 10:00 when only free is out', () => {
    expect(alertKind(PRO_CUTOFF_MINUTES_ET - 1, free)).toBe('none');
    expect(alertKind(PRO_CUTOFF_MINUTES_ET, free)).toBe('pro');
  });
  it('operator 12/17: both alerts start at 10:00 AM, nothing before', () => {
    expect([ALERT_MINUTES_ET, PRO_CUTOFF_MINUTES_ET]).toEqual([600, 600]);
    for (const m of [9 * 60 + 15, 9 * 60 + 30, 599]) for (const x of [none, free]) expect(alertKind(m, x)).toBe('none');
  });
  it('is silent once Pro is out', () => {
    expect(alertKind(12 * 60, both)).toBe('none');
  });
});

describe('nextAlertInstants', () => {
  it('starts today when it is before 10:00 ET, tomorrow after', () => {
    const before = nextAlertInstants(new Date('2026-12-13T13:00:00Z'), 3);
    expect(before.map(d => d.toISOString())).toEqual(['2026-12-13T15:00:00.000Z', '2026-12-14T15:00:00.000Z', '2026-12-15T15:00:00.000Z']);
    const after = nextAlertInstants(new Date('2026-12-13T15:30:00Z'), 2);
    expect(after.map(d => d.toISOString())).toEqual(['2026-12-14T15:00:00.000Z', '2026-12-15T15:00:00.000Z']);
  });
  it('drops today once a hand-off is logged', () => {
    const r = nextAlertInstants(new Date('2026-12-13T13:00:00Z'), 2, true);
    expect(r.map(d => d.toISOString())).toEqual(['2026-12-14T15:00:00.000Z', '2026-12-15T15:00:00.000Z']);
  });
  it('stays at 10:00 ET across the spring clock change', () => {
    const r = nextAlertInstants(new Date('2026-03-07T12:00:00Z'), 3);
    expect(r.map(d => etMinutes(d))).toEqual([ALERT_MINUTES_ET, ALERT_MINUTES_ET, ALERT_MINUTES_ET]);
    expect(r.map(d => d.toISOString())).toEqual(['2026-03-07T15:00:00.000Z', '2026-03-08T14:00:00.000Z', '2026-03-09T14:00:00.000Z']);
  });
});

describe('calendar file', () => {
  const ics = buildReminderIcs('2026-12-13');
  it('is a daily 10:00 New York event with an alarm', () => {
    expect(ics).toContain('DTSTART;TZID=America/New_York:20261213T100000');
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:PT0M');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  });
  it('carries no banned public word (it shows on the phone lock screen)', () => {
    expect(ics).not.toMatch(/lottery|lotto|pick 3|winning|jackpot/i);
  });
});
