# report/ — kode dari repo lain (vendored)

Isi folder ini **bukan** milik repo ini. Disalin apa adanya dari
[`pgen0x/hermes-oci-free-tier-report`](https://github.com/pgen0x/hermes-oci-free-tier-report),
folder `skills/oci-free-tier-report/`, agar dashboard bisa di-deploy dari satu repo saja.

| File | Asal |
| --- | --- |
| `oci_free_tier_report.py` | `skills/oci-free-tier-report/oci_free_tier_report.py` |
| `locales/*.json` | `skills/oci-free-tier-report/locales/` |
| `requirements.txt` | `skills/oci-free-tier-report/requirements.txt` |

- Versi tersalin: **0.3.0** (`__version__` di dalam script).
- Lisensi: MIT, lihat `LICENSE` di root repo ini (copyright pgen0x).
- Yang **tidak** disalin dan tidak dipakai di sini: `install.sh`, `install-standalone.sh`,
  `SKILL.md`. Dashboard tidak memakai cron, venv host, atau `oci_free_tier_report.conf` —
  jadwal ditangani scheduler di dalam app dan setting dikirim lewat environment.

## Perubahan lokal

- Mode senyap (`REPORT_QUIET=1`) juga berlaku saat memakai `--to`: kalau semua aman, hanya `web` yang
  ditulis. `sync-report.sh` akan menimpanya selama perubahan ini belum masuk ke repo asal.

## Kenapa disalin, bukan mount atau submodule

- **Mount dari host** mengharuskan checkout kedua di VM, dan kalau foldernya belum ada Docker
  membuat direktori kosong sehingga app terlihat sehat padahal script tidak ada.
- **Submodule** gagal senyap: `git clone` tanpa `--recurse-submodules` membuat build kehilangan script.
- **Vendor** = satu `git clone`, satu `docker compose up`. File ikut image, jadi tidak bisa hilang.

Ukurannya 73 KB, dan script ini standalone penuh (stdlib + SDK `oci` saja) sehingga tidak
menarik dependensi lain dari repo asalnya.

## Memperbarui

Dari repo ini:

```bash
./sync-report.sh                 # salin dari ../hermes-oci-free-tier-report
./sync-report.sh /path/ke/repo   # atau dari checkout lain
```

Script itu memverifikasi versi dan menjalankan `--check-locale` untuk setiap locale sebelum
menyalin. Setelah itu `docker compose up -d --build` dan cek
`docker compose logs app | grep preflight`.
