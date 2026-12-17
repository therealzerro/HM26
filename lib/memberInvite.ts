/**
 * CTA-2 item 9: member invites. The link is the web app's own sign-in page with ?src=inv_<code>; the tag rides on the sign-up itself
 * (member_signup_source), so only a NEW account counts. The server counts the friend's days and gives both months
 * (supabase/migrations/2026_12_17_cta2_invites.sql). Never tied to plays or matches.
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { memberRpc } from './memberData';

export interface Invite { tag: string; joined: number; months: number; waiting: number }
export const getInvite = (s: MemberSession, d: Deps = defaultDeps()) => memberRpc<Invite>(s, 'member_invite', {}, d);
/** Once as the app opens. An invited friend's day is counted; a month that waits may start. Says nothing on any failure. */
export const inviteDay = (s: MemberSession, d: Deps = defaultDeps()): Promise<unknown> => memberRpc(s, 'member_invite_day', {}, d).catch(() => null);

export const inviteLink = (origin: string, tag: string): string => `${origin}/sign-in?mode=create&src=${tag}`;

export const INVITE_COPY = {
  title: 'Invite a friend',
  body: 'When a friend makes an account with your link and opens the app on 3 separate days, you both get one free Pro month.',
  limit: 'Up to 12 free months in a year. New accounts only.',
  copy: 'Copy my link', copied: 'Link copied.', share: 'Share my link', failed: 'Could not copy. Press and hold the link to copy it.',
  message: 'HitMaster ZK6: past draws, three boards of six numbers a day, and every match stamped. Make a free account with my link:',
  joined: 'Friends joined: {n}', months: 'Free months earned: {n}',
  waiting: 'A free month is kept for you. It starts when your current Pro ends.',
} as const;
