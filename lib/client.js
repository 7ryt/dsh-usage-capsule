/**
 * dsh-usage-capsule — browser half
 *
 * Collapsed: a compact capsule in the chat action bar, e.g. `CNY: 25.28`.
 * Expanded: a responsive, keyboard-accessible panel with estimated daily
 * spend, a server-backed 7-day spend chart, active-session token stats and
 * manual refresh. No build step and no external runtime dependencies —
 * only the seed modules provided by DSH (react / react-dom).
 */
window.__ModuleLoader__.load({
	id: "dsh-usage-capsule",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const ReactDOM = require("react-dom");
		const h = React.createElement;
		const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React;

		const SUMMARY_URL = "/dsh-usage/summary";
		const POLL_MS = 60 * 1000;
		const POP_ID = "dsh-usage-capsule-popover";
		const POP_TITLE_ID = "dsh-usage-capsule-title";
		const STYLE_ID = "dsh-usage-capsule-style";

		const zh = {
			title: "DeepSeek 用量",
			subtitle: "余额 · 消耗 · Token",
			pillTitle: "DeepSeek 账户余额与用量，点击展开",
			pillAria: (value) => `DeepSeek 账户余额 ${value}，点击查看用量`,
			balance: "账户余额",
			todaySpend: "今日已用（估算）",
			todayTopUp: "今日充值",
			chartTitle: "近 7 天消耗",
			chartPeak: "峰值",
			chartSummary: (days, total) => `近 ${days} 天消耗估算，合计 ¥${total}`,
			today: "今天",
			noData: "暂无数据",
			sessions: "活跃会话",
			input: "输入",
			output: "输出",
			tokenTitle: "今日活跃会话 Token",
			tokenCumulative: "累计值",
			cacheHit: "缓存命中",
			tokenFootnote: "Token 为该会话自创建以来的累计值，仅统计今天有活动的会话。",
			tokenUnavailable: "未找到本地会话统计。",
			updated: (time) => `更新于 ${time}`,
			updating: "正在同步…",
			refresh: "刷新",
			refreshing: "刷新中…",
			retry: "重试",
			close: "关闭",
			loading: "正在加载用量…",
			loadFailed: "暂时无法读取用量",
			insufficient: "余额不足",
			granted: "赠送",
			toppedUp: "充值",
			stale: "刷新失败，当前显示上次的数据",
			error: "错误",
			errors: {
				noKey: "未在 DSH 中找到 DEEPSEEK_API_KEY，请先配置模型凭据。",
				unauthorized: "API Key 无效或没有查询余额的权限。",
				rate: "请求过于频繁，请稍后再试。",
				timeout: "连接 DeepSeek 超时，请稍后再试。",
				network: "无法连接 DeepSeek 余额服务，请检查网络。",
				invalid: "余额服务返回了无法识别的数据。",
				noBalance: "账户暂无可用余额信息。",
				server: "DSH 后台暂时不可用，请稍后重试。",
				unknown: "余额服务暂时不可用，请稍后再试。",
			},
		};

		const en = {
			title: "DeepSeek Usage",
			subtitle: "Balance · Spend · Tokens",
			pillTitle: "DeepSeek balance and usage — click to expand",
			pillAria: (value) => `DeepSeek balance ${value}, click to view usage`,
			balance: "Account balance",
			todaySpend: "Spent today (est.)",
			todayTopUp: "Topped up today",
			chartTitle: "Last 7 days",
			chartPeak: "Peak",
			chartSummary: (days, total) => `Estimated spend over the last ${days} days, total ¥${total}`,
			today: "Today",
			noData: "No data",
			sessions: "Active",
			input: "Input",
			output: "Output",
			tokenTitle: "Active sessions · tokens",
			tokenCumulative: "cumulative",
			cacheHit: "Cache hit",
			tokenFootnote: "Tokens are cumulative per session since creation, for sessions active today only.",
			tokenUnavailable: "No local session statistics were found.",
			updated: (time) => `Updated ${time}`,
			updating: "Syncing…",
			refresh: "Refresh",
			refreshing: "Refreshing…",
			retry: "Retry",
			close: "Close",
			loading: "Loading usage…",
			loadFailed: "Usage is unavailable right now",
			insufficient: "Insufficient balance",
			granted: "Granted",
			toppedUp: "Paid",
			stale: "Refresh failed — showing the last successful data",
			error: "Error",
			errors: {
				noKey: "DEEPSEEK_API_KEY was not found in DSH. Configure your model credential first.",
				unauthorized: "The API key is invalid or may not read the balance.",
				rate: "Too many requests. Please try again shortly.",
				timeout: "The request to DeepSeek timed out. Please try again.",
				network: "Cannot reach the DeepSeek balance service. Check your network.",
				invalid: "The balance service returned data that could not be understood.",
				noBalance: "No balance information is available for this account.",
				server: "The DSH host is temporarily unavailable. Try again shortly.",
				unknown: "The balance service is temporarily unavailable. Try again shortly.",
			},
		};

		function pickStrings(language) {
			return typeof language === "string" && !/^zh/i.test(language) ? en : zh;
		}
		const I18N = pickStrings(typeof navigator !== "undefined" ? navigator.language : "zh-CN");

		// ───────────────────────── formatting helpers ─────────────────────────

		function finite(value) {
			return typeof value === "number" && Number.isFinite(value);
		}

		function currencySymbol(currency) {
			if (currency === "CNY" || currency === "RMB") return "¥";
			if (currency === "USD") return "$";
			return "";
		}

		function moneyNumber(value) {
			if (!finite(value)) return "—";
			const abs = Math.abs(value);
			const digits = abs > 0 && abs < 0.01 ? 4 : 2;
			const parts = abs.toFixed(digits).split(".");
			parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
			return (value < 0 ? "-" : "") + parts.join(".");
		}

		function money(value, currency) {
			if (!finite(value)) return "—";
			const cur = typeof currency === "string" && currency ? currency : "CNY";
			const symbol = currencySymbol(cur);
			return symbol ? (value < 0 ? "-" : "") + symbol + moneyNumber(Math.abs(value)) : `${moneyNumber(value)} ${cur}`;
		}

		function integer(value) {
			if (!finite(value)) return "—";
			return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
		}

		function compactTokens(value) {
			if (!finite(value)) return "—";
			const abs = Math.abs(value);
			if (abs >= 1e12) return (value / 1e12).toFixed(2).replace(/\.?0+$/, "") + "T";
			if (abs >= 1e9) return (value / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B";
			if (abs >= 1e6) return (value / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M";
			if (abs >= 1e3) return (value / 1e3).toFixed(1).replace(/\.?0+$/, "") + "K";
			return String(Math.round(value));
		}

		function percent(rate) {
			if (!finite(rate)) return "—";
			return (Math.max(0, Math.min(1, rate)) * 100).toFixed(1) + "%";
		}

		function dayKey(d) {
			const p = (n) => String(n).padStart(2, "0");
			return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
		}

		function clock(iso) {
			if (typeof iso !== "string") return "";
			const d = new Date(iso);
			if (Number.isNaN(d.getTime())) return "";
			const p = (n) => String(n).padStart(2, "0");
			return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
		}

		function errorText(t, code) {
			if (!code) return "";
			const c = String(code);
			if (c === "no-key") return t.errors.noKey;
			if (/^http-(401|403)$/.test(c)) return t.errors.unauthorized;
			if (c === "http-429") return t.errors.rate;
			if (c === "timeout") return t.errors.timeout;
			if (c === "network") return t.errors.network;
			if (c === "no-balance") return t.errors.noBalance;
			if (c === "invalid-response" || c === "bad-json") return t.errors.invalid;
			if (c === "internal-error" || /^http-(404|5\d\d)$/.test(c)) return t.errors.server;
			return t.errors.unknown;
		}

		/**
		 * Build seven calendar days ending at `endDay` from server-side history.
		 * Missing days are zero-filled so the chart never depends on localStorage.
		 */
		function series(history, endDay, count = 7) {
			const map = new Map();
			if (Array.isArray(history)) {
				for (const row of history) {
					if (row && typeof row.day === "string") map.set(row.day, row);
				}
			}
			const out = [];
			const m = typeof endDay === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(endDay) : null;
			const end = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
			for (let i = count - 1; i >= 0; i--) {
				const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
				const key = dayKey(d);
				const row = map.get(key);
				const spent = row && finite(row.spent) ? row.spent : null;
				out.push({
					key,
					label: `${d.getMonth() + 1}/${d.getDate()}`,
					spent,
					hasData: row !== undefined && spent !== null && row.samples !== 0,
					isToday: i === 0,
				});
			}
			return out;
		}

		function summarizeTokens(tokens) {
			const totals = tokens && tokens.totals ? tokens.totals : {};
			const uncached = finite(totals.uncachedInputTokens) ? totals.uncachedInputTokens : 0;
			const read = finite(totals.cacheReadTokens) ? totals.cacheReadTokens : 0;
			const write = finite(totals.cacheWriteTokens) ? totals.cacheWriteTokens : 0;
			const output = finite(totals.outputTokens) ? totals.outputTokens : 0;
			const input = uncached + read + write;
			const rate = finite(tokens && tokens.cacheHitRate)
				? tokens.cacheHitRate
				: input > 0
					? read / input
					: null;
			return { input, output, rate, sessions: tokens && finite(tokens.sessions) ? tokens.sessions : 0 };
		}

		// ─────────────────────────────── styles ───────────────────────────────

		const CSS = `.duc-root,.duc-pop{--duc-blue:#60a5fa;--duc-blue-strong:#3b82f6;--duc-blue-deep:#1d4ed8;--duc-blue-soft:#bfdbfe;--duc-ink:#f1f6ff;--duc-ink-soft:#c7d8ee;--duc-muted:#93a7c3;--duc-subtle:#7289a8;--duc-line:rgba(125,165,255,.19);--duc-divider:rgba(125,165,255,.11);--duc-cell:rgba(125,165,255,.055)}
.duc-root{display:inline-flex;align-items:center;vertical-align:middle;font-family:inherit}
.duc-pill{appearance:none;-webkit-appearance:none;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;margin:0;border-radius:999px;border:1px solid rgba(125,165,255,.32);background:linear-gradient(135deg,rgba(59,130,246,.20),rgba(18,28,48,.72));color:var(--duc-ink);font:600 11.5px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.01em;white-space:nowrap;cursor:pointer;box-shadow:inset 0 1px 0 rgba(219,234,254,.10),0 1px 2px rgba(2,6,23,.36);transition:border-color .16s ease,background .16s ease,transform .16s ease,box-shadow .16s ease}
.duc-pill:hover{border-color:rgba(147,197,253,.64);background:linear-gradient(135deg,rgba(59,130,246,.30),rgba(30,58,138,.20));box-shadow:inset 0 1px 0 rgba(219,234,254,.12),0 2px 10px rgba(37,99,235,.25)}
.duc-pill:active{transform:translateY(1px)}
.duc-pill:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
.duc-pill-label{color:var(--duc-muted);font-weight:600}
.duc-pill-value{color:var(--duc-ink);font-variant-numeric:tabular-nums}
.duc-dot{display:inline-block;width:6px;height:6px;flex:none;border-radius:50%;background:#64748b;box-shadow:0 0 0 2px rgba(100,116,139,.18)}
.duc-dot.ok{background:var(--duc-blue);box-shadow:0 0 0 2px rgba(96,165,250,.20),0 0 8px rgba(96,165,250,.55)}
.duc-dot.loading,.duc-dot.refreshing{background:#fbbf24;box-shadow:0 0 0 2px rgba(251,191,36,.16);animation:duc-pulse 1.15s ease-in-out infinite}
.duc-dot.error{background:#fb7185;box-shadow:0 0 0 2px rgba(251,113,133,.16)}
.duc-pop{position:fixed;z-index:2147483000;box-sizing:border-box;overflow:hidden;padding:16px;border-radius:18px;color:var(--duc-ink);background:radial-gradient(130% 95% at 100% 0%,rgba(59,130,246,.20),transparent 56%),radial-gradient(80% 55% at 0% 100%,rgba(37,99,235,.08),transparent 70%),linear-gradient(160deg,#121c2e 0%,#0b1322 52%,#080e19 100%);border:1px solid rgba(125,165,255,.24);box-shadow:0 24px 64px rgba(0,4,14,.62),0 4px 14px rgba(0,4,14,.38),inset 0 1px 0 rgba(219,234,254,.07);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;font-size:12px;line-height:1.5;text-align:left;letter-spacing:normal;animation:duc-in .16s ease-out}
.duc-pop *,.duc-pop *::before,.duc-pop *::after{box-sizing:border-box}
.duc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:14px}
.duc-brand{display:flex;align-items:center;gap:9px;min-width:0}
.duc-glyph{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border-radius:10px;color:#fff;font:700 17px/1 ui-sans-serif,system-ui,sans-serif;background:linear-gradient(135deg,#60a5fa,#1d4ed8);box-shadow:0 4px 12px rgba(37,99,235,.36),inset 0 1px 0 rgba(255,255,255,.30)}
.duc-title{font-size:13.5px;font-weight:650;letter-spacing:.01em;color:#f4f8ff;line-height:1.3}
.duc-sub{font-size:10px;color:var(--duc-muted);letter-spacing:.04em;margin-top:2px;white-space:nowrap}
.duc-head-actions{display:flex;align-items:center;gap:4px;flex:none}
.duc-chip{font-size:10px;line-height:1;padding:4px 6px;border-radius:999px;color:#bfdbfe;background:rgba(59,130,246,.14);border:1px solid rgba(96,165,250,.24);white-space:nowrap}
.duc-chip.refreshing,.duc-chip.loading{color:#fde68a;background:rgba(251,191,36,.08);border-color:rgba(251,191,36,.16)}
.duc-chip.error{color:#fecdd3;background:rgba(251,113,133,.10);border-color:rgba(251,113,133,.18)}
.duc-iconbtn{appearance:none;width:24px;height:24px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--duc-muted);font:400 18px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.duc-iconbtn:hover{color:#f4f8ff;background:rgba(147,197,253,.10)}
.duc-iconbtn:focus-visible,.duc-refresh:focus-visible,.duc-retry:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
.duc-balance{padding:13px 14px;border-radius:14px;background:linear-gradient(135deg,rgba(59,130,246,.19),rgba(30,58,138,.055));border:1px solid var(--duc-line);box-shadow:inset 0 1px 0 rgba(219,234,254,.04);margin-bottom:10px}
.duc-label{font-size:10.5px;color:var(--duc-muted);letter-spacing:.03em}
.duc-balance-row{display:flex;align-items:baseline;gap:8px;margin-top:2px}
.duc-balance-value{font-size:27px;font-weight:700;letter-spacing:-.02em;line-height:1.25;color:#f4f8ff;font-variant-numeric:tabular-nums}
.duc-low{font-size:10px;color:#fecdd3;background:rgba(251,113,133,.12);border-radius:999px;padding:2px 6px;white-space:nowrap}
.duc-breakdown{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px;font-size:10px;color:var(--duc-muted);font-variant-numeric:tabular-nums}
.duc-breakdown b{color:var(--duc-ink-soft);font-weight:600}
.duc-today{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:2px 2px 12px;border-bottom:1px solid var(--duc-divider);margin-bottom:12px}
.duc-metric{display:flex;flex-direction:column;gap:1px}
.duc-metric-right{align-items:flex-end}
.duc-money{font-size:19px;font-weight:650;line-height:1.3;color:var(--duc-ink);font-variant-numeric:tabular-nums}
.duc-metric-right .duc-money{font-size:14px;color:var(--duc-blue-soft);font-weight:600}
.duc-section{margin-bottom:12px}
.duc-section-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px}
.duc-hint{font-size:10px;color:var(--duc-subtle);white-space:nowrap}
.duc-chart{display:flex;align-items:flex-end;justify-content:space-between;gap:4px;padding:6px 4px 0;border-radius:10px;background:rgba(7,14,27,.42);border:1px solid rgba(125,165,255,.07)}
.duc-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px}
.duc-bar-zone{height:36px;width:100%;display:flex;align-items:flex-end;justify-content:center}
.duc-bar{width:15px;max-width:62%;min-height:2px;border-radius:5px 5px 2px 2px;background:rgba(124,148,184,.20);transition:height .25s ease}
.duc-bar.has{background:linear-gradient(180deg,#60a5fa,#2563eb)}
.duc-bar.today{background:linear-gradient(180deg,#93c5fd,#3b82f6);box-shadow:0 0 10px rgba(96,165,250,.24)}
.duc-bar-label{font-size:9.5px;line-height:1.5;color:var(--duc-subtle);white-space:nowrap;font-variant-numeric:tabular-nums;padding-bottom:3px}
.duc-col.today .duc-bar-label{color:#bfdbfe;font-weight:600}
.duc-tokens{padding-top:12px;border-top:1px solid var(--duc-divider);margin-bottom:10px}
.duc-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px}
.duc-cell{padding:7px 8px;border-radius:10px;background:var(--duc-cell);border:1px solid rgba(125,165,255,.07);min-width:0}
.duc-cell-label{display:block;font-size:9.5px;color:var(--duc-muted);margin-bottom:1px;white-space:nowrap}
.duc-cell-value{display:block;font-size:13.5px;font-weight:650;color:var(--duc-ink);font-variant-numeric:tabular-nums;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.duc-cache-head{display:flex;justify-content:space-between;align-items:baseline;font-size:10px;color:var(--duc-muted);margin-bottom:4px}
.duc-cache-head strong{color:#93c5fd;font-weight:600;font-variant-numeric:tabular-nums}
.duc-progress{height:4px;border-radius:999px;background:rgba(124,148,184,.17);overflow:hidden}
.duc-progress-fill{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#2563eb,#60a5fa);transition:width .3s ease}
.duc-footnote{font-size:9.5px;line-height:1.55;color:var(--duc-subtle);margin:7px 0 0}
.duc-banner{margin-bottom:9px;padding:7px 9px;border-radius:9px;font-size:10.5px;line-height:1.45;color:#fde68a;background:rgba(251,191,36,.08);border:1px solid rgba(251,191,36,.14)}
.duc-banner.bad{color:#fecdd3;background:rgba(251,113,133,.08);border-color:rgba(251,113,133,.16)}
.duc-empty{font-size:12px;line-height:1.55;color:#fecdd3;padding:4px 0 2px}
.duc-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:9px;border-top:1px solid var(--duc-divider);font-size:10px;color:var(--duc-subtle)}
.duc-updated{font-variant-numeric:tabular-nums;white-space:nowrap}
.duc-refresh{appearance:none;display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(125,165,255,.24);background:rgba(59,130,246,.10);color:#bfdbfe;border-radius:8px;font:600 10.5px/1 ui-sans-serif,system-ui,sans-serif;padding:5px 8px;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease}
.duc-refresh:hover:not(:disabled){background:rgba(59,130,246,.18);border-color:rgba(147,197,253,.45)}
.duc-refresh:disabled{opacity:.6;cursor:default}
.duc-spinner{display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid rgba(191,219,254,.3);border-top-color:#bfdbfe;animation:duc-spin .7s linear infinite}
.duc-state{padding:14px 4px 12px;text-align:center}
.duc-state-icon{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(251,113,133,.10);border:1px solid rgba(251,113,133,.18);color:#fecdd3;font-weight:700;font-size:15px;margin-bottom:6px}
.duc-state-title{margin:0 0 3px;font-size:12.5px;font-weight:600;color:var(--duc-ink)}
.duc-state-detail{margin:0 auto 12px;font-size:10.5px;color:var(--duc-muted);max-width:240px;line-height:1.55}
.duc-retry{appearance:none;border:1px solid rgba(125,165,255,.34);background:rgba(59,130,246,.14);color:#bfdbfe;border-radius:9px;padding:6px 14px;font:600 11px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.duc-retry:hover:not(:disabled){background:rgba(59,130,246,.23)}
.duc-retry:disabled{opacity:.6;cursor:default}
.duc-skeleton{display:flex;flex-direction:column;gap:9px;padding:2px 0 4px}
.duc-skel-line{height:12px;border-radius:7px;background:linear-gradient(90deg,rgba(124,148,184,.08) 25%,rgba(124,148,184,.18) 37%,rgba(124,148,184,.08) 63%);background-size:400% 100%;animation:duc-shimmer 1.3s ease infinite}
.duc-skel-line.tall{height:46px;border-radius:12px}
.duc-skel-line.short{width:58%}
@keyframes duc-pulse{0%,100%{opacity:1}50%{opacity:.4}}
@keyframes duc-spin{to{transform:rotate(360deg)}}
@keyframes duc-shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}
@keyframes duc-in{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.duc-pop,.duc-dot,.duc-spinner,.duc-skel-line,.duc-bar,.duc-progress-fill,.duc-pill{animation:none!important;transition:none!important}}
`;

		function ensureStyle() {
			if (typeof document === "undefined" || !document.head) return;
			if (document.getElementById(STYLE_ID)) return;
			const style = document.createElement("style");
			style.id = STYLE_ID;
			style.textContent = CSS;
			document.head.appendChild(style);
		}

		// ─────────────────────────────── widget ───────────────────────────────

		function UsageWidget() {
			const t = I18N;
			const [data, setData] = useState(null);
			const [busy, setBusy] = useState(true);
			const [error, setError] = useState(null);
			const [open, setOpen] = useState(false);
			const [pos, setPos] = useState(null);
			const pillRef = useRef(null);
			const popRef = useRef(null);
			const aliveRef = useRef(true);
			const inflightRef = useRef(null);
			const lastOkRef = useRef(0);

			const load = useCallback((force) => {
				if (inflightRef.current) return inflightRef.current;
				setBusy(true);
				const task = (async () => {
					try {
						const res = await fetch(SUMMARY_URL + (force ? "?refresh=1" : ""), {
							credentials: "same-origin",
							cache: "no-store",
							headers: { accept: "application/json" },
						});
						if (!res.ok) {
							const err = new Error("http-" + res.status);
							err.code = "http-" + res.status;
							throw err;
						}
						let payload;
						try {
							payload = await res.json();
						} catch (_e) {
							const err = new Error("bad-json");
							err.code = "bad-json";
							throw err;
						}
						if (!payload || typeof payload !== "object" || !payload.balance) {
							const err = new Error("bad-json");
							err.code = "bad-json";
							throw err;
						}
						if (aliveRef.current) {
							lastOkRef.current = Date.now();
							setData(payload);
							setError(null);
						}
					} catch (e) {
						if (aliveRef.current) setError(e && e.code ? e.code : "network");
					} finally {
						inflightRef.current = null;
						if (aliveRef.current) setBusy(false);
					}
				})();
				inflightRef.current = task;
				return task;
			}, []);

			useEffect(() => {
				aliveRef.current = true;
				load(false);
				const timer = setInterval(() => {
					if (typeof document === "undefined" || !document.hidden) load(false);
				}, POLL_MS);
				const onVisibility = () => {
					if (!document.hidden && Date.now() - lastOkRef.current >= POLL_MS) load(false);
				};
				document.addEventListener("visibilitychange", onVisibility);
				return () => {
					aliveRef.current = false;
					clearInterval(timer);
					document.removeEventListener("visibilitychange", onVisibility);
				};
			}, [load]);

			const measure = useCallback(() => {
				if (!open || !pillRef.current || typeof window === "undefined") return;
				const rect = pillRef.current.getBoundingClientRect();
				const vw = window.innerWidth || document.documentElement.clientWidth;
				const vh = window.innerHeight || document.documentElement.clientHeight;
				const width = Math.max(260, Math.min(312, vw - 16));
				const height = popRef.current ? popRef.current.offsetHeight : 340;
				let placement = "top";
				let top = rect.top - height - 10;
				if (top < 8) {
					placement = "bottom";
					top = rect.bottom + 10;
				}
				if (top + height > vh - 8) top = Math.max(8, vh - height - 8);
				let left = rect.left + rect.width - width;
				left = Math.max(8, Math.min(left, vw - width - 8));
				const next = { left: Math.round(left), top: Math.round(top), width, placement };
				setPos((prev) => (prev && prev.left === next.left && prev.top === next.top && prev.width === next.width ? prev : next));
			}, [open]);

			useLayoutEffect(() => {
				if (!open) {
					setPos(null);
					return undefined;
				}
				measure();
				const raf = requestAnimationFrame(measure);
				window.addEventListener("resize", measure);
				window.addEventListener("scroll", measure, true);
				return () => {
					cancelAnimationFrame(raf);
					window.removeEventListener("resize", measure);
					window.removeEventListener("scroll", measure, true);
				};
			}, [open, measure, data, busy, error]);

			useEffect(() => {
				if (!open) return undefined;
				const onDown = (event) => {
					const target = event.target;
					if (popRef.current && popRef.current.contains(target)) return;
					if (pillRef.current && pillRef.current.contains(target)) return;
					setOpen(false);
				};
				const onKey = (event) => {
					if (event.key === "Escape") {
						setOpen(false);
						if (pillRef.current) pillRef.current.focus();
					}
				};
				document.addEventListener("mousedown", onDown, true);
				document.addEventListener("touchstart", onDown, { capture: true, passive: true });
				document.addEventListener("keydown", onKey);
				return () => {
					document.removeEventListener("mousedown", onDown, true);
					document.removeEventListener("touchstart", onDown, { capture: true, passive: true });
					document.removeEventListener("keydown", onKey);
				};
			}, [open]);

			const toggle = () => {
				const next = !open;
				setOpen(next);
				if (next) load(false);
			};
			const refresh = () => {
				if (!busy) load(true);
			};

			const balance = data && data.balance ? data.balance : null;
			const balanceError = balance && typeof balance.error === "string" ? balance.error : null;
			const balanceValue = balance && finite(balance.total) ? balance.total : null;
			const currency = balance && typeof balance.currency === "string" && balance.currency ? balance.currency : "CNY";
			const stateClass = error ? "error" : !data || balanceError ? (balanceError ? "error" : "loading") : busy ? "refreshing" : "ok";
			const pillValueText = balanceValue !== null ? money(balanceValue, currency) : "—";
			const pillAria = t.pillAria(pillValueText);

			const summary = useMemo(() => {
				const tokens = summarizeTokens(data ? data.tokens : null);
				const rows = series(data ? data.history : [], data ? data.day : undefined, 7);
				const peak = rows.reduce((m, row) => Math.max(m, finite(row.spent) ? row.spent : 0), 0);
				const sum = rows.reduce((acc, row) => acc + (finite(row.spent) && row.spent > 0 ? row.spent : 0), 0);
				return { tokens, rows, peak, sum };
			}, [data]);

			const chartAria = t.chartSummary(7, moneyNumber(summary.sum));

			function header() {
				const chipText = stateClass === "ok" ? (typeof navigator !== "undefined" && /^zh/i.test(navigator.language || "") ? "实时" : "Live") : stateClass === "error" ? t.error : busy ? t.updating : t.error;
				return h(
					"div",
					{ className: "duc-head" },
					h(
						"div",
						{ className: "duc-brand" },
						h("span", { className: "duc-glyph", "aria-hidden": "true" }, "¥"),
						h(
							"div",
							null,
							h("div", { className: "duc-title", id: POP_TITLE_ID }, t.title),
							h("div", { className: "duc-sub" }, t.subtitle),
						),
					),
					h(
						"div",
						{ className: "duc-head-actions" },
						h("span", { className: "duc-chip " + stateClass }, chipText),
						h(
							"button",
							{ type: "button", className: "duc-iconbtn", onClick: () => setOpen(false), "aria-label": t.close, title: t.close },
							"×",
						),
					),
				);
			}

			function footer() {
				return h(
					"div",
					{ className: "duc-footer" },
					h(
						"span",
						{ className: "duc-updated" },
						busy ? t.updating : data ? t.updated(clock(data.generatedAt)) : "",
					),
					h(
						"button",
						{
							type: "button",
							className: "duc-refresh",
							onClick: refresh,
							disabled: busy,
							"aria-label": t.refresh,
							"aria-busy": busy ? "true" : "false",
						},
						busy ? h("span", { className: "duc-spinner", "aria-hidden": "true" }) : null,
						busy ? t.refreshing : t.refresh,
					),
				);
			}

			function body() {
				if (!data) {
					if (error) {
						return h(
							"div",
							{ className: "duc-state", role: "alert" },
							h("div", { className: "duc-state-icon", "aria-hidden": "true" }, "!"),
							h("p", { className: "duc-state-title" }, t.loadFailed),
							h("p", { className: "duc-state-detail" }, errorText(t, error)),
							h("button", { type: "button", className: "duc-retry", onClick: refresh, disabled: busy }, t.retry),
						);
					}
					return h(
						"div",
						{ className: "duc-skeleton", role: "status", "aria-label": t.loading },
						h("div", { className: "duc-skel-line tall" }),
						h("div", { className: "duc-skel-line short" }),
						h("div", { className: "duc-skel-line tall" }),
						h("div", { className: "duc-skel-line" }),
					);
				}

				const children = [];
				if (error) children.push(h("div", { key: "stale", className: "duc-banner", role: "status" }, t.stale));

				// Balance hero
				const heroChildren = [h("span", { key: "label", className: "duc-label" }, t.balance)];
				if (balanceValue !== null) {
					heroChildren.push(
						h(
							"div",
							{ key: "row", className: "duc-balance-row" },
							h("span", { className: "duc-balance-value" }, money(balanceValue, currency)),
							balance.isAvailable === false ? h("span", { className: "duc-low" }, t.insufficient) : null,
						),
					);
					const breakdown = [];
					if (finite(balance.granted)) {
						breakdown.push(h("span", { key: "g" }, t.granted + " ", h("b", null, money(balance.granted, currency))));
					}
					if (finite(balance.toppedUp)) {
						breakdown.push(h("span", { key: "t" }, t.toppedUp + " ", h("b", null, money(balance.toppedUp, currency))));
					}
					if (breakdown.length) heroChildren.push(h("div", { key: "breakdown", className: "duc-breakdown" }, breakdown));
				} else {
					heroChildren.push(
						h("div", { key: "err", className: "duc-empty", role: "alert" }, errorText(t, balanceError || error || "invalid-response")),
					);
				}
				children.push(h("div", { key: "balance", className: "duc-balance" }, heroChildren));

				if (balanceValue !== null) {
					const spend = data.spend || {};
					const spent = finite(spend.spent) ? spend.spent : finite(spend.exactCny) ? spend.exactCny : null;
					const topUp = finite(spend.topUpToday) ? spend.topUpToday : finite(spend.topUpTodayCny) ? spend.topUpTodayCny : 0;
					const todayChildren = [
						h(
							"div",
							{ key: "spent", className: "duc-metric" },
							h("span", { className: "duc-label" }, t.todaySpend),
							h("strong", { className: "duc-money" }, spent === null ? "—" : money(spent, currency)),
						),
					];
					if (topUp > 0) {
						todayChildren.push(
							h(
								"div",
								{ key: "topup", className: "duc-metric duc-metric-right" },
								h("span", { className: "duc-label" }, t.todayTopUp),
								h("strong", { className: "duc-money" }, "+" + money(topUp, currency)),
							),
						);
					}
					children.push(h("div", { key: "today", className: "duc-today" }, todayChildren));
				}

				// 7-day chart (server snapshots keep it stable across browsers/reloads)
				const rowNodes = summary.rows.map((row) => {
					const value = finite(row.spent) ? row.spent : 0;
					const height = value > 0 && summary.peak > 0 ? Math.max(4, Math.round((value / summary.peak) * 36)) : 2;
					return h(
						"div",
						{
							key: row.key,
							className: "duc-col" + (row.isToday ? " today" : ""),
							title: `${row.label} · ${row.hasData ? money(value, currency) : t.noData}`,
						},
						h(
							"div",
							{ className: "duc-bar-zone" },
							h("div", { className: "duc-bar" + (value > 0 ? " has" : "") + (row.isToday ? " today" : ""), style: { height: height + "px" } }),
						),
						h("span", { className: "duc-bar-label" }, row.isToday ? t.today : row.label),
					);
				});
				children.push(
					h(
						"div",
						{ key: "chart", className: "duc-section" },
						h(
							"div",
							{ className: "duc-section-head" },
							h("span", { className: "duc-label" }, t.chartTitle),
							summary.peak > 0 ? h("span", { className: "duc-hint" }, t.chartPeak + " " + money(summary.peak, currency)) : null,
						),
						h("div", { className: "duc-chart", role: "img", "aria-label": chartAria }, rowNodes),
					),
				);

				// Token stats
				const tk = summary.tokens;
				const tokensUnavailable = data.tokens && data.tokens.error;
				const tokenChildren = [
					h(
						"div",
						{ key: "head", className: "duc-section-head" },
						h("span", { className: "duc-label" }, t.tokenTitle),
						h("span", { className: "duc-hint" }, t.tokenCumulative),
					),
				];
				if (tokensUnavailable) {
					tokenChildren.push(h("p", { key: "na", className: "duc-footnote" }, t.tokenUnavailable));
				} else {
					function cell(key, label, value, title) {
						return h(
							"div",
							{ key, className: "duc-cell", title },
							h("span", { className: "duc-cell-label" }, label),
							h("span", { className: "duc-cell-value" }, value),
						);
					}
					tokenChildren.push(
						h(
							"div",
							{ key: "grid", className: "duc-grid" },
							cell("sessions", t.sessions, integer(tk.sessions), integer(tk.sessions)),
							cell("input", t.input, compactTokens(tk.input), integer(tk.input)),
							cell("output", t.output, compactTokens(tk.output), integer(tk.output)),
						),
					);
					const pct = tk.rate === null ? 0 : Math.round(Math.max(0, Math.min(1, tk.rate)) * 1000) / 10;
					tokenChildren.push(
						h(
							"div",
							{ key: "cache" },
							h("div", { className: "duc-cache-head" }, h("span", null, t.cacheHit), h("strong", null, percent(tk.rate))),
							h(
								"div",
								{ className: "duc-progress", role: "progressbar", "aria-label": t.cacheHit, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct },
								h("span", { className: "duc-progress-fill", style: { width: pct + "%" } }),
							),
						),
					);
					tokenChildren.push(h("p", { key: "note", className: "duc-footnote" }, t.tokenFootnote));
				}
				children.push(h("div", { key: "tokens", className: "duc-tokens" }, tokenChildren));

				return h("div", null, children);
			}

			const popStyle = pos
				? { left: pos.left + "px", top: pos.top + "px", width: pos.width + "px" }
				: { left: "-9999px", top: "-9999px", width: "312px", visibility: "hidden" };

			const popover = open
				? ReactDOM.createPortal(
						h(
							"div",
							{
								ref: popRef,
								className: "duc-pop",
								style: popStyle,
								role: "dialog",
								"aria-modal": "false",
								"aria-labelledby": POP_TITLE_ID,
								id: POP_ID,
								"data-placement": pos ? pos.placement : "top",
							},
							header(),
							body(),
							footer(),
						),
						document.body,
					)
				: null;

			return h(
				"span",
				{ className: "duc-root" },
				h(
					"button",
					{
						ref: pillRef,
						type: "button",
						className: "duc-pill",
						onClick: toggle,
						"aria-haspopup": "dialog",
						"aria-expanded": open ? "true" : "false",
						"aria-controls": open ? POP_ID : undefined,
						"aria-label": pillAria,
						title: error && !data ? errorText(t, error) : t.pillTitle,
					},
					h("span", { className: "duc-dot " + stateClass, "aria-hidden": "true" }),
					h("span", { className: "duc-pill-label" }, currency + ":"),
					h("span", { className: "duc-pill-value" }, balanceValue !== null ? moneyNumber(balanceValue) : "—"),
				),
				popover,
			);
		}

		const inject = ["slots"];

		function apply(ctx) {
			ensureStyle();
			ctx.slots.inject("conversation.chat.assistant-actions", () =>
				ctx.slots.register(
					{
						name: "conversation.chat.assistant-actions",
						id: "dsh-usage-capsule",
						order: 50,
						label: I18N.title,
					},
					UsageWidget,
				),
			);
		}

		exports.apply = apply;
		exports.inject = inject;
		exports.__test = { money, moneyNumber, integer, compactTokens, percent, dayKey, clock, errorText, series, summarizeTokens, pickStrings, I18N };

		return module.exports;
	},
});
