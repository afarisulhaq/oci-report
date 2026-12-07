import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const file = resolve(process.env.DATA_DIR ?? './data', 'dashboard.sqlite');
mkdirSync(dirname(file), { recursive: true });

export const db = new Database(file, { create: true });
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS user (
	id INTEGER PRIMARY KEY,
	username TEXT NOT NULL UNIQUE,
	password_hash TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS passkey (
	id INTEGER PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
	credential_id TEXT NOT NULL UNIQUE,
	public_key BLOB NOT NULL,
	counter INTEGER NOT NULL DEFAULT 0,
	transports TEXT NOT NULL DEFAULT '',
	name TEXT NOT NULL DEFAULT 'passkey',
	created_at TEXT NOT NULL,
	last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS session (
	hash TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,
	created_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	ua TEXT NOT NULL DEFAULT '',
	ip TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS challenge (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	user_id INTEGER,
	value TEXT NOT NULL,
	expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempt (
	key TEXT NOT NULL,
	at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempt_key_at ON attempt(key, at);
CREATE TABLE IF NOT EXISTS setting (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL,
	secret INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS run (
	id INTEGER PRIMARY KEY,
	started_at TEXT NOT NULL,
	finished_at TEXT,
	ok INTEGER NOT NULL DEFAULT 0,
	exit_code INTEGER,
	duration_ms INTEGER,
	channels TEXT NOT NULL DEFAULT '',
	error TEXT,
	stderr TEXT,
	report_json TEXT
);
CREATE INDEX IF NOT EXISTS run_started ON run(started_at DESC);
`);

export function tx<T>(fn: () => T): T {
	return db.transaction(fn)();
}
