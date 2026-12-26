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
    return `<div class="duc-col${value ? ' today' : ''}"><div class="duc-bar-zone"><div class="duc-bar${value ? ' has' : ''}${value ? ' today' : ''}" style="height:${h}px"></div></div><span class="duc-bar-label">${label}</span></div>`;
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

const pageCss = `
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:800px;overflow:hidden;background:#151819;color:#e6ece9;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.app{display:flex;width:1200px;height:800px;background:radial-gradient(900px 500px at 65% 0%,rgba(52,211,153,.06),transparent 65%),#151819}
.side{width:226px;flex:none;padding:24px 14px 16px;display:flex;flex-direction:column;gap:8px;background:#101718;border-right:1px solid rgba(255,255,255,.055)}
.brand{display:flex;align-items:center;gap:7px;font-size:19px;letter-spacing:-.4px;padding:0 8px 14px}.brandmark{color:#e9fff5;font-size:24px;line-height:1}.badge{font-size:9px;font-weight:700;letter-spacing:.7px;background:#d8efe3;color:#1b2a21;border-radius:4px;padding:3px 5px;margin-top:3px}
.nav{background:#c4d4cc;color:#0f2019;border-radius:12px;padding:10px 16px;font-weight:650;font-size:14px;margin-bottom:8px}.nav-item{padding:9px 13px;font-size:13px;color:#c8d3d0}.nav-label{font-size:11px;color:#6c8279;padding:18px 12px 3px;letter-spacing:.08em}.nav-session{margin-left:11px;padding:8px 13px;border-radius:9px;color:#d8ebe1;background:rgba(255,255,255,.065);font-size:13px}.side-foot{margin-top:auto;border-top:1px solid rgba(255,255,255,.07);padding:15px 8px 0;display:flex;gap:8px;align-items:center;font-size:12px;color:#b9cbc2}.avatar{display:grid;place-items:center;width:27px;height:27px;border-radius:50%;background:#b9e6d0;color:#143126;font-weight:800}.dots{margin-left:auto;color:#71867c}
main{flex:1;min-width:0;position:relative}header{height:62px;border-bottom:1px solid rgba(255,255,255,.065);display:flex;align-items:center;gap:10px;padding:0 38px;font-size:16px}.mode{font-size:11px;color:#91a59c;margin-left:4px}.tabs{margin-left:20px;height:62px;display:flex;gap:30px;align-items:center;font-size:13px;color:#8da198}.tabs i{height:100%;display:flex;align-items:center;font-style:normal}.tabs i:first-child{color:#e8f3ee;border-bottom:2px solid #6fe4b8}
.chat{position:absolute;inset:62px 0 0}.user-bubble{margin:54px 92px 0 auto;max-width:500px;width:fit-content;padding:15px 20px;border-radius:16px 16px 5px 16px;background:#253034;font-size:15px;color:#eff5f2}.assistant{margin:55px 50px 0 92px;font-size:15px;color:#dbe6e1}.spark{color:#72dcb3;margin-right:10px}.fake-actions{display:flex;align-items:center;gap:21px;margin:19px 0 0 112px;color:#7e948a;font-size:12px}.cost{margin-left:6px;color:#a5b7ae}.clock{margin-left:-3px;color:#62786d}
.composer{position:absolute;left:88px;right:58px;bottom:44px;height:150px;border:1px solid rgba(255,255,255,.075);border-radius:24px;background:rgba(34,43,43,.9);box-shadow:0 16px 35px rgba(0,0,0,.24);padding:25px 24px 15px}.placeholder{color:#82918c;font-size:15px}.composer-foot{display:flex;align-items:center;gap:19px;margin-top:25px;font-size:13px;color:#cbd9d2}.perm{font-size:12px;color:#cbd9d2;margin-left:4px}.model{margin-left:auto;font-size:11px;background:#1b2825;color:#aed9c3;border:1px solid rgba(84,229,170,.12);padding:5px 9px;border-radius:7px}.send{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#8df1c8;color:#14382a;font-size:12px;margin-left:-5px}
.duc-pop{position:absolute!important;left:328px!important;top:171px!important;width:312px!important;visibility:visible!important;z-index:10;animation:none!important}
.duc-root{position:absolute;left:420px;top:733px;z-index:11}.caption{position:absolute;right:28px;bottom:13px;color:#627c72;font-size:10px;letter-spacing:.03em}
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
