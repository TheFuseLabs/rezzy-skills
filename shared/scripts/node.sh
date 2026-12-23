#!/bin/sh
# Run only after the user accepts the private Node installation.
set -eu
umask 077
case "$(uname -s)-$(uname -m)" in
 Darwin-arm64) target=darwin-arm64; sha=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
 Darwin-x86_64) target=darwin-x64; sha=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
 Linux-aarch64|Linux-arm64) target=linux-arm64; sha=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
 Linux-x86_64) target=linux-x64; sha=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
 *) echo "Unsupported platform" >&2; exit 1 ;;
esac
bin="$HOME/.rezzy/bin"
mkdir -p "$bin"
tmp=$(mktemp -d "$bin/setup.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
name=node-v24.24.0-$target
cd "$tmp"
curl --fail --silent --show-error --max-time 180 "https://nodejs.org/dist/v24.24.0/$name.tar.gz" -o node.tar.gz
if command -v sha256sum >/dev/null; then
  echo "$sha  node.tar.gz" | sha256sum -c -
else
  echo "$sha  node.tar.gz" | shasum -a 256 -c -
fi
tar -xzf node.tar.gz "$name/bin/node"
"$name/bin/node" --version
mv "$name/bin/node" "$bin/node"
