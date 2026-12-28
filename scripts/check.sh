#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
python3 scripts/build.py
python3 - <<'PYZIP'
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
page = Path('PaperBridge-v2.2.html')
assert Path('LICENSE').read_bytes().strip() in page.read_bytes()
assert Path('SHA256SUMS').read_text(encoding='utf-8').splitlines() == [
    f'{sha256(f.read_bytes()).hexdigest()}  {f.name}' for f in (page, page.with_suffix('.zip'))
]
with ZipFile(page.with_suffix('.zip')) as archive:
    assert archive.namelist() == [page.name]
    assert archive.read(page.name) == page.read_bytes()
assert sha256(Path('releases/v2.0/PaperBridge-v2.0.zip').read_bytes()).hexdigest() == 'fe85b433c03053f3d2d8e2e2565424afef07ac8b80fe9627c26acf38085d4291'
assert sha256(Path('releases/v2.1/PaperBridge-v2.1.zip').read_bytes()).hexdigest() == '8f968caa5190f953bee9d0f8f336c213f6d3f404351d06d607f6b5c6d0cff145'
print('Original 2.0 and 2.1 packages preserved and 2.2 archive matches offline HTML')
PYZIP
for file in preferences.js workspace.js archives.js batches.js clips.js tuning.js quality.js tasks.js lib.js app.js; do node --check "src/$file"; done
for name in preferences v21 v22 memory large test extra all ui194 verify; do node "tests/$name.cjs"; done
NO_WASM=1 node tests/verify.cjs
SIZE=1400 SWITCH=1 LONG=1 node tests/transfer.cjs
TX=1.9.4 SIZE=1400 LONG=1 node tests/transfer.cjs
RX=1.9.4 MONO=1 SIZE=1600 LONG=1 node tests/transfer.cjs
TX=2.0 SIZE=1400 LONG=1 node tests/transfer.cjs
RX=2.0 MONO=1 SIZE=1600 LONG=1 node tests/transfer.cjs
TX=2.1 SIZE=1400 LONG=1 node tests/transfer.cjs
RX=2.1 MONO=1 SIZE=1600 LONG=1 node tests/transfer.cjs
