/** Every draw of three digits, as in the web app. Phone app only: the member web build has its own (app/(member)/draws.tsx). */
import React from 'react';
import MemberDraws from '@/components/member/MemberDraws';
import { PhoneMember } from '@/components/PhoneMember';
export default function Screen() { return <PhoneMember><MemberDraws /></PhoneMember>; }
