import hashlib
import shutil
import time
import urllib.request
import zipfile

URL = "https://www.kaggle.com/api/v1/datasets/download/usdot/flight-delays"
COUNTS = {"airports.csv": 322, "airlines.csv": 14, "flights.csv": 5819079}


def prepare(root):
    root.mkdir(exist_ok=True)
    missing = [name for name in COUNTS if not (root/name).exists()]
    if missing:
        archive = root/"flight-delays.zip"
        if not archive.exists():
            tmp = archive.with_suffix(".part")
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(URL, timeout=120) as response, tmp.open("wb") as f:
                        shutil.copyfileobj(response, f)
                    with zipfile.ZipFile(tmp) as z:
                        if z.testzip():
                            raise ValueError("ZIP rusak")
                    tmp.replace(archive)
                    break
                except Exception:
                    if attempt == 2:
                        raise
                    time.sleep(2**attempt)
        with zipfile.ZipFile(archive) as z:
            for name in missing:
                target = root/name
                part = target.with_suffix(".part")
                with z.open(name) as src, part.open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                part.replace(target)
    files = {}
    for name in COUNTS:
        digest = hashlib.sha256()
        with (root/name).open("rb") as f:
            for block in iter(lambda: f.read(1048576), b""):
                digest.update(block)
        files[name] = dict(sha256=digest.hexdigest(), downloaded=name in missing)
    return files
