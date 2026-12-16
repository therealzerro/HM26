/**
 * The Triple Board Signal on the phone app's own Home and Slates: the web app's card (components/member/Triple.tsx) on the phone
 * app's reads. Those two screens cover four of Free's six picks, so Free is never told that the number is among six it can see.
 */
import React, { useEffect, useState } from 'react';
import { PhoneMember } from '@/components/PhoneMember';
import { TripleCard, TripleSlim } from '@/components/member/Triple';
import { usePhoneSource } from '@/lib/phoneMember';
import { getSession } from '@/lib/memberAuth';
import { addDays, getAccess, getBoards, type BoardRow } from '@/lib/memberData';
import { triplesOf } from '@/lib/memberTriple';

export interface PhoneTripleRead { pro: boolean; today: string; boards: BoardRow[]; at: number; /** the triple's digits, for the marks on the tiles; empty for Free */ digits: ReadonlySet<string> }
const NONE: ReadonlySet<string> = new Set();

/** `on` false = nothing is read (Home's plain view, which the reels film). `fresh` = what changes when a new board is loaded. */
export function usePhoneTriple(pro: boolean, on: boolean, fresh: unknown): PhoneTripleRead | null {
  usePhoneSource(pro);
  const [read, setRead] = useState<PhoneTripleRead | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { if (!on) return; const t = setInterval(() => setTick(x => x + 1), 15 * 60_000); return () => clearInterval(t); }, [on]);
  useEffect(() => {
    let live = true;
    if (!on) { setRead(null); return; }
    void (async () => {
      try {
        const s = await getSession(), a = s ? await getAccess(s) : null;
        if (!s || !a) return;
        const boards = await getBoards(s, addDays(a.today_et, -1), a.today_et);
        if (live) setRead({ pro, today: a.today_et, boards, at: Date.now(), digits: pro ? new Set(triplesOf(a.today_et, boards).map(t => t.digits)) : NONE });
      } catch { if (live) setRead(null); }   // the signal is an extra: the screen stands without it
    })();
    return () => { live = false; };
  }, [pro, on, fresh, tick]);
  return read;
}

export function PhoneTriple({ read, slim, inset }: { read: PhoneTripleRead | null; slim?: boolean; inset?: number }) {
  if (!read) return null;
  const One = slim ? TripleSlim : TripleCard;
  return <PhoneMember><One pro={read.pro} today={read.today} boards={read.boards} at={read.at} showsSix={false} inset={inset} /></PhoneMember>;
}
