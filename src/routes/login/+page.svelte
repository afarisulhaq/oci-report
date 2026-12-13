<script lang="ts">
	import { enhance } from '$app/forms';
	import { startAuthentication } from '@simplewebauthn/browser';
	import { invalidateAll } from '$app/navigation';
	import type { ActionData, PageData } from './$types';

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

<main class="shell">
	<div class="panel enter">
		<div class="brand">
			<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
				<rect width="32" height="32" rx="9" fill="var(--accent)" />
				<circle cx="16" cy="16" r="7" fill="none" stroke="var(--accent-ink)" stroke-width="2.6" stroke-dasharray="33 44" stroke-linecap="round" transform="rotate(-210 16 16)" />
				<circle cx="16" cy="16" r="2.2" fill="var(--accent-ink)" />
			</svg>
			<span>OCI Free Tier</span>
		</div>

		<p class="cmd" aria-hidden="true">$ ssh admin@oci-free-tier<i></i></p>
		<h1>{data.setup ? 'Buat password admin' : 'Masuk'}</h1>
		<p class="intro">
			{#if data.setup}
				Halaman ini belum punya password. Buat sekarang — hanya pemegang password ini yang bisa melihat
				laporan dan mengubah pengaturan.
			{:else}
				Dashboard ini privat. Masuk dengan password atau passkey yang sudah terdaftar.
			{/if}
		</p>

		<form method="POST" action="?/password" use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}>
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
				<p class="err" role="alert">{form.error}</p>
			{/if}
			{#if passkeyError}
				<p class="err" role="alert">{passkeyError}</p>
			{/if}

			<button class="btn btn-primary wide" type="submit" disabled={busy}>
				{busy ? 'Memeriksa…' : data.setup ? 'Buat & masuk' : 'Masuk'}
			</button>
		</form>

		{#if !data.setup && data.passkeys > 0}
			<div class="or"><span>atau</span></div>
			<button class="btn wide" type="button" onclick={passkeyLogin} disabled={busy}>
				Masuk dengan passkey
			</button>
		{/if}
	</div>
	<p class="foot muted small">Tidak ada data yang dikirim ke pihak ketiga. Semua berjalan di VM OCI kamu.</p>
</main>

<style>
	.shell {
		min-height: 100dvh;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 18px;
		padding: calc(24px + env(safe-area-inset-top, 0px)) 18px calc(40px + env(safe-area-inset-bottom, 0px));
	}
	.panel {
		width: 100%;
		max-width: 400px;
		background: color-mix(in oklab, var(--surface) 86%, transparent);
		backdrop-filter: blur(12px);
		border: 1px solid var(--line);
		border-radius: 14px;
		padding: 30px 28px 28px;
		box-shadow: 0 20px 50px -24px color-mix(in oklab, var(--accent) 35%, transparent);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 11px;
		font-size: 15px;
		font-weight: 650;
		color: var(--ink);
		margin-bottom: 26px;
	}
	.mark {
		width: 38px;
		height: 38px;
	}
	h1 {
		font-size: 26px;
		letter-spacing: -0.025em;
		margin-bottom: 8px;
	}
	.intro {
		margin-bottom: 24px;
		font-size: 14.5px;
		color: var(--muted);
	}
	.wide {
		width: 100%;
		min-height: 48px;
		font-size: 15px;
	}
	.err {
		margin: 0 0 14px;
		padding: 11px 14px;
		border-radius: 12px;
		background: var(--over-bg);
		color: var(--over);
		font-size: 13.5px;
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
	.cmd { font: 13px var(--mono); color: var(--accent); margin-bottom: 10px; }
	.cmd i { display: inline-block; width: 8px; height: 14px; margin-left: 4px; background: var(--accent); vertical-align: -2px; animation: caret 1.05s step-end infinite; }
	@keyframes caret { 50% { opacity: 0; } }
</style>
