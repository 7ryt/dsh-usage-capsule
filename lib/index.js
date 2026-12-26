/**
 * dsh-usage-capsule — host half
 *
 * A tiny, read-only account monitor for DeepSeek Harness:
 *   GET /dsh-usage/summary[?refresh=1]
 *
 * Design notes
 * - Balance comes from DeepSeek's official GET /user/balance endpoint.
 * - Daily spend is ESTIMATED from balance deltas:
 *     first balance of the day + detected top-ups - latest balance
 *   It is rounded to 4 decimals internally and displayed to cents.
 * - Token numbers are the CUMULATIVE usage of sessions that were active today,
 *   not a per-day delta (DSH only exposes session-level totals).
 * - Snapshots stay in DSH's storage directory; no data leaves this machine
 *   except the balance request to api.deepseek.com.
 * - The route is mounted behind DSH's own authentication fence.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const name = 'dsh-usage-capsule';
export const inject = ['webServer', 'credentials'];

const ROUTE_PREFIX = '/dsh-usage';
const SUMMARY_PATH = `${ROUTE_PREFIX}/summary`;
const BALANCE_URL = 'https://api.deepseek.com/user/balance';
const CACHE_MS = 30 * 1000;
const FETCH_TIMEOUT_MS = 15 * 1000;
const MAX_DAYS = 60;
const HISTORY_DAYS = 14;

const DSH_HOME = path.join(os.homedir(), '.dsh');
const SNAP_FILE = path.join(DSH_HOME, 'storages', 'dsh-usage-capsule', 'balance-days.json');
// v1.0.x shipped under the old package name; its history is copied once on load.
const LEGACY_SNAP_FILE = path.join(DSH_HOME, 'storages', 'dsh-usage-widget', 'balance-days.json');
const CRED_FILE = path.join(DSH_HOME, '.credentials.yaml');
const PROJ_DIR = path.join(DSH_HOME, 'storages', 'session_projcache', 'sessions');

let memo = { at: 0, data: null };
let inflight = null;

const TOKEN_KEYS = ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'];

function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  const dir = path.dirname(file);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    try {
      fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
    } catch {
      /* A failed snapshot write must never break the summary response. */
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* best effort cleanup */
    }
  }
}

function migrateLegacySnapshot(from = LEGACY_SNAP_FILE, to = SNAP_FILE) {
  try {
    if (fs.existsSync(to) || !fs.existsSync(from)) return false;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    return true;
  } catch {
    /* A read-only or racing migration must not prevent the plugin from loading. */
    return false;
  }
}

