import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import medium from './fonts/PlusJakartaSans_500Medium.ttf?inline';
import bold from './fonts/PlusJakartaSans_700Bold.ttf?inline';
import black from './fonts/PlusJakartaSans_800ExtraBold.ttf?inline';
import { fmtNum, hoursAdvice, needsAttention, section, verdict, vmViews, type MonthTrend } from '$lib/report-view';
import type { ReportData, ReportRow } from '$lib/types';

/**
 * The dashboard as one picture for chat channels. Drawn as SVG and rasterised in-process: a headless
 * browser would add hundreds of MB to the image and does not fit in a 1 GB Always Free VM.
 */

const C = {
	bg: '#f4f3f1', card: '#ffffff', ink: '#1b1a1f', muted: '#66646e', sunk: '#efedea', track: '#e2dfda',
	orange: '#ff7a2f', green: '#22b573', blue: '#2e7bff', pink: '#ff5a88', red: '#e5383b'
};
const CHIP = {
	good: ['#dcf6e8', '#0b6b41'], risk: ['#ffeadd', '#a8430a'], bad: ['#ffe3e1', '#b3201f'], none: ['#efedea', '#5a5862']
} as const;
const W = 1080;
const PAD = 48;
const INNER = W - PAD * 2;

let fontFiles: string[] | null = null;

