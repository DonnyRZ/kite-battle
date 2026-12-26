"""Stream the original GitHub artifact to the local deployment service."""
import os
import shutil
import socket
import sys

with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as channel:
    channel.settimeout(600)
    channel.connect("/run/kite-release.sock")
    channel.sendall((os.environ["GITHUB_RUN_ID"] + "\n").encode("ascii"))
    with channel.makefile("wb") as output:
        shutil.copyfileobj(sys.stdin.buffer, output, 262144)
    channel.shutdown(socket.SHUT_WR)
    with channel.makefile("rb") as response:
        revision = response.readline(64).decode("ascii").strip()
    if revision != os.environ["GITHUB_SHA"]:
        sys.exit("Server did not acknowledge the requested release")
    print("Verified production revision", revision)
