/**
 * No finished reel, reel body, frame, caption or captions PDF in this public repo (Ledger 2026-12-18 11:12 AM ET).
 * Reads what git holds or is about to commit. Part of `npm run lint`, and of the commit hook in .githooks/pre-commit.
 * Parts an assembly is made from stay: intros, stingers, end cards, music, panels, and the two voice files in allday_reels.
 */
import { execSync } from 'node:child_process';

const REEL_DIR = /(^|\/)[a-z]+_reels\//;
const PARTS = new Set(['assets/marketing/allday_reels/allday_free_vo.mp3', 'assets/marketing/allday_reels/allday_pro_vo.mp3']);
/** A finished reel or body by name, wherever it is put: allday_pro_20261218.mp4, ui_midday_20261218.mp4, verify_reel_20261217.mp4. */
const DATED_REEL = /(^|\/)(_hook_|ui_)?(allday|midday|evening|verify|record)_[a-z_]*\d{8}[a-z0-9_]*\.(mp4|mov|webm)$/;
/** Takes and rejected masters already here before the rule; they are parts, not finished reels. */
const OLD_PARTS = /^assets\/marketing\/(allday|midday|evening)_(pro|free)_carrier_(part2|cta)_[a-z0-9_]+\.mp4$/;
const CAPTIONS = /(^|\/)(hm[_-])?captions?[_-]?\d{4}[^/]*\.(pdf|txt|json|html)$|(^|\/)captions\/\d{8}\.pdf$/i;

export function reelFiles(paths: readonly string[]): string[] {
  return paths.filter(p => !PARTS.has(p) && !OLD_PARTS.test(p) && (REEL_DIR.test(p) || DATED_REEL.test(p) || CAPTIONS.test(p)));
}
if (require.main === module) {
  const held = execSync('git ls-files', { maxBuffer: 64 * 1024 * 1024 }).toString().split('\n').filter(Boolean);   // the index: tracked, and staged for this commit
  const bad = reelFiles(held);
  if (bad.length) {
    console.error(`check:reel-files — ${bad.length} reel or caption file(s) would be in this PUBLIC repo:`);
    for (const b of bad.slice(0, 20)) console.error(`  ${b}`);
    console.error('Take them out with: git rm --cached <file>   (the file stays on this machine)');
    process.exit(1);
  }
  console.log(`check:reel-files OK — no finished reel, body, frame or caption file in the repo (${held.length} files read)`);
}
