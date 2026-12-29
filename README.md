# OCI Free Tier — dashboard

Dashboard web untuk laporan **Oracle Cloud Always Free**. Tampilan dari `oci_free_tier_report.py`,
ditambah login, riwayat, dan pengaturan kanal notifikasi (Telegram + WhatsApp gateway) yang bisa diubah
tanpa menyentuh file konfigurasi.

Repo ini **berdiri sendiri**: script Python-nya (dari
[`hermes-oci-free-tier-report`](https://github.com/pgen0x/hermes-oci-free-tier-report), MIT) sudah
disalin ke `report/` dan ikut ke dalam image. Satu `git clone`, satu `docker compose up` — tidak ada
checkout kedua, tidak ada mount yang harus ada lebih dulu. Lihat `report/README.md` untuk asal-usul
dan cara memperbaruinya.

## Isi

- **Laporan** — jam A1 dengan proyeksi sampai akhir bulan, biaya per hari, aktivitas VM, penyimpanan, jaringan, slot gratis, dan catatan.
- **Gambar di chat** — setelah laporan teks, dashboard mengirim gambar ringkasannya ke Telegram (`sendPhoto`) dan WhatsApp (`<gateway>/send/image`, multipart: `phone`, `caption`, `image`, `is_forwarded`, `allow_reshare`). Digambar di dalam app tanpa browser; bisa dimatikan di Pengaturan. Kalau gambar gagal, laporan tetap tercatat berhasil dan alasannya muncul di Riwayat.
- **Riwayat** — tiap eksekusi: waktu, durasi, kanal, error; plus grafik batang berhasil/gagal.
- **Pengaturan** — jadwal (cron), zona waktu, bahasa, Telegram, WhatsApp gateway, ganti password, passkey.
- **Login** — passkey (WebAuthn) dan/atau password (argon2id). Sesi di cookie `HttpOnly`, `Secure`, `SameSite=Strict`.
- **Penjadwalan** — scheduler di dalam app (tick 30 detik, tahan restart), bukan crontab sistem.
- **PWA** — bisa dipasang ke home screen; aset immutable di-cache, HTML selalu `no-store`.

## Kebutuhan di VM

1. Instance OCI dengan **instance principal** aktif (dynamic group + policy yang mengizinkan
   membaca resource tenancy). Ini yang dipakai script Python; dashboard tidak menyimpan kredensial OCI.
2. Docker + Docker Compose.
3. Caddy yang sudah jalan di network Docker bernama **`web`** (dipakai bersama container lain).
4. Tidak ada. Script laporan sudah ada di dalam image (`report/`).

## Pasang

```bash
git clone <repo> oci-free-tier-web && cd oci-free-tier-web
cp .env.example .env
openssl rand -base64 32          # → SETTINGS_KEY di .env
chmod 600 .env
docker compose up -d --build
```

Cek: `docker compose ps` (harus `healthy`), `docker compose logs -f app`.

Kartu **Idle** menampilkan **Disk /** untuk VM OCI yang menjalankan dashboard. Angkanya adalah ruang terisi dan kapasitas filesystem root dalam GiB. Compose membaca filesystem host lewat bind mount satu file (`/etc/hostname`). Jika file itu berada di filesystem terpisah, set `REPORT_ROOT_DISK_PROBE` di `.env` ke path file yang sudah ada di filesystem root.

Log pertama harus berisi `[preflight] ok`. Kalau tidak, baris `[preflight] ...` menyebut apa yang
kurang, dan `curl localhost:3000/api/healthz` (di dalam container) menampilkan daftar kodenya:

| Kode | Artinya |
| --- | --- |
| `report_script_missing` | Script tidak ada di `/opt/oci-report`. Paling sering: bind mount lama (`REPORT_DIR`) menutupi isi image — hapus volume itu dari `docker-compose.yml`. Kalau memang belum ikut ter-vendor: `./sync-report.sh` lalu build ulang. |
| `locales_missing` | Script ada tapi folder `locales/` tidak ikut. Laporan jalan, hanya bahasa Inggris. |
| `settings_key_missing` | `SETTINGS_KEY` kosong. Token dienkripsi pakai kunci acak yang hilang bersama volume. |
| `origin_missing` | `ORIGIN` kosong — login passkey akan gagal. |
| `python_missing` | `PYTHON_BIN` menunjuk file yang tidak ada di image. |

Buka `https://oci.afhaq.com` → halaman pertama akan meminta kamu **membuat password admin**
(tidak ada akun default, tidak ada user bawaan). Setelah masuk, tambahkan passkey dari
**Pengaturan → Keamanan** kalau mau login tanpa mengetik password.

## Caddy

Caddy yang sudah ada cukup ditambah satu blok. Container app ada di network `web` dengan nama
`oci-free-tier-web`, port `3000`:

```caddyfile
oci.afhaq.com {
	encode zstd gzip

	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options nosniff
		Referrer-Policy same-origin
		-Server
	}

	@assets path /_app/immutable/*
	header @assets Cache-Control "public, max-age=31536000, immutable"

	@dynamic not path /_app/immutable/*
	header @dynamic Cache-Control "no-store"

	reverse_proxy oci-free-tier-web:3000 {
		health_uri /api/healthz
		health_interval 30s
	}
}
```

Lalu `docker exec <caddy> caddy reload --config /etc/caddy/Caddyfile`.
Tidak ada port yang di-publish ke host: satu-satunya jalan masuk adalah lewat Caddy.

## Environment

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `ORIGIN` | `https://oci.afhaq.com` | Origin publik. Dipakai untuk cookie `Secure` dan verifikasi WebAuthn. **Harus** sama dengan URL di browser, kalau tidak login passkey gagal. |
| `SETTINGS_KEY` | — | 32 byte base64. Kunci enkripsi token Telegram/WA di database. Kalau hilang, token harus diisi ulang. |
| `DATA_DIR` | `/data` | Volume: SQLite, snapshot laporan. |
| `REPORT_SCRIPT` | `/opt/oci-report/oci_free_tier_report.py` | Path script di dalam image. |
| `PYTHON_BIN` | `/opt/venv/bin/python` | Python dengan SDK `oci`. |
| `REPORT_TIMEOUT_MS` | `180000` | Batas waktu satu eksekusi; lewat itu proses dimatikan. |
| `DEFAULT_TZ` | `Asia/Jakarta` | Zona waktu awal sebelum diubah di UI. |
| `TRUST_PROXY` | `1` | Ambil IP klien dari `X-Forwarded-For` (di belakang Caddy). |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Hanya dipakai di dalam container. |

## Pengaturan → script

Setiap kali laporan dijalankan, app memanggil script dengan `--to web,telegram,wa --out <DATA_DIR>/snapshot`
dan mengirim setting lewat environment (`REPORT_LANG`, `REPORT_TZ`, `TELEGRAM_*`, `WA_*`). Script
mendahulukan environment di atas file `.conf`, jadi dashboard dan cron tidak saling menimpa.

Yang **tidak** dikirim app: kredensial OCI. Auth tetap instance principal milik VM.

## Keamanan

- Tidak ada akun bawaan; password pertama dibuat oleh orang yang membuka instalasi pertama kali.
- Password: argon2id (`Bun.password`). Passkey: WebAuthn, challenge sekali pakai, 2 menit.
- Login dibatasi per IP dan per akun (jendela geser); kegagalan tidak membocorkan mana yang salah.
- Token kanal disimpan terenkripsi AES-256-GCM; di UI hanya tampil sebagai `•••• tersimpan`.
- Header: CSP ketat (nonce per render), `X-Frame-Options` via `frame-ancestors 'none'`, `nosniff`, HSTS di Caddy.
- CSRF: SvelteKit menolak POST lintas origin; ditambah pengecekan `Origin` sendiri.
- Container: `read_only`, `cap_drop: ALL`, `no-new-privileges`, tanpa port publik, jalan sebagai user `bun`.

## Pengembangan

```bash
bun install
bun run dev          # http://localhost:5173, butuh REPORT_SCRIPT yang bisa dieksekusi
bun run check        # svelte-check
bun test             # unit test (cron, formatter)
bun run build && bun run start
```

Untuk mengembangkan tanpa instance OCI, arahkan `REPORT_SCRIPT` ke script tiruan yang menulis
`report.json` ke folder `--out`.

Memperbarui script laporan (dari checkout repo asalnya):

```bash
./sync-report.sh                      # default: ../hermes-oci-free-tier-report
./sync-report.sh /path/ke/checkout    # atau path lain
./sync-report.sh --check              # hanya bandingkan versi
docker compose up -d --build
```

Build image memverifikasi versi script dan menjalankan `--check-locale` untuk setiap locale, jadi
locale yang tidak sinkron menggagalkan build, bukan laporan pertama.
