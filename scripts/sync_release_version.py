#!/usr/bin/env python3
"""Repair only proven manifest-only version bumps, preserving historical stamps."""
import json
import re
import subprocess
from pathlib import Path

from build_inspector import (ROOT, NAME, RUNTIME_STAMPS, check_runtime_stamps,
                             changelog_section, heading_version, require, runtime_stamp_pattern, version_tuple)
from normalize_manifest import canonical_bytes

UI = ("popup.html", "inspector.html")
STAMP_PATHS = (*RUNTIME_STAMPS, *UI)


def git(root, *args):
    return subprocess.check_output(["git", *args], cwd=root)


def read_manifest(raw):
    data = json.loads(canonical_bytes(raw))
    require(data.get("name") == NAME and data.get("manifest_version") == 3
            and "version_name" not in data, "Unexpected source manifest")
    version_tuple(data.get("version"))
    return data


def repair(root=ROOT):
    root = Path(root)
    manifest = read_manifest((root / "manifest.json").read_bytes())
    target = manifest["version"]
    stamps = {name: (root / name).read_bytes() for name in STAMP_PATHS}
    log_bytes = (root / "CHANGELOG.md").read_bytes()
    log = log_bytes.decode("utf-8-sig")
    try:
        check_runtime_stamps(stamps, target)
        changelog_section(log, target)
        return []
    except ValueError:
        pass

    match = re.search(r"(?m)^##[ \t]+([^\r\n]+)[ \t]*$", log)
    require(match is not None, "Missing previous changelog heading")
    previous = heading_version(match.group(1))
    require(version_tuple(previous) < version_tuple(target),
            "Only forward manifest-only bumps qualify for automatic repair")
    changelog_section(log, previous)
    check_runtime_stamps(stamps, previous)
    tag = "refs/tags/v" + previous
    git(root, "rev-parse", "--verify", tag + "^{commit}")
    git(root, "merge-base", "--is-ancestor", tag, "HEAD")
    require(not git(root, "tag", "--list", "v" + target).strip(),
            "Target tag already exists; refusing automatic version repair")
    changes = git(root, "diff", "--name-only", "-z", tag, "--").split(b"\0")
    require({p for p in changes if p} == {b"manifest.json"},
            "Automatic repair requires only manifest.json to differ from the previous release tag")
    require(not git(root, "ls-files", "--others", "--exclude-standard", "-z"),
            "Untracked files present; refusing automatic version repair")
    baseline = read_manifest(git(root, "show", tag + ":manifest.json"))
    require(baseline["version"] == previous
            and {k: v for k, v in baseline.items() if k != "version"}
            == {k: v for k, v in manifest.items() if k != "version"},
            "Manifest changed beyond the version")
    require(not re.search(r"(?m)^##[ \t]+v?" + re.escape(target) + r"[ \t]*$", log),
            "Target changelog heading already exists")

    updated = {}
    for name, raw in stamps.items():
        result = raw
        if name in RUNTIME_STAMPS:
            for field, template in RUNTIME_STAMPS[name].items():
                old = runtime_stamp_pattern(template, previous).encode()
                # Change only the release version, retaining the source revision.
                previous_bytes = previous.encode()
                target_bytes = target.encode()
                pattern = (rb"(?m)^(\s*const\s+" + re.escape(field.encode())
                           + rb"\s*=\s*['\"])(" + old + rb")(['\"]\s*;)")
                result, n = re.subn(pattern, lambda m: m[1] + m[2].replace(previous_bytes, target_bytes, 1) + m[3], result)
                require(n == 1, f"Unexpected version declaration: {name}: {field}")
        else:
            marker = b'id="version">v' + previous.encode() + b'</small>'
            require(result.count(marker) == 1, f"Unexpected version label: {name}")
            result = result.replace(marker, b'id="version">v' + target.encode() + b'</small>', 1)
        updated[name] = result
    check_runtime_stamps(updated, target)
    prefix = (f"## {target}\n- Synchronize manifest and runtime version stamps; "
              "no diagnostic behavior changes.\n\n").encode()
    bom = b"\xef\xbb\xbf" if log_bytes.startswith(b"\xef\xbb\xbf") else b""
    updated["CHANGELOG.md"] = bom + prefix + log_bytes[len(bom):]
    changelog_section(updated["CHANGELOG.md"].decode("utf-8-sig"), target)
    for name, data in updated.items():
        (root / name).write_bytes(data)
    return list(updated)


if __name__ == "__main__":
    try:
        changed = repair()
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        raise SystemExit(f"Release version synchronization refused: {exc}") from exc
    print("Synchronized: " + ", ".join(changed) if changed else "Release version metadata already consistent.")
