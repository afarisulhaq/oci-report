import { existsSync, accessSync, constants } from 'node:fs';
import { dirname, join, isAbsolute } from 'node:path';

export interface Problem {
	code: string;
	message: string;
}

export const REPORT_SCRIPT = process.env.REPORT_SCRIPT ?? '/opt/oci-report/oci_free_tier_report.py';
export const PYTHON_BIN = process.env.PYTHON_BIN ?? 'python3';

/**
 * Startup sanity check. The report script is a read-only mount, so a missing host folder shows up
 * as an empty directory: the app would look healthy and only fail when someone asks for a report.
 */
export function preflight(): Problem[] {
	const problems: Problem[] = [];

	if (!existsSync(REPORT_SCRIPT)) {
		problems.push({
			code: 'report_script_missing',
			message: `${REPORT_SCRIPT} tidak ada. Pasang script laporan di host lalu mount ke /opt/oci-report (lihat README).`
		});
	} else {
		try {
			accessSync(REPORT_SCRIPT, constants.R_OK);
		} catch {
			problems.push({ code: 'report_script_unreadable', message: `${REPORT_SCRIPT} tidak bisa dibaca user di dalam container.` });
		}
		const dir = dirname(REPORT_SCRIPT);
		const hasLocales = ['locales', 'oci_free_tier_report_locales'].some((d) => existsSync(join(dir, d)));
		if (!hasLocales) {
			problems.push({
				code: 'locales_missing',
				message: `Folder locales/ tidak ada di ${dir}. Tanpa itu laporan tetap jalan, tapi hanya bahasa Inggris.`
			});
		}
	}

	if (isAbsolute(PYTHON_BIN)) {
		if (!existsSync(PYTHON_BIN)) {
			problems.push({ code: 'python_missing', message: `${PYTHON_BIN} tidak ada di dalam container.` });
		}
	}

	if (!process.env.SETTINGS_KEY) {
		problems.push({
			code: 'settings_key_missing',
			message: 'SETTINGS_KEY kosong: token Telegram/WA akan dienkripsi dengan kunci acak di DATA_DIR. Set di .env.'
		});
	}

	if (!process.env.ORIGIN) {
		problems.push({
			code: 'origin_missing',
			message: 'ORIGIN kosong: login passkey akan gagal. Set ke URL publik, mis. https://oci.afhaq.com.'
		});
	}

	return problems;
}

export function logPreflight(): Problem[] {
	const problems = preflight();
	for (const p of problems) {
		const level = p.code === 'locales_missing' || p.code === 'settings_key_missing' ? 'warning' : 'error';
		console[level === 'error' ? 'error' : 'warn'](`[preflight] ${p.code}: ${p.message}`);
	}
	if (problems.length === 0) console.log('[preflight] ok');
	return problems;
}
