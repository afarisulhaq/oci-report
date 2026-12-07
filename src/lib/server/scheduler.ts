import { db } from './db';
import { getSetting } from './settings';
import { matchesInZone, parseCron } from '$lib/cron';
import { isRunning, runReport } from './report';

const TICK_MS = 30_000;

declare global {
	// eslint-disable-next-line no-var
	var __ociScheduler: { timer: ReturnType<typeof setInterval>; lastKey: string } | undefined;
}

function stamp(d = new Date()): string {
	return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}-${d.getHours()}-${d.getMinutes()}`;
}

/** Runs the schedule inside the app: no crontab, no systemd timer, one source of truth. */
export function startScheduler(): void {
	if (globalThis.__ociScheduler) return;
	const state = { timer: setInterval(tick, TICK_MS), lastKey: '' };
	globalThis.__ociScheduler = state;
	setTimeout(tick, 5_000); // first check shortly after boot
}

async function tick(): Promise<void> {
	if (isRunning()) return;
	const state = globalThis.__ociScheduler;
	if (!state) return;
	let cron;
	try {
		cron = parseCron(getSetting('schedule'));
	} catch {
		return;
	}
	const now = new Date();
	if (!matchesInZone(cron, now, getSetting('timezone'))) return;
	const key = stamp(now);
	if (state.lastKey === key) return;
	// Survive a restart inside the same minute: look at the persisted history.
	const recent = db
		.prepare("SELECT count(*) AS n FROM run WHERE started_at > ? AND channels NOT LIKE 'manual%'")
		.get(new Date(now.getTime() - 90_000).toISOString()) as { n: number };
	if (recent.n > 0) {
		state.lastKey = key;
		return;
	}
	state.lastKey = key;
	await runReport('schedule').catch(() => {});
}
