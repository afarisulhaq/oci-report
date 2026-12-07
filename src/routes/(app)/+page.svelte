<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import {
		countByStatus,
		fmtRelative,
		fmtWhen,
		headline,
		sectionCounts,
		worstStatus,
		STATUS_LABEL
	} from '$lib/report-view';
	import type { Status } from '$lib/types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state(false);
	let rep = $derived(data.report);
	let stats = $derived(headline(rep));
	let worst = $derived(worstStatus(rep));
	let counts = $derived(countByStatus(rep));
	let ok = $derived(counts.ok);
	let total = $derived(counts.ok + counts.warn + counts.high + counts.over + counts.info);

	const isNumeric = (s: string) => /^[-+−]?[\d.,]+\s*[A-Za-z%]{0,6}$/.test(s.trim()) && /\d/.test(s);
</script>

<svelte:head>
	<title>Laporan · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if form?.message}
	<div class="banner {form.ok ? 'is-ok' : 'is-over'} enter" role="status">{form.message}</div>
{/if}

<section class="head">
	<div>
		<h1>Always Free</h1>
		<p class="meta small muted">
			{#if rep}
				<span>{rep.region || 'region ?'}</span>
				<span class="sep">·</span>
				<span>{rep.account === 'payg' ? 'Pay As You Go' : rep.account === 'free' ? 'Free Tier' : 'akun ?'}</span>
				<span class="sep">·</span>
				<span title={fmtWhen(rep.generated_at)}>data {fmtRelative(rep.generated_at)}</span>
			{:else}
				<span>Belum ada laporan</span>
			{/if}
		</p>
	</div>
	<div class="actions">
		<form
			method="POST"
			action="?/refresh"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update();
					busy = false;
				};
			}}
		>
			<button class="btn btn-primary" type="submit" disabled={busy || data.running}>
				{busy || data.running ? 'Mengambil data…' : 'Perbarui sekarang'}
			</button>
		</form>
	</div>
</section>

