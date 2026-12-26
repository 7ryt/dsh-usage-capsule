// Builds docs/screenshot.png from the real widget CSS and a fictional account.
// The preview never reads credentials, live balance, or local DSH data.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'lib', 'client.js'), 'utf8');
const match = source.match(/const CSS = `([\s\S]*?)`;/);
if (!match) throw new Error('Widget CSS not found in lib/client.js');

const bars = [
  ['12/24', 4.1],
  ['12/25', 6.2],
  ['12/26', 0],
  ['12/27', 9.8],
  ['12/28', 12.6],
  ['12/29', 7.3],
  ['今天', 3.28],
];
const peak = Math.max(...bars.map((b) => b[1]));
const columns = bars
  .map(([label, value], index) => {
    const h = value > 0 ? Math.max(4, Math.round((value / peak) * 36)) : 2;
    const isToday = index === bars.length - 1;
    return `<div class="duc-col${isToday ? ' today' : ''}"><div class="duc-bar-zone"><div class="duc-bar${value ? ' has' : ''}${isToday ? ' today' : ''}" style="height:${h}px"></div></div><span class="duc-bar-label">${label}</span></div>`;
  })
  .join('');

// Fictional, rounded data for the illustration only.
const preview = `
<div class="app">
  <aside class="side">
    <div class="brand"><span class="brandmark">◈</span><b>deepseek</b><span class="badge">HARNESS</span></div>
    <div class="nav primary">＋　新会话</div>
    <div class="nav-item">◈　插件</div>
    <div class="nav-item">◌　自动化任务</div>
    <div class="nav-label">工作区</div>
    <div class="nav-item">▱　桌面</div>
    <div class="nav-session">用量与余额</div>
    <div class="side-foot"><span class="avatar">D</span><span>本地工作区</span><span class="dots">···</span></div>
  </aside>
  <main>
    <header><b>用量与余额</b><span class="mode">标准模式</span><span class="tabs"><i>对话</i><i>轨迹</i><i>上下文</i></span></header>
    <section class="chat">
      <div class="user-bubble">帮我看看这个月的花费和今天的 Token 用量。</div>
      <div class="assistant"><span class="spark">✦</span> 今天已经帮你统计好了，点开胶囊就能看到明细。</div>
      <div class="fake-actions"><span>◉</span><span>⧉</span><span>♧</span><span class="cost">用量 2.6M tok</span><span class="clock">12 月 30 日 16:42</span></div>
      <div class="composer">
        <span class="placeholder">发消息或创建任务，/ 调用指令，@ 文件或对话</span>
        <div class="composer-foot"><span>＋</span><span class="perm">◈　完全权限⌄</span><span class="model">DeepSeek-V4.1-Flash</span><span class="send">■</span></div>
      </div>
    </section>
  </main>
</div>
<div class="duc-root"><button type="button" class="duc-pill" aria-expanded="true"><span class="duc-dot ok"></span><span class="duc-pill-label">CNY:</span><span class="duc-pill-value">128.40</span></button></div>
<div class="duc-pop" role="dialog" aria-modal="false" data-placement="top">
  <div class="duc-head">
    <div class="duc-brand"><span class="duc-glyph" aria-hidden="true">¥</span><div><div class="duc-title">DeepSeek 用量</div><div class="duc-sub">余额 · 消耗 · Token</div></div></div>
    <div class="duc-head-actions"><span class="duc-chip ok">实时</span><button type="button" class="duc-iconbtn" title="关闭">×</button></div>
  </div>
  <div>
    <div class="duc-balance"><span class="duc-label">账户余额</span><div class="duc-balance-row"><span class="duc-balance-value">¥128.40</span></div><div class="duc-breakdown"><span>赠送余额 <b>¥0.00</b></span><span>充值余额 <b>¥128.40</b></span></div></div>
    <div class="duc-today"><div class="duc-metric"><span class="duc-label">今日已用（估算）</span><strong class="duc-money">¥3.28</strong></div></div>
    <div class="duc-section">
      <div class="duc-section-head"><span class="duc-label">近 7 天消耗</span><span class="duc-hint">峰值 ¥12.60</span></div>
      <div class="duc-chart" role="img" aria-label="近 7 天消耗估算，合计 ¥43.28">${columns}</div>
    </div>
    <div class="duc-tokens">
      <div class="duc-section-head"><span class="duc-label">今日活跃会话 Token</span><span class="duc-hint">累计值</span></div>
      <div class="duc-grid">
        <div class="duc-cell"><span class="duc-cell-label">活跃会话</span><span class="duc-cell-value">12</span></div>
        <div class="duc-cell"><span class="duc-cell-label">输入</span><span class="duc-cell-value">8.4M</span></div>
        <div class="duc-cell"><span class="duc-cell-label">输出</span><span class="duc-cell-value">321K</span></div>
      </div>
      <div><div class="duc-cache-head"><span>缓存命中</span><strong>96.4%</strong></div><div class="duc-progress" role="progressbar" aria-label="缓存命中" aria-valuemin="0" aria-valuemax="100" aria-valuenow="96.4"><span class="duc-progress-fill" style="width:96.4%"></span></div></div>
      <p class="duc-footnote">Token 为该会话自创建以来的累计值，仅统计今天有活动的会话。</p>
    </div>
  </div>
  <div class="duc-footer"><span class="duc-updated">更新于 16:42:08</span><button type="button" class="duc-refresh">刷新</button></div>
</div>
<div class="caption">界面预览 · 数据为虚构示例</div>
`;

