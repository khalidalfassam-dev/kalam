import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
export function env(name: 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY') { const v = process.env[name]; if (!v) throw new Error(`${name} is not set.`); return v; }

export async function db() {
  const jar = await cookies();
  return createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions,
    cookies: { getAll: () => jar.getAll(), setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, { ...options, ...cookieOptions })); } catch { /* pages cannot set cookies; proxy.ts refreshes them */ } } },
  });
}
// Every private page and action calls this, so access never depends on the page alone.
export async function requireUser() {
  const client = await db(), { data } = await client.auth.getUser();
  if (!data.user) redirect('/login');
  return { client, user: data.user };
}
