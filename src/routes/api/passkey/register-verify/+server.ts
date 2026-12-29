import { error, json } from '@sveltejs/kit';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import { addPasskey, relyingParty, takeChallenge } from '$lib/server/webauthn';

export const POST = async ({ request, url, locals }) => {
	if (!locals.user) error(401, 'unauthorized');
	const { challengeId, response, name } = (await request.json()) as {
		challengeId: string;
		response: Parameters<typeof verifyRegistrationResponse>[0]['response'];
		name?: string;
	};
	const stored = takeChallenge(challengeId, 'register');
	if (!stored) error(400, 'Challenge kedaluwarsa, coba lagi.');

	const { rpID, origin } = relyingParty(url);
	const result = await verifyRegistrationResponse({
		response,
		expectedChallenge: stored.value,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true
	}).catch((e: Error) => error(400, `Passkey ditolak: ${e.message}`));
	if (!result.verified || !result.registrationInfo) error(400, 'Passkey tidak bisa diverifikasi.');

	const { credential } = result.registrationInfo;
	addPasskey(locals.user.id, {
		credential_id: credential.id,
		public_key: credential.publicKey,
		counter: credential.counter,
		transports: (credential.transports ?? []).join(','),
		name: String(name ?? '').trim().slice(0, 40) || 'Passkey'
	});
	return json({ ok: true });
};
