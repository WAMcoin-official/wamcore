#!/usr/bin/env python3
# Copyright (c) 2026 The WAM Coin developers
# Distributed under the MIT software license, see COPYING.
"""
===============================================================================
 check_checker_hash.py -- the hash we publish for the checker is the checker's
===============================================================================

     python3 scripts/check_checker_hash.py

 WHY THIS EXISTS

 Fimas reported on 8 December 2026 that docs/MINE.md told a reader to fetch
 verify_release.sh from wamcoin.org -- the host serving the very archive it
 was about to check. Whoever could replace the release there could replace
 the checker with it, and be blessed by their own file.

 The fix sends the reader to the repository instead, and publishes the
 checker's sha256 so a substituted one is visible. That second half is the
 part that rots: the moment anybody edits verify_release.sh, the number in
 the documentation becomes false, and a reader who follows our instructions
 gets a mismatch we caused. They cannot tell our carelessness from an
 attack -- which is the same shape as publishing CHANNELS.txt beside last
 revision's signature, and that one has had a guard since November.

 So a published hash is a promise with a moving part, and it gets a guard or
 it does not get published.

 WHAT THIS CHECKS

 Every 64-hex number written in a published document within a few lines of
 verify_release.sh or verify_release.ps1 must equal the sha256 of that file
 AS GIT HAS IT -- not as it sits in the working tree. raw.githubusercontent
 serves the committed blob, so the committed blob is what a reader fetches,
 and on a Windows checkout the two differ by every line ending in the file.

 EXIT CODES, this project's convention

     0  every published hash matches the file it names
     1  one does not -- a reader following our instructions sees a mismatch
     2  the question could not be put (no git, or the checker is missing)
===============================================================================
"""

from __future__ import annotations

import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
RED = "\033[31m"; GRN = "\033[32m"; YEL = "\033[33m"; BLD = "\033[1m"; OFF = "\033[0m"

CHECKERS = {
    "verify_release.sh": ROOT / "scripts" / "verify_release.sh",
    "verify_release.ps1": ROOT / "scripts" / "verify_release.ps1",
}

# Where a reader meets the number. posts/ of a release already published is
# history: it says what was true the day it was written and is not edited.
PUBLISHED = ["README.md", "SECURITY.md", "docs/*.md", "site/**/*.html"]

HEX = re.compile(r"\b([0-9a-fA-F]{64})\b")

# ASK BY THE RELATION, NOT BY THE PROXIMITY.
#
# The first draft of this file called any 64-hex within twelve lines of the
# word "verify_release.sh" a claim about that file, and its first run produced
# six failures of which five were nonsense. The worst named
# SECURITY.md:1601 -- bdd9abfc..., the id of the transaction that paid a
# bounty, sitting near a sentence that happens to mention verify_release.ps1.
# Another took the ps1's correct hash and reported it as a wrong hash for the
# sh, because both names were inside the window and the sh was checked first.
#
# A published hash of the checker is never loose in the prose. It is the
# OUTPUT OF A COMMAND, and the command is on the line above it or on the same
# line. So the question is not "is a hash near the name" but "does a line that
# hashes THIS file stand immediately above this number", which has exactly one
# answer and names exactly one file.
HASH_CMD = re.compile(
    r"(?:sha256sum|shasum|Get-FileHash|certutil)[^\n]*?"
    r"(verify_release\.(?:sh|ps1))", re.I)
ABOVE = 2          # the command, or a blank line and the command


def served(path: pathlib.Path) -> str | None:
    """sha256 of the file as git has it, which is what the raw host serves."""
    rel = path.relative_to(ROOT).as_posix()
    try:
        blob = subprocess.run(["git", "-C", str(ROOT), "show", f"HEAD:{rel}"],
                              capture_output=True, timeout=30)
    except Exception:
        return None
    if blob.returncode != 0 or not blob.stdout:
        return None
    return hashlib.sha256(blob.stdout).hexdigest()


def files():
    seen = []
    for pat in PUBLISHED:
        for p in sorted(ROOT.glob(pat)):
            rel = p.relative_to(ROOT).as_posix()
            if rel.startswith(("build/", "node_modules/", "depends/")):
                continue
            if p.is_file() and rel not in seen:
                seen.append(rel)
    return seen


def main() -> int:
    want = {}
    for name, path in CHECKERS.items():
        if not path.is_file():
            print(f"\n  {YEL}!!{OFF}    {path.relative_to(ROOT)} is missing; "
                  f"nothing was checked\n")
            return 2
        h = served(path)
        if h is None:
            print(f"\n  {YEL}!!{OFF}    git could not be asked for "
                  f"{path.relative_to(ROOT)}; nothing was checked\n")
            return 2
        want[name] = h

    bad, checked = [], 0
    for rel in files():
        try:
            lines = (ROOT / rel).read_text(encoding="utf-8",
                                           errors="replace").splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines):
            for m in HEX.finditer(line):
                got = m.group(1).lower()
                # Nearest hashing command at or above this number wins.
                named = None
                for j in range(i, max(-1, i - ABOVE - 1), -1):
                    cmd = HASH_CMD.search(lines[j])
                    if cmd:
                        named = cmd.group(1).lower()
                        break
                if named is None or named not in want:
                    continue
                checked += 1
                if got != want[named]:
                    bad.append(f"{rel}:{i + 1} publishes {got[:16]}... as "
                               f"the hash of {named}; the committed file "
                               f"is {want[named][:16]}...")

    print()
    print(f"{BLD}the hash we publish for the checker is the checker's{OFF}")
    for name, h in want.items():
        print(f"  {name:<20} {h}")
    print()
    for m in bad:
        print(f"  {RED}FAIL{OFF}  {m}")
    if bad:
        print(f"\n  {RED}{len(bad)} published hash(es) name a file that has "
              f"moved{OFF}")
        print("  A reader following our own instructions gets a mismatch, and")
        print("  cannot tell our carelessness from somebody substituting the")
        print("  checker. Update the document, or stop publishing the number.")
        print()
        return 1
    if checked == 0:
        print(f"  {YEL}no published hash names either checker{OFF} -- nothing")
        print("  to keep in step, which is also a correct state.")
    else:
        print(f"  {GRN}{checked} published hash(es) match the committed "
              f"checker{OFF}")
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
