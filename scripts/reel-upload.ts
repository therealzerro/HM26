/**
 * One file into the reel store. On the operator's machine: straight in, with the service key, as before. On the GitHub runner SUPABASE_URL is
 * the gate (supabase/functions/reel-gate): it gives a one-file upload address and never sees the film (CONSOLE-REELS-1 part B).
 */
export const throughGate = (url: string) => url.endsWith('/functions/v1/reel-gate');
export async function putReelFile(a: { url: string; key: string; bucket: string; path: string; type: string; body: Uint8Array; /** leave a file that is already there as it is (answers HTTP 409) */ keep?: boolean }): Promise<void> {
  const own = { apikey: a.key, Authorization: `Bearer ${a.key}` }, body = a.body as unknown as BodyInit;
  let r: Response;
  if (throughGate(a.url)) {
    const s = await fetch(`${a.url}/sign`, { method: 'POST', headers: { ...own, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: a.path, ...(a.keep ? { keep: true } : {}) }) });
    if (!s.ok) throw new Error(`upload ${a.path} → gate HTTP ${s.status}: ${(await s.text()).slice(0, 200)}`);
    r = await fetch(((await s.json()) as { url: string }).url, { method: 'PUT', headers: { 'Content-Type': a.type, 'x-upsert': a.keep ? 'false' : 'true' }, body });
  } else r = await fetch(`${a.url}/storage/v1/object/${a.bucket}/${a.path}`, { method: 'POST', headers: { ...own, 'Content-Type': a.type, 'x-upsert': a.keep ? 'false' : 'true' }, body });
  if (!r.ok) throw new Error(`upload ${a.path} → HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
