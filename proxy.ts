import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Sets a strict content policy and keeps the login fresh. The page may talk only to this site;
// the transcription page may also reach the helper on this computer.
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const helper = request.nextUrl.pathname === '/transcribe' ? ' http://127.0.0.1:8787' : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`, "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${helper}`, "media-src 'self' blob:", "worker-src 'self'", "img-src 'self' data:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
  const build = () => { const headers = new Headers(request.headers); headers.set('x-nonce', nonce); headers.set('Content-Security-Policy', csp); const r = NextResponse.next({ request: { headers } }); r.headers.set('Content-Security-Policy', csp); return r; };
  let response = build();
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (url && key && request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) {
    const client = createServerClient(url, key, { cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => { list.forEach(({ name, value }) => request.cookies.set(name, value)); response = build(); list.forEach(({ name, value, options }) => response.cookies.set(name, value, { ...options, httpOnly: true, sameSite: 'lax', secure: !dev, path: '/' })); response.headers.set('Cache-Control', 'private, no-store'); },
    } });
    await client.auth.getUser();
  }
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'] };
