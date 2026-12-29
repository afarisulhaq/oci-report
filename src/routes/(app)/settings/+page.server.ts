import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getSetting, publicSettings, setSetting } from '$lib/server/settings';
import { isValidCron } from '$lib/cron';
import { hashPassword, endAllSessions, getUser } from '$lib/server/auth';
import { passkeys, removePasskey, renamePasskey } from '$lib/server/webauthn';
import { sendTelegramImage, sendWaImage, testTelegram, testWa, waBaseUrl, type TestOutcome } from '$lib/server/deliver';
import { latest, reportImage } from '$lib/server/report';

const TZ_OK = (tz: string) => {
	try {
		new Intl.DateTimeFormat('en', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
};

/** Follows a successful text test with the real picture, when the switch is on and a report exists. */
async function withImage(text: TestOutcome, wanted: boolean, send: (png: Buffer) => Promise<TestOutcome>) {
	if (!text.ok) return fail(502, { error: text.message });
	if (!wanted) return { saved: true, message: text.message };
	const { report } = latest();
	if (!report || report.setup_needed) {
		return { saved: true, message: `${text.message} Gambar belum dikirim karena belum ada laporan.` };
	}
	const image = await reportImage(report).then(send, (e: Error) => ({ ok: false, message: `gambar gagal dibuat: ${e.message}` }));
	return image.ok
		? { saved: true, message: `${text.message} Gambar laporan ikut terkirim.` }
		: fail(502, { error: `Pesan teks terkirim, tapi ${image.message}` });
}

export const load: PageServerLoad = async () => ({
	settings: publicSettings(),
	passkeys: passkeys().map((p) => ({ id: p.id, name: p.name, created_at: p.created_at })),
	report_script: process.env.REPORT_SCRIPT ?? '/opt/oci-report/oci_free_tier_report.py'
});

export const actions: Actions = {
	save: async ({ request }) => {
		const f = await request.formData();
		const str = (k: string) => String(f.get(k) ?? '').trim();
		const bool = (k: string) => f.get(k) === 'on' || f.get(k) === '1';

		const schedule = str('schedule') || '0 7 * * *';
		const timezone = str('timezone') || 'Asia/Jakarta';
		if (!isValidCron(schedule)) return fail(400, { error: 'Jadwal cron tidak valid. Contoh: 0 7 * * *' });
		if (!TZ_OK(timezone)) return fail(400, { error: `Zona waktu "${timezone}" tidak dikenal.` });

		const waUrl = waBaseUrl(str('wa_gateway_url') || 'https://wa-gateway.afhaq.com/api/gateway');
		if (!/^https:\/\/[\w.-]+/.test(waUrl)) return fail(400, { error: 'URL gateway harus https://…' });
		const waTo = str('wa_to');
		if (bool('wa_enabled') && waTo && !/^\+?[\d\s-]{8,20}(@s\.whatsapp\.net)?$/.test(waTo)) {
			return fail(400, { error: 'Nomor WhatsApp tidak valid. Contoh: 6281234567890@s.whatsapp.net' });
		}

		setSetting('language', str('language') === 'en' ? 'en' : 'id');
		setSetting('schedule', schedule);
		setSetting('timezone', timezone);
		setSetting('quiet', bool('quiet'));
		setSetting('send_image', bool('send_image'));
		setSetting('keep_runs', Math.max(20, Math.min(5000, Number(str('keep_runs')) || 400)));

		setSetting('telegram_enabled', bool('telegram_enabled'));
		setSetting('telegram_chat_id', str('telegram_chat_id'));
		if (str('telegram_bot_token')) setSetting('telegram_bot_token', str('telegram_bot_token'));

		setSetting('wa_enabled', bool('wa_enabled'));
		setSetting('wa_gateway_url', waUrl);
		setSetting('wa_to', waTo);
		setSetting('wa_device_id', str('wa_device_id'));
		if (str('wa_gateway_token')) setSetting('wa_gateway_token', str('wa_gateway_token'));

		if (bool('telegram_enabled') && (!getSetting('telegram_bot_token') || !getSetting('telegram_chat_id'))) {
			return fail(400, { error: 'Telegram aktif tapi token atau chat ID belum diisi.' });
		}
		if (bool('wa_enabled') && (!getSetting('wa_gateway_token') || !getSetting('wa_to'))) {
			return fail(400, { error: 'WhatsApp aktif tapi API key atau nomor belum diisi.' });
		}
		return { saved: true, message: 'Pengaturan disimpan.' };
	},

	/** Channel test: talks to Telegram/the gateway directly, using the values as typed. No report run. */
	test: async ({ request }) => {
		const f = await request.formData();
		const channel = String(f.get('channel') ?? '');
		// The password fields are blank unless the user typed a replacement, so fall back to storage.
		const field = (k: string, stored: string) => String(f.get(k) ?? '').trim() || stored;

		const image = f.get('send_image') === 'on';

		if (channel === 'telegram') {
			const token = field('telegram_bot_token', getSetting('telegram_bot_token'));
			const chat = field('telegram_chat_id', getSetting('telegram_chat_id'));
			return withImage(await testTelegram(token, chat), image, (png) => sendTelegramImage(token, chat, png, 'Contoh gambar laporan'));
		}

		if (channel === 'wa' || channel === 'whatsapp') {
			const target = {
				url: field('wa_gateway_url', getSetting('wa_gateway_url')),
				token: field('wa_gateway_token', getSetting('wa_gateway_token')),
				to: field('wa_to', getSetting('wa_to')),
				device: field('wa_device_id', getSetting('wa_device_id'))
			};
			return withImage(await testWa(target), image, (png) => sendWaImage(target, png, 'Contoh gambar laporan'));
		}

		return fail(400, { error: `Channel tidak dikenal: ${channel || '(kosong)'}` });
	},

	password: async ({ request }) => {
		const f = await request.formData();
		const pw = String(f.get('password') ?? '');
		if (pw.length < 12) return fail(400, { error: 'Password minimal 12 karakter.' });
		if (pw !== String(f.get('confirm') ?? '')) return fail(400, { error: 'Konfirmasi password tidak sama.' });
		if (!getUser()) return fail(400, { error: 'Tidak ada user.' });
		(await import('$lib/server/auth')).setPassword(await hashPassword(pw));
		endAllSessions();
		return { saved: true, message: 'Password diganti. Semua sesi lain sudah dikeluarkan, silakan masuk lagi.' };
	},

	'revoke-sessions': async () => {
		endAllSessions();
		return { saved: true, message: 'Semua sesi dikeluarkan.' };
	},

	'rename-passkey': async ({ request }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim().slice(0, 40);
		if (!name) return fail(400, { error: 'Nama passkey tidak boleh kosong.' });
		renamePasskey(Number(f.get('id')), name);
		return { saved: true, message: 'Nama passkey diperbarui.' };
	},
	'remove-passkey': async ({ request }) => {
		const f = await request.formData();
		removePasskey(Number(f.get('id')));
		return { saved: true, message: 'Passkey dihapus.' };
	}
};
