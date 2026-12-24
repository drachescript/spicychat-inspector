#!/usr/bin/env python3
import tempfile
import unittest
from pathlib import Path
from build_inspector import allowed, build, changelog_section, source_version, version_tuple, variant, check_runtime_stamps, RUNTIME_STAMPS, ROOT


class ReleaseTests(unittest.TestCase):
    def test_versions(self):
        self.assertEqual(version_tuple("0.1.22"), (0, 1, 22))
        for value in ("0.1.022", "v0.1.22", "0.0.0", "1.2.3.4", "1.2.65536"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                version_tuple(value)

    def test_changelog(self):
        self.assertEqual(changelog_section("## 0.1.22\n- current\n\n## 0.1.21\n- old\n", "0.1.22"), "## 0.1.22\n- current\n")
        self.assertEqual(changelog_section("## v0.1.22\n- current\n", "0.1.22"), "## v0.1.22\n- current\n")
        for value in ("## 0.1.21\n- old", "## 0.1.22\n", "## 0.1.22\n- a\n## 0.1.22\n- b", "## v0.1.22\n- a\n## 0.1.22\n- b"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                changelog_section(value, "0.1.22")

    def test_package_hygiene(self):
        for name in ("bat/build.bat", "scripts/build_inspector.py", "README.md", "Icon.png", "sct-event-schema.json", "../a.js", "assets/tests/a.js", "old.inc.js"):
            self.assertFalse(allowed(name), name)
        for name in ("manifest.json", "background.js", "LICENSE", "assets/icon.png", "icons/a.svg"):
            self.assertTrue(allowed(name), name)

    def test_runtime_source_version_guard(self):
        version = source_version(ROOT)[0]["version"]
        files = {name: (ROOT / name).read_bytes() for name in (*RUNTIME_STAMPS, "popup.html", "inspector.html")}
        check_runtime_stamps(files, version)
        for name in files:
            with self.subTest(name=name), self.assertRaises(ValueError):
                modified = dict(files)
                modified[name] = modified[name].replace(version.encode(), b"9.9.9")
                check_runtime_stamps(modified, version)

    def test_source_revision_guard(self):
        version = source_version(ROOT)[0]["version"]
        files = {name: (ROOT / name).read_bytes() for name in (*RUNTIME_STAMPS, "popup.html", "inspector.html")}
        for invalid in (b"source-v0", b"source-v02", b"source-vx"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                modified = dict(files)
                import re
                modified["content.js"] = re.sub(rb"source-v[1-9][0-9]*", invalid, files["content.js"], count=1)
                check_runtime_stamps(modified, version)

    def test_both_current_packages_and_determinism(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            version = build(ROOT, root / "first")
            self.assertEqual(version, build(ROOT, root / "second"))
            for path in (root / "first").iterdir():
                self.assertEqual(path.read_bytes(), (root / "second" / path.name).read_bytes())


if __name__ == "__main__":
    unittest.main()
