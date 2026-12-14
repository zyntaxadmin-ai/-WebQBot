# Open Web QA implementation plan

## Product direction

Build a Windows-first local desktop application using Electron, TypeScript, and React. Treat the supplied APK as a static behavior reference only. Do not run it, use decompiled output, or copy its compiled code. The new application is free and open source under MIT. It has no activation, paid feature gates, session clocks, cooldowns, or artificial worker, URL, cycle, or retry quotas. Resource-aware scheduling is a hardware protection.

The current app targets local browser QA for pages that the user supplies. Regional site requirements and Government portal boundaries remain future planning workstreams.

## Architecture

- **Electron main process:** owns the app window, browser views, session lifecycle, validated IPC handlers, settings persistence, and run coordination.
- **Preload bridge:** exposes a small typed API. It does not expose generic IPC or Node APIs.
- **React renderer:** provides the dashboard, configuration workflow, run status, browser viewport, advanced checks, proxy settings, and activity log.
- **Visual system:** labeled sidebar navigation, consistent spacing/type/color tokens, accessible button states, responsive worker/proxy tables, and an original inline SVG app mark.
- **Shared contracts:** define run configuration, proxy configuration, event payloads, and runtime validation schemas.
- **Local analytics:** the main process records daily page-load and check-result totals plus per-host request counts and reported response sizes. It stores host names only (no paths, query strings, or page contents) in `analytics.json` under Electron `userData` and serves summaries through typed preload APIs. Per-host traffic begins with v0.1.11.
- **Browser sessions:** create a fresh Chromium session partition per active worker for each run. Each `WebContentsView` is positioned over its matching renderer pane. Loaded pages have sandboxing, context isolation, no Node integration, denied permissions/popups, and HTTP(S)-only navigation.
- **Automation and scheduler:** queues user-supplied URLs across cycles, retries pre-interaction failures, and runs independent isolated sessions with concurrency adapted to available CPU/memory. Each session waits for the page, records optional viewport/scroll information, discovers a visible enabled target, skips obvious transaction and submission labels by default, performs a controlled click, and checks configured expected text/URL. A click is not repeated as a retry when post-click verification fails.
- **Proxy:** applies the user's upstream HTTP, HTTPS, or SOCKS5 endpoint to the isolated session. The product does not bundle, operate, or claim to provide a proxy server. Failure to configure the requested endpoint is reported instead of silently switching to direct traffic.
- **Persistence:** store local preferences in the application data folder and encrypt saved proxy passwords with Electron `safeStorage` when operating-system encryption is available.

## Screens

1. **Browser QA workspace:** page URL, target text, optional CSS selector, wait, cycles, retries, worker count, live browser viewport, run controls, progress, and recent activity.
2. **Advanced checks:** additional URLs, expected page text/URL, and optional viewport/scroll QA.
3. **Proxy:** enable/disable, protocol, host, port, optional credentials, endpoint checks, and a sidebar proxy manager for saved profiles with selection, removal, individual/bulk checks, and temporary last-check status.
4. **Usage dashboard:** app-generated visits, daily/7-day/30-day summaries, daily trend chart, per-host visits and request counts, approximate received bytes, check pass/fail summary, and live worker count. These are app traffic measurements, not site-wide visitor analytics.
5. **Settings and safety:** local-first policy, interaction guard behavior, license, version, and future workstream labels.
6. **Worker manager:** live worker snapshots with status, current/last host, assigned upstream route (never credentials), completed checks, last page-load duration, and failed-resource diagnostics.

## Modules

| Module | Responsibility |
| --- | --- |
| `src/main` | Window lifecycle, settings, IPC validation, isolated browser views, run controller, and proxy application |
| `src/preload` | Typed, narrow renderer API |
| `src/shared` | Run and proxy types, event contracts |
| `src/renderer` | React screens, forms, dashboard, state, browser viewport bounds, and log export |
| `src/main` analytics | Local daily aggregates for page loads/check outcomes and host-level network metrics; no URL paths or query history |
| `src/automation` (planned extraction) | Page readiness, target discovery, safety checks, click and verification helpers |
| `src/main` scheduler | URL/cycle queue, retries, worker sessions, resource-aware concurrency |

## Build phases

