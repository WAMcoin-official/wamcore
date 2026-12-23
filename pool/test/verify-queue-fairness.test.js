// Copyright (c) 2026 The WAM Coin developers
// Distributed under the MIT software license, see COPYING.
//
// ===========================================================================
//  verify-queue-fairness.test.js -- one address cannot spend everybody's turn
// ===========================================================================
//
//      node pool/test/verify-queue-fairness.test.js
//
//  WHAT WAS WRONG
//
//  verify-backpressure.test.js holds the first half: the verification queue
//  has a bottom, so a flood cannot take the process down. The bound said
//  nothing about WHOSE shares fill it. It was one global first-in-first-out
//  line, so an address with a few dozen connections sending random nonces
//  held every place in it, and honest shares arriving behind were answered
//  "verification queue full, please resubmit" -- by a pool that had stopped
//  accepting work, at the price of one stranger's bandwidth.
//
//  Reported by mpit, 10 December 2026.
//
//  WHAT IS CHECKED
//
//  The real processShare, with RandomX replaced by a hash that finishes when
//  a case says so and remembers the order it was asked in; and then the queue
//  itself, under a load nobody designed.
// ===========================================================================
'use strict';

const assert = require('assert');
const Module = require('module');

const addon = { order: [], waiting: [] };
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (/native$/.test(request)) {
        return {
            hash: (seed, header) => new Promise((resolve) => {
                addon.order.push(header.readUInt32LE(76));
                addon.waiting.push(() => resolve(Buffer.alloc(32, 0xff)));
            }),
            configure: () => {},
            seedForHeight: () => Buffer.alloc(32)
        };
    }
    return origLoad(request, parent, isMain);
};

const JobManager = require('../lib/jobManager');

const GRN = '\x1b[32m', RED = '\x1b[31m', BLD = '\x1b[1m', OFF = '\x1b[0m';
let pass = 0;
const failed = [];

async function test(name, fn) {
    addon.order = [];
    addon.waiting = [];
    try { await fn(); pass++; console.log(`  ${GRN}ok${OFF}    ${name}`); }
    catch (e) {
        failed.push(name);
        console.log(`  ${RED}FAIL${OFF}  ${name}\n        ${e.message}`);
    }
}

const quiet = { info() {}, warn() {}, error() {}, debug() {} };
const settle = () => new Promise((r) => setImmediate(r));

/** Let the oldest hash inside the addon finish, and everything after it move. */
async function finishOne() {
    const done = addon.waiting.shift();
    if (done) done();
    await settle();
}

function pool(vms, max) {
    const jm = new JobManager({}, {
        randomxVmCount: vms, maxPendingVerifications: max
    }, quiet);
    const claims = new Set();
    jm.validJobs.set('j1', {
        height: 100,
        curTime: Math.floor(Date.now() / 1000) - 10,
        seedHash: 'ab'.repeat(32),
        target: 0n,
        registerSubmit: (...a) => {
            const k = a.join(':');
            if (claims.has(k)) return false;
            claims.add(k);
            return true;
        },
        releaseSubmit: (...a) => claims.delete(a.join(':')),
        serializeCoinbase: () => Buffer.alloc(100),
        computeMerkleRoot: () => Buffer.alloc(32),
        serializeHeader: (root, nTime, nonce) => {
            const h = Buffer.alloc(80);
            h.writeUInt32LE(nonce, 76);
            return h;
        }
    });
    return jm;
}

/** Send one share; the answer is kept where a case can look without waiting. */
function send(jm, ip, nonce) {
    const share = { ip, nonce, answer: null };
    share.done = jm.processShare({
        jobId: 'j1',
        extranonce1: Buffer.from('aabbccdd', 'hex'),
        extranonce2Hex: '00000000',
        nTimeHex: Math.floor(Date.now() / 1000).toString(16).padStart(8, '0'),
        nonceHex: nonce.toString(16).padStart(8, '0'),
        workerName: `${ip}.rig`,
        difficulty: 1,
        ipAddress: ip
    }).then((r) => { share.answer = r.error[1]; return r; });
    return share;
}

const BUSY = /queue full/;
const FLOOD = '203.0.113.66';

