import test from 'node:test';
import assert from 'node:assert/strict';

const noop = () => {};
const stubReact = {
  createElement: () => null,
  useState: (v) => [v, noop],
  useEffect: noop,
  useLayoutEffect: noop,
  useMemo: (fn) => fn(),
  useRef: (v) => ({ current: v }),
  useCallback: (fn) => fn,
};
const stubReactDOM = { createPortal: (node) => node };
let exported = null;
let moduleId = null;

globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      moduleId = definition.id;
      exported = definition.factory((id) => {
        if (id === 'react') return stubReact;
        if (id === 'react-dom') return stubReactDOM;
        throw new Error('unexpected module ' + id);
      });
    },
  },
};

await import('../lib/client.js');
const t = exported.__test;

test('client registers under the npm package id and exposes a slot component', () => {
  assert.equal(moduleId, 'dsh-usage-capsule');
  assert.deepEqual(exported.inject, ['slots']);
  let registered = null;
  const ctx = {
    slots: {
      inject(name, fn) {
        assert.equal(name, 'conversation.chat.assistant-actions');
        fn();
      },
      register(desc, component) {
        registered = { desc, component };
        return noop;
      },
    },
  };
  exported.apply(ctx);
  assert.equal(registered.desc.id, 'dsh-usage-capsule');
  assert.equal(registered.desc.name, 'conversation.chat.assistant-actions');
  assert.equal(typeof registered.component, 'function');
});

test('currency formatting', () => {
  assert.equal(t.money(25.28, 'CNY'), '¥25.28');
  assert.equal(t.money(1234.5, 'CNY'), '¥1,234.50');
  assert.equal(t.money(-1.5, 'CNY'), '-¥1.50');
  assert.equal(t.money(0.003, 'CNY'), '¥0.0030');
  assert.equal(t.money(12.5, 'USD'), '$12.50');
  assert.equal(t.money(12.5, 'EUR'), '12.50 EUR');
  assert.equal(t.money(null, 'CNY'), '—');
  assert.equal(t.moneyNumber(25.28), '25.28');
  assert.equal(t.moneyNumber(12345.6), '12,345.60');
});

test('token / integer / percent formatting', () => {
  assert.equal(t.integer(1234567), '1,234,567');
  assert.equal(t.compactTokens(999), '999');
  assert.equal(t.compactTokens(1500), '1.5K');
  assert.equal(t.compactTokens(1234567), '1.23M');
  assert.equal(t.compactTokens(1_000_000_000), '1B');
  assert.equal(t.compactTokens(0), '0');
  assert.equal(t.percent(0.6), '60.0%');
  assert.equal(t.percent(null), '—');
});

test('series builds a zero-filled seven-day window from server history', () => {
  const rows = t.series(
    [
      { day: '2026-12-26', spent: 3.25, samples: 5 },
      { day: '2026-12-24', spent: 1, samples: 2 },
      { day: '2026-12-23', spent: 0, samples: 0 },
    ],
    '2026-12-26',
    7,
  );
  assert.equal(rows.length, 7);
  assert.equal(rows[0].key, '2026-12-20');
  assert.equal(rows[0].label, '12/20');
  assert.equal(rows[6].key, '2026-12-26');
  assert.equal(rows[6].spent, 3.25);
  assert.equal(rows[6].hasData, true);
  assert.equal(rows[6].isToday, true);
  assert.equal(rows[5].spent, null);
  assert.equal(rows[5].hasData, false);
  assert.equal(rows[4].spent, 1);
  assert.equal(rows[3].hasData, false);
});

test('series tolerates missing history', () => {
  const rows = t.series(undefined, undefined, 7);
  assert.equal(rows.length, 7);
  assert.ok(rows.every((r) => r.spent === null && r.hasData === false));
});

test('summarizeTokens adds cache write to input and uses server hit rate', () => {
  const s = t.summarizeTokens({
    sessions: 3,
    cacheHitRate: 0.75,
    totals: { uncachedInputTokens: 100, cacheReadTokens: 200, cacheWriteTokens: 100, outputTokens: 50 },
  });
  assert.deepEqual(s, { input: 400, output: 50, rate: 0.75, sessions: 3 });
  const fallback = t.summarizeTokens({ sessions: 1, totals: { uncachedInputTokens: 100, cacheReadTokens: 100, outputTokens: 1 } });
  assert.equal(fallback.rate, 0.5);
  assert.deepEqual(t.summarizeTokens(null), { input: 0, output: 0, rate: null, sessions: 0 });
});

test('error messages map to friendly localized text', () => {
  const zh = t.pickStrings('zh-CN');
  const en = t.pickStrings('en-US');
  assert.match(t.errorText(zh, 'no-key'), /DEEPSEEK_API_KEY/);
  assert.match(t.errorText(zh, 'http-401'), /API Key/);
  assert.match(t.errorText(en, 'http-429'), /Too many requests/);
  assert.match(t.errorText(en, 'http-500'), /DSH host/);
  assert.equal(t.errorText(zh, 'timeout'), zh.errors.timeout);
  assert.equal(t.errorText(zh, 'network'), zh.errors.network);
  assert.equal(t.errorText(zh, 'invalid-response'), zh.errors.invalid);
  assert.equal(t.errorText(zh, 'no-balance'), zh.errors.noBalance);
  assert.equal(t.errorText(zh, 'something-new'), zh.errors.unknown);
  assert.equal(t.errorText(zh, null), '');
  assert.notEqual(zh.errors.network, en.errors.network);
});

test('dayKey and clock helpers', () => {
  assert.equal(t.dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  const iso = new Date(2026, 0, 5, 9, 7, 3).toISOString();
  assert.equal(t.clock(iso), '09:07:03');
  assert.equal(t.clock('not a date'), '');
});
