<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const links = [
		{ href: '/', label: 'Laporan' },
		{ href: '/history', label: 'Riwayat' },
		{ href: '/settings', label: 'Pengaturan' }
	];
</script>

<a class="skip" href="#konten">Lewati ke isi</a>

<div class="shell">
	<header class="bar">
		<div class="wrap bar-in">
			<a class="brand" href="/">
				<span class="dot" aria-hidden="true"></span>
				<span>OCI Free Tier</span>
			</a>
			<nav aria-label="Utama">
				{#each links as l (l.href)}
					<a href={l.href} class="tab" aria-current={page.url.pathname === l.href ? 'page' : undefined}>
						{l.label}
					</a>
				{/each}
			</nav>
			<form method="POST" action="/logout" class="who">
				<span class="muted small">{data.user}</span>
				<button class="btn btn-ghost small" type="submit">Keluar</button>
			</form>
		</div>
	</header>

	<main class="wrap main" id="konten" tabindex="-1">
		{@render children()}
	</main>
</div>

<style>
	.skip {
		position: absolute;
		left: 12px;
		top: -60px;
		z-index: 40;
		padding: 9px 14px;
		border-radius: 8px;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--ink);
		font-size: 13.5px;
		text-decoration: none;
		transition: top 120ms ease;
	}
	.skip:focus-visible {
		top: 12px;
	}
	.shell {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.bar {
		position: sticky;
		top: 0;
		z-index: 20;
		background: color-mix(in oklab, var(--bg) 88%, transparent);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--line);
	}
	.bar-in {
		display: flex;
		align-items: center;
		gap: 22px;
		min-height: 54px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		font-weight: 650;
		letter-spacing: 0.085em;
		text-transform: uppercase;
		text-decoration: none;
		color: var(--ink);
		flex: none;
		padding: 10px 4px 10px 0;
		margin: -10px 0;
	}
	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--accent);
	}
	nav {
		display: flex;
		gap: 2px;
		flex: 1;
		overflow-x: auto;
		scrollbar-width: none;
	}
	nav::-webkit-scrollbar {
		display: none;
	}
	.tab {
		padding: 7px 11px;
		border-radius: 7px;
		font-size: 14px;
		font-weight: 500;
		color: var(--muted);
		text-decoration: none;
		white-space: nowrap;
		transition:
			color 120ms ease,
			background-color 120ms ease;
	}
	.tab:hover {
		color: var(--ink);
		background: var(--sunk);
	}
	.tab[aria-current="page"] {
		color: var(--ink);
		background: var(--sunk);
	}
	.who {
		display: flex;
		align-items: center;
		gap: 6px;
		flex: none;
	}
	.main {
		flex: 1;
		padding-top: 26px;
		padding-bottom: 72px;
	}
	@media (max-width: 560px) {
		.bar-in {
			gap: 10px;
			min-height: 50px;
		}
		.who span {
			display: none;
		}
		.main {
			padding-top: 20px;
		}
	}
</style>
