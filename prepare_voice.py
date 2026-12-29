"""Install the pinned browser build for offline voice inference (Python 3.9+)."""

from base64 import b64decode
import hashlib
from io import BytesIO
from pathlib import Path
import tarfile
from tempfile import TemporaryDirectory
from urllib.request import urlopen


VENDOR = Path(__file__).resolve().parent / 'extension' / 'vendor'
URL = 'https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.8.1.tgz'
# npm dist.integrity for @huggingface/transformers 3.8.1, without the sha512- prefix.
INTEGRITY = b64decode('tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==')

# The per-file checks let subsequent builds reuse the installed files offline.
FILES = {
    'transformers.min.js': 'aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa',
    'ort-wasm-simd-threaded.jsep.mjs': '08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9',
    'ort-wasm-simd-threaded.jsep.wasm': 'c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39',
    'transformers.LICENSE': 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
}
VENDOR_FILES = tuple('vendor/' + name for name in (*FILES, 'onnxruntime.LICENSE'))

# MIT notices for onnxruntime-web 1.22.0-dev.20250409-89f8206ba4 and
# @huggingface/jinja 0.5.3 bundled with the Transformers.js browser build.
MIT = b"""MIT License

ONNX Runtime, Copyright (c) Microsoft Corporation
@huggingface/jinja, Copyright (c) 2023 Hugging Face

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""


def valid(folder):
    return all((folder / name).is_file() and
               hashlib.sha256((folder / name).read_bytes()).hexdigest() == digest
               for name, digest in FILES.items())


def prepare():
    """Install only the browser runtime and licences. No model files or npm scripts."""
    if VENDOR.resolve() != VENDOR or any((VENDOR / name).is_symlink() for name in (*FILES, 'onnxruntime.LICENSE')):
        raise ValueError('Refusing to install the voice runtime through a link')
    notice = VENDOR / 'onnxruntime.LICENSE'
    if valid(VENDOR) and notice.is_file() and notice.read_bytes() == MIT:
        return

    with urlopen(URL, timeout=60) as response:
        data = response.read(16 * 1024 * 1024)
    if hashlib.sha512(data).digest() != INTEGRITY:
        raise ValueError('Unexpected Transformers.js archive checksum')

    VENDOR.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=VENDOR) as temp:
        stage = Path(temp)
        with tarfile.open(fileobj=BytesIO(data), mode='r:gz') as archive:
            for name in FILES:
                source = 'package/LICENSE' if name == 'transformers.LICENSE' else 'package/dist/' + name
                member = archive.getmember(source)
                if not member.isfile():
                    raise ValueError(f'Expected a regular file at {source}')
                (stage / name).write_bytes(archive.extractfile(member).read())
        if not valid(stage):
            raise ValueError('Unexpected Transformers.js runtime checksum')
        (stage / notice.name).write_bytes(MIT)
        for path in stage.iterdir():
            path.replace(VENDOR / path.name)


if __name__ == '__main__':
    prepare()
