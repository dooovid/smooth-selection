#!/bin/bash
# Renders the logo, dev/icon.svg, with headless Chrome into the extension's
# icons, icons/{16,32,48,128}.png, and the Chrome Web Store icon,
# dev/store/icon-128.png.
#
#   smooth-selection/dev/render-icons.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp dev/icon.svg "$TMP/icon.svg"
mkdir -p icons dev/store

# render <image size> <logo size> <file>: the logo in the middle of a
# transparent image.
render() {
  local size=$1 logo=$2 out=$3
  local pad=$(( (size - logo) / 2 ))
  cat > "$TMP/page.html" <<EOF
<!doctype html><html><head><style>html,body{margin:0;background:transparent}img{display:block;width:${logo}px;height:${logo}px;margin:${pad}px}</style></head>
<body><img src="icon.svg"></body></html>
EOF
  "$CHROME" --headless --disable-gpu --hide-scrollbars --no-first-run \
    --user-data-dir="$TMP/profile" --force-device-scale-factor=1 \
    --default-background-color=00000000 --window-size="$size,$size" \
    --screenshot="$PWD/$out" "file://$TMP/page.html" >/dev/null 2>&1
}

for size in 16 32 48 128; do
  render "$size" "$size" "icons/$size.png"
done
# The store asks for 96x96 of artwork in a 128x128 image, the rest transparent.
render 128 96 dev/store/icon-128.png
file icons/*.png dev/store/icon-128.png
