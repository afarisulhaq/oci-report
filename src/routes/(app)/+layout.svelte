<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import type { LayoutData } from './$types';
	import { toggleTheme } from '$lib/theme.svelte';

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const links = [
		{ href: '/', label: 'Laporan', icon: 'report' },
		{ href: '/history', label: 'Riwayat', icon: 'history' },
		{ href: '/settings', label: 'Pengaturan', icon: 'settings' }
	] as const;

	let refreshing = $state(false);
	let onReport = $derived(page.url.pathname === '/');
	let working = $derived(refreshing || Boolean((page.data as { running?: boolean }).running));

	const refresh = () => {
		refreshing = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			refreshing = false;
		};
	};

	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

{#snippet icon(name: string)}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if name === 'report'}
			<rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M8 15v-3" /><path d="M12 15V9" /><path d="M16 15v-5" />
		{:else if name === 'history'}
			<circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v4.5l3 2" />
		{:else if name === 'settings'}
			<path d="M4 7h9" /><path d="M17 7h3" /><circle cx="15" cy="7" r="2" /><path d="M4 17h3" /><path d="M11 17h9" /><circle cx="9" cy="17" r="2" />
		{:else if name === 'logout'}
			<path d="M14.5 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3.5" /><path d="M9.5 16l-4-4 4-4" /><path d="M5.5 12h10" />
		{:else if name === 'sun'}
			<circle cx="12" cy="12" r="4" /><path d="M12 3v2" /><path d="M12 19v2" /><path d="m5.6 5.6 1.4 1.4" /><path d="m17 17 1.4 1.4" /><path d="M3 12h2" /><path d="M19 12h2" /><path d="m5.6 18.4 1.4-1.4" /><path d="m17 7 1.4-1.4" />
		{:else if name === 'moon'}
			<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
		{/if}
	</svg>
{/snippet}

<a class="skip" href="#konten">Lewati ke isi utama</a>

<div class="shell">
	<header class="top wrap">
		<a class="brand" href="/">
			<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
				<rect width="32" height="32" rx="10" fill="var(--btn)" />
				<g fill="none" stroke-width="3.4" stroke-linecap="round" transform="rotate(-90 16 16)">
					<circle cx="16" cy="16" r="10" stroke="var(--blue)" stroke-dasharray="44 63" />
					<circle cx="16" cy="16" r="5" stroke="var(--pink)" stroke-dasharray="20 32" />
				</g>
			</svg>
			<strong>OCI Free Tier</strong>
		</a>

		<nav aria-label="Utama" class="tabs">
			{#each links as l (l.href)}
				<a href={l.href} class="tab" aria-current={isActive(l.href) ? 'page' : undefined}>
					{@render icon(l.icon)}
					<span>{l.label}</span>
				</a>
			{/each}
		</nav>

		<div class="actions">
			<button class="icon-btn" type="button" onclick={toggleTheme} title="Ganti tema">
				<span class="theme-show-light">
					{@render icon('sun')}
					<span class="sr-only">Beralih ke mode terang</span>
				</span>
				<span class="theme-show-dark">
					{@render icon('moon')}
					<span class="sr-only">Beralih ke mode gelap</span>
				</span>
			</button>
			<form method="POST" action="/logout">
				<button class="icon-btn" type="submit" title="Keluar ({data.user})" aria-label="Keluar">
					{@render icon('logout')}
				</button>
			</form>
			{#if onReport}
				<form method="POST" action="/?/refresh" use:enhance={refresh}>
					<button class="btn btn-primary refresh" type="submit" disabled={working} aria-label={working ? 'Sedang mengambil data' : 'Perbarui laporan'}>
						<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
						</svg>
						<span class="refresh-label">{working ? 'Mengambil' : 'Perbarui'}</span>
					</button>
				</form>
			{/if}
		</div>
	</header>

	<main class="main" id="konten" tabindex="-1">
		<div class="wrap">
			{@render children()}
		</div>
	</main>
</div>

<style>
	.skip {
		position: absolute;
		left: 12px;
		top: -64px;
		z-index: 60;
		padding: 10px 18px;
		border-radius: 999px;
		background: var(--btn);
		color: var(--btn-ink);
		font-size: 14px;
		font-weight: 700;
		text-decoration: none;
		transition: top 120ms ease;
	}
	.skip:focus-visible {
		top: 12px;
	}
	.shell {
		min-height: 100dvh;
	}
	.top {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 16px;
		padding-top: calc(20px + env(safe-area-inset-top, 0px));
	}
	.brand {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: 11px;
		min-height: 44px;
		color: var(--ink);
		text-decoration: none;
	}
	.brand strong {
		font-size: 17px;
		font-weight: 800;
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	.mark {
		width: 32px;
		height: 32px;
		flex: none;
	}
	.actions {
		display: flex;
		align-items: center;
		justify-self: end;
		gap: 4px;
	}
	.refresh {
		margin-left: 8px;
	}

	.tabs {
		display: flex;
		padding: 4px;
		border-radius: 999px;
		background: var(--sunk);
	}
	.tab {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 44px;
		padding: 0 20px;
		border-radius: 999px;
		color: var(--muted);
		font-size: 15px;
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color 160ms ease,
			color 160ms ease;
	}
	.tab :global(svg) {
		display: none;
		width: 20px;
		height: 20px;
		flex: none;
	}
	.tab:hover {
		color: var(--ink);
	}
	.tab:focus-visible {
		border-radius: 999px;
	}
	.tab[aria-current="page"] {
		background: var(--selected);
		color: var(--ink);
		box-shadow: 0 1px 3px var(--shadow-far);
	}
	.main {
		padding: 38px 0 48px;
		outline: none;
	}

	/* Phones: the tabs float at the thumb, the rest stays on top */
	@media (max-width: 820px) {
		.top {
			grid-template-columns: minmax(0, 1fr) auto;
			padding-top: calc(14px + env(safe-area-inset-top, 0px));
		}
		.tabs {
			position: fixed;
			left: 16px;
			right: 16px;
			bottom: calc(12px + env(safe-area-inset-bottom, 0px));
			z-index: 40;
			max-width: 420px;
			margin: 0 auto;
			border: 1px solid var(--line);
			box-shadow: 0 10px 30px rgb(0 0 0 / 0.18);
		}
		.tab {
			flex: 1;
			flex-direction: column;
			gap: 2px;
			min-height: 52px;
			padding: 0 4px;
			font-size: 12px;
			-webkit-user-select: none;
			user-select: none;
		}
		.tab :global(svg) {
			display: block;
		}
		.main {
			padding: 26px 0 calc(var(--nav-h) + 40px + env(safe-area-inset-bottom, 0px));
		}
	}
	@media (max-width: 520px) {
		.refresh {
			width: 44px;
			margin-left: 4px;
			padding: 0;
		}
		.refresh-label {
			display: none;
		}
	}
	@media (forced-colors: active) {
		.tab[aria-current="page"] {
			outline: 2px solid Highlight;
		}
	}
</style>
