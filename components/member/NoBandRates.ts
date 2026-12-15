/**
 * P0.4 (2026-12-15) — the member build's stand-in for hooks/useEnergyBandHitRates.tsx.
 * The shared number card calls that hook, which read up to 20,000 rows of a record table straight from the
 * browser with the public key on every Home load, for a footer the member build never draws.
 * Members read only through lib/memberData.ts, so here the hook reads nothing and answers "no figures".
 */
export interface BandStat { total: number; hits: number; rate: number }
export const bandFor = (_energy: number): string => '';
export const useEnergyBandHitRates = (): { byBand: Map<string, BandStat>; isLoading: boolean } => ({ byBand: EMPTY, isLoading: false });
const EMPTY = new Map<string, BandStat>();
