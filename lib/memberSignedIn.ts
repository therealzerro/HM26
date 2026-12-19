/**
 * After a sign-in (the old link form, the 8c tap, or the 8c typed code): one way on, shared by /auth-callback and /sign-in.
 */
import { router } from 'expo-router';
import { getHomeStream, getSession, saveSession, type MemberSession } from './memberAuth';
import { pendingGift } from './memberGift';
import { pro7Address, type Pro7From } from './pro7';
import { countVisitEvent } from './visitCount';
import { MEMBER_HOME, WEB_MEMBER, forgetAsked, markSeen, takeNext } from './webMember';

/** Store the session, then on to the claim, the first-time state pick, or where the visitor was going. */
export async function finishSignIn(s: MemberSession, claim: string | null, live: () => boolean = () => true, offer: Pro7From | null = null): Promise<void> {
  await saveSession(s);
  countVisitEvent('sign_in_complete');   // GA-1: the name only; off unless the operator's switch is on
  forgetAsked(); // MAIL-DELAY-1: signed in, so the address kept for a new link is not needed
  markSeen(); // this browser has an account now: the sign-in page opens on "Sign in" next time
  if (claim) { if (live()) router.replace(`/claim?k=${claim}` as never); return; }
  if (WEB_MEMBER && pendingGift()) { if (live()) router.replace('/gift' as never); return; }   // GIFT-PRO-1: the gift first; its screen goes on to the state pick
  if (WEB_MEMBER && offer) { if (live()) router.replace(pro7Address(offer) as never); return; }   // PRO7-1: the 7 days first; its screen goes on to the state pick
  // P5.1: no state chosen yet = the first sign-in. Pick one, then the page the visitor came for (kept for MemberAccount), else Home. A failed look never holds up the sign-in.
  if (WEB_MEMBER && (await getHomeStream(s).catch(() => 'unknown')) === null) { if (live()) router.replace('/my-account?first=1' as never); return; }
  // M5: in the member build, back to the address the visitor asked for, else home.
  if (live()) router.replace((WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never);
}

/** LAUNCH-1 2a: a second tap on a used link, in a browser that is already signed in, goes in. No new link is needed. */
export async function inIfSignedIn(live: () => boolean = () => true, offer: Pro7From | null = null): Promise<boolean> {
  const here = await getSession().catch(() => null);
  if (here && live()) router.replace((WEB_MEMBER && offer ? pro7Address(offer) : WEB_MEMBER ? takeNext() ?? MEMBER_HOME : '/my-account') as never);
  return !!here;
}
