"""Fetch one Actions ZIP in five non-overlapping ranges, without a persistent token."""
import concurrent.futures
import http.client
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request

LIMIT = 192 * 1024 * 1024


def partitions(length, count=5):
    count = min(length, count)
    return [(length * i // count, length * (i + 1) // count - 1) for i in range(count)]


def redirect(path):
    # The automatic token must only reach the GitHub API, never the blob host.
    api = http.client.HTTPSConnection("api.github.com", timeout=25)
    try:
        api.request("GET", "/" + path, headers={
            "Authorization": "Bearer " + os.environ["GH_TOKEN"],
            "User-Agent": "kite-production",
        })
        response = api.getresponse()
        url = response.getheader("Location", "")
        if response.status != 302 or urllib.parse.urlsplit(url).scheme != "https":
            raise ValueError("no download URL")
        return url
    finally:
        api.close()


def fetch(url, length, folder, bounds):
    start, end = bounds
    path = folder / str(start)
    request = urllib.request.Request(url, headers={"Range": "bytes={}-{}".format(start, end)})
    expected = "bytes {}-{}/{}".format(start, end, length)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=45) as src:
                if src.status != 206 or src.headers.get("Content-Range") != expected:
                    raise ValueError("ranges unavailable")
                with path.open("wb") as dest:
                    shutil.copyfileobj(src, dest, 262144)
            if path.stat().st_size != end - start + 1:
                raise IOError("short range")
            return path
        except (OSError, http.client.HTTPException):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def download(path, length):
    if not 0 < length <= LIMIT:
        raise ValueError("invalid artifact size")
    with tempfile.TemporaryDirectory() as tmp:
        try:
            url = redirect(path)
            with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
                parts = list(pool.map(lambda b: fetch(url, length, Path(tmp), b), partitions(length)))
        except (ValueError, OSError, http.client.HTTPException):
            # Never print a signed download URL. No bytes have been submitted yet.
            print("Using single-stream artifact download", file=sys.stderr)
            subprocess.check_call(["gh", "api", path], stdout=sys.stdout.buffer)
            return
        print("Downloaded five ranges", file=sys.stderr)
        for part in parts:
            with part.open("rb") as src:
                shutil.copyfileobj(src, sys.stdout.buffer, 262144)


if __name__ == "__main__":
    artifact, size = sys.argv[1:]
    if not artifact.isdigit():
        sys.exit("Expected a numeric artifact ID")
    download("repos/DonnyRZ/kite-battle/actions/artifacts/" + artifact + "/zip", int(size))
