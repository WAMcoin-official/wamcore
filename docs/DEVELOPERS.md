# Build on WAM

WAM is free software under the MIT licence, the same as Bitcoin Core. You may
take it, change it, run it, publish what you make of it, and sell it. You need
nobody's permission for that, ours included. The licence asks for one thing: that
its text, the file [COPYING](../COPYING), goes with every copy.

## What is open to you

**Your own copy.** Fork the repository on
[GitLab](https://gitlab.com/WAMCoin/wam-coin),
[GitHub](https://github.com/WAMcoin-official/wamcore) or
[Gitea](https://gitea.com/WAMCoin/wam-coin), or keep it on your own disk. The
three are the same, commit for commit.

**Your own build.** Publish it under your own name, signed with your own key.
Say that it is yours, so that nobody takes it for ours.

**Your own service.** Run a node, a [pool](POOL_OPERATOR.md), an explorer or an
Electrum server. There is nothing to register and nobody to ask.

**Your own program.** The node answers the same calls as Bitcoin Core v28.1, so
what speaks to Bitcoin can be taught to speak to WAM. The numbers it needs are
on [one page](LISTING_PACKAGE.md).

One thing nobody can do alone, and neither can we: change the rules of the
chain. The 22,000,000 cap, the halving, the founder's lock, the treasury rule
and RandomX are checked by every node in every block. A version with other
rules is another coin.

## Where to begin

On Ubuntu 22.04 or 24.04:

```bash
git clone https://gitlab.com/WAMCoin/wam-coin.git && cd wam-coin
./install.sh --build-only
```

Then a private chain on your own machine. Nobody else is on it, its coins are
worth nothing, and a block comes when you ask for one:

```bash
wamd -regtest -daemon
wam-cli -regtest -rpcwait createwallet dev
wam-cli -regtest -generate 101
wam-cli -regtest getbalance
```

The last line answers `47.50000000`: your first block, less the treasury's 2.5,
ready to spend after a hundred more. `wam-cli -regtest stop` ends it.

Then read, in this order:

1. `python3 scripts/patch_upstream.py --list` prints every change WAM makes to
   Bitcoin Core, and why. It takes a quarter of an hour, and then you know what
   this coin is.
2. [CONTRIBUTING.md](../CONTRIBUTING.md): how the source is put together, and
   what a change has to pass.
3. [BUILD.md](BUILD.md): building each program.
4. [ROADMAP.md](ROADMAP.md): where this goes.

## Work that is paid

The treasury pays for the work in the list below, in WAM: 500 for a small piece,
1,500 for a medium one, 3,000 for a large one.

**Take it.** Say which piece you want, in an
[issue](https://gitlab.com/WAMCoin/wam-coin/-/work_items) or on
[Discord](https://discord.gg/Gxvmrjy9Qb). One piece goes to one person, or one
team, and nobody holds two at a time. We write here that it is taken.

**Show it.** Something every two weeks, even if it is half done. After two weeks
of silence the piece is open again.

**Finish it.** It is finished when it does what its entry says, on our machine
as well as on yours, and when it is merged here, or published under an open
licence if it belongs to another project. Use the tools you like, and be ready
to explain every line.

**Be paid.** On the Friday after. Send your WAM address to WAM Core on Discord,
in a private message. The payment is published in [the ledger](TREASURY_LEDGER.md)
with your name, what you built and the amount. The name is required. No identity
document is.

You want to build something that is not in the list? Tell us before you begin. If
WAM needs it, we agree on the amount first. Work that was not agreed on before it
began is welcome, and it is not paid.

The treasury does not pay for a change to the rules of the chain, for being
listed anywhere, or for translation.

A security hole is another matter. It goes to us in private, and it has
[its own table](../SECURITY.md).

## The list

| Work | WAM | |
|---|---|---|
| [Linux files for ARM](#linux-files-for-arm) | 1,500 | in review |
| [XMRig mines WAM](#xmrig-mines-wam) | 1,500 | open |
| [Addresses in the explorer](#addresses-in-the-explorer) | 1,500 | open |
| [WAM in BTCPay Server](#wam-in-btcpay-server) | 1,500 | open |
| [A pool nobody owns](#a-pool-nobody-owns) | 3,000 | open |
| [A node in one command](#a-node-in-one-command) | 500 | open |
| [An installer for Windows](#an-installer-for-windows) | 500 | open |

### Linux files for ARM

Whoever has a Raspberry Pi or a small ARM server has to build WAM from source
today.
[This merge request](https://gitlab.com/WAMCoin/wam-coin/-/merge_requests/1)
builds the node, the miner and the wallet for it.

Finished when it is merged, the miner's self-test and the unit tests pass on a
real ARM processor, and a node there has synced from block 0.

### XMRig mines WAM

Many people who mine with a processor already run [XMRig](https://xmrig.com). It
knows RandomX, but it looks for the nonce at byte 39 of the header, where Monero
keeps it. WAM has Bitcoin's header of 80 bytes, with the nonce at byte 76. XMRig
already mines one coin with that header, Raptoreum, and speaks Bitcoin's stratum
to its pools. So both halves are there, and nobody has joined them.
What a WAM pool sends is written at the top of
[stratumServer.js](../pool/lib/stratumServer.js).

Finished when a public branch of XMRig builds on Linux and Windows and mines on
a WAM pool, its shares are accepted before and after the RandomX key changes,
and the change has been offered to XMRig. What they answer is theirs. On a
private chain the key changes every 64 blocks, so you can watch it happen.

### Addresses in the explorer

The [explorer](../explorer/README.md) finds a block or a transaction. It does
not find an address, so nobody can look up their own payments in it. The node
keeps no index of addresses. An Electrum server does, and one can stand beside
the explorer.

Finished when an address shows its balance and its transactions, a wrong one
gets a clear answer, the limit on requests covers the new page too, there are
tests for it, and the explorer still needs no npm package.

### WAM in BTCPay Server

[BTCPay Server](https://btcpayserver.org) lets a shop take payment into its own
wallet, with no company in between. NBitcoin, the library under it, has known
WAM since NBitcoin.Altcoins 6.0.15. Two steps are left: the few lines that
[NBXplorer](https://github.com/btcpayserver/NBXplorer/blob/master/CONTRIBUTING.md)
asks for, and a [plugin](https://docs.btcpayserver.org/Development/Altcoins/),
which is how BTCPay takes a new coin.

Finished when, on a private chain, a shop makes an invoice in WAM, it is paid
and it settles, the plugin is public, and both steps have been offered to those
projects.

### A pool nobody owns

A pool holds its miners' coins until it pays them, and the miners trust whoever
runs it. [P2Pool](https://github.com/SChernykh/p2pool) does without that for
Monero: the miners keep a small chain of shares among themselves, and every
block pays all of them directly. WAM allows the same. The first transaction of a
block has to pay the treasury its share, and may divide the rest among as many
addresses as it likes.

Finished when, on a private chain, several miners with no server between them
find blocks that pay each of them by the work done, a node that lies about its
work is refused, and it runs on Linux and Windows.

### A node in one command

A recipe for Docker: one command, and a node is running and syncing. There is
none in the repository.

Finished when it takes our signed release and stops if the signature is wrong,
the node runs as an ordinary user, the chain outlives the container, the RPC
port is closed to the outside, and a test in the repository shows all of that.

### An installer for Windows

The wallet for Windows is a zip file. You unpack it, and every new version is
one more folder. Bitcoin Core has a recipe for an installer, `share/setup.nsi.in`,
and in our tree it still carries Bitcoin's names: it would put WAM in a folder
called Bitcoin.

Finished when it is built on Linux with the other Windows files, carries WAM's
name and icon, puts a new version in the place of the old one, and can be
removed again. None of this may touch the folder that holds the wallet.
