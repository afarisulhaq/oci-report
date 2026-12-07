<script lang="ts">
	import type { PageData } from './$types';
	import { fmtRelative, fmtWhen } from '$lib/report-view';

	let { data }: { data: PageData } = $props();

	let okCount = $derived(data.runs.filter((r) => r.ok).length);
	let failCount = $derived(data.runs.length - okCount);
	let avg = $derived(
		data.runs.length ? data.runs.reduce((n, r) => n + (r.duration_ms ?? 0), 0) / data.runs.length / 1000 : 0
	);
</script>

<svelte:head>
	<title>Riwayat · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<h1>Riwayat</h1>
<p class="muted small intro">
	{data.runs.length} laporan terakhir · {okCount} berhasil · {failCount} gagal · rata-rata {avg.toFixed(1)} s
</p>

{#if data.spark.length > 1}
	<div class="spark" aria-hidden="true">
		{#each data.spark as s, i (i)}
			<span class="tick" data-ok={s.ok ? '1' : '0'} title={fmtWhen(s.at, data.timezone)}></span>
		{/each}
	</div>
	<p class="hint spark-cap">Tiap garis satu laporan, dari terlama ke terbaru.</p>
{/if}

<div class="tw">
	<table>
		<thead>
			<tr>
				<th scope="col">Waktu</th>
				<th scope="col">Status</th>
				<th class="n" scope="col">Durasi</th>
				<th scope="col">Kanal</th>
				<th scope="col">Catatan</th>
			</tr>
		</thead>
		<tbody>
			{#each data.runs as r (r.id)}
				<tr>
					<td title={fmtWhen(r.started_at, data.timezone)}>{fmtRelative(r.started_at)}</td>
					<td>
						<span class="chip" data-s={r.ok ? 'ok' : 'over'}>{r.ok ? 'Berhasil' : 'Gagal'}</span>
					</td>
					<td class="n">{r.duration_ms === null ? '—' : `${(r.duration_ms / 1000).toFixed(1)} s`}</td>
					<td class="chan">{r.channels}</td>
					<td class="err-cell">{r.error ?? ''}</td>
				</tr>
			{/each}
			{#if !data.runs.length}
				<tr><td colspan="5" class="muted">Belum ada riwayat.</td></tr>
			{/if}
		</tbody>
	</table>
</div>

<style>
	.intro {
		margin: 6px 0 20px;
	}
	.spark {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: 42px;
		margin-bottom: 6px;
	}
	.tick {
		flex: 1;
		min-width: 2px;
		border-radius: 2px 2px 0 0;
		background: var(--over);
		height: 100%;
		opacity: 0.85;
	}
	.tick[data-ok="1"] {
		background: var(--ok);
		height: 62%;
	}
	.spark-cap {
		margin-bottom: 18px;
	}
	.chan {
		font-family: var(--mono);
		font-size: 12.5px;
		color: var(--muted);
	}
	.err-cell {
		color: var(--over);
		font-size: 13px;
		max-width: 380px;
	}
</style>
