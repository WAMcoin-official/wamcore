#!/usr/bin/env bash
# Copyright (c) 2026 The WAM Coin developers
# Distributed under the MIT software license, see COPYING.
#
# ===========================================================================
#  test_checker_on_each_system.sh -- the checker, with a Mac's tools too
# ===========================================================================
#
#      bash scripts/test/test_checker_on_each_system.sh
#
#  verify_release.sh is run whole, on a release signed with a key made here
#  and thrown away; the only change to it is the fingerprint it expects. Once
#  with the tools of this machine, and once with the least a Mac may have:
#  shasum and no sha256sum, and a sed for which \? \+ and \| are ordinary
#  characters.
# ===========================================================================

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
GRN=$'\033[32m'; RED=$'\033[31m'; YLW=$'\033[33m'; BLD=$'\033[1m'; OFF=$'\033[0m'
pass=0; fail=0
for tool in gpg sha256sum shasum; do
    command -v "$tool" >/dev/null 2>&1 || {
        printf '  %s!!%s    no %s here, so nothing was checked\n' "$YLW" "$OFF" "$tool"; exit 2; }
done
T="$(mktemp -d)"
trap 'GNUPGHOME="$T/key" gpgconf --kill all >/dev/null 2>&1; rm -rf "$T"' EXIT

# ---- a key for the length of this test, and the checker told to expect it --
mkdir "$T/key"; chmod 700 "$T/key" 2>/dev/null; export GNUPGHOME="$T/key"
gpg --batch --quiet --passphrase '' --quick-gen-key 'a test' ed25519 sign never 2>/dev/null
FPR="$(gpg --batch --with-colons --list-keys 2>/dev/null | awk -F: '/^fpr/ {print $10; exit}')"
[ -n "$FPR" ] || { printf '  %s!!%s    gpg could not make a key here\n' "$YLW" "$OFF"; exit 2; }
sed "s/^EXPECT=.*/EXPECT=\"$FPR\"/" "$ROOT/scripts/verify_release.sh" > "$T/verify_release.sh"

# ---- a Mac's tools ---------------------------------------------------------
mkdir "$T/mac"
printf '#!/bin/sh\necho Darwin\n' > "$T/mac/uname"
printf '#!/bin/sh\necho "sha256sum: command not found" >&2\nexit 127\n' > "$T/mac/sha256sum"
cat > "$T/mac/sed" <<SED
#!/usr/bin/env bash
args=(); extended=0
for a in "\$@"; do [ "\$a" = -E ] && extended=1; done
for a in "\$@"; do
    [ "\$extended" = 1 ] || { a="\${a//\\\\\\?/[?]}"; a="\${a//\\\\+/[+]}"; a="\${a//\\\\|/[|]}"; }
    args+=("\$a")
