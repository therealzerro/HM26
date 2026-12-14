/**
 * MKT-107 — read a lottery's past-results text, pasted by the operator, into
 * bare facts: local date, draw name, three digits.
 *
 * The pasted text is used for COMPARISON ONLY (Ledger survey ruling 1b). It is
 * never stored in git, never published and never quoted. This module returns
 * our own rows and, for lines it could not read, only their line numbers.
 *
 * The parser is deliberately generic (39 different page layouts). It is safe to
 * be wrong: nothing it reads is trusted until it AGREES with a row we already
 * hold, and a disagreement is only ever shown, never applied on its own.
 */
export type Bucket = 'midday' | 'evening';
export interface ParsedDraw { date: string; bucket: Bucket | null; label: string; digits: string; line: number; assumed?: boolean }
export interface ParsedPaste { rows: ParsedDraw[]; unreadLines: number[]; dateRange: [string, string] | null }

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const iso = (y: number, m: number, d: number): string | null => {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** Find one date in a line. Returns the date and the line with the date removed. */
function takeDate(line: string): { date: string | null; rest: string } {
  const tries: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, m => iso(+m[1], +m[2], +m[3])],
    [/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/, m => iso(+m[3], +m[1], +m[2])],
    [new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i'), m => iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2])],
    [new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${MONTH_RE})\\.?,?\\s+(\\d{4})\\b`, 'i'), m => iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1])],
  ];
  for (const [re, f] of tries) {
    const m = re.exec(line);
    if (m) { const date = f(m); if (date) return { date, rest: line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length) }; }
  }
  return { date: null, rest: line };
}

const SESSION_RE = /\b(morning|mid-?day|midi|daytime|day|noon|afternoon|matinee|evening|eve|soir|night|nite|late)\b/i;
export function bucketOf(word: string): Bucket {
  return /^(morning|mid-?day|midi|daytime|day|noon|afternoon|matinee)$/i.test(word) ? 'midday' : 'evening';
}

/** Things on a results line that are numbers but not the draw. */
function strip(line: string): string {
  return line
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*([ap]\.?m\.?)?/gi, ' ')          // clock times
    .replace(/[$€£]\s?[\d,.]+/g, ' ')                                        // prize amounts
    .replace(/\b(fireball|fire ball|wild ?ball|wild|sum it up!?|sum|bonus|multiplier|booster|plus|extra|lucky sum|green ball|draw(ing)?\s*(no\.?|number|#))\s*:?\s*#?\s*\d+/gi, ' ')
    .replace(/\b\d+\s*(winners?|tickets?|x)\b/gi, ' ');
}

type Tok = { t: 'session'; word: string } | { t: 'digits'; digits: string };
function tokens(rest: string): { toks: Tok[]; leftoverDigits: boolean } {
  const toks: Tok[] = [];
  let leftoverDigits = false;
  // Runs of single digits ("4 8 2", "4-8-2", "4, 8, 2"), session words, or other numbers.
  const re = new RegExp(`${SESSION_RE.source}|(?<![\\d.])\\d(?:\\s*[-,·•|]?\\s*\\d(?!\\d))+(?!\\d)|\\d+`, 'gi');
  const singles: string[] = [];
  let bare: string[] = [];
  let m: RegExpExecArray | null;
  const found: { kind: 'session' | 'run' | 'num'; text: string }[] = [];
  while ((m = re.exec(rest))) {
    if (SESSION_RE.test(m[0]) && !/\d/.test(m[0])) found.push({ kind: 'session', text: m[0] });
    else if (/^\d(\D+\d)+$/.test(m[0])) found.push({ kind: 'run', text: m[0].replace(/\D/g, '') });
    else found.push({ kind: 'num', text: m[0] });
  }
  const hasRun = found.some(f => f.kind === 'run');
  for (const f of found) {
    if (f.kind === 'session') { toks.push({ t: 'session', word: f.text }); continue; }
    if (f.kind === 'run') {
      const n = f.text.length;
      // 3 = one draw; 4 = a draw and its extra ball; 6 = two draws; 8 = two draws, each with an extra ball.
      if (n === 3 || n === 4) toks.push({ t: 'digits', digits: f.text.slice(0, 3) });
      else if (n === 6) { toks.push({ t: 'digits', digits: f.text.slice(0, 3) }, { t: 'digits', digits: f.text.slice(3, 6) }); }
      else if (n === 8) { toks.push({ t: 'digits', digits: f.text.slice(0, 3) }, { t: 'digits', digits: f.text.slice(4, 7) }); }
      else leftoverDigits = true;
      continue;
    }
    // A bare number: a draw only when it is exactly three digits and the line has no spaced-out run.
    if (f.text.length === 3 && !hasRun) bare.push(f.text);
    else if (f.text.length !== 1) leftoverDigits = leftoverDigits || f.text.length === 3;
    else singles.push(f.text);
  }
  if (bare.length && bare.length <= 4) {
    // Re-walk in order so session words stay attached to the right number.
    const out: Tok[] = [];
    for (const f of found) {
      if (f.kind === 'session') out.push({ t: 'session', word: f.text });
      else if (f.kind === 'num' && f.text.length === 3) out.push({ t: 'digits', digits: f.text });
    }
    return { toks: out, leftoverDigits };
  }
  if (bare.length > 4) leftoverDigits = true;
  return { toks, leftoverDigits };
}

export function parsePaste(text: string): ParsedPaste {
  const rows: ParsedDraw[] = [];
  const unreadLines: number[] = [];
  let curDate: string | null = null;
  let curSession: string | null = null;
  const lines = text.replace(/\r/g, '').replace(/\t/g, '  ').split('\n');
  lines.forEach((raw, i) => {
    const lineNo = i + 1;
    if (!raw.trim()) return;
    const { date, rest } = takeDate(strip(raw));
    if (date) { curDate = date; curSession = null; }
    const { toks, leftoverDigits } = tokens(rest);
    const draws = toks.filter(t => t.t === 'digits');
    if (!draws.length) {
      const s = toks.filter(t => t.t === 'session');
      if (s.length === 1 && !date) curSession = (s[0] as { word: string }).word;   // a heading such as "Midday"
      if (leftoverDigits) unreadLines.push(lineNo);
      return;
    }
    if (!curDate) { unreadLines.push(lineNo); return; }
    let lineSession: string | null = null;
    const labelled = toks.some(t => t.t === 'session');
    let n = 0;
    for (const t of toks) {
      if (t.t === 'session') { lineSession = t.word; continue; }
      const word = lineSession ?? (labelled ? null : curSession);
      if (word) rows.push({ date: curDate, bucket: bucketOf(word), label: word.toLowerCase(), digits: t.digits, line: lineNo });
      // One date, two unlabelled draws: the column order every results table uses is midday then evening.
      else if (!labelled && draws.length === 2) rows.push({ date: curDate, bucket: n === 0 ? 'midday' : 'evening', label: '', digits: t.digits, line: lineNo, assumed: true });
      else rows.push({ date: curDate, bucket: null, label: '', digits: t.digits, line: lineNo });
      n++;
      // "Midday 4 8 2 Evening 7 1 9": a label covers the one draw after it.
      if (labelled) lineSession = null;
    }
    if (leftoverDigits) unreadLines.push(lineNo);
  });
  const dates = rows.map(r => r.date).sort();
  return { rows, unreadLines, dateRange: dates.length ? [dates[0], dates[dates.length - 1]] : null };
}
