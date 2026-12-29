<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { deviceName, passkeyMessage, postJson } from '$lib/passkey';
	import { fmtWhen } from '$lib/report-view';
	import { startRegistration, type PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser';
	import type { ActionData, PageData } from './$types';
	import {
		getSystemTheme,
		getThemePreference,
		setThemePreference,
		type ThemePreference
	} from '$lib/theme.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state('');
	let passkeyMsg = $state('');
	let passkeyErr = $state('');
	let renaming = $state(0);
	let scheduleDraft = $derived(data.settings.schedule);
	let timezoneDraft = $derived(data.settings.timezone);
	let nextRunPreview = $state('');

	let themePref = $derived(getThemePreference());
	let osThemeLabel = $derived(getSystemTheme() === 'dark' ? 'Gelap' : 'Terang');

	// Live "next run" preview while typing the cron expression or changing timezone.
	$effect(() => {
		const expr = scheduleDraft;
		const tz = timezoneDraft;
		import('$lib/cron').then(({ nextRun }) => {
			const d = nextRun(expr, tz);
			nextRunPreview = d
				? new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short', timeZone: tz }).format(d)
				: 'ekspresi cron tidak valid';
		});
	});

	async function addPasskey() {
		passkeyErr = '';
		passkeyMsg = '';
		try {
			const { options, challengeId } = await postJson<{ options: PublicKeyCredentialCreationOptionsJSON; challengeId: string }>('/api/passkey/register-options');
			const response = await startRegistration({ optionsJSON: options });
			await postJson('/api/passkey/register-verify', { challengeId, response, name: await deviceName() });
			passkeyMsg = 'Passkey berhasil ditambahkan.';
			await invalidateAll();
		} catch (e) {
			passkeyErr = passkeyMessage(e);
		}
	}

	const themeOptions: { id: ThemePreference; label: string; desc: string }[] = [
		{ id: 'system', label: 'Ikuti sistem', desc: 'Menyesuaikan tema perangkat' },
		{ id: 'light', label: 'Terang', desc: 'Latar hangat dan terang' },
		{ id: 'dark', label: 'Gelap', desc: 'Latar redup untuk malam' }
	];

	const rename = () => async ({ update }: { update: (opts?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		renaming = 0;
	};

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
	<p>Kelola tema tampilan, jadwal otomatis, kanal notifikasi, dan keamanan akses dashboard.</p>
</header>

{#if form?.message}
	<div class="banner is-ok" role="status">{form.message}</div>
{/if}
{#if form?.error}
	<div class="banner is-over" role="alert">{form.error}</div>
{/if}

<!-- Client-side appearance preference (3-state: System / Light / Dark) -->
<section class="card pad" aria-labelledby="sec-appearance">
	<div class="sec-head">
		<h2 id="sec-appearance">Tampilan</h2>
		<p class="desc">Pilih tema antarmuka untuk perangkat ini. Preferensi disimpan lokal di browser.</p>
	</div>
	<div class="theme-group" role="radiogroup" aria-labelledby="sec-appearance">
		{#each themeOptions as opt (opt.id)}
			<button
				type="button"
				role="radio"
				class="theme-opt"
				aria-checked={themePref === opt.id}
				onclick={() => setThemePreference(opt.id)}
			>
				<strong>{opt.label}</strong>
				<span>
					{#if opt.id === 'system'}
						Saat ini: {osThemeLabel}
					{:else}
						{opt.desc}
					{/if}
				</span>
			</button>
		{/each}
	</div>
</section>

<form method="POST" action="?/save" use:enhance={submit('save')}>
	<section class="card pad">
		<div class="sec-head">
			<h2>Jadwal & bahasa</h2>
			<p class="desc">Kapan laporan otomatis dijalankan dan bahasa yang dipakai untuk ringkasan.</p>
		</div>
		<div class="grid2">
			<div class="field">
				<label for="schedule">Jadwal (cron)</label>
				<input
					id="schedule"
					name="schedule"
					type="text"
					bind:value={scheduleDraft}
					class="num mono-input"
					spellcheck="false"
				/>
				<p class="hint">Eksekusi berikutnya: {nextRunPreview}</p>
			</div>
			<div class="field">
				<label for="timezone">Zona waktu</label>
				<select id="timezone" name="timezone" bind:value={timezoneDraft}>
					{#each ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC'] as tz (tz)}
						<option value={tz}>{tz}</option>
					{/each}
					{#if !['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'UTC'].includes(data.settings.timezone)}
						<option value={data.settings.timezone}>{data.settings.timezone}</option>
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
				<p class="hint">Jumlah laporan terakhir yang disimpan di database lokal.</p>
			</div>
		</div>
		<label class="switch">
			<input type="checkbox" name="quiet" checked={data.settings.quiet} />
			<span>Mode senyap: jangan kirim notifikasi bila semua kuota aman</span>
		</label>
		<br />
		<label class="switch">
			<input type="checkbox" name="send_image" checked={data.settings.send_image} />
			<span>Sertakan gambar dashboard di Telegram dan WhatsApp</span>
		</label>
	</section>

	<section class="card pad">
		<div class="card-head">
			<div>
				<h2>Telegram</h2>
				<p class="desc">Kirim ringkasan laporan ke chat pribadi atau grup lewat bot Telegram.</p>
			</div>
			<label class="switch">
				<input type="checkbox" name="telegram_enabled" checked={data.settings.telegram_enabled} />
				<span>Aktif</span>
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
					placeholder={data.settings.telegram_token_set ? 'Tersimpan (isi untuk mengganti)' : '123456:ABC-DEF...'}
				/>
				<p class="hint">Diperoleh dari @BotFather. Disimpan terenkripsi di VM ini.</p>
			</div>
			<div class="field">
				<label for="telegram_chat_id">Chat ID</label>
				<input id="telegram_chat_id" name="telegram_chat_id" type="text" value={data.settings.telegram_chat_id} class="num" placeholder="-1001234567890" />
				<p class="hint">ID chat atau grup tujuan (bisa dicek lewat @userinfobot).</p>
			</div>
		</div>
		<div class="test-row">
			<button class="btn btn-tonal" type="submit" formaction="?/test" name="channel" value="telegram" disabled={busy !== ''}>
				{busy === 'save' ? 'Mengirim...' : 'Kirim pesan uji ke Telegram'}
			</button>
			<p class="hint">Dikirim langsung ke Bot API memakai nilai di atas tanpa menunggu laporan OCI. Gambar laporan terakhir ikut dikirim bila opsinya aktif.</p>
		</div>
	</section>

	<section class="card pad">
		<div class="card-head">
			<div>
				<h2>WhatsApp</h2>
				<p class="desc">Kirim ringkasan laporan lewat gateway WhatsApp.</p>
			</div>
			<label class="switch">
				<input type="checkbox" name="wa_enabled" checked={data.settings.wa_enabled} />
				<span>Aktif</span>
			</label>
		</div>
		<div class="field">
			<label for="wa_gateway_url">URL gateway</label>
			<input id="wa_gateway_url" name="wa_gateway_url" type="text" value={data.settings.wa_gateway_url} spellcheck="false" />
			<p class="hint">Cukup tulis base URL gateway (mis. <code>https://wa-gateway.example.com/api/gateway</code>); <code>/send/message</code> untuk teks dan <code>/send/image</code> untuk gambar ditambahkan otomatis.</p>
		</div>
		<div class="grid2">
			<div class="field">
				<label for="wa_gateway_token">API key</label>
				<input
					id="wa_gateway_token"
					name="wa_gateway_token"
					type="password"
					autocomplete="off"
					placeholder={data.settings.wa_token_set ? 'Tersimpan (isi untuk mengganti)' : 'API key gateway'}
				/>
			</div>
			<div class="field">
				<label for="wa_device_id">Device / session ID</label>
				<input id="wa_device_id" name="wa_device_id" type="text" value={data.settings.wa_device_id} spellcheck="false" placeholder="Opsional" />
			</div>
		</div>
		<div class="field">
			<label for="wa_to">Nomor tujuan</label>
			<input id="wa_to" name="wa_to" type="text" value={data.settings.wa_to} class="num" placeholder="6281234567890@s.whatsapp.net" />
		</div>
		<div class="test-row">
			<button class="btn btn-tonal" type="submit" formaction="?/test" name="channel" value="wa" disabled={busy !== ''}>
				Kirim pesan uji ke WhatsApp
			</button>
			<p class="hint">Dikirim langsung ke gateway memakai nilai di atas tanpa perlu simpan dulu. Gambar laporan terakhir ikut dikirim bila opsinya aktif.</p>
		</div>
	</section>

	<div class="savebar">
		<button class="btn btn-primary" type="submit" disabled={busy === 'save'}>
			{busy === 'save' ? 'Menyimpan...' : 'Simpan pengaturan'}
		</button>
		<span class="muted small">Perubahan berlaku untuk laporan berikutnya.</span>
	</div>
</form>

<section class="card pad">
	<div class="sec-head">
		<h2>Keamanan</h2>
		<p class="desc">Ubah password admin, daftarkan passkey, atau keluarkan semua sesi aktif.</p>
	</div>

	<form method="POST" action="?/password" use:enhance={submit('password')} class="grid2">
		<div class="field">
			<label for="new-password">Password baru</label>
			<input id="new-password" name="password" type="password" autocomplete="new-password" minlength="12" required />
			<p class="hint">Minimal 12 karakter. Mengganti password akan mengeluarkan semua sesi lain.</p>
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
			<div>
				<p class="pk-title">Passkey</p>
				<p class="hint pk-sub">Masuk cepat dengan sidik jari, wajah, atau PIN perangkat.</p>
			</div>
			<button class="btn btn-tonal" type="button" onclick={addPasskey}>Tambah passkey</button>
		</div>
		{#if data.passkeys.length}
			<ul class="pk-list">
				{#each data.passkeys as pk (pk.id)}
					<li>
						{#if renaming === pk.id}
							<form class="pk-rename" method="POST" action="?/rename-passkey" use:enhance={rename}>
								<input type="hidden" name="id" value={pk.id} />
								<input name="name" value={pk.name} maxlength="40" required aria-label="Nama passkey" />
								<button class="btn small" type="submit">Simpan</button>
								<button class="btn btn-ghost small" type="button" onclick={() => (renaming = 0)}>Batal</button>
							</form>
						{:else}
							<span class="pk-name">{pk.name}<small>Ditambahkan {fmtWhen(pk.created_at, data.settings.timezone)}</small></span>
							<button class="btn btn-ghost small" type="button" onclick={() => (renaming = pk.id)}>Ganti nama</button>
							<form method="POST" action="?/remove-passkey" use:enhance={submit('pk')}>
								<input type="hidden" name="id" value={pk.id} />
								<button class="btn btn-ghost small" type="submit">Hapus</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="hint">Belum ada passkey yang terdaftar.</p>
		{/if}
		{#if passkeyMsg}<div class="banner is-ok pk-msg" role="status">{passkeyMsg}</div>{/if}
		{#if passkeyErr}<div class="banner is-over pk-msg" role="alert">{passkeyErr}</div>{/if}
	</div>

	<form method="POST" action="?/revoke-sessions" use:enhance={submit('revoke')} class="revoke">
		<button class="btn danger" type="submit">Keluarkan semua sesi</button>
		<span class="hint">Gunakan ini bila ada perangkat lain yang tidak dikenal masuk ke dashboard.</span>
	</form>
</section>

<style>
	.card {
		margin-bottom: 16px;
	}
	.pad {
		padding: 26px;
	}
	.sec-head {
		margin-bottom: 18px;
	}
	.card h2 {
		margin-bottom: 4px;
	}
	.desc {
		font-size: 13.5px;
		color: var(--muted);
	}
	.card-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 14px;
		margin-bottom: 18px;
	}
	.card-head .switch {
		margin-top: -4px;
		flex: none;
	}
	.grid2 {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0 18px;
	}
	@media (max-width: 640px) {
		.grid2 {
			grid-template-columns: 1fr;
		}
	}
	.full {
		grid-column: 1 / -1;
	}
	.mono-input {
		font-family: var(--mono);
		font-size: 14px;
	}

	/* ---------------- 3-state appearance selector */
	.theme-group {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
	}
	.theme-opt {
		display: grid;
		gap: 3px;
		text-align: left;
		min-height: 60px;
		padding: 12px 14px;
		border-radius: var(--r-md);
		border: 1px solid var(--line);
		background: var(--surface-2);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition:
			border-color 140ms ease,
			background-color 140ms ease;
	}
	.theme-opt strong {
		font-size: 14px;
		font-weight: 600;
	}
	.theme-opt span {
		font-size: 12.5px;
		color: var(--muted);
	}
	.theme-opt:hover {
		border-color: var(--input-border);
		background: var(--sunk);
	}
	.theme-opt[aria-checked="true"] {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.theme-opt[aria-checked="true"] strong {
		color: var(--accent-soft-ink);
	}

	.test-row {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
		padding-top: 4px;
	}

	.savebar {
		display: flex;
		align-items: center;
		gap: 14px;
		margin: 4px 0 24px;
	}

	code {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--sunk);
		padding: 2px 6px;
		border-radius: 4px;
	}

	.passkeys {
		margin-top: 8px;
		padding-top: 20px;
		border-top: 1px solid var(--line-2);
	}
	.pk-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 12px;
	}
	.pk-title {
		font-family: var(--display);
		font-size: 15px;
		font-weight: 650;
		color: var(--ink);
	}
	.pk-sub {
		margin-top: 2px;
	}
	.pk-msg {
		margin-top: 12px;
		margin-bottom: 0;
	}
	.pk-name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pk-name small {
		display: block;
		font-size: 12.5px;
		color: var(--muted);
	}
	.pk-rename {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		gap: 8px;
	}
	.pk-rename input[name='name'] {
		flex: 1 1 180px;
		width: auto;
		min-width: 0;
	}
	.pk-list {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: var(--r-md);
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
	@media (max-width: 560px) {
		.pk-list li {
			flex-wrap: wrap;
			justify-content: flex-start;
			gap: 4px;
			padding: 12px 14px;
		}
		.pk-name,
		.pk-rename input[name='name'] {
			flex: 1 1 100%;
		}
		.pk-list .btn-ghost {
			padding: 0 12px;
		}
		.pk-name + .btn-ghost {
			margin-left: -12px;
		}
	}
	.pk-list li + li {
		border-top: 1px solid var(--line-2);
	}

	.revoke {
		display: flex;
		align-items: center;
		gap: 14px;
		margin-top: 22px;
		padding-top: 20px;
		border-top: 1px solid var(--line-2);
		flex-wrap: wrap;
	}
	.danger {
		color: var(--over);
		border-color: color-mix(in oklab, var(--over) 45%, var(--line));
	}
	.danger:hover {
		background: var(--over-bg);
		border-color: var(--over);
	}

	@media (max-width: 820px) {
		.pad {
			padding: 18px;
		}
		.theme-group {
			grid-template-columns: 1fr;
		}
		.savebar {
			position: sticky;
			bottom: calc(var(--nav-h) + 18px + env(safe-area-inset-bottom, 0px));
			z-index: 20;
			margin: 0 0 20px;
		}
		.savebar .btn {
			flex: 1;
			min-height: 46px;
		}
		.savebar span {
			display: none;
		}
	}
</style>
