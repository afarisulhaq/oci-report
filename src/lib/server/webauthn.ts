import { db } from './db';
import { token } from './crypto';

export const RP_NAME = 'OCI Free Tier';

/** RP ID and expected origin: from ORIGIN (https://oci.example.com) or the request URL. */
export function relyingParty(url: URL) {
	const configured = process.env.ORIGIN ?? `${url.protocol}//${url.host}`;
	const origin = new URL(configured).origin;
	return { rpID: new URL(origin).hostname, origin };
}

export function saveChallenge(kind: 'register' | 'login', value: string, userId: number | null): string {
	const id = token(16);
	db.prepare('INSERT INTO challenge (id, kind, user_id, value, expires_at) VALUES (?, ?, ?, ?, ?)').run(
		id,
		kind,
		userId,
		value,
		new Date(Date.now() + 5 * 60_000).toISOString()
	);
	db.prepare('DELETE FROM challenge WHERE expires_at < ?').run(new Date().toISOString());
	return id;
}

export function takeChallenge(id: string, kind: 'register' | 'login'): { value: string; userId: number | null } | null {
	const row = db
		.prepare('SELECT value, user_id, expires_at FROM challenge WHERE id = ? AND kind = ?')
		.get(id, kind) as { value: string; user_id: number | null; expires_at: string } | undefined;
	if (row) db.prepare('DELETE FROM challenge WHERE id = ?').run(id);
	if (!row || row.expires_at < new Date().toISOString()) return null;
	return { value: row.value, userId: row.user_id };
}

export interface StoredPasskey {
	id: number;
	credential_id: string;
	public_key: Uint8Array;
	counter: number;
	transports: string;
	name: string;
	created_at: string;
	last_used_at: string | null;
}

export function passkeys(): StoredPasskey[] {
	return db.prepare('SELECT id, credential_id, public_key, counter, transports, name, created_at, last_used_at FROM passkey ORDER BY id').all() as StoredPasskey[];
}

export function passkeyByCredential(id: string): StoredPasskey | null {
	return (db
		.prepare('SELECT id, credential_id, public_key, counter, transports, name, created_at, last_used_at FROM passkey WHERE credential_id = ?')
		.get(id) as StoredPasskey | undefined) ?? null;
}

export function addPasskey(userId: number, p: { credential_id: string; public_key: Uint8Array; counter: number; transports: string; name: string }) {
	db.prepare(
		'INSERT INTO passkey (user_id, credential_id, public_key, counter, transports, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
	).run(userId, p.credential_id, p.public_key, p.counter, p.transports, p.name, new Date().toISOString());
}

export function updateCounter(credentialId: string, counter: number) {
	db.prepare('UPDATE passkey SET counter = ?, last_used_at = ? WHERE credential_id = ?').run(
		counter,
		new Date().toISOString(),
		credentialId
	);
}

export function renamePasskey(id: number, name: string) {
	db.prepare('UPDATE passkey SET name = ? WHERE id = ?').run(name, id);
}

export function removePasskey(id: number) {
	db.prepare('DELETE FROM passkey WHERE id = ?').run(id);
}
