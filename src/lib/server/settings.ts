import { db } from './db';
import { open, seal } from './crypto';

export interface Settings {
	language: 'en' | 'id';
	telegram_enabled: boolean;
	telegram_bot_token: string;
	telegram_chat_id: string;
	wa_enabled: boolean;
	wa_gateway_url: string;
	wa_gateway_token: string;
	wa_to: string;
	wa_device_id: string;
	schedule: string;
	timezone: string;
	quiet: boolean;
	/** Follow the text report with a picture of the dashboard. */
	send_image: boolean;
	keep_runs: number;
}

const SECRETS = new Set(['telegram_bot_token', 'wa_gateway_token']);

export const DEFAULTS: Settings = {
	language: 'id',
	telegram_enabled: false,
	telegram_bot_token: '',
	telegram_chat_id: '',
	wa_enabled: false,
	wa_gateway_url: 'https://wa-gateway.afhaq.com/api/gateway',
	wa_gateway_token: '',
	wa_to: '',
	wa_device_id: '',
	schedule: '0 7 * * *',
	timezone: process.env.DEFAULT_TZ ?? 'Asia/Jakarta',
	quiet: false,
	send_image: true,
	keep_runs: 400
};

const upsert = db.prepare(
	// `secret` must follow the new value: a row created before a key became a secret (or by an
	// older build) keeps flag 0, and the sealed blob is then read back as-is.
	'INSERT INTO setting (key, value, secret) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, secret = excluded.secret'
);

export function getSetting<K extends keyof Settings>(key: K): Settings[K] {
	const row = db.prepare('SELECT value, secret FROM setting WHERE key = ?').get(key) as
		| { value: string; secret: number }
		| null;
	if (!row) return DEFAULTS[key];
	const raw = row.secret ? open(row.value) : row.value;
	const def = DEFAULTS[key];
	if (typeof def === 'boolean') return (raw === '1') as Settings[K];
	if (typeof def === 'number') return (Number(raw) || def) as Settings[K];
	return raw as Settings[K];
}

export function setSetting(key: keyof Settings, value: string | number | boolean): void {
	const isSecret = SECRETS.has(key);
	const raw = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
	upsert.run(key, isSecret && raw ? seal(raw) : raw, isSecret ? 1 : 0);
}

export function allSettings(): Settings {
	const out = { ...DEFAULTS };
	for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
		(out as Record<string, unknown>)[key] = getSetting(key);
	}
	return out;
}

/** Only the fields the browser is allowed to see: secrets are masked, never returned raw. */
export function publicSettings() {
	const s = allSettings();
	return {
		...s,
		telegram_bot_token: '',
		wa_gateway_token: '',
		telegram_token_set: s.telegram_bot_token !== '',
		wa_token_set: s.wa_gateway_token !== ''
	};
}

export function channels(): string[] {
	const list = ['web'];
	if (getSetting('telegram_enabled')) list.push('telegram');
	if (getSetting('wa_enabled')) list.push('wa');
	return list;
}

/** Environment for the report process: every setting the Python script understands. */
export function reportEnv(): Record<string, string> {
	const s = allSettings();
	const env: Record<string, string> = {
		REPORT_LANG: s.language,
		REPORT_TZ: s.timezone,
		REPORT_FORMAT: 'json',
		REPORT_QUIET: s.quiet ? '1' : '0'
	};
	if (s.telegram_enabled && s.telegram_bot_token && s.telegram_chat_id) {
		env.TELEGRAM_BOT_TOKEN = s.telegram_bot_token;
		env.TELEGRAM_CHAT_ID = s.telegram_chat_id;
	}
	if (s.wa_enabled && s.wa_gateway_token && s.wa_to) {
		env.WA_GATEWAY_URL = s.wa_gateway_url;
		env.WA_GATEWAY_TOKEN = s.wa_gateway_token;
		env.WA_TO = s.wa_to;
		if (s.wa_device_id) env.WA_DEVICE_ID = s.wa_device_id;
	}
	return env;
}