function readKeyFromFile() {
  try {
    const m = fs.readFileSync(CRED_FILE, 'utf8').match(/^\s*DEEPSEEK_API_KEY\s*:\s*["']?([^\s"']+)["']?\s*$/m);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

let credentialRefFn;
async function resolveApiKey(ctx) {
  if (credentialRefFn === undefined) {
    try {
      const mod = await import('@deepseek-ai/dsh-credentials');
      credentialRefFn = typeof mod.credentialRef === 'function' ? mod.credentialRef : null;
    } catch {
      credentialRefFn = null;
    }
  }
  if (credentialRefFn !== null && ctx && ctx.credentials) {
    try {
      const hit = await ctx.credentials.resolve(credentialRefFn('DEEPSEEK_API_KEY'));
      if (hit !== undefined && typeof hit.value === 'string' && hit.value !== '') return hit.value;
    } catch {
      /* fall through to the local credential file / environment */
    }
  }
  return readKeyFromFile() || process.env.DEEPSEEK_API_KEY || null;
}

function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function fetchBalance(key) {
  if (!key) return { error: 'no-key' };
  let res;
  try {
    res = await fetch(BALANCE_URL, {
      headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    const name = error && error.name;
    return { error: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
  }
  if (!res.ok) return { error: `http-${res.status}` };
  let j;
  try {
    j = await res.json();
  } catch {
    return { error: 'invalid-response' };
  }
  if (j === null || typeof j !== 'object' || j.is_available === undefined) return { error: 'invalid-response' };
  const infos = Array.isArray(j.balance_infos) ? j.balance_infos.filter((b) => b && typeof b === 'object') : [];
  const cny = infos.find((b) => b.currency === 'CNY') ?? infos[0] ?? null;
  if (cny === null) {
    return { isAvailable: j.is_available === true, currency: 'CNY', total: null, granted: null, toppedUp: null, error: 'no-balance' };
  }
  const total = finiteNumber(cny.total_balance);
  if (total === null) return { error: 'invalid-response' };
  return {
    isAvailable: j.is_available === true,
    currency: typeof cny.currency === 'string' ? cny.currency : 'CNY',
    total,
    granted: finiteNumber(cny.granted_balance),
    toppedUp: finiteNumber(cny.topped_up_balance),
  };
}

function cleanSnapshots(raw) {
  const out = {};
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || value === null || typeof value !== 'object') continue;
    const entry = value;
    out[key] = {
      firstBalance: typeof entry.firstBalance === 'number' && Number.isFinite(entry.firstBalance) ? entry.firstBalance : null,
      lastBalance: typeof entry.lastBalance === 'number' && Number.isFinite(entry.lastBalance) ? entry.lastBalance : null,
      topUp: typeof entry.topUp === 'number' && Number.isFinite(entry.topUp) ? entry.topUp : 0,
      samples: Number.isFinite(entry.samples) ? entry.samples : 0,
    };
  }
  return out;
}

function spentFor(entry) {
  if (!entry || entry.firstBalance === null || entry.lastBalance === null) return null;
  return Number((entry.firstBalance + (entry.topUp ?? 0) - entry.lastBalance).toFixed(4));
}

/**
 * Record one balance observation and return today's snapshot.
 * When `balance` is null (failed request) the stored file is left untouched.
 */
function trackDay(balance, options = {}) {
  const file = options.file ?? SNAP_FILE;
  const today = options.day ?? dayKey();
  const snaps = cleanSnapshots(readJson(file, {}));
  let entry = snaps[today] ?? { firstBalance: null, lastBalance: null, topUp: 0, samples: 0 };
  const valid = typeof balance === 'number' && Number.isFinite(balance);
  if (valid) {
    if (entry.firstBalance === null) entry.firstBalance = balance;
    if (entry.lastBalance !== null && balance > entry.lastBalance + 0.0001) {
      entry.topUp = Number(((entry.topUp ?? 0) + (balance - entry.lastBalance)).toFixed(4));
    }
    entry.lastBalance = balance;
    entry.samples = (entry.samples ?? 0) + 1;
    snaps[today] = entry;
    const keys = Object.keys(snaps).sort();
    while (keys.length > MAX_DAYS) delete snaps[keys.shift()];
    writeJsonAtomic(file, snaps);
  }
  return { day: today, entry, spent: spentFor(entry), snaps };
}

function historyFrom(snaps) {
  return Object.keys(snaps)
    .sort()
    .slice(-HISTORY_DAYS)
    .map((day) => {
      const e = snaps[day];
      return { day, spent: spentFor(e), topUp: Number((e.topUp ?? 0).toFixed(4)), samples: e.samples ?? 0 };
    });
}

/** Today's active sessions (cumulative per-session token totals). */
function collectTodayTokens(options = {}) {
  const dir = options.dir ?? PROJ_DIR;
  const now = options.now instanceof Date ? options.now : new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startMs = start.getTime();
  const totals = { uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
  let sessions = 0;
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return { sessions: 0, totals, cacheHitRate: null, error: 'no-projection-dir' };
  }
  for (const file of files) {
    const full = path.join(dir, file);
    try {
      // Projection files are rewritten whenever their session changes, so a
      // file untouched since local midnight cannot belong to an active session.
      if (!options.ignoreMtime && fs.statSync(full).mtimeMs < startMs) continue;
    } catch {
      continue;
    }
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch {
      continue;
    }
    let activeAt = null;
    let usage = null;
    const walk = (node) => {
      if (node === null || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      for (const k of ['createdAt', 'updatedAt']) {
        if (typeof node[k] === 'number' && Number.isFinite(node[k]) && (activeAt === null || node[k] > activeAt)) activeAt = node[k];
      }
      if (usage === null && node.tokenUsage && node.tokenUsage.val && node.tokenUsage.val.totals) {
        usage = node.tokenUsage.val.totals;
      }
      for (const key of Object.keys(node)) walk(node[key]);
    };
    walk(doc);
    if (usage === null || activeAt === null || activeAt < startMs) continue;
    sessions += 1;
    for (const key of TOKEN_KEYS) {
      const n = Number(usage[key] ?? 0);
      if (Number.isFinite(n) && n > 0) totals[key] += n;
    }
  }
  const inputAll = totals.uncachedInputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
  const cacheHitRate = inputAll > 0 ? Number((totals.cacheReadTokens / inputAll).toFixed(4)) : null;
  return { sessions, totals, cacheHitRate };
}

function resetForTests() {
  memo = { at: 0, data: null };
  inflight = null;
  credentialRefFn = undefined;
}

async function buildSummary(ctx, force = false) {
  const now = Date.now();
  if (!force && memo.data !== null && now - memo.at < CACHE_MS) return memo.data;
  if (inflight !== null) return inflight;
  inflight = (async () => {
    const key = await resolveApiKey(ctx);
    const balance = await fetchBalance(key);
    const track = trackDay(typeof balance.total === 'number' && Number.isFinite(balance.total) ? balance.total : null);
    const data = {
      schema: 1,
      generatedAt: new Date().toISOString(),
      day: track.day,
      balance,
      spend: {
        /** @deprecated kept for v1 clients; equals spend.spent */
        exactCny: track.spent,
        spent: track.spent,
        topUpTodayCny: track.entry.topUp ?? 0,
        topUpToday: track.entry.topUp ?? 0,
        firstBalanceToday: track.entry.firstBalance,
        lastBalanceToday: track.entry.lastBalance,
        samples: track.entry.samples ?? 0,
      },
      history: historyFrom(track.snaps),
      tokens: collectTodayTokens(),
    };
    memo = { at: Date.now(), data };
    return data;
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function apply(ctx) {
  migrateLegacySnapshot();
  const handler = async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (req.method !== 'GET' || url.pathname !== SUMMARY_PATH) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      sendJson(res, 200, await buildSummary(ctx, url.searchParams.get('refresh') === '1'));
    } catch {
      try {
        sendJson(res, 500, { error: 'internal-error' });
      } catch {
        /* response already sent */
      }
    }
  };

  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler, auth: 'required' }),
    'dsh-usage-capsule: /dsh-usage',
  );
}

export const __test = {
  dayKey,
  trackDay,
  collectTodayTokens,
  fetchBalance,
  buildSummary,
  resolveApiKey,
  historyFrom,
  spentFor,
  resetForTests,
  SNAP_FILE,
  LEGACY_SNAP_FILE,
  migrateLegacySnapshot,
  PROJ_DIR,
};
