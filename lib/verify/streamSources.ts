/**
 * MKT-107 — where each draw stream's results are published by the lottery
 * itself (source survey of 2026-12-13, docs/mkt107_source_survey.md).
 *
 * `url` is the page the OPERATOR opens and copies from. Nothing in this repo
 * fetches these pages (Ledger survey ruling 1: automated fetch only where the
 * terms clearly permit reuse — today that is New York's open data alone).
 * `blocked` = the lottery's site refused the survey's request; the operator's
 * own browser is the only way in, and nothing here ever retries around it.
 */
export interface StreamSource { code: string; name: string; url: string; note?: string; blocked?: boolean; automated?: boolean }

/** Ledger's opening order (survey rulings, CADENCE), then the rest. */
export const STREAM_SOURCES: StreamSource[] = [
  { code: 'NY', name: 'New York', url: 'https://data.ny.gov/d/hsys-3def', automated: true, note: 'State open data (terms permit reuse). Results page: https://nylottery.ny.gov/draw-game?game=numbers' },
  { code: 'GA', name: 'Georgia', url: 'https://www.galottery.com/en-us/winning-numbers.html', note: 'Three draws a day: Midday, Evening, Night. Evening and Night are both our evening.' },
  { code: 'FL', name: 'Florida', url: 'https://floridalottery.com/games/draw-games/pick-3', note: 'The page links the lottery\'s own history PDF; copy rows from it.' },
  { code: 'TX', name: 'Texas', url: 'https://www.texaslottery.com/export/sites/lottery/Games/Pick_3/Winning_Numbers/index.html', note: 'Four draws: Morning and Day are our midday; Evening and Night are our evening.' },
  { code: 'OH', name: 'Ohio', url: 'https://www.ohiolottery.com/winning-numbers' },
  { code: 'NJ', name: 'New Jersey', url: 'https://www.njlottery.com/en-us/drawgames/pick3.html', note: 'Use "View previous drawings" on that page.' },
  { code: 'PA', name: 'Pennsylvania', url: 'https://www.palottery.pa.gov/Draw-Games/Winning-Numbers-History.aspx', note: 'Choose PICK 3 Day, then PICK 3 Evening.' },
  { code: 'NC', name: 'North Carolina', url: 'https://nclottery.com/pick3-past-draws', blocked: true },
  { code: 'MI', name: 'Michigan', url: 'https://www.michiganlottery.com/number-tools?SELECTED_GAME=daily-3&SELECTED_TOOL=PAST_RESULTS' },
  { code: 'IL', name: 'Illinois', url: 'https://www.illinoislottery.com/dbg/results/pick3', blocked: true },
  { code: 'VA', name: 'Virginia', url: 'https://www.valottery.com/data/draw-games/pick3' },
  { code: 'SC', name: 'South Carolina', url: 'https://www.sceducationlottery.com/Games/Pick3' },
  { code: 'TN', name: 'Tennessee', url: 'https://tnlottery.com/games/draw-games/cash-3', blocked: true, note: 'Three draws a day: Morning and Midday are our midday.' },
  { code: 'AR', name: 'Arkansas', url: 'https://www.myarkansaslottery.com/games/cash-3' },
  { code: 'AZ', name: 'Arizona', url: 'https://www.arizonalottery.com/draw-games/pick-3/', blocked: true },
  { code: 'CA', name: 'California', url: 'https://www.calottery.com/draw-games/daily-3', blocked: true },
  { code: 'CO', name: 'Colorado', url: 'https://www.coloradolottery.com/en/games/pick3/drawings/', note: 'Site terms forbid automated access: paste only.' },
  { code: 'CT', name: 'Connecticut', url: 'https://ctlottery.com/winning/all-winning-numbers?game=play3&show=1', note: 'Site terms forbid automated access: paste only.' },
  { code: 'DC', name: 'District of Columbia', url: 'https://dclottery.com/winning-numbers/past-draw-numbers?game=10', note: 'Three draws a day.' },
  { code: 'DE', name: 'Delaware', url: 'https://www.delottery.com/Winning-Numbers/Search-Winners', note: 'Pick the year and month, game Play 3. The yearly file is too stale; use the results page.' },
  { code: 'IA', name: 'Iowa', url: 'https://www.ialottery.com/Pages/Games-Online/Pick3Win.aspx', note: 'Evening page. Midday: https://www.ialottery.com/Pages/Games-Online/Pick3MWin.aspx . Site terms forbid automated access: paste only.' },
  { code: 'ID', name: 'Idaho', url: 'https://www.idaholottery.com/drawgame/history/pick-3' },
  { code: 'IN', name: 'Indiana', url: 'https://hoosierlottery.com/Games/draw/past-game-results/13', note: 'The page reaches back 180 days only.' },
  { code: 'KS', name: 'Kansas', url: 'https://www.kslottery.com/pick3/' },
  { code: 'KY', name: 'Kentucky', url: 'https://www.kylottery.com/apps/draw_games/pastwinning.html?game=16' },
  { code: 'LA', name: 'Louisiana', url: 'https://louisianalottery.com/draw-games/pick-3/' },
  { code: 'ME,NH,VT', name: 'Tri-State (Maine, New Hampshire, Vermont)', url: 'https://www.mainelottery.com/games/pickThreeHistory.shtml', note: 'Maine\'s page carries the shared draw.' },
  { code: 'MN', name: 'Minnesota', url: 'https://www.mnlottery.com/winning-numbers/' },
  { code: 'MO', name: 'Missouri', url: 'https://lottery.mo.gov/pick3/pick3.jsp', blocked: true },
  { code: 'MS', name: 'Mississippi', url: 'https://www.mslottery.com/browse-winning-numbers/?game=csh3' },
  { code: 'NE', name: 'Nebraska', url: 'https://nelottery.com/lotto-detail?gamename=Pick+3' },
  { code: 'NM', name: 'New Mexico', url: 'https://www.nmlottery.com/drawings/drawing-results/', note: 'The lottery calls the game Pick 3 Plus.' },
  { code: 'OK', name: 'Oklahoma', url: 'https://oklottery.com/games/draw-games/pick-3', note: 'We hold the evening draw only. A midday draw on the page will show as "not on our record"; it is not imported here.' },
  { code: 'ON', name: 'Ontario', url: 'https://www.olg.ca/en/lottery/play-pick-3/past-results.html' },
  { code: 'QC', name: 'Quebec', url: 'https://loteries.lotoquebec.com/en/lotteries/la-quotidienne-resultats' },
  { code: 'W.Canada', name: 'Western Canada (Alberta, Saskatchewan, Manitoba)', url: 'https://lottospot.ca/draw-games/results' },
  { code: 'WA', name: 'Washington', url: 'https://www.walottery.com/WinningNumbers/PastDrawings.aspx?gamename=pick3' },
  { code: 'WI', name: 'Wisconsin', url: 'https://www.wilottery.com/winners/draw-history?game=pick-3' },
  { code: 'WV', name: 'West Virginia', url: 'https://wvlottery.com/games/draw-games/daily-3' },
];

export const sourceFor = (code: string) => STREAM_SOURCES.find(s => s.code.toLowerCase() === code.toLowerCase());
/** histories.source for a verified row: official_<code>, lower case, letters and digits only. */
export const officialSource = (code: string) => `official_${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
