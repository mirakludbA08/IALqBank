#!/usr/bin/env bash
# Uploads a unit video's chapter covers (the video maker's split_unit.py leaves them in out/ as
# unit-chem4-11.1.jpg and so on: each chapter's card) to R2 beside the unit's files, where the notes
# pages and videos.html show them before play (functions/explainer serves explainers/<name>.jpg).
# The files themselves go up with tools/upload-explainers-r2.sh, which also takes each file's cover.
#
#   tools/upload-unit-covers-r2.sh <out folder> <file prefix>
#   tools/upload-unit-covers-r2.sh S:/.../explainers/out unit-chem4
#
# Each upload is noted as "<name><TAB><size>" in out/.r2-uploaded-covers.tsv; a cover already noted
# with the same size is skipped. WRANGLER, BUCKET and JOBS as in upload-explainers-r2.sh.
set -uo pipefail

WRANGLER=${WRANGLER:-D:/cf-tools/node_modules/.bin/wrangler}
BUCKET=${BUCKET:-ialprep-pdfs}
JOBS=${JOBS:-6}

[ $# -eq 2 ] || { sed -n 2,12p "$0"; exit 2; }
out=$1; prefix=$2
log="$out/.r2-uploaded-covers.tsv"; touch "$log"

put() {
  local f=$1 name size
  name=$(basename "$f"); size=$(stat -c %s "$f")
  grep -qxF "$name"$'\t'"$size" "$log" && return 0
  for try in 1 2 3; do
    if "$WRANGLER" r2 object put "$BUCKET/explainers/$name" --file "$f" --content-type image/jpeg --remote >/dev/null 2>&1; then
      printf '%s\t%s\n' "$name" "$size" >> "$log"
      return 0
    fi
    sleep 5
  done
  echo "FAILED $name" >&2
  return 1
}

files=("$out/$prefix"-*.jpg)
echo "${#files[@]} covers"
fail=0
for f in "${files[@]}"; do
  put "$f" &
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n || fail=1; done
done
while [ "$(jobs -rp | wc -l)" -gt 0 ]; do wait -n || fail=1; done
exit $fail
