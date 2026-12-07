import { db } from './db';
import { sha256, token } from './crypto';

export interface User {
	id: number;
	username: string;
	password_hash: string;
	created_at: string;
}

export const SESSION_COOKIE = 'sess';
const SESSION_DAYS = 30;
const MAX_ATTEMPTS = 6;
const WINDOW_MS = 10 * 60_000;
const LOCK_MS = 15 * 60_000;

export function userCount(): number {
	return (db.prepare('SELECT count(*) AS n FROM user').get() as { n: number }).n;
}

export function getUser(): User | null {
	return (db.prepare('SELECT * FROM user ORDER BY id LIMIT 1').get() as User | undefined) ?? null;
}

export async function hashPassword(password: string): Promise<string> {
	// argon2id, ~19 MiB / 2 passes: strong and fast enough for a single admin login.
	return Bun.password.hash(password, { algorithm: 'argon2id', memoryCost: 19456, timeCost: 2 });
}

export async function checkPassword(password: string): Promise<boolean> {
	const user = getUser();
	if (!user) return false;
	return Bun.password.verify(password, user.password_hash);
}

export function createUser(username: string, hash: string): number {
	const r = db
		.prepare('INSERT INTO user (username, password_hash, created_at) VALUES (?, ?, ?)')
		.run(username, hash, new Date().toISOString());
	return Number(r.lastInsertRowid);
}

export function setPassword(hash: string): void {
	const user = getUser();
	if (user) db.prepare('UPDATE user SET password_hash = ? WHERE id = ?').run(hash, user.id);
}

export function startSession(userId: number, ua: string, ip: string): string {
	const raw = token(32);
	const now = Date.now();
	db.prepare('INSERT INTO session (hash, user_id, created_at, expires_at, ua, ip) VALUES (?, ?, ?, ?, ?, ?)').run(
		sha256(raw),
		userId,
		new Date(now).toISOString(),
		new Date(now + SESSION_DAYS * 86_400_000).toISOString(),
		ua.slice(0, 200),
		ip
	);
	return raw;
}

export function sessionUser(raw: string | undefined): User | null {
	if (!raw) return null;
	const row = db
		.prepare(
			`SELECT u.* FROM session s JOIN user u ON u.id = s.user_id
			 WHERE s.hash = ? AND s.expires_at > ?`
		)
		.get(sha256(raw), new Date().toISOString()) as User | undefined;
	return row ?? null;
}

export function endSession(raw: string | undefined): void {
	if (raw) db.prepare('DELETE FROM session WHERE hash = ?').run(sha256(raw));
}

export function endAllSessions(): void {
	db.prepare('DELETE FROM session').run();
}

/** Sliding-window attempt counter. Returns 0 when allowed, else seconds to wait. */
export function throttle(key: string, now = Date.now()): number {
	const row = db
		.prepare('SELECT count(*) AS n, min(at) AS first, max(at) AS last FROM attempt WHERE key = ? AND at > ?')
		.get(key, now - Math.max(WINDOW_MS, LOCK_MS)) as { n: number; first: number | null; last: number | null };
	if (!row.n || row.first === null || row.last === null) return 0;
	if (row.n >= MAX_ATTEMPTS * 2) return Math.ceil((row.last + LOCK_MS - now) / 1000);
	if (row.n >= MAX_ATTEMPTS) return Math.ceil((row.first + WINDOW_MS - now) / 1000);
	return 0;
}

export function recordAttempt(key: string): void {
	const now = Date.now();
	db.prepare('INSERT INTO attempt (key, at) VALUES (?, ?)').run(key, now);
	if (Math.random() < 0.05) db.prepare('DELETE FROM attempt WHERE at < ?').run(now - 86_400_000);
}

export function clearAttempts(key: string): void {
	db.prepare('DELETE FROM attempt WHERE key = ?').run(key);
}
