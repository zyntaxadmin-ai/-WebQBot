# Open Web QA — Verification Report (2026-12-17)

**Base commit:** `019ed52` (v0.1.19) + fixes described below (uncommitted at time of testing, then pushed).
**Test environment:** Windows, Node v22.24.0, Electron 45.7.0 (`Chromium 156`), `pnpm typecheck`, `pnpm build`, `pnpm dist:win`.
**Test machine direct public IP at test time:** `103.178.30.230` (used only to detect direct-IP leaks in responses/headers).

## 1. সংক্ষিপ্ত ফলাফল

| প্রশ্ন | ফলাফল |
|---|---|
| কোড কমপ্লিট? | হ্যাঁ, মূল leak/bridge bugs fix করা হয়েছে; typecheck + build + installer build পাস। |
| আইপি লিক হবে? | Worker/proxy-check পেজে WebRTC/STUN UDP leak **লাইভ reproduced ছিল**, এখন all-frame guard দিয়ে ব্লকড (লাইভ টেস্টে ০ ICE candidate)। ডেড proxy-তে direct fallback হয় না (fail closed)। |
| প্রতিটি exit আলাদা IP? | নতুন ৫টি ডিফল্ট exit node-এর ৫টি exit IP পরস্পর আলাদা এবং test-time-এ direct IP `103.178.30.230` কোথাও আসেনি। |
| ট্র্যাকিং? | App নিজে কোনো telemetry/analytics/auto-update পাঠায় না; সব analytics local file-এ। তবে free public exit node তৃতীয় পক্ষের মেশিন — destination/HTTP দেখতে পারে; HTTPS TLS-protected থাকে। |

## 2. যা যা ফিক্স করা হয়েছে

1. **WebRTC/STUN real-IP leak (HIGH):** `src/preload/worker-guard.ts` যোগ করা হয়েছে; এটা `RTCPeerConnection`, `webkitRTCPeerConnection`, `WebTransport` কে non-writable/non-configurable `undefined` করে। `src/main/index.ts`-এর worker `WebContentsView` এবং `proxy:check` view-এ `preload: worker-guard.cjs`, `nodeIntegrationInSubFrames: true`, `contextIsolation: false`, `sandbox: true`, `nodeIntegration: false` সেট করা হয়েছে। `electron.vite.config.ts`-এ দ্বিতীয় preload entry (`worker-guard`) যোগ করে `entryFileNames: '[name].cjs'` করা হয়েছে।
2. **Worker runs VPN exit node ব্যবহার করত না (HIGH):** `run()` এখন `config.vpnExitNodeId` resolve করে সেই exit node-কে single proxy হিসেবে ব্যবহার করে; renderer-এ exit node select/remove করলে `config.vpnExitNodeId` update/clear হয়; সম্পূর্ণ run জুড়ে proxy-enabled logging/error messages সঠিক।
3. **Bridge credential leak (MEDIUM):** `ProxyBridge.getStatus()` এখন `upstream`, `exitNodes`, `currentExitNode` থেকে username ও password দুটোই redact করে। Main process-এর `sanitizeExitNode`-ও username/password redact করে।
4. **Bridge stale upstream (MEDIUM):**নির্বাচিত exit node remove করলে bridge upstream clear হয় (requireUpstream=true হলে 503 fail-closed); main handler pending proxy profile থাকলে তাতে ফিরে যায়। Selected node edit করলে upstream endpoint refresh হয়। `internal:bridge-set-upstream` এখন selected exit node থাকলে সেটাকেই priority দেয় (profile upstream override করে না)।
5. **SOCKS5 `testExitNode` ভাঙা ছিল (MEDIUM):** SOCKS5 node-এর জন্য `fetchThroughSocks5` ব্যবহার করা হয়েছে এবং ওটা এখন full SOCKS5 handshake + HTTP 200 + IP body validate করে।
6. **Bridge plain HTTP `Proxy-Authorization` forwarding:** upstream-এর credential না থাকলেও client-এর `Proxy-Authorization` header upstream-এ চলে যেত; এখন সবসময় strip করে শুধু upstream-এর নিজের credential পাঠায়।
7. **Dead default exit nodes (HIGH out-of-box):** আগের ৫টি ডিফল্ট নোডই dead ছিল; লাইভ যাচাই করা ৫টি free public proxy দিয়ে replace করা হয়েছে (নিচে)।
8. **Minor:** `proxy:check`-এ `proxyBypassRules: '<-loopback>'` যোগ; bridge start fail হলে half-initialized bridge cleanup; UI/README/About টেক্সটে "app has no proxy server" ভুল তথ্য ঠিক; test endpoint `icanhazip.com` অনুযায়ী UI টেক্সট ঠিক।

