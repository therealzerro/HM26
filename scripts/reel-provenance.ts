// MKT-18 — body provenance: the capture date travels INSIDE the body file.
//
// WHY THIS EXISTS. The MKT-07 stamp chip claims it "can never disagree with the
// on-screen data" because both derive from the same `stamp` argument. That was
// only ever true because the renderer and the assembler are normally run as a
// pair on the same date. The assembler itself verified nothing: it took the
// stamp from argv, checked that `ui_<scope>_<stamp>.mp4` merely EXISTED, and
// burned that date onto whatever those pixels were. So the guarantee rested on
// a FILENAME, and a filename is the one thing in this pipeline that has already
// proven itself unreliable twice (MKT-06's 2-byte rename, MKT-16's `_pt_`).
//
// It bit on 2026-07-28: `ui_allday_20260728.mp4` was copied to the 7/29 and
// 7/30 names to exercise the MKT-17 intro rotation, and the assembler produced
// a clean, well-formed reel of TUESDAY's six signals wearing a "WED · JUL 29"
// chip. Nothing errored, nothing looked wrong, and there was no 7/29 slate in
// the database at all. Publishing one would have shown subscribers the wrong
// day's board — precisely the failure the stamp was introduced to prevent.
//
// WHY NOT JUST QUERY THE SLATE. Asserting "a slate exists for the stamp date"
// catches that specific incident and no more: once tomorrow's slate lands, a
// copied body passes the check again. The real invariant is narrower —
// THE STAMP DATE MUST EQUAL THE DATE THE BODY WAS CAPTURED FOR — and only the
// body can answer that. So the renderer writes the date it captured into the
// file's own container metadata, and the assembler reads it back. Copying or
// renaming a body now carries the original date with it.
//
// Cost is a metadata tag; no re-encode, no sidecar to lose, survives a move.
import { execSync } from 'node:child_process';

/** Container tag holding the ISO date the body was captured for. */
export const DATE_TAG = 'hm_reel_date';

/**
 * MKT-26 — container tag recording whether the capture was REDACTED.
 *
 * Same argument as the date tag, applied to the other property of a body that
 * cannot be recovered by looking at the filename. Until MKT-26 there was exactly
 * one body per scope and both variants read it, so `--redact` could not be
 * expressed in the pipeline at all: `reel:midday` rendered a full-fidelity board
 * and the assembler handed it to every variant. Enabling the free session
 * variant on top of that would have published the UNREDACTED board to the free
 * group — while preflight reported 0 fail, because preflight validates assets,
 * not what is inside the capture.
 *
 * A filename could carry this (`ui_midday_free_…`), and it does — but a filename
 * is the one thing in this pipeline that has proven unreliable three times now
 * (MKT-06's rename, MKT-16's `_pt_`, MKT-18's copied body). The tag is what makes
 * the assertion about the PIXELS rather than the path.
 */
export const REDACT_TAG = 'hm_reel_redacted';

/**
 * MKT-15 P2 — container tag recording that a capture is the PUBLIC cut
 * (redacted AND relabelled). Written now so every public body carries it from
 * day one; the MKT-16 public assembler must assert it the same way the free
 * session kinds assert REDACT_TAG — a redacted-but-not-relabelled body posing
 * as public would carry tier-1 vocabulary onto a public feed.
 */
export const PUBLIC_TAG = 'hm_reel_public';

/**
 * MKT-63 — container tag carrying WHERE THE STRIKE LANDS: seconds into the
 * BODY at which the first featured hold begins, written by the renderer ONLY
 * when that hold is a STRAIGHT MATCH row. Same argument as the tags above —
 * the offset is a property of the pixels (the beat plan varies day to day:
 * the pan drops on first-viewport days, verify_midday adds the cover-lift),
 * and only the body knows its own plan. Absent tag = no straight featured
 * (or a pre-MKT-63 body) = no strike; the lenient direction is safe because
 * the strike is an ornament, never data.
 */
export const STRIKE_TAG = 'hm_strike_at';
/**
 * MKT-86 — container tag naming the STATE of the first featured hold when that
 * hold is a STRAIGHT row (the same condition as STRIKE_TAG; written together).
 * The verify assembler renders the "STRAIGHT MATCH · <STATE>" stamp from it on
 * verify / verify_midday and IGNORES it on the public cut (tier 1 forbids
 * state names). Read from the ledger row's own attribution text ("Drew 054 in
 * WI midday") at layout time, before any public sweep. Absent = no straight
 * featured / pre-MKT-86 body = no stamp.
 */
