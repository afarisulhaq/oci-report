<script lang="ts">
	import { enhance } from '$app/forms';
	import { startAuthentication } from '@simplewebauthn/browser';
	import { invalidateAll } from '$app/navigation';
	import type { ActionData, PageData } from './$types';
	import { toggleTheme } from '$lib/theme.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let busy = $state(false);
	let passkeyError = $state('');

	async function passkeyLogin() {
		passkeyError = '';
		busy = true;
		try {
			const options = await fetch('/api/passkey/login-options', { method: 'POST' }).then((r) => r.json());
			const assertion = await startAuthentication({ optionsJSON: options.options });
			const res = await fetch('/api/passkey/login-verify', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ challengeId: options.challengeId, response: assertion })
			});
			if (!res.ok) throw new Error((await res.json()).message ?? 'Passkey ditolak');
			await invalidateAll();
			location.href = data.next;
		} catch (e) {
			passkeyError = (e as Error).message;
		} finally {
			busy = false;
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
		<div class="brand">
			<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
				<rect width="32" height="32" rx="8" fill="var(--accent)" />
				<circle cx="16" cy="16" r="7" fill="none" stroke="var(--accent-ink)" stroke-width="2.6" stroke-dasharray="33 44" stroke-linecap="round" transform="rotate(-210 16 16)" />
				<circle cx="16" cy="16" r="2.2" fill="var(--accent-ink)" />
			</svg>
			<div class="brand-copy">
				<strong>OCI Free Tier</strong>
				<span>Pemantau kuota lokal</span>
			</div>
		</div>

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

			<button class="btn btn-primary wide" type="submit" disabled={busy}>
				{busy ? 'Memeriksa...' : data.setup ? 'Buat & masuk' : 'Masuk'}
			</button>
		</form>

		{#if !data.setup && data.passkeys > 0}
			<div class="or"><span>atau</span></div>
			<button class="btn wide" type="button" onclick={passkeyLogin} disabled={busy}>
				Masuk dengan passkey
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
		max-width: 410px;
		padding: 30px 28px 28px;
		box-shadow: 0 12px 32px -20px rgb(0 0 0 / 0.22);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 24px;
	}
	.mark {
		width: 36px;
		height: 36px;
		flex: none;
	}
	.brand-copy {
		display: grid;
		line-height: 1.2;
	}
	.brand-copy strong {
		font-family: var(--display);
		font-size: 15.5px;
		font-weight: 700;
		color: var(--ink);
	}
	.brand-copy span {
		font-size: 12px;
		color: var(--muted);
	}
	h1 {
		font-size: clamp(1.35rem, 1.2rem + 0.5vw, 1.6rem);
		margin-bottom: 8px;
	}
	.intro {
		margin-bottom: 22px;
		font-size: 14px;
		color: var(--muted);
		line-height: 1.5;
	}
	.wide {
		width: 100%;
		min-height: 46px;
		font-size: 14.5px;
	}
	.or {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 16px 0;
		color: var(--muted);
		font-size: 12.5px;
	}
	.or::before,
	.or::after {
		content: "";
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	.foot {
		max-width: 360px;
		text-align: center;
	}
</style>
