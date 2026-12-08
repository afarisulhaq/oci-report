#!/usr/bin/env bash
# Copy the report script + locales from the upstream repo into ./report/.
# Usage: ./sync-report.sh [path-to-hermes-oci-free-tier-report] [--check]
set -euo pipefail

SRC="../hermes-oci-free-tier-report"
CHECK_ONLY=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check) CHECK_ONLY=1; shift ;;
    -h|--help) sed -n '2,3p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) printf 'Opsi tidak dikenal: %s\n' "$1" >&2; exit 2 ;;
    *) SRC="$1"; shift ;;
  esac
done

SRC="${SRC%/}/skills/oci-free-tier-report"
DST="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/report"

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }

[[ -f "$SRC/oci_free_tier_report.py" ]] || die "Tidak ada $SRC/oci_free_tier_report.py"
[[ -d "$SRC/locales" ]] || die "Tidak ada folder $SRC/locales"

PY="$(command -v python3 || true)"
[[ -n "$PY" ]] || die "python3 tidak ditemukan"

new="$("$PY" - "$SRC/oci_free_tier_report.py" <<'EOF'
import pathlib, re, sys
m = re.search(r'^__version__ = "([^"]+)"', pathlib.Path(sys.argv[1]).read_text(), re.M)
print(m.group(1) if m else "unknown")
EOF
)"
[[ "$new" == "unknown" ]] && die "Tidak bisa membaca __version__ dari $SRC/oci_free_tier_report.py"
old="$(sed -n 's/^- Versi tersalin: \*\*\(.*\)\*\*.*/\1/p' "$DST/README.md" 2>/dev/null | head -1 || true)"

say "versi upstream: $new${old:+ (tersalin sekarang: $old)}"

# The script exits 2 at import when the OCI SDK is absent, which also blocks --check-locale.
# Fall back to a structural check here; the strict check runs at image build time.
has_sdk=1
"$PY" -c 'import oci' 2>/dev/null || has_sdk=0

for f in "$SRC"/locales/*.json; do
  code="$(basename "$f" .json)"
  if [[ $has_sdk -eq 1 ]]; then
    "$PY" "$SRC/oci_free_tier_report.py" --check-locale "$code" >/dev/null \
      || die "locale '$code' gagal --check-locale"
    say "locale $code ok"
  else
    "$PY" - "$f" <<'EOF' || die "locale '$code' bukan JSON objek yang valid"
import json, sys
d = json.load(open(sys.argv[1]))
assert isinstance(d, dict) and d, "harus objek JSON yang tidak kosong"
EOF
    say "locale $code: JSON valid (SDK oci tidak ada di host, cek penuh dilakukan saat build image)"
  fi
done

if [[ $CHECK_ONLY -eq 1 ]]; then
  [[ "$new" == "$old" ]] && say "sudah sinkron ($new)" || say "beda: upstream $new, tersalin $old"
  exit 0
fi

install -m 0755 "$SRC/oci_free_tier_report.py" "$DST/oci_free_tier_report.py"
install -m 0644 "$SRC/requirements.txt" "$DST/requirements.txt"
mkdir -p "$DST/locales"
install -m 0644 "$SRC"/locales/*.json "$DST/locales/"

"$PY" - "$DST/README.md" "$new" <<'EOF'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
p.write_text(re.sub(r'^- Versi tersalin: \*\*.*?\*\*', f'- Versi tersalin: **{sys.argv[2]}**', p.read_text(), count=1, flags=re.M))
EOF

say "Tersalin versi $new ke $DST"
say "Berikutnya: docker compose up -d --build"
