import { describe, expect, test } from 'bun:test';
import {
	countByStatus,
	fmtNum,
	fmtRelative,
	hoursAdvice,
	monthTrend,
	section,
	sectionCounts,
	verdict,
	vmViews,
	worstStatus
} from './report-view';
import type { ReportData } from './types';

const rep: ReportData = {
	generated_at: '2026-12-08T07:00:00+07:00',
	timezone: 'WIB',
	region: 'ap-singapore-1',
	currency: 'USD',
	account: 'free',
	lang: 'id',
	alerts: [],
	errors: [],
	setup_needed: false,
	sections: [
		{
			id: 'compute',
			title: 'Compute',
			columns: ['Compute', 'Jumlah', 'Batas'],
			rows: [
				{ cells: ['Micro', '2', '2'], status: 'high', values: { used: 2, limit: 2 } },
				{ cells: ['A1', '2', '2'], status: 'ok', values: { used: 2, limit: 2 } }
			],
			note: ''
		},
		{
			id: 'a1_hours',
			title: 'A1 jam',
			columns: ['A1 jam', 'Terpakai', 'Proyeksi', 'Batas'],
			rows: [{ cells: ['OCPU-jam', '412', '1884', '1500'], status: 'over', values: { used: 412, projected: 1884, limit: 1500 } }],
			note: ''
		}
	]
};

describe('report view', () => {
	test('worst status wins, error ranks with over', () => {
		expect(worstStatus(rep)).toBe('over');
		expect(worstStatus(null)).toBe('info');
		expect(worstStatus({ ...rep, errors: ['auth failed'] })).toBe('error');
	});

	test('counts and per-section tallies', () => {
		expect(countByStatus(rep)).toMatchObject({ ok: 1, high: 1, over: 1 });
		expect(sectionCounts(section(rep, 'compute'))).toEqual({ high: 1, ok: 1 });
		expect(sectionCounts(undefined)).toEqual({});
	});

	test('lookup by id survives a missing section', () => {
		expect(section(rep, 'storage')).toBeUndefined();
		expect(section(null, 'compute')).toBeUndefined();
	});

	test('indonesian number formatting', () => {
		expect(fmtNum(1884)).toBe('1.884');
		expect(fmtNum(0.42, 2)).toBe('0,42');
		expect(fmtNum(1500.5)).toBe('1.501');
	});

	test('relative time degrades gracefully on bad input', () => {
		expect(fmtRelative(null)).toBe('belum pernah');
		expect(fmtRelative('not a date')).toBe('—');
		expect(fmtRelative(new Date(Date.now() - 90_000).toISOString())).toContain('menit');
	});
});

/** A December report covering `day` full days. */
const december = (day: number, used: number, projected: number, bill = [0, 0]): ReportData => ({
	...rep,
	generated_at: `2026-12-${String(day + 1).padStart(2, '0')}T07:00:00+07:00`,
	sections: [
		{ id: 'cost', title: 'Biaya', columns: [], rows: bill.map((amount) => ({ cells: ['', ''], status: amount ? 'over' : 'ok', values: { amount } })) },
		{ id: 'a1_hours', title: 'A1', columns: [], rows: [{ cells: [], status: 'ok', values: { used, projected, limit: 1500 } }] }
	]
});

describe('month trend', () => {
	test('stitches this month together and finds the crossing day', () => {
		const now = december(17, 864, 1536);
		const old = { ...december(5, 288, 1500), generated_at: '2026-11-06T07:00:00+07:00' };
		const t = monthTrend(now, [old, december(4, 192, 1488)])!;
		expect(t).toMatchObject({ month: 'Desember', days: 31, elapsed: 17 });
		expect(t.hours[0]!.points).toEqual([[0, 0], [4, 192], [17, 864]]);
		expect(t.hours[0]!.crossing).toBe(31);
		expect(t.hours[1]).toBeNull();
		expect(hoursAdvice(t.hours[0]!, 'jam', t.month).lead).toBe('Bakal lewat batas pada 31 Desember.');
	});

	test('on the 1st it still describes the finished month', () => {
		const t = monthTrend({ ...december(30, 0, 0), generated_at: '2027-01-01T07:00:00+07:00' })!;
		expect(t).toMatchObject({ month: 'Desember', days: 31, elapsed: 31 });
	});

	test('zero total proves free days; a bill only marks days we saw', () => {
		expect(monthTrend(december(3, 0, 0))!.bills.slice(0, 4)).toEqual([0, 0, 0, null]);
		const billed = monthTrend(december(3, 0, 0, [0.5, 0.5]), [december(1, 0, 0)])!;
		expect(billed.bills.slice(0, 4)).toEqual([0, null, 0.5, null]);
	});

	test('bad dates and missing reports give no trend', () => {
		expect(monthTrend(null)).toBeNull();
		expect(monthTrend({ ...rep, generated_at: 'nope' })).toBeNull();
	});
});

describe('verdict', () => {
	test('a full compute allowance is not an issue, a paid month is', () => {
		const full = { ...rep, sections: [rep.sections[0]] };
		expect(verdict(full).count).toBe(0);
		expect(verdict(rep).count).toBe(1);
		expect(verdict(december(3, 0, 0, [1, 1])).title).toBe('Ada tagihan bulan ini');
		expect(verdict(null).title).toBe('Belum ada laporan');
	});

	test('vm views skip the empty placeholder row', () => {
		const idle = (cells: string[], values = {}) => ({ ...rep, sections: [{ id: 'idle', title: '', columns: [], rows: [{ cells, status: 'high' as const, values }] }] });
		expect(vmViews(idle(['tidak ada VM aktif', '', '']))).toEqual([]);
		expect(vmViews(idle(['w', '0,07 / 1 OCPU (6,8%)', '0,85 / 6 GB (14,1%)'], { cpu_p95: 6.8, mem_p95: 14.1 }))[0]).toMatchObject({
			shape: '1 OCPU, 6 GB', cpu: 6.8, ram: 14.1, label: 'Berisiko diambil'
		});
	});
});
