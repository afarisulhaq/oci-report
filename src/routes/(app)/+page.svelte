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
	let total = $derived(counts.ok + counts.warn + counts.high + counts.over + counts.info);
	let working = $derived(busy || data.running);

	const DIST: Status[] = ['ok', 'info', 'warn', 'high', 'over'];

	let tone = $derived<Status>(
		!rep ? 'info' : rep.setup_needed ? 'high' : rep.alerts.length || rep.errors.length ? (worst === 'error' ? 'over' : worst) : 'ok'
	);

	let title = $derived(
		!rep
			? 'Belum ada laporan'
			: rep.setup_needed
				? 'Izin OCI belum lengkap'
				: rep.alerts.length
					? `${rep.alerts.length} hal perlu perhatian`
					: rep.errors.length
						? 'Sebagian data tidak terbaca'
						: 'Semua dalam kuota gratis'
	);

	let subtitle = $derived(
		!rep
			? 'Ambil laporan pertama untuk melihat biaya, jam A1, dan storage akun ini.'
			: rep.setup_needed
				? 'Semua pengecekan ditolak. Tambahkan policy sekali saja di OCI Console, lalu perbarui.'
				: rep.alerts.length || rep.errors.length
					? `${counts.ok} dari ${total} item masih aman.`
					: `${counts.ok} dari ${total} item aman, tidak ada yang mendekati batas.`
	);

	const account = (a: string) => (a === 'payg' ? 'Pay As You Go' : a === 'free' ? 'Free Tier' : 'Akun belum dikenali');

	const isNumeric = (s: string) => /^[-+−]?[\d.,]+\s*[A-Za-z%]{0,6}$/.test(s.trim()) && /\d/.test(s);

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

