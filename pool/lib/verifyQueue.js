// Copyright (c) 2026 The WAM Coin developers
// Distributed under the MIT software license, see COPYING.
//
// ===========================================================================
//  verifyQueue.js -- who is verified next, and who is refused when it is full
// ===========================================================================
//
//  Verifying a share costs this pool milliseconds of a scarce RandomX VM and
//  costs its sender a few hundred bytes, so the work is bounded twice: only
//  `slots` may be inside the native addon, and only `max` may be admitted in
//  all. Both bounds came from dang150296 (Urriki1502), 4 October 2026.
//
//  A BOUND WITH NO OWNER BELONGS TO WHOEVER ARRIVES FASTEST.
//
//  It was one global first-in-first-out line. The bound kept the pool alive
//  and did nothing about whose shares it was spent on: one address holding a
//  few dozen connections and sending random nonces filled every place, honest
//  shares arriving behind it were answered BUSY, and the pool stopped
//  accepting work at the price of one stranger's bandwidth -- with no proof of
//  work spent by him at all.
//
//  Reported by mpit, 10 December 2026, as "a plain global FIFO with no per-IP
//  or per-address fairness".
//
//  SO EACH ADDRESS WAITS IN ITS OWN LINE, AND THE LINES TAKE TURNS.
//
//    A slot that frees goes to the next address in rotation, not to the next
//    share. A flood of thirty from one address delays everybody else by one
//    share, not by thirty.
//
//    A full queue makes room for a newcomer by turning away the newest share
//    of whoever holds the most -- and only when that address would still hold
//    at least as much as the newcomer afterwards. So one farm behind one NAT
//    may use the whole queue while nobody else wants it, and can never use it
//    at somebody else's expense. There is no number to tune for that: the
//    share each address gets is whatever is left after everyone has asked.
//
//  A share turned away here is answered BUSY, which is our refusal and not a
//  bad share: it is not counted toward a ban, and the miner may send it again.
//
//  WHAT THIS DOES NOT DO. A crowd of addresses each holding one place fills
//  the queue and there is nobody heavier to turn away. That is what the ban is
//  for: garbage that IS verified counts against its address, and fifty of them
//  end it. Fairness decides who waits; it does not decide who is honest.
// ===========================================================================
'use strict';

class VerifyQueue {
    /**
     * @param {number} slots  how many may be verifying at once: the VM count,
     *                        so that no native worker ever waits on a VM while
     *                        holding one of the process's four pool threads
     * @param {number} max    how many may be admitted in all, waiting included
     */
    constructor(slots, max) {
        this.slots = slots;
        this.max = max;
        this.running = 0;
        this.admitted = 0;
        this.held = new Map();      // address -> places held, running included
        this.lines = new Map();     // address -> [resolve, ...], in turn order
    }

    /**
     * Ask for a place. Resolves true once the caller may verify, or false if
     * there is no place for it -- at once, or later if it is turned away while
     * waiting. A caller that was told true must call leave() exactly once; a
     * caller that was told false must not.
     */
    enter(who) {
        if (this.admitted >= this.max && !this._makeRoomFor(who)) {
            return Promise.resolve(false);
        }
        this.admitted++;
        this.held.set(who, (this.held.get(who) || 0) + 1);

        if (this.running < this.slots) {
            this.running++;
            return Promise.resolve(true);
        }
        return new Promise((resolve) => {
            const line = this.lines.get(who);
            if (line) line.push(resolve);
            else this.lines.set(who, [resolve]);
        });
    }

    /** Give the place back, and hand the slot to whoever's turn it is. */
    leave(who) {
        this._release(who);
        // Handed over, not released and re-taken. A slot that is free for an
        // instant is a slot a share arriving in that instant takes ahead of
        // everyone waiting, and the count of workers inside the addon passes
        // the VM count while the one it overtook is still being woken.
        const next = this._nextInTurn();
        if (next) next(true);
        else this.running--;
    }

    _release(who) {
        this.admitted--;
        const left = (this.held.get(who) || 0) - 1;
        if (left > 0) this.held.set(who, left);
        else this.held.delete(who);
    }

    /** The oldest share of the address whose turn it is; it goes to the back. */
    _nextInTurn() {
        for (const [who, line] of this.lines) {
            const resolve = line.shift();
            this.lines.delete(who);
            if (line.length) this.lines.set(who, line);
            return resolve;
        }
        return null;
    }

    /** Turn away the newest waiting share of the address holding the most. */
    _makeRoomFor(who) {
        let heaviest = null;
        let most = (this.held.get(who) || 0) + 1;
        for (const other of this.lines.keys()) {
            const n = this.held.get(other);
            if (n > most) { most = n; heaviest = other; }
        }
        if (heaviest === null) return false;

        const line = this.lines.get(heaviest);
        const turnedAway = line.pop();
        if (!line.length) this.lines.delete(heaviest);
        this._release(heaviest);
        turnedAway(false);
        return true;
    }
}

module.exports = VerifyQueue;
