import { onHomeStream, setHomeStream } from '../lib/memberAuth';
const s = { access_token: 't', refresh_token: 'r', expires_at: 4e9, user_id: 'u' };
const deps = (status: number, rows: unknown[]) => { const calls: string[] = []; return { calls, d: { url: 'https://x.example', anonKey: 'k', now: () => 0, storage: {}, fetch: async (_u: string, i: { method: string }) => { calls.push(i.method); return { ok: status < 400, status, json: async () => rows }; } } as never }; };
describe('BUG-194: saving the state', () => {
  it('a change updates the row; a first save with no row creates it; both tell every open screen once', async () => {
    let heard = 0; const stop = onHomeStream(() => { heard++; });
    const a = deps(200, [{ home_stream: 'OH' }]); await setHomeStream(s, 'OH', ['OH'], a.d); expect(a.calls).toEqual(['PATCH']); expect(heard).toBe(1);
    const b = deps(200, []); await setHomeStream(s, 'OH', ['OH'], b.d); expect(b.calls).toEqual(['PATCH', 'POST']); expect(heard).toBe(2);
    stop(); await setHomeStream(s, 'OH', ['OH'], a.d); expect(heard).toBe(2);
  });
  it('a refused save is told to the member and to no screen', async () => {
    let heard = 0; const stop = onHomeStream(() => { heard++; });
    await expect(setHomeStream(s, 'OH', ['OH'], deps(500, []).d)).rejects.toThrow('We could not save that. Try again.');
    await expect(setHomeStream(s, 'ZZ', ['OH'], deps(200, [{}]).d)).rejects.toThrow(); expect(heard).toBe(0); stop();
  });
});
