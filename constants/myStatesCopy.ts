/**
 * WEBAPP-UI-3 items 1 and 4 (Ledger 12/18): the words of "Your state(s)" and of a tracked number's three choices. The three choices and the
 * block's name are Ledger's; lines marked MINE are not.
 */
import { LADDER } from './ladder';
export const STATES_COPY = {
  title: 'YOUR STATE(S)',
  sub: 'Results, Home, My Numbers and your Track Record open on these.',                                    // MINE
  add: 'Add', remove: 'Remove', first: 'First',                                                             // MINE
  pick: 'Add a state', close: 'Close', find: 'Find a state', noState: 'No state by that name.',             // MINE
  capFree: `Free keeps ${LADDER.statesFree} states. Pro keeps ${LADDER.statesPro}.`, seePro: 'See Pro',     // MINE
  capPro: `${LADDER.statesPro} states, the most the list holds.`,                                            // MINE
  kept: `Free uses the first ${LADDER.statesFree}. The others are kept for you and come back with Pro.`,    // MINE
  choose: 'Choose your state(s)', failed: 'We could not save that. Try again.',                             // MINE
  addThis: 'Add to your states', mine: 'One of your states',                                                // MINE
  /** My Numbers, Track a number (item 1). */
  scope: { mine: 'My state(s)', all: 'All states', pick: 'Pick states' },
} as const;
