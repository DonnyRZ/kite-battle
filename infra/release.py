"""Installed outside the runner checkout. No runner commands or paths are trusted."""
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

REPO = "DonnyRZ/kite-battle"
ROOT = Path("/var/lib/kite-release")
BASE = Path(__file__).resolve().parent
URL = "https://kite-battle.my.id"
GATEWAY = "http://127.0.0.1:18431"
LIMIT = 192 * 1024 * 1024


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def github(path):
    url = "https://api.github.com/repos/" + REPO + "/" + path
    # GitHub can cache public responses for a minute across consecutive merges.
    # Request a fresh representation for both the initial and pre-switch checks.
    url += ("&" if "?" in url else "?") + "checked_at=" + str(int(time.time() * 1000))
    req = urllib.request.Request(url, headers={
        "User-Agent": "kite-deploy", "Cache-Control": "no-cache",
    })
    with urllib.request.urlopen(req, timeout=15) as res:
        return json.load(res)


def check_head(sha):
    require(github("git/ref/heads/main")["object"]["sha"] == sha, "stale release")


def authorize(run_id):
    require(re.fullmatch("[0-9]{1,18}", run_id), "invalid run id")
    path = "actions/runs/" + run_id
    run = github(path)
    sha = run["head_sha"]
    require(re.fullmatch("[0-9a-f]{40}", sha), "invalid commit")
    require(run["event"] == "push" and run["head_branch"] == "main"
            and run["path"] == ".github/workflows/checks.yml"
            and run["head_repository"]["full_name"] == REPO, "unexpected workflow")
    check_head(sha)
    pulls = github("commits/" + sha + "/pulls")
    require(any(p["merged_at"] and p["merge_commit_sha"] == sha
                and p["base"]["ref"] == "main"
                and (p["head"]["repo"] or {}).get("full_name") == REPO
                for p in pulls), "no merged PR")
    # Earlier attempts can contain successful jobs reused by a partial rerun.
    jobs = github(path + "/jobs?filter=all&per_page=100")["jobs"]
    passed = {j["name"] for j in jobs if j["conclusion"] == "success"}
    require({"checks", "package"} <= passed, "unverified package")
    archives = [a for a in github(path + "/artifacts")["artifacts"]
                if a["name"] == "tested-image" and not a["expired"]]
    require(len(archives) == 1, "expected one tested image")
    return sha, archives[0]


def receive(stream, archive, dest):
    size = archive["size_in_bytes"]
    require(0 < size <= LIMIT, "invalid archive size")
    digest = hashlib.sha256()
    with dest.open("wb") as out:
        while size:
            data = stream.read(min(size, 262144))
            require(data, "truncated transfer")
            size -= len(data)
            digest.update(data)
            out.write(data)
    require(archive["digest"] == "sha256:" + digest.hexdigest(), "digest mismatch")


def unpack(dest, bundle):
    with zipfile.ZipFile(str(dest)) as z:
        require(z.namelist() == ["release.tar.gz"], "unexpected files")
        require(z.getinfo("release.tar.gz").file_size <= LIMIT, "oversized image")
        with z.open("release.tar.gz") as src, bundle.open("wb") as out:
            shutil.copyfileobj(src, out)
    with tarfile.open(str(bundle), "r:gz") as tar:
        entries = json.load(tar.extractfile("index.json"))["manifests"]
    require(len(entries) == 1, "invalid image index")
    image = entries[0]["digest"]
    require(re.fullmatch("sha256:[a-f0-9]{64}", image), "invalid image digest")
    return image


def snapshot():
    folder = ROOT / "backups"
    folder.mkdir(mode=0o700, exist_ok=True)
    target = folder / ("kite-{}.sqlite".format(int(time.time() * 1000)))
    source = sqlite3.connect("file:/var/www/kite-battle/prod/data/kite.sqlite?mode=ro", uri=True)
    dest = sqlite3.connect(str(target))
    try:
        source.execute("BEGIN")
        if hasattr(source, "backup"):
            source.backup(dest)
        else:  # AlmaLinux 8 ships Python 3.6.
            for statement in source.iterdump():
                dest.execute(statement)
            dest.commit()
        require(dest.execute("PRAGMA quick_check").fetchone() == ("ok",), "snapshot invalid")
        query = "SELECT count(*) FROM accounts"
        require(source.execute(query).fetchone() == dest.execute(query).fetchone(), "incomplete backup")
    finally:
        source.close()
        dest.close()


def deploy(stream):
    import fcntl

    run_id = stream.readline(24).decode("ascii").strip()
    sha, archive = authorize(run_id)
    with tempfile.TemporaryDirectory(dir=str(ROOT)) as tmp:
        dest, bundle = Path(tmp) / "verified.zip", Path(tmp) / "release.tar.gz"
        receive(stream, archive, dest)
        image = unpack(dest, bundle)
        with (ROOT / "release.lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            check_head(sha)
            with urllib.request.urlopen(GATEWAY + "/healthz", timeout=5) as r:
                if r.read().decode().strip() == sha:
                    return sha
            with urllib.request.urlopen(GATEWAY + "/api/config", timeout=5) as r:
                client = json.load(r)["clientId"]
            require(client.endswith(".apps.googleusercontent.com"), "missing Google configuration")
            if subprocess.call(["docker", "image", "inspect", image], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL):
                subprocess.check_call(["docker", "load", "-i", str(bundle)], stdout=sys.stderr)
            snapshot()
            env = dict(os.environ, GOOGLE_CLIENT_ID=client, APP_URL=URL,
                       GITHUB_WORKSPACE=str(BASE.parent), KITE_BROKER="1")
            subprocess.check_call(["bash", str(BASE / "deploy.sh"), sha, image],
                                  env=env, stdout=sys.stderr)
    return sha


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1:] == ["head"]:
        check_head(os.environ["RELEASE_SHA"])
    else:
        print(deploy(sys.stdin.buffer), flush=True)
