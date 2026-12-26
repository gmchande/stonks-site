#!/usr/bin/env bash
# The README, marketplace and share.png use the same 3200 x 1600 picture.
# GRABS comes from test/qml/readme.sh --marketplace 4 GRABS.
set -euo pipefail
[[ $# == 2 || ( $# == 3 && $3 == single ) ]] || { echo "usage: tools/render-preview.sh GRABS OUT [single]" >&2; exit 2; }
grabs=$(cd "$1" && pwd)
out=$(realpath -m "$2")
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -r "$root"' EXIT
ln -s "$PWD" "$root/site"
ln -s "$grabs" "$root/grabs"
ln -s /usr/share/omarchy/themes/tokyo-night/backgrounds/4-sunset-lake.webp "$root/wall.webp"
page=watchlist-card.html
if [[ ${3:-} == single ]]; then
  page=preview-card.html?single
elif [[ -e "$grabs/companion.png" || -e "$grabs/pair-strip.png" ]]; then
  page=preview-card.html
fi
tools/shoot.sh "$root" "site/tools/$page" 1600 800 2 "$root/card.png"
magick "$root/card.png" -strip -dither None -colors 256 "PNG8:$out"
magick identify "$out"
