# dsh-usage-capsule · DeepSeek 余额与用量胶囊

在 DeepSeek Harness 的聊天操作栏放一枚轻巧的账户胶囊：**当前余额一眼可见，点开就是用量面板**。

源码、更新日志与问题反馈：[github.com/7ryt/dsh-usage-capsule](https://github.com/7ryt/dsh-usage-capsule)

![dsh-usage-capsule 界面预览：余额、今日估算消耗、7 天趋势与 Token 统计](docs/screenshot.png)

> 上图为使用真实组件样式渲染的界面预览，**数据全部为虚构示例**，不代表任何真实账户。

## 功能

- **官方账户余额** — 调用 DeepSeek 官方余额接口，显示总余额、赠送余额与充值余额。
- **今日消耗估算** — 用当日余额差值自动估算消耗，能识别期间的充值，不会把充值误算成负消费；结果保留到分。
- **近 7 天趋势** — 宿主按日保存余额快照，面板用 Harness 蓝黑配色的柱状图展示近 7 天估算消耗与峰值。
- **今日活跃会话 Token** — 直接读取 DSH 本地会话投影缓存，汇总今天有活动的会话的输入、输出、缓存命中率。
- **实时、可刷新** — 胶囊每 60 秒在页面可见时同步一次；面板内可手动强制刷新，带加载骨架、错误提示、重试和保留旧数据。
- **原生交互** — 挂在 DSH 官方 `conversation.chat.assistant-actions` 插槽；支持键盘焦点、`Esc` 关闭、点击面板外关闭、窄屏自适应定位。
- **原生蓝黑配色** — 胶囊、面板、数据图表与图标沿用 DSH 的深蓝黑底、冷蓝描边与亮蓝强调色，与 Harness 界面融为一体。
- **中英双语** — 界面根据浏览器语言在中文/English 间自动切换；市场元数据同时提供中英文。
- **零依赖、无构建** — 纯 ESM 宿主插件 + 单文件浏览器组件，只使用 DSH 提供的 React 与 ReactDOM。

## 安装

### 从 DSH 插件市场（发布后推荐）

在 DSH 中打开 **插件 → 插件市场 → 发现**，搜索 `dsh-usage-capsule` 或「余额与用量胶囊」，点击安装即可。

### 本地开发

在插件管理器中把本地包目录 `link:` 进当前 profile，或安装发布后的 npm 包 `dsh-usage-capsule`。本插件没有安装脚本。

## 使用

1. 在 DSH 的模型/凭据配置中准备好 `DEEPSEEK_API_KEY`。
2. 打开任意助手已回复的会话，在消息操作栏找到 `CNY: 12.34` 形式的蓝黑色胶囊。
3. 点击胶囊展开面板；点击「刷新」可跳过 30 秒缓存立即拉取最新余额。

胶囊本身只显示币种和余额，例如 `CNY: 12.34`。面板内包含：

| 区块 | 数据来源 |
| --- | --- |
| 账户余额 / 赠送 / 充值 | DeepSeek 官方余额接口 |
| 今日已用（估算）/ 今日充值 | 宿主当日余额快照的差值 |
| 近 7 天消耗 | 宿主保存的每日估算消耗快照 |
| 今日活跃会话 Token / 缓存命中 | DSH 本地会话投影缓存 |

## 配置与凭据

**没有额外的插件配置项。** 插件复用 DSH 已配置的 `DEEPSEEK_API_KEY`：优先通过 DSH 的凭据服务解析，其次读取 `~/.dsh/.credentials.yaml` 中的同名条目，最后回退到同名环境变量。

余额查询接口为 `GET https://api.deepseek.com/user/balance`，需要该 Key 具有查询余额的权限。API Key 只在宿主进程内用于向该官方接口发起 Bearer 请求，**不会发送到浏览器、写入快照或输出到日志**。

## 隐私与本地数据

本插件不含遥测、统计、广告或安装期脚本，唯一的对外网络请求是上述 DeepSeek 官方余额接口。浏览器只与本机 DSH 路由通信：

```text
GET /dsh-usage/summary            # 30 秒内存缓存
GET /dsh-usage/summary?refresh=1  # 强制重新查询
```

该路由通过 DSH `webServer` 以 `auth: 'required'` 注册，未认证请求会被宿主拒绝。响应只包含余额/消费/Token 汇总，不包含 API Key。

### 读取

- DSH 凭据服务或 `~/.dsh/.credentials.yaml` 中的 `DEEPSEEK_API_KEY`（仅用于余额查询）。
- `~/.dsh/storages/session_projcache/sessions/*.json`（仅当天的会话投影，聚合 Token，不持久化会话内容）。

### 写入

- `~/.dsh/storages/dsh-usage-capsule/balance-days.json`：最多 60 天的余额快照，字段只有首次余额、最新余额、识别到的充值额与采样次数，不保存 Key。
- 首次加载时若新路径不存在，会把旧版 `~/.dsh/storages/dsh-usage-widget/balance-days.json` 复制到新路径；不修改、不删除旧文件，也从不覆盖已有新数据。

## 估算口径与限制

- **余额是官方值；消耗是估算值。** 当日首次采样余额 + 之后识别到的充值 − 最新余额。两次采样之间的充值只能被视为充值；采样间隔越短，估算越贴近实际账单。实际扣费请以 DeepSeek 官方用量页为准。
- **需要先有快照。** 一天内第一次查询只建立基线；在出现第二次余额变化前，今日消耗可能显示 `¥0.00` 或 `—`。7 天趋势也只覆盖插件实际运行并有余额变化的日期。
- **Token 是活跃会话的累计值，不是当日增量。** DSH 只暴露会话级累计统计，因此卡片会累计「最后更新时间在本地今天」的会话自创建以来的 Token 与缓存命中；脚注会在面板中明确说明。它不等同于 DeepSeek API 账单的日 Token。
- 输入包含未缓存输入、缓存读取与缓存写入；缓存命中率 = 缓存读取 ÷ 上述总输入。
- 余额接口失败、限流、超时或 Key 缺失时不会清空历史；若已有旧数据，面板提示当前展示的是上次数据。
- 面板使用独立的深色玻璃样式，当前仅提供中文与英文。

## 兼容性

- 已在 **DeepSeek Harness 0.3.0-rc.5（Windows 桌面端）** 实际加载并验证面板展开、实时刷新与余额/Token 展示。
- `engines.node >= 20`，`engines.dsh >= 0.3.0-rc.5 <0.4.0-0`；不在声明范围内的宿主版本尚未测试。
- 浏览器半标记为 `platform: web`，无原生二进制与安装脚本。

## 故障排查

| 现象 | 排查方向 |
| --- | --- |
| 胶囊显示 `CNY: —` 或提示找不到 Key | 在 DSH 中重新配置 `DEEPSEEK_API_KEY`；确认该 Key 能访问官方余额接口。 |
| 提示 `http-401` / `http-403` | Key 无效、过期或缺少查询余额权限。 |
| 提示网络/超时 | 当前主机无法连到 `api.deepseek.com`，或请求超过 15 秒；检查代理后手动刷新。 |
| Token 区显示「未找到本地会话统计」 | 尚未产生会话投影，或当前 DSH 版本使用了不同的投影缓存位置；余额与其他区块仍可使用。 |
| 今日消耗为 `—` / 数值与官方不同 | 消耗是基于余额差值的估算；以官方账单为准。 |

## English overview

A dependency-free DeepSeek Harness plugin that adds a compact balance pill to the chat action bar. Click it for your official DeepSeek balance, today's estimated spend (derived from balance deltas, with top-ups detected), a 7-day estimated-spend chart, and token/cache-hit totals for sessions active today. The UI follows Chinese/English browser language and exposes a DSH-authenticated `/dsh-usage/summary` route. It reads `DEEPSEEK_API_KEY` from DSH credentials and only calls `https://api.deepseek.com/user/balance`; snapshots live locally under `~/.dsh/storages/dsh-usage-capsule/`. Tested with DSH 0.3.0-rc.5 on Windows desktop. No telemetry, no install scripts.

## Development

```sh
npm test                              # node:test, 18 tests
npm run check                         # syntax checks + tests
node scripts/build-demo.mjs            # optional: rebuild fictional-data preview with Edge/Chromium
npm pack --dry-run                    # inspect publish payload
```

```text
lib/index.js       宿主：凭据解析、余额查询、快照、Token 聚合、鉴权路由
lib/client.js      DSH ModuleLoader 浏览器组件 + CSS + 中英词典
locale/*.json      市场中英文标题与简介
test/*.test.mjs    宿主与客户端的单元测试
docs/screenshot.png  由真实 CSS + 虚构示例数据生成的预览图
scripts/build-demo.mjs  预览图生成脚本（不进入 npm 包）
```

提交问题时请附上 DSH 版本、系统、胶囊状态及可否复现；请勿附上 API Key、`.credentials.yaml` 或真实快照文件。

## License

[MIT](LICENSE)
