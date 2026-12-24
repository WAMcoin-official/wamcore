#!/usr/bin/env python3
# Copyright (c) 2026 The WAM Coin developers
# Distributed under the MIT software license, see COPYING.
#
# ===========================================================================
#  check_macos_floor.py -- which macOS does each of these files ask for?
# ===========================================================================
#
#      python3 scripts/check_macos_floor.py out/macos-arm64
#      python3 scripts/check_macos_floor.py wam-miner-v0.1.18-arm64-apple-darwin.tar.gz
#
#  A Mac program carries the oldest macOS it was compiled for. On an older one
#  it may start or may miss a function it expects, and nobody has said which.
#  Bitcoin Core's build sets that number for the node and the wallet. RandomX,
#  OpenSSL and the miner are built beside it, and a compiler that is not told
#  takes the version of the machine it runs on: the miners of v0.1.15 and
#  v0.1.16 asked for macOS 26, and the node in the archive next to them for 11.
#
#  So this reads the number out of every file, on any system, and refuses one
#  above the floor scripts/release_note.sh promises. It takes files, folders
#  and .tar.gz archives.
#
#  Exit 0 every file runs on the floor, 1 one asks for more, 2 it could not
#  look: nothing to read, or a file that does not say.
# ===========================================================================

import pathlib
import re
import struct
import sys
import tarfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
GRN, RED, YLW, BLD, OFF = "\033[32m", "\033[31m", "\033[33m", "\033[1m", "\033[0m"

MAGIC_64 = 0xFEEDFACF           # little-endian, 64-bit: every Mac since 2012
LC_VERSION_MIN_MACOSX = 0x24
LC_BUILD_VERSION = 0x32


def promised():
    """The macOS our own note names, so the promise and the check are one."""
    text = (ROOT / "scripts" / "release_note.sh").read_text(encoding="utf-8")
    found = {int(m) for m in re.findall(r"macOS (\d+) or newer", text)}
    return (found.pop(), 0) if len(found) == 1 else None


def asks_for(data):
    """(major, minor) of the oldest macOS this file starts on.

    None when it is not a 64-bit Mach-O, and False when it is one that says
    nothing.
    """
    if len(data) < 32 or struct.unpack_from("<I", data)[0] != MAGIC_64:
        return None
    count = struct.unpack_from("<I", data, 16)[0]
    at = 32
    for _ in range(count):
        if at + 16 > len(data):
            return False
        cmd, size = struct.unpack_from("<II", data, at)
        if size < 8:
            return False
        if cmd == LC_BUILD_VERSION:
            v = struct.unpack_from("<I", data, at + 12)[0]
            return (v >> 16, (v >> 8) & 255)
        if cmd == LC_VERSION_MIN_MACOSX:
            v = struct.unpack_from("<I", data, at + 8)[0]
            return (v >> 16, (v >> 8) & 255)
        at += size
    return False


def files(arg):
    """Every (name, first bytes) under a file, a folder or an archive."""
    p = pathlib.Path(arg)
    if p.is_dir():
        for f in sorted(p.rglob("*")):
            if f.is_file():
                yield from files(f)
    elif p.name.endswith((".tar.gz", ".tgz")):
        with tarfile.open(p) as tar:
            for m in tar:
                if m.isfile():
                    yield pathlib.PurePosixPath(m.name).name, tar.extractfile(m).read(65536)
    elif p.is_file():
        with open(p, "rb") as fh:
            yield p.name, fh.read(65536)


def main():
    if len(sys.argv) < 2:
        print("usage: check_macos_floor.py FILE|FOLDER|ARCHIVE.tar.gz [...]")
        return 2
    print(f"\n{BLD}which macOS do these files ask for?{OFF}")
    floor = promised()
    if floor is None:
        print(f"  {YLW}??{OFF}    scripts/release_note.sh does not name one macOS version")
        return 2

    seen, high, silent = 0, 0, 0
    for arg in sys.argv[1:]:
        if not pathlib.Path(arg).exists():
            print(f"  {YLW}??{OFF}    {arg} is not here")
            silent += 1
            continue
        for name, head in files(arg):
            v = asks_for(head)
            if v is None:
                continue
            seen += 1
            if v is False:
                silent += 1
                print(f"  {YLW}??{OFF}    {name:16} does not say")
            elif v > floor:
                high += 1
                print(f"  {RED}FAIL{OFF}  {name:16} macOS {v[0]}.{v[1]}, and we promise {floor[0]}.{floor[1]}")
            else:
                print(f"  {GRN}ok{OFF}    {name:16} macOS {v[0]}.{v[1]}")
    print()
    if high:
        print("  A file above the floor was compiled without a deployment target.")
        print("  scripts/build_macos.sh sets it for everything built outside depends.\n")
        return 1
    if silent or not seen:
        print(f"  {seen} Mac program(s) read, {silent} without an answer. Nothing is proved.\n")
        return 2
    print(f"  {GRN}{BLD}all {seen} start on macOS {floor[0]}.{floor[1]}{OFF}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
