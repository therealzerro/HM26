// MKT-110 Part C1 (Ledger 2026-12-15) — the signed per-address link in every list email.
// PURE (Web Crypto only): runs in the edge function and in the tests alike.
//
// The link names a ROW, never an address: token = <row id in base 36>.<signature>, where the
// signature is HMAC-SHA256 over "lead-v1:<row id>" with a secret only the server holds. Nobody can
// make a working link for another row, and reading a link tells nothing about whose it is.

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(id: number, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`lead-v1:${id}`)));
}

/** A secret shorter than this is refused: a short one could be guessed. */
export const MIN_SECRET = 32;

export async function leadToken(id: number, secret: string): Promise<string> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('lead link: bad row id');
  if (secret.length < MIN_SECRET) throw new Error('lead link: no signing secret');
  return `${id.toString(36)}.${await sign(id, secret)}`;
}

/** The row id a token names, or null when the token is not one this server signed. */
export async function readLeadToken(token: string | null | undefined, secret: string): Promise<number | null> {
  if (!token || token.length > 96 || secret.length < MIN_SECRET) return null;
  const m = /^([0-9a-z]{1,11})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const id = parseInt(m[1], 36);
  if (!Number.isSafeInteger(id) || id <= 0 || id.toString(36) !== m[1]) return null;
  const want = await sign(id, secret);
  // Compare every character, so the time taken does not show how much of a guess was right.
  let diff = want.length ^ m[2].length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (m[2].charCodeAt(i) || 0);
  return diff === 0 ? id : null;
}

/** The link for one row. `base` is the function's own address. */
export const leadLink = (base: string, token: string): string => `${base.replace(/\/+$/, '')}?t=${token}`;

/**
 * The two headers that give mail apps their own "Unsubscribe" button (RFC 8058, one click).
 * The mail app POSTs "List-Unsubscribe=One-Click" to the link; the function unsubscribes on that POST.
 */
export const listUnsubscribeHeaders = (link: string): Record<string, string> => ({
  'List-Unsubscribe': `<${link}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

export type LeadAction = 'unsubscribe' | 'delete';
/** What a POST asks for. A mail app's one-click POST, or a form with no action named, is an unsubscribe. Only the page's own second button deletes. */
export function leadAction(form: URLSearchParams): LeadAction {
  return form.get('action') === 'delete' ? 'delete' : 'unsubscribe';
}

/** DRAFT words for Ledger. Plain, and none of them names the site, the app or a price. */
export const UNSUB_COPY = {
  title: 'HitMaster ZK6 email',
  ask: 'Stop the HitMaster ZK6 email?',
  askSub: 'One tap and it stops. You can also have your address deleted from our list.',
  unsubscribe: 'Unsubscribe',
  remove: 'Delete my address',
  doneUnsubscribe: 'You are unsubscribed. No more email will be sent to this address.',
  doneDelete: 'Your address is deleted from our list.',
  bad: 'This link is not valid. Use the Unsubscribe link in your latest email.',
  failed: 'Something went wrong. Try again in a minute.',
} as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The one small page the function serves. No script, no picture, no outside request, no link out. */
export function unsubPage(kind: 'ask' | 'unsubscribed' | 'deleted' | 'bad' | 'failed', token = ''): string {
  const C = UNSUB_COPY;
  const btn = 'display:block;width:100%;min-height:52px;border-radius:12px;font:700 17px system-ui,sans-serif;cursor:pointer;margin-top:12px;';
  const form = (action: LeadAction, label: string, style: string) =>
    `<form method="post" action="?t=${esc(token)}"><input type="hidden" name="action" value="${action}"><button type="submit" style="${btn}${style}">${esc(label)}</button></form>`;
  const body = kind === 'ask'
    ? `<h1>${esc(C.ask)}</h1><p>${esc(C.askSub)}</p>${form('unsubscribe', C.unsubscribe, 'background:#FBBF24;color:#15132E;border:0;')}${form('delete', C.remove, 'background:#fff;color:#15132E;border:2px solid #15132E;')}`
    : `<h1>${esc(kind === 'unsubscribed' ? C.doneUnsubscribe : kind === 'deleted' ? C.doneDelete : kind === 'bad' ? C.bad : C.failed)}</h1>${kind === 'unsubscribed' ? form('delete', C.remove, 'background:#fff;color:#15132E;border:2px solid #15132E;') : ''}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(C.title)}</title>
<style>body{margin:0;background:#F7F6FC;color:#15132E;font:17px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}main{max-width:440px;margin:0 auto;padding:32px 20px}h1{font-size:24px;line-height:1.25;margin:0 0 10px}p{margin:0 0 8px}</style></head>
<body><main><p style="font-weight:700">HitMaster ZK6</p>${body}</main></body></html>
`;
}
