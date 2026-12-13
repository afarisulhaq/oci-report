<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import { countByStatus, fmtNum, fmtRelative, fmtWhen, section, sectionCounts, worstStatus, STATUS_LABEL } from '$lib/report-view';
	import type { ReportRow, Status } from '$lib/types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state(false);
	let rep = $derived(data.report);
	let worst = $derived(worstStatus(rep));
	let counts = $derived(countByStatus(rep));
	let total = $derived(counts.ok + counts.warn + counts.high + counts.over + counts.info);
	let issues = $derived(counts.warn + counts.high + counts.over);
	let working = $derived(busy || data.running);

	let tone = $derived<Status>(
		!rep ? 'info' : rep.setup_needed ? 'high' : rep.alerts.length || rep.errors.length || issues ? (worst === 'error' ? 'over' : worst) : 'ok'
	);

	let title = $derived(
		!rep
			? 'Belum ada laporan'
			: rep.setup_needed
				? 'Izin OCI belum lengkap'
				: rep.alerts.length
					? `${rep.alerts.length} hal perlu perhatian`
					: issues
						? `${issues} item mendekati batas`
						: rep.errors.length
							? 'Sebagian data tidak terbaca'
							: 'Semua masih gratis'
	);

	let subtitle = $derived(
		!rep
			? 'Ambil laporan pertama untuk melihat biaya, jam A1, dan storage akun ini.'
			: rep.setup_needed
				? 'Semua pengecekan ditolak. Tambahkan policy di OCI Console, lalu perbarui.'
				: `${counts.ok} dari ${total} item jauh dari batas Always Free.`
	);

	const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

	// Quick-glance tiles for the hero
	let tiles = $derived.by(() => {
		if (!rep) return [];
		const out: { label: string; value: string; unit?: string; ratio?: number; s: Status }[] = [];
		const cost = section(rep, 'cost');
		const month = cost?.rows.find((r, i) => i === 1 && num(r.values?.amount) !== null) ?? cost?.rows[0];
		if (month) {
			const amt = num(month.values?.amount);
			out.push({
				label: cost!.rows.indexOf(month) === 1 ? 'Biaya bulan ini' : 'Biaya kemarin',
				value: amt === null ? month.cells[1] ?? '—' : fmtNum(amt, 2),
				unit: rep.currency,
				s: month.status
			});
		}
		const hours = section(rep, 'a1_hours')?.rows[0];
		if (hours) {
			const p = num(hours.values?.projected);
			const l = num(hours.values?.limit);
			if (p !== null && l) out.push({ label: 'A1 jam, proyeksi', value: `${Math.round((p / l) * 100)}`, unit: '%', ratio: p / l, s: hours.status });
		}
		const block = section(rep, 'storage')?.rows[0];
		if (block) {
			const u = num(block.values?.used);
			const l = num(block.values?.limit);
			if (u !== null && l) out.push({ label: 'Block storage', value: `${Math.round((u / l) * 100)}`, unit: '%', ratio: u / l, s: block.status });
		}
		return out;
	});

	type Kind = 'meter' | 'amount' | 'plain';
	const kind = (r: ReportRow): Kind =>
		num(r.values?.limit) !== null && num(r.values?.used) !== null ? 'meter' : num(r.values?.amount) !== null ? 'amount' : 'plain';

	const ratio = (r: ReportRow, key = 'used') => {
		const v = num(r.values?.[key]) ?? 0;
		const l = num(r.values?.limit) ?? 0;
		return l > 0 ? Math.min(1, v / l) : v > 0 ? 1 : 0;
	};

	const flagged = (s: Status) => s === 'warn' || s === 'high' || s === 'over' || s === 'error';

	const ICONS: Record<string, string> = {
		cost: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3M4 7.5v9A2.5 2.5 0 0 0 6.5 19H20V8H6.5A2.5 2.5 0 0 1 4 5.5M16 13.5h.01',
		compute: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
		a1_hours: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
		storage: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
		network: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
		idle: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
		other: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5'
	};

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

