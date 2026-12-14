/**
 * StreamVerifyView — MKT-107 (Ledger survey rulings, CADENCE): the paste box
 * for checking one draw stream against the lottery's own past-results page.
 *
 *   pick a stream → open the lottery's page → copy its results → paste →
 *   Compare → "Mark N rows verified".
 *
 * The pasted text stays in this screen's memory only. It is compared and then
 * cleared: never saved, never sent anywhere, never shown back. Only rows that
 * AGREE can be marked here. A mismatch is listed and left alone; correcting a
 * row is done on the codespace (`npm run verify:stream -- --fix`), because a
 * correction that touches a graded match goes to Ledger first.
 *
 * Admin-only surface. Reads histories with the public key; the write goes
 * through the admin-ops gateway (X-Admin-Key), like every other operator write.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { fetchFromSupabase } from '@/lib/supabase';
import { adminOpsFetch } from '@/lib/adminOps';
import { parsePaste } from '@/lib/verify/parsePaste';
import { diffPaste, verifiedThrough, type Diff, type HistoryRow, type Slot } from '@/lib/verify/diffPaste';
import { STREAM_SOURCES, officialSource } from '@/lib/verify/streamSources';
import { requestSiteBuild } from '@/lib/sitePublish';
import { Card, SectionTitle } from './AdminShared';

const SELECT = 'id,date_et,session,result_digits,source,verified_at,discrepancy';
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
async function loadHistory(code: string, from: string, to: string): Promise<HistoryRow[]> {
  const out: HistoryRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await fetchFromSupabase<HistoryRow[]>({
      path: `/rest/v1/histories?select=${SELECT}&jurisdiction=eq.${encodeURIComponent(code)}&date_et=gte.${from}&date_et=lte.${to}&order=date_et.asc,session.asc,id.asc&limit=1000&offset=${offset}`,
      method: 'GET',
    });
    out.push(...(page ?? []));
    if (!page || page.length < 1000) return out;
  }
}
const line = (s: Slot) => `${s.date} ${s.session}: ours ${s.ours.join('/') || '—'} · page ${s.theirs.join('/') || '—'}`;

export function StreamVerifyView() {
  const { colors } = useTheme();
  const [code, setCode] = useState<string>('GA');
  const [text, setText] = useState('');
  const [diff, setDiff] = useState<Diff | null>(null);
  const [info, setInfo] = useState<string>('');
  const [unread, setUnread] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const src = useMemo(() => STREAM_SOURCES.find(s => s.code === code)!, [code]);

  const pick = (c: string) => { setCode(c); setText(''); setDiff(null); setInfo(''); setUnread([]); };

  const status = useCallback(async () => {
    setBusy(true);
    try {
      const rows = await loadHistory(code, daysAgo(75), daysAgo(0));
      const last30 = rows.filter(r => r.date_et >= daysAgo(30));
      const through = verifiedThrough(rows);
      setInfo(`Last 30 days: ${last30.filter(r => r.verified_at).length} of ${last30.length} rows verified. ${through ? `Verified through ${through}.` : 'Page not open yet.'}`);
    } catch (e: any) { setInfo(`❌ ${String(e?.message ?? e)}`); } finally { setBusy(false); }
  }, [code]);

  const compare = useCallback(async () => {
    setBusy(true); setDiff(null);
    try {
      const parsed = parsePaste(text);
      setUnread(parsed.unreadLines);
      if (!parsed.dateRange) { setInfo('No dated results could be read from that text. Copy the table of past results, dates included.'); return; }
      const rows = await loadHistory(code, parsed.dateRange[0], parsed.dateRange[1]);
      setDiff(diffPaste(parsed.rows, rows));
      setInfo(`Read ${parsed.rows.length} draws, ${parsed.dateRange[0]} to ${parsed.dateRange[1]}. We hold ${rows.length} rows in that range.`);
    } catch (e: any) { setInfo(`❌ ${String(e?.message ?? e)}`); } finally { setBusy(false); }
  }, [code, text]);

  const apply = useCallback(async () => {
    if (!diff || diff.verifyIds.length === 0) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      for (let i = 0; i < diff.verifyIds.length; i += 100) {
        await adminOpsFetch({
          path: `/rest/v1/histories?id=in.(${diff.verifyIds.slice(i, i + 100).join(',')})`, method: 'PATCH',
          body: { verified_at: now, source: officialSource(code) }, prefer: 'return=minimal',
        });
      }
      const n = diff.verifyIds.length;
      setText(''); setDiff(null); setUnread([]);   // the paste is not kept
      const rows = await loadHistory(code, daysAgo(75), daysAgo(0));
      const through = verifiedThrough(rows);
      setInfo(`✅ ${n} rows marked verified. ${through ? `Verified through ${through}.` : 'Not yet a full 30 days.'}`);
      requestSiteBuild('stream verified');
    } catch (e: any) { setInfo(`❌ ${String(e?.message ?? e)}`); } finally { setBusy(false); }
  }, [diff, code]);

  const small = { fontSize: 11, color: colors.textSecondary } as const;
  const btn = (enabled: boolean) => ({ backgroundColor: colors.primary, opacity: enabled ? 1 : 0.5, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 });
  const section = (title: string, st: Slot['status'], tone: string) => {
    const l = diff?.slots.filter(s => s.status === st) ?? [];
    if (!l.length) return null;
    return (
      <View style={{ marginTop: 10 }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: tone }}>{title} ({l.length})</Text>
        {l.slice(0, 60).map(s => <Text key={`${s.date}${s.session}`} style={small}>{line(s)}</Text>)}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <SectionTitle>Verify a stream</SectionTitle>
      <Card style={{ padding: 12 }}>
        <Text style={small}>Opening order: New York (automated), then Georgia, Florida, Texas, Ohio, New Jersey, Pennsylvania, North Carolina, Michigan, Illinois, Virginia, South Carolina, Tennessee, then the rest.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {STREAM_SOURCES.map(s => (
            <TouchableOpacity key={s.code} onPress={() => pick(s.code)} accessibilityRole="button" accessibilityLabel={s.name}
              style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: s.code === code ? colors.primary : colors.border, backgroundColor: s.code === code ? colors.primary + '22' : 'transparent' }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{s.code}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card style={{ padding: 12, marginTop: 10 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{src.name}</Text>
        {src.automated ? <Text style={[small, { marginTop: 4 }]}>This stream is verified from the state&apos;s open data on the codespace, not by paste.</Text> : null}
        {src.blocked ? <Text style={[small, { marginTop: 4, color: colors.orange }]}>This lottery&apos;s site refused our survey request. Open it in your own browser only.</Text> : null}
        {src.note ? <Text style={[small, { marginTop: 4 }]}>{src.note}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
          <TouchableOpacity onPress={() => { void Linking.openURL(src.url); }} accessibilityRole="link" style={btn(true)}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>1 · Open the lottery&apos;s page</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={status} disabled={busy} accessibilityRole="button" style={{ paddingVertical: 10 }}>
            <Text style={[small, { textDecorationLine: 'underline' }]}>Where this stream stands</Text>
          </TouchableOpacity>
        </View>
        <Text style={[small, { marginTop: 10 }]}>2 · Copy the past results there (last 30 days, dates and draw names included) and paste them here. The text is compared, then cleared. It is never saved.</Text>
        <TextInput
          value={text} onChangeText={t => { setText(t); setDiff(null); }} multiline autoCorrect={false} autoCapitalize="none" spellCheck={false}
          placeholder="Paste the lottery's past results here"
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Pasted results"
          style={{ marginTop: 8, minHeight: 140, maxHeight: 260, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, color: colors.text, fontSize: 12, textAlignVertical: 'top' }}
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <TouchableOpacity onPress={compare} disabled={busy || !text.trim()} accessibilityRole="button" style={btn(!busy && !!text.trim())}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>3 · Compare</Text>
          </TouchableOpacity>
          {diff && diff.verifyIds.length > 0 ? (
            <TouchableOpacity onPress={apply} disabled={busy} accessibilityRole="button" style={btn(!busy)}>
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>4 · Mark {diff.verifyIds.length} rows verified</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {info ? <Text style={{ fontSize: 12, color: colors.text, marginTop: 10 }}>{info}</Text> : null}
        {unread.length > 0 ? <Text style={[small, { marginTop: 4 }]}>Lines with numbers that could not be read (line numbers): {unread.slice(0, 30).join(', ')}{unread.length > 30 ? ' …' : ''}</Text> : null}
        {diff ? (
          <View style={{ marginTop: 6 }}>
            <Text style={{ fontSize: 12, color: colors.text }}>Agree: {diff.counts.match} · Mismatch: {diff.counts.mismatch} · Other session: {diff.counts.session_differs} · Not on our record: {diff.counts.not_on_our_record} · Not in the paste: {diff.counts.not_in_paste}</Text>
            {section('MISMATCH — not changed. Check the page again, then tell Claude Code the date.', 'mismatch', colors.error)}
            {section('Same day, other session — not verified', 'session_differs', colors.orange)}
            {section('On the page, not on our record — reported only', 'not_on_our_record', colors.orange)}
            {section('Ours, not in the paste — not verified', 'not_in_paste', colors.textSecondary)}
          </View>
        ) : null}
      </Card>
    </ScrollView>
  );
}

export default StreamVerifyView;
