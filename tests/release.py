import hashlib
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "infra"))
import release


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
