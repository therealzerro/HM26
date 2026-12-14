/** MKT-108 M5 — the Account page in the member build: the ruled page, plus the member menu, the states you follow and the word list. */
import React from 'react';
import MyAccount from '@/components/member/MyAccount';
import AccountExtras from '@/components/member/AccountExtras';
import { MemberNav } from '@/components/member/parts';

export default function MemberAccount() { return <MyAccount top={<MemberNav />} extras={<AccountExtras />} />; }