export const STRAIGHT_STATE_TAG = 'hm_straight_state';
/**
 * MKT-88 — container tag carrying the day's TRIPLE BOARD SIGNAL digits
 * ("5-7-3", or "5-7-3|1-2-3" on a two-triple day) on a full-fidelity slate
 * body whose grid still and triple modal BURN (scripts/reel-triple.ts).
 * Written beside the date tag by render-allday-body.ts, never on a redacted
 * or public capture. The assembler only NOTEs it (no overlay rides on it) —
 * the fire is in the pixels; the tag is how a body says it carries them.
 */
export const TRIPLE_TAG = 'hm_triple';
/** MKT-75: the verify body's own landed count for the ALL-DAY board it shows,
 *  as "N of M" (snapshot flags cross-checked against adaptive_tracking in
 *  render-verify-slate). The cold-open assembler asserts it EQUALS the hook
 *  card's independently computed count (histories comboset match) and refuses
 *  to build otherwise — a receipts reel that contradicts itself in its first
 *  three seconds is the worst defect this product can ship. */
export const LANDED_TAG = 'hm_landed';

/**
 * MKT-79 — the record reel's stats travel INSIDE the body (and are copied onto
 * the final). Written by render-record-body from the ONE summary object that
 * also drove the pixels, so the assembler's count gate and the publisher's
 * caption slots read what was rendered, never a re-computation that could
 * drift (a caption saying "29 of 30" over a strip showing 28 is the defect
 * this closes). `hm_record_marks` is the number of gold tiles the renderer
 * actually painted, counted from its own tile state — a SECOND render of the
 * same source, asserted equal to `hm_record_days` (the count gate).
 */
export const RECORD_TAGS = {
  days: 'hm_record_days', of: 'hm_record_of', exact: 'hm_record_exact',
  juris: 'hm_record_juris', range: 'hm_record_range', marks: 'hm_record_marks',
  since: 'hm_record_since', until: 'hm_record_until',
} as const;

/** 9/21 additions (ENG-BOARD-FREEZE-01 P2-LINT + Stage 2 three-row):
 *  p2 = "1" when every board in the window was written before its cutoff (the
 *  body line took its "POSTED BEFORE THE DRAW" form), "0" otherwise with the
 *  failing keys in p2fail; layout = "classic" | "three_row"; rows = the
 *  per-board lit-day / straight counts ("allday:27/4|midday:19/1|evening:21/2")
 *  on a three-row body. Copied onto the final by recordExtraTagArgs. */
