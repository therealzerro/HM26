/**
 * CTA-2 item 9: the shareable picture of ONE graded board: all six tiles, every stamp and its state, the date, the site's name.
 * From a real graded board only: the whole board is open to this member AND to everyone, its results are in, and it was on time.
 * Anything else, or any doubt about the times, gives null and no button. No total is printed (R-A) and no tile is left out.
 */
import { SEARCH_SITE_HOST } from '@/constants/searchSite';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { fmtShort, freeReleased, type BoardRow, type BoardTime, type MatchRow, type ResultRow, type Scope } from './memberData';
import { darkColors } from '@/lib/theme/palettes';
import { MATCH_WORDS, matchLook, drawOf, gradedOn, onTime, sawTiles, stripOrder, type MatchType } from './memberMatch';

export interface BoardPicture {
  title: string; date: string; file: string;
  tiles: { digits: string; type: MatchType | null; word: string }[];
  lines: { digits: string; type: MatchType; places: string }[];
  foot: string; site: string;
}
export const PICTURE_COPY = { share: 'Share this board', saved: 'Picture saved.', failed: 'Could not make the picture. Try again.', foot: 'Posted before its draws. Past results, not a forecast. 18+' } as const;

export interface PictureRows { boards: readonly BoardRow[]; matches: readonly MatchRow[]; results: readonly Pick<ResultRow, 'date_et' | 'session'>[]; times: readonly BoardTime[] | null }
export function boardPicture(scope: Scope, date: string, rows: PictureRows, nowMs: number): BoardPicture | null {
  const { open, tiles } = sawTiles(scope, date, rows.boards, rows.matches);
  if (!open || !freeReleased(scope, date, nowMs) || !gradedOn(scope, date, rows.results) || onTime({ slate_date: date, scope }, rows.times) !== true) return null;
  const mine = stripOrder(rows.matches.filter(m => m.scope === scope && m.slate_date === date));
  const keys = [...new Set(mine.map(m => `${m.match_type}|${m.posted_order}`))];
  return {
    title: C.board[scope], date: `${fmtShort(date)}, ${date.slice(0, 4)}`, file: `hitmaster-${scope}-${date}.png`,
    tiles: tiles.map(t => ({ digits: t.digits as string, type: t.match?.match_type ?? null, word: t.match ? MATCH_WORDS[t.match.match_type].stamp : '' })),
    lines: keys.map(k => { const [type, posted] = k.split('|') as [MatchType, string]; return { digits: posted, type, places: mine.filter(m => m.match_type === type && m.posted_order === posted).map(drawOf).join(', ') }; }),
    foot: PICTURE_COPY.foot, site: SEARCH_SITE_HOST,
  };
}

/** Words into lines no wider than `max`. Pure: the caller measures. */
export function wrapWords(text: string, max: number, width: (t: string) => number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && width(next) > max) { out.push(line); line = w; } else line = next; }
  return line ? [...out, line] : out;
}

const W = 1080, PAD = 72, FILL: Record<MatchType, string> = { straight: matchLook('straight', darkColors).fill, box: matchLook('box', darkColors).fill }, SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
/** Draws it in the browser. At least 1080 x 1350; a board with many stamps gets a taller picture, never a shorter list. */
export async function drawBoardPicture(p: BoardPicture): Promise<Blob> {
  const c = document.createElement('canvas'), g = c.getContext('2d'); if (!g) throw new Error(PICTURE_COPY.failed);
  const body = `500 34px ${SANS}`, left = PAD + 190;
  g.font = body;
  const lines = p.lines.map(l => ({ ...l, rows: wrapWords(l.places, W - PAD - left, t => g.measureText(t).width) }));
  const listTop = 890, listH = lines.reduce((n, l) => n + 44 + l.rows.length * 44 + 18, 0), H = Math.max(1350, listTop + listH + 170);
  c.width = W; c.height = H;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1E1B4B'); bg.addColorStop(1, '#0A0A14'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const text = (t: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = 'left') => { g.font = font; g.fillStyle = fill; g.textAlign = align; g.fillText(t, x, y); };
  text('HitMaster ZK6', PAD, 118, `800 40px ${SANS}`, '#FBBF24');
  text(p.title, PAD, 212, `900 76px ${SANS}`, '#FFFFFF'); text(p.date, PAD, 276, `600 42px ${SANS}`, '#D6CFEA');
  const gap = 24, tw = (W - 2 * PAD - 2 * gap) / 3, th = 236;
  p.tiles.forEach((t, i) => {
    const x = PAD + (i % 3) * (tw + gap), y = 330 + Math.floor(i / 3) * (th + gap), ink = t.type ? '#0A0613' : '#B9B0D0';
    g.beginPath(); g.roundRect(x, y, tw, th, 28); g.fillStyle = t.type ? FILL[t.type] : 'rgba(255,255,255,0.06)'; g.fill();
    if (!t.type) { g.lineWidth = 3; g.strokeStyle = 'rgba(167,139,250,0.55)'; g.stroke(); }
    text(t.digits, x + tw / 2, y + (t.word ? 136 : 154), `900 104px ${MONO}`, ink, 'center'); if (t.word) text(t.word.toUpperCase(), x + tw / 2, y + 194, `800 26px ${SANS}`, t.type ? ink : '#D6CFEA', 'center');
  });
  let y = listTop;
  for (const l of lines) {
    text(l.digits, PAD, y + 34, `900 48px ${MONO}`, '#FFFFFF'); text(MATCH_WORDS[l.type].stamp, left, y + 30, `800 30px ${SANS}`, FILL[l.type]);
    l.rows.forEach((r, i) => text(r, left, y + 76 + i * 44, body, '#F4F2FF')); y += 44 + l.rows.length * 44 + 18;
  }
  text(p.foot, PAD, H - 108, `500 28px ${SANS}`, '#C9C5E6'); text(p.site, PAD, H - 56, `800 40px ${SANS}`, '#FFFFFF');
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error(PICTURE_COPY.failed))), 'image/png'));
}

/** The phone's own share sheet when it takes a picture; a download otherwise. */
export async function sharePicture(p: BoardPicture): Promise<'shared' | 'saved' | 'closed'> {
  const blob = await drawBoardPicture(p), file = new File([blob], p.file, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e: any) { if (e?.name === 'AbortError') return 'closed'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = p.file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'saved';
}
