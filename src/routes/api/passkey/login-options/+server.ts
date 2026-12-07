import { error, json } from '@sveltejs/kit';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { passkeys, relyingParty, saveChallenge } from '$lib/server/webauthn';

export const POST = async ({ url }) => {
	const list = passkeys();
	if (!list.length) error(400, 'Belum ada passkey terdaftar.');
	const { rpID } = relyingParty(url);
	const options = await generateAuthenticationOptions({
		rpID,
		userVerification: 'preferred',
		allowCredentials: list.map((p) => ({
			id: p.credential_id,
			transports: p.transports ? (p.transports.split(',') as never[]) : undefined
		}))
	});
	return json({ options, challengeId: saveChallenge('login', options.challenge, null) });
};
