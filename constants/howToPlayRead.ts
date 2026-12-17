/**
 * LAUNCH-1 section 7: what was read on each lottery's OWN site for How to play (2026-12-16).
 * Play-type names are copied as the lottery writes them; no prize amount, price or odds is kept.
 * `read: false` = the page could not be read (blocked or script-rendered) or its terms bar automated reading:
 * the screen then shows the official link only (the agency's home address: the game page itself was not confirmed).
 * Read 2026-12-16 with a page reader that summarizes the page: the names are as it returned them from the lottery's own page.
 * Not read: AZ, IL, NC, TN (refused the reader), IA (server error), KY, OH, QC, WV, OK (script-rendered), W.Canada (its page now
 * redirects to another domain, not confirmed as theirs), NY (its terms bar automated access, not fetched). KS and SC: read, no play types named.
 * Second read 2026-12-17 (raw page, letter for letter): 21 of 24 match. AR: bot challenge, not read. WI: no answer, not read.
 * WA: the page writes "Straight/ Box" and "3-Way Straight/ Box", not as first read. Those three show the link only.
 */
export interface HowToPlayRead {
  url: string | null;
  home: string | null;
  playTypes: string[] | null;
  read: boolean;
  termsBarAutomated: boolean;
  /**
   * Second, separate read (Ledger 12/16 7:06 PM, change 1): the raw page fetched directly on 2026-12-17, no summarizer,
   * every name searched for letter for letter as a whole phrase. Names show ONLY on 'match' (every name found);
   * 'mismatch' (a name not found as written) and 'unreadable' (blocked or unreachable) fall back to link-only.
   * Absent = the first read found no names, so there was nothing to check.
   */
  secondRead?: 'match' | 'mismatch' | 'unreadable';
}