{#if rep?.setup_needed}
	<div class="banner is-high enter">
		<div>
			<strong>Izin OCI belum lengkap.</strong>
			Semua pengecekan ditolak. Tambahkan policy sekali saja di OCI Console, lalu tekan Perbarui.
		</div>
	</div>
{:else if rep && (rep.alerts.length || rep.errors.length)}
	<div class="banner {worst === 'over' ? 'is-over' : worst === 'high' ? 'is-high' : 'is-warn'} enter">
		<div>
			<strong>{rep.alerts.length ? `${rep.alerts.length} hal perlu perhatian` : 'Sebagian data tidak terbaca'}</strong>
			<ul>
				{#each rep.alerts as a (a)}<li>{a}</li>{/each}
				{#each rep.errors as e (e)}<li class="muted">{e}</li>{/each}
			</ul>
		</div>
	</div>
{:else if rep}
	<div class="banner is-ok enter">
		<div>
			<strong>Semua dalam kuota gratis.</strong>
			{ok} dari {total} baris aman — tidak ada yang mendekati batas.
		</div>
	</div>
{/if}

{#if !rep}
	<div class="empty enter">
		<p>Belum ada data. Tekan <strong>Perbarui sekarang</strong> untuk mengambil laporan pertama.</p>
		{#if data.run?.error}<p class="small muted">Error terakhir: {data.run.error}</p>{/if}
	</div>
{:else}
	<section class="stats" aria-label="Ringkasan">
		{#each stats as s (s.label)}
			<div class="stat">
				<p class="label">{s.label}</p>
				<p class="value num">
					{s.value}{#if s.unit}<span class="unit">{s.unit}</span>{/if}
				</p>
				{#if s.ratio !== undefined}
					<div class="meter" data-s={s.status}>
						<span style="width: {Math.min(100, s.ratio * 100).toFixed(1)}%"></span>
					</div>
				{/if}
				{#if s.detail}<p class="detail small muted">{s.detail}</p>{/if}
			</div>
		{/each}
	</section>

	{#each rep.sections as sec (sec.id)}
		{@const tally = sectionCounts(sec)}
		<section class="block">
			<div class="block-head">
				<h2>{sec.title}</h2>
				{#if tally.over || tally.high || tally.warn}
					<span class="tally">
						{#each ['over', 'high', 'warn'] as st (st)}
							{#if tally[st as Status]}
								<span class="chip" data-s={st}>{tally[st as Status]} {STATUS_LABEL[st as Status]}</span>
							{/if}
						{/each}
					</span>
				{/if}
			</div>
			<div class="tw">
				<table>
					<thead>
						<tr>
							{#each sec.columns as col, i (i)}
								<th scope="col">{col}</th>
							{/each}
							<th class="st" scope="col"><span class="sr">Status</span></th>
						</tr>
					</thead>
					<tbody>
						{#each sec.rows as row, ri (ri)}
							<tr>
								<th scope="row">{row.cells[0]}</th>
								{#each row.cells.slice(1) as cell, ci (ci)}
									<td class={isNumeric(cell) ? 'n' : ''}>{cell}</td>
								{/each}
								<td class="st"><span class="chip" data-s={row.status}>{STATUS_LABEL[row.status] ?? row.status}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if sec.note}
				<p class="note small muted">{sec.note}</p>
			{/if}
		</section>
	{/each}
{/if}

<footer class="foot">
	<dl>
		<div>
			<dt>Jadwal</dt>
			<dd class="num">{data.schedule} <span class="muted">{data.timezone}</span></dd>
		</div>
		<div>
			<dt>Berikutnya</dt>
			<dd class="num">{data.next ? fmtWhen(data.next, data.timezone) : '—'}</dd>
		</div>
		<div>
			<dt>Kanal</dt>
			<dd>{data.channels.join(' · ')}</dd>
		</div>
		<div>
			<dt>Durasi</dt>
			<dd class="num">{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} s` : '—'}</dd>
		</div>
	</dl>
</footer>

<style>
	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
		margin-bottom: 18px;
	}
	.meta {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: 5px;
	}
	.sep {
		opacity: 0.5;
	}
	.actions {
		display: flex;
		gap: 8px;
	}
	.empty {
		margin-top: 20px;
		padding: 22px;
		border: 1px dashed var(--line);
		border-radius: 10px;
		display: grid;
		gap: 6px;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		overflow: hidden;
		margin-bottom: 30px;
	}
	.stat {
		padding: 15px 16px 16px;
		border-left: 1px solid var(--line-2);
		min-width: 0;
	}
	.stat:first-child {
		border-left: 0;
	}
	.label {
		font-size: 11.5px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.value {
		margin-top: 7px;
		font-size: 27px;
		line-height: 1.15;
		font-weight: 600;
		letter-spacing: -0.02em;
	}
	.unit {
		font-size: 13px;
		font-weight: 500;
		color: var(--muted);
		margin-left: 5px;
		letter-spacing: 0;
	}
	.meter {
		margin-top: 10px;
		height: 3px;
		border-radius: 2px;
		background: var(--line);
		overflow: hidden;
	}
	.meter span {
		display: block;
		height: 100%;
		background: var(--info);
	}
	.meter[data-s="ok"] span {
		background: var(--ok);
	}
	.meter[data-s="warn"] span {
		background: var(--warn);
	}
	.meter[data-s="high"] span {
		background: var(--high);
	}
	.meter[data-s="over"] span {
		background: var(--over);
	}
	.detail {
		margin-top: 7px;
	}
	.block {
		margin-top: 30px;
	}
	.block-head {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 9px;
		min-height: 20px;
	}
	.block-head h2 {
		flex: 1;
	}
	.tally {
		display: flex;
		gap: 5px;
	}
	.note {
		margin-top: 8px;
		max-width: 72ch;
		line-height: 1.5;
		white-space: pre-line;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.foot {
		margin-top: 40px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	.foot dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 14px;
		margin: 0;
	}
	.foot dt {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		font-weight: 600;
	}
	.foot dd {
		margin: 3px 0 0;
		font-size: 13.5px;
	}
	@media (max-width: 620px) {
		.stat {
			border-left: 0;
			border-top: 1px solid var(--line-2);
		}
		.stat:first-child {
			border-top: 0;
		}
		.value {
			font-size: 24px;
		}
	}
</style>
