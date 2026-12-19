/**
 * JOIN-PROOF-1 C (the operator's, Ledger 12/18 7:40 PM): the yellow stamp of the signed-in track record, all-states mode.
 * WTP-RULE-1: it stands inside the web app only. No file under site/ or join/ may import this one (__tests__/recordPage.test.ts), and
 * the public lint refuses the words wherever they turn up (PUBLIC_ONLY in lib/social/brandLint.ts).
 */
export const RECORD_STAMP = { all: 'Play all states' } as const;
