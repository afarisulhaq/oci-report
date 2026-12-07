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
			<span class="dot" aria-hidden="true"></span>
			<span>OCI Free Tier</span>
		</div>

		<h1>{data.setup ? 'Buat password admin' : 'Masuk'}</h1>
		<p class="muted small intro">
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
		gap: 16px;
		padding: 24px 20px 40px;
	}
	.panel {
		width: 100%;
		max-width: 380px;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 12px;
		padding: 26px 24px 24px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.09em;
		text-transform: uppercase;
		color: var(--muted);
		margin-bottom: 18px;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--accent);
	}
	h1 {
		font-size: 21px;
		margin-bottom: 6px;
	}
	.intro {
		margin-bottom: 20px;
	}
	.wide {
		width: 100%;
		justify-content: center;
	}
	.err {
		margin: 0 0 14px;
		padding: 9px 11px;
		border-radius: 8px;
		background: var(--over-bg);
		color: var(--over);
		font-size: 13px;
	}
	.or {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 14px 0;
		color: var(--muted);
		font-size: 12px;
	}
	.or::before,
	.or::after {
		content: "";
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	.foot {
		max-width: 380px;
		text-align: center;
	}
</style>
