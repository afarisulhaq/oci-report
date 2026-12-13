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
	<h1>Riwayat</h1>
	<p>Setiap laporan yang pernah dibuat, terjadwal maupun manual.</p>
</header>

<section class="summary card">
	<div class="figures">
		<div>
			<p class="k">Tingkat berhasil</p>
			<p class="v num">{rate}<span class="u">%</span></p>
		</div>
		<div>
			<p class="k">Berhasil</p>
			<p class="v num ok">{okCount}</p>
		</div>
		<div>
			<p class="k">Gagal</p>
			<p class="v num" class:bad={failCount > 0}>{failCount}</p>
		</div>
		<div>
			<p class="k">Rata-rata durasi</p>
			<p class="v num">{avg.toFixed(1)}<span class="u">detik</span></p>
		</div>
	</div>

	{#if data.spark.length > 1}
		<div class="spark" role="img" aria-label="{data.spark.length} laporan terakhir, dari terlama ke terbaru">
			{#each data.spark as s, i (i)}
				<span class="tick" data-ok={s.ok ? '1' : '0'} title="{fmtWhen(s.at, data.timezone)}: {s.ok ? 'berhasil' : 'gagal'}"></span>
			{/each}
		</div>
		<div class="spark-cap">
			<span>Terlama</span>
			<span>Terbaru</span>
		</div>
	{/if}
</section>

<section class="card list">
	<div class="tw">
		<table class="stack">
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
						<td class="lead">
							<span class="when">{fmtRelative(r.started_at)}</span>
							<span class="abs">{fmtWhen(r.started_at, data.timezone)}</span>
						</td>
						<td class="n" data-label="Durasi">{r.duration_ms === null ? '—' : `${(r.duration_ms / 1000).toFixed(1)} s`}</td>
						<td class="chan" data-label="Kanal">{r.channels}</td>
						<td class="err-cell" data-label="Catatan"><span class="clamp" title={r.error}>{r.error ?? ''}</span></td>
						<td class="st"><span class="chip" data-s={r.ok ? 'ok' : 'over'}>{r.ok ? 'Berhasil' : 'Gagal'}</span></td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if !data.runs.length}
			<p class="empty">Belum ada riwayat. Laporan pertama akan muncul di sini setelah dibuat.</p>
		{/if}
	</div>
</section>

<style>
	.summary {
		padding: 20px 22px;
		margin-bottom: 16px;
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 16px;
	}
	.k {
		font-size: 13px;
		color: var(--muted);
		font-weight: 550;
	}
	.v {
		margin-top: 4px;
		font-size: 28px;
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.1;
	}
	.u {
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
	.spark {
		display: flex;
		align-items: flex-end;
		gap: 3px;
		height: 48px;
		margin-top: 22px;
	}
	.tick {
		flex: 1;
		min-width: 3px;
		border-radius: 3px;
		background: var(--over);
		height: 100%;
	}
	.tick[data-ok="1"] {
		background: color-mix(in oklab, var(--ok) 75%, var(--surface));
		height: 55%;
	}
	.spark-cap {
		display: flex;
		justify-content: space-between;
		margin-top: 6px;
		font-size: 12px;
		color: var(--muted);
	}
	.list {
		overflow: hidden;
	}
	.lead {
		display: grid;
	}
	.when {
		font-weight: 600;
	}
	.abs {
		font-size: 12.5px;
		color: var(--muted);
	}
	.chan {
		font-family: var(--mono);
		font-size: 12.5px;
		color: var(--muted);
	}
	.err-cell {
		color: var(--over);
		font-size: 13px;
		max-width: 360px;
	}
	.empty {
		padding: 28px 20px;
		text-align: center;
		color: var(--muted);
		font-size: 14px;
	}
	@media (min-width: 641px) {
		.lead, .chan { white-space: nowrap; }
		.err-cell { width: 100%; max-width: 0; }
		.clamp { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
		.when { display: inline-block; min-width: 11ch; }
		.lead { display: table-cell; }
	}
	@media (max-width: 760px) {
		.summary,
		.list {
			border-radius: 18px;
		}
		.summary {
			padding: 18px;
		}
		.figures {
			grid-template-columns: 1fr 1fr;
			gap: 16px 12px;
		}
		.v {
			font-size: 24px;
		}
		.err-cell {
			max-width: none;
		}
	}
</style>
