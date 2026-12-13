<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import {
		countByStatus,
		fmtNum,
		fmtRelative,
		fmtWhen,
		section,
		sectionCounts,
		worstStatus,
		STATUS_LABEL
	} from '$lib/report-view';
	import type { ReportRow, ReportSection, Status } from '$lib/types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state(false);
	let rep = $derived(data.report);
	let worst = $derived(worstStatus(rep));
	let counts = $derived(countByStatus(rep));
	let total = $derived(counts.ok + counts.warn + counts.high + counts.over + counts.info + counts.error);
	let issues = $derived(counts.warn + counts.high + counts.over + counts.error);
	let working = $derived(busy || data.running);

	let tone = $derived<Status>(
		!rep
			? 'info'
			: rep.setup_needed
				? 'high'
				: rep.alerts.length || rep.errors.length || issues
					? worst === 'error'
						? 'over'
						: worst
					: 'ok'
	);

	let title = $derived(
		!rep
			? 'Belum ada laporan'
			: rep.setup_needed
				? 'Izin OCI belum lengkap'
				: rep.alerts.length
					? `${rep.alerts.length} hal perlu perhatian`
					: issues
						? `${issues} metrik perlu dicek`
						: rep.errors.length
							? 'Sebagian data tidak terbaca'
							: 'Semua kuota aman'
	);

	let subtitle = $derived(
		!rep
			? 'Ambil laporan pertama untuk memeriksa biaya berjalan, jam A1, storage, dan aktivitas VM.'
			: rep.setup_needed
				? 'Semua pengecekan ditolak OCI. Tambahkan IAM policy yang diperlukan, lalu ambil ulang laporan.'
				: `${counts.ok} dari ${total} metrik berada jauh di bawah batas Always Free.`
	);

	const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

	const SECTION_ORDER = ['compute', 'a1_hours', 'storage', 'network', 'cost', 'other'];

	let idleSection = $derived<ReportSection | undefined>(rep ? section(rep, 'idle') : undefined);

	let quotaSections = $derived.by(() => {
		if (!rep) return [];
		const list = rep.sections.filter((s) => s.id !== 'idle');
		return [...list].sort((a, b) => {
			const ia = SECTION_ORDER.indexOf(a.id);
			const ib = SECTION_ORDER.indexOf(b.id);
			return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
		});
	});

	interface HeroMetric {
		label: string;
		value: string;
		unit?: string;
		detail?: string;
		ratio?: number;
		s: Status;
	}

	let heroMetrics = $derived.by<HeroMetric[]>(() => {
		if (!rep) return [];
		const out: HeroMetric[] = [];

		const cost = section(rep, 'cost');
		const month = cost?.rows.find((r, i) => i === 1 && num(r.values?.amount) !== null) ?? cost?.rows[0];
		if (month) {
			const amt = num(month.values?.amount);
			const yAmt = cost?.rows[0] ? num(cost.rows[0].values?.amount) : null;
			out.push({
				label: cost!.rows.indexOf(month) === 1 ? 'Biaya bulan ini' : 'Biaya kemarin',
				value: amt === null ? (month.cells[1] ?? '-') : fmtNum(amt, 2),
				unit: rep.currency,
				detail: yAmt !== null && cost!.rows.indexOf(month) === 1 ? `Kemarin ${fmtNum(yAmt, 2)} ${rep.currency}` : STATUS_LABEL[month.status],
				s: month.status
			});
		}

		const hours = section(rep, 'a1_hours')?.rows[0];
		if (hours) {
			const p = num(hours.values?.projected);
			const l = num(hours.values?.limit);
			if (p !== null && l) {
				out.push({
					label: 'Proyeksi jam A1',
					value: `${Math.round((p / l) * 100)}`,
					unit: '%',
					detail: `${fmtNum(p, 0)} / ${fmtNum(l, 0)} OCPU-h`,
					ratio: p / l,
					s: hours.status
				});
			}
		}

		const block = section(rep, 'storage')?.rows[0];
		if (block) {
			const u = num(block.values?.used);
			const l = num(block.values?.limit);
			if (u !== null && l) {
				out.push({
					label: 'Alokasi volume',
					value: `${Math.round((u / l) * 100)}`,
					unit: '%',
					detail: `${fmtNum(u, u < 10 ? 1 : 0)} / ${fmtNum(l, 0)} GB`,
					ratio: u / l,
					s: block.status
				});
			}
		}

		return out;
	});

	type Kind = 'meter' | 'amount' | 'plain';
	const kind = (r: ReportRow): Kind =>
		num(r.values?.limit) !== null && num(r.values?.used) !== null
			? 'meter'
			: num(r.values?.amount) !== null
				? 'amount'
				: 'plain';

	const ratio = (r: ReportRow, key = 'used') => {
		const v = num(r.values?.[key]) ?? 0;
		const l = num(r.values?.limit) ?? 0;
		return l > 0 ? Math.min(1, v / l) : v > 0 ? 1 : 0;
	};

	const pct = (r: ReportRow, key = 'used') => {
		const v = num(r.values?.[key]);
		const l = num(r.values?.limit);
		if (v === null || !l) return null;
		return Math.round((v / l) * 100);
	};

	function vmUsage(row: ReportRow, index: number) {
		const values = row.values;
		const used = num(values?.disk_used_bytes);
		const capacity = num(values?.disk_total_bytes);
		const disk = used !== null && capacity ? used / capacity * 100 : null;
		const percent = [num(values?.cpu_p95), num(values?.mem_p95), disk][index];
		return percent == null ? null : Math.max(0, Math.min(percent, 100));
	}

	const flagged = (s: Status) => s === 'warn' || s === 'high' || s === 'over' || s === 'error';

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

