import type { ReportData, ReportRow, ReportSection, Status } from './types';

const RANK: Record<Status, number> = { over: 4, error: 4, high: 3, warn: 2, info: 1, ok: 0 };

export function worstStatus(rep: ReportData | null): Status {
	if (!rep) return 'info';
	let worst: Status = 'ok';
	for (const s of rep.sections) for (const r of s.rows) if (RANK[r.status] > RANK[worst]) worst = r.status;
	if (rep.errors.length) worst = 'error';
	return worst;
}

export function countByStatus(rep: ReportData | null) {
	const out: Record<Status, number> = { ok: 0, warn: 0, high: 0, over: 0, info: 0, error: 0 };
	for (const s of rep?.sections ?? []) for (const r of s.rows) out[r.status] = (out[r.status] ?? 0) + 1;
	return out;
}

export function sectionCounts(sec: ReportSection | undefined): Partial<Record<Status, number>> {
	const out: Partial<Record<Status, number>> = {};
	for (const r of sec?.rows ?? []) out[r.status] = (out[r.status] ?? 0) + 1;
	return out;
}

export function section(rep: ReportData | null, id: string): ReportSection | undefined {
	return rep?.sections.find((s) => s.id === id);
}

function value(row: ReportRow | undefined, key: string): number | null {
	const v = row?.values?.[key];
	return typeof v === 'number' ? v : null;
}

export interface Stat {
	label: string;
	value: string;
	unit?: string;
	status: Status;
	detail?: string;
	/** 0..1 fill for the meter, when the row has a limit */
	ratio?: number;
}

export function headline(rep: ReportData | null): Stat[] {
	if (!rep) return [];
	const stats: Stat[] = [];

	const cost = section(rep, 'cost');
	if (cost?.rows[0]) {
		const y = value(cost.rows[0], 'amount');
		const mtd = value(cost.rows[1], 'amount');
		stats.push({
			label: 'Biaya kemarin',
			value: y === null ? (cost.rows[0].cells[1] ?? '—') : fmtNum(y, 2),
			unit: rep.currency,
			status: cost.rows[0].status,
			detail: mtd === null ? undefined : `Bulan ini ${fmtNum(mtd, 2)} ${rep.currency}`
		});
	}

	const a1 = section(rep, 'a1_hours');
	const ocpu = a1?.rows[0];
	if (ocpu) {
		const proj = value(ocpu, 'projected');
		const limit = value(ocpu, 'limit');
		stats.push({
			label: 'A1 OCPU-jam (proyeksi)',
			value: proj === null ? (ocpu.cells[2] ?? '—') : fmtNum(proj, 0),
			unit: limit === null ? undefined : `/ ${fmtNum(limit, 0)}`,
			status: ocpu.status,
			detail: value(ocpu, 'used') === null ? undefined : `terpakai ${fmtNum(value(ocpu, 'used')!, 0)}`,
			ratio: proj !== null && limit ? Math.min(1.4, proj / limit) : undefined
		});
	}

	const storage = section(rep, 'storage');
	const block = storage?.rows.find((r) => value(r, 'limit') !== null);
	if (block) {
		const used = value(block, 'used');
		const limit = value(block, 'limit');
		stats.push({
			label: block.cells[0] ?? 'Block volume',
			value: used === null ? (block.cells[1] ?? '—') : fmtNum(used, used < 10 ? 1 : 0),
			unit: limit === null ? undefined : `/ ${fmtNum(limit, 0)} GB`,
			status: block.status,
			ratio: used !== null && limit ? Math.min(1.4, used / limit) : undefined
		});
	}

	return stats;
}

export function fmtNum(n: number, digits = 0): string {
	return new Intl.NumberFormat('id-ID', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	}).format(n);
}

export function fmtWhen(iso: string | null | undefined, timeZone?: string): string {
	if (!iso) return '—';
	const d = new Date(iso);
	return new Intl.DateTimeFormat('id-ID', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone
	}).format(d);
}

export function fmtRelative(iso: string | null | undefined): string {
	if (!iso) return 'belum pernah';
	const at = new Date(iso).getTime();
	if (Number.isNaN(at)) return '—';
	const m = Math.round((Date.now() - at) / 60_000);
	if (m < 0) return 'baru saja';
	if (m < 1) return 'baru saja';
	if (m < 60) return `${m} menit lalu`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h} jam lalu`;
	const d = Math.round(h / 24);
	return `${d} hari lalu`;
}

export const STATUS_LABEL: Record<Status, string> = {
	ok: 'Aman',
	warn: 'Perhatian',
	high: 'Tinggi',
	over: 'Lewat',
	info: 'Info',
	error: 'Error'
};
