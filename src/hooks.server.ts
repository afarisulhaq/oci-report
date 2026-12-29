import type { Handle } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { SESSION_COOKIE, sessionUser, throttle } from '$lib/server/auth';
import { startScheduler } from '$lib/server/scheduler';
import { logPreflight } from '$lib/server/preflight';

logPreflight();
startScheduler();

const PUBLIC = new Set([
	'/login',
	'/api/healthz',
	'/manifest.webmanifest',
	'/favicon.svg',
	// Signing in with a passkey happens before there is a session. Registering one still needs it.
	'/api/passkey/login-options',
	'/api/passkey/login-verify'
]);

// The page CSP is emitted by SvelteKit (kit.csp) so inline scripts get a nonce.

export const handle: Handle = async ({ event, resolve }) => {
	const raw = event.cookies.get(SESSION_COOKIE);
	const user = sessionUser(raw);
	event.locals.user = user;
	event.locals.ip = clientIp(event.request);

	const path = event.url.pathname;
	if (!user && !PUBLIC.has(path) && !path.startsWith('/_app/')) {
		if (path.startsWith('/api/')) return Response.json({ message: 'Sesi berakhir. Muat ulang halaman, lalu masuk lagi.' }, { status: 401 });
		redirect(303, `/login?next=${encodeURIComponent(path)}`);
	}
	if (user && path === '/login') redirect(303, '/');

	// Defence in depth: SvelteKit already rejects cross-origin form posts.
	if (event.request.method !== 'GET' && event.request.method !== 'HEAD') {
		const origin = event.request.headers.get('origin');
		if (origin && origin !== event.url.origin) return new Response('cross-origin request blocked', { status: 403 });
	}

	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
	response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	if (path.startsWith('/api/') || path === '/login') response.headers.set('Cache-Control', 'no-store');
	return response;
};

export function clientIp(request: Request): string {
	const trust = process.env.TRUST_PROXY === '1';
	if (trust) {
		const xff = request.headers.get('x-forwarded-for');
		if (xff) return xff.split(',')[0].trim();
	}
	return request.headers.get('x-real-ip')?.trim() || 'local';
}

export const handleError = ({ error, status }) => {
	const e = error as App.Error & { message?: string };
	return { message: status === 404 ? 'Halaman tidak ditemukan' : (e.message ?? 'Terjadi kesalahan') };
};

export { throttle };
