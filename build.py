"""Build the install ZIP, checksum, source bundle, and offline demo."""

import hashlib
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZipInfo
from prepare_voice import VENDOR_FILES, prepare

ROOT = Path(__file__).resolve().parent
EXTENSION = ROOT / 'extension'
RUNTIME = (
    'manifest.json', 'content.css', 'content.js', 'popup.css', 'popup.html',
    'popup.js', 'vocabulary.js', 'matcher.js', 'learning.js', 'hints.js',
    'adaptive.js', 'glossary.js', 'definitions.js', 'accents.js',
    'voice.js', 'voice-service.js', 'microphone.html', 'microphone.js',
    'listen.html', 'listen.js', 'capture.js', 'segment.js', 'transcribe.js', *VENDOR_FILES,
    'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png',
)
SOURCE = (
    *(f'extension/{name}' for name in RUNTIME),
    'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md',
    'icon.svg', 'build.py', 'prepare_voice.py',
    'tests/capture.test.cjs', 'tests/voice-engine.test.cjs', 'tests/voice.test.cjs',
    'tests/extension.test.cjs', 'tests/popup.test.cjs', 'tests/browser_check.py',
    'tests/matcher.test.cjs', 'tests/learning.test.cjs', 'tests/hints.test.cjs',
    'tests/accents.test.cjs', 'tests/adaptive.test.cjs', 'tests/glossary.test.cjs', 'tests/context.test.cjs', 'tests/test_build.py',
    'tests/browser.html', 'tests/browser.js', 'tests/model_benchmark.cjs',
)


def write_zip(target, base, files):
    # The small archive uses stored entries to avoid compression library differences.
    with ZipFile(target, 'w') as archive:
        for name in sorted(files):
            path = base / name
            if path.resolve() != path:
                raise ValueError(f'Refusing to package a link: {name}')
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes())


def read(path):
    return (ROOT / path).read_text(encoding='utf-8')


def demo():
    html = read('tests/browser.html')
    html = html.replace('<link rel="stylesheet" href="../extension/content.css">',
                        '<style>' + read('extension/content.css') + '</style>')
    html = html.replace('Italian practice | Offline extension check', 'Recall | Italian practice')
    html = html.replace('<strong>Italian practice</strong>', '<strong>Recall · Italian practice</strong>')
    intro = (
        '<p style="font-size:14px;color:#526a7c;margin:18px 6px 0">Compare '
        '<strong>New term</strong> and <strong>Review</strong> to practise the same '
        'phrase with and without hints. Try <strong>Keyboard</strong> to switch '
        'between typing and the word bank. These examples run offline and use sample answers.</p>'
    )
    html = re.sub(r'(?s)<details>.*?</details>', intro, html)
    for src in ('../extension/vocabulary.js', '../extension/matcher.js',
                '../extension/learning.js', '../extension/hints.js',
                '../extension/adaptive.js', '../extension/glossary.js', '../extension/definitions.js',
                '../extension/accents.js', '../extension/voice.js', '../extension/content.js', 'browser.js'):
        source = read(Path('tests') / src)
        if src == 'browser.js':
            # Keep the interactive examples without running the browser test suite.
            source = source[:source.index('  const delay =')] + source[source.index('  stage.setAttribute('):]
            source = re.sub(r'(?s)  if \(results\) \{.*?\n  \}', '', source)
        if '</script' in source.lower():
            raise ValueError('Unexpected script terminator')
        html = html.replace(f'<script src="{src}"></script>', '<script>\n' + source + '\n</script>')
    return html


def build(out):
    prepare()
    version = json.loads(read('extension/manifest.json'))['version']
    if not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}', version):
        raise ValueError('Expected a major.minor.patch version in the manifest')
    out.mkdir(parents=True, exist_ok=True)
    asset = out / f'Recall-for-Duolingo-v{version}.zip'
    write_zip(asset, EXTENSION, RUNTIME)
    digest = hashlib.sha256(asset.read_bytes()).hexdigest()
    asset.with_suffix('.zip.sha256').write_bytes(f'{digest}  {asset.name}\n'.encode('ascii'))
    write_zip(out / 'Recall-for-Duolingo.zip', ROOT, SOURCE)
    (out / 'Recall-Italian-Demo.html').write_bytes(demo().encode('utf-8'))


if __name__ == '__main__':
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'dist')
