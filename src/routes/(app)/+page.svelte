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

<section class="hero">
	<h1>{title}</h1>
	<p class="sub">{subtitle}</p>
	<div class="meta">
		<form method="POST" action="?/refresh" use:enhance={refresh}>
			<button class="btn btn-primary" type="submit" disabled={working}>{working ? 'Mengambil…' : 'Perbarui'}</button>
		</form>
		{#if rep}
			<span title={fmtWhen(rep.generated_at)}>{rep.region || 'Region ?'}, {rep.account === 'payg' ? 'Pay As You Go' : rep.account === 'free' ? 'Free Tier' : 'akun ?'}. Diambil {fmtRelative(rep.generated_at)}.</span>
		{/if}
	</div>

	{#if tiles.length}
		<div class="term">
			<div class="term-bar" aria-hidden="true"><i></i><i></i><i></i><span>~/oci-free-tier</span></div>
			{#key rep?.generated_at}
				<div class="term-body">
					<p style="--d:0" aria-hidden="true"><b>$</b> oci-report --ringkas</p>
					{#each tiles as t, n (t.label)}
						<p class="line" style="--d:{n + 1}" data-s={t.s}>
							<span>{t.label}</span>
							<span class="gauge" aria-hidden="true">{#if t.ratio !== undefined}{'█'.repeat(Math.round(Math.min(1, t.ratio) * 16))}<s>{'░'.repeat(16 - Math.round(Math.min(1, t.ratio) * 16))}</s>{/if}</span>
							<strong>{t.value} {t.unit ?? ''}</strong>
						</p>
					{/each}
					<p style="--d:{tiles.length + 1}" aria-hidden="true"><b>$</b> <u></u></p>
				</div>
			{/key}
		</div>
	{/if}

	{#if rep && !rep.setup_needed && (rep.alerts.length || rep.errors.length)}
		<ul class="alerts">
			{#each rep.alerts as a (a)}<li>{a}</li>{/each}
			{#each rep.errors as e (e)}<li>{e}</li>{/each}
		</ul>
	{/if}
	{#if !rep && data.run?.error}<p class="alerts">Error terakhir: {data.run.error}</p>{/if}
</section>

{#if rep}
	{#each rep.sections as sec (sec.id)}
		{@const tally = sectionCounts(sec)}
		{@const bad = (tally.over ?? 0) + (tally.high ?? 0) + (tally.warn ?? 0)}
		<section class="sec">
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
				<details open={bad > 0}><summary>Penjelasan</summary><p>{sec.note}</p></details>
			{/if}
		</section>
	{/each}
{/if}

<dl class="sched">
	<div><dt>Laporan berikutnya</dt><dd>{data.next ? fmtWhen(data.next, data.timezone) : '—'}</dd></div>
	<div><dt>Jadwal</dt><dd>{data.schedule} ({data.timezone})</dd></div>
	<div><dt>Dikirim ke</dt><dd>{data.channels.length ? data.channels.join(', ') : 'Belum ada'}</dd></div>
	<div><dt>Durasi terakhir</dt><dd>{data.run?.duration_ms ? `${(data.run.duration_ms / 1000).toFixed(1)} detik` : '—'}</dd></div>
</dl>

<style>
	.hero { padding: 24px 0 40px; }
	h1 { font-size: clamp(32px, 6vw, 56px); font-weight: 800; letter-spacing: -0.035em; line-height: 1.05; }
	.sub { margin-top: 14px; font-size: 17px; color: var(--ink-2); }
	.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin: 22px 0 28px; font-size: 13px; color: var(--muted); }
	.term { border: 1px solid #262d36; border-radius: 12px; overflow: hidden; background: #0a0d11; color: #dfe5ec; font: 13.5px/2.1 var(--mono); box-shadow: 0 30px 60px -36px #000; }
	.term-bar { display: flex; align-items: center; gap: 7px; padding: 4px 14px; background: #141a21; color: #9aa3af; font-size: 12px; }
	.term-bar i { width: 10px; height: 10px; border-radius: 50%; background: #3a434f; }
	.term-bar span { margin-left: 8px; }
	.term-body { padding: 14px 18px; }
	.term p { animation: type 0.5s steps(30) calc(var(--d) * 0.35s) both; }
	.term b, .gauge { color: #3cbfb2; }
	.gauge s { text-decoration: none; color: #2d3540; }
	.line { display: grid; grid-template-columns: minmax(0, 1fr) auto 11ch; gap: 16px; }
	.line strong { text-align: right; font-weight: 600; white-space: nowrap; }
	.line[data-s='warn'] :is(.gauge, strong), .line[data-s='high'] :is(.gauge, strong) { color: #e88a5c; }
	.line[data-s='over'] :is(.gauge, strong), .line[data-s='error'] :is(.gauge, strong) { color: #f97066; }
	.term u { display: inline-block; width: 8px; height: 15px; vertical-align: -2px; background: #3cbfb2; animation: caret 1.05s step-end infinite; }
	.alerts { margin: 18px 0 0; padding: 0; list-style: none; color: var(--high); font-size: 14px; }

	.sec { padding: 26px 0 18px; border-top: 1px solid var(--line); }
	.sec header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
	.sec h2 { font-size: 22px; }
	.rows { list-style: none; margin: 0; padding: 0; }
	.row { --c: var(--accent); display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 15ch; align-items: center; gap: 6px 20px; min-height: 40px; font-size: 14.5px; }
	.row[data-s='warn'], .row[data-s='high'] { --c: var(--oxide); }
	.row[data-s='over'], .row[data-s='error'] { --c: var(--over); }
	.label { color: var(--ink-2); }
	.label em { margin-left: 8px; font-style: normal; font-size: 12px; color: var(--c); }
	.val { grid-column: 3; text-align: right; color: var(--muted); font-size: 13.5px; }
	.val b { color: var(--ink); font-size: 15px; }
	.pairs { grid-column: 2 / -1; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 16px; font-size: 13px; color: var(--muted); }
	.pairs b { color: var(--ink); }
	.bar { position: relative; height: 6px; border-radius: 9px; background: var(--sunk); overflow: hidden; }
	.bar span { position: absolute; inset: 0 auto 0 0; background: var(--c); border-radius: 9px; transform-origin: left; animation: grow 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
	.bar .proj { opacity: 0.3; }
	details { margin-top: 8px; font-size: 13px; color: var(--muted); }
	summary { cursor: pointer; width: fit-content; }
	details p { margin-top: 8px; max-width: 68ch; white-space: pre-line; }
	.sched { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin: 0; padding-top: 24px; border-top: 1px solid var(--line); font-size: 13.5px; }
	dt { color: var(--muted); }
	dd { margin: 2px 0 0; }

	@keyframes type { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
	@keyframes caret { 50% { opacity: 0; } }
	@keyframes grow { from { transform: scaleX(0); } }
	@media (max-width: 640px) {
		.row { grid-template-columns: minmax(0, 1fr) auto; padding: 8px 0; }
		.val { grid-column: 2; grid-row: 1; }
		.val.last { grid-column: 2; }
		.bar { grid-column: 1 / -1; grid-row: 2; }
		.pairs { grid-column: 1 / -1; justify-content: flex-start; }
		.line { grid-template-columns: minmax(0, 1fr) auto; }
		.gauge { display: none; }
	}
</style>
