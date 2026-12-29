import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { db } from './db';
import { channels, getSetting, reportEnv } from './settings';
import { REPORT_SCRIPT as SCRIPT, PYTHON_BIN as PYTHON, scriptMissingReason } from './preflight';
import { sendTelegramImage, sendWaImage } from './deliver';
import { monthTrend, verdict } from '$lib/report-view';
import type { ReportData, RunSummary } from '$lib/types';

const DATA_DIR = resolve(process.env.DATA_DIR ?? './data');
export const SNAPSHOT_DIR = resolve(DATA_DIR, 'snapshot');
const TIMEOUT_MS = Number(process.env.REPORT_TIMEOUT_MS ?? 180_000);

export interface RunResult {
	id: number;
	ok: boolean;
	exitCode: number;
	stderr: string;
	/** One-line reason when the run failed; null on success. */
	error: string | null;
	durationMs: number;
	report: ReportData | null;
}

let running: Promise<RunResult> | null = null;

export const isRunning = () => running !== null;

/** Build one report and push it to the enabled channels. Single-flight: concurrent callers share the run. */
export function runReport(trigger: string, only?: string[]): Promise<RunResult> {
	if (running) return running;
	running = execute(trigger, only).finally(() => {
		running = null;
	});
	return running;
}

/** PNG of the dashboard for chat. Loaded on demand: the renderer is only needed when a channel is on. */
export async function reportImage(rep: ReportData): Promise<Buffer> {
	const { renderCard } = await import('./card');
	return renderCard(rep, monthTrend(rep, recentReports()), getSetting('timezone'));
}

/** Sends the picture after the text report. Returns problems; a failed picture never fails the run. */
async function sendImages(rep: ReportData, list: string[]): Promise<string[]> {
	const telegram = list.includes('telegram');
	const wa = list.includes('wa');
	if (!getSetting('send_image') || rep.setup_needed || (!telegram && !wa)) return [];
	if (getSetting('quiet') && !rep.alerts.length && !rep.errors.length) return [];
	try {
		const png = await reportImage(rep);
		const caption = verdict(rep).title;
		const sent = await Promise.all([
			telegram && sendTelegramImage(getSetting('telegram_bot_token'), getSetting('telegram_chat_id'), png, caption),
			wa &&
				sendWaImage(
					{
						url: getSetting('wa_gateway_url'),
						token: getSetting('wa_gateway_token'),
						to: getSetting('wa_to'),
						device: getSetting('wa_device_id')
					},
					png,
					caption
				)
		]);
		return sent.flatMap((r) => (r && !r.ok ? [r.message] : []));
	} catch (e) {
		return [`gambar laporan gagal dibuat: ${(e as Error).message}`];
	}
}

