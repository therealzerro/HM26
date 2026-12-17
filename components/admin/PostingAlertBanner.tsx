/**
 * PostingAlertBanner — MKT-96 (Ledger ruling R10), built on MKT-86 E2.
 *
 * Two alerts, one banner:
 *   10:00 AM ET, NOTHING handed off today  → the zero-day alarm.
 *   10:00 AM ET, something out but no Pro  → the MKT-86 E2 Pro reminder.
 *
 * Shown above every Admin view AND on the Home tab for the admin role, so it is
 * seen without opening Admin first. While it is mounted it also keeps the
 * device reminder in step (lib/postingReminder): today's 10:00 notification is
 * dropped as soon as a hand-off is logged.
 *
 * A REMINDER IN THE APP, nothing more: no scheduling of posts, no auto-post.
 * A failed read (a table that is not anon-readable) counts as "no evidence",
 * never as an error. "Dismiss for today" is remembered per device.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { useTheme } from '@/lib/theme';
import { fetchFromSupabase } from '@/lib/supabase';
import { storage } from '@/lib/storage';
import { getTodayET } from '@/lib/dateUtils';
import { alertAsync } from '@/lib/confirm';
import { alertKind, etMinutes, evaluatePosting, type AlertKind, type PostingToday, type ReelPostRow, type SocialPostRow } from '@/lib/postingAlert';
import { disableReminder, downloadReminderCalendar, enableReminder, fireWebReminder, isReminderEnabled, reminderSupport, syncReminder } from '@/lib/postingReminder';
import { fbPublish } from '@/lib/social/fbPublishClient';
import { Card } from './AdminShared';

const DISMISS_KEY = 'posting_alert_dismissed_v1'; // value: `${day}:${kind}`
const WEB_FIRED_KEY = 'posting_alert_web_fired_day';
const POLL_MS = 5 * 60 * 1000;

async function postingToday(today: string): Promise<PostingToday> {
  let reels: ReelPostRow[] = [];
  let posts: SocialPostRow[] = [];
  // posted_at / created_at are UTC in the row; ask from midnight ET (winter offset,
  // an hour of slack in summer) and settle the ET day client-side.
  try {
    const rows = await fetchFromSupabase<ReelPostRow[]>({
      path: `/rest/v1/marketing_reels?select=kind,posted_at&posted_at=not.is.null&posted_at=gte.${today}T00:00:00-05:00&order=posted_at.desc&limit=50`,
      method: 'GET',
    });
    if (Array.isArray(rows)) reels = rows;
  } catch { /* no evidence */ }
  try {
    const rows = await fetchFromSupabase<SocialPostRow[]>({
      path: `/rest/v1/social_posts?select=tier,destination,created_at&created_at=gte.${today}T00:00:00-05:00&order=created_at.desc&limit=100`,
      method: 'GET',
    });
    if (Array.isArray(rows)) posts = rows;
  } catch {
    // social_posts is not anon-readable in production; read the publish log
    // through the admin-key gateway instead (brief shares are logged only there).
    try {
      const res = await fbPublish.listPosts(100);
      posts = (res.posts ?? []).map(p => ({ tier: p.tier ?? null, destination: p.destination ?? p.target_name ?? null, created_at: p.created_at }));
    } catch { /* no evidence */ }
  }
  return evaluatePosting(reels, posts, today);
}

