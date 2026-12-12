#!/bin/bash
# Zips the extension for the Chrome Web Store as
# dev/store/smooth-selection-<version>.zip, with manifest.json at the root of
# the zip. Upload that file in the developer dashboard. The version comes from
# manifest.json.
#
#   dev/package.sh
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./manifest.json').version")
ZIP="dev/store/smooth-selection-$VERSION.zip"
rm -f "$ZIP"

# Only what the extension runs: no dev/, README, LICENSE or dotfiles. -X leaves
# out macOS extended attributes.
zip -X -q "$ZIP" manifest.json background.js content.js popup.html popup.css ui.js popup.js icons/16.png icons/32.png icons/48.png icons/128.png

# Not grep -q: it stops reading at the first match, unzip dies writing the rest
# of the listing, and pipefail reported a fine zip as broken.
unzip -Z1 "$ZIP" | grep -x 'manifest.json' >/dev/null || { echo "manifest.json isn't at the zip's root" >&2; exit 1; }
unzip -l "$ZIP"
echo "Built $ZIP"
