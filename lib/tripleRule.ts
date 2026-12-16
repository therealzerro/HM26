/**
 * The Triple Board Signal rule and the small digit helpers it needs. Pure, no imports. Safe in every build: it holds no
 * operator text and reads nothing.
 */

export type ResolveScope = 'midday' | 'evening' | 'allday';

export interface BoardPick {
  comboSet: string;   // "{4,5,8}" or "458" — normalised internally
  bestOrder: string;  // "485" or "4-8-5" — normalised internally
}

export function digitsOnly(s: string | null | undefined): string {
  return String(s ?? '').replace(/\D/g, '');
}

/** "{4,5,8}" → "458"; "458" → "458". Sorted-set digits as a 3-char string. */
export function setDigits(comboSet: string | null | undefined): string {
  return digitsOnly(comboSet);
}

/** "485" → "4-8-5" for display. Anything that is not 3 digits comes back as given. */
export function fmtDigits(s: string | null | undefined): string {
  const d = digitsOnly(s);
  return d.length === 3 ? d.split('').join('-') : String(s ?? '');
}

/**
 * TRIPLE BOARD SIGNAL (MKT-87, 2026-10-16) — the exact orders posted on ALL
 * THREE boards for the day. Law: the posted order (`bestOrder`, the digits the
 * slate shows) must be IDENTICAL on midday, evening and allday — a shared box
 * set with different orders does not qualify (10/16: {3,7,9} sat on two boards
 * as 9-3-7 and 7-3-9 — not a triple; 5-7-3 sat on all three as 5-7-3 — the
 * first triple). Any board missing → empty. Pure; unit-tested.
 *
 * In this file since 2026-12-16 so the member screens can use the ONE law: the
 * member web build refuses every file of lib/social. briefResolve.ts and
 * socialBrief.ts re-export it; every caller sees the same function.
 */
export interface TripleSignal { digits: string; set: string; triple: true }

export function findTripleBoard(boards: Partial<Record<ResolveScope, BoardPick[]>>): TripleSignal[] {
  const SC: ResolveScope[] = ['midday', 'evening', 'allday'];
  if (SC.some(sc => !boards[sc]?.length)) return [];
  const orders = (sc: ResolveScope) => new Set(boards[sc]!.map(p => fmtDigits(p.bestOrder)).filter(d => d.length === 5));
  const mid = orders('midday'), eve = orders('evening');
  const out: TripleSignal[] = [];
  for (const p of boards.allday!) {
    const digits = fmtDigits(p.bestOrder);
    if (digits.length !== 5 || !mid.has(digits) || !eve.has(digits)) continue;
    if (out.some(o => o.digits === digits)) continue;
    out.push({ digits, set: setDigits(p.comboSet), triple: true });
  }
  return out;
}