<header class="page-top">
	<div class="title-group">
		<h1>Laporan kuota</h1>
		{#if rep}
			<div class="meta-line" title={fmtWhen(rep.generated_at)}>
				<span class="meta-tag">{rep.region || 'Region tidak diketahui'}</span>
				<span class="meta-sep" aria-hidden="true">/</span>
				<span>{rep.account === 'payg' ? 'Pay As You Go' : rep.account === 'free' ? 'Always Free' : 'Tipe akun tidak diketahui'}</span>
				<span class="meta-sep" aria-hidden="true">/</span>
				<span>Diambil {fmtRelative(rep.generated_at)}</span>
			</div>
		{:else}
			<p class="meta-line">Ringkasan pemakaian Oracle Cloud Always Free.</p>
		{/if}
	</div>

	<form method="POST" action="?/refresh" use:enhance={refresh} class="refresh-form">
		<button class="btn btn-primary" type="submit" disabled={working}>
			<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
			</svg>
			<span>{working ? 'Mengambil data...' : 'Perbarui laporan'}</span>
		</button>
	</form>
</header>

{#if working}
	<div class="banner is-ok" role="status" aria-live="polite">
		<svg class="banner-ic spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
			<path d="M21 12a9 9 0 1 1-6.22-8.56" />
		</svg>
		<div>
			<strong>Sedang mengambil laporan terbaru dari OCI.</strong>
			<p class="banner-sub">Proses ini biasanya selesai dalam 10 sampai 20 detik.</p>
		</div>
	</div>
{/if}

{#if form?.message}
	<div class="banner {form.ok ? 'is-ok' : 'is-over'}" role="status">{form.message}</div>
{/if}

{#key data.run?.id}
<section class="hero card" data-tone={tone} aria-label="Ringkasan status akun">
	<div class="overview">
		{#if total}
			<div class="dial" aria-hidden="true">
				{#each Array(48) as _, index}
					<i style:--tick={index} class:lit={index < Math.round(counts.ok / total * 48)}></i>
				{/each}
				<strong>{counts.ok}<small>/{total}</small></strong>
				<span>Aman</span>
			</div>
		{/if}
		<div class="hero-verdict">
			<span class="verdict-label">Status Always Free</span>
			<h2>{title}</h2>
			<p>{subtitle}</p>
			{#if !rep}
				<form method="POST" action="?/refresh" use:enhance={refresh} class="empty-cta">
					<button class="btn btn-primary" type="submit" disabled={working}>
						{working ? 'Mengambil data...' : 'Ambil laporan pertama'}
					</button>
				</form>
			{/if}
		</div>
	</div>

	{#if heroMetrics.length}
		<div class="hero-metrics">
			{#each heroMetrics as m (m.label)}
				<div class="metric" data-s={m.s}>
					<div class="metric-head">
						<span class="metric-k">{m.label}</span>
						{#if flagged(m.s)}
							<span class="metric-flag">{STATUS_LABEL[m.s]}</span>
						{/if}
					</div>
					<div class="metric-v num">
						<strong>{m.value}</strong>{#if m.unit}<span class="metric-u">{m.unit}</span>{/if}
					</div>
					{#if m.ratio !== undefined}
						<div class="gauge" aria-hidden="true">
							<span class="gauge-fill" style="width:{Math.min(100, m.ratio * 100)}%"></span>
						</div>
					{/if}
					{#if m.detail}
						<p class="metric-d num">{m.detail}</p>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</section>

{#if rep && !rep.setup_needed && (rep.alerts.length || rep.errors.length)}
	<section class="banner is-high alert-box" aria-label="Peringatan laporan">
		<div>
			<strong>Perlu dicek</strong>
			<ul class="alert-list">
				{#each rep.alerts as a (a)}<li>{a}</li>{/each}
				{#each rep.errors as e (e)}<li>{e}</li>{/each}
			</ul>
		</div>
	</section>
{/if}

{#if !rep && data.run?.error}
	<div class="banner is-over" role="alert">
		<div>
			<strong>Pengambilan terakhir gagal</strong>
			<p class="banner-sub">{data.run.error}</p>
		</div>
	</div>
{/if}

{#if rep}
	{#if idleSection}
		{@const idleTally = sectionCounts(idleSection)}
		{@const idleBad = (idleTally.over ?? 0) + (idleTally.high ?? 0) + (idleTally.warn ?? 0)}
		<section class="card idle-band" aria-label="Aktivitas VM">
			<header class="panel-head">
				<div>
					<h2>Aktivitas VM</h2>
					<p class="band-sub">CPU dan RAM menunjukkan p95 selama 7 hari. {#if idleSection.rows.some(row => row.values?.disk_total_bytes)}Disk menunjukkan pemakaian saat laporan diambil.{/if}</p>
				</div>
				{#if idleBad}
					<span class="chip" data-s={idleTally.over ? 'over' : idleTally.high ? 'high' : 'warn'}>
						{idleBad} perlu dicek
					</span>
				{/if}
			</header>

			<div class="idle-list">
				{#each idleSection.rows as row, ri (ri)}
					<div class="idle-row" data-s={row.status}>
						<div class="idle-name">
							<span class="mono-id">{row.cells[0]?.replace(/^·\s*/, '')}</span>
							<span class="chip" data-s={row.status}>{STATUS_LABEL[row.status]}</span>
						</div>
						<div class="idle-stats">
							{#each row.cells.slice(1) as cell, ci (ci)}
								{#if cell}
									{@const usage = vmUsage(row, ci)}
									<div class="idle-stat">
										<span class="idle-k">{idleSection.columns[ci + 1]}</span>
										<strong class="idle-v num">{cell}</strong>
										{#if usage !== null}
											<div class="gauge" aria-hidden="true">
												<span class="gauge-fill" style:width={usage + '%'}></span>
											</div>
										{/if}
									</div>
								{/if}
							{/each}
						</div>
					</div>
				{/each}
			</div>

			{#if idleSection.note}
				<details class="sec-note">
					<summary>Aturan reklamasi idle OCI</summary>
					<p>{idleSection.note}</p>
				</details>
			{/if}
		</section>
	{/if}

	{#if quotaSections.length}<h2 class="quota-title">Rincian kuota</h2>{/if}
	<div class="quota-grid">
		{#each quotaSections as sec, index (sec.id)}
			{@const tally = sectionCounts(sec)}
			{@const bad = (tally.over ?? 0) + (tally.high ?? 0) + (tally.warn ?? 0)}
			<section class="card panel" style:--index={index} data-section={sec.id}>
				<header class="panel-head">
					<h2>{sec.title}</h2>
					{#if bad}
						<span class="chip" data-s={tally.over ? 'over' : tally.high ? 'high' : 'warn'}>
							{bad} perlu dicek
						</span>
					{:else}
						<span class="panel-ok">Aman</span>
					{/if}
				</header>

				<ul class="rows">
					{#each sec.rows as row, ri (ri)}
						{@const k = kind(row)}
						{@const usedPct = pct(row, 'used')}
						{@const projPct = pct(row, 'projected')}
						<li class="row" class:is-amount={k === 'amount'} data-s={row.status}>
							<div class="row-top">
								<span class="row-label">
									{row.cells[0]?.replace(/^·\s*/, '')}
									{#if flagged(row.status)}
										<span class="row-badge">{STATUS_LABEL[row.status]}</span>
									{/if}
								</span>

								{#if k === 'meter'}
									<span class="row-val num">
										<strong>{row.cells[1]}</strong>
										<span class="row-lim">/ {row.cells[row.cells.length - 1]}</span>
										{#if usedPct !== null}
											<span class="row-pct">{usedPct}%</span>
										{/if}
									</span>
								{:else if k === 'amount'}
									<span class="row-val num">
										<strong>{row.cells[1]}</strong>
										<span class="row-lim">{rep.currency}</span>
									</span>
								{/if}
							</div>

							{#if k === 'meter'}
								<div class="gauge" aria-hidden="true">
									{#if num(row.values?.projected) !== null}
										<span class="gauge-proj" style="width:{ratio(row, 'projected') * 100}%"></span>
									{/if}
									<span class="gauge-fill" style="width:{ratio(row) * 100}%"></span>
								</div>
								{#if num(row.values?.projected) !== null}
									<p class="row-sub num">
										Proyeksi akhir bulan: <strong>{row.cells[2]}</strong>
										{#if projPct !== null}({projPct}% dari batas){/if}
									</p>
								{/if}
							{:else if k === 'plain'}
								<div class="row-pairs">
									{#each row.cells.slice(1) as cell, ci (ci)}
										{#if cell}
											<span>{sec.columns[ci + 1]}: <strong class="num">{cell}</strong></span>
										{/if}
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>

				{#if sec.note}
					<details class="sec-note">
						<summary>Catatan batas gratis</summary>
						<p>{sec.note}</p>
					</details>
				{/if}
			</section>
		{/each}
	</div>


{/if}

{/key}
<section class="card sched-bar" aria-label="Jadwal dan pengiriman laporan">
	<dl class="sched-grid">
		<div>
			<dt>Laporan berikutnya</dt>
			<dd class="num">{data.next ? fmtWhen(data.next, data.timezone) : 'Belum terjadwal'}</dd>
		</div>
		<div>
			<dt>Jadwal</dt>
			<dd><code class="sched-code">{data.schedule}</code> <span class="muted">({data.timezone})</span></dd>
		</div>
		<div>
			<dt>Dikirim ke</dt>
			<dd>
				{#if data.channels.length}
					<span class="chan-tags">
						{#each data.channels as ch (ch)}
							<span class="chan-tag">{ch}</span>
						{/each}
					</span>
				{:else}
					Belum ada kanal
				{/if}
			</dd>
		</div>
		<div>
			<dt>Durasi terakhir</dt>
			<dd class="num">{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} detik` : 'Belum ada data'}</dd>
		</div>
	</dl>
	<a class="sched-edit" href="/settings">Ubah jadwal</a>
</section>

<style>
	.page-top {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 16px;
		margin-bottom: 22px;
	}
	.meta-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-top: 6px;
		font-size: 13.5px;
		color: var(--muted);
	}
	.meta-tag {
		font-family: var(--mono);
		font-size: 12.5px;
		color: var(--ink-2);
		background: var(--sunk);
		padding: 2px 7px;
		border-radius: var(--r-sm);
	}
	.meta-sep {
		color: var(--line);
	}

	.banner-ic {
		width: 18px;
		height: 18px;
		flex: none;
		margin-top: 2px;
	}
	.banner-sub {
		margin-top: 2px;
		font-size: 13.5px;
		opacity: 0.9;
	}

	.hero {
		--ink: #f5fbff;
		--muted: #b9cbdb;
		--line: #385064;
		--line-2: #304658;
		--sunk: #35495e;
		--ok: #60e9c4;
		--warn: #ffce74;
		--high: #ffac70;
		--over: #ff9292;
		--info: #c5d2e5;
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.8fr);
		align-items: center;
		gap: 26px;
		color: var(--ink);
		background: radial-gradient(ellipse at 0 100%, #12494c, transparent 53%), #102236;
		border-color: #274255;
		border-radius: 20px;
		padding: 28px;
		margin-bottom: 18px;
	}
	.hero:has(.overview:only-child) { grid-template-columns: 1fr; }
	.overview {
		display: flex;
		align-items: center;
		gap: 22px;
	}
	.dial {
		position: relative;
		display: grid;
		place-content: center;
		text-align: center;
		flex: none;
		width: 112px;
		aspect-ratio: 1;
	}
	.dial i {
		position: absolute;
		inset: 0;
		transform: rotate(calc(var(--tick) * 7.5deg));
	}
	.dial i::before {
		content: '';
		display: block;
		margin: auto;
		width: 3px;
		height: 12%;
		border-radius: 4px;
		background: #597081;
	}
	.dial .lit::before { background: var(--ok); }
	.dial strong { font: 700 28px/1.1 var(--display); }
	.dial small { font-size: 16px; color: var(--muted); }
	.dial span, .verdict-label { font-size: 13px; font-weight: 600; color: var(--ok); }
	.hero[data-tone="high"] .verdict-label { color: var(--high); }
	.hero[data-tone="warn"] .verdict-label { color: var(--warn); }
	.hero[data-tone="over"] .verdict-label { color: var(--over); }
	.quota-title { margin: 26px 0 14px; font-size: 21px; }
	.hero-verdict {
		display: grid;
		gap: 8px;
		justify-items: start;
	}
	.hero-verdict h2 {
		font-size: clamp(1.2rem, 1.05rem + 0.45vw, 1.45rem);
		line-height: 1.22;
	}
	.hero-verdict p {
		font-size: 13.5px;
		color: var(--muted);
		line-height: 1.5;
		max-width: 38ch;
	}
	.empty-cta {
		margin-top: 8px;
	}

	.hero-metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(115px, 100%), 1fr));
		border-left: 1px solid var(--line);
		padding-left: 24px;
		gap: 20px;
	}
	.metric {
		--c: var(--ok);
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}
	.metric + .metric {
		border-left: 1px solid var(--line-2);
		padding-left: 20px;
	}
	.metric[data-s="warn"] { --c: var(--warn); }
	.metric[data-s="high"] { --c: var(--high); }
	.metric[data-s="over"],
	.metric[data-s="error"] { --c: var(--over); }
	.metric[data-s="info"] { --c: var(--info); }

	.metric-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
	}
	.metric-k {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--muted);
	}
	.metric-flag {
		font-size: 11.5px;
		font-weight: 600;
		color: var(--c);
	}
	.metric-v {
		display: flex;
		align-items: baseline;
		gap: 4px;
		line-height: 1.05;
	}
	.metric-v strong {
		font-family: var(--display);
		font-size: clamp(1.55rem, 1.35rem + 0.65vw, 2rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--ink);
	}
	.metric-u {
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
	}
	.metric-d {
		font-size: 12.5px;
		color: var(--muted);
	}

	/* ---------------- alert strip */
	.alert-box {
		display: block;
	}
	.alert-list {
		margin: 6px 0 0;
		padding-left: 18px;
		display: grid;
		gap: 4px;
	}

	/* ---------------- identity motif: precision quota gauge */
	.gauge {
		position: relative;
		height: 8px;
		border-radius: 4px;
		background: var(--sunk);
		background-image:
			linear-gradient(
				to right,
				transparent calc(50% - 0.5px),
				var(--surface) calc(50% - 0.5px),
				var(--surface) calc(50% + 0.5px),
				transparent calc(50% + 0.5px)
			),
			linear-gradient(
				to right,
				transparent calc(80% - 0.5px),
				var(--surface) calc(80% - 0.5px),
				var(--surface) calc(80% + 0.5px),
				transparent calc(80% + 0.5px)
			);
		overflow: hidden;
	}
	.gauge-fill,
	.gauge-proj {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 4px;
		background: var(--c);
	}
	.gauge-proj {
		opacity: 0.28;
	}


	.quota-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
		margin-bottom: 16px;
	}
	.panel {
		display: flex;
		flex-direction: column;
		padding: 20px 22px 18px;
		min-width: 0;
	}
	.panel-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
		padding-bottom: 14px;
		border-bottom: 1px solid var(--line-2);
	}
	.panel-ok {
		font-size: 12px;
		font-weight: 600;
		color: var(--ok);
	}

	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.row {
		--c: var(--panel-color, var(--accent));
		display: grid;
		gap: 8px;
		padding: 13px 0;
	}
	.row + .row {
		border-top: 1px solid var(--line-2);
	}
	.row[data-s="warn"] { --c: var(--warn); }
	.row[data-s="high"] { --c: var(--high); }
	.row[data-s="over"],
	.row[data-s="error"] { --c: var(--over); }
	.row[data-s="info"] { --c: var(--info); }

	.row-top {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
		flex-wrap: wrap;
	}
	.row-label {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 14px;
		font-weight: 500;
		color: var(--ink-2);
	}
	.row-badge {
		font-size: 11.5px;
		font-weight: 600;
		color: var(--c);
		background: color-mix(in oklab, var(--c) 12%, transparent);
		padding: 2px 7px;
		border-radius: var(--r-sm);
	}
	.row-val {
		display: inline-flex;
		align-items: baseline;
		gap: 4px;
		font-size: 13.5px;
	}
	.row-val strong {
		font-size: 15px;
		font-weight: 650;
		color: var(--ink);
	}
	.row-lim {
		color: var(--muted);
		font-size: 13px;
	}
	.row-pct {
		margin-left: 6px;
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
		background: var(--sunk);
		padding: 1px 6px;
		border-radius: 4px;
	}
	.row[data-s="high"] .row-pct,
	.row[data-s="over"] .row-pct,
	.row[data-s="warn"] .row-pct {
		color: var(--c);
		background: color-mix(in oklab, var(--c) 12%, transparent);
	}
	.row-sub {
		font-size: 12.5px;
		color: var(--muted);
	}
	.row-sub strong {
		color: var(--ink-2);
		font-weight: 600;
	}
	.row-pairs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 20px;
		font-size: 13px;
		color: var(--muted);
	}
	.row-pairs strong {
		color: var(--ink);
	}

	/* ---------------- modern accessible disclosure (details) */
	.sec-note {
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--line-2);
		font-size: 13px;
		color: var(--muted);
	}
	.sec-note summary {
		list-style: none;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		cursor: pointer;
		font-weight: 550;
		color: var(--muted);
		min-height: 32px;
		transition: color 140ms ease;
	}
	.sec-note summary::-webkit-details-marker {
		display: none;
	}
	.sec-note summary:hover {
		color: var(--ink);
	}
	.sec-note summary::before {
		content: "";
		inline-size: 14px;
		block-size: 14px;
		flex: none;
		background-color: currentColor;
		mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 6l4 4 4-4' fill='none' stroke='%23000' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat center / contain;
		rotate: -90deg;
	}
	.sec-note[open] > summary::before {
		rotate: 0deg;
	}
	.sec-note::details-content {
		interpolate-size: allow-keywords;
		overflow: clip;
		contain: layout;
	}
	.sec-note:not([open])::details-content {
		block-size: 0;
	}
	.sec-note p {
		margin-top: 8px;
		line-height: 1.55;
		white-space: pre-line;
		color: var(--ink-2);
	}
	@media (prefers-reduced-motion: no-preference) {
		.sec-note summary::before {
			transition: rotate 180ms ease;
		}
		.sec-note::details-content {
			transition: block-size 220ms ease, content-visibility 220ms ease allow-discrete;
		}
	}

	/* ---------------- idle infrastructure band */
	.idle-band {
		padding: 20px 22px 18px;
		margin-bottom: 16px;
	}
	.band-sub {
		margin-top: 4px;
		font-size: 13px;
		color: var(--muted);
	}
	.idle-list {
		display: grid;
		margin-top: 4px;
	}
	.idle-row {
		display: grid;
		grid-template-columns: minmax(200px, 1fr) minmax(0, 2fr);
		align-items: center;
		gap: 14px 24px;
		padding: 14px 0;
	}
	.idle-row + .idle-row {
		border-top: 1px solid var(--line-2);
	}
	.idle-name {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.mono-id {
		font-family: var(--mono);
		font-size: 13.5px;
		font-weight: 550;
		color: var(--ink);
		word-break: break-all;
	}
	.idle-stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 10px 18px;
	}
	.idle-stat {
		display: grid;
		gap: 2px;
		padding: 10px 12px;
		border-radius: var(--r-md);
		background: var(--surface-2);
		border: 1px solid var(--line-2);
	}
	.idle-k {
		font-size: 12px;
		color: var(--muted);
		font-weight: 550;
	}
	.idle-v {
		font-size: 14px;
		font-weight: 650;
		color: var(--ink);
	}

	/* ---------------- schedule footer bar */
	.sched-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
		padding: 16px 22px;
		background: var(--surface-2);
	}
	.sched-grid {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 14px 20px;
		margin: 0;
		font-size: 13.5px;
	}
	.sched-grid dt {
		font-size: 12px;
		color: var(--muted);
		font-weight: 550;
		margin-bottom: 3px;
	}
	.sched-grid dd {
		margin: 0;
		color: var(--ink);
		font-weight: 550;
	}
	.sched-code {
		font-family: var(--mono);
		font-size: 12.5px;
		background: var(--sunk);
		padding: 2px 6px;
		border-radius: 4px;
	}
	.chan-tags {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 5px;
	}
	.chan-tag {
		font-family: var(--mono);
		font-size: 12px;
		color: var(--ink-2);
		background: var(--sunk);
		padding: 2px 7px;
		border-radius: 4px;
	}
	.sched-edit {
		flex: none;
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 0 12px;
		border-radius: var(--r-md);
		border: 1px solid var(--line);
		background: var(--surface);
		font-size: 13px;
		font-weight: 600;
		color: var(--ink-2);
		text-decoration: none;
		transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
	}
	.sched-edit:hover {
		background: var(--sunk);
		border-color: var(--input-border);
		color: var(--ink);
	}

	/* ---------------- responsive breakpoints */
	.panel[data-section="a1_hours"] { --panel-color: #8084e7; }
	.panel[data-section="network"] { --panel-color: #438ee1; }
	.panel[data-section="storage"] { --panel-color: #d99035; }
	.panel-head h2 { font-size: 18px; }
	.panel-ok { display: inline-flex; align-items: center; gap: 6px; }
	.panel-ok::before {
		content: '';
		width: 7px;
		height: 7px;
		background: currentColor;
		border-radius: 50%;
	}
	.idle-stat { --c: var(--accent); }
	.idle-stat:nth-child(2) { --c: #8286e8; }
	.idle-stat:nth-child(3) { --c: #469be1; }
	.idle-stat .gauge { height: 5px; margin-top: 7px; }
	.idle-stats { align-items: stretch; }
	.idle-v { align-self: end; }
	.metric-head { flex-wrap: wrap; }
	.metric-d { overflow-wrap: anywhere; }
	@media (min-width: 1310px) {
		.quota-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	}
	@media (prefers-reduced-motion: no-preference) {
		.hero, .idle-band, .panel {
			animation: arrive 480ms cubic-bezier(.2,.8,.25,1) backwards;
		}
		.idle-band { animation-delay: 70ms; }
		.panel {
			animation-delay: calc(120ms + var(--index) * 50ms);
			transition: transform 220ms ease, border-color 220ms ease;
		}
		.dial i::before {
			animation: tick-in 320ms ease backwards;
			animation-delay: calc(var(--tick) * 14ms);
		}
		.gauge-fill, .gauge-proj {
			transform-origin: left;
			animation: measure 850ms cubic-bezier(.2,.78,.2,1) 180ms backwards;
		}
		@media (hover: hover) {
			.panel:hover {
				transform: translateY(-3px);
				border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
			}
		}
	}
	@keyframes arrive { from { opacity: 0; transform: translateY(14px); } }
	@keyframes tick-in { from { opacity: 0; transform: translateY(6px) scaleY(.3); } }
	@keyframes measure { from { transform: scaleX(0); } }

	@media (max-width: 1190px) {
		.idle-row { grid-template-columns: 1fr; }
		.hero {
			grid-template-columns: 1fr;
			gap: 20px;
		}
		.hero-metrics {
			border-left: 0;
			border-top: 1px solid var(--line-2);
			padding-left: 0;
			padding-top: 18px;
		}
		.sched-bar {
			flex-direction: column;
			align-items: stretch;
		}
		.sched-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.sched-edit {
			justify-content: center;
		}
	}

	@media (max-width: 820px) {
		.page-top {
			align-items: flex-start;
		}
		.refresh-form {
			display: none;
		}
		.quota-grid {
			grid-template-columns: 1fr;
		}
		.idle-row {
			gap: 10px;
		}
	}

	@media (max-width: 580px) {
		.dial { width: 84px; }
		.dial strong { font-size: 21px; }
		.dial small, .dial span { font-size: 12px; }
		.overview { gap: 14px; }
		.hero {
			padding: 18px;
		}
		.hero-metrics {
			grid-template-columns: 1fr;
			gap: 12px;
		}
		.metric {
			display: grid;
			grid-template-columns: 1fr auto;
			align-items: center;
			gap: 4px 10px;
		}
		.metric-v { grid-area: 1 / 2 / 3; }
		.metric-v strong { font-size: 23px; }
		.metric .gauge { display: none; }
		.idle-stats {
			grid-template-columns: 1fr;
		}
		.metric + .metric {
			border-left: 0;
			border-top: 1px solid var(--line-2);
			padding-left: 0;
			padding-top: 14px;
		}
		.panel,
		.idle-band {
			padding: 16px;
		}
		.sched-bar {
			padding: 16px;
		}
		.sched-grid {
			grid-template-columns: 1fr;
			gap: 12px;
		}
	}

	@media (forced-colors: active) {
		.gauge {
			border: 1px solid CanvasText;
		}
		.gauge-fill {
			background: Highlight;
		}
	}
</style>
