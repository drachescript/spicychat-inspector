#!/usr/bin/env python3
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from build_inspector import NAME, RUNTIME_STAMPS, source_version
from sync_release_version import repair, UI


class SyncTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.manifest = {"name": NAME, "manifest_version": 3, "version": "0.1.34",
                         "background": {"service_worker": "background.js"}}
        self.write_manifest()
        for name, fields in RUNTIME_STAMPS.items():
            (self.root / name).write_text("".join(
                f'const {field} = "{template.format(version="0.1.34")}";\n'
                for field, template in fields.items()) + "// historical 0.1.34\n")
        for name in UI:
            (self.root / name).write_text('<small id="version">v0.1.34</small>\n')
        (self.root / "CHANGELOG.md").write_text("## 0.1.34\n- Previous release.\n")
        self.git("init", "-q")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "user.name", "Test")
        self.git("add", ".")
        self.git("commit", "-qm", "previous release")
        self.git("tag", "v0.1.34")
        self.manifest["version"] = "0.1.35"
        self.write_manifest()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root)

    def write_manifest(self):
        (self.root / "manifest.json").write_text(json.dumps(self.manifest))

    def snapshot(self):
        return {p.name: p.read_bytes() for p in self.root.iterdir() if p.is_file()}

    def assert_refused(self):
        before = self.snapshot()
        with self.assertRaises((ValueError, subprocess.CalledProcessError)):
            repair(self.root)
        self.assertEqual(self.snapshot(), before)

    def test_repairs_and_is_idempotent(self):
        self.assertEqual(len(repair(self.root)), 7)
        self.assertEqual(source_version(self.root)[0]["version"], "0.1.35")
        self.assertIn("// historical 0.1.34", (self.root / "content.js").read_text())
        self.assertIn("## 0.1.34\n- Previous release.", (self.root / "CHANGELOG.md").read_text())
        before = self.snapshot()
        self.assertEqual(repair(self.root), [])
        self.assertEqual(self.snapshot(), before)

    def test_prefixed_heading_and_revision_are_valid(self):
        self.manifest["version"] = "0.1.34"
        self.write_manifest()
        (self.root / "CHANGELOG.md").write_text("## v0.1.34\n- Previous release.\n")
        for name in ("content.js", "bridge.js", "background.js"):
            p = self.root / name
            p.write_text(p.read_text().replace("-source-v1", "-source-v2"))
        self.assertEqual(repair(self.root), [])
        self.git("add", ".")
        self.git("commit", "-qm", "revision two")
        self.git("tag", "-f", "v0.1.34")
        self.manifest["version"] = "0.1.35"
        self.write_manifest()
        self.assertEqual(len(repair(self.root)), 7)
        self.assertIn("sci-content-0.1.35-source-v2", (self.root / "content.js").read_text())
        self.assertEqual(repair(self.root), [])

    def test_committed_bump(self):
        self.git("add", "manifest.json")
        self.git("commit", "-qm", "manifest only")
        self.assertEqual(len(repair(self.root)), 7)

    def test_code_changes_refused(self):
        with (self.root / "content.js").open("a") as handle:
            handle.write("// actual change\n")
        self.assert_refused()

    def test_manifest_permission_change_refused(self):
        self.manifest["permissions"] = ["tabs"]
        self.write_manifest()
        self.assert_refused()

    def test_target_tag_refused(self):
        self.git("tag", "v0.1.35")
        self.assert_refused()

    def test_missing_previous_tag_refused(self):
        self.git("tag", "-d", "v0.1.34")
        self.assert_refused()

    def test_downgrade_refused(self):
        self.manifest["version"] = "0.1.33"
        self.write_manifest()
        self.assert_refused()

    def test_mixed_stamps_refused(self):
        p = self.root / "content.js"
        p.write_text(p.read_text().replace("0.1.34", "0.1.35", 1))
        self.assert_refused()

    def test_untracked_source_refused(self):
        (self.root / "new.js").write_text("// new source")
        self.assert_refused()


if __name__ == "__main__":
    unittest.main()
