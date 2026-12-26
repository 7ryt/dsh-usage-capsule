# Changelog

All notable changes to `dsh-usage-capsule` are documented here. The project follows [Semantic Versioning](https://semver.org/).

## [1.1.1] — 2026-12-26

### Changed

- Restyled the pill, popover, chart, progress indicator, icon and preview to match DeepSeek Harness's native blue-black theme instead of the previous green accent.
- Theme tokens are now scoped to both the action-bar root and the portalled popover, so borders, dividers and muted text resolve consistently in the live UI.
- Rebuilt the fictional-data preview against a blue-black Harness-style backdrop; only today's bar uses the highlighted series.

## [1.1.0] — 2026-12-26

First public release. Formerly developed privately as `dsh-usage-widget` 1.0.x.

### Added

- Account balance pill in the chat assistant-action row, with a dark-glass detail popover.
- Official DeepSeek balance plus today's estimated spend and detected top-ups.
- A 7-day estimated-spend bar chart backed by local daily snapshots.
- Today's active-session token totals and cache-hit rate from DSH's local session projection cache.
- Chinese and English UI with automatic selection from the browser language.
- Manual refresh, 60-second background polling, graceful loading/error/retry states, and keyboard dismissal.
- One-time, non-destructive migration of balance history from the v1.0 storage path.
- English/Chinese market metadata, SVG icon, screenshot manifest and fictional-data UI preview.
- Automated tests for spend accounting, history, token aggregation, balance error mapping, formatting and localization.

### Changed

- Package, module, slot and storage names are now consistently `dsh-usage-capsule`.
- Summary route is registered behind DSH's authentication fence (`auth: 'required'`).
- Host API under `/dsh-usage/summary` returns only balance/spend aggregates and token totals — never the API key.

### Fixed

- Balance changes caused by top-ups are no longer reported as negative spending.
- Failed balance requests leave the stored history untouched.
- Corrupt snapshot files recover to an empty history instead of breaking the summary.
- Popover placement stays inside the viewport when the chat action row is near an edge.

### Security

- No telemetry, analytics or third-party network requests; the only outbound request is to DeepSeek's official balance endpoint.
- No install-time scripts and no runtime dependencies.
