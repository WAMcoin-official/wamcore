# Cutting a release

A release is built and attacked on machines this project owns, signed by the
founder, put on our own host, and tagged last. Linux and Windows are built
here. macOS needs a Mac, and the one we can borrow is asked for once, when
everything else is finished.

Two things hold from the first step to the last:

* **Nobody is told about a file before it is there.** The documents of a
  release name files a reader can fetch only after step 4b, so its commits stay
  off `main` until then.
* **What has left is not taken back.** A tag is pushed once and never moved. If
  something is wrong after it, the next release corrects it.

| step | |
|---|---|
| 0 | the laboratory attacks it |
| 1, 1b | the documents and the example configuration name it |
| 2 | what will be said is written, and the founder reads it |
| 3 | Linux and Windows are built and tried here |
| 3b | macOS, by one request |
| 4 | the founder signs nine files |
| 4b | our host serves them, and they are fetched back and run |
| 4c | `main`, the site, the laboratory, and the tag last |
| 4d | our own nodes run it |
| 5 | the announcement, and one more sweep |

## 0. Attack it first

[wam-lab](https://gitlab.com/WAMCoin/wam-lab) keeps one experiment for every
release, from v0.1.18 on. Copy the last one, write its question from what
`git log <last tag>..HEAD` says was fixed, commit the question, and only then
run it: every attack against the last published version and against this one,
with a real node on a private regtest chain, a real Redis, the real pool and
miner and the files people download. What still succeeds is repaired and
attacked again. The result says

```
Release: v0.1.18
Attacked: <the full commit>
Outcome: works with changes
```

and this asks whether the release may leave:

```
python3 scripts/check_release_was_attacked.py v0.1.18
```

The push guard asks the same when the tag is pushed, for any home. If anything
people run has changed since, other than the version number, the answer is no
and the release is attacked again. That takes five minutes, so it is done twice:
when the fixes are in, and with the files of step 3.

A unit test cannot stand in for it, because it is written by the hand that
wrote the fix. The first release attacked this way had four repairs of its own
that were wrong, and no test we had said so.

The laboratory's commits stay here until step 4c. Until then they are a
working kit against the version everybody runs.

The node is Bitcoin Core underneath, so its published list is read again too,
and a release may not lack a fix that is on it:

```
python3 scripts/check_upstream_cves.py --release --online
```

## 1. Move every documented version

```
python3 scripts/set_version.py 0.1.18 --dry-run
python3 scripts/set_version.py 0.1.18
git add -A && git commit
```

It finds the documents rather than keeping a list of them, and rebuilds every
page of the site whose source moved. A line that names an old version on
purpose is kept by the marks `scripts/lib/quoted.py` describes.

`patch_upstream.py` carries the same number, and it is what the built programs
report. Packaging and the tag check both refuse when the programs, the
documents and the tag do not agree.

## 1b. The example configuration

```
python3 scripts/check_example_conf.py --bin <folder holding wamd>
bash scripts/gen_wam_conf.sh <folder holding wamd>
```

`share/examples/wam.conf` lists every option the node accepts, out of the
node's own help, and nothing makes it again by itself. If the check says an
option is missing, generate it, commit it and build again: an option the file
does not name reads to an operator as a thing the node cannot do.

## 2. Write what will be said, and have it read

Everything in this step is shown to the founder before anything is published.

**The note** is `posts/<version>/TAG_MESSAGE.txt`. It becomes the message of
the tag, which is the page GitLab shows, so it is written for its readers from
the first line. The bot sends the paragraphs above the first rule of dashes to
Telegram and Discord, up to twelve lines, with nobody in between: those have to
stand alone, and name everything that is new. Read what it would send, and ask
whether it covers what is shipped:

```
node -e "
const A = require('./bots/announce.js');
const { releaseBody } = require('./bots/lib/release_body.js');
const { toDiscord } = require('./bots/lib/markup.js');
const txt = require('fs').readFileSync('posts/v0.1.18/TAG_MESSAGE.txt','utf8');
console.log(toDiscord(A.releaseMessage({ tag:'v0.1.18', name:'WAM Coin v0.1.18',
  url:'https://gitlab.com/WAMCoin/wam-coin/-/tags/v0.1.18',
  body: releaseBody(txt), prerelease:true })));
"
python3 scripts/test/test_announcement_covers_release.py posts/v0.1.18/TAG_MESSAGE.txt
```

**If a value two nodes must agree on has changed, the note has a line that
begins `MANDATORY:`.** The bot then posts the release as an update that is
required, and `install.sh` tells every older clone. `check_tag.py` compares the
values with those of the tag before, and refuses a tag that has the line without
a change, or a change without the line.

**`RELEASE.txt`**, which every archive carries, comes out of one script. Print
it for each platform, and for the wallet, and read it:

```
bash scripts/release_note.sh --platform linux --version v0.1.18 --with-gui
bash scripts/release_note.sh --platform linux --version v0.1.18 --part wallet
```

It says what was tried on that system before the files were signed, and what it
says is what step 3 does. If one of them is not done, the sentence goes.

**The posts** for X, Bluesky and Bitcointalk are files beside the note. A new
channel, or a name that is lost, means a new revision of `CHANNELS.txt`, signed
in step 4 with the release.

## 3. Build Linux and Windows, here

From a clean clone, one for each system. After this, nothing that a build reads
or an archive holds is committed any more. What may still change is `posts/` and
a signed `CHANNELS.txt`, and the laboratory's result in its own repository.

The clone goes in `/opt/wam-release`, and not in a home folder: a compiler
writes the folder it works in into the program, and a login name would go out
with it. `check_builder_name.py` reads every archive for one, when it is packed
and once more before the release is signed. Create the folder once, as root, and
give it to the account that builds.

Linux, on Ubuntu 22.04, whose C library is the oldest the release supports:

```
git clone <this repository> /opt/wam-release/v0.1.18 && cd /opt/wam-release/v0.1.18
bash scripts/fetch-upstream.sh
WAM_WITH_GUI=1 bash scripts/build_linux.sh
bash scripts/package_release.sh --version v0.1.18      # out/release/
```

Windows, on Ubuntu 24.04, which has the cross-compiler:

```
git clone <this repository> /opt/wam-release/v0.1.18 && cd /opt/wam-release/v0.1.18
bash scripts/fetch-upstream.sh
WAM_WITH_GUI=1 bash scripts/build_windows.sh           # out/windows/
```

The libraries take the longest. `build/wam-core/depends/built` and
`depends/sources` of the last build can be copied into the new clone: every one
is named by the hash of its recipe, and one that does not match is built again.
A library remembers the folder it was compiled in, and its hash does not, so
`built` is copied only from a build that was made in `/opt/wam-release`.

Windows is packed too before it is tried, on a machine that has `zip`:

```
bash scripts/package_platform.sh --platform windows --version v0.1.18 --from out/windows
```

**Try what comes out of the archives.** Packing rewrites the header of a
program, so the files that are tried are the ones a person unpacks, and not the
ones the compiler left. On Linux:

| | |
|---|---|
| it starts where nothing is installed | `bash scripts/test/test_bare_root.sh out/release` |
| the node accepts the miner's block | `bash scripts/test/test_platform_check.sh <folder of programs>` |
| the wallet opens | `bash scripts/test/test_wallet_opens.sh <wam-qt>` |
| hardening, libraries, TLS | `check_binary_hardening.sh`, `check_shared_deps.sh`, `check_miner_tls.sh`, all in `scripts/` |
| three nodes are a network | `bash scripts/test/isolated_network.sh --tree <the unpacked archive>` |
| a stranger installs and runs it | `bash scripts/test/stranger.sh v0.1.18 --from out/release` |

The consensus tests and the miner's vectors run inside `build_linux.sh`, which
stops if one fails. Windows programs do not run where they are built, so all of
it is done on Windows, in Git Bash. The consensus tests are a program of their
own, in `out/windows-tests`, which is not packed:

```
./test_bitcoin.exe --run_test='wam_*'
bash scripts/check_binary_hardening.sh <the three .zip files>
bash scripts/check_miner_tls.sh <folder of programs>/wam-miner.exe
bash scripts/test/test_platform_check.sh <folder of programs>
bash scripts/test/test_wallet_opens.sh <wam-qt.exe>
```

**Both nodes read the same chain.** Each is given a stored copy of the test
chain and checks every block of it from genesis, with its network off. The last
two lines, the tip and the hash of every coin there is, have to be the same on
both:

```
bash scripts/test/test_platform_consensus.sh <folder of programs> --from <blocks>
```

`<blocks>` is a copy of `testnet3/blocks` of a node on the test network: the
`blk*.dat` files, and `xor.dat`.

`test_platform_solo.sh` goes one step further and mines two blocks on a private
chain. It belongs on hardware this project owns and nowhere else: a host's
machine is never given work to hash, on any chain.

The laboratory then attacks the commit once more, with the files that will be
published. A release leaves when `bash scripts/sweep.sh` has nothing left to say about it
except that it is not published yet.

## 3b. macOS, by one request

A Mac program is built on a Mac, and the one we use is GitHub's, through
`.github/workflows/platform-build.yml`. It builds, packs and keeps the archives,
and only then tests them, with every network switched off: nothing it does can
reach anybody, and nothing is lost if a test fails.
[HOSTING_RULES](HOSTING_RULES.md) says what may run there.

It is asked for **once**, after everything above is final, because it builds the
commit that will be tagged:

1. Look at <https://www.githubstatus.com>. If Actions has a problem, wait.
2. Ask whether builds are on:
   `gh api repos/WAMcoin-official/wamcore/actions/permissions`. They are kept
   off between releases. A request made while they are off is accepted, given a
   number, and never gets a machine: turning them on afterwards does not start
   it, and it cannot be cancelled either ("has not been queued yet"). Turning
   them on is the owner's decision, for this one build, and they are turned off
   again when it ends.
3. Push the commit to GitHub on a branch named for the release, not to `main`:
   `git push github HEAD:refs/heads/release/v0.1.18`. From that moment anybody
   can read what the release repairs, so this is done on the day it goes out.
4. Ask, once:

```
gh workflow run platform-build.yml --repo WAMcoin-official/wamcore \
    --ref release/v0.1.18 -f version=v0.1.18
```

GitHub gives up on a request for a Mac after fifteen minutes, and at the end of
2026 it is often short of them. So the one run waits in eight turns, two hours
in all: a turn begins only when the turn before it was given no machine, and
the first that is given one is the build. That takes about forty minutes.

Ask in the small hours, UTC, when fewer people do. If all eight turns pass, it is
not asked for again that day. A run that fails is read, not repeated. The release
waits: it does not go out without macOS.

```
gh run download <run id> --repo WAMcoin-official/wamcore -n wam-macos-arm64 -D <folder>
python3 scripts/check_macos_floor.py <folder>/*.tar.gz
bash scripts/check_binary_hardening.sh <folder>/*.tar.gz
```

## 4. Sign it

All nine archives go into one folder: a node, a miner and a wallet for each of
the three systems. The lines of `SHA256SUMS` are computed from the files on this
disk, not copied out of a log:

```
cd <folder> && sha256sum wam-*.tar.gz wam-*.zip > SHA256SUMS
python3 scripts/lib/components.py v0.1.18 <folder>/SHA256SUMS     # what is missing
```

The founder signs, on the machine with the USB stick. **Git Bash, not
PowerShell**, which has no `gpg` on its path:

```
bash scripts/sign_release.sh <folder>
bash scripts/sign_channels.sh          # when CHANNELS.txt has a new revision
```

`sign_release.sh` refuses until every file of the list is there and hashes to
its line, every name carries the version this checkout builds, no platform is
missing, and no file names the person who built it. It makes its keyring on the
USB stick, destroys it on the way out, and verifies its own signature against
the published fingerprint before it says it is done.

`SHA256SUMS` is not the release. It is a list of promises about the release,
and signing one that came over the network turns somebody else's list into our
word. That is why the files are on the disk and the hashes are made again.

## 4b. Put it on our host, and fetch it back

Every page this project publishes sends readers to
`wamcoin.org/downloads/<version>/`, which is `/var/www/wam-downloads/<version>/`
on the machine that serves the site.

```
ssh root@<host> mkdir -p /var/www/wam-downloads/v0.1.18
scp SHA256SUMS SHA256SUMS.asc wam-*.tar.gz wam-*.zip \
    root@<host>:/var/www/wam-downloads/v0.1.18/
bash scripts/check_release_ready.sh v0.1.18
bash scripts/test/stranger.sh v0.1.18
```

`check_release_ready.sh` fetches every file as a stranger fetches it and
verifies the signature against the fingerprint in SECURITY.md. `stranger.sh`
then installs and runs them: the binaries come out of the published archives,
the verification is the one we tell readers to use, and the chain is made from
an empty directory.

Nobody has been told yet, so a failure here costs another upload and not a
correction in six places.

## 4c. `main`, the site, the laboratory, and the tag last

The files exist, so the documents may name them. `main` goes to every home and
the site is deployed in the same minute, because a page and the repository it
quotes must not disagree for long:

```
WAM_SHIP=1 git push origin main
bash scripts/deploy.sh <host>
git push gitea main
git push github main
```

Then the laboratory's repository, because the note links to it. Then the tag:

```
git tag -a v0.1.18 -F posts/v0.1.18/TAG_MESSAGE.txt
python3 scripts/check_tag.py v0.1.18
git push origin v0.1.18 && git push gitea v0.1.18 && git push github v0.1.18
python3 scripts/check_mirrors.py
```

`check_tag.py` reads the tag against the file the founder read. The push guard
runs it too, together with the question of step 0, for every home. A tag that is
refused is corrected here. One that has left stays as it is.

## 4d. Our own machines run it

```
bash scripts/upgrade_seeds.sh v0.1.18 --hosts "<the addresses that are up>"
```

Publishing moves files. It does not upgrade a node, not even ours, and the
explorer's version panel counts nodes. Each host downloads the published
archive and `install_release.sh` verifies it before moving anything, so our own
upgrade takes the path a stranger takes. One host at a time: one that does not
come back stops the run with the others untouched.

## 5. Afterwards

The bot announces the release to Telegram and Discord when it sees the signed
files. If it is not running, the command of step 2 prints its text and a person
posts it. The founder publishes the other posts.

```
bash scripts/sweep.sh --nodes "<the addresses that are up>"
```

`published download is this network` and `the published release is signed` read
what the public is served, and they are why the sweep is worth running after a
release as well as before it. The listings that name a version are brought up to
date one venue at a time, by hand.
