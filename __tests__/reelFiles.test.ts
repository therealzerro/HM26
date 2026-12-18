/** REELS-REPO-01 (Ledger 12/18 11:12 AM): no finished reel or caption file in the public repo, and the old runner cannot be started. */
import { existsSync, readFileSync } from 'fs';
import { reelFiles } from '../scripts/check-reel-files';
import { REEL_RUN_BUTTON_ON, startReelRun } from '../lib/reelRun';

jest.mock('expo-constants', () => ({ expoConfig: { extra: {} } }));

it('refuses finished reels, bodies, frames, hooks and caption sheets, wherever they are put', () => {
  const bad = ['assets/marketing/midday_reels/midday_pro_20261218.mp4', 'assets/marketing/midday_reels/ui_midday_20261218.mp4', 'assets/marketing/allday_reels/_cs_pro0.png', 'assets/marketing/allday_reels/_hook_allday_public_20261218.mp4',
    'assets/marketing/verify_reels/verify_reel_20261217.mp4', 'docs/allday_pro_20261218.mp4', 'evening_pro_20261218.mp4', 'captions/20261218.pdf', 'docs/hm-captions-2026-12-18.pdf', 'hm_captions_20261218.html'];
  expect(reelFiles(bad)).toEqual(bad);
});
it('lets through the parts an assembly is made from', () => {
  expect(reelFiles(['assets/marketing/allday_pro_endcard_lock.mp4', 'assets/marketing/_motion_meta.json', 'assets/marketing/verif_carrier.mp4', 'assets/marketing/evening_free_carrier_part2_20260729_backup.mp4',
    'assets/marketing/midday_free_carrier_cta_master_20260909.mp4', 'assets/marketing/allday_reels/allday_free_vo.mp3', 'assets/marketing/allday_reels/allday_pro_vo.mp3', 'scripts/reel-captions.ts', 'docs/reel_open1/before_A.jpg', '__tests__/captionFix2.test.ts', 'constants/captionBanks.v2.json'])).toEqual([]);
});
it('the check runs in lint and before a commit', () => {
  expect(readFileSync('package.json', 'utf8')).toMatch(/"lint":[^\n]*check-reel-files/);
  expect(readFileSync('.githooks/pre-commit', 'utf8')).toContain('check-reel-files');
});
it('the old runner is gone and its button cannot start anything', async () => {
  expect(existsSync('.github/workflows/reel-daily.yml')).toBe(false);
  expect(REEL_RUN_BUTTON_ON).toBe(false);
  await expect(startReelRun()).rejects.toThrow('switched off');
});
