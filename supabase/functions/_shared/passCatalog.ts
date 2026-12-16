/**
 * OPS-13 — the one list of passes a member could buy: id, length in days, price. EMPTY until the operator rules lengths
 * and prices; while it is empty no order of any kind can be made. A price is written here and nowhere else.
 */
export interface Pass { id: string; days: number; cents: number; currency: 'USD' }
export const PASS_CATALOG: readonly Pass[] = [];
