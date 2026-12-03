"""Regenerate the downloadable unpacked Chrome/Edge extension (no third-party packages)."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
out = root / 'public' / 'tvru-quote-bridge.zip'
out.parent.mkdir(exist_ok=True)
with ZipFile(out, 'w', ZIP_DEFLATED) as z:
    for path in sorted((root / 'extension').iterdir()):
        if path.is_file():
            z.write(path, path.name)
with ZipFile(out) as z:
    assert z.testzip() is None
print(f'Extension packaged: {out.name} ({out.stat().st_size} bytes)')