/** resvg only reads fonts from disk, while the build ships them inside the bundle. */
function fonts(): string[] {
	if (fontFiles?.every((f) => existsSync(f))) return fontFiles;
	const dir = resolve(process.env.DATA_DIR ?? './data', 'fonts');
	mkdirSync(dir, { recursive: true });
	fontFiles = Object.entries({ medium, bold, black }).map(([name, uri]) => {
		const file = resolve(dir, `${name}.ttf`);
		writeFileSync(file, Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
		return file;
	});
	return fontFiles;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function text(x: number, y: number, size: number, s: string, o: { w?: 500 | 700 | 800; c?: string; a?: 'start' | 'middle' | 'end' } = {}) {
	const { w = 500, c = C.ink, a = 'start' } = o;
	const tight = w === 800 ? ` letter-spacing="${(-size * 0.035).toFixed(1)}"` : '';
	return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${c}" text-anchor="${a}"${tight}>${esc(s)}</text>`;
}

function wrap(s: string, max: number): string[] {
	const lines: string[] = [''];
	for (const word of s.split(' ')) {
		const cur = lines[lines.length - 1];
		if (cur && cur.length + word.length + 1 > max) lines.push(word);
		else lines[lines.length - 1] = cur ? `${cur} ${word}` : word;
	}
	return lines;
}

const box = (x: number, y: number, w: number, h: number, fill = C.card, r = 40) =>
	`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

function chip(cx: number, y: number, s: string, kind: keyof typeof CHIP) {
	const w = s.length * 12.5 + 36;
	return box(cx - w / 2, y, w, 40, CHIP[kind][0], 20) + text(cx, y + 28, 21, s, { w: 700, c: CHIP[kind][1], a: 'middle' });
}

function ring(cx: number, cy: number, r: number, pct: number | null, color: string) {
	const len = 2 * Math.PI * r;
	const base = `cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke-width="19"`;
	const on = Math.min(100, Math.max(0, pct ?? 0));
	return (
		`<circle ${base} stroke="${C.track}"/>` +
		(on ? `<circle ${base} stroke="${color}" stroke-linecap="round" stroke-dasharray="${(len * on) / 100} ${len}" transform="rotate(-90 ${cx} ${cy})"/>` : '')
	);
}

const num = (r: ReportRow | undefined, k: string) => {
	const v = r?.values?.[k];
	return typeof v === 'number' && Number.isFinite(v) ? v : 0;
};

export function cardSvg(rep: ReportData, trend: MonthTrend | null, timezone: string): string {
	const out: string[] = [];
	let y = 84;

	const when = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: timezone }).format(new Date(rep.generated_at));
	out.push(text(PAD, y, 28, 'OCI Free Tier', { w: 700 }), text(W - PAD, y, 24, when, { c: C.muted, a: 'end' }));
	y += 82;
	for (const l of wrap(verdict(rep).title, 28)) {
		out.push(text(PAD, y, 62, l, { w: 800 }));
		y += 70;
	}
	y -= 22;

	const cost = section(rep, 'cost');
	const hoursIndex = trend?.hours.findIndex(Boolean) ?? -1;
	const h = hoursIndex >= 0 ? trend!.hours[hoursIndex] : null;

	if (h && trend) {
		const unit = hoursIndex ? 'GB-jam' : 'OCPU-jam';
		const advice = hoursAdvice(h, unit, trend.month);
		const share = (Math.max(h.projected, h.used) / h.limit) * 100;
		const height = 560;
		out.push(box(PAD, y, INNER, height));
		const x0 = PAD + 40;
		const x1 = W - PAD - 40;
		out.push(text(x0, y + 62, 28, 'Jam A1', { w: 700 }));
		const big = `${fmtNum(share, share > 99 && share < 100 ? 1 : 0)}%`;
		out.push(text(x0 - 4, y + 164, 104, big, { w: 800 }));
		const tx = x0 + big.length * 66 + 34;
		out.push(text(tx, y + 122, 26, advice.lead, { w: 700 }));
		wrap(advice.tip, Math.floor((x1 - tx) / 13)).slice(0, 2).forEach((l, i) => out.push(text(tx, y + 158 + i * 32, 24, l, { c: C.muted })));

		const top = y + 226;
		const floor = y + height - 76;
		const peak = Math.max(h.limit, h.projected, h.used) * 1.04;
		const px = (d: number) => x0 + (d / trend.days) * (x1 - x0);
		const py = (v: number) => floor - (v / peak) * (floor - top);
		const line = h.points.map(([d, v], i) => `${i ? 'L' : 'M'}${px(d).toFixed(1)} ${py(v).toFixed(1)}`).join('');
		const cx = px(trend.elapsed);
		const cy = py(h.used);
		out.push(
			`<path d="M${x0} ${py(h.limit)}H${x1}" stroke="${C.muted}" stroke-width="3" stroke-dasharray="1 11" stroke-linecap="round"/>`,
			`<path d="${line}V${floor}H${x0}Z" fill="url(#fade)"/>`,
			`<path d="M${cx} ${cy}L${x1} ${py(h.projected)}" stroke="${C.orange}" stroke-opacity=".55" stroke-width="8" stroke-dasharray="1 18" stroke-linecap="round"/>`,
			`<path d="${line}" fill="none" stroke="${C.orange}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
			`<circle cx="${cx}" cy="${cy}" r="13" fill="${C.card}" stroke="${C.orange}" stroke-width="8"/>`,
			text(x0, py(h.limit) + 34, 22, `Batas ${fmtNum(h.limit)} ${unit}`, { c: C.muted })
		);
		const label = `${fmtNum(h.used)} ${unit}`;
		const lw = label.length * 13 + 40;
		const lx = cx + 20 + lw > x1 ? cx - 20 - lw : cx + 20;
		const ly = cy + 76 > floor ? cy - 70 : cy + 24;
		out.push(box(lx, ly, lw, 46, C.ink, 20), text(lx + lw / 2, ly + 31, 22, label, { w: 700, c: '#fff', a: 'middle' }));
		out.push(text(x0, floor + 42, 22, `1 ${trend.month}`, { c: C.muted }), text(x1, floor + 42, 22, `${trend.days} ${trend.month}`, { c: C.muted, a: 'end' }));
		y += height + 24;
	}

	const meters = [...(section(rep, 'storage')?.rows ?? []), ...(section(rep, 'network')?.rows ?? [])].slice(0, 4);
	if (cost || meters.length) {
		const height = Math.max(meters.length * 84 + 50, 300);
		const lw = meters.length ? 372 : INNER;
		if (cost) {
			const total = cost.rows[1] ?? cost.rows[0];
			const paid = num(total, 'amount') >= 0.005;
			out.push(box(PAD, y, lw, height), text(PAD + 40, y + 62, 28, trend ? `Biaya ${trend.month}` : 'Biaya', { w: 700 }));
			const amount = total?.cells[1] ?? '-';
			out.push(text(PAD + 38, y + 168, Math.min(88, Math.floor(480 / Math.max(5, amount.length))), amount, { w: 800 }));
			out.push(text(PAD + 40, y + 212, 24, rep.currency || ' ', { c: C.muted }));
			const s = paid ? 'Ada tagihan' : 'Gratis';
			out.push(chip(PAD + 40 + (s.length * 12.5 + 36) / 2, y + height - 74, s, paid ? 'bad' : 'good'));
		}
		if (meters.length) {
			const mx = cost ? PAD + lw + 24 : PAD;
			const mw = W - PAD - mx;
			out.push(box(mx, y, mw, height));
			const inner = mw - 80;
			meters.forEach((r, i) => {
				const my = y + (height - meters.length * 84) / 2 + 34 + i * 84;
				const limit = num(r, 'limit');
				const pct = limit ? Math.min(1, num(r, 'used') / limit) : 0;
				const color = needsAttention('storage', r) ? (r.status === 'over' ? C.red : C.orange) : C.blue;
				out.push(
					text(mx + 40, my, 23, clip(r.cells[0], 26), { c: C.muted }),
					text(mx + 40 + inner, my, 24, `${r.cells[1]} / ${r.cells[r.cells.length - 1]}`, { w: 700, a: 'end' }),
					box(mx + 40, my + 14, inner, 18, C.sunk, 9)
				);
				if (pct) out.push(box(mx + 40, my + 14, Math.max(18, inner * pct), 18, color, 9));
			});
		}
		y += height + 24;
	}

	const vms = vmViews(rep);
	if (vms.length) {
		const show = vms.slice(0, 4);
		const height = 440;
		const cw = (INNER - (show.length - 1) * 24) / show.length;
		show.forEach((vm, i) => {
			const vx = PAD + i * (cw + 24);
			const cx = vx + cw / 2;
			out.push(
				box(vx, y, cw, height),
				ring(cx, y + 128, 84, vm.cpu, C.blue),
				ring(cx, y + 128, 60, vm.ram, C.pink),
				`<path d="M${cx} ${y + 78}V${y + 34}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round" transform="rotate(72 ${cx} ${y + 128})"/>`,
				text(cx, y + 274, 27, clip(vm.name, Math.floor(cw / 17)), { w: 700, a: 'middle' }),
				chip(cx, y + 294, vm.label, vm.status === 'ok' ? 'good' : vm.status === 'info' ? 'none' : 'risk'),
				text(cx, y + 372, 22, `CPU ${vm.cpu === null ? '-' : `${fmtNum(vm.cpu, 1)}%`}`, { w: 700, c: '#1c5fd6', a: 'middle' }),
				text(cx, y + 404, 22, `RAM ${vm.ram === null ? '-' : `${fmtNum(vm.ram, 1)}%`}`, { w: 700, c: '#c22554', a: 'middle' })
			);
		});
		y += height + 44;
		const more = vms.length > show.length ? ` ${vms.length - show.length} VM lain ada di dashboard.` : '';
		out.push(text(W / 2, y, 22, `Angka VM adalah p95 selama 7 hari. Garis kecil menandai 20%.${more}`, { c: C.muted, a: 'middle' }));
		y += 20;
	}

	const H = Math.ceil(y + 24);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Plus Jakarta Sans"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.orange}" stop-opacity=".42"/><stop offset="1" stop-color="${C.orange}" stop-opacity=".03"/></linearGradient></defs><rect width="${W}" height="${H}" fill="${C.bg}"/>${out.join('')}</svg>`;
}

export function renderCard(rep: ReportData, trend: MonthTrend | null, timezone: string): Buffer {
	const image = new Resvg(cardSvg(rep, trend, timezone), {
		font: { fontFiles: fonts(), loadSystemFonts: false, defaultFontFamily: 'Plus Jakarta Sans' }
	});
	return Buffer.from(image.render().asPng());
}
