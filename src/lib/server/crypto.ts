import { createCipheriv, createDecipheriv, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const keyFile = resolve(process.env.DATA_DIR ?? './data', 'secret.key');

function key(): Buffer {
	const fromEnv = process.env.SETTINGS_KEY;
	if (fromEnv) {
		const buf = Buffer.from(fromEnv, 'base64');
		if (buf.length !== 32) throw new Error('SETTINGS_KEY must be 32 bytes, base64-encoded');
		return buf;
	}
	if (!existsSync(keyFile)) {
		mkdirSync(dirname(keyFile), { recursive: true });
		writeFileSync(keyFile, randomBytes(32).toString('base64'), { mode: 0o600 });
		chmodSync(keyFile, 0o600);
	}
	return Buffer.from(readFileSync(keyFile, 'utf8').trim(), 'base64');
}

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>, all base64url. */
export function seal(plain: string): string {
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', key(), iv);
	const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
	return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function open(sealed: string): string {
	const [v, iv, tag, ct] = sealed.split('.');
	if (v !== 'v1' || !iv || !tag || !ct) throw new Error('bad secret format');
	const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
	d.setAuthTag(Buffer.from(tag, 'base64url'));
	return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');

export function safeEqual(a: string, b: string): boolean {
	const ab = Buffer.from(a);
	const bb = Buffer.from(b);
	return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** "••••1234" for display; never send a full secret to the browser. */
export function mask(secret: string): string {
	if (!secret) return '';
	return secret.length <= 8 ? '••••' : `••••${secret.slice(-4)}`;
}
