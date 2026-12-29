import { getSetting } from './settings';

/**
 * Channel tests. Deliberately independent of the report script: a test used to run the whole OCI
 * collection first, so any collector failure reported itself as "Telegram failed" and typing a new
 * chat ID did nothing until the form was saved.
 */

const TIMEOUT_MS = 15_000;

export interface TestOutcome {
	ok: boolean;
	message: string;
}

const tgApi = () => (process.env.TELEGRAM_API ?? 'https://api.telegram.org').replace(/\/+$/, '');

const reason = (e: unknown) => {
	if (e instanceof Error) {
		if (e.name === 'TimeoutError') return `tidak ada jawaban dalam ${TIMEOUT_MS / 1000} detik`;
		return e.message;
	}
	return String(e);
};

interface TgReply {
	status: number;
	ok: boolean;
	description: string;
	result?: Record<string, unknown>;
}

async function tg(token: string, method: string, body?: unknown): Promise<TgReply> {
	const res = await fetch(`${tgApi()}/bot${token}/${method}`, {
		method: body === undefined ? 'GET' : 'POST',
		headers: body === undefined ? undefined : { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	const text = await res.text();
	let parsed: { ok?: boolean; description?: string; result?: Record<string, unknown> } | null = null;
	try {
		parsed = JSON.parse(text);
	} catch {
		// Telegram answers JSON; anything else is a proxy or a wrong base URL.
	}
	return {
		status: res.status,
		ok: res.ok && parsed?.ok === true,
		description: parsed?.description ?? text.slice(0, 200),
		result: parsed?.result
	};
}

function tgError(r: TgReply, chat: string): string {
	const d = r.description.toLowerCase();
	if (r.status === 401 || d.includes('unauthorized')) {
		return 'Token ditolak Telegram (401 Unauthorized). Salin ulang token dari @BotFather.';
	}
	if (d.includes('chat not found')) {
		// Telegram hides a chat from the bot until the user writes to it, so a real account still
		// reports "not found". Say what to do instead of implying the ID is wrong.
		return chat.startsWith('-100')
			? `Chat grup "${chat}" belum terlihat oleh bot. Undang bot ke grup itu, kirim satu pesan di grup, lalu coba lagi.`
			: `Chat pribadi "${chat}" belum terlihat oleh bot. Buka bot ini di Telegram, tekan Start (/start), lalu coba lagi — bot tidak bisa memulai chat duluan.`;
	}
	if (d.includes('bot was blocked') || d.includes('bot is not a member') || d.includes('not enough rights')) {
		return 'Bot tidak punya akses ke chat itu. Undang bot ke grup (atau /start dulu di chat pribadi) lalu coba lagi.';
	}
	if (d.includes('chat_id is empty')) return 'Chat ID kosong.';
	return `Telegram menolak (HTTP ${r.status}): ${r.description}`;
}

interface TgChat {
	id: number;
	title: string;
}

/** Chats the bot has already seen, so a failed send can suggest a real ID instead of guessing. */
async function knownChats(token: string): Promise<TgChat[]> {
	try {
		const res = await tg(token, 'getUpdates?limit=100&allowed_updates=%5B%22message%22%2C%22channel_post%22%2C%22my_chat_member%22%5D');
		if (!res.ok || !Array.isArray(res.result)) return [];
		const out = new Map<number, string>();
		for (const raw of res.result as Record<string, unknown>[]) {
			const chat = (raw.message ?? raw.channel_post ?? raw.my_chat_member ?? raw.edited_message) as
				| Record<string, unknown>
				| undefined;
			const c = chat?.chat as { id?: number; title?: string; first_name?: string; username?: string } | undefined;
			if (!c?.id) continue;
			out.set(c.id, c.title ?? c.first_name ?? c.username ?? String(c.id));
		}
		return [...out].map(([id, title]) => ({ id, title }));
	} catch {
		return [];
	}
}

export async function testTelegram(token: string, chat: string): Promise<TestOutcome> {
	const t = token.trim();
	const c = chat.trim();
	if (!t) return { ok: false, message: 'Bot token belum diisi.' };
	if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(t)) {
		return { ok: false, message: 'Bot token tidak berbentuk 123456:ABC-DEF… — salin ulang dari @BotFather.' };
	}
	if (!c) return { ok: false, message: 'Chat ID belum diisi.' };

	let me: TgReply;
	try {
		me = await tg(t, 'getMe');
	} catch (e) {
		return { ok: false, message: `Tidak bisa menghubungi api.telegram.org: ${reason(e)}` };
	}
	if (!me.ok) return { ok: false, message: tgError(me, c) };

	const bot = typeof me.result?.username === 'string' ? `@${me.result.username}` : 'bot ini';
	const when = new Intl.DateTimeFormat('id-ID', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: getSetting('timezone')
	}).format(new Date());

	try {
		const sent = await tg(t, 'sendMessage', {
			chat_id: c,
			text: `<b>OCI Free Tier</b>\nPesan uji dari dashboard.\n${when}\n\nKalau ini masuk, token dan chat ID sudah benar.`,
			parse_mode: 'HTML',
			disable_web_page_preview: true
		});
		if (!sent.ok) {
			const base = tgError(sent, c);
			if (!/belum terlihat oleh bot/.test(base)) return { ok: false, message: base };
			const known = await knownChats(t);
			if (known.length === 0) {
				return {
					ok: false,
					message: `${base}\n\nBot belum menerima pesan apa pun. Setelah menekan Start, coba lagi.`
				};
			}
			const list = known
				.slice(0, 8)
				.map((k) => `• ${k.id} — ${k.title}`)
				.join('\n');
			return {
				ok: false,
				message: `${base}\n\nChat yang bot sudah lihat (pakai salah satu ini):\n${list}`
			};
		}
	} catch (e) {
		return { ok: false, message: `Gagal mengirim: ${reason(e)}` };
	}
	return { ok: true, message: `Pesan uji terkirim lewat ${bot} ke chat ${c}.` };
}

export interface WaOptions {
	url: string;
	token: string;
	to: string;
	device: string;
}

/**
 * Wayits mounts its gateway under `/api/gateway`, and the send endpoint is `<base>/send/message`.
 * People paste the origin, the bare `/api`, or the full endpoint; all of them used to produce a
 * bare 404 from Caddy/Next. Normalise to the base so any of those work.
 */
export function waBaseUrl(input: string): string {
	let u = input.trim().replace(/\/+$/, '');
	u = u.replace(/\/send\/(message|image)$/i, ''); // full endpoint pasted
	if (/^https?:\/\/[^/]+$/i.test(u)) return `${u}/api/gateway`; // origin only
	if (/\/api$/i.test(u)) return `${u}/gateway`; // bare /api, missing the mount point
	return u;
}

export async function testWa(o: WaOptions): Promise<TestOutcome> {
	const url = waBaseUrl(o.url);
	const token = o.token.trim();
	const to = o.to.trim();
	const device = o.device.trim();
	if (!token) return { ok: false, message: 'API key gateway belum diisi.' };
	if (!to) return { ok: false, message: 'Nomor tujuan belum diisi.' };
	if (!/^https?:\/\/[\w.-]+/.test(url)) return { ok: false, message: 'URL gateway harus diawali https://' };

	const when = new Intl.DateTimeFormat('id-ID', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: getSetting('timezone')
	}).format(new Date());
	const headers: Record<string, string> = {
		'content-type': 'application/json',
		authorization: `Bearer ${token}`
	};
	if (device) headers['x-device-id'] = device;

	try {
		const res = await fetch(`${url}/send/message`, {
			method: 'POST',
			headers,
			body: JSON.stringify({
				phone: to,
				message: `OCI Free Tier — pesan uji dari dashboard.\n${when}\n\nKalau ini masuk, API key dan nomor sudah benar.`,
				is_forwarded: false,
				allow_reshare: false
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		const body = await res.text();
		if (res.status === 401 || res.status === 403) {
			return { ok: false, message: `Gateway menolak API key (HTTP ${res.status}): ${body.slice(0, 160)}` };
		}
		if (res.status === 404) {
			return {
				ok: false,
				message: `Gateway tidak punya endpoint ${url}/send/message (HTTP 404). URL gateway harus root gateway, misalnya https://wa-gateway.afhaq.com/api/gateway — bukan …/api.`
			};
		}
		if (res.status >= 300) {
			return { ok: false, message: `Gateway gagal (HTTP ${res.status}): ${body.slice(0, 160)}` };
		}
	} catch (e) {
		return { ok: false, message: `Tidak bisa menghubungi gateway: ${reason(e)}` };
	}
	return { ok: true, message: `Pesan uji terkirim ke ${to}.` };
}

/** Multipart upload; the runtime sets the boundary, so no content-type here. */
async function upload(url: string, form: FormData, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
	const res = await fetch(url, { method: 'POST', headers, body: form, signal: AbortSignal.timeout(TIMEOUT_MS * 2) });
	return { status: res.status, body: (await res.text()).slice(0, 160) };
}

const pngFile = (png: Buffer) => new File([new Uint8Array(png)], 'oci-free-tier.png', { type: 'image/png' });

export async function sendTelegramImage(token: string, chat: string, png: Buffer, caption: string): Promise<TestOutcome> {
	const form = new FormData();
	form.set('chat_id', chat.trim());
	form.set('caption', caption);
	form.set('photo', pngFile(png));
	try {
		const r = await upload(`${tgApi()}/bot${token.trim()}/sendPhoto`, form);
		if (r.status !== 200) return { ok: false, message: `gambar Telegram gagal (HTTP ${r.status}): ${r.body}` };
		return { ok: true, message: 'gambar terkirim ke Telegram' };
	} catch (e) {
		return { ok: false, message: `gambar Telegram gagal: ${reason(e)}` };
	}
}

/** Same gateway family as `/send/message`: the image goes to `/send/image` as multipart form data. */
export async function sendWaImage(o: WaOptions, png: Buffer, caption: string): Promise<TestOutcome> {
	const headers: Record<string, string> = { authorization: `Bearer ${o.token.trim()}` };
	if (o.device.trim()) headers['x-device-id'] = o.device.trim();
	const post = (flags: boolean) => {
		const form = new FormData();
		form.set('phone', o.to.trim());
		form.set('caption', caption);
		form.set('image', pngFile(png));
		if (flags) {
			form.set('is_forwarded', 'false');
			form.set('allow_reshare', 'false');
		}
		return upload(`${waBaseUrl(o.url)}/send/image`, form, headers);
	};
	try {
		// The schema wants real booleans, which multipart cannot carry: "false" arrives as text. Both
		// fields default to false, so leave them out, and send them only to a gateway that insists.
		let r = await post(false);
		if (r.status === 400) r = await post(true);
		if (r.status === 404) return { ok: false, message: 'gambar WhatsApp gagal: gateway tidak punya endpoint /send/image (HTTP 404)' };
		if (r.status >= 300) return { ok: false, message: `gambar WhatsApp gagal (HTTP ${r.status}): ${r.body}` };
		return { ok: true, message: 'gambar terkirim ke WhatsApp' };
	} catch (e) {
		return { ok: false, message: `gambar WhatsApp gagal: ${reason(e)}` };
	}
}