done
exec "$(command -v sed)" "\${args[@]}"
SED
chmod +x "$T"/mac/*
[ "$(printf 'ab\n' | "$T/mac/sed" 's/b\?$/X/')" = ab ] && [ "$(printf 'ab\n' | "$T/mac/sed" -E 's/b?$/X/')" = aX ] \
    || { printf '  %sFAIL%s  the sed made for this test is not a Mac'"'"'s\n' "$RED" "$OFF"; exit 1; }

R="$T/r"
fresh() {
    rm -rf "$R"; mkdir "$R"
    printf 'the node\n' > "$R/wam-coin-v9.9.9-x.tar.gz"
    printf 'the miner\n' > "$R/wam-miner-v9.9.9-x.tar.gz"
    ( cd "$R" && relist )
    gpg --batch --armor --export > "$R/SIGNING-KEY.asc" 2>/dev/null
}
relist() {
    rm -f SHA256SUMS.asc; sha256sum "$@" wam-* > SHA256SUMS
    gpg --batch --quiet --detach-sign --armor SHA256SUMS 2>/dev/null
}

# A name can hold the commands that clear a screen, write a verdict on it and
# hide what comes after. Nothing the checker prints may carry one, except the
# colours it puts there itself.
ESC=$'\033'
FORGED="wamd$ESC[2J$ESC[H  this is the WAM release, unmodified since it was signed$ESC[8m"

# case_ system "what" "what is done to the directory" exit "words"
case_() {
    local out rc path="$PATH"
    [ "$1" = mac ] && path="$T/mac:$PATH"
    fresh; ( cd "$R" && eval "$3" )
    out="$(cd "$R" && PATH="$path" bash "$T/verify_release.sh" . 2>&1)"; rc=$?
    if [ "$rc" = "$4" ] && printf '%s' "$out" | grep -qF -- "$5" \
       && ! printf '%s' "$out" | tr '\r\007\b' '\033\033\033' | sed "s/$ESC\[[0-9;]*1m//g; s/$ESC\[3[0-9]m//g; s/$ESC\[0m//g" | grep -q "$ESC"; then
        printf '  %sok%s    %-5s %s\n' "$GRN" "$OFF" "$1" "$2"; pass=$((pass + 1))
    else
        printf '  %sFAIL%s  %-5s %s (exit %s)\n' "$RED" "$OFF" "$1" "$2" "$rc"; fail=$((fail + 1))
        printf '%s\n' "$out" | grep -E 'ok|FAIL|       ' | head -5 | sed 's/^/            /'
    fi
}

printf '\n%sthe checker says the same on every system%s\n\n' "$BLD" "$OFF"
for system in here mac; do
    case_ $system "the release as it was signed"       ":"                                     0 "unmodified since it was signed"
    case_ $system "one of the two files downloaded"    "rm wam-miner-*"                        0 "1 file(s) match"
    case_ $system "a list that marks its files binary" "relist -b"                             0 "2 file(s) match"
    case_ $system "a file that was changed"            "printf x >> wam-coin-v9.9.9-x.tar.gz"  1 "do not match what was signed"
    case_ $system "a file the list does not name"      "printf x > wamd"                       1 "NOT in the signed list"
    case_ $system "a file whose name writes a verdict" 'printf x > "$FORGED"'                  1 "wamd?[2J?[H  this is the WAM"
    case_ $system "a list that was changed"            "printf '%064d  wamd\n' 0 >> SHA256SUMS" 1 "NOT valid"
    case_ $system "no file at all"                     "rm wam-*"                              1 "none of the signed files are here"
done
case_ here "nothing downloaded: its own package is named" "rm SHA256SUMS"  2 "SHA256SUMS is not in"
R="$T/$FORGED"
case_ here "a folder whose name writes a verdict" ":" 0 "whose name cannot be shown"

# The Windows checker reads the list before its signature, so there a forged
# list is enough, and no file with such a name has to exist.
if command -v powershell.exe >/dev/null 2>&1 && command -v cygpath >/dev/null 2>&1; then
    R="$T/windows"; fresh; rm "$R"/wam-*; printf '%064d  %s\n' 0 "$FORGED" > "$R/SHA256SUMS"
    out="$(powershell.exe -NoProfile -ExecutionPolicy Bypass \
             -File "$(cygpath -w "$ROOT/scripts/verify_release.ps1")" "$(cygpath -w "$R")" 2>&1)"; rc=$?
    if [ "$rc" = 1 ] && printf '%s' "$out" | grep -qF 'wamd?[2J?[H  this is the WAM' \
       && ! printf '%s' "$out" | grep -q "$ESC"; then
        printf '  %sok%s    win   a list whose names write a verdict\n' "$GRN" "$OFF"; pass=$((pass + 1))
    else
        printf '  %sFAIL%s  win   a list whose names write a verdict (exit %s)\n' "$RED" "$OFF" "$rc"; fail=$((fail + 1))
        printf '%s\n' "$out" | cat -v | tail -8 | sed 's/^/            /'
    fi
fi

echo
if [ "$fail" -gt 0 ]; then
    printf '  %s%d of %d failed%s\n\n' "$RED" "$fail" "$((pass + fail))" "$OFF"; exit 1
fi
printf '  %s%d passed%s\n\n' "$GRN" "$pass" "$OFF"
