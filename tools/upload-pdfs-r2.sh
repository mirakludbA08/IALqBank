#!/usr/bin/env bash
# Uploads PDFs to the Cloudflare R2 bucket the site serves them from (functions/paper-pdf reads
# <release>/<file>.pdf from it at /paper-pdf/<release>/<file>.pdf). Replaces the GitHub release
# uploads (the old tools/papers/upload-releases.sh and `gh release upload bank-<subject>`).
#
#   tools/upload-pdfs-r2.sh <release> <file.pdf or folder>...
#   tools/upload-pdfs-r2.sh papers-physics D:/IALqBank_D/_release/physics
#   tools/upload-pdfs-r2.sh bank-maths bank-pdfs-preview/bank-maths/maths-unit-p1-questions.pdf
#
# <release> is one of papers-<subject> or bank-<subject> (the names functions/paper-pdf accepts).
# A folder uploads every .pdf in it. Each upload is noted with its size in R2_LOG; a file already
# noted with the same size is skipped, so an interrupted run can be started again. FORCE=1 uploads
# everything given. A rebuilt bank PDF normally has a new size (the site's ?v= links use it).
#
# Needs wrangler signed in to the Cloudflare account (wrangler login).
#   WRANGLER  path to wrangler          default D:/cf-tools/node_modules/.bin/wrangler
#   BUCKET    R2 bucket name             default ialprep-pdfs
#   R2_LOG    upload log                 default D:/ialprep-pdfs/.r2-uploaded.tsv
#   JOBS      uploads at the same time   default 6
set -uo pipefail

WRANGLER=${WRANGLER:-D:/cf-tools/node_modules/.bin/wrangler}
BUCKET=${BUCKET:-ialprep-pdfs}
R2_LOG=${R2_LOG:-D:/ialprep-pdfs/.r2-uploaded.tsv}
JOBS=${JOBS:-6}
FORCE=${FORCE:-0}

[ $# -ge 2 ] || { sed -n 2,20p "$0"; exit 2; }
release=$1; shift
[[ $release =~ ^(papers|bank)-(physics|chemistry|biology|maths)$ ]] || { echo "unknown release: $release" >&2; exit 2; }
mkdir -p "$(dirname "$R2_LOG")"; touch "$R2_LOG"

files=()
for a in "$@"; do
  if [ -d "$a" ]; then for f in "$a"/*.pdf; do [ -f "$f" ] && files+=("$f"); done
  elif [ -f "$a" ]; then files+=("$a")
  else echo "not found: $a" >&2; exit 2; fi
done

put() {
  local f=$1 name size key
  name=$(basename "$f"); size=$(stat -c %s "$f"); key="$release/$name"
  [[ $name =~ ^[A-Za-z0-9_.-]+\.pdf$ ]] || { echo "SKIPPED (name the site cannot serve): $key" >&2; return 1; }
  if [ "$FORCE" != 1 ] && grep -qxF "$key"$'\t'"$size" "$R2_LOG"; then return 0; fi
  for try in 1 2 3; do
    if "$WRANGLER" r2 object put "$BUCKET/$key" --file "$f" --content-type application/pdf --remote >/dev/null 2>&1; then
      printf '%s\t%s\n' "$key" "$size" >> "$R2_LOG"
      return 0
    fi
    sleep 5
  done
  echo "FAILED $key" >&2
  return 1
}

echo "$release: ${#files[@]} files"
fail=0
for f in "${files[@]}"; do
  put "$f" &
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n || fail=1; done
done
while [ "$(jobs -rp | wc -l)" -gt 0 ]; do wait -n || fail=1; done
done_n=$(grep -c "^$release/" "$R2_LOG")
echo "$release: $done_n files in the upload log"
exit $fail