export const RECORD_EXTRA_TAGS = {
  p2: 'hm_record_p2', p2fail: 'hm_record_p2_fail', layout: 'hm_record_layout', rows: 'hm_record_rows',
} as const;
export interface RecordExtraTags { p2: '1' | '0'; p2fail: string; layout: 'classic' | 'three_row'; rows: string }
export function recordExtraTagArgs(t: RecordExtraTags): string {
  const esc = (v: string) => v.replace(/"/g, '');
  return ` -metadata ${RECORD_EXTRA_TAGS.p2}="${t.p2}" -metadata ${RECORD_EXTRA_TAGS.p2fail}="${esc(t.p2fail)}"` +
    ` -metadata ${RECORD_EXTRA_TAGS.layout}="${t.layout}" -metadata ${RECORD_EXTRA_TAGS.rows}="${esc(t.rows)}"`;
}
export function readRecordExtras(file: string): RecordExtraTags | null {
  try {
    const tag = (k: string) => execSync(`ffprobe -v error -show_entries format_tags=${k} -of default=nw=1:nk=1 "${file}"`).toString().trim();
    const p2 = tag(RECORD_EXTRA_TAGS.p2), layout = tag(RECORD_EXTRA_TAGS.layout);
    if (p2 !== '1' && p2 !== '0') return null;
    if (layout !== 'classic' && layout !== 'three_row') return null;
    return { p2, p2fail: tag(RECORD_EXTRA_TAGS.p2fail), layout, rows: tag(RECORD_EXTRA_TAGS.rows) };
  } catch { return null; }
}

export interface RecordStatsTags {
  days: number; of: number; exact: number; juris: number; marks: number;
  range: string; since: string; until: string;
}

/** ffmpeg -metadata args for the record tags (append with provenanceArgs). */
export function recordTagArgs(t: RecordStatsTags): string {
  return ` -metadata ${RECORD_TAGS.days}="${t.days}" -metadata ${RECORD_TAGS.of}="${t.of}"` +
    ` -metadata ${RECORD_TAGS.exact}="${t.exact}" -metadata ${RECORD_TAGS.juris}="${t.juris}"` +
    ` -metadata ${RECORD_TAGS.marks}="${t.marks}" -metadata ${RECORD_TAGS.range}="${t.range}"` +
    ` -metadata ${RECORD_TAGS.since}="${t.since}" -metadata ${RECORD_TAGS.until}="${t.until}"`;
}

/** The record stats recorded in `file`, or null when any tag is missing or
 *  malformed (a pre-MKT-79 file, or a muxer that dropped the tags). */
export function readRecordStats(file: string): RecordStatsTags | null {
  try {
    const tag = (k: string) => execSync(
      `ffprobe -v error -show_entries format_tags=${k} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    const n = (k: string) => { const v = parseInt(tag(k), 10); return Number.isFinite(v) ? v : NaN; };
    const days = n(RECORD_TAGS.days), of = n(RECORD_TAGS.of), exact = n(RECORD_TAGS.exact), juris = n(RECORD_TAGS.juris), marks = n(RECORD_TAGS.marks);
    const range = tag(RECORD_TAGS.range), since = tag(RECORD_TAGS.since), until = tag(RECORD_TAGS.until);
    if ([days, of, exact, juris, marks].some(v => !Number.isFinite(v))) return null;
    if (!range || !/^\d{4}-\d{2}-\d{2}$/.test(since) || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return null;
    return { days, of, exact, juris, marks, range, since, until };
  } catch {
    return null;
  }
}

/**
 * ffmpeg args that stamp `dateISO` into the output. Append before the path,
 * and do NOT pass a separate `-movflags` — this emits its own.
 *
 * `use_metadata_tags` IS LOAD-BEARING AND NON-OBVIOUS. The mp4 muxer only
 * writes keys from its own standard set and silently DROPS arbitrary ones, so
 * `-metadata hm_reel_date=…` alone produces a file with no tag, no warning and
 * exit 0. Caught in test: every body would have carried nothing, `readProvenance`
 * would have returned null forever, and `assertBodyDate` would have taken its
 * "untagged, warn and continue" path on every single run — a guard that reads
 * as present in the source and protects nothing. `+faststart` is re-declared
 * here because movflags is one combined option; splitting it across two flags
 * means the last one wins and the other is lost.
 */
/** REEL-OPEN-1: the match the reel opens on: the first featured row (a straight before a box). A public body records only which of the two. */
export const BEST_TAG = 'hm_best_match';
export interface BestMatch { straight: boolean; number?: string; drawn?: string; state?: string; session?: string }
export const bestTagArgs = (b: BestMatch | null, isPublic: boolean): string => {
  if (!b) return '';
  const v = [b.straight ? 'straight' : 'box', ...(isPublic ? [] : [b.number, b.drawn, b.state, b.session])].join('|');
  return BEST_RE.test(v) ? ` -metadata ${BEST_TAG}="${v}"` : '';
};
const BEST_RE = /^(straight|box)(?:\|(\d{3})\|(\d{3})\|([A-Za-z.,]{2,12})\|(midday|evening))?$/;
export function parseBest(v: string): BestMatch | null {
  const m = v.match(BEST_RE);
  return m ? { straight: m[1] === 'straight', number: m[2], drawn: m[3], state: m[4], session: m[5] } : null;
}
export function readBest(file: string): BestMatch | null {
  try { return parseBest(execSync(`ffprobe -v error -show_entries format_tags=${BEST_TAG} -of default=nw=1:nk=1 "${file}"`).toString().trim()); } catch { return null; }
}

export function provenanceArgs(dateISO: string, redacted = false, isPublic = false, strikeAt: number | null = null, landed: { landed: number; total: number } | null = null, straightState: string | null = null, triple: string | null = null): string {
  return `-movflags +faststart+use_metadata_tags -metadata ${DATE_TAG}="${dateISO}"` +
    ` -metadata ${REDACT_TAG}="${redacted ? '1' : '0'}"` +
    (isPublic ? ` -metadata ${PUBLIC_TAG}="1"` : '') +
    (strikeAt != null ? ` -metadata ${STRIKE_TAG}="${strikeAt.toFixed(2)}"` : '') +
    // MKT-86: only with a strike (same condition), only a code-shaped value.
    (strikeAt != null && straightState && /^[A-Za-z.,]{2,12}$/.test(straightState) ? ` -metadata ${STRAIGHT_STATE_TAG}="${straightState}"` : '') +
    // MKT-88: digits only on a full-fidelity body; a redacted body may carry
    // the lone "ring" (tile burns, digits withheld); a public body never.
    (triple && !isPublic && (redacted ? triple === 'ring' : /^\d-\d-\d(\|\d-\d-\d)*$/.test(triple)) ? ` -metadata ${TRIPLE_TAG}="${triple}"` : '') +
    (landed ? ` -metadata ${LANDED_TAG}="${landed.landed} of ${landed.total}"` : '');
}

/** MKT-86: the jurisdiction code of the first featured STRAIGHT hold recorded
 *  in `file`, or null (no straight featured / pre-MKT-86 body / unreadable).
 *  Shape-checked: a code is 2–12 chars of letters, dots and commas
 *  ("WI", "ME,NH,VT", "W.Canada"); anything else is treated as absent. */
export function readStraightState(file: string): string | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${STRAIGHT_STATE_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    return /^[A-Za-z.,]{2,12}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

/** MKT-91: the receipts count a public hook card recorded (hm_hook_verified /
 *  hm_hook_total, written by render-public-hook only on a counted card), or
 *  null (no-data / process card, fetch failure, unreadable). */
export function readHookCount(file: string): { verified: number; total: number } | null {
  try {
    const tag = (k: string) => execSync(`ffprobe -v error -show_entries format_tags=${k} -of default=nw=1:nk=1 "${file}"`).toString().trim();
    const verified = parseInt(tag('hm_hook_verified'), 10), total = parseInt(tag('hm_hook_total'), 10);
    return Number.isFinite(verified) && Number.isFinite(total) && total > 0 && verified <= total ? { verified, total } : null;
  } catch {
    return null;
  }
}

/** MKT-75: the "N of M" landed count a verify body recorded for its All-Day
 *  board, or null (pre-MKT-75 body / unreadable). */
export function readLanded(file: string): { landed: number; total: number } | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${LANDED_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    const m = out.match(/^(\d+) of (\d+)$/);
    if (!m) return null;
    const landed = parseInt(m[1], 10), total = parseInt(m[2], 10);
    return Number.isFinite(landed) && Number.isFinite(total) && total > 0 && landed <= total ? { landed, total } : null;
  } catch {
    return null;
  }
}

/** Body-relative strike offset (seconds) recorded in `file`, or null (no
 *  straight featured / pre-MKT-63 body / unreadable). Sanity-bounded: a body
 *  is 8–17s, so anything outside (0, 30) is treated as absent, not trusted. */
export function readStrikeAt(file: string): number | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${STRIKE_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    const v = parseFloat(out);
    return Number.isFinite(v) && v > 0 && v < 30 ? v : null;
  } catch {
    return null;
  }
}

/** MKT-88: the triple digits recorded in `file` ("5-7-3"…), or [] (no triple
 *  that day / redacted or public body / pre-MKT-88 body / unreadable). */
export function readTriple(file: string): string[] {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${TRIPLE_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    if (out === 'ring') return ['ring'];
    const parts = out ? out.split('|') : [];
    return parts.length && parts.every(p => /^\d-\d-\d$/.test(p)) ? parts : [];
  } catch {
    return [];
  }
}

/** The capture date recorded in `file`, or null if it carries no tag. */
export function readProvenance(file: string): string | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${DATE_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

/**
 * Assert a body was captured for the date about to be stamped on it.
 *
 * MISMATCH is fatal — that is a reel about to claim the wrong day, and there is
 * no reading of it that is safe to publish.
 *
 * MISSING is a warning, not an error, and deliberately so: bodies rendered
 * before this tag existed carry nothing, and hard-failing on them would break
 * a re-assembly of any earlier day for no safety gain. It degrades to exactly
 * the old behaviour, which is the correct floor. The warning names the fix so
 * the untagged population drains rather than becoming permanent.
 */
export function assertBodyDate(file: string, stampISO: string, rerunCmd: string): void {
  const captured = readProvenance(file);
  if (captured === null) {
    console.log(
      `NOTE: ${file.split('/').pop()} carries no ${DATE_TAG} tag (rendered before MKT-18) — ` +
      `cannot verify it was captured for ${stampISO}. Re-render to get the guarantee: ${rerunCmd}`,
    );
    return;
  }
  if (captured !== stampISO) {
    console.error(
      `ABORT: ${file.split('/').pop()} was captured for ${captured}, but this run would stamp it ${stampISO}.\n` +
      `       The reel would show ${captured}'s board under a ${stampISO} date chip. If the body was copied or\n` +
      `       renamed, delete it and render the real one: ${rerunCmd}`,
    );
    process.exit(1);
  }
}

/** '1' as recorded in `file`, or null if it carries no PUBLIC_TAG. */
export function readPublic(file: string): boolean | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${PUBLIC_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    return out === '1' ? true : null;
  } catch {
    return null;
  }
}