(async () => {
    console.log(`\n${BLD}  one address cannot spend everybody's turn${OFF}\n`);

    await test('a full queue still takes a share from somebody else', async () => {
        const jm = pool(1, 8);
        const flood = [];
        for (let i = 1; i <= 8; i++) flood.push(send(jm, FLOOD, i));
        await settle();

        const honest = send(jm, '198.51.100.1', 100);
        await settle();

        assert.strictEqual(honest.answer, null,
            'one address filled all eight places and the honest share was '
            + `answered "${honest.answer}": the pool has stopped taking work`);
        assert.deepStrictEqual(flood.map((s) => s.answer).filter(Boolean).length, 1,
            'the place has to come from the address holding the most');
        assert.match(flood[7].answer, BUSY,
            'and from its newest share, not from one that waited longest');
        assert.strictEqual(jm.stats.verifyRejected, 1,
            'and an operator has to be able to see that it happened');
    });

    await test('and it is verified next in turn, not behind the flood', async () => {
        const jm = pool(1, 32);
        for (let i = 1; i <= 30; i++) send(jm, FLOOD, i);
        send(jm, '198.51.100.1', 100);
        await settle();
        for (let i = 0; i < 6; i++) await finishOne();

        const at = addon.order.indexOf(100);
        assert.ok(at >= 0 && at <= 2,
            (at < 0 ? 'six shares later it has not been verified'
                    : `it was verified after ${at} of the flood`)
            + '; thirty shares from one address have to delay everybody else by '
            + 'one share and not by thirty');
    });

    await test('an address alone may use the whole queue', async () => {
        // A farm behind one NAT is one address and hundreds of machines. A
        // fixed cap per address would refuse its work on an idle pool.
        const jm = pool(2, 16);
        const farm = [];
        for (let i = 1; i <= 16; i++) farm.push(send(jm, '192.0.2.10', i));
        await settle();
        assert.strictEqual(farm.filter((s) => s.answer).length, 0,
            'the pool was empty and a farm\'s shares were refused');
        for (let i = 0; i < 16; i++) await finishOne();
        assert.strictEqual(addon.order.length, 16);
    });

    await test('nobody is turned away for somebody who holds as much', async () => {
        const jm = pool(1, 8);
        const eight = [];
        for (let i = 1; i <= 8; i++) eight.push(send(jm, `198.51.100.${i}`, i));
        await settle();
        const ninth = send(jm, '198.51.100.9', 9);
        await settle();
        assert.match(ninth.answer || 'admitted', BUSY,
            'eight addresses with one share each, and the ninth took a place '
            + 'from one of them');
        assert.strictEqual(eight.filter((s) => s.answer).length, 0);
    });

    await test('a share that was turned away may be sent again', async () => {
        const jm = pool(1, 4);
        for (let i = 1; i <= 4; i++) send(jm, FLOOD, i);
        await settle();
        send(jm, '198.51.100.1', 100);
        await settle();
        for (let i = 0; i < 6; i++) await finishOne();

        const again = send(jm, FLOOD, 4);
        await settle();
        await finishOne();
        assert.ok(!/duplicate/.test(again.answer),
            'he was told to resubmit, did, and was refused as a duplicate');
    });

    await test('a minute of flood costs four honest miners nothing', async () => {
        // The shape of the report: one address, dozens of connections, random
        // nonces, as fast as the queue will take them -- and four miners
        // sending a share now and then.
        const jm = pool(4, 32);
        const honest = [];
        let n = 1000;
        for (let tick = 0; tick < 400; tick++) {
            for (let i = 0; i < 40; i++) send(jm, FLOOD, n++);
            if (tick % 10 === 0) {
                for (let m = 1; m <= 4; m++) honest.push(send(jm, `198.51.100.${m}`, n++));
            }
            for (let i = 0; i < 4; i++) await finishOne();
        }
        while (addon.waiting.length) await finishOne();
        const refused = honest.filter((s) => BUSY.test(s.answer || '')).length;
        assert.strictEqual(refused, 0,
            `${refused} of ${honest.length} honest shares were refused while one `
            + 'address flooded');
    });

    await test('and the counts survive a load nobody designed', async () => {
        const VerifyQueue = require('../lib/verifyQueue');
        let seed = 20261223;
        const rnd = (k) => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return (seed >>> 8) % k;
        };
        const q = new VerifyQueue(3, 12);
        const running = [];
        let asked = 0, answered = 0;

        const look = (where) => {
            const waiting = [...q.lines.values()].reduce((a, l) => a + l.length, 0);
            const held = [...q.held.values()].reduce((a, h) => a + h, 0);
            assert.ok(q.running <= 3, `${q.running} running on 3 slots, ${where}`);
            assert.ok(q.admitted <= 12, `${q.admitted} admitted of 12, ${where}`);
            assert.strictEqual(held, q.admitted, `the per-address counts drifted, ${where}`);
            assert.strictEqual(q.running + waiting, q.admitted, `a place was lost, ${where}`);
            assert.ok(!waiting || q.running === 3, `a free slot and a line, ${where}`);
            assert.ok([...q.lines.values()].every((l) => l.length), `an empty line, ${where}`);
        };

        for (let step = 0; step < 20000; step++) {
            if (rnd(3)) {
                const who = `a${rnd(rnd(2) ? 3 : 20)}`;
                asked++;
                q.enter(who).then((ok) => { answered++; if (ok) running.push(who); });
            } else if (running.length) {
                q.leave(running.splice(rnd(running.length), 1)[0]);
            }
            look(`step ${step}`);
            if (rnd(4) === 0) await null;
        }
        for (;;) {
            await settle();
            if (!running.length) break;
            q.leave(running.shift());
            look('draining');
        }
        assert.strictEqual(answered, asked, 'a share was never answered at all');
        assert.deepStrictEqual([q.running, q.admitted, q.held.size, q.lines.size],
                               [0, 0, 0, 0], 'something was left behind');
    });

    console.log();
    if (failed.length) {
        console.log(`${RED}${BLD}  ${failed.length} failed${OFF}, ${pass} passed`);
        for (const f of failed) console.log(`        ${f}`);
        process.exit(1);
    }
    console.log(`${GRN}${BLD}  ${pass} passed: the queue is bounded and it is `
                + `nobody's in particular${OFF}\n`);
})();
