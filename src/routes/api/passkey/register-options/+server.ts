import { error, json } from '@sveltejs/kit';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import { passkeys, relyingParty, RP_NAME, saveChallenge } from '$lib/server/webauthn';

export const POST = async ({ url, locals }) => {
	if (!locals.user) error(401, 'unauthorized');
	const { rpID } = relyingParty(url);
	const options = await generateRegistrationOptions({
		rpName: RP_NAME,
		rpID,
		userName: locals.user.username,
		userDisplayName: locals.user.username,
		userID: new TextEncoder().encode(String(locals.user.id)),
		attestationType: 'none',
		authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
		excludeCredentials: passkeys().map((p) => ({
			id: p.credential_id,
			transports: p.transports ? (p.transports.split(',') as never[]) : undefined
		}))
	});
	return json({ options, challengeId: saveChallenge('register', options.challenge, locals.user.id) });
};