export const HOW_TO_PLAY_READ: Record<string, HowToPlayRead> = {
  "AR": { url: "https://www.myarkansaslottery.com/games/cash-3", home: "https://www.myarkansaslottery.com", playTypes: ["STRAIGHT", "3-WAY BOX", "6-WAY BOX", "3-WAY STRAIGHT/BOX", "6-WAY STRAIGHT/BOX", "3-WAY COMBO PLAY", "6-WAY COMBO PLAY"], read: true, termsBarAutomated: false, secondRead: 'unreadable' },
  "AZ": { url: null, home: "https://www.arizonalottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "CA": { url: "https://www.calottery.com/en/draw-games/daily-3", home: "https://www.calottery.com", playTypes: ["Straight", "Box", "Straight/Box"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "CO": { url: "https://www.coloradolottery.com/en/games/pick3/its-easy-to-play/", home: "https://www.coloradolottery.com", playTypes: ["Exact Order", "Any Order (6-Way)", "Any Order (two of the same number)", "Exact + Any Order", "Exact + Any Order (two of the same number)", "Front Pair", "Back Pair"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "CT": { url: "https://ctlottery.com/play3", home: "https://ctlottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Pairs", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "DC": { url: "https://dclottery.com/games/dc-3", home: "https://dclottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Front Pair", "Back Pair", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "DE": { url: "https://delottery.com/Drawing-Games/Play-3", home: "https://delottery.com", playTypes: ["Straight", "Box", "Front Pair", "Back Pair", "Straight/Box", "Combination"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "FL": { url: "https://floridalottery.com/games/draw-games/pick-3", home: "https://floridalottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Combo", "Front Pair", "Back Pair"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "GA": { url: "https://www.galottery.com/en-us/games/draw-games/cash-three.html", home: "https://www.galottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Combo", "1-Off", "Pairs"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "IA": { url: null, home: "https://ialottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "ID": { url: "https://www.idaholottery.com/games/draw/pick-3", home: "https://www.idaholottery.com", playTypes: null, read: true, termsBarAutomated: false },  // the page disagrees with itself (3-way / 4-way): names not shown
  "IL": { url: null, home: "https://www.illinoislottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "IN": { url: "https://www.hoosierlottery.com/games/draw/daily-3/", home: "https://www.hoosierlottery.com", playTypes: ["STRAIGHT", "1-OFF", "BOX", "COMBO", "WHEEL", "FRONT PAIR/BACK PAIR"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "KS": { url: "https://www.playonkansas.com/games/draw-games/pick-3", home: "https://www.kslottery.com", playTypes: null, read: true, termsBarAutomated: false },
  "KY": { url: null, home: "https://www.kylottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "LA": { url: "https://louisianalottery.com/draw-games/pick-3/", home: "https://louisianalottery.com", playTypes: ["Straight (Exact Order)", "Box (Any Order)", "Straight/Box", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "ME,NH,VT": { url: "https://www.mainelottery.com/games/pickThreeDailyNumbers.shtml", home: "https://www.mainelottery.com", playTypes: ["Straight", "Box 3-way", "Box 6-way", "Front Pair", "Back Pair", "Single Digit"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "MI": { url: "https://www.michiganlottery.com/games/daily-3", home: "https://www.michiganlottery.com", playTypes: ["Straight", "Box 6-Way", "Box 3-Way", "2-Way 6-Way Straight", "2-Way 3-Way Straight", "Wheel 6-Way", "Wheel 3-Way", "2-Way 6-Way Box", "2-Way 3-Way Box", "1-Off Straight", "1-Off"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "MN": { url: "https://www.mnlottery.com/games/lotto/pick-3/", home: "https://www.mnlottery.com", playTypes: ["First Digit", "Front Pair", "Back Pair", "Straight", "3-Way Box", "6-Way Box", "Straight/3-Way Box", "Straight/6-Way Box"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "MO": { url: "https://www.molottery.com/pick3/pick3.jsp", home: "https://www.molottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Front Pair", "Back Pair", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "MS": { url: "https://www.mslottery.com/games/cash-3/", home: "https://www.mslottery.com", playTypes: ["Exact Order", "Six-Way Combination", "Three-Way Combination", "Exact Order / Six-Way Any Order", "Exact Order/Three-Way Any Order", "Six-Way Any Order", "Three-Way Any Order"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "NC": { url: null, home: "https://nclottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "NE": { url: "https://nelottery.com/lotto-detail?gamename=Pick+3", home: "https://nelottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "NJ": { url: "https://www.njlottery.com/en-us/drawgames/pick3.html", home: "https://www.njlottery.com", playTypes: ["Straight", "Box", "3-Way Box", "6-Way Box", "Straight/Box", "Wheel", "3-Way Wheel", "6-Way Wheel", "Front Pair", "Back Pair", "Split Pair"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "NM": { url: "https://www.nmlottery.com/games/pick-3-plus/how-to-play-pick-3-plus/", home: "https://www.nmlottery.com", playTypes: ["Straight", "Box", "Straight/Box", "Combo", "Front Pair", "Back Pair"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "NY": { url: null, home: "https://nylottery.ny.gov", playTypes: null, read: false, termsBarAutomated: false },
  "OH": { url: null, home: "https://www.ohiolottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "OK": { url: null, home: "https://oklottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "ON": { url: "https://www.olg.ca/en/lottery/play-pick-3/how-to-play.html", home: "https://www.olg.ca", playTypes: ["Straight Play", "Box Play"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "PA": { url: "https://www.palottery.pa.gov/Draw-Games/PICK-3.aspx", home: "https://www.palottery.pa.gov", playTypes: ["Straight", "Box", "Straight / Box", "Super Straight", "Front Pair", "Back Pair"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "QC": { url: null, home: "https://loteries.lotoquebec.com", playTypes: null, read: false, termsBarAutomated: false },
  "SC": { url: "https://www.sceducationlottery.com/Games/HowToPlay", home: "https://www.sceducationlottery.com", playTypes: null, read: true, termsBarAutomated: false },
  "TN": { url: null, home: "https://tnlottery.com", playTypes: null, read: false, termsBarAutomated: false },
  "TX": { url: "https://www.texaslottery.com/export/sites/lottery/Games/Pick_3/index.html", home: "https://www.texaslottery.com", playTypes: ["Exact Order", "Any Order", "Exact/Any Order", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "VA": { url: "https://www.valottery.com/data/draw-games/pick3", home: "https://www.valottery.com", playTypes: ["Exact Order", "Any Order", "50/50", "Combo"], read: true, termsBarAutomated: false, secondRead: 'match' },
  "W.Canada": { url: null, home: "https://www.wclc.com", playTypes: null, read: false, termsBarAutomated: false },
  "WA": { url: "https://www.walottery.com/JackpotGames/Pick3.aspx", home: "https://www.walottery.com", playTypes: ["Straight", "Box", "3-Way Box", "Straight/Box", "3-Way Straight/Box", "Front Pair", "Back Pair", "Superbox", "3-Way Superbox"], read: true, termsBarAutomated: false, secondRead: 'mismatch' },
  "WI": { url: "https://www.wilottery.com/games/pick-3", home: "https://www.wilottery.com", playTypes: ["Straight", "Box", "Straight/Box"], read: true, termsBarAutomated: false, secondRead: 'unreadable' },
  "WV": { url: null, home: "https://wvlottery.com", playTypes: null, read: false, termsBarAutomated: false },
};
