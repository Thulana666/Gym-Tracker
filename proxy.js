import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from './lib/jwt.js';

const PUBLIC = ['/login', '/register', '/offline'];

// Page-level auth gate. API routes do their own (stricter, DB-backed) session checks.
export async function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!session && !isPublic) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (session && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|icons|sw.js|manifest.webmanifest|favicon.ico|icon|apple-icon|.*\\.[a-zA-Z0-9]+$).*)'],
};
