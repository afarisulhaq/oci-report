import { error, json } from '@sveltejs/kit';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import { passkeyByCredential, relyingParty, takeChallenge, updateCounter } from '$lib/server/webauthn';
import { SESSION_COOKIE, clearAttempts, getUser, recordAttempt, startSession, throttle } from '$lib/server/auth';

export const POST = async ({ request, url, cookies, locals }) => {
	const key = `passkey:${locals.ip}`;
	const wait = throttle(key);
	if (wait > 0) error(429, `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.`);

	const { challengeId, response } = (await request.json()) as {
		challengeId: string;
		response: Parameters<typeof verifyAuthenticationResponse>[0]['response'];
	};
	const stored = takeChallenge(challengeId, 'login');
	if (!stored) error(400, 'Challenge kedaluwarsa, coba lagi.');

	const passkey = passkeyByCredential(response.id);
	if (!passkey) error(400, 'Passkey tidak dikenal.');

	const { rpID, origin } = relyingParty(url);
	recordAttempt(key);
	const result = await verifyAuthenticationResponse({
		response,
		expectedChallenge: stored.value,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true,
		credential: {
			id: passkey.credential_id,
			publicKey: new Uint8Array(passkey.public_key),
			counter: passkey.counter,
			transports: passkey.transports ? (passkey.transports.split(',') as never[]) : undefined
		}
	}).catch((e: Error) => error(400, `Passkey ditolak: ${e.message}`));
	if (!result.verified) error(400, 'Passkey ditolak.');

	updateCounter(passkey.credential_id, result.authenticationInfo.newCounter);
	clearAttempts(key);
	const user = getUser();
	if (!user) error(400, 'Tidak ada user.');
	cookies.set(SESSION_COOKIE, startSession(user.id, request.headers.get('user-agent') ?? '', locals.ip), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:' || process.env.ORIGIN?.startsWith('https://') === true,
		maxAge: 60 * 60 * 24 * 30
	});
	return json({ ok: true });
};