## 3. লাইভ ভেরিফিকেশন ফলাফল

### 3.1 নতুন ডিফল্ট exit nodes (live test, 2026-12-17)

| নোড | Country/City | Exit IP (TLS CONNECT + HTTP GET) | ফলাফল |
|---|---|---|---|
| `20.235.56.94:8080` | India / Chennai | `20.235.56.94` | stable, HTTP=TLS exit, no direct IP in headers |
| `145.220.227.13:3128` | Netherlands / Utrecht | `145.220.183.29` | stable, HTTP=TLS exit, no direct IP in headers |
| `46.70.177.130:6455` | United States / Richmond | `64.112.185.222` | stable, HTTP=TLS exit, no direct IP in headers |
| `102.244.78.61:8090` | Cameroon / Garoua | `102.244.78.57` | stable, HTTP=TLS exit, no direct IP in headers |
| `20.98.234.24:8080` | United States / Boydton | `20.98.234.24` | stable on retest (3/3 TLS + HTTP + bridge test), no direct IP in headers |

- **Distinct exit IPs:** ৫টি নোডের ৫টি আলাদা exit IP (`20.235.56.94`, `145.220.183.29`, `64.112.185.222`, `102.244.78.57`, `20.98.234.24`); direct IP `103.178.30.230` কোনো exit response বা `X-Forwarded-For`-এ আসেনি।
- **Volatility:** Free proxy intermittently slow/timeout হতে পারে (test run-এ IN ও US2 একবার timeout দেখিয়েছিল, retest-এ 3/3 পাস)। এগুলো shared public proxy; exit IP future-এ বদলাতে বা নোড dead হতে পারে। ব্যবহারের আগে UI-র **Test** বাটন দিয়ে live exit IP দেখা উচিত।

### 3.2 `ProxyBridge` functional harness

| Test | Result |
|---|---|
| `requireUpstream=true` + no upstream | `503 Service Unavailable`, `blocked` counter increment — fail closed |
| Exit node A/B auth header | সঠিক `Proxy-Authorization: Basic ...`, node A-তে `198.51.100.10`, node B-তে `198.51.100.20` |
| `testExitNode` A vs B | ভিন্ন IP রিটার্ন করে |
| Selected node switch A→B | ট্রাফিক B-তে যায় |
| HTTPS `CONNECT` tunnel through node A | `200 Connection Established` + tunnel data relay কাজ করে |
| `getStatus()` credential fields | password/username সব redacted (কোনো plaintext credential নেই) |
| SOCKS5 node `testExitNode` | proper SOCKS5 greeting/auth/connect + HTTP 200 + IP parse কাজ করে |
| Selected remove করার পর | upstream clear, `requireUpstream=true` হলে আবার `503` block |

### 3.3 Electron live leak/routing test (Electron 45.7.0)

- **Guard preload (main frame + iframes):** `http://127.0.0.1` পেজে `RTCPeerConnection`, `WebTransport`, `require`, `process` সবই `undefined`; `about:srcdoc` ও `data:` iframe-এও একই; descriptor non-writable/non-configurable; STUN probe `TypeError: RTCPeerConnection is not a constructor` এবং **০টি ICE candidate**।
- **Proxy routing:** `http://fake-exit.test/ip` mock proxy দিয়ে resolve হয় (`EXIT_IP_203.0.113.55`), `127.0.0.1` loopback-ও `<-loopback>` এর কারণে proxy দিয়ে যায়, `https://api.ipify.org/` CONNECT tunnel দিয়ে লোড হয়।
- **Dead proxy:** `ERR_PROXY_CONNECTION_FAILED (-130)` — direct fallback হয় না।
- **Guard সহ proxied পেজ:** `https://api.ipify.org/` frame-এ `RTCPeerConnection`/`WebTransport`/`require`/`process` undefined, STUN candidate শূন্য, proxy routing ঠিক আছে।

