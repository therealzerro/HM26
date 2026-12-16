/**
 * The phone app's frame for the screens it shares with the web app (components/member/*): its own data source, the member's
 * plan as the phone app knows it, and the one Pro sheet. A change of plan draws the screen again.
 */
import React from 'react';
import { ProSheetProvider } from '@/components/member/ProCovered';
import { useAuth } from '@/hooks/useAuth';
import { usePhoneSource } from '@/lib/phoneMember';

export function PhoneMember({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pro = !!user && user.role !== 'free';
  usePhoneSource(pro);
  return <ProSheetProvider key={pro ? 'pro' : 'free'}>{children}</ProSheetProvider>;
}
