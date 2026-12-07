import type { Actions, PageServerLoad } from './$types';
import { isRunning, latest, runReport, series } from '$lib/server/report';
import { channels, getSetting } from '$lib/server/settings';
import { nextRun } from '$lib/cron';

export const load: PageServerLoad = async () => {
	const snap = latest();
	const schedule = getSetting('schedule');
	const timezone = getSetting('timezone');
	return {
		...snap,
		schedule,
		timezone,
		next: nextRun(schedule, timezone)?.toISOString() ?? null,
		running: isRunning(),
		channels: channels(),
		history: series(30)
	};
};

export const actions: Actions = {
	refresh: async () => {
		if (isRunning()) return { ok: false, message: 'Laporan sedang dibuat, tunggu sebentar.' };
		const result = await runReport('manual');
		return {
			ok: result.ok,
			message: result.ok
				? `Laporan diperbarui dalam ${(result.durationMs / 1000).toFixed(1)} detik.`
				: `Gagal (exit ${result.exitCode}): ${result.stderr.split('\n').filter(Boolean).pop() ?? 'tidak ada detail'}`
		};
	}
};