const pageCss = `*{box-sizing:border-box}html,body{margin:0;width:1200px;height:800px;overflow:hidden;background:#0e1117;color:#e7eef8;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.app{display:flex;width:1200px;height:800px;background:radial-gradient(900px 500px at 65% 0%,rgba(59,130,246,.07),transparent 65%),#0e1117}
.side{width:226px;flex:none;padding:24px 14px 16px;display:flex;flex-direction:column;gap:8px;background:#0b0e14;border-right:1px solid rgba(148,163,184,.10)}
.brand{display:flex;align-items:center;gap:7px;font-size:19px;letter-spacing:-.4px;padding:0 8px 14px}.brandmark{color:#f3f7ff;font-size:24px;line-height:1}.badge{font-size:9px;font-weight:700;letter-spacing:.7px;background:#e2e8f0;color:#0f172a;border-radius:4px;padding:3px 5px;margin-top:3px}
.nav{background:linear-gradient(180deg,#273142,#1e2635);color:#f1f5fb;border:1px solid rgba(148,163,184,.16);border-radius:12px;padding:10px 16px;font-weight:650;font-size:14px;margin-bottom:8px}.nav-item{padding:9px 13px;font-size:13px;color:#b8c5d8}.nav-label{font-size:11px;color:#687991;padding:18px 12px 3px;letter-spacing:.08em}.nav-session{margin-left:11px;padding:8px 13px;border-radius:9px;color:#e3ecf8;background:rgba(106,145,205,.15);font-size:13px}.side-foot{margin-top:auto;border-top:1px solid rgba(148,163,184,.10);padding:15px 8px 0;display:flex;gap:8px;align-items:center;font-size:12px;color:#a9b8cc}.avatar{display:grid;place-items:center;width:27px;height:27px;border-radius:50%;background:#cbd9ee;color:#142238;font-weight:800}.dots{margin-left:auto;color:#64758c}
main{flex:1;min-width:0;position:relative}header{height:62px;border-bottom:1px solid rgba(148,163,184,.10);display:flex;align-items:center;gap:10px;padding:0 38px;font-size:16px;color:#f1f5fb}.mode{font-size:11px;color:#8c9bb1;margin-left:4px}.tabs{margin-left:20px;height:62px;display:flex;gap:30px;align-items:center;font-size:13px;color:#8a99af}.tabs i{height:100%;display:flex;align-items:center;font-style:normal}.tabs i:first-child{color:#f1f5fb;border-bottom:2px solid #dbeafe}
.chat{position:absolute;inset:62px 0 0}.user-bubble{margin:54px 92px 0 auto;max-width:500px;width:fit-content;padding:15px 20px;border-radius:16px 16px 5px 16px;background:#222b3b;border:1px solid rgba(148,163,184,.08);font-size:15px;color:#eef4fc}.assistant{margin:55px 50px 0 92px;font-size:15px;color:#dbe5f2}.spark{color:#60a5fa;margin-right:10px}.fake-actions{display:flex;align-items:center;gap:21px;margin:19px 0 0 112px;color:#7f90a8;font-size:12px}.cost{margin-left:6px;color:#a9bad0}.clock{margin-left:-3px;color:#687b94}
.composer{position:absolute;left:88px;right:58px;bottom:44px;height:150px;border:1px solid rgba(148,163,184,.14);border-radius:24px;background:rgba(22,29,42,.92);box-shadow:0 16px 35px rgba(0,0,0,.28);padding:25px 24px 15px}.placeholder{color:#7f8fa6;font-size:15px}.composer-foot{display:flex;align-items:center;gap:19px;margin-top:25px;font-size:13px;color:#c4d0e1}.perm{font-size:12px;color:#c4d0e1;margin-left:4px}.model{margin-left:auto;font-size:11px;background:#172235;color:#a9c8f6;border:1px solid rgba(96,165,250,.18);padding:5px 9px;border-radius:7px}.send{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,#60a5fa,#2563eb);color:#fff;font-size:12px;margin-left:-5px;box-shadow:0 2px 8px rgba(37,99,235,.32)}
.duc-pop{position:absolute!important;left:328px!important;top:171px!important;width:312px!important;visibility:visible!important;z-index:10;animation:none!important}
.duc-root{position:absolute;left:420px;top:733px;z-index:11}.caption{position:absolute;right:28px;bottom:13px;color:#657891;font-size:10px;letter-spacing:.03em}
`;

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Capsule preview</title><style>${match[1]}${pageCss}</style></head><body>${preview}</body></html>`;
const docs = path.join(root, 'docs');
fs.mkdirSync(docs, { recursive: true });
const htmlPath = path.join(os.tmpdir(), 'dsh-usage-capsule-preview.html');
fs.writeFileSync(htmlPath, html);

const candidates = [
  process.env.DSH_CAPSULE_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const browser = candidates.find((candidate) => fs.existsSync(candidate));
if (!browser) {
  console.error('Preview HTML written. Set DSH_CAPSULE_BROWSER to a Chromium executable to render it.');
  process.exitCode = 2;
} else {
  const png = path.join(docs, 'screenshot.png');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-capsule-preview-'));
  const result = spawnSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--force-device-scale-factor=1', '--window-size=1200,800',
    `--user-data-dir=${profile}`, `--screenshot=${png}`,
    new URL(`file:///${htmlPath.replaceAll('\\', '/')}`).href,
  ], { stdio: 'inherit' });
  fs.rmSync(profile, { recursive: true, force: true });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  else console.log(`Rendered ${png}`);
}
