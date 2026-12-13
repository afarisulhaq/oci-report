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

<header class="head">
	<div>
		<h1>Laporan</h1>
		{#if rep}
			<p title={fmtWhen(rep.generated_at)}>{rep.region || 'Region ?'} · {rep.account === 'payg' ? 'Pay As You Go' : rep.account === 'free' ? 'Free Tier' : 'akun ?'} · diambil {fmtRelative(rep.generated_at)}</p>
		{/if}
	</div>
	<form method="POST" action="?/refresh" use:enhance={refresh}>
		<button class="btn btn-primary" type="submit" disabled={working}>{working ? 'Mengambil…' : 'Perbarui'}</button>
	</form>
</header>

<div class="kpis">
	<div class="card kpi" data-s={tone}>
		<p>Status</p>
		<strong>{title}</strong>
		<small>{subtitle}</small>
	</div>
	{#each tiles as t (t.label)}
		<div class="card kpi" data-s={t.s}>
			<p>{t.label}</p>
			<strong class="big num">{t.value}<span>{t.unit}</span></strong>
			{#if t.ratio !== undefined}<div class="bar"><span class="used" style="width:{Math.min(100, t.ratio * 100)}%"></span></div>{/if}
		</div>
	{/each}
</div>

{#if rep && !rep.setup_needed && (rep.alerts.length || rep.errors.length)}
	<ul class="alerts banner is-high">
		{#each rep.alerts as a (a)}<li>{a}</li>{/each}
		{#each rep.errors as e (e)}<li>{e}</li>{/each}
	</ul>
{/if}
{#if !rep && data.run?.error}<p class="banner is-over">Error terakhir: {data.run.error}</p>{/if}

{#if rep}
	<div class="grid">
		{#each rep.sections as sec (sec.id)}
			{@const tally = sectionCounts(sec)}
			{@const bad = (tally.over ?? 0) + (tally.high ?? 0) + (tally.warn ?? 0)}
			<section class="card panel" class:wide={sec.id === 'idle'}>
				<header>
					<h2>{sec.title}</h2>
					{#if bad}<span class="chip" data-s={tally.over ? 'over' : tally.high ? 'high' : 'warn'}>{bad} perlu dicek</span>{/if}
				</header>
				<ul class="rows">
				{#each sec.rows as row, ri (ri)}
					{@const k = kind(row)}
					<li class="row" data-s={row.status}>
						<span class="label">
							{row.cells[0]?.replace(/^·\s*/, '')}
							{#if flagged(row.status)}<em>{STATUS_LABEL[row.status]}</em>{/if}
						</span>
						{#if k === 'meter'}
							<div class="bar" title={num(row.values?.projected) !== null ? `Proyeksi akhir bulan ${row.cells[2]}` : undefined}>
								{#if num(row.values?.projected) !== null}<span class="proj" style="width:{ratio(row, 'projected') * 100}%"></span>{/if}
								<span class="used" style="width:{ratio(row) * 100}%"></span>
							</div>
							<span class="val num"><b>{row.cells[1]}</b> / {row.cells[row.cells.length - 1]}</span>
						{:else if k === 'amount'}
							<span class="val num last"><b>{row.cells[1]}</b> {rep.currency}</span>
						{:else}
							<span class="pairs">
								{#each row.cells.slice(1) as cell, ci (ci)}
									{#if cell}<span>{sec.columns[ci + 1]} <b class="num">{cell}</b></span>{/if}
								{/each}
							</span>
						{/if}
					</li>
				{/each}
			</ul>
				{#if sec.note}
					<details><summary>Penjelasan</summary><p>{sec.note}</p></details>
				{/if}
			</section>
		{/each}
	</div>
{/if}

<dl class="sched">
	<div><dt>Laporan berikutnya</dt><dd>{data.next ? fmtWhen(data.next, data.timezone) : '—'}</dd></div>
	<div><dt>Jadwal</dt><dd>{data.schedule} ({data.timezone})</dd></div>
	<div><dt>Dikirim ke</dt><dd>{data.channels.length ? data.channels.join(', ') : 'Belum ada'}</dd></div>
	<div><dt>Durasi terakhir</dt><dd>{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} detik` : '—'}</dd></div>
</dl>

<style>
	.head { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 20px; }
	.head p { font-size: 13px; color: var(--muted); margin-top: 4px; }
	.kpis { display: grid; grid-template-columns: 1.5fr repeat(3, 1fr); gap: 14px; margin-bottom: 14px; }
	.kpi { --c: var(--accent); display: flex; flex-direction: column; gap: 6px; padding: 18px; }
	.kpi[data-s='warn'], .kpi[data-s='high'], .row[data-s='warn'], .row[data-s='high'] { --c: var(--oxide); }
	.kpi[data-s='over'], .kpi[data-s='error'], .row[data-s='over'], .row[data-s='error'] { --c: var(--over); }
	.kpi p, .kpi small { font-size: 13px; color: var(--muted); }
	.kpi strong { font: 700 20px/1.25 var(--display); }
	.kpi .big { font-size: 34px; }
	.big span { font-size: 14px; color: var(--muted); margin-left: 5px; }
	.kpi .bar { margin-top: auto; }
	.kpi:first-child { border-left: 3px solid var(--c); }
	.alerts { display: block; padding-left: 32px; }
	.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
	.panel { display: flex; flex-direction: column; padding: 16px 18px; }
	.panel.wide { grid-column: 1 / -1; }
	.panel header { display: flex; justify-content: space-between; align-items: center; min-height: 26px; margin-bottom: 8px; }
	.rows { list-style: none; margin: 0 0 12px; padding: 0; }
	.row { --c: var(--accent); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; padding: 9px 0; font-size: 14px; }
	.label { color: var(--ink-2); }
	.label em { margin-left: 8px; font-style: normal; font-size: 12px; color: var(--c); }
	.val { color: var(--muted); font-size: 13px; }
	.val b { color: var(--ink); font-size: 15px; }
	.row > .bar { grid-column: 1 / -1; grid-row: 2; }
	.pairs { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px 24px; font-size: 13px; color: var(--muted); }
	.pairs b { color: var(--ink); }
	.bar { position: relative; height: 6px; border-radius: 9px; background: var(--sunk); overflow: hidden; }
	.bar span { position: absolute; inset: 0 auto 0 0; background: var(--c); border-radius: 9px; transform-origin: left; animation: grow 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
	.bar .proj { opacity: 0.3; }
	details { margin-top: auto; font-size: 13px; color: var(--muted); }
	summary { cursor: pointer; width: fit-content; }
	details p { margin-top: 8px; white-space: pre-line; }
	.sched { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 14px; margin: 18px 0 0; font-size: 13.5px; }
	dt { color: var(--muted); }
	dd { margin: 2px 0 0; }
	@keyframes grow { from { transform: scaleX(0); } }
	@media (max-width: 1100px) { .grid { grid-template-columns: 1fr 1fr; } .kpis { grid-template-columns: 1fr 1fr; } }
	@media (max-width: 640px) { .grid { grid-template-columns: 1fr; } .head form { display: none; } .kpi:first-child { grid-column: 1 / -1; } .kpi .big { font-size: 26px; } }
</style>
