/**
 * fbPublishClient — client for the fb-publish Edge Function (SOCIAL-01).
 *
 * Same auth pattern as subscriberAdminClient: X-Admin-Key from AsyncStorage
 * (entered once via the AdminKeyGate UI), anon JWT for the function gateway.
 * The Facebook Page token never touches the client.
 */

import Constants from 'expo-constants';
import {
  getStoredAdminKey,
  AdminKeyMissingError,
  AdminKeyInvalidError,
} from '@/lib/subscriberAdminClient';
import { requestSiteBuildAfterHandoff } from '../sitePublish';
import { listMailAfterHandoff } from '../listMailRun';

const extra = Constants.expoConfig?.extra || {};
const SUPABASE_URL = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export interface FbPublishError extends Error {
  code?: string;
  violations?: string[];
  detail?: unknown;
}

async function callFbPublish<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase configuration missing');
  const adminKey = await getStoredAdminKey();
  if (!adminKey) throw new AdminKeyMissingError();

  const r = await fetch(`${SUPABASE_URL}/functions/v1/fb-publish`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
      apikey: SUPABASE_ANON_KEY,
      'X-Admin-Key': adminKey,
    },
    body: JSON.stringify({ action, payload }),
  });
  if (r.status === 401) throw new AdminKeyInvalidError();
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err: FbPublishError = new Error(body?.error ?? `fb-publish ${action} failed (${r.status})`);
    err.code = body?.error;
    err.violations = body?.violations;
    err.detail = body?.detail ?? body?.hint;
    throw err;
  }
  return body as T;
}

export interface PageStatus {
  configured: boolean;
  tokenValid?: boolean;
  page?: { id: string; name: string; followers_count?: number };
  error?: string;
  hint?: string;
}

export const fbPublish = {
  ping: () => callFbPublish<{ ok: boolean; configured: boolean }>('ping'),
  status: () => callFbPublish<PageStatus>('status'),
  publishPageText: (p: { message: string; kind: string; scheduledFor?: string; override?: boolean }) =>
    callFbPublish<{ ok: boolean; postId: string; scheduled: boolean }>('publish_page_text', p),
  publishPagePhoto: (p: {
    caption: string; kind: string; imageDataUrl: string;
    twoQAck: { q1: boolean; q2: boolean };
    imageMeta?: Record<string, unknown>; scheduledFor?: string; override?: boolean;
  }) => callFbPublish<{ ok: boolean; postId: string; scheduled: boolean }>('publish_page_photo', p),
  logAssist: async (p: { caption: string; tier: number; kind: string; targetName: string; imageMeta?: Record<string, unknown> | null }) => {
    const r = await callFbPublish<{ ok: boolean; duplicateToday: boolean; duplicates: { id: string; target_name: string }[] }>('log_assist', p);
    // MKT-107 R3: every logged Free-group (tier 2) or Pro (tier 4) hand-off asks
    // for a search-site build. Best effort; it never fails the hand-off, and no
    // caption or board travels with it (the build reads its own release-timed views).
    if (p.tier === 2 || p.tier === 4) requestSiteBuildAfterHandoff(p.targetName);
    // MAIL-2: the morning post is the list email's trigger. The function sends nothing while every kind is off (MAIL1_ON).
    listMailAfterHandoff(p.tier, `${p.kind} ${String(p.imageMeta?.reel_kind ?? '')}`);
    return r;
  },
  listPosts: (limit = 20) => callFbPublish<{ posts: any[] }>('list_posts', { limit }),
  cancelScheduled: (p: { fbPostId: string; rowId?: string }) =>
    callFbPublish<{ ok: boolean; cancelled: boolean }>('cancel_scheduled', p),
};