function execute(trigger: string, only?: string[]): Promise<RunResult> {
	mkdirSync(SNAPSHOT_DIR, { recursive: true });
	if (!existsSync(SCRIPT)) {
		const message = `script laporan tidak ditemukan: ${SCRIPT}. ${scriptMissingReason()}`;
		const runId = Number(
			db.prepare('INSERT INTO run (started_at, channels, error) VALUES (?, ?, ?)')
				.run(new Date().toISOString(), trigger, message).lastInsertRowid
		);
		return Promise.resolve({
			id: runId,
			ok: false,
			exitCode: 127,
			stderr: message,
			error: message,
			durationMs: 0,
			report: null
		});
	}
	const list = only && only.length ? only : channels();
	const started = Date.now();
	const stderrChunks: string[] = [];
	const insert = db.prepare(
		'INSERT INTO run (started_at, channels, error) VALUES (?, ?, ?)'
	);
	const runId = Number(insert.run(new Date(started).toISOString(), `${trigger}:${list.join(',')}`, null).lastInsertRowid);

	const args = [SCRIPT, '--to', list.join(','), '--out', SNAPSHOT_DIR];

	return new Promise<RunResult>((done) => {
		let finished = false;
		const finish = async (exitCode: number, error: string | null) => {
			if (finished) return;
			finished = true;
			const durationMs = Date.now() - started;
			const stderr = stderrChunks.join('').slice(-8000);
			let report: ReportData | null = null;
			const snapshot = resolve(SNAPSHOT_DIR, 'report.json');
			if (exitCode === 0 && existsSync(snapshot)) {
				try {
					report = JSON.parse(readFileSync(snapshot, 'utf8')) as ReportData;
				} catch (e) {
					error = `report.json tidak bisa dibaca: ${(e as Error).message}`;
				}
			}
			const ok = exitCode === 0 && report !== null;
			// Keep the reason we already know (timeout, bad JSON) instead of digging through stderr.
			const problems = ok && report ? await sendImages(report, list) : [];
			const reason = ok ? problems.join('; ') || null : (error ?? stderr.split('\n').filter(Boolean).pop() ?? `exit ${exitCode}`);
			db.prepare(
				`UPDATE run SET finished_at = ?, ok = ?, exit_code = ?, duration_ms = ?, error = ?, stderr = ?, report_json = ?
				 WHERE id = ?`
			).run(
				new Date().toISOString(),
				ok ? 1 : 0,
				exitCode,
				durationMs,
				reason,
				stderr,
				report ? JSON.stringify(report) : null,
				runId
			);
			prune();
			done({ id: runId, ok, exitCode, stderr, error: reason, durationMs, report });
		};

		let child;
		try {
			child = spawn(PYTHON, args, {
				cwd: SNAPSHOT_DIR,
				env: { ...process.env, ...reportEnv(), REPORT_TO: list.join(','), WEB_DIR: SNAPSHOT_DIR },
				stdio: ['ignore', 'pipe', 'pipe']
			});
		} catch (e) {
			void finish(127, `tidak bisa menjalankan ${PYTHON}: ${(e as Error).message}`);
			return;
		}

		const timer = setTimeout(() => {
			child.kill('SIGKILL');
			void finish(124, `melewati batas waktu ${Math.round(TIMEOUT_MS / 1000)} detik`);
		}, TIMEOUT_MS);

		child.stdout.on('data', (b) => stderrChunks.push(b.toString()));
		child.stderr.on('data', (b) => stderrChunks.push(b.toString()));
		child.on('error', (e) => {
			clearTimeout(timer);
			void finish(127, `tidak bisa menjalankan ${PYTHON}: ${e.message}`);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			void finish(code ?? 1, null);
		});
	});
}

function prune() {
	const keep = Math.max(20, getSetting('keep_runs'));
	db.prepare(
		`DELETE FROM run WHERE id NOT IN (SELECT id FROM run ORDER BY started_at DESC LIMIT ?)`
	).run(keep);
}

function parseRun(row: { report_json: string | null } & RunSummary): ReportData | null {
	if (!row.report_json) return null;
	try {
		return JSON.parse(row.report_json) as ReportData;
	} catch {
		return null;
	}
}

export interface Snapshot {
	run: RunSummary | null;
	report: ReportData | null;
	previous: ReportData | null;
}

export function latest(): Snapshot {
	const rows = db
		.prepare('SELECT * FROM run ORDER BY started_at DESC LIMIT 2')
		.all() as ({ report_json: string | null } & RunSummary)[];
	const run = rows[0] ? { ...rows[0] } : null;
	if (run) delete (run as { report_json?: string | null }).report_json;
	return {
		run,
		report: rows[0] ? parseRun(rows[0]) : null,
		previous: rows[1] ? parseRun(rows[1]) : null
	};
}

/** Successful reports from the last 32 days, oldest first: enough to redraw the current month. */
export function recentReports(): ReportData[] {
	const since = new Date(Date.now() - 32 * 86_400_000).toISOString();
	const rows = db
		.prepare('SELECT report_json FROM run WHERE ok = 1 AND started_at >= ? ORDER BY started_at')
		.all(since) as { report_json: string | null }[];
	return rows.flatMap((r) => parseRun(r as Parameters<typeof parseRun>[0]) ?? []);
}

export function history(limit = 60): RunSummary[] {
	return db
		.prepare(
			'SELECT id, started_at, finished_at, ok, exit_code, duration_ms, channels, error FROM run ORDER BY started_at DESC LIMIT ?'
		)
		.all(limit) as RunSummary[];
}

/** Sparkline series: one point per run, from the A1 usage row when it exists. */
export function series(limit = 40): { at: string; ok: boolean }[] {
	return db
		.prepare('SELECT started_at AS at, ok FROM run ORDER BY started_at DESC LIMIT ?')
		.all(limit)
		.reverse() as { at: string; ok: boolean }[];
}
