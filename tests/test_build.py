"""Exercise the public build command in temporary output directories."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / 'extension'


class BuildTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name)
        self.build(self.out)

    def build(self, out):
        subprocess.run([sys.executable, ROOT / 'build.py', out], check=True, cwd=self.out)

    def test_install_zip_and_checksum(self):
        manifest = json.loads((EXTENSION / 'manifest.json').read_text(encoding='utf-8'))
        asset = self.out / f"Recall-for-Duolingo-v{manifest['version']}.zip"
        expected = ['manifest.json', manifest['action']['default_popup'], 'popup.css', 'popup.js']
        expected.extend(manifest['icons'].values())
        expected.extend([manifest['background']['service_worker'], 'listen.html', 'listen.js',
                         'capture.js', 'segment.js', 'transcribe.js', 'microphone.html', 'microphone.js',
                         'vendor/transformers.min.js', 'vendor/ort-wasm-simd-threaded.jsep.mjs',
                         'vendor/ort-wasm-simd-threaded.jsep.wasm', 'vendor/transformers.LICENSE',
                         'vendor/onnxruntime.LICENSE'])
        for script in manifest['content_scripts']:
            expected.extend(script['css'] + script['js'])
        with ZipFile(asset) as archive:
            self.assertEqual(archive.namelist(), sorted(expected))
            for name in expected:
                self.assertEqual(archive.read(name), (EXTENSION / name).read_bytes(), name)
        digest = hashlib.sha256(asset.read_bytes()).hexdigest()
        self.assertEqual(asset.with_suffix('.zip.sha256').read_bytes(),
                         f'{digest}  {asset.name}\n'.encode('ascii'))

    def test_source_bundle_and_standalone_demo(self):
        with ZipFile(self.out / 'Recall-for-Duolingo.zip') as archive:
            for name in ('extension/manifest.json', 'README.md', 'build.py', 'tests/browser.html'):
                self.assertEqual(archive.read(name), (ROOT / name).read_bytes())
        html = (self.out / 'Recall-Italian-Demo.html').read_text(encoding='utf-8')
        self.assertIn("practise('intro')", html)
        self.assertNotIn('Running offline checks', html)
        self.assertNotRegex(html, r'<(?:script|link)\b[^>]*\b(?:src|href)=')

    def test_reproducibility(self):
        second = self.out / 'second'
        self.build(second)
        for path in self.out.iterdir():
            if path.is_file():
                self.assertEqual(path.read_bytes(), (second / path.name).read_bytes(), path.name)


if __name__ == '__main__':
    unittest.main()
