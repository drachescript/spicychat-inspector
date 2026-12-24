#!/usr/bin/env python3
"""Build Inspector Chrome and Firefox ZIPs without modifying source files."""
import hashlib
import json
import re
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
NAME = "SpicyChat Inspector"
TOP_SUFFIXES = {".js", ".css", ".html"}
DOCS = {"CHANGELOG.md", "LICENSE", "THIRD-PARTY-NOTICES.md"}
FOLDERS = {"icons", "_locales", "assets", "content", "background", "shared", "popup", "settings"}
RUNTIME_SUFFIXES = TOP_SUFFIXES | {".json", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".txt", ".md"}
EXCLUDED_DIRS = {"node_modules", ".git", ".github", "test", "tests", "docs", "bat", "dev_build", "build"}
REQUIRED = {
    "manifest.json", "CHANGELOG.md", "LICENSE", "background.js", "bridge.js", "content.js",
    "popup.html", "popup.js", "inspector.html", "inspector.js", "diagnostic-extensions.js",
    "changelog.html", "changelog.js", "ui.css", "sct.html", "sct.css", "sct-core.js",
    "sct-content.js", "sct-direct.js", "sct-store.js", "sct-transport.js", "sct-ui.js", "sct-worker.js",
}
PATCHES = (
    ("background.js", "if (raw.startsWith('chrome-extension://'))", r"if (/^(?:chrome|moz)-extension:\/\//i.test(raw))"),
    ("content.js", r"if (/chrome-extension:\/\//i.test(stack))", r"if (/(?:chrome|moz)-extension:\/\//i.test(stack))"),
    ("content.js", r"if (/^chrome-extension:\/\//i.test(src))", r"if (/^(?:chrome|moz)-extension:\/\//i.test(src))"),
    ("content.js", 'src.includes(' + chr(96) + 'chrome-extension://$' + '{chrome.runtime.id}/' + chr(96) + ')', "src.startsWith(chrome.runtime.getURL(''))"),
)
FIREFOX = {
    "gecko": {"id": "spicychat-inspector@drache.uk", "strict_min_version": "142.0",
              "data_collection_permissions": {"required": ["none"]}},
    "gecko_android": {"strict_min_version": "142.0"},
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version_tuple(value):
    require(isinstance(value, str) and re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", value),
            f"Noncanonical version: {value!r}")
    parts = tuple(map(int, value.split(".")))
    require(any(parts) and max(parts) <= 65535, f"Invalid browser version: {value}")
    return parts


def heading_version(value):
    # The browser manifest remains strictly numeric; release notes may use v.
    return value.strip().removeprefix("v")


def changelog_section(data, version):
    matches = list(re.finditer(r"(?m)^##[ \t]+([^\r\n]+)[ \t]*$", data))
    require(matches and heading_version(matches[0].group(1)) == version, "Latest changelog section does not match manifest")
    require(sum(heading_version(m.group(1)) == version for m in matches) == 1, "Missing or duplicate current changelog heading")
    section = data[matches[0].start():matches[1].start() if len(matches) > 1 else len(data)].strip()
    require(len(section.splitlines()) > 1, "Empty current changelog section")
    return section + "\n"


RUNTIME_STAMPS = {
    "content.js": {"INSPECTOR_VERSION": "{version}", "INSPECTOR_CONTENT_BUILD": "sci-content-{version}-source-v1"},
    "bridge.js": {"BRIDGE_VERSION": "{version}", "BRIDGE_BUILD": "sci-bridge-{version}-source-v1"},
    "background.js": {"RECEIVER_VERSION": "{version}", "RECEIVER_BUILD": "sci-receiver-{version}-source-v1"},
    "diagnostic-runtime-version.js": {"EXPORTER_VERSION": "{version}"},
}


def runtime_stamp_pattern(template, version):
    expected = re.escape(template.format(version=version))
    # A source build revision is independent of the browser release version.
    # Accept a positive canonical revision, never an arbitrary build identifier.
    if template.endswith("-source-v1"):
        expected = expected[:-1] + r"[1-9][0-9]*"
    return expected


def check_runtime_stamps(files, version):
    """Reject source or packaged runtime/manifest mismatches before publishing."""
    for name, fields in RUNTIME_STAMPS.items():
        require(name in files, f"Missing runtime version source: {name}")
        source = files[name].decode("utf-8-sig")
        for field, template in fields.items():
            pattern = r"(?m)^\s*const\s+" + re.escape(field) + r"\s*=\s*(['\"])([^'\"\r\n]+)\1\s*;"
            found = re.findall(pattern, source)
            require(len(found) == 1 and re.fullmatch(runtime_stamp_pattern(template, version), found[0][1]) is not None,
                    f"Runtime version mismatch: {name}: {field}")
    for name in ("popup.html", "inspector.html"):
        require(name in files, f"Missing runtime version UI: {name}")
        found = re.findall(r'id="version">v([^<]+)</small>', files[name].decode("utf-8-sig"))
        require(found == [version], f"Runtime version mismatch: {name}: version label")


def source_version(root=ROOT):
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8-sig"))
    require(manifest.get("name") == NAME and manifest.get("manifest_version") == 3, "Unexpected source manifest")
    version = manifest.get("version")
    version_tuple(version)
    require("version_name" not in manifest, "manifest.version is the only release version")
    require(manifest.get("background", {}).get("service_worker") == "background.js", "Unreviewed background worker layout")
    check_runtime_stamps({name: (root / name).read_bytes() for name in (*RUNTIME_STAMPS, "popup.html", "inspector.html")}, version)
    return manifest, changelog_section((root / "CHANGELOG.md").read_text(encoding="utf-8-sig"), version)


def junk(name):
    return bool(re.search(r"(?:\.inc\.js|\.bak|\.tmp|\.log|\.zip|\.orig|\.old|~)$|\.before[-_][^/\\]+$", name, re.I))


def allowed(rel):
    p = PurePosixPath(rel)
    if p.is_absolute() or "\\" in rel or ".." in p.parts or junk(p.name):
        return False
    if len(p.parts) == 1:
        return p.name == "manifest.json" or p.name in DOCS or p.suffix.lower() in TOP_SUFFIXES
    return (p.parts[0] in FOLDERS and not any(x.lower() in EXCLUDED_DIRS for x in p.parts[1:-1])
            and p.suffix.lower() in RUNTIME_SUFFIXES)


def source_files(root):
    files = {}
    candidates = list(root.iterdir())
    for name in sorted(FOLDERS):
        directory = root / name
        if directory.is_dir():
            require(not directory.is_symlink(), f"Symlink runtime directory: {name}")
            candidates.extend(directory.rglob("*"))
    for p in candidates:
        rel = p.relative_to(root).as_posix()
        if p.is_file() and allowed(rel):
            require(not any((root / Path(*PurePosixPath(rel).parts[:i])).is_symlink()
                            for i in range(1, len(PurePosixPath(rel).parts) + 1)), f"Symlink asset: {rel}")
            files[rel] = p.read_bytes()
    require(REQUIRED <= files.keys(), f"Missing runtime files: {sorted(REQUIRED - files.keys())}")
    return files


def variant(files, source, target):
    files = dict(files)
    manifest = json.loads(json.dumps(source))
    if target == "chrome":
        manifest.pop("browser_specific_settings", None)
    elif target == "firefox":
        worker = manifest["background"]["service_worker"]
        require(not re.search(r"\bimportScripts\s*\(", files[worker].decode("utf-8-sig")),
                "Firefox background import ordering needs review")
        manifest["background"] = {"scripts": [worker]}
        manifest["browser_specific_settings"] = FIREFOX
        for path, old, new in PATCHES:
            raw = files[path].decode("utf-8-sig")
            require(old in raw or new in raw, f"Firefox attribution pattern changed: {path}: {old}")
            if old in raw:
                files[path] = raw.replace(old, new).encode("utf-8")
    else:
        raise ValueError(f"Unknown target: {target}")
    files["manifest.json"] = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode()
    return files


def references(manifest, files):
    refs = set()
    bg = manifest.get("background", {})
    if bg.get("service_worker"):
        refs.add(bg["service_worker"])
    refs.update(bg.get("scripts", []))
    action = manifest.get("action", {})
    for item in (action.get("default_popup"), manifest.get("options_page"), manifest.get("options_ui", {}).get("page")):
        if item:
            refs.add(item)
    for icons in (manifest.get("icons", {}), action.get("default_icon", {})):
        refs.update([icons] if isinstance(icons, str) else icons.values())
    for entry in manifest.get("content_scripts", []):
        refs.update(entry.get("js", []))
        refs.update(entry.get("css", []))
    for entry in manifest.get("web_accessible_resources", []):
        refs.update(entry.get("resources", []))
    for name, raw in files.items():
        if not name.endswith(".html"):
            continue
        for ref in re.findall(r"""(?is)<(?:script|link|a)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']""", raw.decode("utf-8-sig")):
            u = urlsplit(ref)
            if u.scheme or u.netloc or not u.path:
                continue
            require(not u.path.startswith("/") and ".." not in PurePosixPath(u.path).parts, f"Unsafe HTML asset: {ref}")
            refs.add(str(PurePosixPath(name).parent / u.path))
    return refs


def verify(path, version, target, expected=None):
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        require(len(names) == len(set(names)) and all(allowed(n) for n in names), "Unsafe, duplicate or unapproved ZIP asset")
        require(z.testzip() is None, "ZIP integrity failure")
        files = {n: z.read(n) for n in names}
    require(REQUIRED <= files.keys(), "Incomplete Inspector ZIP")
    from normalize_manifest import canonical_bytes
    require(files["manifest.json"] == canonical_bytes(files["manifest.json"]), "ZIP manifest formatting is not canonical")
    manifest = json.loads(files["manifest.json"])
    require(manifest.get("version") == version and manifest.get("name") == NAME and manifest.get("manifest_version") == 3,
            "ZIP identity or version mismatch")
    require("version_name" not in manifest, "Unexpected version alias")
    check_runtime_stamps(files, version)
    require(references(manifest, files) <= files.keys(), f"Missing references: {sorted(references(manifest, files) - files.keys())}")
    if target == "chrome":
        require(manifest.get("background") == {"service_worker": "background.js"} and "browser_specific_settings" not in manifest, "Invalid Chromium manifest")
    else:
        require(manifest.get("background") == {"scripts": ["background.js"]} and manifest.get("browser_specific_settings") == FIREFOX,
                "Firefox manifest or Android compatibility mismatch")
        for name, old, new in PATCHES:
            require(new in files[name].decode("utf-8-sig") and old not in files[name].decode("utf-8-sig"), f"Missing Firefox attribution fix: {name}")
    if expected is not None:
        require(files == expected, "Packaged bytes differ from reviewed build")
    print(f"Verified {path.name}: {len(names)} files")


def build(root=ROOT, output=None):
    source, notes = source_version(root)
    version = source["version"]
    output = output or root / "dist"
    output.mkdir(parents=True, exist_ok=True)
    files = source_files(root)
    packages = []
    for target in ("chrome", "firefox"):
        data = variant(files, source, target)
        path = output / f"spicychat-inspector-v{version}-{target}.zip"
        with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as z:
            for name, raw in sorted(data.items()):
                # Fixed metadata produces reproducible archives across CI runs.
                entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, raw, compress_type=zipfile.ZIP_DEFLATED)
        verify(path, version, target, data)
        packages.append(path)
    (output / "SHA256SUMS.txt").write_text("".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in packages), encoding="utf-8")
    (output / "RELEASE-NOTES.md").write_text(notes, encoding="utf-8")
    return version


if __name__ == "__main__":
    if sys.argv[1:] == ["--version"]:
        print(source_version()[0]["version"])
    elif not sys.argv[1:]:
        print("Inspector release prepared:", build())
    else:
        raise SystemExit("Usage: build_inspector.py [--version]")
