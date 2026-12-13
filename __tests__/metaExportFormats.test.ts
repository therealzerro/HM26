/**
 * The Meta export formats the operator pastes (2026-12-13 set). Every fixture
 * here is synthetic — same shape as the real downloads (quoted cells, padded
 * with empty columns, extra sections after the daily block), no real member.
 */
import { parseGroupInsights } from '@/lib/groupInsightsParser';
import { parsePageInsights } from '@/lib/pageInsightsParser';

const PAD = ',""'.repeat(18);

const FREE_GROUP = `"Date","Joined","Posted or Commented","Viewed","Posts","Comments","Reactions"${PAD}
"2026-10-14","5","2","153","19","2","10"${PAD}
"2026-10-15","0","4","163","19","1","7"${PAD}
"",""${PAD}
"Name","Value"${PAD}
"Monday","22"${PAD}
"Popular Times","12 AM","1 AM","2 AM"
"Monday","0","1","0"
"Posts","Member","Comments","Reactions","Views","Link"${PAD}
"A post that runs
over two lines, with a comma","Example Member","2","4","143","https://www.facebook.com/groups/1/posts/2/"${PAD}
"12/1 note","Example Member","0","1","28","https://www.facebook.com/groups/1/posts/3/"${PAD}
"Age Range","Women","% Women","Men","% Men","Custom Gender","% Custom Gender"${PAD}
"25-34","53","7.5%","37","5.2%","0","0%"${PAD}
"Top Cities","Value"${PAD}
"Example City, NY","86"${PAD}
"Name","Value"${PAD}
"United States","618"${PAD}
"Admin","Posts approved","Posts declined","Posts removed","Participants Approved","Participants Declined"${PAD}
`;

const PRO_GROUP = `"Date","Total Members","Pending Members","Approved Member Requests","Declined Member Requests","Posts","Comments","Reactions","Active Members"${PAD}
"2026-10-14","54","0","0","0","5","1","0","24"${PAD}
"2026-12-10","45","1","0","0","5","0","1","9"${PAD}
"",""${PAD}
"Popular Days","Posts, Comments and Reactions"${PAD}
"Monday","5"${PAD}
"Popular Times","12 AM","1 AM"
"Monday","0","0"
"Posts","Member","Comments","Reactions","Views","Link"${PAD}
"A brief — posted.
Second line.","Example Member","3","1","21","https://www.facebook.com/groups/x/posts/1/"${PAD}
"Admin","Posts approved","Posts declined","Posts removed","Requests approved","Requests declined"${PAD}
`;

const block = (title: string, rows: [string, number][]) =>
  `sep=,\n"${title}"\n"Date","Primary"\n` + rows.map(([d, v]) => `"${d}T00:00:00","${v}"`).join('\n') + '\n';
const PAGE = [
  block('Views', [['2026-10-15', 16100], ['2026-10-16', 16681]]),
  block('Viewers', [['2026-10-15', 1905], ['2026-10-16', 2829]]),
  block('Content interactions', [['2026-10-15', 110], ['2026-10-16', 0]]),
  block('Facebook visits', [['2026-10-15', 64], ['2026-10-16', 43]]),
  block('Facebook follows', [['2026-10-15', 4], ['2026-10-16', 1]]),
];

describe('free group export', () => {
  const r = parseGroupInsights(FREE_GROUP);
  it('reads the daily block and nothing else', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.contributors).toEqual([]);
    expect(r.daily).toEqual([
      { day: '2026-10-14', total_members: null, pending_members: 0, approved_requests: 0, declined_requests: 0, posts: 19, comments: 2, reactions: 10, active_members: 153, joined: 5, engaged_members: 2 },
      { day: '2026-10-15', total_members: null, pending_members: 0, approved_requests: 0, declined_requests: 0, posts: 19, comments: 1, reactions: 7, active_members: 163, joined: 0, engaged_members: 4 },
    ]);
  });
  it('never emits a post author or post text', () => {
    expect(JSON.stringify(r)).not.toMatch(/Example Member|two lines|Example City/);
  });
});

describe('pro group export', () => {
  const r = parseGroupInsights(PRO_GROUP);
  it('reads the daily block with member totals', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.contributors).toEqual([]);
    expect(r.daily.map(d => [d.day, d.total_members, d.pending_members, d.active_members, d.joined])).toEqual([
      ['2026-10-14', 54, 0, 24, null],
      ['2026-12-10', 45, 1, 9, null],
    ]);
    expect(JSON.stringify(r)).not.toMatch(/Example Member/);
  });
});

describe('page exports (five daily blocks)', () => {
  it('each block parses alone into its own column', () => {
    const cols = ['media_views', 'viewers_unique', 'content_interactions', 'page_visits', 'follows_new'];
    PAGE.forEach((txt, i) => {
      const r = parsePageInsights(txt);
      expect(r.errors).toEqual([]);
      expect(r.warnings).toEqual([]);
      expect(r.skipped).toEqual([]);
      expect(r.metrics).toEqual([cols[i]]);
      expect(r.days).toHaveLength(2);
    });
  });
  it('all five pasted together merge into one row per day', () => {
    const r = parsePageInsights(PAGE.join('\n\n'));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.days).toEqual([
      { day: '2026-10-15', media_views: 16100, viewers_unique: 1905, content_interactions: 110, page_visits: 64, follows_new: 4 },
      { day: '2026-10-16', media_views: 16681, viewers_unique: 2829, content_interactions: 0, page_visits: 43, follows_new: 1 },
    ]);
  });
  it('the by-type "Views" table (no Date header) is still skipped', () => {
    const r = parsePageInsights(`sep=,\n"Views"\n"Reels","Links","Photo"\n"169467","127148","10895"\n\n` + PAGE[1]);
    expect(r.skipped).toContain('Views');
    expect(r.metrics).toEqual(['viewers_unique']);
    expect(r.days.every(d => d.media_views === undefined)).toBe(true);
  });
});
