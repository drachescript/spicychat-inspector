#!/usr/bin/env bash
# Publish only previously validated current-main artifacts. No source edits.
set -euo pipefail
version="$(python3 scripts/build_inspector.py --version)"
tag="v$version"
head="$(git rev-parse HEAD)"
[[ "$GITHUB_REF" == "refs/heads/main" && "$head" == "$GITHUB_SHA" ]]
current_main() {
  [[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq '.object.sha')" == "$head" ]]
}
if ! current_main; then
  echo "::notice::A newer main commit superseded this build."
  exit 0
fi
git fetch origin --tags --force
# Compare numeric tags, including historical padded tags; never downgrade.
python3 - "$version" <<'PY'
import re, subprocess, sys
current = tuple(map(int, sys.argv[1].split("."))
)
for tag in subprocess.check_output(["git", "tag", "--list"], text=True).splitlines():
    if re.fullmatch(r"v\d+\.\d+\.\d+", tag) and tuple(map(int, tag[1:].split("."))) > current:
        raise SystemExit(f"Refusing to publish {sys.argv[1]} behind {tag}")
PY
(
  cd dist
  sha256sum --check SHA256SUMS.txt
)
chrome="dist/spicychat-inspector-v$version-chrome.zip"
firefox="dist/spicychat-inspector-v$version-firefox.zip"
[[ -s "$chrome" && -s "$firefox" && -s dist/RELEASE-NOTES.md ]]
# Determine whether the version tag exists before touching either release.
tag_head="$(git rev-parse -q --verify "refs/tags/$tag^{commit}" || true)"
# Stable publication only after the full build; never mutate another version.
if ! current_main; then
  echo "::notice::A newer main commit superseded this build."
  exit 0
fi
if [[ -z "$tag_head" ]]; then
  gh release create "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt \
    --target "$head" --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
else
  # Same-version rebuilds are permitted on latest main only.
  if gh release view "$tag" >/dev/null 2>&1; then
    gh release upload "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt --clobber
    gh release edit "$tag" --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
  else
    gh release create "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt \
      --verify-tag --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
  fi
  if [[ "$tag_head" != "$head" ]]; then
    git push --force-with-lease="refs/tags/$tag:$(git rev-parse "refs/tags/$tag")" origin "$head:refs/tags/$tag"
  fi
fi
gh release view "$tag" --json assets --jq '.assets[].name' | sort > /tmp/inspector-release-assets
for asset in "$(basename "$chrome")" "$(basename "$firefox")" SHA256SUMS.txt; do
  grep -Fx "$asset" /tmp/inspector-release-assets
done
# Rolling development snapshot uses the same verified browser packages.
if ! current_main; then
  echo "::notice::A newer main commit superseded rolling development publication."
  exit 0
fi
cp "$chrome" dist/spicychat-inspector-dev-chrome.zip
cp "$firefox" dist/spicychat-inspector-dev-firefox.zip
(cd dist && sha256sum spicychat-inspector-dev-chrome.zip spicychat-inspector-dev-firefox.zip > DEV-SHA256SUMS.txt)
printf 'Rolling development snapshot of Inspector %s.\n\nSource: %s\n\nFor normal installs use the stable release.\n' "$version" "$head" > dist/DEV-NOTES.md
git push origin "+$head:refs/tags/dev-build"
if gh release view dev-build >/dev/null 2>&1; then
  gh release upload dev-build dist/spicychat-inspector-dev-chrome.zip dist/spicychat-inspector-dev-firefox.zip dist/DEV-SHA256SUMS.txt --clobber
  gh release edit dev-build --title "Development build" --notes-file dist/DEV-NOTES.md --prerelease --latest=false
else
  gh release create dev-build dist/spicychat-inspector-dev-chrome.zip dist/spicychat-inspector-dev-firefox.zip dist/DEV-SHA256SUMS.txt \
    --verify-tag --title "Development build" --notes-file dist/DEV-NOTES.md --prerelease --latest=false
fi
