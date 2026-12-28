"""Build the offline page, its single-file archive and release checksums."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
source_dir = root / "src"
output = root / "PaperBridge-v2.2.html"


def inline(html, marker, files, tag):
    if html.count(marker) != 1:
        raise ValueError(f"模板中应仅有一个 {marker!r}")
    source = b"\n".join((source_dir / name).read_bytes() for name in files)
    if b"</" + tag in source.lower():
        raise ValueError(f"{files} 中含有结束标签")
    return html.replace(marker, source)


page = (source_dir / "template.html").read_bytes()
license_text = (root / "LICENSE").read_bytes()
license_marker = b"/* PAPERBRIDGE_LICENSE */"
if page.count(license_marker) != 1 or b"-->" in license_text:
    raise ValueError("Invalid license placeholder or unsafe HTML comment")
page = page.replace(license_marker, license_text.rstrip())
page = inline(page, b"/* PAPERBRIDGE_STYLES */", ["styles.css"], b"style")
# Worker creation relies on the QR, Relay and app boundaries inside one script.
page = inline(page, b"/* PAPERBRIDGE_SCRIPTS */",
              ["preferences.js", "workspace.js", "archives.js", "batches.js", "clips.js", "tuning.js", "quality.js", "tasks.js",
               "lib.js", "app.js"], b"script")
output.write_bytes(page)

# The optional archive is useful on systems that preview .html instead of downloading it.
with ZipFile(output.with_suffix(".zip"), "w") as package:
    entry = ZipInfo(output.name)
    entry.compress_type = ZIP_DEFLATED
    entry.external_attr = 0o644 << 16
    package.writestr(entry, page)

with (root / "SHA256SUMS").open("w", encoding="utf-8", newline="\n") as checksums:
    for path in (output, output.with_suffix(".zip")):
        checksums.write(f"{sha256(path.read_bytes()).hexdigest()}  {path.name}\n")
