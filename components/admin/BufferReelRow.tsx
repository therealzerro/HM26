/**
 * BufferReelRow — MKT-106. On each export in Admin → Reels: which Buffer
 * channels it may go to (Section C), and copy buttons for the Instagram
 * caption, YouTube title, YouTube description and the Facebook first comment.
 *
 * The text comes from lib/social/bufferPlan — the same builder the captions
 * sheet prints, so the two can never disagree. Nothing here posts and nothing
 * calls Buffer; the operator schedules by hand.
 */
import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '@/lib/theme';
import { fetchProWeek } from '@/lib/social/proWeekWindow';
import { getTodayET } from '@/lib/dateUtils';
import { bufferEligibility, buildBufferTexts, etNow, type BufferCfg, type FieldLint } from '@/lib/social/bufferPlan';

interface ReelLike { kind: string; reel_date: string; caption: string; video_path?: string | null }

function Chip({ label, on }: { label: string; on: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel={`${label} ${on ? 'eligible' : 'not eligible'}`}
      style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: on ? colors.success : colors.border, opacity: on ? 1 : 0.55 }}>
      <Text style={{ fontSize: 10, fontWeight: '700', color: on ? colors.text : colors.textTertiary }}>{on ? '✓' : '✕'} {label}</Text>
    </View>
  );
}

export function BufferReelRow({ reel, freeGroupUrl }: { reel: ReelLike; freeGroupUrl?: string }) {
  const { colors } = useTheme();
  const [msg, setMsg] = useState<string | null>(null);
  const el = useMemo(() => bufferEligibility(reel.kind, reel.reel_date, etNow()), [reel.kind, reel.reel_date]);
  // The free-week lines follow the live window. Before this, no row ever carried them.
  const { data: week } = useQuery({ queryKey: ['pro-week-window'], queryFn: fetchProWeek, staleTime: 5 * 60_000 });
  const cfg: BufferCfg = useMemo(() => ({ freeGroupUrl, proWeekOpen: week?.open, weekCloses: week?.closes }), [freeGroupUrl, week]);
  const t = useMemo(() => buildBufferTexts(reel, cfg, getTodayET()), [reel, cfg]);
  if (!el.fb && !el.ig && !el.yt && !el.releasesAt) return null;

  const copy = async (label: string, text: string | null, lint: FieldLint | null) => {
    if (!text) return;
    if (lint && !lint.ok) { setMsg(`⛔ ${label} not copied — ${lint.problems.join('; ')}`); return; }
    await Clipboard.setStringAsync(text);
    setMsg(`✓ ${label} copied`);
  };
  const btn = { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, borderWidth: 1, borderColor: colors.border } as const;
  const btnText = { fontSize: 10.5, fontWeight: '600' as const, color: colors.text };
  const pageOk = el.fb || el.ig;

  return (
    <View style={{ marginBottom: 10, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Text style={{ fontSize: 9, color: colors.textTertiary, letterSpacing: 1.2 }}>BUFFER</Text>
        <Chip label="FB" on={el.fb} />
        <Chip label="IG" on={el.ig} />
        <Chip label="YT" on={el.yt} />
        <Text style={{ fontSize: 10, color: colors.textSecondary, flexShrink: 1 }}>{el.note}{el.sameDayOnly ? ' · schedule today only' : ''}</Text>
      </View>
      {(pageOk || el.yt) && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {pageOk && (
            <>
              <TouchableOpacity style={btn} onPress={() => copy('Facebook caption', t.fbCaption, t.lint.fb)}><Text style={btnText}>Copy FB caption</Text></TouchableOpacity>
              <TouchableOpacity style={btn} onPress={() => copy('Instagram caption', t.igCaption, t.lint.ig)}><Text style={btnText}>Copy IG caption</Text></TouchableOpacity>
              <TouchableOpacity style={btn} onPress={() => copy('First comment', t.firstComment, t.lint.firstComment)}><Text style={btnText}>Copy first comment</Text></TouchableOpacity>
            </>
          )}
          {el.yt && (
            <>
              <TouchableOpacity style={btn} onPress={() => copy('YouTube title', t.ytTitle, t.lint.ytTitle)}><Text style={btnText}>Copy YT title</Text></TouchableOpacity>
              <TouchableOpacity style={btn} onPress={() => copy('YouTube description', t.ytDescription, t.lint.ytDescription)}><Text style={btnText}>Copy YT description</Text></TouchableOpacity>
            </>
          )}
        </View>
      )}
      {msg && <Text style={{ fontSize: 10, color: msg.startsWith('⛔') ? colors.error : colors.textSecondary, marginTop: 4 }}>{msg}</Text>}
      {!freeGroupUrl && <Text style={{ fontSize: 10, color: colors.error, marginTop: 4 }}>Free group link not loaded — captions cannot be copied.</Text>}
    </View>
  );
}
