import { describe, expect, test } from 'bun:test';
import { describeDevice } from './passkey';

const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';

describe('describeDevice', () => {
	test('names an Android phone, not Linux', () => {
		const ua = `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Mobile Safari/537.36`;
		expect(describeDevice(ua, 'SM-S918B')).toBe('Android SM-S918B, Chrome');
		expect(describeDevice(ua)).toBe('Android, Chrome');
	});
	test('reads the model from older user agents', () => {
		expect(describeDevice(`Mozilla/5.0 (Linux; Android 13; Redmi Note 12 Build/TKQ1) ${CHROME} Mobile Safari/537.36`)).toBe('Android Redmi Note 12, Chrome');
		expect(describeDevice('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0')).toBe('Android, Firefox');
	});
	test('names other systems', () => {
		expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('iPhone, Safari');
		expect(describeDevice(`Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`)).toBe('Linux, Chrome');
		expect(describeDevice(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36 Edg/143.0.0.0`)).toBe('Windows, Edge');
	});
});
