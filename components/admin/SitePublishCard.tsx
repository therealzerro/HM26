/**
 * SitePublishCard — MKT-107 R3 ("Publish site" button).
 *
 * One button: ask GitHub to rebuild and upload the search site now. The same
 * request is made automatically each time a Free-group or Pro hand-off is
 * logged. The build itself decides what may be shown: the All-Day board is
 * released on the site at Free's opening times (constants/openTimes.ts), the Midday board the same
 * afternoon, the Evening board the next day. A build before the All-Day opening carries
 * yesterday's free board.
 *
 * Admin-only surface. Nothing runs on a timer except the status poll while a
 * build is in flight.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { fetchLiveSiteBuild, fetchSitePublishStatus, startSitePublish, type SiteBuildInfo, type SiteRun } from '@/lib/sitePublish';
import { Card } from './AdminShared';

const clock = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function SitePublishCard() {
  const { colors } = useTheme();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [run, setRun] = useState<SiteRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [live, setLive] = useState<SiteBuildInfo | null>(null);

  const refresh = useCallback(async () => {
    void fetchLiveSiteBuild().then(setLive);
    try {
      const s = await fetchSitePublishStatus();
      setConfigured(s.configured);
      setRun(prev => {
        if (s.run && prev && s.run.id !== prev.id) setAwaiting(false);
        return s.run;
      });
    } catch {
      setConfigured(null); // no admin key on this device, or the function is not deployed: show nothing
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  const active = !!run && run.status !== 'completed';
  useEffect(() => {
    if (!active && !awaiting) return;
    const t = setInterval(() => { void refresh(); }, awaiting ? 5000 : 15000);
    return () => clearInterval(t);
  }, [active, awaiting, refresh]);

  const start = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await startSitePublish('button');
      setAwaiting(true);
      setMsg('▶ Build requested. It takes about two minutes. Boards not yet released stay off the site.');
    } catch (e: any) {
      setMsg(`❌ ${String(e?.message ?? e)}`);
    } finally {
      setBusy(false);
    }
  };

  if (configured === null) return null;
  const state = !run ? 'never built'
    : active ? `build #${run.run_number} ${run.status.replace('_', ' ')}`
    : `build #${run.run_number} ${run.conclusion === 'success' ? 'uploaded' : `ended: ${run.conclusion ?? 'unknown'}`} ${clock(run.updated_at)} ET`;
  const bad = !!run && !active && run.conclusion !== 'success';

  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <TouchableOpacity
          onPress={start}
          disabled={busy || !configured}
          accessibilityRole="button"
          accessibilityLabel="Publish site"
          style={{ backgroundColor: colors.primary, opacity: busy || !configured ? 0.5 : 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>🌐 Publish site</Text>
        </TouchableOpacity>
        <Text style={{ fontSize: 11, color: bad ? colors.error : colors.textSecondary, flexShrink: 1 }}>
          {configured ? `Search site: ${state}` : 'Search site: GitHub token not set on the server (scripts/setup-reel-button.sh)'}
        </Text>
        {run ? (
          <TouchableOpacity onPress={() => { void Linking.openURL(run.html_url); }} accessibilityRole="link" accessibilityLabel="Open the build log">
            <Text style={{ fontSize: 11, color: colors.textSecondary, textDecorationLine: 'underline' }}>Log</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {bad ? <Text style={{ fontSize: 10, color: colors.error, marginTop: 6 }}>The last build did not upload. The site still shows the build before it.</Text> : null}
      {live ? <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>Live now: {live.line}</Text> : null}
      {msg ? <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 6 }}>{msg}</Text> : null}
    </Card>
  );
}

export default SitePublishCard;
