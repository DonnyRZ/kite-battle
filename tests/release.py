import hashlib
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "infra"))
import release
import download


class Transfers(unittest.TestCase):
    def test_contiguous_byte_ranges(self):
        for n in (1, 4, 5, 6, 70_905_003):
            ranges = download.partitions(n)
            self.assertEqual(ranges[0][0], 0)
            self.assertEqual(ranges[-1][1], n - 1)
            self.assertEqual(sum(last - first + 1 for first, last in ranges), n)
            for a, b in zip(ranges, ranges[1:]):
                self.assertEqual(a[1] + 1, b[0])

    @patch.object(download.urllib.request, "urlopen")
    def test_range_must_match_before_writing(self, mock):
        response = mock.return_value.__enter__.return_value
        response.status = 206
        response.headers = {"Content-Range": "bytes 2-5/10"}
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaises(ValueError):
                download.fetch("https://example.invalid/", 10, Path(folder), (1, 4))
            self.assertFalse(list(Path(folder).iterdir()))


class Revalidation(unittest.TestCase):
    @patch.object(release.urllib.request, "urlopen")
    def test_request_fresh_metadata_and_preserve_filters(self, open_url):
        open_url.return_value.__enter__.return_value.read.return_value = b"{}"
        for path in ["git/ref/heads/main", "actions/runs/123/jobs?filter=all"]:
            release.github(path)
            request = open_url.call_args[0][0]
            separator = "&" if "?" in path else "?"
            self.assertIn(path + separator + "checked_at=", request.full_url)
            self.assertEqual(request.get_header("Cache-control"), "no-cache")


class ReleaseGate(unittest.TestCase):
    def setUp(self):
        self.sha = "a" * 40
        repo = {"full_name": release.REPO}
        run = "actions/runs/123"
        self.run_data = dict(head_sha=self.sha, head_branch="main", event="push",
                             path=".github/workflows/checks.yml", head_repository=repo)
        self.pull = dict(merged_at="now", merge_commit_sha=self.sha, base={"ref": "main"},
                         head={"repo": repo})
        self.jobs = [{"name": name, "conclusion": "success"} for name in ("checks", "package")]
        self.archive = {"name": "tested-image", "expired": False, "size_in_bytes": 3,
                        "digest": "sha256:" + hashlib.sha256(b"zip").hexdigest()}
        self.responses = {
            run: self.run_data,
            "git/ref/heads/main": {"object": {"sha": self.sha}},
            "commits/" + self.sha + "/pulls": [self.pull],
            run + "/jobs?filter=all&per_page=100": {"jobs": self.jobs},
            run + "/artifacts": {"artifacts": [self.archive]},
        }
        mock = patch.object(release, "github", side_effect=self.responses.__getitem__)
        mock.start()
        self.addCleanup(mock.stop)

    def test_accept_current_merge(self):
        self.assertEqual(release.authorize("123"), (self.sha, self.archive))

    def test_fail_closed(self):
        for obj, key, invalid in [
            (self.run_data, "event", "pull_request"),
            (self.run_data, "path", ".github/workflows/unrelated.yml"),
            (self.run_data, "head_branch", "test"),
            (self.pull, "merged_at", None),
            (self.pull, "head", {"repo": {"full_name": "other/repo"}}),
            (self.jobs[1], "conclusion", "skipped"),
            (self.archive, "expired", True),
            (self.responses["git/ref/heads/main"]["object"], "sha", "b" * 40),
        ]:
            with self.subTest(key=key):
                old, obj[key] = obj[key], invalid
                with self.assertRaises(ValueError):
                    release.authorize("123")
                obj[key] = old

    def test_corrupt_and_truncated_archive(self):
        with tempfile.TemporaryDirectory() as folder:
            dest = Path(folder) / "artifact"
            for data in (b"zi", b"bad"):
                with self.assertRaises(ValueError):
                    release.receive(io.BytesIO(data), self.archive, dest)
            release.receive(io.BytesIO(b"zip"), self.archive, dest)
            self.assertEqual(dest.read_bytes(), b"zip")


if __name__ == "__main__":
    unittest.main()
