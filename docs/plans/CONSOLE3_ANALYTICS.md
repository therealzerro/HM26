# CONSOLE-3 D: Google Analytics in the console (PLAN ONLY, nothing built)

**Way 3 was built 2026-12-18 on `console-visits` (Growth, Visits). Ways 1 and 2 are not built.**

Ledger 12/17 9:45 PM: "He wants the numbers inside the console. Reading them needs a credential from Google, and the standing rule on keys holds: none made or added unless he does it himself. So write the plan, do not build it."

## What he would see (Growth, a new section "Visits")

- Visits by day, last 28 days, for the site, the join page and the web app sign-in.
- Where visitors came from: Facebook, search, direct, other.
- The steps: visit, join click, sign-in, Pro offer click. Each step as a count and as a share of the step before.
- Top pages, and by device (phone, tablet, desktop).
- Beside each Google count, our own count for the same step from our tables (accounts made, signed in, Pro week started, paid), so the two can be read together. Ours stay the record.

## Three ways to get there

| Way | What it asks of the operator | For | Against |
|---|---|---|---|
| 1. Google's read API through a server function | In Google Cloud: make a project, turn on the Analytics Data API, make a service account, download its key. In Analytics: add that account as a Viewer on the property. Store the key himself as a function secret (a name such as `GA_READ_KEY`). Then his yes to one function deploy and one console publish. | The numbers sit inside the console in our own layout, next to our own counts. Read-only. The key never reaches the browser. | A long-lived key to look after. About 20 minutes of set-up in two Google screens. One more function. Google limits how many reads a day; the screen would read on open and on Refresh only. |
| 2. An embedded Google report (Looker Studio) | Build one report in Looker Studio from the property and share it. | No key in our code at all. | The console's rules refuse every frame and every outside script, by design. Opening them for Google weakens the one page that can change members. A shared report link is also readable by anyone who has it unless he limits it to his Google account, and then the frame asks him to sign in to Google inside the console. Not recommended. |
| 3. A link out, with our own counts beside it | Nothing. | No key, no new function, no change to the console's rules. Ships in an hour. | The Google numbers are one tap away, not on the screen. |

## Recommendation

Start with way 3 now: a "Visits" section in Growth with our own funnel counts and one button that opens the Google Analytics report in a new tab. It needs nothing from him.

Then way 1 when he has 20 minutes for the Google set-up, because it is the only way that puts Google's numbers on the screen without opening the console to outside frames. Way 2 is not recommended.

## What stays true in all three

- No analytics tag on the console itself. The build already stops if the script holds one, and a test holds that.
- No member data goes to Google: no email, no account id, nothing typed.
- The console's own counts stay from our tables. Google's are shown as Google's.
- No timer: the numbers are read when the section is opened or Refresh is tapped.

## What a build of way 1 would be (not built)

- A function `console-visits`: operator check first, as every console function; reads the property with the stored key; returns counts only.
- A section in Growth. Sample rows in the sample build.
- Tests: the function sends only a read request, to Google's reporting address only; the key's name appears in no file the browser loads; the console page still refuses frames and outside scripts.
