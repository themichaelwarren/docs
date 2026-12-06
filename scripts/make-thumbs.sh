#!/bin/bash
# Make 480px and 1200px JPEG thumbnails for every image the live site uses and
# put them in R2 at thumbs/<w>/<key without extension>.jpg (see thumb() in
# src/content/util.ts). New admin uploads make their own; run this for images
# added another way. Needs: macOS sips, wrangler logged in.
#   scripts/make-thumbs.sh            # only missing thumbnails
#   scripts/make-thumbs.sh --force    # redo all
set -euo pipefail
MEDIA=https://media.themichaelwarren.com
BUCKET=themichaelwarren-media
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

curl -sf https://themichaelwarren.com/api/content | python3 -c '
import json, sys, urllib.parse
a = json.load(sys.stdin); out = set()
def walk(o):
    if isinstance(o, dict): [walk(v) for v in o.values()]
    elif isinstance(o, list): [walk(v) for v in o]
    elif isinstance(o, str) and o.startswith("https://media.themichaelwarren.com/") and "/thumbs/" not in o \
         and o.lower().rsplit(".", 1)[-1] in ("jpg", "jpeg", "png", "gif", "webp", "heic"):
        out.add(urllib.parse.unquote(o.split(".com/", 1)[1]))
walk(a); print("\n".join(sorted(out)))' | while IFS= read -r key; do
  for w in 480 1200; do
    tkey="thumbs/$w/${key%.*}.jpg"
    turl="$MEDIA/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$tkey")"
    if [ "${1:-}" != "--force" ] && curl -sfI "$turl" >/dev/null; then echo "have $tkey"; continue; fi
    src="$WORK/src"; out="$WORK/out.jpg"
    curl -sf "$MEDIA/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$key")" -o "$src"
    max=$(sips -g pixelWidth -g pixelHeight "$src" | awk '/pixel/{print $2}' | sort -n | tail -1)
    if [ "$max" -gt "$w" ]; then sips -Z "$w" -s format jpeg -s formatOptions 82 "$src" --out "$out" >/dev/null
    else sips -s format jpeg -s formatOptions 82 "$src" --out "$out" >/dev/null; fi
    npx wrangler r2 object put "$BUCKET/$tkey" --file "$out" --content-type image/jpeg \
      --cache-control "public, max-age=31536000, immutable" --remote >/dev/null
    echo "made $tkey ($(du -k "$out" | cut -f1) KB)"
  done
done
