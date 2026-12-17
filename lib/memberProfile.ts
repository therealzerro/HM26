/**
 * PROFILE-1 (Ledger 12/17 2:35 AM ET): the Profile tab's data. Contact support, the account photo, member since, plan line.
 * The photo lives in a private bucket, one folder per account; only the member reads it, by a signed address that lasts an hour.
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { PROFILE_COPY as P, type SupportTopic } from '@/constants/profileCopy';
import type { ProWeek } from './proWeek';

export const PHOTO_BUCKET = 'member-photos';
export const PHOTO_MAX_IN = 5 * 1024 * 1024;   // what the member may choose
export const PHOTO_SIZE = 256;
export const photoPath = (userId: string) => `${userId}/photo`;
const auth = (s: MemberSession, d: Deps) => ({ apikey: d.anonKey, Authorization: `Bearer ${s.access_token}` });

export type SupportResult = { ok: true; email: string } | { ok: false; why: 'limit' | 'failed' };
export async function sendSupport(s: MemberSession, topic: SupportTopic, body: string, d: Deps = defaultDeps()): Promise<SupportResult> {
  const text = body.trim();
  if (!text || text.length > 1000) return { ok: false, why: 'failed' };
  try {
    const res = await d.fetch(`${d.url}/rest/v1/rpc/member_support_send`, { method: 'POST', headers: { ...auth(s, d), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_topic: topic, p_body: text }) });
    if (!res.ok) return { ok: false, why: 'failed' };
    const r = (await res.json()) as { ok?: boolean; limit?: boolean; email?: string | null };
    if (r?.ok) return { ok: true, email: r.email ?? s.email ?? '' };
    return { ok: false, why: r?.limit ? 'limit' : 'failed' };
  } catch { return { ok: false, why: 'failed' }; }
}

/** When the account was made (the sign-in service's own record). Null when it cannot be read. */
export async function accountCreatedAt(s: MemberSession, d: Deps = defaultDeps()): Promise<string | null> {
  try {
    const res = await d.fetch(`${d.url}/auth/v1/user`, { headers: auth(s, d) });
    if (!res.ok) return null;
    const u = (await res.json()) as { created_at?: string };
    return typeof u?.created_at === 'string' ? u.created_at : null;
  } catch { return null; }
}

/** "Member since December 2026". Pure. */
export const memberSince = (iso: string): string =>
  P.since.replace('{month}', new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', year: 'numeric' }));

/** The plan line. A running Pro week shows its end date. Pure. */
export function planLine(isPro: boolean, week: ProWeek | null | undefined): string {
  if (week?.until) return P.planTrial.replace('{date}', new Date(week.until).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }));
  return isPro ? P.planPro : P.planFree;
}

/** Up to two letters from the email's name part: "jo.smith@…" → "JS". Pure. */
export function initials(email: string | null | undefined): string {
  const name = (email ?? '').split('@')[0].replace(/[^A-Za-z0-9._-]/g, '');
  const parts = name.split(/[._-]+/).filter(Boolean);
  const out = parts.length >= 2 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return (out || '?').toUpperCase();
}
const SWATCH = ['#7C5CFF', '#14B8A6', '#F59E0B', '#EF4444', '#3B82F6', '#10B981', '#EC4899', '#8B5CF6'] as const;
/** A fixed color for the account, from its id. Pure. */
export function colorFor(userId: string): string {
  let h = 0; for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SWATCH[h % SWATCH.length];
}

/** A signed address for the member's own photo, or null when there is none. */
export async function photoUrl(s: MemberSession, d: Deps = defaultDeps()): Promise<string | null> {
  try {
    const res = await d.fetch(`${d.url}/storage/v1/object/sign/${PHOTO_BUCKET}/${photoPath(s.user_id)}`, { method: 'POST', headers: { ...auth(s, d), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) });
    if (!res.ok) return null;
    const r = (await res.json()) as { signedURL?: string; signedUrl?: string };
    const p = r.signedURL ?? r.signedUrl;
    return p ? `${d.url}/storage/v1${p.startsWith('/') ? '' : '/'}${p}` : null;
  } catch { return null; }
}

export async function savePhoto(s: MemberSession, file: Blob, d: Deps = defaultDeps()): Promise<boolean> {
  try {
    const res = await d.fetch(`${d.url}/storage/v1/object/${PHOTO_BUCKET}/${photoPath(s.user_id)}`, { method: 'POST', headers: { ...auth(s, d), 'Content-Type': file.type, 'x-upsert': 'true', 'Cache-Control': 'no-cache' }, body: file });
    return res.ok;
  } catch { return false; }
}

export async function removePhoto(s: MemberSession, d: Deps = defaultDeps()): Promise<boolean> {
  try {
    const res = await d.fetch(`${d.url}/storage/v1/object/${PHOTO_BUCKET}/${photoPath(s.user_id)}`, { method: 'DELETE', headers: auth(s, d) });
    return res.ok || res.status === 404;
  } catch { return false; }
}

/** The square crop the browser makes: the centre square of the photo. Pure. */
export function centreSquare(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side };
}

/**
 * In the browser: the chosen file → a 256 px square WebP (JPEG where the browser cannot write WebP). Drawing it on a canvas and
 * writing it again drops everything the photo carried (place, camera, time). Web only.
 */
export async function squarePhoto(file: File): Promise<Blob> {
  if (!/^image\//.test(file.type)) throw new Error(P.photoNotImage);
  if (file.size > PHOTO_MAX_IN) throw new Error(P.photoTooBig);
  const bmp = await createImageBitmap(file).catch(() => { throw new Error(P.photoNotImage); });
  const { sx, sy, side } = centreSquare(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = PHOTO_SIZE; c.height = PHOTO_SIZE;
  const g = c.getContext('2d'); if (!g) throw new Error(P.photoFailed);
  g.drawImage(bmp, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const as = (type: string) => new Promise<Blob | null>(r => c.toBlob(r, type, 0.85));
  const webp = await as('image/webp');
  const out = webp && webp.type === 'image/webp' ? webp : await as('image/jpeg');
  if (!out || out.size > 64 * 1024) throw new Error(P.photoFailed);
  return out;
}
