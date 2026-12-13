<script lang="ts">
	import type { PageData } from './$types';
	import { fmtRelative, fmtWhen } from '$lib/report-view';

	let { data }: { data: PageData } = $props();

	let okCount = $derived(data.runs.filter((r) => r.ok).length);
	let failCount = $derived(data.runs.length - okCount);
	let avg = $derived(
		data.runs.length ? data.runs.reduce((n, r) => n + (r.duration_ms ?? 0), 0) / data.runs.length / 1000 : 0
	);
	let rate = $derived(data.runs.length ? Math.round((okCount / data.runs.length) * 100) : 0);
</script>

<svelte:head>
	<title>Riwayat · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<header class="page-head">
	<h1>Riwayat laporan</h1>
	<p>Catatan setiap pengambilan laporan OCI, baik yang berjalan sesuai jadwal maupun pemicu manual.</p>
</header>

<section class="summary card" aria-label="Ringkasan keandalan eksekusi">
	<div class="figures">
		<div class="fig">
			<p class="k">Tingkat berhasil</p>
			<p class="v num">{data.runs.length ? rate : 0}<span class="u">%</span></p>
		</div>
		<div class="fig">
			<p class="k">Berhasil</p>
			<p class="v num ok">{okCount}</p>
		</div>
		<div class="fig">
			<p class="k">Gagal</p>
			<p class="v num" class:bad={failCount > 0}>{failCount}</p>
		</div>
		<div class="fig">
			<p class="k">Rata-rata durasi</p>
			<p class="v num">{avg.toFixed(1)}<span class="u">detik</span></p>
		</div>
	</div>

	{#if data.spark.length > 1}
		<div class="timeline-block">
			<div class="timeline-head">
				<span class="timeline-title">Status {data.spark.length} eksekusi terakhir</span>
				<div class="legend" aria-hidden="true">
					<span class="leg-item"><i class="leg-dot is-ok"></i> Berhasil</span>
					<span class="leg-item"><i class="leg-dot is-bad"></i> Gagal</span>
				</div>
			</div>
			<div class="spark" role="img" aria-label="{data.spark.length} laporan terakhir, dari terlama ke terbaru">
				{#each data.spark as s, i (i)}
					<span
						class="tick"
						data-ok={s.ok ? '1' : '0'}
						title="{fmtWhen(s.at, data.timezone)}: {s.ok ? 'berhasil' : 'gagal'}"
					></span>
				{/each}
			</div>
			<div class="spark-cap">
				<span>Terlama</span>
				<span>Terbaru</span>
			</div>
		</div>
	{/if}
</section>

<section class="card list">
	<div class="list-head">
		<h2 id="history-table-title">Log eksekusi</h2>
		<span class="muted small num">{data.runs.length} entri</span>
	</div>

	{#if data.runs.length}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div tabindex="0" role="region" aria-labelledby="history-table-title" class="table-wrap">
			<table class="run-table">
				<thead>
					<tr>
						<th scope="col">Waktu</th>
						<th scope="col" class="n">Durasi</th>
						<th scope="col">Kanal</th>
						<th scope="col">Catatan</th>
						<th scope="col" class="st">Status</th>
					</tr>
				</thead>
				<tbody>
					{#each data.runs as r (r.id)}
						<tr>
							<th scope="row" class="lead">
								<span class="when">{fmtRelative(r.started_at)}</span>
								<span class="abs num">{fmtWhen(r.started_at, data.timezone)}</span>
							</th>
							<td class="n" data-label="Durasi">
								{r.duration_ms === null ? '-' : `${(r.duration_ms / 1000).toFixed(1)} dtk`}
							</td>
							<td class="chan" data-label="Kanal">{r.channels || 'web'}</td>
							<td class="err-cell" data-label="Catatan">
								{#if r.error}
									<span class="clamp" title={r.error}>{r.error}</span>
								{:else}
									<span class="muted">-</span>
								{/if}
							</td>
							<td class="st">
								<span class="chip" data-s={r.ok ? 'ok' : 'over'}>{r.ok ? 'Berhasil' : 'Gagal'}</span>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="empty">
			<p class="empty-title">Belum ada riwayat eksekusi</p>
			<p class="empty-desc">Laporan akan tercatat di sini setelah pengambilan pertama dijalankan.</p>
			<a class="btn btn-primary" href="/">Buka halaman Laporan</a>
		</div>
	{/if}
</section>

<style>
	.summary {
		padding: 22px 24px;
		margin-bottom: 18px;
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 18px;
	}
	.fig + .fig {
		border-left: 1px solid var(--line-2);
		padding-left: 18px;
	}
	.k {
		font-size: 12.5px;
		color: var(--muted);
		font-weight: 550;
	}
	.v {
		margin-top: 6px;
		font-family: var(--display);
		font-size: clamp(1.45rem, 1.25rem + 0.5vw, 1.85rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.1;
		color: var(--ink);
	}
	.u {
		font-family: var(--sans);
		font-size: 13px;
		font-weight: 550;
		color: var(--muted);
		margin-left: 4px;
		letter-spacing: 0;
	}
	.ok {
		color: var(--ok);
	}
	.bad {
		color: var(--over);
	}

	.timeline-block {
		margin-top: 22px;
		padding-top: 18px;
		border-top: 1px solid var(--line-2);
	}
	.timeline-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 10px;
	}
	.timeline-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink-2);
	}
	.legend {
		display: flex;
		align-items: center;
		gap: 14px;
		font-size: 12px;
		color: var(--muted);
	}
	.leg-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.leg-dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 2px;
	}
	.leg-dot.is-ok {
		background: var(--ok);
	}
	.leg-dot.is-bad {
		background: var(--over);
	}

	.spark {
		display: flex;
		align-items: flex-end;
		gap: 4px;
		height: 44px;
	}
	.tick {
		flex: 1;
		min-width: 4px;
		max-width: 24px;
		border-radius: 3px;
		background: var(--over);
		height: 100%;
	}
	.tick[data-ok="1"] {
		background: color-mix(in oklab, var(--ok) 82%, var(--surface));
		height: 58%;
	}
	.spark-cap {
		display: flex;
		justify-content: space-between;
		margin-top: 6px;
		font-size: 12px;
		color: var(--muted);
	}

	/* ---------------- responsive table (container-query driven) */
	.list {
		overflow: hidden;
	}
	.list-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 18px 22px;
		border-bottom: 1px solid var(--line-2);
	}
	.table-wrap {
		overflow-x: auto;
		max-inline-size: 100%;
		container-type: inline-size;
		-webkit-overflow-scrolling: touch;
	}
	.run-table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 14px;
	}
	.run-table thead th {
		position: sticky;
		inset-block-start: 0;
		z-index: 1;
		padding: 10px 20px;
		text-align: left;
		background: var(--surface-2);
		color: var(--muted);
		font-size: 12.5px;
		font-weight: 600;
		border-bottom: 1px solid var(--line-2);
		white-space: nowrap;
	}
	.run-table tbody th,
	.run-table tbody td {
		padding: 13px 20px;
		text-align: left;
		border-top: 1px solid var(--line-2);
		vertical-align: middle;
	}
	.run-table tbody tr:first-child th,
	.run-table tbody tr:first-child td {
		border-top: 0;
	}
	.run-table tbody tr {
		transition: background-color 120ms ease;
	}
	.run-table tbody tr:hover {
		background: var(--surface-2);
	}

	.run-table th.n,
	.run-table td.n {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.run-table th.st,
	.run-table td.st {
		width: 1%;
		text-align: right;
		white-space: nowrap;
	}

	.lead {
		font-weight: 500;
		white-space: nowrap;
	}
	.when {
		display: block;
		font-weight: 600;
		color: var(--ink);
	}
	.abs {
		display: block;
		font-size: 12px;
		color: var(--muted);
		font-weight: 450;
		margin-top: 2px;
	}
	.chan {
		font-family: var(--mono);
		font-size: 12.5px;
		color: var(--ink-2);
		white-space: nowrap;
	}
	.err-cell {
		color: var(--over);
		font-size: 13px;
		max-width: 340px;
	}
	.clamp {
		display: block;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.empty {
		display: grid;
		justify-items: center;
		gap: 8px;
		padding: 40px 20px;
		text-align: center;
	}
	.empty-title {
		font-family: var(--display);
		font-size: 16px;
		font-weight: 650;
		color: var(--ink);
	}
	.empty-desc {
		font-size: 14px;
		color: var(--muted);
		margin-bottom: 8px;
		max-width: 44ch;
	}

	@container (width < 640px) {
		.run-table,
		.run-table tbody,
		.run-table tr,
		.run-table th,
		.run-table td {
			display: block;
		}
		.run-table thead {
			display: none;
		}
		.run-table tbody tr {
			display: grid;
			grid-template-columns: 1fr auto;
			gap: 6px 12px;
			padding: 14px 16px;
			border-top: 1px solid var(--line-2);
		}
		.run-table tbody tr:first-child {
			border-top: 0;
		}
		.run-table tbody th,
		.run-table tbody td {
			padding: 0;
			border: 0;
			text-align: left;
			white-space: normal;
		}
		.run-table tbody th.lead {
			grid-column: 1;
			grid-row: 1;
		}
		.run-table tbody td.st {
			grid-column: 2;
			grid-row: 1;
			width: auto;
			align-self: start;
		}
		.run-table tbody td[data-label] {
			grid-column: 1 / -1;
			display: flex;
			justify-content: space-between;
			gap: 16px;
			font-size: 13.5px;
		}
		.run-table tbody td[data-label]::before {
			content: attr(data-label);
			color: var(--muted);
			font-family: var(--sans);
			flex: none;
		}
		.run-table tbody td.n {
			text-align: right;
		}
		.err-cell {
			max-width: none;
		}
		.clamp {
			white-space: normal;
			text-align: right;
		}
	}

	@media (max-width: 760px) {
		.summary {
			padding: 18px;
		}
		.figures {
			grid-template-columns: 1fr 1fr;
			gap: 16px;
		}
		.fig + .fig {
			border-left: 0;
			padding-left: 0;
		}
		.list-head {
			padding: 16px;
		}
	}
</style>
