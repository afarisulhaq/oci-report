import { describe, expect, test } from 'bun:test';
import { countByStatus, fmtNum, fmtRelative, section, sectionCounts, worstStatus } from './report-view';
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
