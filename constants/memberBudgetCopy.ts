/**
 * MKT-108 M5 — Budget Planner copy (Pro). Rule B5 (Ledger 2026-12-14).
 * `limitLine` and `helpLine` are FIXED, RULED text: do not edit. The rest is DRAFT.
 * Never add a line about what a ticket pays, a projected amount, or a return.
 */
import { HELPLINE } from './helpline';
export const BUDGET_COPY = {
  title: 'Budget Planner',
  sub: 'Set what you want to spend and split it across the numbers on your board.', // (ruled, /pro/ page)
  limitLabel: 'Your limit for today',
  limitBad: 'Enter an amount, like 20 or 12.50.',
  boardLabel: 'Board',
  noBoards: 'No board is posted yet today.',
  amountLabel: 'Amount for {number}',
  splitButton: 'Split equally',
  planned: 'Planned: {planned} of {limit}.',
  left: '{left} not planned.',
  over: 'Over your limit by {over}.',
  equalNote: 'Each number starts with the same amount. Change any amount by hand.',
  limitLine: 'Set a limit you can afford. Spending more does not change any combination\'s chance.', // (ruled, B5)
  helpLine: `If gambling is a problem for you or someone you know, call ${HELPLINE}.`, // (ruled, B5)
} as const;
