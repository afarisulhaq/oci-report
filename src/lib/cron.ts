// Minimal 5-field cron: wildcards, lists, ranges, steps. Sunday is 0 or 7.
type Field = Set<number>;

function parseField(spec: string, min: number, max: number): Field {
	const out = new Set<number>();
	for (const part of spec.split(',')) {
		const [range, stepRaw] = part.split('/');
		const step = stepRaw ? Number(stepRaw) : 1;
		if (!Number.isInteger(step) || step < 1) throw new Error(`bad step in "${part}"`);
		let lo: number;
		let hi: number;
		if (range === '*' || range === '') {
			lo = min;
			hi = max;
		} else if (range.includes('-')) {
			const [a, b] = range.split('-').map(Number);
			lo = a;
			hi = b;
		} else {
			lo = Number(range);
			hi = stepRaw ? max : lo;
		}
		if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < min || hi > max || lo > hi) {
			throw new Error(`bad range in "${part}" (allowed ${min}-${max})`);
		}
		for (let v = lo; v <= hi; v += step) out.add(v);
	}
	return out;
}

export interface Cron {
	minute: Field;
	hour: Field;
	dom: Field;
	month: Field;
	dow: Field;
}

export function parseCron(expr: string): Cron {
	const f = expr.trim().split(/\s+/);
	if (f.length !== 5) throw new Error('expected 5 fields: minute hour day-of-month month day-of-week');
	return {
		minute: parseField(f[0], 0, 59),
		hour: parseField(f[1], 0, 23),
		dom: parseField(f[2], 1, 31),
		month: parseField(f[3], 1, 12),
		dow: new Set([...parseField(f[4], 0, 7)].map((d) => d % 7))
	};
}

export function cronMatches(cron: Cron, d: Date): boolean {
	return (
		cron.minute.has(d.getMinutes()) &&
		cron.hour.has(d.getHours()) &&
		cron.dom.has(d.getDate()) &&
		cron.month.has(d.getMonth() + 1) &&
		cron.dow.has(d.getDay())
	);
}

/** Local wall-clock parts of `date` in `timeZone`. */
export function zonedParts(date: Date, timeZone: string) {
	const fmt = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		weekday: 'short'
	});
	const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
	const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	return {
		year: Number(parts.year),
		month: Number(parts.month),
		day: Number(parts.day),
		hour: Number(parts.hour),
		minute: Number(parts.minute),
		dow: dows.indexOf(parts.weekday)
	};
}

export function matchesInZone(cron: Cron, date: Date, timeZone: string): boolean {
	const p = zonedParts(date, timeZone);
	return (
		cron.minute.has(p.minute) &&
		cron.hour.has(p.hour) &&
		cron.dom.has(p.day) &&
		cron.month.has(p.month) &&
		cron.dow.has(p.dow)
	);
}

/** Next fire time, computed by scanning minutes (bounded to ~5 weeks). */
export function nextRun(expr: string, timeZone: string, from = new Date()): Date | null {
	let cron: Cron;
	try {
		cron = parseCron(expr);
	} catch {
		return null;
	}
	const start = new Date(from.getTime());
	start.setSeconds(0, 0);
	for (let i = 1; i <= 60 * 24 * 35; i++) {
		const t = new Date(start.getTime() + i * 60_000);
		if (matchesInZone(cron, t, timeZone)) return t;
	}
	return null;
}

export function isValidCron(expr: string): boolean {
	try {
		parseCron(expr);
		return true;
	} catch {
		return false;
	}
}
