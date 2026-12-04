"""Single-source versioning, package provenance and preservation of release output."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from version import build_version, staged_header
import clean_build

spec = importlib.util.spec_from_file_location('release_build', ROOT / 'tools/build.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseBuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.work = Path(self.tmp.name)
        self.root = self.work / 'source'
        (self.root / 'firmware').mkdir(parents=True)
        self.header = self.root / 'firmware/version.h'
        self.header.write_text('#define FROST_VERSION "7.8.9"\n#define FROST_VERSION_DISPLAY FROST_VERSION\n')

    def test_one_edit_updates_release_beta_and_pedal_display(self):
        for version in ('7.8.9', '10.20.30'):
            self.header.write_text(f'#define FROST_VERSION "{version}"\n#define FROST_VERSION_DISPLAY FROST_VERSION\n')
            self.assertEqual(build_version(self.root), version)
            self.assertEqual(build_version(self.root, 'beta', 3), version + '-beta.3')
            header = staged_header(self.root, 'beta', 3)
            self.assertIn(f'#define FROST_VERSION "{version}-beta.3"', header)
            self.assertIn(f'#define FROST_VERSION_DISPLAY "{version}-BETA.3"', header)
            self.assertIn('FROST_VERSION_DISPLAY FROST_VERSION', self.header.read_text())

    def test_invalid_version_and_beta_number_fail_before_building(self):
        for value in ('1.2', '../escape', '1.2.3-beta.4'):
            self.header.write_text(f'#define FROST_VERSION "{value}"\n')
            with self.assertRaises(ValueError):
                build_version(self.root)
        self.header.write_text('#define FROST_VERSION "7.8.9"\n')
        with self.assertRaises(ValueError):
            build_version(self.root, 'beta', 0)

    def test_package_rejects_stale_sources_before_output(self):
        stage = self.work / 'stage'
        stage.mkdir()
        info = dict(release_version='7.8.9', channel='release', media={'commit': 'pinned'},
                    hard_muted=False, ir_link=True, inputs={'firmware/version.h': 'wrong'}, staging_tools={})
        (stage / 'frost-input.json').write_text(json.dumps(info))
        out = self.root / 'build/frost-7.8.9'
        with patch.object(release, 'ROOT', self.root):
            with self.assertRaisesRegex(ValueError, 'Stage/source mismatch'):
                release.package(stage, out, 'release')
        self.assertFalse(out.exists())

    def test_cleanup_preserves_bundles_and_can_explicitly_archive_them(self):
        bundle = self.root / 'build/frost-7.8.9'
        bundle.mkdir(parents=True)
        (bundle / 'firmware.bin').write_bytes(b'keep')
        (self.root / 'build/test.so').write_bytes(b'test')
        with patch.object(clean_build, 'ROOT', self.root):
            clean_build.clean(self.work / 'archive')
            self.assertEqual((bundle / 'firmware.bin').read_bytes(), b'keep')
            self.assertTrue((self.work / 'archive/build/test.so').exists())
            clean_build.clean(self.work / 'archive-all', include_releases=True)
        self.assertFalse(any((self.root / 'build').iterdir()))
        self.assertEqual((self.work / 'archive-all/build/frost-7.8.9/firmware.bin').read_bytes(), b'keep')


if __name__ == '__main__':
    unittest.main()
