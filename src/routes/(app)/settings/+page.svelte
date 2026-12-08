<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { startRegistration } from '@simplewebauthn/browser';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state('');
	let passkeyMsg = $state('');
	let passkeyErr = $state('');
	let nextRunPreview = $state('');

	// Live "next run" preview while typing the cron expression.
	$effect(() => {
		const expr = data.settings.schedule;
		const tz = data.settings.timezone;
		import('$lib/cron').then(({ nextRun }) => {
			const d = nextRun(expr, tz);
			nextRunPreview = d
				? new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short', timeZone: tz }).format(d)
				: 'ekspresi tidak valid';
		});
	});

	async function addPasskey() {
		passkeyErr = '';
		passkeyMsg = '';
		try {
			const options = await fetch('/api/passkey/register-options', { method: 'POST' }).then((r) => r.json());
			const credential = await startRegistration({ optionsJSON: options.options });
			const res = await fetch('/api/passkey/register-verify', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					challengeId: options.challengeId,
					response: credential,
					name: navigator.platform || 'passkey'
				})
			});
			if (!res.ok) throw new Error((await res.json()).message ?? 'Passkey ditolak');
			passkeyMsg = 'Passkey ditambahkan.';
			await invalidateAll();
		} catch (e) {
			passkeyErr = (e as Error).message;
		}
	}

	// Svelte 5 stores input values as DOM properties, so it drops the `value`/`checked` attributes
	// after hydration. The default form.reset() SvelteKit runs on a successful action therefore
	// blanks every field — which is why a successful channel test used to clear the chat ID and
	// flip the toggle off until a page reload. Keep the values, and clear secrets ourselves.
	const submit = (tag: string) => () => {
		busy = tag;
		return async ({
			formData,
			formElement,
			update
		}: {
			formData: FormData;
			formElement: HTMLFormElement;
			update: (opts?: { reset?: boolean }) => Promise<void>;
		}) => {
			const isTest = formData.has('channel');
			await update({ reset: false });
			if (!isTest) {
				for (const el of formElement.querySelectorAll<HTMLInputElement>('input[type=password]')) el.value = '';
			}
			busy = '';
		};
	};
</script>

<svelte:head>
	<title>Pengaturan · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<header class="page-head">
	<h1>Pengaturan</h1>
	<p>Semua nilai di sini dipakai laporan berikutnya. Token disimpan terenkripsi di VM ini.</p>
</header>

