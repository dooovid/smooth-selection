#!/bin/bash
# Renders dev/icon.svg into icons/{16,32,48,128}.png with headless Chrome.
#
#   smooth-selection/dev/render-icons.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp dev/icon.svg "$TMP/icon.svg"
mkdir -p icons
for size in 16 32 48 128; do
  cat > "$TMP/icon-$size.html" <<EOF
<!doctype html><html><head><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style></head>
<body><img src="icon.svg"></body></html>
EOF
  "$CHROME" --headless --disable-gpu --hide-scrollbars --no-first-run \
    --user-data-dir="$TMP/profile" --force-device-scale-factor=1 \
    --default-background-color=00000000 --window-size="$size,$size" \
    --screenshot="$PWD/icons/$size.png" "file://$TMP/icon-$size.html" >/dev/null 2>&1
done
file icons/*.png
