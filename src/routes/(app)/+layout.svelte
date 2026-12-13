<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import type { LayoutData } from './$types';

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
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if name === 'report'}
			<path d="M4 19V5" /><path d="M4 19h16" /><rect x="7.5" y="11" width="3" height="5" rx="1" /><rect x="13" y="7" width="3" height="9" rx="1" />
		{:else if name === 'history'}
			<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3.5 4v4h4" /><path d="M12 8v4.5l3 1.8" />
		{:else if name === 'settings'}
			<path d="M4 7h10" /><path d="M18 7h2" /><circle cx="16" cy="7" r="2" /><path d="M4 17h2" /><path d="M10 17h10" /><circle cx="8" cy="17" r="2" />
		{:else if name === 'logout'}
			<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" />
		{/if}
	</svg>
{/snippet}

{#snippet mark()}
	<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
		<rect width="32" height="32" rx="9" fill="var(--accent)" />
		<circle cx="16" cy="16" r="7" fill="none" stroke="var(--accent-ink)" stroke-width="2.6" stroke-dasharray="33 44" stroke-linecap="round" transform="rotate(-210 16 16)" />
		<circle cx="16" cy="16" r="2.2" fill="var(--accent-ink)" />
	</svg>
{/snippet}

<a class="skip" href="#konten">Lewati ke isi</a>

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
		<form method="POST" action="/logout" class="rail-user">
			<span class="avatar" aria-hidden="true">{data.user.slice(0, 1).toUpperCase()}</span>
			<span class="user-name">{data.user}</span>
			<button class="icon-btn" type="submit" title="Keluar" aria-label="Keluar">{@render icon('logout')}</button>
		</form>
	</aside>

	<!-- Phone: top app bar -->
	<header class="topbar">
		<a class="brand" href="/">
			{@render mark()}
			<strong>OCI Free Tier</strong>
		</a>
		<div class="top-actions">
			{#if onReport}
				<form method="POST" action="/?/refresh" use:enhance={refresh}>
					<button class="icon-btn top-refresh" type="submit" disabled={working} title="Perbarui laporan" aria-label={working ? 'Mengambil data' : 'Perbarui laporan'}>
						<svg class:spin={working} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
						</svg>
					</button>
				</form>
			{/if}
			<form method="POST" action="/logout">
				<button class="icon-btn" type="submit" title="Keluar" aria-label="Keluar">{@render icon('logout')}</button>
			</form>
		</div>
	</header>

	<main class="main" id="konten" tabindex="-1">
		<div class="wrap">
			{@render children()}
		</div>
	</main>

	<!-- Phone: Android-style bottom navigation -->
	<nav class="bottom" aria-label="Utama">
		{#each links as l (l.href)}
			<a href={l.href} class="bottom-link" aria-current={isActive(l.href) ? 'page' : undefined}>
				<span class="pill">{@render icon(l.icon)}</span>
				<span class="bottom-label">{l.label}</span>
			</a>
		{/each}
	</nav>
</div>

<style>
	.skip {
		position: absolute;
		left: 12px;
		top: -60px;
		z-index: 60;
		padding: 9px 14px;
		border-radius: 10px;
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
		display: grid;
		grid-template-columns: 248px minmax(0, 1fr);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 11px;
		text-decoration: none;
		color: var(--ink);
	}
	.brand :global(.mark) {
		width: 34px;
		height: 34px;
		flex: none;
	}
	.brand-text {
		display: grid;
		line-height: 1.2;
	}
	.brand-text strong {
		font-size: 15px;
		font-weight: 650;
		letter-spacing: -0.01em;
	}
	.brand-text span {
		font-size: 12.5px;
		color: var(--muted);
	}

	/* ---------------- rail */
	.rail {
		position: sticky;
		top: 0;
		height: 100dvh;
		display: flex;
		flex-direction: column;
		gap: 28px;
		padding: 22px 14px 16px;
		background: var(--surface);
		border-right: 1px solid var(--line);
	}
	.rail .brand {
		padding: 0 8px;
	}
	.rail-nav {
		display: grid;
		gap: 4px;
	}
	.rail-link {
		display: flex;
		align-items: center;
		gap: 13px;
		min-height: 46px;
		padding: 0 16px;
		border-radius: 999px;
		color: var(--ink-2);
		font-size: 14.5px;
		font-weight: 550;
		text-decoration: none;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}
	.rail-link svg {
		width: 21px;
		height: 21px;
		flex: none;
	}
	.rail-link:hover {
		background: var(--sunk);
		color: var(--ink);
	}
	.rail-link[aria-current="page"] {
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 650;
	}
	.rail-user {
		margin-top: auto;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 4px 8px 10px;
		border-radius: 14px;
		background: var(--sunk);
	}
	.avatar {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 700;
		font-size: 14px;
		flex: none;
	}
	.user-name {
		flex: 1;
		min-width: 0;
		font-size: 14px;
		font-weight: 550;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.main {
		padding: 36px 0 72px;
		min-width: 0;
		outline: none;
	}

	.topbar,
	.bottom {
		display: none;
	}

	/* ---------------- phone */
	@media (max-width: 760px) {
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
			gap: 12px;
			min-height: 60px;
			padding: env(safe-area-inset-top, 0px) 8px 0 18px;
			background: var(--bg);
			border-bottom: 1px solid transparent;
		}
		.top-actions {
			display: flex;
			align-items: center;
			gap: 2px;
		}
		.top-refresh {
			color: var(--accent);
		}
		.top-refresh:disabled {
			cursor: progress;
			opacity: 1;
		}
		.topbar .brand :global(.mark) {
			width: 30px;
			height: 30px;
		}
		.topbar strong {
			font-size: 16px;
			font-weight: 650;
			letter-spacing: -0.01em;
		}

		.main {
			padding: 4px 0 calc(var(--nav-h) + 24px + env(safe-area-inset-bottom, 0px));
		}
		.main :global(.wrap) {
			padding: 0 16px;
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
			box-shadow: 0 -8px 24px -16px rgb(0 0 0 / 0.35);
		}
		.bottom-link {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 4px;
			color: var(--muted);
			text-decoration: none;
			-webkit-user-select: none;
			user-select: none;
		}
		.pill {
			display: grid;
			place-items: center;
			width: 60px;
			height: 32px;
			border-radius: 999px;
			transition:
				background-color 200ms ease,
				width 200ms cubic-bezier(0.2, 0.8, 0.3, 1);
		}
		.pill :global(svg) {
			width: 22px;
			height: 22px;
		}
		.bottom-link:active .pill {
			background: var(--sunk);
		}
		.bottom-label {
			font-size: 12px;
			font-weight: 550;
		}
		.bottom-link[aria-current="page"] {
			color: var(--ink);
		}
		.bottom-link[aria-current="page"] .pill {
			background: var(--accent-soft);
			color: var(--accent);
		}
		.bottom-link[aria-current="page"] .bottom-label {
			font-weight: 700;
		}
		.bottom-link:focus-visible {
			outline: none;
		}
		.bottom-link:focus-visible .pill {
			outline: 2px solid var(--focus);
			outline-offset: 2px;
		}
	}

	/* desktop: top header instead of side rail */
	@media (min-width: 761px) {
		.shell { display: block; }
		.rail { flex-direction: row; align-items: center; gap: 24px; height: auto; z-index: 30; padding: 10px max(20px, calc((100% - 780px) / 2)); border-right: 0; border-bottom: 1px solid var(--line); background: color-mix(in oklab, var(--bg) 85%, transparent); backdrop-filter: blur(12px); }
		.rail-nav { display: flex; margin-left: auto; }
		.rail-link { min-height: 38px; padding: 0 14px; border-radius: 8px; }
		.rail-link svg, .user-name, .avatar, .brand-text span { display: none; }
		.rail-user { margin: 0; padding: 0; background: none; }
	}
</style>
