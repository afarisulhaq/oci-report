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

	const submit = (tag: string) => () => {
		busy = tag;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = '';
		};
	};
</script>

<svelte:head>
	<title>Pengaturan · OCI Free Tier</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<h1>Pengaturan</h1>
<p class="muted small intro">Semua nilai di sini dipakai laporan berikutnya. Token disimpan terenkripsi di VM ini.</p>

{#if form?.message}
	<p class="ok-msg" role="status">{form.message}</p>
{/if}
{#if form?.error}
	<p class="err" role="alert">{form.error}</p>
{/if}

<form method="POST" action="?/save" use:enhance={submit('save')}>
	<section class="card pad">
		<h2>Jadwal & bahasa</h2>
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
			<h2>Telegram</h2>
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
		<button class="btn small" type="submit" formaction="?/test" name="channel" value="telegram" disabled={busy !== ''}>
			Kirim pesan uji ke Telegram
		</button>
	</section>

	<section class="card pad">
		<div class="card-head">
			<h2>WhatsApp</h2>
			<label class="switch">
				<input type="checkbox" name="wa_enabled" checked={data.settings.wa_enabled} />
				Aktif
			</label>
		</div>
		<div class="field">
			<label for="wa_gateway_url">URL gateway</label>
			<input id="wa_gateway_url" name="wa_gateway_url" type="text" value={data.settings.wa_gateway_url} spellcheck="false" />
			<p class="hint">Gateway Wayits. Endpoint yang dipanggil: <code>…/send/message</code></p>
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
		<button class="btn small" type="submit" formaction="?/test" name="channel" value="wa" disabled={busy !== ''}>
			Kirim pesan uji ke WhatsApp
		</button>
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
	<p class="muted small sub">Password dan passkey hanya bisa diubah di sini. Mengganti password mengeluarkan semua sesi.</p>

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
			<button class="btn small" type="submit" disabled={busy === 'password'}>Ganti password</button>
		</div>
	</form>

	<div class="passkeys">
		<div class="pk-head">
			<p class="pk-title">Passkey</p>
			<button class="btn small" type="button" onclick={addPasskey}>Tambah passkey</button>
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
		<button class="btn small" type="submit">Keluarkan semua sesi</button>
		<span class="hint">Berguna kalau kamu curiga ada yang tahu password.</span>
	</form>
</section>

<style>
	.intro {
		margin: 6px 0 20px;
	}
	.card {
		margin-bottom: 16px;
	}
	.pad {
		padding: 18px 18px 20px;
	}
	.card h2 {
		margin-bottom: 14px;
	}
	.card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 14px;
	}
	.card-head h2 {
		margin: 0;
	}
	.grid2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 0 16px;
	}
	.full {
		grid-column: 1 / -1;
	}
	.sub {
		margin: -6px 0 16px;
	}
	.ok-msg {
		margin: 0 0 14px;
		padding: 9px 11px;
		border-radius: 8px;
		background: var(--ok-bg);
		color: var(--ok);
		font-size: 13.5px;
	}
	.err {
		margin: 0 0 14px;
		padding: 9px 11px;
		border-radius: 8px;
		background: var(--over-bg);
		color: var(--over);
		font-size: 13.5px;
	}
	.savebar {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 4px 0 26px;
	}
	code {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--sunk);
		padding: 1px 4px;
		border-radius: 4px;
	}
	.passkeys {
		margin-top: 22px;
		padding-top: 18px;
		border-top: 1px solid var(--line);
	}
	.pk-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 10px;
	}
	.pk-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink-2);
	}
	.pk-list {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 8px;
		overflow: hidden;
	}
	.pk-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 6px 8px 12px;
		font-size: 14px;
	}
	.pk-list li + li {
		border-top: 1px solid var(--line-2);
	}
	.revoke {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 18px;
		flex-wrap: wrap;
	}
</style>