### 3.4 Build

- `pnpm typecheck` — pass
- `pnpm build` — pass (`out/preload/worker-guard.cjs` তৈরি হয়েছে)
- `pnpm dist:win` — installer build pass

## 4. ট্র্যাকিং ও প্রাইভেসি বিশ্লেষণ

- **App নিজে:** কোনো telemetry, analytics SDK, crash reporter, auto-updater, বা remote logging নেই। Renderer CSP: `default-src 'self'`; `connect-src 'self' http://localhost:*` — renderer থেকে external network call ব্লকড। "Analytics" শুধু local `analytics.json`-এ host-level aggregate রাখে (userData folder-এ)।
- **User-triggered external request:** Exit node test `icanhazip.com`-এ যায় (exit node-এর মাধ্যমে); proxy check user-এর দেওয়া URL-এ যায়। এগুলো শুধু user действие-এ ঘটে।
- **Free exit node যা দেখতে পারে:** destination host/port, unencrypted HTTP URL/headers/body (এবং সেগুলো log/modify করতে পারে), আপনার source IP (proxy-এর সাথে আপনার ISP-র connection)। HTTPS সাইটের TLS certificate end-to-end থাকে, তাই exit node HTTPS content পড়তে/বদলাতে পারে না (তবে SNI/destination দেখে)।
- **Listener/website যা দেখতে পারে:** exit IP (shared public IP), browser fingerprint/UA, cookies (session isolated per worker, প্রতি check-এ wiped), এবং আপনার দেওয়া target URL। WebRTC/STUN বন্ধ থাকায় real IP UDP path নেই।
- **সীমাবদ্ধতা:** Free public proxy shared; 다른 মানুষও একই exit IP ব্যবহার করতে পারে; country/city label proxy list অনুযায়ী, ভুল হতে পারে; target সাইট free proxy IP ব্লক/CAPTCHA করতে পারে। এটা paid VPN-এর মতো anonymity guarantee দেয় না।

## 5. বাকি থাকা gaps / ঝুঁকি

1. **Custom exit node persistence নেই:** অ্যাপ restart করলে user-added custom exit nodes মুছে যায় (default ৫টি ফিরে আসে)। Saved `vpnExitNodeId` custom node-এ পয়েন্ট করলে run error দেয় (fail-safe, direct-এ যায় না) — user-কে আবার select করতে হবে। চাইলে ভবিষ্যতে encrypted `exit-nodes.json` persist যোগ করা যায়।
2. **Default free nodes volatile:** সময়ের সাথে dead/change হতে পারে; test button দিয়ে যাচাই করতে হবে। এখন live verified ৫টি দেওয়া আছে।
3. **Free proxy বিশ্বাসযোগ্য নয়:** HTTP (non-HTTPS) traffic exit node দেখতে/বদলাতে পারে — sensitive কাজে ব্যবহার করবেন না।
4. **পুরনো audit report:** `AUDIT_REPORT.md`-এর আগের auto-generated অংশে ভাষা garbled এবং "live test needed" লেখা আছে; এই `VERIFICATION_REPORT.md` সেটার latest অবস্থা।
5. **Non-leak UI/engine minor issues:** পুরনো audit-এ উল্লেখিত কিছু UI polish (stale worker tile, enabled-tab browser view positioning, shadow-DOM click, pause timer) এখনো unchecked/অপরিবর্তিত; এগুলো IP leak-এর সাথে সম্পর্কিত নয়।
6. **Bridge auth নেই:** `127.0.0.1`-এ bind করা loopback-only bridge-এ কোনো authentication নেই; local malicious process একে ব্যবহার করতে পারে যখন bridge চালু থাকে। 필요 হলে per-session token যোগ করা যায়।

## 6. রিপ্রোডিউস কমান্ড

```powershell
pnpm typecheck
pnpm build
pnpm dist:win
```

লাইভ হ্যার்னেসগুলো (temp folder-এ): `bridge-harness.cjs`, `electron-guard-test.cjs`, `electron-final-test.cjs`, `verify-defaults.cjs`, `verify-candidates2.cjs`.