{#if form?.message}
	<div class="banner {form.ok ? 'is-ok' : 'is-over'} enter" role="status">{form.message}</div>
{/if}

<section class="hero" data-tone={tone}>
	<div class="hero-top">
		{#if rep}
			<div class="facts">
				<span>{rep.region || 'Region ?'}</span>
				<span>{rep.account === 'payg' ? 'Pay As You Go' : rep.account === 'free' ? 'Free Tier' : 'Akun ?'}</span>
			</div>
		{:else}
			<span></span>
		{/if}
		<form method="POST" action="?/refresh" use:enhance={refresh}>
			<button class="refresh" type="submit" disabled={working} aria-label={working ? 'Mengambil data' : 'Perbarui laporan'}>
				<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
				</svg>
				<span class="refresh-text">{working ? 'Mengambil…' : 'Perbarui'}</span>
			</button>
		</form>
	</div>

	<div class="status">
		<div>
			<h1>{title}</h1>
			<p class="sub">{subtitle}</p>
			{#if rep}
				<p class="when" title={fmtWhen(rep.generated_at)}>Data diambil {fmtRelative(rep.generated_at)}</p>
			{/if}
		</div>
		<div class="term" aria-hidden="true">
			<div class="term-bar"><i></i><i></i><i></i><span>~/oci-free-tier</span></div>
			{#key rep?.generated_at}
				<div class="term-body">
					<p style="--d:0"><b>$</b> python3 oci_free_tier_report.py</p>
					{#each tiles as t, n (t.label)}
						<p style="--d:{n + 1}" data-s={t.s}><em>{t.s === 'ok' || t.s === 'info' ? '✓' : '!'}</em> {t.label}: {t.value} {t.unit ?? ''}</p>
					{/each}
					<p style="--d:{tiles.length + 1}"><b>$</b> <u></u></p>
				</div>
			{/key}
		</div>
	</div>

	{#if tiles.length}
		<div class="tiles">
			{#each tiles as t (t.label)}
				<div class="tile" data-s={t.s}>
					<p class="tile-label">{t.label}</p>
					<p class="tile-value num">{t.value}<span>{t.unit}</span></p>
					{#if t.ratio !== undefined}
						<div class="mini"><span style="width: {Math.min(100, t.ratio * 100).toFixed(1)}%"></span></div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	{#if rep && !rep.setup_needed && (rep.alerts.length || rep.errors.length)}
		<ul class="alerts">
			{#each rep.alerts as a (a)}<li>{a}</li>{/each}
			{#each rep.errors as e (e)}<li class="soft">{e}</li>{/each}
		</ul>
	{/if}
	{#if !rep && data.run?.error}
		<p class="last-err">Error terakhir: {data.run.error}</p>
	{/if}
</section>

{#if rep}
	<div class="grid">
		{#each rep.sections as sec (sec.id)}
			{@const tally = sectionCounts(sec)}
			{@const bad = (tally.over ?? 0) + (tally.high ?? 0) + (tally.warn ?? 0)}
			<section class="sec card">
				<header class="sec-head">
					<span class="sec-icon" aria-hidden="true">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d={ICONS[sec.id] ?? ICONS.other} /></svg>
					</span>
					<h2>{sec.title}</h2>
					{#if bad}
						<span class="chip" data-s={tally.over ? 'over' : tally.high ? 'high' : 'warn'}>{bad} perlu dicek</span>
					{:else}
						<span class="ok-mark" title="Semua aman">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
							<span class="sr">Semua aman</span>
						</span>
					{/if}
				</header>

				<ul class="rows">
					{#each sec.rows as row, ri (ri)}
						{@const k = kind(row)}
						<li class="row {k}" data-s={row.status} class:sub-row={row.cells[0]?.startsWith('·')}>
							<div class="row-top">
								<span class="row-label">
									{row.cells[0]?.replace(/^·\s*/, '')}
									{#if flagged(row.status)}<span class="flag">{STATUS_LABEL[row.status]}</span>{/if}
								</span>
								{#if k === 'meter'}
									<span class="row-val num"><b>{row.cells[1]}</b><span class="of">/ {row.cells[row.cells.length - 1]}</span></span>
								{:else if k === 'amount'}
									<span class="row-val num"><b>{row.cells[1]}</b><span class="of">{rep.currency}</span></span>
								{/if}
							</div>
							{#if k === 'meter'}
								<div class="bar">
									{#if num(row.values?.projected) !== null}
										<span class="proj" style="width: {(ratio(row, 'projected') * 100).toFixed(1)}%"></span>
									{/if}
									<span class="used" style="width: {(ratio(row) * 100).toFixed(1)}%"></span>
								</div>
								{#if num(row.values?.projected) !== null}
									<p class="row-sub num">Proyeksi akhir bulan {row.cells[2]}</p>
								{/if}
							{:else if k === 'plain' && row.cells.slice(1).some((c) => c)}
								<div class="pairs">
									{#each row.cells.slice(1) as cell, ci (ci)}
										{#if cell}<span><em>{sec.columns[ci + 1]}</em> <b class="num">{cell}</b></span>{/if}
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>

				{#if sec.note}
					<p class="note">{sec.note}</p>
				{/if}
			</section>
		{/each}
	</div>
{/if}

<section class="sched">
	<div>
		<p class="k">Laporan berikutnya</p>
		<p class="v num">{data.next ? fmtWhen(data.next, data.timezone) : '—'}</p>
	</div>
	<div>
		<p class="k">Jadwal</p>
		<p class="v num">{data.schedule} <span class="muted">{data.timezone}</span></p>
	</div>
	<div>
		<p class="k">Dikirim ke</p>
		<p class="v">{data.channels.length ? data.channels.join(', ') : 'Belum ada'}</p>
	</div>
	<div>
		<p class="k">Durasi terakhir</p>
		<p class="v num">{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} detik` : '—'}</p>
	</div>
</section>

<style>
	/* ================= hero ================= */
	.hero {
		--tone: var(--ok);
		--tone-bg: var(--ok-bg);
		position: relative;
		padding: 20px 24px 24px;
		margin-bottom: 20px;
		border-radius: 24px;
		background:
			radial-gradient(120% 90% at 0% 0%, color-mix(in oklab, var(--tone) 16%, transparent), transparent 60%),
			var(--surface);
		border: 1px solid color-mix(in oklab, var(--tone) 22%, var(--line));
	}
	.hero[data-tone='warn'] { --tone: var(--warn); --tone-bg: var(--warn-bg); }
	.hero[data-tone='high'] { --tone: var(--high); --tone-bg: var(--high-bg); }
	.hero[data-tone='over'],
	.hero[data-tone='error'] { --tone: var(--over); --tone-bg: var(--over-bg); }
	.hero[data-tone='info'] { --tone: var(--accent); --tone-bg: var(--accent-soft); }

	.hero-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.facts span {
		font-size: 12.5px;
		font-weight: 600;
		color: var(--ink-2);
		padding: 4px 10px;
		border-radius: 999px;
		background: color-mix(in oklab, var(--surface) 70%, var(--sunk));
		border: 1px solid var(--line);
	}
	.refresh {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		height: 42px;
		padding: 0 16px 0 13px;
		border: 0;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-ink);
		font: inherit;
		font-size: 14px;
		font-weight: 650;
		cursor: pointer;
		transition: transform 120ms ease, filter 140ms ease;
	}
	.refresh:hover { filter: brightness(1.06); }
	.refresh:active { transform: scale(0.96); }
	.refresh:disabled { opacity: 0.7; cursor: progress; }
	.refresh svg { width: 19px; height: 19px; }

	.status {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		margin-top: 22px;
	}
	.hero h1 {
		font-size: clamp(24px, 3.2vw, 32px);
		letter-spacing: -0.03em;
		line-height: 1.15;
	}
	.sub {
		margin-top: 6px;
		font-size: 15px;
		color: var(--ink-2);
	}
	.when {
		margin-top: 4px;
		font-size: 13px;
		color: var(--muted);
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		gap: 10px;
		margin-top: 22px;
	}
	.tile {
		--c: var(--ok);
		padding: 14px 16px;
		border-radius: 16px;
		background: color-mix(in oklab, var(--bg) 60%, var(--surface));
		border: 1px solid var(--line-2);
	}
	.tile[data-s='warn'] { --c: var(--warn); }
	.tile[data-s='high'] { --c: var(--high); }
	.tile[data-s='over'] { --c: var(--over); }
	.tile[data-s='info'] { --c: var(--info); }
	.tile-label {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--muted);
	}
	.tile-value {
		margin-top: 2px;
		font-size: 24px;
		font-weight: 750;
		letter-spacing: -0.03em;
	}
	.tile-value span {
		margin-left: 4px;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
		letter-spacing: 0;
	}
	.mini {
		height: 5px;
		margin-top: 8px;
		border-radius: 99px;
		background: var(--line);
		overflow: hidden;
	}
	.mini span {
		display: block;
		height: 100%;
		border-radius: 99px;
		background: var(--c);
	}

	.alerts {
		display: grid;
		gap: 6px;
		margin: 18px 0 0;
		padding: 0;
		list-style: none;
	}
	.alerts li {
		padding: 10px 14px;
		border-radius: 12px;
		background: var(--tone-bg);
		color: var(--ink);
		font-size: 14px;
	}
	.alerts li.soft {
		background: var(--sunk);
		color: var(--muted);
	}
	.last-err {
		margin-top: 14px;
		font-size: 13px;
		color: var(--over);
	}

	/* ================= sections ================= */
	.grid {
		columns: 2 400px;
		column-gap: 16px;
	}
	.sec {
		break-inside: avoid;
		margin-bottom: 16px;
		padding: 6px 0 4px;
		border-radius: 20px;
		background: var(--surface);
		border: 1px solid var(--line);
	}
	.sec-head {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 18px 8px;
	}
	.sec-icon {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		flex: none;
		border-radius: 12px;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.sec-icon svg { width: 20px; height: 20px; }
	.sec-head h2 {
		flex: 1;
		min-width: 0;
		font-size: 16px;
	}
	.ok-mark {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--ok-bg);
		color: var(--ok);
	}
	.ok-mark svg { width: 15px; height: 15px; }

	.rows {
		list-style: none;
		margin: 0;
		padding: 0 18px;
	}
	.row {
		--c: var(--ok);
		padding: 13px 0;
	}
	.row + .row { border-top: 1px solid var(--line-2); }
	.row[data-s='warn'] { --c: var(--warn); }
	.row[data-s='high'] { --c: var(--high); }
	.row[data-s='over'],
	.row[data-s='error'] { --c: var(--over); }
	.row[data-s='info'] { --c: var(--info); }

	.row-top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.row-label {
		font-size: 14.5px;
		font-weight: 550;
		color: var(--ink);
		min-width: 0;
	}
	.flag {
		display: inline-block;
		margin-left: 6px;
		padding: 2px 7px;
		border-radius: 6px;
		font-size: 11.5px;
		font-weight: 700;
		background: color-mix(in oklab, var(--c) 16%, transparent);
		color: var(--c);
		vertical-align: 1px;
	}
	.row-val {
		flex: none;
		font-size: 14px;
		white-space: nowrap;
	}
	.row-val b {
		font-size: 16px;
		font-weight: 700;
	}
	.row[data-s='warn'] .row-val b,
	.row[data-s='high'] .row-val b,
	.row[data-s='over'] .row-val b { color: var(--c); }
	.of {
		margin-left: 5px;
		color: var(--muted);
	}
	.sub-row { padding: 8px 0 8px 14px; }
	.sub-row .row-label { font-size: 13.5px; color: var(--ink-2); font-weight: 500; }

	.bar {
		position: relative;
		height: 8px;
		margin-top: 9px;
		border-radius: 99px;
		background: var(--line-2);
		overflow: hidden;
	}
	.bar span {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 99px;
		min-width: 0;
	}
	.bar .used {
		background: var(--c);
		transition: width 600ms cubic-bezier(0.2, 0.8, 0.3, 1);
	}
	.bar .proj {
		background: repeating-linear-gradient(-45deg, color-mix(in oklab, var(--c) 45%, transparent) 0 4px, color-mix(in oklab, var(--c) 22%, transparent) 4px 8px);
	}
	.row-sub {
		margin-top: 6px;
		font-size: 12.5px;
		color: var(--muted);
	}
	.pairs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 8px;
	}
	.pairs span {
		font-size: 12.5px;
		padding: 3px 9px;
		border-radius: 8px;
		background: var(--sunk);
	}
	.pairs em {
		font-style: normal;
		color: var(--muted);
	}

	.note {
		margin: 4px 18px 14px;
		padding: 11px 13px;
		border-radius: 12px;
		background: var(--sunk);
		color: var(--muted);
		font-size: 13px;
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

	/* ================= schedule ================= */
	.sched {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
		gap: 12px 20px;
		margin-top: 8px;
		padding: 18px 20px;
		border-radius: 20px;
		border: 1px dashed var(--line);
	}
	.k {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--muted);
	}
	.v {
		margin-top: 2px;
		font-size: 14px;
		font-weight: 600;
	}

	/* ================= phone ================= */
	@media (max-width: 760px) {
		.hero {
			padding: 16px 16px 18px;
			border-radius: 22px;
		}
		/* On phones the refresh lives in the top app bar instead */
		.hero-top form {
			display: none;
		}
		.hero-top:has(> span:only-child:empty) {
			display: none;
		}
		.status {
			gap: 13px;
			margin-top: 14px;
		}
		.hero h1 { font-size: 28px; }
		.sub { font-size: 14px; }

		/* Swipeable tiles, Android carousel style */
		.tiles {
			display: flex;
			gap: 10px;
			margin: 18px -16px 0;
			padding: 0 16px 2px;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			scroll-padding: 0 16px;
			scrollbar-width: none;
		}
		.tiles::-webkit-scrollbar { display: none; }
		.tile {
			flex: 0 0 auto;
			min-width: 46%;
			scroll-snap-align: start;
		}

		.grid { columns: 1; }
		.sec { border-radius: 20px; margin-bottom: 12px; }
		.sec-head { padding: 12px 16px 6px; }
		.rows { padding: 0 16px; }
		.note { margin: 4px 16px 14px; }
		.sched {
			grid-template-columns: 1fr 1fr;
			padding: 16px;
		}
	}

	/* ================= terminal ================= */
	.status { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); align-items: center; gap: 24px; }
	.hero h1 { font-size: clamp(28px, 4vw, 44px); font-weight: 750; }
	.hero, .sec, .sched, .tile { border-radius: var(--radius-lg); }
	.term { border-radius: 12px; overflow: hidden; background: #0a0d11; border: 1px solid #262d36; color: #dfe5ec; font: 13px/1.9 var(--mono); box-shadow: 0 24px 48px -28px #000; }
	.term-bar { display: flex; align-items: center; gap: 6px; padding: 6px 12px; background: #141a21; color: #9aa3af; font-size: 12px; }
	.term-bar i { width: 9px; height: 9px; border-radius: 50%; background: #3a434f; }
	.term-bar span { margin-left: 8px; }
	.term-body { padding: 12px 14px; }
	.term p { overflow-wrap: anywhere; animation: type 0.5s steps(30) calc(var(--d) * 0.5s) both; }
	.term b { color: #3cbfb2; }
	.term em { font-style: normal; color: #3cbfb2; }
	.term p[data-s='warn'] em, .term p[data-s='high'] em { color: #e6b450; }
	.term p[data-s='over'] em, .term p[data-s='error'] em { color: #f97066; }
	.term u { display: inline-block; width: 8px; height: 15px; vertical-align: -2px; background: #3cbfb2; animation: caret 1.05s step-end infinite; }
	.bar .used, .mini span { transform-origin: left; animation: grow 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
	@keyframes type { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
	@keyframes caret { 50% { opacity: 0; } }
	@keyframes grow { from { transform: scaleX(0); } }
	@media (max-width: 960px) { .status { grid-template-columns: minmax(0, 1fr); } }
</style>
