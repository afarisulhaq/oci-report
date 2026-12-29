<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import { fmtNum, fmtRelative, fmtWhen, hoursAdvice, needsAttention, section, verdict, vmViews } from '$lib/report-view';
	import type { ReportRow } from '$lib/types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state(false);
	let picked = $state(0);
	let rep = $derived(data.report);
	let trend = $derived(data.trend);
	let head = $derived(verdict(rep));
	let working = $derived(busy || data.running);
	let vms = $derived(vmViews(rep));

	let cost = $derived(section(rep, 'cost'));
	let storage = $derived(section(rep, 'storage'));
	let network = $derived(section(rep, 'network'));
	let slots = $derived([...(section(rep, 'compute')?.rows ?? []), ...(section(rep, 'other')?.rows ?? [])]);
	let notes = $derived((rep?.sections ?? []).filter((s) => s.note));

	const UNITS = [
		{ tab: 'OCPU', unit: 'OCPU-jam' },
		{ tab: 'RAM', unit: 'GB-jam' }
	];
	let series = $derived(trend?.hours.map((h, i) => ({ h, ...UNITS[i] })).filter((x) => x.h) ?? []);
	let shown = $derived(series[picked] ?? series[0]);

	const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
	const used = (r: ReportRow | undefined) => num(r?.values?.used) ?? 0;
	const limit = (r: ReportRow | undefined) => num(r?.values?.limit) ?? 0;
	const fill = (r: ReportRow) => (limit(r) ? Math.min(100, (used(r) / limit(r)) * 100) : used(r) ? 100 : 0);
	const pctText = (v: number | null) => (v === null ? '-' : `${fmtNum(v, 1)}%`);

	let billed = $derived((num(cost?.rows[1]?.values?.amount) ?? num(cost?.rows[0]?.values?.amount) ?? 0) >= 0.005);
	let freeDays = $derived(trend?.bills.filter((b) => b !== null && b < 0.005).length ?? 0);

	/** Chart space: x is the day, y runs from 110% of the limit (or the projection) down to zero. */
	let chart = $derived.by(() => {
		if (!trend || !shown?.h) return null;
		const h = shown.h;
		const top = Math.max(h.limit, h.projected, h.used) * 1.08;
		const y = (v: number) => 100 - (v / top) * 100;
		const x = (d: number) => (d / trend.days) * 100;
		const line = h.points.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d).toFixed(2)} ${y(v).toFixed(2)}`).join('');
		return {
			line,
			area: `${line}V100H0Z`,
			ahead: `M${x(trend.elapsed)} ${y(h.used)}L100 ${y(h.projected)}`,
			limitY: y(h.limit),
			dotX: x(trend.elapsed),
			dotY: y(h.used)
		};
	});

	const CHANNEL: Record<string, string> = { telegram: 'Telegram', wa: 'WhatsApp' };
	let sentTo = $derived(data.channels.filter((c) => CHANNEL[c]).map((c) => CHANNEL[c]).join(' dan '));

	function slotCaption(r: ReportRow): string {
		const u = used(r);
		const l = limit(r);
		if (u > l) return `${fmtNum(u)} dari ${fmtNum(l)}, bisa ditagih`;
		if (!u) return 'Belum dipakai';
		return u === l ? 'Penuh, tetap gratis' : `Sisa ${fmtNum(l - u, Number.isInteger(l - u) ? 0 : 1)} dari ${fmtNum(l)}`;
	}

	const refresh = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
</script>

<svelte:head>
	<title>Laporan · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet badge(name: string, color: string)}
	<span class="badge" style:background="var(--{color})">
		<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			{#if name === 'clock'}
				<circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
			{:else if name === 'wallet'}
				<rect x="3.5" y="6" width="17" height="13" rx="3.5" /><path d="M15.5 12.5h1.5" /><path d="M6.5 6l9-2.5V6" />
			{:else if name === 'server'}
				<rect x="4" y="4.5" width="16" height="6" rx="2" /><rect x="4" y="13.5" width="16" height="6" rx="2" /><path d="M7.5 7.5h.01M7.5 16.5h.01" />
			{:else if name === 'disk'}
				<ellipse cx="12" cy="6.5" rx="7.5" ry="3" /><path d="M4.5 6.5v11c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-11" /><path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3" />
			{:else if name === 'up'}
				<path d="M12 19V5" /><path d="M6 11l6-6 6 6" />
			{:else}
				<rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" />
			{/if}
		</svg>
	</span>
{/snippet}

{#snippet meter(r: ReportRow, sectionId: string, color: string, big = false)}
	<div class="meter" class:big>
		<div class="meter-top">
			<span class="meter-k">{r.cells[0]}</span>
			<span class="meter-v num"><strong>{r.cells[1]}</strong> dari {r.cells[r.cells.length - 1]}</span>
		</div>
		<div class="bar" aria-hidden="true">
			<span style:width="{fill(r)}%" style:background="var(--{needsAttention(sectionId, r) ? (r.status === 'over' ? 'red' : 'orange') : color})"></span>
		</div>
	</div>
{/snippet}

<header class="intro">
	<h1>{head.title}</h1>
	<p>
		{#if !rep}
			Ambil laporan pertama untuk memeriksa biaya, jam A1, penyimpanan, dan aktivitas VM.
		{:else if rep.setup_needed}
			Semua pengecekan ditolak OCI. Tambahkan IAM policy yang diperlukan, lalu perbarui laporan.
		{:else}
			<span title={fmtWhen(rep.generated_at, data.timezone)}>Diambil {fmtRelative(rep.generated_at)}</span>{rep.region ? ` dari ${rep.region}` : ''}{rep.account === 'payg' ? ', akun Pay As You Go' : rep.account === 'free' ? ', akun Always Free' : ''}
		{/if}
	</p>
	{#if !rep}
		<form method="POST" action="?/refresh" use:enhance={refresh}>
			<button class="btn btn-primary" type="submit" disabled={working}>
				{working ? 'Mengambil data...' : 'Ambil laporan pertama'}
			</button>
		</form>
	{/if}
	{#if rep && !rep.setup_needed && rep.alerts.length}
		<details class="fold alerts">
			<summary>Lihat {rep.alerts.length} peringatan</summary>
			<ul>
				{#each rep.alerts as a (a)}<li>{a}</li>{/each}
			</ul>
		</details>
	{/if}
</header>

{#if form?.message}
	<div class="banner {form.ok ? 'is-ok' : 'is-over'}" role="status">{form.message}</div>
{/if}
{#if data.run?.error && !working}
	<div class="banner is-over" role="alert">
		<div><strong>{rep ? 'Catatan pengiriman' : 'Pengambilan terakhir gagal'}</strong><p>{data.run.error}</p></div>
	</div>
{/if}
{#if rep?.errors.length}
	<div class="banner is-high" role="status">
		<div>
			<strong>Sebagian data tidak terbaca</strong>
			{#each rep.errors as e (e)}<p>{e}</p>{/each}
		</div>
	</div>
{/if}

{#if rep}
	<div class="bento">
		{#if (trend && shown?.h && chart) || cost || network}
			<div class="line">
				{#if trend && shown?.h && chart}
					{@const advice = hoursAdvice(shown.h, shown.unit, trend.month)}
					{@const share = (Math.max(shown.h.projected, shown.h.used) / shown.h.limit) * 100}
					<section class="card box hours" aria-labelledby="t-hours">
						<header class="box-head">
							{@render badge('clock', 'orange')}
							<h2 id="t-hours">Jam A1</h2>
							{#if series.length > 1}
								<div class="seg" role="group" aria-label="Pilih kuota jam A1">
									{#each series as s, i (s.tab)}
										<button type="button" aria-pressed={s === shown} onclick={() => (picked = i)}>{s.tab}</button>
									{/each}
								</div>
							{/if}
						</header>
						<div class="hours-say">
							<strong class="huge num">{fmtNum(share, share > 99 && share < 100 ? 1 : 0)}%</strong>
							<p><b>{advice.lead}</b> {advice.tip}</p>
						</div>
						<div class="chart">
							<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Terpakai {fmtNum(shown.h.used)} dari {fmtNum(shown.h.limit)} {shown.unit}, proyeksi akhir bulan {fmtNum(shown.h.projected)}">
								<defs>
									<linearGradient id="hours-fade" x1="0" y1="0" x2="0" y2="1">
										<stop offset="0" stop-color="var(--orange)" stop-opacity="0.42" />
										<stop offset="1" stop-color="var(--orange)" stop-opacity="0.03" />
									</linearGradient>
								</defs>
								<path class="limit" d="M0 {chart.limitY}H100" />
								<path d={chart.area} fill="url(#hours-fade)" />
								<path class="ahead" d={chart.ahead} />
								<path class="past" d={chart.line} />
							</svg>
							<span class="limit-label num" style:top="{chart.limitY}%">Batas {fmtNum(shown.h.limit)} {shown.unit}</span>
							<span class="dot" style:left="{chart.dotX}%" style:top="{chart.dotY}%"></span>
							<span class="tip num" class:flip={chart.dotX > 62} class:raise={chart.dotY > 72} style:left="{chart.dotX}%" style:top="{chart.dotY}%">{fmtNum(shown.h.used)} {shown.unit}</span>
						</div>
						<div class="axis"><span>1 {trend.month}</span><span>{trend.days} {trend.month}</span></div>
					</section>
				{/if}

				{#if cost || network}
					<div class="stack">
						{#if cost}
							<section class="card box grow" aria-labelledby="t-cost">
								<header class="box-head">
									{@render badge('wallet', billed ? 'red' : 'green')}
									<h2 id="t-cost">Biaya{trend ? ` ${trend.month}` : ''}</h2>
									<span class="chip" data-s={billed ? 'over' : 'ok'}>{billed ? 'Ada tagihan' : 'Gratis'}</span>
								</header>
								<p class="money num">{(cost.rows[1] ?? cost.rows[0])?.cells[1]} <small>{rep.currency}</small></p>
								{#if trend}
									<div class="days" aria-hidden="true">
										{#each trend.bills as b, i (i)}
											<i class:free={b !== null && b < 0.005} class:paid={b !== null && b >= 0.005} class:unknown={b === null && i < trend.elapsed}></i>
										{/each}
									</div>
									{#if freeDays}<p class="fine">{freeDays} hari tanpa tagihan</p>{/if}
								{/if}
								{#if cost.rows.length > 2}
									<ul class="bills">
										{#each cost.rows.slice(2) as r, i (i)}
											<li><span>{r.cells[0]?.replace(/^·\s*/, '')}</span><b class="num">{r.cells[1]} {rep.currency}</b></li>
										{/each}
									</ul>
								{/if}
							</section>
						{/if}
						{#if network}
							<section class="card box" aria-labelledby="t-net">
								<header class="box-head">
									{@render badge('up', 'pink')}
									<h2 id="t-net">{network.title}</h2>
								</header>
								{#each network.rows as r, i (i)}{@render meter(r, 'network', 'pink')}{/each}
							</section>
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		{#if vms.length || storage}
			<div class="line">
				{#if vms.length}
					<section class="card box vms" aria-labelledby="t-vm">
						<header class="box-head">
							{@render badge('server', 'blue')}
							<h2 id="t-vm">Aktivitas VM</h2>
							<span class="legend"><span><i style:background="var(--blue)"></i>CPU</span><span><i style:background="var(--pink)"></i>RAM</span></span>
						</header>
						<ul class="vm-list">
							{#each vms as vm, i (i)}
								<li class="vm">
									<svg viewBox="0 0 120 120" aria-hidden="true">
										<g fill="none" stroke-width="12" stroke-linecap="round" transform="rotate(-90 60 60)">
											<circle cx="60" cy="60" r="52" stroke="var(--track)" /><circle cx="60" cy="60" r="37" stroke="var(--track)" />
											{#if vm.cpu}<circle class="ring" cx="60" cy="60" r="52" pathLength="100" stroke="var(--blue)" stroke-dasharray="{Math.min(100, vm.cpu)} 100" />{/if}
											{#if vm.ram}<circle class="ring" cx="60" cy="60" r="37" pathLength="100" stroke="var(--pink)" stroke-dasharray="{Math.min(100, vm.ram)} 100" />{/if}
										</g>
										<path d="M60 28V2" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" transform="rotate(72 60 60)" />
									</svg>
									<strong class="vm-name">{vm.name}</strong>
									{#if vm.shape}<span class="fine num">{vm.shape}</span>{/if}
									<span class="chip" data-s={vm.status}>{vm.label}</span>
									<span class="vm-num num">
										<span>CPU <b>{pctText(vm.cpu)}</b></span>
										<span>RAM <b>{pctText(vm.ram)}</b></span>
									</span>
									{#if vm.disk}<span class="fine num">Disk {vm.disk}</span>{/if}
								</li>
							{/each}
						</ul>
						<p class="fine">Angka p95 selama 7 hari. Garis kecil menandai 20%: VM yang terus di bawahnya bisa diambil kembali oleh Oracle.</p>
					</section>
				{/if}
				{#if storage}
					{@const left = limit(storage.rows[0]) - used(storage.rows[0])}
					<section class="card box storage" aria-labelledby="t-disk">
						<header class="box-head">
							{@render badge('disk', 'blue')}
							<h2 id="t-disk">Penyimpanan</h2>
							<span class="chip" data-s={left < 0 ? 'over' : left === 0 ? 'high' : 'ok'}>{left < 0 ? `Lewat ${fmtNum(-left)} GB` : `Sisa ${fmtNum(left)} GB`}</span>
						</header>
						<div class="meters">
							{#each storage.rows as r, i (i)}{@render meter(r, 'storage', 'blue', i === 0)}{/each}
						</div>
					</section>
				{/if}
			</div>
		{/if}

		{#if slots.length}
			<section class="card box" aria-labelledby="t-slots">
				<header class="box-head">
					{@render badge('grid', 'blue')}
					<h2 id="t-slots">Slot gratis</h2>
				</header>
				<ul class="slots">
					{#each slots as r, i (i)}
						{@const n = Math.max(1, Math.ceil(limit(r)))}
						<li>
							<div class="cells" class:tight={n > 5} class:over={used(r) > limit(r)} aria-hidden="true">
								{#each Array(n) as _, c (c)}
									<i style:--on="{Math.max(0, Math.min(1, used(r) - c)) * 100}%"></i>
								{/each}
							</div>
							<strong>{r.cells[0]}</strong>
							<span class="fine num" class:bad={used(r) > limit(r)}>{slotCaption(r)}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>

	{#if notes.length}
		<details class="fold notes">
			<summary>Catatan batas gratis</summary>
			<dl>
				{#each notes as s (s.id)}<dt>{s.title}</dt><dd>{s.note}</dd>{/each}
			</dl>
		</details>
	{/if}
{/if}

<p class="next">
	{data.next ? `Laporan berikutnya ${fmtWhen(data.next, data.timezone)}` : 'Laporan otomatis belum terjadwal'}{sentTo ? `, lewat ${sentTo}` : ''}.
	<a href="/settings">Ubah jadwal</a>
</p>

<style>
	.intro {
		margin-bottom: 26px;
	}
	.intro > p {
		margin-top: 10px;
		color: var(--muted);
		font-size: 16px;
		max-width: 64ch;
	}
	.intro form {
		margin-top: 20px;
	}
	.banner p {
		margin-top: 2px;
		overflow-wrap: anywhere;
	}

	/* ---------------- layout: each line shares its width, and fills it when a card is missing */
	.bento,
	.stack {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.line {
		display: flex;
		gap: 20px;
	}
	.box {
		min-width: 0;
		padding: 26px;
	}
	.hours {
		flex: 8 1 0;
		display: flex;
		flex-direction: column;
	}
	.stack {
		flex: 4 1 0;
		min-width: 0;
	}
	.grow {
		flex: 1;
	}
	.vms {
		flex: 7 1 0;
	}
	.storage {
		flex: 5 1 0;
		display: flex;
		flex-direction: column;
	}

	.box-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 12px;
		min-height: 38px;
	}
	.box-head h2 {
		margin-right: auto;
	}
	.badge {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 13px;
		flex: none;
	}
	.badge svg {
		width: 21px;
		height: 21px;
	}
	.fine {
		font-size: 14px;
		color: var(--muted);
	}

	/* ---------------- A1 hours */
	.seg {
		display: flex;
		padding: 3px;
		border-radius: 999px;
		background: var(--sunk);
	}
	.seg button {
		min-height: 44px;
		padding: 0 18px;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		font-weight: 700;
		cursor: pointer;
		transition: background-color 160ms ease, color 160ms ease;
	}
	.seg button[aria-pressed="true"] {
		background: var(--selected);
		color: var(--ink);
		box-shadow: 0 1px 3px var(--shadow-far);
	}
	.hours-say {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 8px 18px;
		margin-top: 18px;
	}
	.huge {
		font-size: clamp(56px, 6vw, 68px);
		line-height: 1;
		font-weight: 800;
		letter-spacing: -0.05em;
	}
	.hours-say p {
		flex: 1 1 260px;
		max-width: 44ch;
		font-size: 16px;
		line-height: 1.5;
		color: var(--muted);
	}
	.hours-say b {
		color: var(--ink);
	}
	.chart {
		position: relative;
		flex: 1 0 230px;
		margin-top: 26px;
	}
	.chart svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.chart path {
		vector-effect: non-scaling-stroke;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.limit {
		stroke: var(--muted);
		stroke-width: 2;
		stroke-dasharray: 2 7;
	}
	.past,
	.ahead {
		fill: none;
		stroke: var(--orange);
		stroke-width: 5;
	}
	.ahead {
		stroke-opacity: 0.55;
		stroke-dasharray: 1 11;
	}
	.limit-label {
		position: absolute;
		left: 0;
		margin-top: 5px;
		font-size: 14px;
		font-weight: 600;
		color: var(--muted);
	}
	.dot {
		position: absolute;
		width: 20px;
		height: 20px;
		margin: -10px 0 0 -10px;
		border: 5px solid var(--orange);
		border-radius: 50%;
		background: var(--surface);
	}
	.tip {
		position: absolute;
		margin: 16px 0 0 14px;
		padding: 7px 13px;
		border-radius: 14px;
		background: var(--btn);
		color: var(--btn-ink);
		font-size: 14px;
		font-weight: 700;
		white-space: nowrap;
	}
	.tip.flip {
		translate: -100% 0;
		margin-left: -14px;
	}
	.tip.raise {
		margin-top: -50px;
	}
	.axis {
		display: flex;
		justify-content: space-between;
		margin-top: 10px;
		font-size: 14px;
		color: var(--muted);
	}

	/* ---------------- cost */
	.money {
		margin-top: 18px;
		font-size: clamp(40px, 4.4vw, 52px);
		line-height: 1;
		font-weight: 800;
		letter-spacing: -0.05em;
		overflow-wrap: anywhere;
	}
	.money small {
		font-size: 20px;
		font-weight: 700;
		letter-spacing: 0;
		color: var(--muted);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(11, minmax(0, 1fr));
		gap: 7px;
		margin: 22px 0 14px;
	}
	.days i {
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--sunk);
	}
	.days .free {
		background: var(--green);
	}
	.days .paid {
		background: var(--red);
	}
	.days .unknown {
		background: none;
		border: 2px solid var(--track);
	}
	.bills {
		list-style: none;
		margin: 14px 0 0;
		padding: 0;
		font-size: 14px;
	}
	.bills li {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 0;
		border-top: 1px solid var(--line-2);
	}

	/* ---------------- meters */
	.meter {
		margin-top: 16px;
	}
	.meter-top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: baseline;
		gap: 2px 12px;
	}
	.meter-k {
		font-size: 15px;
		color: var(--muted);
	}
	.meter-v {
		font-size: 14px;
		color: var(--muted);
	}
	.meter-v strong {
		margin-right: 3px;
		font-size: 20px;
		line-height: 1.1;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--ink);
	}
	.bar {
		height: 16px;
		margin-top: 8px;
		border-radius: 999px;
		background: var(--sunk);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: 999px;
	}
	.bar span:not([style*="width: 0%"]) {
		min-width: 16px;
	}
	.big .meter-v strong {
		font-size: 40px;
		letter-spacing: -0.04em;
	}
	.big .bar {
		height: 84px;
		margin-top: 12px;
	}
	.big .bar,
	.big .bar span {
		border-radius: 18px;
	}
	.meters {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: space-evenly;
		gap: 10px;
	}

	/* ---------------- VMs */
	.legend {
		display: flex;
		gap: 14px;
		font-size: 14px;
		font-weight: 600;
		color: var(--muted);
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 7px;
	}
	.legend i {
		width: 11px;
		height: 11px;
		border-radius: 50%;
	}
	.vm-list {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 176px), 1fr));
		gap: 12px;
		margin: 20px 0 16px;
		padding: 0;
	}
	.vm {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		padding: 20px 10px;
		border-radius: 22px;
		background: var(--bg);
		text-align: center;
	}
	.vm svg {
		width: 132px;
		height: 132px;
		margin-bottom: 14px;
	}
	.vm-name {
		max-width: 100%;
		font-size: 16px;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.vm .chip {
		margin: 12px 0 14px;
	}
	.vm-num {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 2px 12px;
		font-size: 14px;
		color: var(--muted);
	}
	.vm-num b {
		color: var(--ink);
	}
	.vm-num + .fine {
		margin-top: 4px;
	}

	/* ---------------- slots */
	.slots {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 24px;
		margin: 22px 0 0;
		padding: 0;
	}
	.slots strong {
		display: block;
		margin-top: 10px;
		font-size: 15px;
		font-weight: 700;
	}
	.cells {
		--c: var(--blue);
		display: flex;
		gap: 5px;
	}
	.cells.over {
		--c: var(--red);
	}
	.cells i {
		flex: 1;
		height: 30px;
		border-radius: 9px;
		background: linear-gradient(to right, var(--c) var(--on), var(--sunk) var(--on));
	}
	.cells.tight {
		gap: 2px;
	}
	.cells.tight i {
		border-radius: 4px;
	}
	.bad {
		color: var(--over);
		font-weight: 700;
	}

	/* ---------------- disclosures */
	.fold summary {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		cursor: pointer;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-color: var(--input-border);
	}
	.fold summary:hover {
		text-decoration-color: currentColor;
	}
	.alerts {
		margin-top: 4px;
	}
	.alerts summary {
		color: var(--high);
	}
	.alerts ul {
		display: grid;
		gap: 6px;
		max-width: 80ch;
		margin: 4px 0 0;
		padding: 16px 20px 16px 38px;
		border-radius: 20px;
		background: var(--high-bg);
		color: var(--high);
	}
	.notes {
		margin-top: 18px;
		font-size: 14px;
	}
	.notes dl {
		display: grid;
		gap: 4px;
		max-width: 80ch;
		margin: 6px 0 0;
	}
	.notes dt {
		font-weight: 700;
	}
	.notes dd {
		margin: 0 0 12px;
		color: var(--muted);
		white-space: pre-line;
	}
	.next {
		margin-top: 22px;
		text-align: center;
		font-size: 14px;
		color: var(--muted);
	}
	.next a {
		display: inline-block;
		padding: 10px 4px;
		color: var(--ink);
		font-weight: 600;
	}

	@media (prefers-reduced-motion: no-preference) {
		.ring {
			animation: draw 900ms cubic-bezier(0.2, 0.78, 0.2, 1) backwards;
		}
		.bar span {
			transform-origin: left;
			animation: grow 800ms cubic-bezier(0.2, 0.78, 0.2, 1) backwards;
		}
	}
	@keyframes draw {
		from {
			stroke-dasharray: 0 100;
		}
	}
	@keyframes grow {
		from {
			transform: scaleX(0);
		}
	}

	@media (max-width: 960px) {
		.line {
			flex-direction: column;
		}
		.line,
		.bento,
		.stack {
			gap: 14px;
		}
		.hours,
		.stack,
		.vms,
		.storage {
			flex: none;
		}
	}
	@media (max-width: 480px) {
		.box {
			padding: 22px 20px;
		}
		.slots {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 22px 16px;
		}
	}
	@media (forced-colors: active) {
		.bar,
		.cells i,
		.days i {
			border: 1px solid CanvasText;
		}
		.bar span {
			background: Highlight !important;
		}
	}
</style>