{#snippet refreshIcon()}
	<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
	</svg>
{/snippet}

{#if form?.message}
	<div class="banner {form.ok ? 'is-ok' : 'is-over'} enter" role="status">{form.message}</div>
{/if}

<section class="hero card" data-tone={tone}>
	<div class="hero-top">
		<div class="hero-copy">
			{#if rep}
				<div class="facts">
					<span class="fact">{rep.region || 'Region tidak diketahui'}</span>
					<span class="fact">{account(rep.account)}</span>
					<span class="fact" title={fmtWhen(rep.generated_at)}>Diperbarui {fmtRelative(rep.generated_at)}</span>
				</div>
			{/if}
			<h1>{title}</h1>
			<p class="sub">{subtitle}</p>
		</div>

		<form method="POST" action="?/refresh" use:enhance={refresh} class="refresh">
			<button class="btn btn-primary fab" type="submit" disabled={working}>
				{@render refreshIcon()}
				<span>{working ? 'Mengambil data…' : 'Perbarui'}</span>
			</button>
		</form>
	</div>

	{#if rep && total}
		<div class="dist" role="img" aria-label="Distribusi status: {DIST.filter((s) => counts[s]).map((s) => `${counts[s]} ${STATUS_LABEL[s]}`).join(', ')}">
			{#each DIST as s (s)}
				{#if counts[s]}<span data-s={s} style="flex-grow: {counts[s]}"></span>{/if}
			{/each}
		</div>
		<ul class="legend">
			{#each DIST as s (s)}
				{#if counts[s]}
					<li data-s={s}><span class="num">{counts[s]}</span> {STATUS_LABEL[s]}</li>
				{/if}
			{/each}
		</ul>
	{/if}

	{#if rep && !rep.setup_needed && (rep.alerts.length || rep.errors.length)}
		<ul class="alerts">
			{#each rep.alerts as a (a)}<li data-s={worst === 'error' ? 'over' : worst}>{a}</li>{/each}
			{#each rep.errors as e (e)}<li data-s="info">{e}</li>{/each}
		</ul>
	{/if}

	{#if !rep && data.run?.error}
		<p class="last-err small">Error terakhir: {data.run.error}</p>
	{/if}
</section>

{#if rep}
	{#if stats.length}
		<section class="stats" aria-label="Ringkasan">
			{#each stats as s (s.label)}
				<article class="stat card" data-s={s.status}>
					<div class="stat-body">
						<p class="label">{s.label}</p>
						<p class="value num">
							{s.value}{#if s.unit}<span class="unit">{s.unit}</span>{/if}
						</p>
						{#if s.detail}<p class="detail">{s.detail}</p>{/if}
					</div>
					{#if s.ratio !== undefined}
						<div class="gauge" data-s={s.status}>
							<svg viewBox="0 0 64 64" aria-hidden="true">
								<circle class="track" cx="32" cy="32" r="26" />
								<circle
									class="fill"
									cx="32"
									cy="32"
									r="26"
									pathLength="100"
									stroke-dasharray="{(Math.min(1, s.ratio) * 100).toFixed(1)} 100"
									transform="rotate(-90 32 32)"
								/>
							</svg>
							<span class="pct num">{Math.round(s.ratio * 100)}%</span>
						</div>
					{:else}
						<span class="chip" data-s={s.status}>{STATUS_LABEL[s.status]}</span>
					{/if}
				</article>
			{/each}
		</section>
	{/if}

	{#each rep.sections as sec (sec.id)}
		{@const tally = sectionCounts(sec)}
		<section class="block card">
			<header class="block-head">
				<h2>{sec.title}</h2>
				{#if tally.over || tally.high || tally.warn}
					<span class="tally">
						{#each ['over', 'high', 'warn'] as st (st)}
							{#if tally[st as Status]}
								<span class="chip" data-s={st}>{tally[st as Status]} {STATUS_LABEL[st as Status]}</span>
							{/if}
						{/each}
					</span>
				{:else}
					<span class="chip" data-s="ok">Aman</span>
				{/if}
			</header>
			<div class="tw">
				<table class="stack">
					<thead>
						<tr>
							{#each sec.columns as col, i (i)}
								<th scope="col" class={i > 0 && sec.rows.every((r) => !r.cells[i] || isNumeric(r.cells[i])) ? 'n' : ''}>{col}</th>
							{/each}
							<th class="st" scope="col"><span class="sr">Status</span></th>
						</tr>
					</thead>
					<tbody>
						{#each sec.rows as row, ri (ri)}
							<tr>
								<th scope="row">{row.cells[0]}</th>
								{#each row.cells.slice(1) as cell, ci (ci)}
									<td class={isNumeric(cell) ? 'n' : ''} data-label={sec.columns[ci + 1] ?? ''}>{cell}</td>
								{/each}
								<td class="st"><span class="chip" data-s={row.status}>{STATUS_LABEL[row.status] ?? row.status}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if sec.note}
				<p class="note">{sec.note}</p>
			{/if}
		</section>
	{/each}
{/if}

<section class="sched card" aria-label="Jadwal laporan">
	<div>
		<p class="k">Jadwal</p>
		<p class="v num">{data.schedule}</p>
		<p class="s">{data.timezone}</p>
	</div>
	<div>
		<p class="k">Laporan berikutnya</p>
		<p class="v num">{data.next ? fmtWhen(data.next, data.timezone) : '—'}</p>
	</div>
	<div>
		<p class="k">Dikirim ke</p>
		<p class="v">{data.channels.length ? data.channels.join(', ') : 'Belum ada kanal'}</p>
	</div>
	<div>
		<p class="k">Durasi terakhir</p>
		<p class="v num">{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} detik` : '—'}</p>
	</div>
</section>

<style>
	/* ---------------- hero */
	.hero {
		position: relative;
		padding: 26px 28px 24px;
		margin-bottom: 18px;
		overflow: hidden;
		--tone: var(--ok);
		--tone-bg: var(--ok-bg);
	}
	.hero[data-tone="warn"] {
		--tone: var(--warn);
		--tone-bg: var(--warn-bg);
	}
	.hero[data-tone="high"] {
		--tone: var(--high);
		--tone-bg: var(--high-bg);
	}
	.hero[data-tone="over"],
	.hero[data-tone="error"] {
		--tone: var(--over);
		--tone-bg: var(--over-bg);
	}
	.hero[data-tone="info"] {
		--tone: var(--accent);
		--tone-bg: var(--accent-soft);
	}
	.hero::before {
		content: "";
		position: absolute;
		inset: 0 auto 0 0;
		width: 5px;
		background: var(--tone);
	}
	.hero-top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 20px;
	}
	.hero-copy {
		min-width: 0;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 14px;
	}
	.fact {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--ink-2);
		background: var(--sunk);
		border: 1px solid var(--line-2);
		padding: 3px 10px;
		border-radius: 999px;
	}
	.hero h1 {
		font-size: clamp(26px, 3.4vw, 34px);
		letter-spacing: -0.025em;
		color: var(--tone);
	}
	.hero[data-tone="ok"] h1,
	.hero[data-tone="info"] h1 {
		color: var(--ink);
	}
	.sub {
		margin-top: 8px;
		color: var(--muted);
		font-size: 15px;
		max-width: 56ch;
	}
	.refresh {
		flex: none;
	}
	.fab {
		min-height: 46px;
		padding: 0 20px;
	}

	.dist {
		display: flex;
		gap: 3px;
		height: 12px;
		margin-top: 24px;
		border-radius: 999px;
		overflow: hidden;
	}
	.dist span {
		flex-basis: 0;
		min-width: 6px;
		background: var(--info);
	}
	.dist span:first-child {
		border-radius: 999px 0 0 999px;
	}
	.dist span:last-child {
		border-radius: 0 999px 999px 0;
	}
	.dist span:only-child {
		border-radius: 999px;
	}
	.dist [data-s="ok"],
	.legend [data-s="ok"]::before {
		background: var(--ok);
	}
	.dist [data-s="warn"],
	.legend [data-s="warn"]::before {
		background: var(--warn);
	}
	.dist [data-s="high"],
	.legend [data-s="high"]::before {
		background: var(--high);
	}
	.dist [data-s="over"],
	.legend [data-s="over"]::before {
		background: var(--over);
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
		margin: 10px 0 0;
		padding: 0;
		list-style: none;
		font-size: 13px;
		color: var(--muted);
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 7px;
	}
	.legend li::before {
		content: "";
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--info);
	}
	.legend .num {
		color: var(--ink);
		font-weight: 650;
	}

	.alerts {
		display: grid;
		gap: 6px;
		margin: 20px 0 0;
		padding: 0;
		list-style: none;
	}
	.alerts li {
		padding: 10px 14px;
		border-radius: 10px;
		background: var(--tone-bg);
		color: var(--ink);
		font-size: 14px;
		border-left: 3px solid var(--tone);
	}
	.alerts li[data-s="info"] {
		background: var(--sunk);
		color: var(--muted);
		border-left-color: var(--line);
	}
	.last-err {
		margin-top: 16px;
		color: var(--over);
	}

	/* ---------------- stats */
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 14px;
		margin-bottom: 18px;
	}
	.stat {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		padding: 18px 18px 18px 20px;
		min-width: 0;
	}
	.stat-body {
		min-width: 0;
	}
	.label {
		font-size: 13px;
		font-weight: 550;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.value {
		margin-top: 6px;
		font-size: 30px;
		line-height: 1.1;
		font-weight: 700;
		letter-spacing: -0.03em;
	}
	.unit {
		font-size: 14px;
		font-weight: 550;
		color: var(--muted);
		margin-left: 6px;
		letter-spacing: 0;
	}
	.detail {
		margin-top: 6px;
		font-size: 13px;
		color: var(--muted);
	}
	.gauge {
		position: relative;
		width: 68px;
		height: 68px;
		flex: none;
		--g: var(--info);
	}
	.gauge[data-s="ok"] {
		--g: var(--ok);
	}
	.gauge[data-s="warn"] {
		--g: var(--warn);
	}
	.gauge[data-s="high"] {
		--g: var(--high);
	}
	.gauge[data-s="over"] {
		--g: var(--over);
	}
	.gauge svg {
		width: 100%;
		height: 100%;
	}
	.gauge circle {
		fill: none;
		stroke-width: 7;
	}
	.gauge .track {
		stroke: var(--line-2);
	}
	.gauge .fill {
		stroke: var(--g);
		stroke-linecap: round;
		transition: stroke-dasharray 600ms cubic-bezier(0.2, 0.8, 0.3, 1);
	}
	.pct {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: 14px;
		font-weight: 700;
		color: var(--g);
	}

	/* ---------------- sections */
	.block {
		margin-bottom: 18px;
		overflow: hidden;
	}
	.block-head {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px 18px 14px;
		border-bottom: 1px solid var(--line-2);
	}
	.block-head h2 {
		flex: 1;
		min-width: 0;
	}
	.tally {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		justify-content: flex-end;
	}
	.note {
		padding: 12px 18px 16px;
		border-top: 1px solid var(--line-2);
		color: var(--muted);
		font-size: 13px;
		line-height: 1.55;
		white-space: pre-line;
		max-width: 80ch;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	/* ---------------- schedule */
	.sched {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 1px;
		margin-top: 26px;
		overflow: hidden;
		background: var(--line-2);
	}
	.sched > div {
		padding: 16px 18px;
		background: var(--surface);
	}
	.k {
		font-size: 12.5px;
		color: var(--muted);
		font-weight: 550;
	}
	.v {
		margin-top: 4px;
		font-size: 14.5px;
		font-weight: 600;
	}
	.s {
		font-size: 12.5px;
		color: var(--muted);
	}

	/* ---------------- phone */
	@media (max-width: 760px) {
		.hero {
			padding: 20px 18px 18px 22px;
			border-radius: 20px;
		}
		.hero h1 {
			font-size: 25px;
		}
		.sub {
			font-size: 14px;
		}
		/* Extended FAB, sitting just above the bottom navigation */
		.refresh {
			position: fixed;
			right: 16px;
			bottom: calc(var(--nav-h) + 16px + env(safe-area-inset-bottom, 0px));
			z-index: 35;
		}
		.fab {
			min-height: 56px;
			padding: 0 22px 0 18px;
			border-radius: 18px;
			font-size: 15px;
			box-shadow:
				0 6px 16px color-mix(in oklab, var(--accent) 30%, transparent),
				0 2px 4px rgb(0 0 0 / 0.12);
		}
		.fab :global(svg) {
			width: 22px;
			height: 22px;
		}
		.stats {
			grid-template-columns: 1fr;
			gap: 10px;
		}
		.stat {
			border-radius: 18px;
		}
		.value {
			font-size: 26px;
		}
		.block {
			border-radius: 18px;
		}
		.block-head {
			padding: 14px 16px 12px;
		}
		.note {
			padding: 12px 16px 14px;
		}
		.sched {
			grid-template-columns: 1fr 1fr;
			border-radius: 18px;
		}
		.sched > div {
			padding: 14px 16px;
		}
	}
</style>
