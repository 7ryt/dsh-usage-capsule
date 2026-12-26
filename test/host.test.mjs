import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { __test as t } from '../lib/index.js';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-usage-capsule-test-'));
}

test('trackDay: balance drops accumulate estimated spend', () => {
  const file = path.join(tempDir(), 'balance-days.json');
  let r = t.trackDay(100, { file, day: '2026-12-26' });
  assert.deepEqual(
    { first: r.entry.firstBalance, last: r.entry.lastBalance, topUp: r.entry.topUp, samples: r.entry.samples, spent: r.spent },
    { first: 100, last: 100, topUp: 0, samples: 1, spent: 0 },
  );
  r = t.trackDay(98.5, { file, day: '2026-12-26' });
  assert.equal(r.spent, 1.5);
  assert.equal(r.entry.samples, 2);
});

test('trackDay: a top-up is detected and does not count as negative spend', () => {
  const file = path.join(tempDir(), 'balance-days.json');
  t.trackDay(10, { file, day: '2026-12-26' });
  t.trackDay(8, { file, day: '2026-12-26' });
  let r = t.trackDay(58, { file, day: '2026-12-26' });
  assert.equal(r.entry.topUp, 50);
  assert.equal(r.spent, 2);
  r = t.trackDay(56.25, { file, day: '2026-12-26' });
  assert.equal(r.entry.topUp, 50);
  assert.equal(r.spent, 3.75);
  assert.equal(r.entry.firstBalance, 10);
  assert.equal(r.entry.lastBalance, 56.25);
});

test('trackDay: failed fetch (null balance) leaves the file untouched', () => {
  const file = path.join(tempDir(), 'balance-days.json');
  t.trackDay(20, { file, day: '2026-12-26' });
  const before = fs.readFileSync(file, 'utf8');
  const r = t.trackDay(null, { file, day: '2026-12-26' });
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(r.entry.samples, 1);
  assert.equal(r.spent, 0);
});

test('trackDay: invalid/corrupt storage is recovered and old entries are pruned', () => {
  const dir = tempDir();
  const file = path.join(dir, 'balance-days.json');
  fs.writeFileSync(file, '{ broken', 'utf8');
  let r = t.trackDay(5, { file, day: '2026-12-26' });
  assert.equal(r.spent, 0);
  const many = {};
  for (let i = 1; i <= 70; i++) {
    many[`2025-01-${String(i).padStart(2, '0')}`] = { firstBalance: 1, lastBalance: 0.5, topUp: 0, samples: 1 };
  }
  fs.writeFileSync(file, JSON.stringify(many), 'utf8');
  r = t.trackDay(7, { file, day: '2026-12-26' });
  const keys = Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')));
  assert.equal(keys.length, 60);
  assert.ok(keys.includes('2026-12-26'));
  assert.ok(!keys.includes('2025-01-01'));
});

test('historyFrom returns only the last 14 days with derived spend', () => {
  const snaps = {};
  for (let i = 1; i <= 20; i++) {
    snaps[`2026-12-${String(i).padStart(2, '0')}`] = { firstBalance: 10, lastBalance: 10 - i, topUp: 0, samples: i };
  }
  const h = t.historyFrom(snaps);
  assert.equal(h.length, 14);
  assert.equal(h[0].day, '2026-12-07');
  assert.equal(h.at(-1).day, '2026-12-20');
  assert.equal(h.at(-1).spent, 20);
});

test('migrateLegacySnapshot copies v1.0 history once without overwriting newer data', () => {
  const dir = tempDir();
  const from = path.join(dir, 'old', 'balance-days.json');
  const to = path.join(dir, 'new', 'balance-days.json');
  fs.mkdirSync(path.dirname(from), { recursive: true });
  fs.writeFileSync(from, '{"old":true}', 'utf8');
  assert.equal(t.migrateLegacySnapshot(from, to), true);
  assert.equal(fs.readFileSync(to, 'utf8'), '{"old":true}');
  fs.writeFileSync(from, '{"old":false}', 'utf8');
  assert.equal(t.migrateLegacySnapshot(from, to), false);
  assert.equal(fs.readFileSync(to, 'utf8'), '{"old":true}');
});

test('collectTodayTokens sums only sessions active today and computes cache hit', () => {
  const dir = tempDir();
  const now = new Date(2026, 11, 26, 14);
  const active = {
    record: {
      rows: {
        tokenUsage: {
          val: {
            totals: { uncachedInputTokens: 100, cacheReadTokens: 300, cacheWriteTokens: 100, outputTokens: 50 },
            last: { turn: 1, step: 2 },
          },
        },
      },
      updatedAt: now.getTime() - 1000,
    },
  };
  const old = {
    record: {
      rows: {
        tokenUsage: { val: { totals: { uncachedInputTokens: 999, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 999 } } },
      },
      updatedAt: new Date(2026, 11, 25, 23, 59).getTime(),
    },
  };
  fs.writeFileSync(path.join(dir, 'active.json'), JSON.stringify(active));
  fs.writeFileSync(path.join(dir, 'old.json'), JSON.stringify(old));
  fs.writeFileSync(path.join(dir, 'broken.json'), '{ nope');
  let r = t.collectTodayTokens({ dir, now });
  assert.equal(r.sessions, 1);
  assert.deepEqual(r.totals, { uncachedInputTokens: 100, cacheReadTokens: 300, cacheWriteTokens: 100, outputTokens: 50 });
  assert.equal(r.cacheHitRate, 0.6);

  // A projection file not touched since midnight is skipped as a fast path.
  const yesterday = new Date(2026, 11, 25, 12);
  fs.utimesSync(path.join(dir, 'active.json'), yesterday, yesterday);
  r = t.collectTodayTokens({ dir, now });
  assert.equal(r.sessions, 0);
  assert.equal(r.cacheHitRate, null);

  // ...but the full scan still finds it when mtime is ignored.
  r = t.collectTodayTokens({ dir, now, ignoreMtime: true });
  assert.equal(r.sessions, 1);
});

test('collectTodayTokens reports a missing projection directory', () => {
  const r = t.collectTodayTokens({ dir: path.join(tempDir(), 'missing') });
  assert.equal(r.error, 'no-projection-dir');
  assert.equal(r.sessions, 0);
  assert.equal(r.cacheHitRate, null);
});

test('fetchBalance maps missing keys and HTTP failures to stable codes', async () => {
  const originalFetch = globalThis.fetch;
  try {
    assert.deepEqual(await t.fetchBalance(null), { error: 'no-key' });
    globalThis.fetch = async () => ({ ok: false, status: 401 });
    assert.deepEqual(await t.fetchBalance('x'), { error: 'http-401' });
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '12.34', granted_balance: '0.00', topped_up_balance: '12.34' }] }) });
    assert.deepEqual(await t.fetchBalance('x'), { isAvailable: true, currency: 'CNY', total: 12.34, granted: 0, toppedUp: 12.34 });
    globalThis.fetch = async () => {
      const e = new Error('timed out');
      e.name = 'TimeoutError';
      throw e;
    };
    assert.deepEqual(await t.fetchBalance('x'), { error: 'timeout' });
    globalThis.fetch = async () => {
      throw new TypeError('network down');
    };
    assert.deepEqual(await t.fetchBalance('x'), { error: 'network' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('module exports host plugin metadata', async () => {
  const mod = await import('../lib/index.js');
  assert.equal(mod.name, 'dsh-usage-capsule');
  assert.deepEqual(mod.inject, ['webServer', 'credentials']);
  assert.equal(typeof mod.apply, 'function');
});
