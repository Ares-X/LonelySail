#!/usr/bin/env bash
# CPU only, no browser. Uses a fresh temporary checkout on an expressly allowed writable computer.
set -euo pipefail
test "$#" -eq 4 || { echo "Usage: bash build-c4.sh STOCK_GIT_ROOT PREPARED_FORMAL_ASSETS_ROOT EXACT_STARTER_GLB NEW_OUTPUT_DIR" >&2; exit 64; }
kit=$(cd -- "$(dirname -- "$0")" && pwd)
source=$(cd -- "$1" && pwd)
assets=$(cd -- "$2" && pwd)
glb=$3
out=$4
test ! -e "$out" && test -f "$glb"
test "$(node --version)" = v24.24.0
test "$(naga --version)" = 30.0.2
sha=c33475df74a1b98bc827370445f5fae5461c9a5a
test "$(git -C "$source" rev-parse "$sha^{tree}")" = 91d71e1c0a3da7b03c65ebf0389298cfa1fee317
test -d "$source/node_modules"
(cd "$kit"; if command -v sha256sum >/dev/null; then sha256sum -c SHA256SUMS; else shasum -a 256 -c SHA256SUMS; fi)
mkdir -- "$out"
out=$(cd -- "$out" && pwd)
if git -C "$out" rev-parse --is-inside-work-tree 2>/dev/null | grep -qx true; then echo "Keep the new output outside every worktree." >&2; exit 64; fi
mkdir -- "$out/refs" "$out/c4" "$out/tmp"
export TMPDIR="$out/tmp"
for dir in A R1 C4; do
 root="$out/source-$dir"
 mkdir -- "$root"
 git -C "$source" archive "$sha" | tar -x -C "$root"
 ln -s "$source/node_modules" "$root/node_modules"
 node "$kit/build-c4.cjs" assets "$assets" "$root"
 case "$dir" in
   A) (cd "$root"; git apply --check "$kit/A.patch"; git apply "$kit/A.patch");;
   R1) (cd "$root"; git apply --check "$kit/B.patch"; git apply "$kit/B.patch");;
   C4) (
      cd "$root"
      for patch in B.patch C-r2-only.patch C3-over-R2.patch; do git apply --check "$kit/$patch"; git apply "$kit/$patch"; done
      git apply --check "$kit/C4-over-C3.patch"
      git apply "$kit/C4-over-C3.patch"
      node "$kit/build-c4.cjs" layout "$root"
      node tools/wgsl-glsl.cjs
   );;
 esac
 case "$dir" in A) dest="$out/refs/A.html";; R1) dest="$out/refs/B.html";; C4) dest="$out/c4/C4.html";; esac
 node "$kit/build-c4.cjs" build "$root" "$dest"
done
cp -- "$glb" "$out/refs/starter.glb"
node "$kit/build-c4.cjs" seal "$kit" "$out/refs" "$out/c4" "$out/source-C4"
MCF_STOCK_SOURCE="$source" MCF_PREFLIGHT_ONLY=1 node "$kit/run-c4-native.cjs" "$out/refs" "$out/c4" "$out/not-created"
printf 'CPU-only staging complete. Native acceptance was not run. Exact private output: %s\n' "$out"
