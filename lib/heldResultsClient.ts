/** The Admin app's side of lib/heldResults.ts: reads with the app's reader, writes through admin-ops (ops key). */
import { adminOpsFetch } from './adminOps';
import { fetchFromSupabase } from './supabase';
import type { Io } from './heldResults';

export const appIo: Io = {
  get: <T,>(path: string) => fetchFromSupabase<T>({ path, method: 'GET' }),
  post: (path, body, prefer) => adminOpsFetch({ path, method: 'POST', body, ...(prefer ? { prefer } : {}) }),
  patch: (path, body) => adminOpsFetch({ path, method: 'PATCH', body }),
};
