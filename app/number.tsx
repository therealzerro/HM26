/** One board number, as in the web app. Phone app only: the member web build has its own (app/(member)/number.tsx). */
import React from 'react';
import MemberNumber from '@/components/member/MemberNumber';
import { PhoneMember } from '@/components/PhoneMember';
export default function Screen() { return <PhoneMember><MemberNumber /></PhoneMember>; }
