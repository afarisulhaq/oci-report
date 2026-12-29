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

/** `warn` starts at 70% of a limit: worth a look in the numbers, not an alarm. */
const FLAGGED = new Set<Status>(['high', 'over', 'error']);

/** Counted resources (compute, load balancers, databases) are free right up to the limit. */
const FULL_IS_FINE = new Set(['compute', 'other']);

export function needsAttention(sectionId: string, row: ReportRow): boolean {
	if (!FLAGGED.has(row.status)) return false;
	return !FULL_IS_FINE.has(sectionId) || row.status === 'over' || row.status === 'error';
}

export function verdict(rep: ReportData | null): { title: string; count: number } {
	if (!rep) return { title: 'Belum ada laporan', count: 0 };
	if (rep.setup_needed) return { title: 'Izin OCI belum lengkap', count: 0 };
	const issues = rep.sections.reduce((n, s) => n + s.rows.filter((r) => needsAttention(s.id, r)).length, 0);
	const count = rep.alerts.length || issues;
	const cost = section(rep, 'cost');
	if (cost?.rows.some((r) => r.status === 'over')) return { title: 'Ada tagihan bulan ini', count };
	if (count) {
		return { title: cost ? `Masih gratis, tapi ada ${count} yang perlu dicek` : `Ada ${count} yang perlu dicek`, count };
	}
	if (rep.errors.length) return { title: 'Sebagian data tidak terbaca', count: rep.errors.length };
	return { title: 'Semua aman dan gratis', count: 0 };
}

export interface HourSeries {
	/** [days elapsed, hours used], oldest first, always starting at the first of the month. */
	points: [number, number][];
	used: number;
	projected: number;
	limit: number;
	/** Day of the month on which the projection crosses the limit; null when it never does. */
	crossing: number | null;
}

export interface MonthTrend {
	/** Month name, for axis labels. */
	month: string;
	days: number;
	/** Full days covered by the billing data. */
	elapsed: number;
	hours: (HourSeries | null)[];
	/** One entry per day: amount billed, or null when unknown or still ahead. */
	bills: (number | null)[];
}

/** The report bills full UTC days up to yesterday, so on the 1st it still describes last month. */
function billingDay(rep: ReportData): Date | null {
	const at = new Date(rep.generated_at);
	if (Number.isNaN(at.getTime())) return null;
	return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - 1));
}

export function monthTrend(rep: ReportData | null, past: ReportData[] = []): MonthTrend | null {
	const last = rep && billingDay(rep);
	if (!rep || !last) return null;
	const days = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 0)).getUTCDate();
	const elapsed = last.getUTCDate();

	const sameMonth = [...past, rep].flatMap((r) => {
		const d = billingDay(r);
		if (!d || d.getUTCFullYear() !== last.getUTCFullYear() || d.getUTCMonth() !== last.getUTCMonth()) return [];
		return d.getUTCDate() <= elapsed ? [{ day: d.getUTCDate(), rep: r }] : [];
	});

	const hours = [0, 1].map((i): HourSeries | null => {
		const row = section(rep, 'a1_hours')?.rows[i];
		const used = value(row, 'used');
		const projected = value(row, 'projected');
		const limit = value(row, 'limit');
		if (used === null || projected === null || !limit) return null;
		const byDay = new Map<number, number>([[0, 0]]);
		for (const p of sameMonth) {
			const v = value(section(p.rep, 'a1_hours')?.rows[i], 'used');
			if (v !== null) byDay.set(p.day, v);
		}
		byDay.set(elapsed, used);
		const rate = days > elapsed ? (projected - used) / (days - elapsed) : 0;
		const crossing =
			used <= limit && projected > limit && rate > 0
				? Math.min(days, Math.floor(elapsed + (limit - used) / rate) + 1)
				: null;
		return { points: [...byDay].sort((a, b) => a[0] - b[0]), used, projected, limit, crossing };
	});

	const bills: (number | null)[] = Array(days).fill(null);
	const total = value(section(rep, 'cost')?.rows[1], 'amount');
	// A zero month-to-date total proves every elapsed day was free, even without a report for it.
	if (total !== null && total < 0.005) bills.fill(0, 0, elapsed);
	else {
		for (const p of sameMonth) {
			const v = value(section(p.rep, 'cost')?.rows[0], 'amount');
			if (v !== null) bills[p.day - 1] = v;
		}
	}

	const month = new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(last);
	return { month, days, elapsed, hours, bills };
}

/** Headline and advice for one A1 series, shared by the page and the channel image. */
export function hoursAdvice(h: HourSeries, unit: string, month: string): { lead: string; tip: string } {
	const over = h.projected - h.limit;
	if (h.used > h.limit) {
		return { lead: 'Sudah lewat batas gratis.', tip: `Kelebihannya ${fmtNum(h.used - h.limit)} ${unit} dan bisa ditagih.` };
	}
	if (over > 0) {
		return {
			lead: h.crossing ? `Bakal lewat batas pada ${h.crossing} ${month}.` : 'Bakal lewat batas bulan ini.',
			tip: `Kurangi ${fmtNum(Math.ceil(over))} ${unit}: matikan atau kecilkan VM A1.`
		};
	}
	const left = `Sisa ${fmtNum(h.limit - h.projected)} ${unit} di akhir bulan.`;
	return h.projected / h.limit >= 0.9
		? { lead: 'Hampir menyentuh batas.', tip: `${left} Jangan tambah VM A1 dulu.` }
		: { lead: 'Aman sampai akhir bulan.', tip: left };
}

export interface VmView {
	name: string;
	shape: string;
	cpu: number | null;
	ram: number | null;
	disk: string;
	status: Status;
	label: string;
}

export function vmViews(rep: ReportData | null): VmView[] {
	return (section(rep, 'idle')?.rows ?? [])
		.filter((r) => r.cells[1] || r.cells[2])
		.map((r) => {
			const size = [r.cells[1], r.cells[2]].flatMap((c) => c?.match(/\/\s*([\d.,]+\s\w+)/)?.[1] ?? []);
			return {
				name: r.cells[0],
				shape: size.join(', '),
				cpu: value(r, 'cpu_p95'),
				ram: value(r, 'mem_p95'),
				disk: value(r, 'disk_total_bytes') ? `${r.cells[3]} GiB` : '',
				status: r.status,
				label: r.status === 'ok' ? 'Aman' : r.status === 'info' ? 'Tanpa metrik' : 'Berisiko diambil'
			};
		});
}

/** What a free slot says under its blocks. */
export function slotCaption(r: ReportRow): string {
	const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
	const used = n(r.values?.used);
	const limit = n(r.values?.limit);
	if (used > limit) return `${fmtNum(used)} dari ${fmtNum(limit)}, bisa ditagih`;
	if (!used) return 'Belum dipakai';
	const left = limit - used;
	return left === 0 ? 'Penuh, tetap gratis' : `Sisa ${fmtNum(left, Number.isInteger(left) ? 0 : 1)} dari ${fmtNum(limit)}`;
}