1. **Project skeleton:** package scripts, Electron/Vite configuration, React/TypeScript setup, MIT license, and Windows installer configuration.
2. **UI:** workflow screen, advanced/proxy/settings tabs, dashboard status, log view/export.
3. **Secure desktop boundary:** sandboxed window and remote browser view, context-isolated preload, validated IPC, navigation and permission restrictions.
4. **Core workflow:** URL loading, wait/readiness, target discovery, conservative interaction checks, pause/resume/stop, click verification, and activity events.
5. **Optional capabilities:** scroll/viewport QA, supplied-proxy configuration/check, and local preference persistence.
6. **Release preparation:** document setup/build commands, review packaging, and gather platform/site details needed for user acceptance.
7. **Worker browser panes:** publish effective concurrency to the renderer, create one labeled pane per active worker, map each native browser view to its pane, arrange panes in a two-column grid that grows vertically, clip offscreen panes, and recompute bounds on resize and page scroll.
8. **Network failure diagnostics:** identify Chromium repeated-retry errors, distinguish proxy-path failures from direct network failures, cancel repeated proxy authentication challenges, and direct the user to the endpoint check without exposing credentials or switching to direct traffic.
9. **Full-page scroll sweep:** move each worker's page downward in visible increments until its height stops growing, then return to the top. Honor pause/stop controls between increments and expose an Advanced checks toggle.
10. **Usage dashboard:** persist per-day aggregate counts and host-level HTTP/HTTPS request metrics locally, expose typed analytics IPC, add daily and period summaries, and audit visual spacing, overflow, and responsive behavior across existing screens.
11. **Per-worker proxy assignment:** rotate the selected saved profile to the first worker, assign a distinct endpoint to each active worker, keep each worker pinned to its endpoint for the run, and reject a per-worker run when there are fewer distinct profiles than active workers. Provider exit-IP behavior remains provider-controlled.

## Security requirements

- Disable Node integration and enable context isolation and sandboxing for renderer and page contents.
- Keep remote websites in a separate browser view/session and keep privileged IPC out of page content.
- Validate IPC payloads at the main-process boundary; reject malformed URLs and non-HTTP(S) navigation.
- Deny page popups, file-protocol navigation, and browser permissions by default.
- Never log proxy credentials. Encrypt persisted proxy passwords with operating-system-backed `safeStorage`; keep analytics aggregate-only and avoid storing visited URLs.
- Skip obvious payment, purchase, subscription, registration, transfer, and submission targets by default; allow QA-safe markers and disclosure/summary controls.
- Surface when a click is about to be attempted and report failed proxy setup clearly.

## Acceptance criteria

- A Windows user can install dependencies, run the app locally, and produce an installer using the documented commands.
- A supplied HTTP(S) page opens in an isolated Chromium view.
- Users can configure target text/selector and wait settings; start, pause, resume, and stop a run; and see progress and timestamped logs.
- Additional URLs and cycles are queued; retries apply only before an interaction; requested worker concurrency adapts to CPU and memory capacity.
- The Live browser area shows one labeled pane per effective worker in two columns; additional workers wrap to new rows, and resizing/page scrolling keeps each isolated Chromium view aligned with its pane.
- Repeated Chromium network retries surface a proxy-specific or direct-network diagnostic; repeated rejected proxy authentication does not loop silently, and no credentials appear in activity logs.
- When enabled, each worker scrolls its page to the stable bottom and back to the top before checking the configured target; pause and stop remain responsive during the sweep.
- Dashboard totals count successful page loads as app visits and show daily, rolling 7-day, rolling 30-day, all-time, per-host request, approximate response-size, pass/fail, and live active-worker metrics. Analytics persist across restarts without storing URL paths, queries, or contents. They do not represent total or unique site visitors.
- Optional viewport/scroll checks and expected URL/text verification produce visible results.
- User-supplied upstream proxy settings are applied per session and proxy check reports success or failure. No bundled server is implied.
- The app has no paywall, activation, timer, cooldown, or artificial usage quota.
- Loaded pages cannot call privileged Electron APIs; popups and permission requests are denied.
- README covers prerequisites, development, packaging, proxy requirements, open-source license, known limitations, and future workstreams.

## Future workstreams kept separate

- **UAE websites:** site types, language/locale support, URL patterns, selectors, QA assertions, and examples supplied by the user.
- **India websites:** site types, language/locale support, URL patterns, selectors, QA assertions, and examples supplied by the user.
- **Government portals:** portal categories, read-only QA boundary, permitted accounts/data, and explicit authorization boundaries for record-changing actions.

Each workstream requires its own requirements pass and acceptance criteria. They must not be merged into one region-specific prompt or implemented from assumptions.

## Decisions and information still needed

- The first platform is Windows, per this request. Confirm later if macOS/Linux packaging is wanted.
- MIT is the project license; the user authorized publishing the project to a new public GitHub repository.
- A user needs to provide a proxy provider endpoint and credentials if proxy use is needed. There is no bundled proxy service.
- Regional sites, supported languages, examples, and Government portal test boundaries require details from the user.
- Optional self-hosted sync and an Android companion are deferred; local automation does not need a backend.
