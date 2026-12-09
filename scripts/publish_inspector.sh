#!/usr/bin/env bash
# Publish only previously validated current-main artifacts. No source edits.
set -euo pipefail
version="$(python3 scripts/build_inspector.py --version)"
tag="v$version"
head="$(git rev-parse HEAD)"
[[ "$GITHUB_REF" == "refs/heads/main" && "$head" == "$GITHUB_SHA" ]]
current_main() {
  local remote
  if ! remote="$(timeout 60s git ls-remote origin refs/heads/main)"; then
    echo "::error::Unable to verify remote main."
    exit 1
  fi
  [[ -n "$remote" ]] || { echo "::error::Remote main is missing."; exit 1; }
  [[ "${remote%%$'\t'*}" == "$head" ]]
}
if ! current_main; then
  echo "::notice::A newer main commit superseded this build."
  exit 0
fi
timeout 120s git fetch origin --tags --force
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
stable_status="$(python3 scripts/github_read.py release-status "$GITHUB_REPOSITORY" "$tag")"
if [[ -z "$tag_head" ]]; then
  [[ "$stable_status" == "missing" ]] || { echo "::error::Release exists without matching Git tag."; exit 1; }
  gh release create "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt \
    --target "$head" --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
else
  # Same-version rebuilds are permitted on latest main only.
  if [[ "$stable_status" == "exists" ]]; then
    gh release upload "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt --clobber
    gh release edit "$tag" --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
  elif [[ "$stable_status" == "missing" ]]; then
    gh release create "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt \
      --verify-tag --title "SpicyChat Inspector $tag" --notes-file dist/RELEASE-NOTES.md --latest
  else
    echo "::error::Unexpected stable release status."
    exit 1
  fi
  if [[ "$tag_head" != "$head" ]]; then
    git push --force-with-lease="refs/tags/$tag:$(git rev-parse "refs/tags/$tag")" origin "$head:refs/tags/$tag"
  fi
fi
python3 scripts/github_read.py verify-assets "$GITHUB_REPOSITORY" "$tag" "$chrome" "$firefox" dist/SHA256SUMS.txt
actual_tag="$(timeout 60s git ls-remote origin "refs/tags/$tag" "refs/tags/$tag^{}" | tail -n 1)"
[[ "${actual_tag%%$'\t'*}" == "$head" ]] || { echo "::error::Published tag does not match source."; exit 1; }
# Rolling development snapshot uses the same verified browser packages.
if ! current_main; then
  echo "::notice::A newer main commit superseded rolling development publication."
  exit 0
fi
cp "$chrome" dist/spicychat-inspector-dev-chrome.zip
cp "$firefox" dist/spicychat-inspector-dev-firefox.zip
(cd dist && sha256sum spicychat-inspector-dev-chrome.zip spicychat-inspector-dev-firefox.zip > DEV-SHA256SUMS.txt)
printf 'Rolling development snapshot of Inspector %s.\n\nSource: %s\n\nFor normal installs use the stable release.\n' "$version" "$head" > dist/DEV-NOTES.md
dev_status="$(python3 scripts/github_read.py release-status "$GITHUB_REPOSITORY" dev-build)"
dev_raw="$(git rev-parse -q --verify refs/tags/dev-build || true)"
git push --force-with-lease="refs/tags/dev-build:$dev_raw" origin "$head:refs/tags/dev-build"
if [[ "$dev_status" == "exists" ]]; then
  gh release upload dev-build dist/spicychat-inspector-dev-chrome.zip dist/spicychat-inspector-dev-firefox.zip dist/DEV-SHA256SUMS.txt --clobber
  gh release edit dev-build --title "Development build" --notes-file dist/DEV-NOTES.md --prerelease --latest=false
elif [[ "$dev_status" == "missing" ]]; then
  gh release create dev-build dist/spicychat-inspector-dev-chrome.zip dist/spicychat-inspector-dev-firefox.zip dist/DEV-SHA256SUMS.txt \
    --verify-tag --title "Development build" --notes-file dist/DEV-NOTES.md --prerelease --latest=false
else
  echo "::error::Unexpected development release status."
  exit 1
fi
python3 scripts/github_read.py verify-assets "$GITHUB_REPOSITORY" dev-build dist/spicychat-inspector-dev-chrome.zip dist/spicychat-inspector-dev-firefox.zip dist/DEV-SHA256SUMS.txt
