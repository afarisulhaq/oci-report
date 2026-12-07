import { describe, expect, test } from 'bun:test';
import { isValidCron, nextRun, parseCron, cronMatches, zonedParts } from './cron';

describe('cron', () => {
	test('accepts the shapes the settings form allows', () => {
		for (const expr of ['0 7 * * *', '15 6 * * 1-5', '*/30 * * * *', '0 0 1,15 * *', '5 4 * * 0']) {
			expect(isValidCron(expr)).toBe(true);
		}
	});

	test('rejects malformed or out-of-range expressions', () => {
		for (const expr of ['', '0 7 * *', 'bad cron', '61 * * * *', '* 25 * * *', '0 0 32 * *', '0 0 * 13 *', '0 0 * * 8']) {
			expect(isValidCron(expr)).toBe(false);
		}
	});

	test('matches weekday ranges and steps', () => {
		const weekday = parseCron('0 7 * * 1-5');
		// 2026-12-07 is a Monday, 2026-12-06 a Sunday.
		expect(cronMatches(weekday, new Date('2026-12-07T07:00:00Z'))).toBe(true);
		expect(cronMatches(weekday, new Date('2026-12-06T07:00:00Z'))).toBe(false);
		const step = parseCron('*/15 * * * *');
		expect(cronMatches(step, new Date('2026-12-07T07:45:00Z'))).toBe(true);
		expect(cronMatches(step, new Date('2026-12-07T07:46:00Z'))).toBe(false);
	});

	test('resolves the timezone before matching', () => {
		// 23:30 UTC is already 06:30 next day in Jakarta (UTC+7).
		const parts = zonedParts(new Date('2026-12-07T23:30:00Z'), 'Asia/Jakarta');
		expect(parts.hour).toBe(6);
		expect(parts.day).toBe(8);
	});

	test('nextRun lands on the next occurrence, not now', () => {
		// 00:30 UTC is 07:30 Jakarta: today's 07:00 already passed, so the next one is tomorrow.
		const next = nextRun('0 7 * * *', 'Asia/Jakarta', new Date('2026-12-07T00:30:00Z'));
		expect(next!.toISOString()).toBe('2026-12-08T00:00:00.000Z');
		const later = nextRun('0 7 * * *', 'Asia/Jakarta', new Date('2026-12-07T00:00:00Z'));
		expect(later!.toISOString()).toBe('2026-12-08T00:00:00.000Z');
	});

	test('nextRun returns null for garbage instead of throwing', () => {
		expect(nextRun('nope', 'Asia/Jakarta')).toBeNull();
	});
});
