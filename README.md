# SpicyChat Inspector

[Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/spicychat-inspector/) · [GitHub releases](https://github.com/drachescript/spicychat-inspector/releases)

## GitHub builds and releases

Pushes to `main` and manually dispatched runs on `main` validate JavaScript, build and check Chrome and Firefox ZIPs, run Firefox lint, and upload the validated artifacts. Only a successful current-main build may publish. Pull requests are validation-only.

The canonical release version is `manifest.json`'s `version`, with a matching newest section in `CHANGELOG.md`. A new version creates its stable release. A same-version push replaces the current version's assets and updates its tag; older versions are never renamed or rebuilt. Both downloads and SHA-256 checksums are published alongside the version's changelog section. A rolling `dev-build` prerelease publishes the same validated snapshot with dev filenames; it is not a separate extension identity.

The automated Python builder mirrors the local BAT package selection, Firefox manifest conversion (existing AMO ID, desktop and Android 142+), and reviewed attribution fixes. It refuses changed attribution patterns or unreviewed background import ordering rather than shipping an unverified conversion. The original local BAT tools remain independent and unchanged.

To build locally from a clean checkout with Python 3: `python3 scripts/build_inspector.py`. Output is written to `dist/`. GitHub ZIPs are unsigned browser-extension packages, not automatic Chrome Web Store or AMO submissions.

### Manifest formatting

CI normalizes valid manifest JSON to UTF-8 without BOM, two-space indentation and LF with one final newline before validation. The tested repair is committed to main, then a fresh build is dispatched before publishing. Run `python3 scripts/normalize_manifest.py` locally or use `--check` to verify. Invalid or ambiguous JSON is rejected; no permissions, version, fields or array ordering are guessed or changed. The local BAT builders remain unchanged.

### CI-only tests

Keep `scripts/diagnostic-reporting.test.cjs`, `scripts/test_build_inspector.py` and `scripts/test_normalize_manifest.py` in source control. These offline regression tests are required by the release workflow but are excluded from both browser packages. Run the diagnostic suite locally with `node --test scripts/diagnostic-reporting.test.cjs`. The old standalone `tests/` folder is not needed.