/**
 * MKT-16 — assert a body IS the public cut before a public kind consumes it.
 *
 * There is no lenient direction here at all: this is only ever called for a
 * kind that requires the public capture, and an absent tag means the file is
 * NOT one (the renderer has written PUBLIC_TAG on every public body since the
 * mode existed — there is no untagged-but-public generation to grandfather).
 * A redacted-but-not-relabelled body posing as public would carry tier-1
 * vocabulary onto a public feed, which is the failure this lane exists to
 * prevent. Callers assert redaction separately (the public cut is redact +
 * relabel; both tags must hold).
 */
export function assertBodyPublic(file: string, rerunCmd: string): void {
  if (readPublic(file) === true) return;
  console.error(
    `ABORT: ${file.split('/').pop()} carries no ${PUBLIC_TAG} tag, but this kind requires the PUBLIC\n` +
    `       (redacted + relabelled) capture. A non-public body here would put tier-1 vocabulary on a\n` +
    `       public feed. Render the public cut: ${rerunCmd}`,
  );
  process.exit(1);
}

/** '1' | '0' as recorded in `file`, or null if it carries no tag. */
export function readRedacted(file: string): boolean | null {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format_tags=${REDACT_TAG} -of default=nw=1:nk=1 "${file}"`,
    ).toString().trim();
    return out === '1' ? true : out === '0' ? false : null;
  } catch {
    return null;
  }
}

/**
 * Assert a body's redaction state matches what the kind about to consume it
 * requires.
 *
 * ⚠ THE MISSING-TAG CASE IS ASYMMETRIC ON PURPOSE, and that asymmetry is the
 * whole safety property. MKT-18 could treat an untagged body as "warn and
 * continue" because the worst case was an unverifiable date. Here the two
 * directions are not comparable:
 *
 *   • expected NOT redacted, tag missing → fine. Every body rendered before
 *     MKT-26 is a full-fidelity capture, so absence means exactly what the
 *     caller expects. Degrades to the old behaviour, which is the correct floor.
 *   • expected REDACTED, tag missing → FATAL. Absence means the body predates
 *     the tag, and every such body is full-fidelity. Warning and continuing here
 *     publishes the unredacted board to the free group, which is the failure
 *     this lane exists to prevent. There is no reading of an untagged body that
 *     is safe to treat as redacted.
 *
 * A tag that is present and WRONG is fatal in both directions — that is a body
 * whose pixels disagree with the kind consuming them.
 */
export function assertBodyRedaction(file: string, expected: boolean, rerunCmd: string): void {
  const actual = readRedacted(file);
  const name = file.split('/').pop();
  if (actual === expected) return;
  if (actual === null && !expected) {
    console.log(
      `NOTE: ${name} carries no ${REDACT_TAG} tag (rendered before MKT-26) — assuming full-fidelity, ` +
      `which is what every pre-MKT-26 body is. Re-render for the guarantee: ${rerunCmd}`,
    );
    return;
  }
  console.error(
    actual === null
      ? `ABORT: ${name} carries no ${REDACT_TAG} tag, but this kind requires a REDACTED body.\n` +
        `       An untagged body predates MKT-26 and is full-fidelity — assembling it would publish the\n` +
        `       board's digits to the free group. Render the redacted capture: ${rerunCmd}`
      : `ABORT: ${name} is ${actual ? 'REDACTED' : 'FULL-FIDELITY'}, but this kind requires a ` +
        `${expected ? 'REDACTED' : 'FULL-FIDELITY'} body.\n` +
        `       Render the right capture: ${rerunCmd}`,
  );
  process.exit(1);
}
