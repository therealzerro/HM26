/**
 * ResultsDeskCard — MKT-107 B3.
 *
 * 1. HELD RESULTS: rows the import's typo guard refused. They are not stored
 *    and not on the site. Each stays here until closed. A Double Draw hold
 *    (New Jersey, North Carolina, Michigan) has one extra action,
 *    "Double Draw, keep both".
 * 2. CORRECT A RESULT: fix the digits of a stored result. Old → new is logged
 *    on the row and in the audit log, then the site is rebuilt. Any graded
 *    match the change touches is shown BEFORE saving. Saving never changes a
 *    stored grade.
 *
 * Admin-only surface.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { dismissHold, findResults, guardEnabled, keepBothDoubleDraw, listOpenHolds, previewCorrection, saveCorrection, setGuardEnabled, storeAnyway, type CorrectionPreview, type OpenHold, type StoredResult } from '@/lib/heldResults';
import { appIo } from '@/lib/heldResultsClient';
import { STREAM_RULES } from '@/lib/resultGuard';
import { requestSiteBuild } from '@/lib/sitePublish';
import { Card } from './AdminShared';

const GRADE = { none: 'no match', box: 'match', straight: 'straight match' } as const;

export function ResultsDeskCard({ showTools }: { showTools: boolean }) {
  const { colors } = useTheme();
  const [holds, setHolds] = useState<OpenHold[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [date, setDate] = useState('');
  const [rows, setRows] = useState<StoredResult[] | null>(null);
  const [pick, setPick] = useState<StoredResult | null>(null);
  const [digits, setDigits] = useState('');
  const [preview, setPreview] = useState<CorrectionPreview | null>(null);
  const [guardOn, setGuardOn] = useState<boolean | null>(null);
  const [why, setWhy] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try { setHolds(await listOpenHolds(appIo)); } catch { /* no key on this device yet: show nothing */ }
    setGuardOn(await guardEnabled(appIo));
  }, []);
  useEffect(() => { void refresh(); }, [refresh, showTools]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setMsg(null);
    try { setMsg(await fn()); } catch (e: any) { setMsg(`❌ ${String(e?.message ?? e)}`); } finally { setBusy(false); void refresh(); }
  };
  const keep = (h: OpenHold) => run(async () => { await keepBothDoubleDraw(appIo, h); requestSiteBuild('double draw kept'); return `Stored ${h.row.result_digits} beside the first ${h.row.jurisdiction} ${h.row.date_et} ${h.row.session} result. Site build requested. Run grading for ${h.row.date_et} to grade it.`; });
  const anyway = (h: OpenHold) => run(async () => { await storeAnyway(appIo, h, why[h.id] ?? ''); requestSiteBuild('held result stored'); return `Stored ${h.row.jurisdiction} ${h.row.date_et} ${h.row.session} ${h.row.result_digits} as pasted. Logged with your reason. Site build requested. Run grading for ${h.row.date_et} to grade it.`; });
  const flip = () => run(async () => { const next = !guardOn; await setGuardEnabled(appIo, next); setGuardOn(next); return next ? 'Result guard is ON. Each imported row is checked; a failing row is held here.' : 'Result guard is OFF. Imports store every row as pasted, as they did before the guard.'; });
  const dismiss = (h: OpenHold) => run(async () => { await dismissHold(appIo, h); return `Closed. ${h.row.jurisdiction} ${h.row.date_et} ${h.row.session} ${h.row.result_digits} was not stored.`; });
  const look = () => run(async () => {
    setPick(null); setPreview(null); setRows(null);
    const c = code.trim();
    const stream = Object.keys(STREAM_RULES).find(k => k.toLowerCase() === c.toLowerCase());
    if (!stream) throw new Error(`"${c}" is not a stream code. Examples: FL, ME,NH,VT, W.Canada.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) throw new Error('Date as YYYY-MM-DD.');
    const found = await findResults(appIo, stream, date.trim());
    setRows(found);
    return found.length ? `${found.length} result(s) stored. Tap the one to correct.` : 'No result stored for that stream and date.';
  });
  const check = () => run(async () => {
    if (!pick) throw new Error('Tap a result first.');
    const p = await previewCorrection(appIo, pick, digits.trim());
    setPreview(p);
    return p.touched.length ? 'Read what this touches, then save.' : 'This touches no graded match. Save when ready.';
  });
  const save = () => run(async () => {
    if (!preview) throw new Error('Check first.');
    await saveCorrection(appIo, preview);
    requestSiteBuild('result corrected');
    const p = preview;
    setPreview(null); setPick(null); setRows(null); setDigits('');
    return `Saved: ${p.row.jurisdiction} ${p.row.date_et} ${p.row.session} ${p.row.result_digits} → ${p.newDigits}. Logged. Site build requested.${p.gradeChanges ? ' Stored grades in the app were NOT changed.' : ''}`;
  });

  if (!holds.length && !showTools) return null;
  const btn = (label: string, onPress: () => void, tone: 'solid' | 'plain' = 'plain') => (
    <TouchableOpacity onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label}
      style={{ backgroundColor: tone === 'solid' ? colors.primary : 'transparent', borderWidth: 1, borderColor: tone === 'solid' ? colors.primary : colors.border, opacity: busy ? 0.5 : 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
      <Text style={{ color: tone === 'solid' ? '#fff' : colors.textSecondary, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );
  const input = { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, color: colors.text, fontSize: 12, minWidth: 110 } as const;

  return (
    <Card style={{ padding: 12, marginHorizontal: 12, marginTop: 10 }}>
      {holds.length > 0 ? (
        <View>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.error }}>Held results: {holds.length}</Text>
          <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 2 }}>These rows were not stored and are not on the site. To replace a wrong stored result, use Correct a result (below), then close the held row.</Text>
          {holds.slice(0, 20).map(h => (
            <View key={h.id} style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{h.row.jurisdiction} · {h.row.date_et} · {h.row.session} · {h.row.result_digits}</Text>
              <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>{h.detail}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                {h.action ? btn(h.action, () => { void keep(h); }, 'solid') : null}
                {btn('Not a result, close', () => { void dismiss(h); })}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextInput value={why[h.id] ?? ''} onChangeText={t => setWhy(w => ({ ...w, [h.id]: t }))} placeholder="Why it is real (logged)" placeholderTextColor={colors.textTertiary} style={{ ...input, minWidth: 180, flexGrow: 1 }} accessibilityLabel="Reason for storing this row" />
                {btn('Store it anyway', () => { void anyway(h); })}
              </View>
            </View>
          ))}
          {holds.length > 20 ? <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 6 }}>{holds.length - 20} more not shown.</Text> : null}
        </View>
      ) : null}

      {showTools && guardOn !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: holds.length ? 12 : 0, marginBottom: 10 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: guardOn ? colors.text : colors.error }}>Result guard: {guardOn ? 'on' : 'off'}</Text>
          {btn(guardOn ? 'Turn off' : 'Turn on', () => { void flip(); })}
          <Text style={{ fontSize: 10, color: colors.textSecondary, flexShrink: 1 }}>{guardOn ? 'Imports check each row. A failing row is held here, not stored.' : 'Imports store every row as pasted. Nothing is checked or held.'}</Text>
        </View>
      ) : null}
      {showTools ? (
        <View style={{ marginTop: 0 }}>
          <TouchableOpacity onPress={() => setOpen(o => !o)} accessibilityRole="button" accessibilityLabel="Correct a result">
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>{open ? '▾' : '▸'} Correct a result</Text>
          </TouchableOpacity>
          {open ? (
            <View style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextInput value={code} onChangeText={setCode} placeholder="Stream (FL)" placeholderTextColor={colors.textTertiary} autoCapitalize="characters" style={input} accessibilityLabel="Stream code" />
                <TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textTertiary} style={input} accessibilityLabel="Draw date" />
                {btn('Find', () => { void look(); })}
              </View>
              {rows?.map(r => (
                <TouchableOpacity key={r.id} onPress={() => { setPick(r); setPreview(null); }} accessibilityRole="button" accessibilityLabel={`${r.session} ${r.result_digits}`}
                  style={{ marginTop: 6, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: pick?.id === r.id ? colors.primary : colors.border }}>
                  <Text style={{ fontSize: 12, color: colors.text }}>{r.session} · {r.result_digits}{r.discrepancy ? '  (corrected before)' : ''}</Text>
                </TouchableOpacity>
              ))}
              {pick ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>{pick.result_digits} →</Text>
                  <TextInput value={digits} onChangeText={t => { setDigits(t.replace(/[^0-9]/g, '').slice(0, 3)); setPreview(null); }} placeholder="new" placeholderTextColor={colors.textTertiary} keyboardType="number-pad" maxLength={3} style={{ ...input, minWidth: 70 }} accessibilityLabel="Corrected digits" />
                  {btn('Check', () => { void check(); })}
                </View>
              ) : null}
              {preview ? (
                <View style={{ marginTop: 8 }}>
                  {preview.touched.length === 0
                    ? <Text style={{ fontSize: 11, color: colors.textSecondary }}>No board number for {preview.row.date_et} matches the old or the new result.</Text>
                    : (<>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: preview.gradeChanges ? colors.error : colors.text }}>
                        {preview.gradeChanges ? 'This correction changes a graded match:' : 'Graded rows on this result (no grade changes):'}
                      </Text>
                      {preview.touched.map((t, i) => (
                        <Text key={i} style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                          {t.scope} board, number {t.posted_order}: stored as {GRADE[t.stored]}; the corrected results give {GRADE[t.after]}.
                        </Text>
                      ))}
                      {preview.gradeChanges ? <Text style={{ fontSize: 11, color: colors.text, marginTop: 4 }}>The site will show the corrected grade at its next build. The app keeps the stored grade: running grading again for {preview.row.date_et} adds matches but does not remove one.</Text> : null}
                    </>)}
                  <View style={{ flexDirection: 'row', marginTop: 8 }}>{btn(`Save: ${preview.row.result_digits} → ${preview.newDigits}`, () => { void save(); }, 'solid')}</View>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {msg ? <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 8 }}>{msg}</Text> : null}
    </Card>
  );
}

export default ResultsDeskCard;
