"""Prepare same-site WebP jackets from the checked-in catalog references."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
import json
from pathlib import Path
import re
from threading import Lock
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
REQUESTS_PER_SECOND = {
    "assets2.lxns.net": 4,
    "shama.dxrating.net": 6,
    "maimaidx.jp": 2,
    "maimai.sega.jp": 2,
}
RETRYABLE_STATUS = {408, 425, 429, 500, 502, 503, 504}
MAX_SOURCE_BYTES = 8 * 1024 * 1024


class RequestPace:
    def __init__(self, rate):
        self.interval = 1 / rate
        self.next_request = 0
        self.lock = Lock()

    def wait(self):
        while True:
            with self.lock:
                current = monotonic()
                delay = self.next_request - current
                if delay <= 0:
                    self.next_request = current + self.interval
                    return
            sleep(delay)

    def postpone(self, delay):
        with self.lock:
            self.next_request = max(self.next_request, monotonic() + delay)


def convert_jacket(destination, url, pace, refresh):
    if destination.is_file() and not refresh:
        return "cached"
    if not url:
        return "no source"
    if not pace:
        return "unrecognized source"
    request = Request(url, headers={"User-Agent": "MaiPick-JacketSync/1.0", "Accept": "image/*"})
    for attempt in range(3):
        pace.wait()
        try:
            with urlopen(request, timeout=15) as source:
                data = source.read(MAX_SOURCE_BYTES + 1)
        except HTTPError as error:
            status = error.code
            retry_after = error.headers.get("Retry-After", "")
            error.close()
            if status == 429:
                pace.postpone(min(int(retry_after), 300) if retry_after.isdecimal() else 15)
            if status not in RETRYABLE_STATUS or attempt == 2:
                return f"HTTP {status}"
        except (URLError, OSError) as error:
            if attempt == 2:
                return type(error).__name__
        else:
            break
        sleep(2 ** attempt)
    if len(data) > MAX_SOURCE_BYTES:
        return "source too large"
    try:
        with Image.open(BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source)
            mode = "RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB"
            image = image.convert(mode)
            image.thumbnail((320, 320), Image.Resampling.LANCZOS)
    except (OSError, Image.DecompressionBombError):
        return "invalid image"
    temporary = destination.with_suffix(".webp.tmp")
    try:
        image.save(temporary, "WEBP", quality=84, method=4)
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    return "downloaded"


def copy_cn_party_jackets(songs, folder, results):
    songs_by_id = {int(song["id"]): song for song in songs}
    for song in songs:
        song_id = str(song["id"])
        key = ("cn", song_id)
        if results[key] not in ("HTTP 404", "HTTP 410") or int(song_id) < 100000:
            continue
        base = songs_by_id.get(int(song_id) % 10000)
        title = re.sub(r"^\[[^\]]+\]\s*", "", song["title"])
        if not base or title != base["title"] or song["artist"] != base["artist"]:
            continue
        source = folder / f'{base["id"]}.webp'
        if source.is_file():
            temporary = folder / f"{song_id}.webp.tmp"
            try:
                temporary.write_bytes(source.read_bytes())
                temporary.replace(folder / f"{song_id}.webp")
            finally:
                temporary.unlink(missing_ok=True)
            results[key] = "copied matching base jacket"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "src/jacket-assets")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--region", choices=("cn", "jp"))
    parser.add_argument("--refresh", action="store_true", help="Re-fetch images already present in the output")
    args = parser.parse_args()
    regions = (args.region,) if args.region else ("cn", "jp")
    overrides = json.loads((ROOT / "data/jacket-source-overrides.json").read_text(encoding="utf-8"))

    paces = {host: RequestPace(rate) for host, rate in REQUESTS_PER_SECOND.items()}
    executors = {host: ThreadPoolExecutor(max_workers=8) for host in paces}
    results = {}
    pending = {}
    catalogs = {}
    try:
        for region in regions:
            folder = args.output / region
            folder.mkdir(parents=True, exist_ok=True)
            catalog = json.loads((ROOT / "public/catalog" / f"{region}.json").read_text(encoding="utf-8"))
            catalogs[region] = catalog["songs"]
            for song in catalogs[region]:
                song_id = str(song["id"])
                if not song_id or any(char in song_id for char in r'/\:*?"<>|') or song_id in (".", ".."):
                    raise ValueError(f"Invalid file name: {region}/{song_id}")
                url = overrides.get(region, {}).get(song_id, song["jacket"])
                parsed = urlsplit(url or "")
                pace = paces.get(parsed.hostname) if parsed.scheme == "https" else None
                key = (region, song_id)
                destination = folder / f"{song_id}.webp"
                if pace:
                    future = executors[parsed.hostname].submit(convert_jacket, destination, url, pace, args.refresh)
                    pending[future] = key
                else:
                    results[key] = convert_jacket(destination, url, pace, args.refresh)
        progress = Counter()
        for index, future in enumerate(as_completed(pending), 1):
            key = pending[future]
            results[key] = future.result()
            progress[results[key]] += 1
            if index % 200 == 0:
                print(f"{index}/{len(pending)} checked: {dict(progress)}", flush=True)
    finally:
        for executor in executors.values():
            executor.shutdown(wait=True, cancel_futures=True)

    if "cn" in catalogs:
        copy_cn_party_jackets(catalogs["cn"], args.output / "cn", results)

    for region in regions:
        counts = Counter(status for (area, _), status in results.items() if area == region)
        print(f"{region}: {dict(counts)}", flush=True)
    if args.report:
        report = [{"region": region, "songId": song_id, "status": status}
                  for (region, song_id), status in sorted(results.items())]
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