export function PostingAlertBanner({ onOpen, openLabel = '🎬 Open Reels' }: { onOpen: () => void; openLabel?: string }) {
  const { colors } = useTheme();
  const [kind, setKind] = useState<AlertKind>('none');

  const check = useCallback(async () => {
    const today = getTodayET();
    const posting = await postingToday(today);
    // Keep the device reminder in step whether or not the banner shows.
    syncReminder(posting.any).catch(() => { /* reminder is best-effort */ });
    const k = alertKind(etMinutes(), posting);
    if (k === 'nothing' && Platform.OS === 'web' && (await isReminderEnabled())) {
      try {
        if ((await storage.getItem(WEB_FIRED_KEY)) !== today && fireWebReminder()) await storage.setItem(WEB_FIRED_KEY, today);
      } catch { /* ignore */ }
    }
    try {
      if ((await storage.getItem(DISMISS_KEY)) === `${today}:${k}`) { setKind('none'); return; }
    } catch { /* ignore */ }
    setKind(k);
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => { if (alive) check(); };
    run();
    const id = setInterval(run, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [check]);

  const dismiss = useCallback(async () => {
    try { await storage.setItem(DISMISS_KEY, `${getTodayET()}:${kind}`); } catch { /* ignore */ }
    setKind('none');
  }, [kind]);

  if (kind === 'none') return null;
  const nothing = kind === 'nothing';
  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10, borderColor: colors.error, borderWidth: 1.5, backgroundColor: colors.error + '14' }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.error }}>
        {nothing
          ? '⛔ Nothing handed off today — it is past 10:00 AM ET and no reel or post is marked out.'
          : '⛔ Pro not posted today — nothing Pro is marked posted since 10:00 AM ET.'}
      </Text>
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 4 }}>
        {nothing
          ? 'Minimum day: 💎 Pro brief + Free brief + Free All-Day reel. Reels → 📰 Social brief, then the All-Day reel.'
          : 'Minimum Pro day: the framed 💎 Pro brief alone keeps the room fed. Reels → 📰 Social brief → 💎 Pro → Save / Share.'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <TouchableOpacity
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={openLabel}
          style={{ backgroundColor: colors.error, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{openLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={dismiss} accessibilityRole="button" accessibilityLabel="Dismiss this reminder for today">
          <Text style={{ fontSize: 11, color: colors.textSecondary, textDecorationLine: 'underline' }}>Dismiss for today</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

/**
 * The one-time setup for the 10:00 AM ET device reminder (Admin dashboard).
 * Native: a switch that asks for notification permission once. Web: the same
 * switch for tab-open browser notifications, plus the calendar file — the only
 * web path that rings with the app closed.
 */
export function PostingReminderCard() {
  const { colors } = useTheme();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const support = reminderSupport();

  useEffect(() => { isReminderEnabled().then(setOn).catch(() => { /* ignore */ }); }, []);

  const toggle = useCallback(async () => {
    setBusy(true);
    try {
      if (on) { await disableReminder(); setOn(false); return; }
      const posting = await postingToday(getTodayET());
      const ok = await enableReminder(posting.any);
      if (!ok) await alertAsync('Notifications are off', 'Allow notifications for this app in the device or browser settings, then switch the reminder on again.');
      setOn(ok);
    } catch (e) {
      await alertAsync('Reminder not set', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [on]);

  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10 }}>
      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.text }}>⏰ 10:00 AM ET posting reminder</Text>
      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 4 }}>
        {support === 'native'
          ? 'Rings on this device every day at 10:00 AM ET. Today’s is cancelled once a hand-off is logged. Nothing is posted for you.'
          : 'In a browser this can only notify while the tab is open. For a reminder that rings with the app closed, add the calendar alarm to the phone once.'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 }}>
        {support !== 'web-calendar-only' && (
          <TouchableOpacity
            onPress={toggle}
            disabled={busy}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            accessibilityLabel="10:00 AM ET posting reminder"
            style={{ borderWidth: 1, borderColor: on ? colors.success : colors.border, backgroundColor: on ? colors.success + '22' : 'transparent', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, opacity: busy ? 0.5 : 1 }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: on ? colors.success : colors.text }}>{on ? 'Reminder ON' : 'Turn reminder on'}</Text>
          </TouchableOpacity>
        )}
        {support !== 'native' && (
          <TouchableOpacity
            onPress={() => { downloadReminderCalendar(); }}
            accessibilityRole="button"
            accessibilityLabel="Add the daily 10:00 AM ET alarm to the phone calendar"
            style={{ borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>📅 Add 10:00 alarm to calendar</Text>
          </TouchableOpacity>
        )}
      </View>
    </Card>
  );
}

export default PostingAlertBanner;
