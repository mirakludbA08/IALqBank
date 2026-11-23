#!/usr/bin/env bash
# Uploads explainer videos and their cover pictures to the Cloudflare R2 bucket the site plays them
# from (functions/explainer reads explainers/<id>.mp4 and .jpg and serves them at /explainer/...).
# Make the covers first with the video maker's make_posters.py (out/<id>.jpg beside each video).
#
#   tools/upload-explainers-r2.sh <out folder or file.mp4>...
#   tools/upload-explainers-r2.sh D:/IALqBank_D/explainers/out
#
# Each upload is noted as "<id><TAB><size>" in out/.r2-uploaded.tsv (the folder the video came
# from), which tools/build-explainers.py reads to decide which videos the notes may show; a video
# already noted with the same size is skipped, so an interrupted run can be started again and a
# remade video (new size) goes up again. FORCE=1 uploads everything given. After uploading, run
# tools/build-explainers.py <explainers folder> and push data/explainers.json.
#
# Needs wrangler signed in to the Cloudflare account (wrangler login).
#   WRANGLER  path to wrangler          default D:/cf-tools/node_modules/.bin/wrangler
#   BUCKET    R2 bucket name             default ialprep-pdfs (the one bound to the site as PDFS)
#   JOBS      uploads at the same time   default 4
set -uo pipefail

WRANGLER=${WRANGLER:-D:/cf-tools/node_modules/.bin/wrangler}
BUCKET=${BUCKET:-ialprep-pdfs}
JOBS=${JOBS:-4}
FORCE=${FORCE:-0}

[ $# -ge 1 ] || { sed -n 2,18p "$0"; exit 2; }

files=()
for a in "$@"; do
  # *.tmp.mp4 are make_small.py's half-written encodes, never a finished video
  if [ -d "$a" ]; then for f in "$a"/*.mp4; do [ -f "$f" ] && [[ $f != *.tmp.mp4 ]] && files+=("$f"); done
  elif [ -f "$a" ]; then files+=("$a")
  else echo "not found: $a" >&2; exit 2; fi
done

put() {
  local f=$1 name id size log
  name=$(basename "$f"); id=${name%.mp4}; size=$(stat -c %s "$f")
  log="$(dirname "$f")/.r2-uploaded.tsv"; touch "$log"
  [[ $name =~ ^[a-z]+-[A-Za-z0-9.-]+\.mp4$ ]] || { echo "SKIPPED (name the site cannot serve): $name" >&2; return 1; }
  if [ "$FORCE" != 1 ] && grep -qxF "$id"$'\t'"$size" "$log"; then return 0; fi
  local jpg="${f%.mp4}.jpg"
  [ -f "$jpg" ] || { echo "SKIPPED (no cover yet, run make_posters.py): $name" >&2; return 1; }
  for try in 1 2 3; do
    if "$WRANGLER" r2 object put "$BUCKET/explainers/$id.jpg" --file "$jpg" --content-type image/jpeg --remote >/dev/null 2>&1 &&
       "$WRANGLER" r2 object put "$BUCKET/explainers/$name" --file "$f" --content-type video/mp4 --remote >/dev/null 2>&1; then
      printf '%s\t%s\n' "$id" "$size" >> "$log"
      return 0
    fi
    sleep 5
  done
  echo "FAILED $name" >&2
  return 1
}

echo "${#files[@]} videos"
fail=0
for f in "${files[@]}"; do
  put "$f" &
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n || fail=1; done
done
while [ "$(jobs -rp | wc -l)" -gt 0 ]; do wait -n || fail=1; done
exit $fail
