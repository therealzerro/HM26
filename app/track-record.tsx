/**
 * Verified Track Record in the phone app: the web app's own screen on the phone app's reads (operator, 2026-12-16: the two must
 * not differ). Both show every match of every board, late boards included, worked out from the results.
 *
 * ?capture=1 is the reel rig's view (scripts/render-verification-reel.ts; contract in MASTER_AUDIT MKT-51): 30 days, no controls,
 * figures at rest. &scope=midday|evening|allday starts on one board; read in that view only.
 */
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { PhoneMember } from '@/components/PhoneMember';
import MemberRecord from '@/components/member/MemberRecord';

export default function TrackRecord() {
  const q = useLocalSearchParams<{ capture?: string; scope?: string }>();
  const capture = q.capture === '1';
  const scope = capture && (q.scope === 'midday' || q.scope === 'evening' || q.scope === 'allday') ? q.scope : 'all';
  return <PhoneMember><MemberRecord capture={capture} scope={scope} /></PhoneMember>;
}
