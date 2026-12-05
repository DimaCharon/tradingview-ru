"""Build the unpacked extension download. No secrets, dependencies or external requests."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
output = root / 'public' / 'tvru-candle-collector.zip'
output.parent.mkdir(exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for file in sorted((root / 'candle-collector').iterdir()):
        if file.is_file():
            archive.write(file, file.name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
print(f'Candle Collector: {output.name}, {output.stat().st_size} bytes')
