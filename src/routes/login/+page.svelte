<script lang="ts">
	import { enhance } from '$app/forms';
	import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
	import type { ActionData, PageData } from './$types';
	import { passkeyMessage, postJson } from '$lib/passkey';
	import { toggleTheme } from '$lib/theme.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let busy = $state(false);
	let passkeyError = $state('');

	let asking = $state(false);

	async function passkeyLogin() {
		passkeyError = '';
		asking = true;
		try {
			const { options, challengeId } = await postJson<{ options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }>('/api/passkey/login-options');
			const response = await startAuthentication({ optionsJSON: options });
			await postJson('/api/passkey/login-verify', { challengeId, response });
			location.href = data.next;
		} catch (e) {
			passkeyError = passkeyMessage(e);
			asking = false;
		}
	}
</script>

<svelte:head>
	<title>{data.setup ? 'Buat password' : 'Masuk'} · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="login-theme">
	<button class="icon-btn" type="button" onclick={toggleTheme} title="Ganti tema">
		<span class="theme-show-light">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="4" /><path d="M12 3v2" /><path d="M12 19v2" /><path d="m5.6 5.6 1.4 1.4" /><path d="m17 17 1.4 1.4" /><path d="M3 12h2" /><path d="M19 12h2" /><path d="m5.6 18.4 1.4-1.4" /><path d="m17 7 1.4-1.4" />
			</svg>
			<span class="sr-only">Beralih ke mode terang</span>
		</span>
		<span class="theme-show-dark">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
			</svg>
			<span class="sr-only">Beralih ke mode gelap</span>
		</span>
	</button>
</div>

<main class="shell">
	<div class="panel card">
		<svg class="rings" viewBox="0 0 120 120" aria-hidden="true">
			<g fill="none" stroke-width="12" stroke-linecap="round" transform="rotate(-90 60 60)">
				<g stroke="var(--track)">
					<circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="37" /><circle cx="60" cy="60" r="22" />
				</g>
				<circle class="ring" cx="60" cy="60" r="52" pathLength="100" stroke="var(--blue)" stroke-dasharray="72 100" />
				<circle class="ring" cx="60" cy="60" r="37" pathLength="100" stroke="var(--pink)" stroke-dasharray="56 100" />
				<circle class="ring" cx="60" cy="60" r="22" pathLength="100" stroke="var(--orange)" stroke-dasharray="38 100" />
			</g>
		</svg>
		<p class="product">OCI Free Tier</p>
		<h1>{data.setup ? 'Buat password admin' : 'Masuk ke dashboard'}</h1>
		<p class="intro">
			{#if data.setup}
				Halaman ini belum memiliki password. Buat sekarang agar hanya pemilik password ini yang bisa melihat laporan dan mengubah pengaturan.
			{:else}
				Dashboard ini privat. Masuk memakai password atau passkey yang sudah terdaftar.
			{/if}
		</p>

		<form
			method="POST"
			action="?/password"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update();
					busy = false;
				};
			}}
		>
			<input type="hidden" name="next" value={data.next} />
			<div class="field">
				<label for="password">{data.setup ? 'Password baru' : 'Password'}</label>
				<input
					id="password"
					name="password"
					type="password"
					autocomplete={data.setup ? 'new-password' : 'current-password'}
					required
					minlength={data.setup ? 12 : undefined}
				/>
				{#if data.setup}
					<p class="hint">Minimal 12 karakter. Simpan di password manager.</p>
				{/if}
			</div>

			{#if form?.error}
				<div class="banner is-over" role="alert">{form.error}</div>
			{/if}
			{#if passkeyError}
				<div class="banner is-over" role="alert">{passkeyError}</div>
			{/if}

			<button class="btn btn-primary wide" type="submit" disabled={busy || asking}>
				{busy ? 'Memeriksa...' : data.setup ? 'Buat & masuk' : 'Masuk'}
			</button>
		</form>

		{#if !data.setup && data.passkeys > 0}
			<button class="btn wide passkey" type="button" onclick={passkeyLogin} disabled={busy || asking}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" /><path d="M14 13.12c0 2.38 0 6.38-1 8.88" /><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" /><path d="M2 12a10 10 0 0 1 18-6" /><path d="M2 16h.01" /><path d="M21.8 16c.2-2 .131-5.354 0-6" /><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" /><path d="M8.65 22c.21-.66.45-1.32.57-2" /><path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
				</svg>
				{asking ? 'Menunggu passkey...' : 'Masuk dengan passkey'}
			</button>
		{/if}
	</div>
	<p class="foot muted small">Semua laporan dan kredensial disimpan lokal di VM OCI Anda.</p>
</main>

<style>
	.login-theme {
		position: fixed;
		top: calc(14px + env(safe-area-inset-top, 0px));
		right: 14px;
		z-index: 20;
	}
	.shell {
		min-height: 100dvh;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 18px;
		padding: calc(28px + env(safe-area-inset-top, 0px)) 16px calc(40px + env(safe-area-inset-bottom, 0px));
	}
	.panel {
		width: 100%;
		max-width: 430px;
		padding: 38px 34px 34px;
	}
	.rings {
		display: block;
		width: 116px;
		height: 116px;
		margin: 0 auto 20px;
	}
	.product {
		margin-bottom: 4px;
		text-align: center;
		font-size: 15px;
		font-weight: 700;
		color: var(--muted);
	}
	h1 {
		font-size: clamp(1.6rem, 1.4rem + 1vw, 1.95rem);
		margin-bottom: 10px;
		text-align: center;
	}
	@media (prefers-reduced-motion: no-preference) {
		.ring {
			animation: draw 900ms cubic-bezier(0.2, 0.78, 0.2, 1) backwards;
		}
	}
	@keyframes draw {
		from {
			stroke-dasharray: 0 100;
		}
	}
	@media (max-width: 480px) {
		.panel {
			padding: 30px 22px 24px;
		}
	}
	.intro {
		margin-bottom: 26px;
		text-align: center;
		text-wrap: balance;
		font-size: 15px;
		color: var(--muted);
		line-height: 1.5;
	}
	.wide {
		width: 100%;
		min-height: 50px;
		font-size: 15px;
	}
	.passkey {
		margin-top: 14px;
		gap: 10px;
		background: transparent;
		border: 1px solid var(--line);
		color: var(--ink-2, var(--ink));
		font-weight: 600;
	}
	.passkey:hover:not(:disabled) {
		background: var(--selected);
	}
	.passkey svg {
		width: 21px;
		height: 21px;
		flex: none;
	}
	.foot {
		max-width: 360px;
		text-align: center;
		text-wrap: balance;
	}
</style>
