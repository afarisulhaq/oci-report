import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	SESSION_COOKIE,
	checkPassword,
	clearAttempts,
	createUser,
	hashPassword,
	recordAttempt,
	startSession,
	throttle,
	userCount
} from '$lib/server/auth';
import { passkeys } from '$lib/server/webauthn';

const MIN_LENGTH = 12;

function cookieOpts(url: URL) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: url.protocol === 'https:' || process.env.ORIGIN?.startsWith('https://') === true,
		maxAge: 60 * 60 * 24 * 30
	};
}

/** Only paths on this site: the value comes from the address bar. */
const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/');

export const load: PageServerLoad = async ({ url }) => ({
	setup: userCount() === 0,
	next: safeNext(url.searchParams.get('next')),
	passkeys: passkeys().length
});

export const actions: Actions = {
	password: async ({ request, cookies, url, locals }) => {
		const form = await request.formData();
		const password = String(form.get('password') ?? '');
		const next = String(form.get('next') ?? '/');
		const key = `login:${locals.ip}`;

		const wait = throttle(key);
		if (wait > 0) {
			return fail(429, { error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.` });
		}

		if (userCount() === 0) {
			if (password.length < MIN_LENGTH) {
				return fail(400, { error: `Password minimal ${MIN_LENGTH} karakter.` });
			}
			const id = createUser('admin', await hashPassword(password));
			cookies.set(SESSION_COOKIE, startSession(id, request.headers.get('user-agent') ?? '', locals.ip), cookieOpts(url));
			redirect(303, '/');
		}

		recordAttempt(key);
		if (!password || !(await checkPassword(password))) {
			return fail(400, { error: 'Password salah.' });
		}
		clearAttempts(key);
		const user = (await import('$lib/server/auth')).getUser();
		cookies.set(
			SESSION_COOKIE,
			startSession(user!.id, request.headers.get('user-agent') ?? '', locals.ip),
			cookieOpts(url)
		);
		redirect(303, safeNext(next));
	}
};
