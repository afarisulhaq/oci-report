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

{#snippet mark()}
	<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
		<rect width="32" height="32" rx="8" fill="var(--accent)" />
		<circle cx="16" cy="16" r="7" fill="none" stroke="var(--accent-ink)" stroke-width="2.6" stroke-dasharray="33 44" stroke-linecap="round" transform="rotate(-210 16 16)" />
		<circle cx="16" cy="16" r="2.2" fill="var(--accent-ink)" />
	</svg>
{/snippet}

<a class="skip" href="#konten">Lewati ke isi utama</a>

<div class="shell">
	<!-- Desktop / tablet: side rail -->
	<aside class="rail">
		<a class="brand" href="/">
			{@render mark()}
			<span class="brand-text">
				<strong>OCI Free Tier</strong>
				<span>Pemantau kuota</span>
			</span>
		</a>

		<nav aria-label="Utama" class="rail-nav">
			{#each links as l (l.href)}
				<a href={l.href} class="rail-link" aria-current={isActive(l.href) ? 'page' : undefined}>
					{@render icon(l.icon)}
					<span>{l.label}</span>
				</a>
			{/each}
		</nav>

		<div class="rail-foot">
			<button class="theme-btn" type="button" onclick={toggleTheme}>
				<span class="theme-show-light">
					{@render icon('sun')}
					<span>Mode terang</span>
				</span>
				<span class="theme-show-dark">
					{@render icon('moon')}
					<span>Mode gelap</span>
				</span>
			</button>

			<form method="POST" action="/logout" class="rail-user">
				<span class="avatar" aria-hidden="true">{data.user.slice(0, 1).toUpperCase()}</span>
				<span class="user-meta">
					<span class="user-name">{data.user}</span>
					<span class="user-role">Admin lokal</span>
				</span>
				<button class="icon-btn logout-btn" type="submit" title="Keluar" aria-label="Keluar">
					{@render icon('logout')}
				</button>
			</form>
		</div>
	</aside>

	<!-- Mobile: compact sticky top bar -->
	<header class="topbar">
		<a class="brand" href="/">
			{@render mark()}
			<strong>OCI Free Tier</strong>
		</a>
		<div class="top-actions">
			{#if onReport}
				<form method="POST" action="/?/refresh" use:enhance={refresh}>
					<button
						class="icon-btn top-refresh"
						type="submit"
						disabled={working}
						title="Perbarui laporan"
						aria-label={working ? 'Sedang mengambil data' : 'Perbarui laporan'}
					>
						<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
						</svg>
					</button>
				</form>
			{/if}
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
				<button class="icon-btn" type="submit" title="Keluar" aria-label="Keluar">
					{@render icon('logout')}
				</button>
			</form>
		</div>
	</header>

	<main class="main" id="konten" tabindex="-1">
		<div class="wrap">
			{@render children()}
		</div>
	</main>

	<!-- Mobile: fixed bottom navigation -->
	<nav class="bottom" aria-label="Utama">
		{#each links as l (l.href)}
			<a href={l.href} class="bottom-link" aria-current={isActive(l.href) ? 'page' : undefined}>
				<span class="bottom-icon">{@render icon(l.icon)}</span>
				<span class="bottom-label">{l.label}</span>
			</a>
		{/each}
	</nav>
</div>

<style>
	.skip {
		position: absolute;
		left: 12px;
		top: -64px;
		z-index: 60;
		padding: 10px 16px;
		border-radius: var(--r-md);
		background: var(--surface);
		border: 1px solid var(--input-border);
		color: var(--ink);
		font-size: 13.5px;
		font-weight: 600;
		text-decoration: none;
		transition: top 120ms ease;
	}
	.skip:focus-visible {
		top: 12px;
	}

	.shell {
		min-height: 100dvh;
		display: grid;
		grid-template-columns: 236px minmax(0, 1fr);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 11px;
		text-decoration: none;
		color: var(--ink);
		min-height: 44px;
	}
	.brand :global(.mark) {
		width: 32px;
		height: 32px;
		flex: none;
	}
	.brand-text {
		display: grid;
		line-height: 1.2;
	}
	.brand-text strong {
		font-family: var(--display);
		font-size: 15.5px;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.brand-text span {
		font-size: 12px;
		color: var(--muted);
	}

	/* ---------------- desktop side rail */
	.rail {
		position: sticky;
		top: 0;
		height: 100dvh;
		display: flex;
		flex-direction: column;
		gap: 24px;
		padding: 20px 14px 16px;
		background: var(--surface);
		border-right: 1px solid var(--line);
	}
	.rail .brand {
		padding: 0 6px;
	}
	.rail-nav {
		display: grid;
		gap: 4px;
	}
	.rail-link {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		padding: 0 12px;
		border-radius: var(--r-md);
		color: var(--ink-2);
		font-size: 14.5px;
		font-weight: 500;
		text-decoration: none;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}
	.rail-link :global(svg) {
		width: 19px;
		height: 19px;
		flex: none;
		opacity: 0.82;
	}
	.rail-link:hover {
		background: var(--sunk);
		color: var(--ink);
	}
	.rail-link[aria-current="page"] {
		background: var(--accent-soft);
		color: var(--accent-soft-ink);
		font-weight: 600;
	}
	.rail-link[aria-current="page"] :global(svg) {
		opacity: 1;
	}

	.rail-foot {
		margin-top: auto;
		display: grid;
		gap: 10px;
		padding-top: 14px;
		border-top: 1px solid var(--line-2);
	}

	.theme-btn {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: var(--r-md);
		background: var(--surface-2);
		color: var(--ink-2);
		font: inherit;
		font-size: 13.5px;
		font-weight: 550;
		cursor: pointer;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease;
	}
	.theme-btn:hover {
		background: var(--sunk);
		border-color: var(--input-border);
		color: var(--ink);
	}
	.theme-btn span {
		align-items: center;
		gap: 10px;
	}
	.theme-btn :global(svg) {
		width: 17px;
		height: 17px;
		flex: none;
	}

	.rail-user {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 4px 6px 8px;
		border-radius: var(--r-md);
		background: var(--surface-2);
		border: 1px solid var(--line-2);
	}
	.avatar {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: var(--r-sm);
		background: var(--accent-soft);
		color: var(--accent-soft-ink);
		font-family: var(--display);
		font-weight: 700;
		font-size: 14px;
		flex: none;
	}
	.user-meta {
		flex: 1;
		min-width: 0;
		display: grid;
		line-height: 1.2;
	}
	.user-name {
		font-size: 13.5px;
		font-weight: 600;
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.user-role {
		font-size: 11.5px;
		color: var(--muted);
	}
	.logout-btn {
		width: 38px;
		height: 38px;
	}

	.main {
		padding: clamp(24px, 3vw, 38px) 0 64px;
		min-width: 0;
		outline: none;
	}

	.topbar,
	.bottom {
		display: none;
	}

	/* ---------------- mobile & narrow tablets */
	@media (max-width: 820px) {
		.shell {
			display: block;
		}
		.rail {
			display: none;
		}

		.topbar {
			position: sticky;
			top: 0;
			z-index: 30;
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 8px;
			min-height: 58px;
			padding: env(safe-area-inset-top, 0px) 8px 0 16px;
			background: var(--surface);
			border-bottom: 1px solid var(--line);
		}
		.top-actions {
			display: flex;
			align-items: center;
			gap: 4px;
		}
		.top-refresh {
			color: var(--accent);
		}
		.top-refresh:disabled {
			cursor: progress;
			opacity: 1;
		}
		.topbar .brand :global(.mark) {
			width: 28px;
			height: 28px;
		}
		.topbar strong {
			font-family: var(--display);
			font-size: 16px;
			font-weight: 700;
			letter-spacing: -0.02em;
		}

		.main {
			padding: 18px 0 calc(var(--nav-h) + 28px + env(safe-area-inset-bottom, 0px));
		}

		.bottom {
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			z-index: 40;
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			height: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px));
			padding: 0 8px env(safe-area-inset-bottom, 0px);
			background: var(--surface);
			border-top: 1px solid var(--line);
			box-shadow: 0 -6px 20px -14px rgb(0 0 0 / 0.25);
		}
		.bottom-link {
			position: relative;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 4px;
			min-height: 48px;
			color: var(--muted);
			text-decoration: none;
			-webkit-user-select: none;
			user-select: none;
		}
		.bottom-icon {
			display: grid;
			place-items: center;
			width: 48px;
			height: 28px;
			border-radius: var(--r-sm);
			transition: background-color 160ms ease, color 160ms ease;
		}
		.bottom-icon :global(svg) {
			width: 20px;
			height: 20px;
		}
		.bottom-label {
			font-size: 11.5px;
			font-weight: 550;
		}
		.bottom-link[aria-current="page"] {
			color: var(--accent-soft-ink);
		}
		.bottom-link[aria-current="page"]::before {
			content: "";
			position: absolute;
			top: 0;
			left: 24%;
			right: 24%;
			height: 2px;
			background: var(--accent);
			border-radius: 0 0 2px 2px;
		}
		.bottom-link[aria-current="page"] .bottom-icon {
			background: var(--accent-soft);
		}
		.bottom-link[aria-current="page"] .bottom-label {
			font-weight: 650;
		}
		.bottom-link:active .bottom-icon {
			background: var(--sunk);
		}
	}

	@media (forced-colors: active) {
		.rail-link[aria-current="page"],
		.bottom-link[aria-current="page"] {
			outline: 2px solid Highlight;
		}
	}
</style>
