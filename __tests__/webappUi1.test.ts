/** WEBAPP-UI-1 (Ledger 12/18 1:00 AM). Note 1: the Slates numbers are whole at phone width, and a miss carries no stamp. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { fitDigits } from '@/components/PickCard';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('note 1: Slates', () => {
  it('the posted number takes the room it is given: full size where it fits, smaller where it does not, never under 15', () => {
    expect(fitDigits(0)).toBe(26); expect(fitDigits(185)).toBe(26);
    for (const room of [110, 125, 140, 160, 172]) { const z = fitDigits(room); expect(z).toBeLessThan(26); expect(z * 9 * (0.62 + 3 / 26)).toBeLessThanOrEqual(room); }
    expect(fitDigits(40)).toBe(15);
  });
  it('on web no one-line cut can hide a digit', () => { expect(read('components/PickCard.tsx')).toContain('numberOfLines={WEB_MEMBER ? undefined : 1}'); });
  it('a miss shows no stamp on either card', () => {
    for (const f of ['components/PickCard.tsx', 'components/SlatePosterCard.tsx']) expect([f, />NO MATCH</.test(read(f))]).toEqual([f, false]);
  });
});
