#!/usr/bin/env python3
# Copyright (c) 2026 The WAM Coin developers
# Distributed under the MIT software license, see COPYING.
"""consensus_floor.py sees every rule move, and nothing else.

Each number of src/wam/wam-params.h and each `consensus.` field of the two
shared networks is changed by itself, and the fingerprint has to change with
it. Until v0.1.18 it did not for any number in wam-params.h: the pattern was
written for `static const`, and every line there is `static constexpr`.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import consensus_floor as floor  # noqa: E402

CHAIN = (ROOT / floor.CHAINPARAMS).read_text(encoding="utf-8")
PARAMS = (ROOT / floor.PARAMS).read_text(encoding="utf-8")
NOT_RULES = {"WAM_BIP44_COIN_TYPE", "WAM_DECIMALS", "WAM_REGTEST_GENESIS_TIME", "WAM_REGTEST_P2P_PORT",
             "WAM_MAINNET_RPC_PORT", "WAM_TESTNET_RPC_PORT", "WAM_REGTEST_RPC_PORT"}
SAME = floor.fingerprint_text(CHAIN, PARAMS)
bad, seen = [], 0


def ask(what, want, chain=CHAIN, params=PARAMS):
    global seen
    seen += 1
    if (floor.fingerprint_text(chain, params) != SAME) != want:
        bad.append(f"{what}: {'not seen' if want else 'called a rule'}")


# Every definition, found by its name and not by the pattern under test.
names = re.findall(r"^static constexpr [\w ]+\*? +(WAM_\w+)(?:\[\w+\])? *=", PARAMS, re.M)
assert len(names) >= 32, f"only {len(names)} definitions were found in {floor.PARAMS}"
for name in names:
    m = re.search(rf"^static constexpr [^;]*?\b{name}\b[^=;]*=\s*(?:\{{[^0-9;]*?|\"?)([0-9A-Za-z])", PARAMS, re.M)
    at = m.start(1)
    ask(name, name not in NOT_RULES, params=PARAMS[:at] + ("7" if PARAMS[at] != "7" else "6") + PARAMS[at + 1:])

# Every field a shared network sets, but for the two that decide no block.
classes = [(m.start(), m.group(1)) for m in re.finditer(r"^class (\w+)", CHAIN, re.M)] + [(len(CHAIN), "")]
for (start, name), (end, _) in zip(classes, classes[1:]):
    for m in re.finditer(r"^\s*consensus\.([\w.\[\]:]+)\s*=\s*([^;]+);", CHAIN[start:end], re.M):
        field, at = m.group(1), start + m.start(2)
        rule = name in ("CMainParams", "CTestNetParams") and field != "nMinimumChainWork"
        ask(f"{name} {field}", rule, chain=CHAIN[:at] + "7 + " + CHAIN[at:])

ask("a comment", False, params=PARAMS + "\n// static constexpr int WAM_COIN = 7;\n/* const int A = 7; */\n",
    chain=CHAIN + "\n// consensus.nSubsidyHalvingInterval = 7;\n")
if floor.fingerprint_text(CHAIN, "") is not None:
    bad.append("a file with no rule in it was read as one")

for b in bad:
    print(f"  FAIL  {b}")
if bad:
    sys.exit(1)
print(f"  ok    {seen} changes, each by itself: every rule is seen and nothing else is")