{#if form?.message}
	<p class="ok-msg" role="status">{form.message}</p>
{/if}
{#if form?.error}
	<p class="err" role="alert">{form.error}</p>
{/if}

<form method="POST" action="?/save" use:enhance={submit('save')}>
	<section class="card pad">
		<h2>Jadwal & bahasa</h2>
		<p class="desc">Kapan laporan dibuat dan dalam bahasa apa.</p>
		<div class="grid2">
			<div class="field">
				<label for="schedule">Jadwal (cron)</label>
				<input id="schedule" name="schedule" type="text" value={data.settings.schedule} class="num" spellcheck="false" />
				<p class="hint">Berikutnya: {nextRunPreview}</p>
			</div>
			<div class="field">
				<label for="timezone">Zona waktu</label>
				<select id="timezone" name="timezone">
					{#each ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC'] as tz (tz)}
						<option value={tz} selected={data.settings.timezone === tz}>{tz}</option>
					{/each}
					{#if !['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC'].includes(data.settings.timezone)}
						<option value={data.settings.timezone} selected>{data.settings.timezone}</option>
					{/if}
				</select>
			</div>
			<div class="field">
				<label for="language">Bahasa laporan</label>
				<select id="language" name="language">
					<option value="id" selected={data.settings.language === 'id'}>Bahasa Indonesia</option>
					<option value="en" selected={data.settings.language === 'en'}>English</option>
				</select>
			</div>
			<div class="field">
				<label for="keep_runs">Simpan riwayat</label>
				<input id="keep_runs" name="keep_runs" type="text" inputmode="numeric" value={data.settings.keep_runs} class="num" />
				<p class="hint">Jumlah laporan terakhir yang disimpan.</p>
			</div>
		</div>
		<label class="switch">
			<input type="checkbox" name="quiet" checked={data.settings.quiet} />
			Diam kalau semua aman (tidak kirim notifikasi)
		</label>
	</section>

	<section class="card pad">
		<div class="card-head">
			<div>
				<h2>Telegram</h2>
				<p class="desc">Kirim ringkasan ke chat atau grup lewat bot.</p>
			</div>
			<label class="switch">
				<input type="checkbox" name="telegram_enabled" checked={data.settings.telegram_enabled} />
				Aktif
			</label>
		</div>
		<div class="grid2">
			<div class="field">
				<label for="telegram_bot_token">Bot token</label>
				<input
					id="telegram_bot_token"
					name="telegram_bot_token"
					type="password"
					autocomplete="off"
					placeholder={data.settings.telegram_token_set ? '•••• tersimpan — isi untuk mengganti' : '123456:ABC-DEF…'}
				/>
				<p class="hint">Dari @BotFather.</p>
			</div>
			<div class="field">
				<label for="telegram_chat_id">Chat ID</label>
				<input id="telegram_chat_id" name="telegram_chat_id" type="text" value={data.settings.telegram_chat_id} class="num" placeholder="-1001234567890" />
				<p class="hint">ID chat/grup tujuan. Bisa juga dari @userinfobot.</p>
			</div>
		</div>
		<button class="btn btn-tonal" type="submit" formaction="?/test" name="channel" value="telegram" disabled={busy !== ''}>
			{busy === 'save' ? 'Mengirim…' : 'Kirim pesan uji ke Telegram'}
		</button>
		<p class="hint">Dikirim langsung ke Bot API memakai nilai di atas — tidak perlu Simpan dulu, dan tidak menunggu laporan OCI.</p>
	</section>

	<section class="card pad">
		<div class="card-head">
			<div>
				<h2>WhatsApp</h2>
				<p class="desc">Kirim ringkasan lewat gateway WhatsApp.</p>
			</div>
			<label class="switch">
				<input type="checkbox" name="wa_enabled" checked={data.settings.wa_enabled} />
				Aktif
			</label>
		</div>
		<div class="field">
			<label for="wa_gateway_url">URL gateway</label>
			<input id="wa_gateway_url" name="wa_gateway_url" type="text" value={data.settings.wa_gateway_url} spellcheck="false" />
			<p class="hint">API Wayits ada di <code>/api/gateway</code>; yang dipanggil <code>…/send/message</code>. Cukup tulis base-nya, mis. <code>https://wa-gateway.afhaq.com/api/gateway</code>.</p>
		</div>
		<div class="grid2">
			<div class="field">
				<label for="wa_gateway_token">API key</label>
				<input
					id="wa_gateway_token"
					name="wa_gateway_token"
					type="password"
					autocomplete="off"
					placeholder={data.settings.wa_token_set ? '•••• tersimpan — isi untuk mengganti' : 'API key gateway'}
				/>
			</div>
			<div class="field">
				<label for="wa_device_id">Device / session ID</label>
				<input id="wa_device_id" name="wa_device_id" type="text" value={data.settings.wa_device_id} spellcheck="false" placeholder="opsional" />
			</div>
		</div>
		<div class="field">
			<label for="wa_to">Nomor tujuan</label>
			<input id="wa_to" name="wa_to" type="text" value={data.settings.wa_to} class="num" placeholder="6281234567890@s.whatsapp.net" />
		</div>
		<button class="btn btn-tonal" type="submit" formaction="?/test" name="channel" value="wa" disabled={busy !== ''}>
			Kirim pesan uji ke WhatsApp
		</button>
		<p class="hint">Dikirim langsung ke gateway memakai nilai di atas — tidak perlu Simpan dulu.</p>
	</section>

	<div class="savebar">
		<button class="btn btn-primary" type="submit" disabled={busy === 'save'}>
			{busy === 'save' ? 'Menyimpan…' : 'Simpan pengaturan'}
		</button>
		<span class="muted small">Berlaku untuk laporan berikutnya.</span>
	</div>
</form>

<section class="card pad">
	<h2>Keamanan</h2>
	<p class="desc">Password dan passkey hanya bisa diubah di sini. Mengganti password mengeluarkan semua sesi.</p>

	<form method="POST" action="?/password" use:enhance={submit('password')} class="grid2">
		<div class="field">
			<label for="new-password">Password baru</label>
			<input id="new-password" name="password" type="password" autocomplete="new-password" minlength="12" required />
			<p class="hint">Minimal 12 karakter.</p>
		</div>
		<div class="field">
			<label for="confirm">Ulangi password</label>
			<input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="12" required />
		</div>
		<div class="field full">
			<button class="btn" type="submit" disabled={busy === 'password'}>Ganti password</button>
		</div>
	</form>

	<div class="passkeys">
		<div class="pk-head">
			<p class="pk-title">Passkey</p>
			<button class="btn btn-tonal" type="button" onclick={addPasskey}>Tambah passkey</button>
		</div>
		{#if data.passkeys.length}
			<ul class="pk-list">
				{#each data.passkeys as pk (pk.id)}
					<li>
						<span>{pk.name}</span>
						<form method="POST" action="?/remove-passkey" use:enhance={submit('pk')}>
							<input type="hidden" name="id" value={pk.id} />
							<button class="btn btn-ghost small" type="submit">Hapus</button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="hint">Belum ada passkey. Passkey membuat login tanpa mengetik password (Face ID, Touch ID, kunci keamanan).</p>
		{/if}
		{#if passkeyMsg}<p class="ok-msg small">{passkeyMsg}</p>{/if}
		{#if passkeyErr}<p class="err small">{passkeyErr}</p>{/if}
	</div>

	<form method="POST" action="?/revoke-sessions" use:enhance={submit('revoke')} class="revoke">
		<button class="btn danger" type="submit">Keluarkan semua sesi</button>
		<span class="hint">Berguna kalau kamu curiga ada yang tahu password.</span>
	</form>
</section>

<style>
	.card {
		margin-bottom: 16px;
	}
	.pad {
		padding: 22px 22px 22px;
	}
	.card h2 {
		margin-bottom: 4px;
	}
	.desc {
		font-size: 13.5px;
		color: var(--muted);
		margin-bottom: 20px;
	}
	.card-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}
	.card-head .switch {
		margin-top: -6px;
	}
	.grid2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 0 18px;
	}
	.full {
		grid-column: 1 / -1;
	}
	.ok-msg,
	.err {
		margin: 0 0 16px;
		padding: 11px 14px;
		border-radius: 12px;
		font-size: 14px;
	}
	.ok-msg {
		background: var(--ok-bg);
		color: var(--ok);
	}
	.err {
		background: var(--over-bg);
		color: var(--over);
	}
	.savebar {
		display: flex;
		align-items: center;
		gap: 14px;
		margin: 4px 0 28px;
	}
	code {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--sunk);
		padding: 1px 5px;
		border-radius: 5px;
	}
	.passkeys {
		margin-top: 6px;
		padding-top: 20px;
		border-top: 1px solid var(--line-2);
	}
	.pk-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 12px;
	}
	.pk-title {
		font-size: 15px;
		font-weight: 650;
	}
	.pk-list {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 12px;
		overflow: hidden;
	}
	.pk-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 6px 6px 14px;
		font-size: 14px;
		font-weight: 550;
	}
	.pk-list li + li {
		border-top: 1px solid var(--line-2);
	}
	.revoke {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 22px;
		padding-top: 20px;
		border-top: 1px solid var(--line-2);
		flex-wrap: wrap;
	}
	.danger {
		color: var(--over);
		border-color: color-mix(in oklab, var(--over) 35%, var(--line));
	}
	.danger:hover {
		background: var(--over-bg);
		border-color: transparent;
	}
	@media (max-width: 760px) {
		.card {
			border-radius: 18px;
		}
		.pad {
			padding: 18px;
		}
		/* Save stays reachable right above the bottom navigation */
		.savebar {
			position: sticky;
			bottom: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px));
			z-index: 20;
			margin: 0 -16px 20px;
			padding: 12px 16px;
			background: color-mix(in oklab, var(--bg) 88%, transparent);
			backdrop-filter: blur(12px);
			-webkit-backdrop-filter: blur(12px);
			border-top: 1px solid var(--line);
		}
		.savebar .btn {
			flex: 1;
			min-height: 48px;
		}
		.savebar span {
			display: none;
		}
	}
</style>
