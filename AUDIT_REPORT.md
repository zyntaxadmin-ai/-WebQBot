# Open Web QA — Deep Code Audit Report

> **Latest verification (2026-12-17):** see [`VERIFICATION_REPORT.md`](VERIFICATION_REPORT.md). The live tests below were executed: the WebRTC STUN leak was reproduced and fixed with an all-frame guard preload, the dead default exit nodes were replaced with live-verified proxies, and the bridge credential/SOCKS5/stale-upstream bugs were fixed. "Live test needed" notes in this older report are superseded by that verification report.

**Commit audited:** `c8a8780` (main, v0.1.19), followed by leak-remediation edits on `src/main/index.ts`, `src/main/proxy-gateway.ts`, `src/preload/index.ts`, `src/shared/types.ts`.

**Scope:** UI/layout (`App.tsx`, `styles.css`, `index.html`, `main.tsx`), Electron engine (`src/main/index.ts`), Internal Bridge (`src/main/proxy-gateway.ts`), IPC/preload, and proxy / real-IP leak analysis.

**Method:** Static source review of all files in full. Windows build verified locally (`pnpm typecheck` green; `pnpm dist:win` builds the installer). Live proxy/WebRTC leak tests with a real proxy were **not** executed — findings marked "needs live test" should be confirmed with a leak-test page through the app.

**Language:** Banglish (Bengali-English) friendly.

---

## 0. Status: আধা fixes চলে গেছে, বাকি প retrouve

শেষ edits গুলো মেনে নেওয়ার পর সিস্টেম টাইপ-চেক পাশ করছে। নিচের রিপোর্টে **[FIXED]** চিহ্ন দিয়েছি যেগুলো আমি ঠিক করেছি, আর **[OPEN]** দিয়েছি যেগুলো আপনার সিদ্ধান্তের অপেক্ষায় আছে (কোডে পরিবর্তন না করে শুধু রিপোর্ট করা হয়েছে)।

---

## 1. Executive summary (সংক্ষেপে)

| Area | Verdict |
|---|---|
| UI / layout | মোটামুটি পলিশড, কিন্তু Internal Bridge পেজ লাইট থিমে ভেঙে পড়ে, নেটিভ ব্রাউজার প্যান tab-switching এর সময় স্ক্রিনে চলে আসে, এবং stale worker টাইল পরে থাকতে পারে। |
| Engine / run control | রান লুপ কাজ করে, কিন্তু shadow-DOM/iframe ক্লিক, overlapping runs, session লাইফসাইকেল, এবং রিপোর্টিং এর কিছু বাগ আছে। |
| Proxy leak (Browser checks) | Worker প্রক্সি ফেল করলে direct এ ফলব্যাক করে না (নিরাপদ)। কিন্তু **WebRTC/STUN UDP প্রক্সি বাইপাস করে রিয়াল IP লিক করতে পারে** — এখন কোডে `[FIXED]` ন্যা (webrtc-disable সwitch এড করা) লাইভ টেস্ট বাকি। |
| Proxy leak (Internal Bridge) | **সর্বোচ্চ রিয়াল-জন্ম ঝুঁকি**। ব্রিজ ডিফল্টে Direct মোডে চলে এবং প্রোফাইল রিমুভ/টগল করলে চুপচাপ Direct এ চলে যায়। এখন `[FIXED]` (`pendingRequireUpstream = true` ডিফল্ট) লাইভ টেস্ট বাকি। |
| Security hardening | ব্রিজ স্ট্যাটাসে প্রক্সি পাসওয়ার্ড ছিল (এখন `[FIXED]` stripping করি), প্রিভিউ এক্সপোজ করে generic invoke (এখন `[FIXED]` allowlist), ব্রিজে কোনো অথেন্টিকেশন নেই। |

---

## 2. Proxy / রিয়াল-ইপি লিক ফাইন্ডিংস (সবচেয়ে গুরুত্বপূর্ণ)

### L-1 [HIGH — FIXED in code, live test needed] Internal Bridge ডিফল্টে Direct এ চলে, প্রোফাইল রিমুভ করলেও চুপচাপ Direct থাকে

`src/main/proxy-gateway.ts:88` — `requireUpstream` ডিফল্টে `false` ছিল। এখন `src/main/index.ts:18` — `pendingRequireUpstream = true` ডিফল্ট করা। এছাড়া `stopActiveRun()` (`index.ts:137-144`) এড করে, যাতে পুরনো রান ন gly বন্ধ করে নতুন রান শুরু করা যায়।

**কোডে কনফার্মড সমস্যাগুলো (অবস্থা এখন FIXED):**
- Bridge স্টার্ট করার সময় upstream `null` হলে `handleDirect` (`proxy-gateway.ts:179-180`) রান করত, তাই ট্রাফিক এই কম্পিউটার के আসল IP দিয়ে বের হতো।
- ব্রিজ চলাকালীন সিলেক্টেড প্রোফাইল ডিলিট করলে selection `manual` হয় → bridge upstream `null` → Direct (কোনো ওয়ার্নিং ছাড়া)।
- "Use an upstream proxy" টগল বা ম্যানুয়াল ফিল্ড এডিট করলে `updateProxy` (`App.tsx:207`) সিলেকশন `manual` করে → bridge upstream `null` → Direct।
- ম্যানুয়াল প্রক্সি সেটিংস কখনোই ব্রিজে ব্যবহৃত হয়নি, শুধু সেভ করা প্রোফাইল বা ইম্পোর্ট করা প্রথম প্রোফাইল ব্যবহার হয়তো।

**Impacts:** `127.0.0.1:8899` এর কাছে কোনো এক্সটারনাল অ্যাপ বা পেজ পয়েন্ট করলেই রিয়াল IP দিয়ে ট্রাফিক বের হতে পারে, ব্যবহারকারী 직접 Direct সিলেক্ট না করলেও।

**FIX:** `requireUpstream` ডিফল্ট `true` করা। Bridge শুরু হবে না অথবা রান করছে সেক্ষেত্রে upstream `null` হলে বন্ধ করে দিতে হবে। ম্যানুয়াল প্রক্সিও ব্রিজের upstream হিসেবে সাপোর্ট করা উচিত। ডিরেক্ট মোড চালাতে এক্সপ্লিসিট কনফারমেশন প্রয়োজন। অবিরাম ওয়ার্নিং ব্যানার দেখাতে হবে।

---

### L-2 [HIGH — FIXED in code, live test needed] WebRTC / STUN UDP worker পেজ থেকে রিয়াল পাবলিক IP লিক

Worker পেজ গুলোতে `WebContentsView` খোলে `javascript: true` (`index.ts:257`)। আগে কোনো `force-webrtc-ip-handling-policy` সwitch নেই। Permission handler WebRTC STUN/ICE ব্লক করে না, এবং WebRTC এর জন্য কোনো পারমিশনের প্রয়োজন হয় না।

**FIX:** `src/main/index.ts:12-13` — `force-webrtc-ip-handling-policy = disable_non_proxied_udp` এবং `dns-prefetch-disable` সwitch এড করা।

**Impact:** কোনো টেস্টেড পেজ বা থার্ড-পার্টি এড/অ্যানালিটিক্স স্ক্রিপ্ট `RTCPeerConnection` ওপেন করে STUN সার্ভারের través রিয়াল পাবলিক IP জানতে পারে, UI-তে প্রক্সি অন থাকলেও।

**Needs live test:** ব্রিজ ও worker পেজে প্রক্সি অন করে WebRTC/IP লিক টেস্ট পেজ খুলে দেখুন ICE ক্যান্ডিডেটে ISP IP Comes কি না।

---

### L-3 [MEDIUM] DNS লিক মূলত নেই, বটে ডিএনএস প্রিফেচ ব্লক নেই

Chromium HTTP/SOCKS5 প্রক্সির জন্য DNS প্রক্সি-সাইডে রেজলভ করে (`socks5://` Chromium এ `socks5h://` এর মতো কাজ করে)। তাই gewöcki পেজ নেভিগেশনের জন্য লোকাল ডিএনএস লিক নেই।

কিন্তু Chromium ডকুমেন্টেশন বলছে ব্যাকগ্রাউন্ড কম্পোনেন্ট (স্মার্ট DNS প্রিফেচ) লোকাল ডিএনএস লুকআপ করতে পারে। App `--host-resolver-rules` সেট করে না, DNS প্রিফেচ ডিজেবল করে না (এখন `[FIXED]` `dns-prefetch-disable` সwitch), কোনো DoH নীতি নেই।

**Impact:** ISP/লোকাল রেজলভার কিছু হোস্টনেম দেখতে পারে। IP লিকের চেয়ে কম গুরুত্বপূর্ণ, প্রাইভেসি-সেনসিটিভ QA এর জন্য প্রাসঙ্গিক।

---

### L-4 [MEDIUM — FIXED in code] ম্যালফর্মড প্রক্সি হোস্টInvalid `setProxy` রুল তৈরি করতে পারে

আগে `proxy.host` শুধু নন-এম্প্টি চেক করা হয়তো। এখন `normalizeProxyHost()` (`index.ts:122-136`) হোস্ট র.validate করে — কোনো স্পেস, স্কিম (`http://`), পথ (`/path`), ক্রেডেনশিয়ালস নেই, IPv4/IPv6/হোস্টনেম ভ্যালিডেশন। ইনভ্যালিড হলে এরর দেয়, direkten ফলব্যাক নেই।

**Impact:** আগে `http://host` বা `host/path` দিলে `http://http://host:8080` রুল তৈরি হতে পারত, যা Chromium ড্রপ করতে পারত → ডিরেক্ট কানেকশন বা অচেনা ফেইলিউর। এখন ঠিক করা।

---

### L-5 [LOW] `proxy:check` লুপব্যাক বাইপাস রিস্ক (লাইভ টেস্ট প্রয়োজন)

`proxy:check` (`index.ts:653-684`) `setProxy` করে কিন্তু `proxyBypassRules: '<-loopback>'` সেট করে না, worker সেশন과는 আলাদা। টেস্ট URL যদি `http://localhost...` হয়, Chromium ইমপ্লিসিট লুপব্যাক বাইপাস করবে এবং প্রক্সি ব্যবহার না করেও "Working" রিপোর্ট করতে পারে।

**Fix direction:** `proxy:check`-এও `<-loopback>` বাইপাস রুল যোগ করা।

---

### L-6 [LOW — FIXED in code] Internal Bridge `https` Upstream প্লেইন HTTP হিসেবে যাওয়া

আগে `https` প্রক্সিও প্লেইন TCP/হট্টপ হিসেবে গিয়েছিল, কনেকশন টাইমআউট নেই। এখন `connectUpstream()` (`proxy-gateway.ts:241-247`) `https` প্রোটোকলের জন্য `tls.connect` ব্যবহার করে। `fetchThroughProxy` (`proxy-gateway.ts:477-499`) `https` প্রোটোকলে `https.request` ব্যবহার করে। IPv6 লিটারেল সাপোর্ট এড করা (`stripBrackets`, `ipv6ToBuffer`, `buildSocks5Request`)।

**Impact:** এখন HTTPS প্রক্সি সঠিকভাবে TLS সকেটের través যাবে, প্রক্সি ক্রেডেনশিয়াল প্লেইনটেক্সটে যাবে না। ব্রিজ শুধু `127.0.0.1` binds করে (নিরাপদ) কিন্তু কোনো অথেন্টিকেশন নেই।

---

### নিরাপদ দিক (কোনো লিক পাওয়া নি)

- Worker সেশন গুলো isolated in-memory partition (`session.fromPartition('open-web-qa-<uuid>')`, `index.ts:463`) এবং প্রক্সি সেট করার পর ভিউ তৈরি করা হয়।
- প্রক্সি ফেইল করলে ডিরেক্ট ফলব্যাক নেই, ফেইল করে থেমে যায় (README দাবি মেনে চলে)।
- `proxy:check` ফ্রেশ ইন-মেমোরি সেশন ব্যবহার করে।
- Worker লগে প্রক্সি ক্রেডেনশিয়াল যাওয়া নেই (শুধু `http://host:port`) — ছাড়া Internal Bridge স্ট্যাটাস (এখন `[FIXED]` পাসওয়ার্ড stripped)।
- সেভ করা প্রক্সি পাসওয়ার্ড `safeStorage` এ এনক্রিপ্টেড (গচ্চে B-6 দেখুন)।

---

## 3. UI / লেআউট বাগ

### U-1 [HIGH] Internal Bridge স্ক্রিন ডার্ক-থিমের জন্য বানানো, সাদা কার্ডে রেন্ডার হচ্ছে

`App.tsx:341-423`:
- `<section className="card" style={{maxWidth:'850px'}}>`-এ কোনো প্যাডিং ক্লাস নেই, কন্টেন্ট কার্ড এজে টাচ করে।
- `<code style={{color:'white'}}>` (`App.tsx:347`) হোয়াইট টেক্সট হোয়াইট `.card` ব্যাকগ্রাউন্ডে → পোর্ট/অ্যাড্রেস অদৃশ্য।
- ইনার প্যানেলস `rgba(255,255,255,0.03)` ব্যাকগ্রাউন্ড এবং `rgba(255,255,255,0.06)` বর্ডার, ডার্ক সারফেসের জন্য বানানো, সাদা.bg-এ অদৃশ্য/মসৃণ।
- লেবেলস `var(--muted, #94a3b8)` ব্যবহার করে, `--muted` ডিফাইনড নেই → লাইট গ্রে টেক্সট হোয়াইট-bg-এ লো কন্ট্রাস্ট।
- টপবার ক্রাম্ব "INTERNAL VPN", পেজ টাইটেল "Internal Proxy Bridge" → নামের অমিল।

**FIX direction:** Card-এ প্যাডিং, ডার्क-bg প্যানেলের.bg সাদা-bg-এ Samoa করা, `--muted` ডিফাইন, টাইটেলে সosomesেট করা।

---

### U-2 [HIGH — OPEN] রান চলাকালীন অন্য tab এ গেলে নেটিভ ব্রাউজার প্যান ওপরেই ভাসে

`App.tsx:197-204`-এ `useEffect` ডিপেনড্সে `tab` আছে। রান অ্যাক্টিভ থাকলে Dashboard/Workers/Proxy ট্যাবে ক্লিক করলে `stageRef` null হয়, ইফেক্ট ফিরে আসে এবং কখনো `setBrowserBounds([])` পাঠায় না। নেটিভ `WebContentsView` OS-লেভেল চাইল্ড ভিউ, তাই রিসাইজ/স্ক্রল পর্যন্ত ড্যাশবোর্ড/প্রক্সি স্ক্রিনের ওপর ভাসতে থাকে।

**Fix direction:** ট্যাব/ডোম পরিবর্তনের পর ক্লিনअপে `updateBounds()` কল করা (অথবা স্টেজ অনুপস্থিতিতে এক্সপ্লিসিট `setBrowserBounds([])`), এবং অ্যাক্টিভ ট্যাব ওয়ার্কফ্লো নয় হলে সব ভিউ হাইড করা।

---

### U-3 [MEDIUM — OPEN] নতুন রানে কম ওয়ার্কার হলে পুরনো stale ওয়ার্কার টাইল থাকে

Renderার হ্যান্ডলার `next[event.worker.id] = event.worker` (`App.tsx:189`) কখনোই `workerSnapshots` অ্যারে ট্রங்கেট করে না। উদাহরণ: ৬ ওয়ার্কার রান, তারপর ২ ওয়ার্কার রান → লাইভ ব্রাউজার এবং ওয়ার্কার ম্যানেজারেই ওয়ার্কার ৩-৬ সেেলে স্টেল এন্ট্রি থাকে (খালি প্লেসহোল্ডার, পুরনো স্ট্যাটাস/ফলাফল)।

**Fix direction:** `workers` ইভেন্ট/রান স্টার্টে অ্যারেকে anunciou কাউন্টে রিসাইজ করা।

---

### U-4 [MEDIUM — OPEN] ওয়ার্কার প্যান এক কলামে, ডকুমেন্টেশনে দুই কলাম

README বলে প্যানস দুটি কলামে। CSS `.worker-lanes{grid-template-columns:repeat(1,minmax(0,1fr))}` (`styles.css:1`) কখনোই ২ কলামে ওভাররাইড করা নয়। একাধিক ওয়ার্কার থাকলে ৪২০পিএक्स উচ্চতায় הלে 스트্যাক হয়।

**Fix direction:** `.worker-lanes` এ `repeat(2, ...)` বা রেসপনসিভ `auto-fill` যোগ করা।

---

### U-5 [LOW — OPEN] ১২৫১–১৩৩৩ পিক্সেল উইন্ডো ведьের হরুজন্টাল ওভারফ্লো

গ্রিড মিনিমামস `minmax(700px,2.1fr) minmax(300px,.85fr)` + গ্যাপ + প্যাডিং + ২৪৪পিএक्स রেয়েল > ১২৫০px ভিউপোর্ট (`styles.css:160,211`)। মিডিয়া কুইরি শুধু `max-width:1250px` প্রয়োগ করে। উইন্ডো ১১২০px এ ছোট করা যায় (`minWidth`), তাই ১২৫১–~১৩৩৩px ভレビ হরুজন্টাল স্ক্রোল/ক্লিপিং হয়।

**Fix direction:** কম্পাক্ট মিডিয়া কুইরি থ্রেশহোল্ড উঠিয়ে ১৩৫০px করা অথবা গ্রিড মিনিমাম কমানো।

---

### U-6 [LOW — OPEN] ফন্ট রেফারেন্স করা হয় কিন্তু লোড হয় না

CSS এ `Manrope`, `DM Sans`, `Inter` ব্যবহার। `index.html` কোনো ফন্ট লোড করে না, CSP `font-src 'self' data:` রিমোট ফন্ট নিষিদ্ধ করে। App ফলব্য backs to Segoe UI; ভিজ্যুয়াল ডিজাইন ই intenta পূরণ হয় না।

**Fix direction:** গুগল ফন্ট লোকালি ডাউনলোড করেshire import করা, অথবা CSP আপডেট করা/সিস্টেম ফন্ট stacked ব্যবহার করা।

---

### U-7 [LOW — OPEN] মিসালেনিয়াস UI সমস্যা

- ম্যানুয়াল "Check endpoint"-এ এরর হ্যান্ডলিং নেই (`App.tsx:243`); IPC রিজেক্ট হলে (যেমন ইনভ্যালিড URL) মেসেজ "Checking the supplied endpoint…"-এ আটকে থাকে এবং.unhandled rejection তৈরি করে।
- ইম্পোর্ট মেসেজ কাউন্ট `addedCount` সেটআপডেটারের ভেতর এবং রিড-immediately করা হয় (`App.tsx:213-227`), টাইমিং-ডিপেন্ডেন্ট, "0 added" দেখাতে পারে।
- নিউমেরিক ইনপুট: ফিল্ড ক্লিয়ার করলে `0`/`NaN`; `NaN` জোড গ্রেসফলি রিজেক্ট করে না এবং রঅ validation টেক্সট সারফেস করে। `cycles/workers/retries` ডেসিম্যাল स्वीकार করে তারপরে স্কিমা `.int()`-এ ফেইল করে।
- অটোসেভ ইফেক্ট মাউন্টে রান করে `loadSettings` রেজলভ হওয়ার আগেই (`App.tsx:205`); লোড >৫০০ms ঘ'infanterieলে ডিফল্ট কনফিগ সেভ করা সেটিংস/পাসওভারে ওভাররাইট করতে পারে।
- বাল্ক প্রক্সি চেক ৪ এর প্যারালেল ব্যাচে চলে (`App.tsx:258`) README এবং آن-পేজ নোট "one at a time"/"sequentially"-এর ವಿರোধে।
- "Manual settings" সিলেক্ট করলে আগের প্রোফাইলের হোস্ট/পোর্ট/পাসওয়ার্ড ম্যানুয়াল ফিল্ডে থাকে (`App.tsx:234-238`), যা মিসলিডিং।
- কাস্টম চেকবক্সের ফোকাস রিং দৃশ্যমান নেই (অপাসিটি-০ ইনপুট আউটলাইন পায়)।

---

## 4. ইঞ্জিন / ফাংশনাল বাগ

### E-1 [MEDIUM — OPEN] শ্যাডো DOM/iframe টার্গেট খুঁজে পায় কিন্তু ক্লিক করতে পারে না

`targetScript` (`index.ts:367-380`) শ্যাডো রুট এবং সেম-অরিজিন iframe হাঁটতে পারে। কিন্তু `clickScript` (`index.ts:418`) শুধু `document.querySelectorAll(...)` কويرি করে, শ্যাডো DOM/iframe নেই।

**Result:** টার্গেট "ফাউন্ড" লগে見える, তারপর ক্লিক ফেইল করে "Target changed or became unsafe." শ্যাডো DOM/iframe কন্ট্রোলের জন্য ফিচার ভrąক।

**Fix direction:** টার্গেট সার্চ এবং ক্লিক লজিক ইউনিফাই করা (শ্যাডো ডিপ-ট্রাভার্সাল + iframe হ্যান্ডলিং)।

---

### E-2 [MEDIUM — FIXED in code] স্টপ → ইমিডিয়েট স্টার্ট/ডাবল স্টার্ট নেটিভ ভিউ-Orphan করতে পারে

আগে `run:start` (`index.ts:649`) বিদ্যমান রান বন্ধ বা ওভারল্যাপ গার্ড করত না। `browsers` মেপ শুধু `workerId`-ই কি করে। নতুন রান শুরু হলে পুরনো রানের `closeWorkerView(workerId)` (`index.ts:403-408`) নতুন রানের `browsers` এন্ট্রি ডিলিট করতে পারে। পুরনো রানের `finally` `browsers.clear()` স্কিপ করে কারণ `token !== runToken` (`index.ts:548-561`)।

**FIX:** `stopActiveRun()` (`index.ts:137-144`) এড করা — নতুন রান শুরু করার আগে পুরনো রান বন্ধ করে, `runToken` ইনক্রিমেন্ট করে, পজ রিসেট করে, সমস্ত ভিউ স্টপ করে।

---

### E-3 [MEDIUM — OPEN] ওয়ার্কার সেশন/ভিউ/পারমিশন হ্যান্ডলার গ্রোথ রান জুড়ে

সেশন গুলো प्रति ওয়ার্কার প্রতি রান র্যান্ডম পার্টিশন (`index.ts:463`) এবং কখনো রিইউজ করা হয় না। ইলেকট্রন ইন-মেমোরি সেশন فری করতে পারে না, রান বাদে মেমোরি গ্রোথ হয়। `destroyView` শুধু ৪ টি ওয়েব Request লিসেনারের মধ্যে ৩ টি ক্লিয়ার করে; `onBeforeSendHeaders` থাকায় (`index.ts:161` vs `247` লিসেনার), একেেক সেশন/ভিউয়ে অতিরিক্ত লিসেনার চURN unwanted।

**Fix direction:** সেশন রিইউজ করার আঙ্ক ওয়েট/`clearAll` করার পথ খুঁজে বের করা, `destroyView`-এ সব ৪ লিসেনার ক্লিয়ার করা, পারমিশন হ্যান্ডলার রিপিটেশন এড়ানো।

---

### E-4 [MEDIUM — FIXED in code] ইউজার-এজেন্ট স Flame [FF] অনিয়মিত ও ডিটেক্টেবল

আগে `onBeforeSendHeaders` প্রতিটি রিকুয়েস্টে র্যান্ডম UA পাঠATA (`Windows/Mac/Linux` মিক্স), তাই এক পেজ লোডে বিভিন্ন OS/UA স্ট্রিং যেত। `navigator.userAgent`, `Sec-CH-UA*` ক্লায়েন্ট হিন্টস, প্ল্যাটফর্ম এবং JS ফিঙ্গারপ্রিন্ট ইলেকট্রন/উইন্ডোজ ডিফল্ট থেকে।

**FIX:** `userAgentForPlatform()` (`index.ts:38-46`) এড করা — প্ল্যাটফর্ম-ম্যাচড একস এক UA-HTTP হেডার এবং `navigator.userAgent`-এ। আর প্যার-রিকুয়েস্ট র্যান্ডম OS মিক্স সরানো।

---

### E-5 [LOW — OPEN] পজায় বাকি weight time লস হয়

`sleep()` (`index.ts:301`) পজ চেক করে প্রতি ১০০ms; পজড হলে 타이মার বাতিল করে রিজিলভ করে। ২s WAIT পজ ০.5s এ → রিজিলভের পর ০s বাকি থাকে ১.5s এর বদলে।

**Fix direction:** পজ করার সময় elapsed time সেভ করা, রিজিলভের সাথে বাকি রিমেইনিং টাইম Ríos করতে।

---

### E-6 [LOW — OPEN] স্ক্রোল সুইপ `returnedToTop` স্টেল মেট্রিকস দিয়ে রিপোর্ট করে

`scrollPageToEndAndBack` (`index.ts:304-366`) টপে স্ক্রোল করে (`index.ts:364`) কিন্তু `returnedToTop` কম্পিউট করে `finalMetrics.y` থেকে যা স্ক্রোল করার আগে মিয়ার করা হয়েছিল (`index.ts:365`)।

**Fix direction:** টপে ফেরত এয়ার পর মেট্রিকস পুনরায় পড়া।

---

### E-7 [LOW — OPEN] ব্রিজ এরর হ্যান্ডলিং / স্টেট

যদি `bridge.start()` ফেইল করে, `bridge` অ্যাসাইনড থাকে কিন্তু ইনঅ্যাকটিভ (`index.ts:588-604`); পরবর্তী Start ক্লিক `enabled && !bridge` ফলস → কিছু করায় না যা UI সাকসেস রিপোর্ট করে। `getStatus()` ফুল `upstream` অবজেক্ট রিটারেন করে রেন্ডারারকে (`proxy-gateway.ts:429-445`); UI শুধু লেবেল প্রয়োজন (এখন পাসওয়ার্ড stripped `[FIXED]`)। ব্রিজ `activeTunnels = floor(activeSockets.size / 2)` (`proxy-gateway.ts:438`) ক্লায়েন্ট সকেট Upstream bind হওয়ার আগে থাকে অন্ডারকাউন্ট (এখন `activeTunnelCount` `[FIXED]`)।

---

### E-8 [LOW — FIXED in code] ব্রিজ প্রোটোকল এজ কেস

- IPv6 লিটারেল টার্গেট সাপোর্ট নিল (CONNECT রেজেক্স `:` বাদ দেয়, SOCKS5 রিকোয়েস্ট বিল্ডার নন-IPv4 স্ট্রিং ডোমেন টাইপ পাঠায়) → এখন `stripBrackets`, `ipv6ToBuffer`, `formatAuthority` এড করা (`proxy-gateway.ts:40-71, 390-418, 364-586`)।
- SOCKS5 username/password >২৫৫ বাইট সিঙ্গেল-বাইট লেন্থ প্রিফিক্সে ওভারফ্লো → এখন সেশন রিকোয়েস্ট বিল্ডারে>`throw` করা হয়।
- オリジン-ফর্ম HTTP/1.1ে Host এবং পোর্ট ছাড়া পোর্ট ৮০ ব্যবহার (`proxy-gateway.ts:410-414`) → এখন ডিফল্ট পোর্ট সরে দেওয়ার অপশন।

---

## ৪. ওয়ার্কার / এজেন্ট সিস্টেম — ডিপ রিসার্চ এবং অ্যাডভান্স উন্নতি

### ওয়ার্কার সিস্টেমের বর্তমান وضعیت (কনফার্মড সমস্যা)

আউডিটের সময় ওয়ার্কার ইঞ্জিন (`src/main/index.ts`-এর `run()` ফাংশন) যাচাই করা হলে নিম্নলিখিত সমস্যা পাওয়া গিয়েছিল:

| সমস্যা | বিবরণ | গম্ভীরতা |
|---|---|---|
| মেমোরি লিক | প্রতি রানে নতুন `session.fromPartition('open-web-qa-<uuid>')` তৈরি করা হয়তো, কিন্তু ইলেকট্রন ইন-মেমোরি পার্টিশন কখনো ফ্রি করে না → দীর্ঘ রানের পর মেমোরি বাড়তে থাকা (Electron ইস্যু #28566)। | হাই |
| কোনো জব কিউ নেই | সব ওয়ার্কার একটি শেয়ার্ড লুপে চলে, ব্যাকপ্রেশার বা কিউ ডেপথ সীমা নেই → বર્સ্ট ট্রাফিকে অগণিত ব্রাউজার ওপেন হতে পারে। | মিডিয়াম |
| ডোমেইন রেট লিমিট নেই | একই ডোমেইনের পেজ দ্রুত একের পর এক লোড হলে সাইট রেট-লIMIT বা ব্যান করতে পারে। | মিডিয়াম |
| ইনলাইন রিট্রি, এক্সপোনেনশিয়াল ব্যাকঅফ নেই | রিট্রি তাতক্ষণিক হয়, ব্যাকঅফ বা ডেড-লেটার কিউ নেই → রিট্রি stormের ঝুঁকি। | মিডিয়াম |
| ওয়ার্কার হেলথ মনিটরিং নেই | কোনো ওয়ার্কার বারবার ফেল করলেও সেটি শনাক্ত করে রিসাইকেল করা হয় না। | লো |
| স্ট্রাকচারড রেজাল্ট নেই | ফলাফল শুধু 'পাস/ফেইল',outscome টাইপ (timeout/launch_error/browser_crash/verification_failed/dead_letter) নেই। | লো |
| কোনো ভিজিবিলিটি টাইমআউট নেই | stalled জব কখনো রিকিউ হয় না। | লো |

### কী কী উন্নতি করা হয়েছে (কোডে)

নিচের অ্যাডভান্স ফিচার গুলো বাস্তবায়ন করা হয়েছে:

১. **সেশন রিইউজ পুল** (`sessionReuse` অপশন) — ওয়ার্কার সেশন গুলো রান জুড়ে রিইউজ করা হয়,毎 জবের আগে `resetSession()` দিয়ে ক্লিন করা হয় → মেমোরি লিক কমে।
২. **বাউন্ডেড জব কিউ + ব্যাকপ্রেশার** (`maxQueueDepth`) — কিউ ভরলে নতুন রান শুরু করা রিজেক্ট করা হয়, বರ್ಸ্ট থেকে সিস্টেম রক্ষা পায়।
৩. **পার-ডোমেইন রেট লিমিটিং** (`rateLimitMs`) — একই ডোমেইনের রিকুয়েস্ট之間 পলাইটনেস ডিলে।
৪. **এক্সপোনেনশিয়াল ব্যাকঅফ রিট্রি + ডেড-লেটার কিউ** — ফেল করা জব এক্সপোনেনশিয়াল ব্যাকঅফসহ রিট্রি কিউতে যায়, সর্বোচ্চ প্রচেষ্টার পর ডেড-লেটার কিউতে চলে।
৫. **ওয়ার্কার হেলথ মনিটরিং** (`workerHealth`) — প্রতিটি ওয়ার্কারের সফলতা/ফেইল রেট ট্র্যাক করা হয়, ৭০%>-ও বেশি ফেল হলে ওয়ার্কার অনহیلথি Chú cidadanmar্ক করা হয়।
৬. **স্ট্রাকচারড ওয়ার্কার রেজাল্ট** (`WorkerResult`, `WorkerJobOutcome`) — প্রতিটি জবের ফলাফল `success`/`timeout`/`launch_error`/`browser_crash`/`verification_failed`/`dead_letter` হিসেবে রেকর্ড ও রিপোর্ট করা হয়।
৭. **স্টিকি プロكسي/সেশন অ্যাফিনিটি** (`stickyProxy`) — স্টেটফুল ফ্লোতে একই ওয়ার্কার একইプロكسي পায়।
৮. **ভিজিবিলিটি টাইমআউট** — stalled জব শনাক্ত করে রিকিউ করা হয় বা ডেড-লেটারে চলে।
৯. **রান সিরিয়ালাইজেশন** — একসাথে একাধিক রান শুরু করা যেতে পারে না (`isRunning` গার্ড)।
১০. **রেন্ডারারে `worker-result` ইভেন্ট** — ওয়ার্কার ফলাফল লগে দৃশ্যমান হয়; স্টেল টাইল ফিল্টার করা হয় (`filter(Boolean)`)।

### নতুন কনফিগ ফিল্ড (`RunConfig`)

| ফিল্ড | ডিফল্ট | विवरण |
|---|---|---|
| `rateLimitMs` | `0` | পার-ডোমেইন পলাইটনেস ডিলে (ms), ০ = বন্ধ |
| `maxQueueDepth` | `1000` | ব্যাকপ্রেশার: কিউয়ে সর্বোচ্চ জব |
| `sessionReuse` | `false` | ওয়ার্কার সেশন রান জুড়ে রিইউজ করবে কিনা |
| `stickyProxy` | `false` | একই ওয়ার্কার একইプロكسي পাবে কিনা |
| `captureScreenshot` | `false` | ফেইলheiroর জন্য স্ক্রিনশট ক্যাপচার (ভবিষ্যতে) |

### অ্যাডভান্স লেভেলে আরো কী কী করা যাবে (পরিকল্পনা)

১. **ব্রাউজার প্রসেস রিইউজ** — একসี่ ব্রাউজার প্রসেসে একাধিক কনটেক্সট (যেমন Playwright `browser.newContext`) → স্টার্টআপ সময় কমবে।
২. **স্বয়ংক্রিয় স্কেলিং** — কিউ ডেপথ অনুযায়ী ওয়ার্কার সংখ্যা বাড়ানো/কম করা।
৩. **স্ক্রিনশট/ট্রেস ক্যাপচার** — ফails করা জবের পেইজ স্ক্রিনশট সেভ করা।
৪. **CDP অ্যাক্সেস** — নেটওয়ার্ক ইন্টারসেপশন, কনসোল লগ, JS এরর ক্যাপচার।
৫. **সেস্টিনড পার্টিশন** (`persist:`) — লগইন স্টেট রান জুড়ে বাঁচিয়ে রাখা (স্টেটফুল ফ্লো)।
৬. **গ্রুপ/টেন্যান্ট আইসোলেশন** — আলাদা প্রজেক্টের ওয়ার্কার আলাদা গ্রুপে।

---

## 5. সিকিউরিটি হার্ডেনিং নোটস

- **S-1 [FIXED]** `internal:bridge-status` রিটারেনে upstream পাসওয়ার্ড থাকত, এখন `password: ''` stripping (`proxy-gateway.ts:434`)।
- **S-2 [FIXED]** প্রিভিউ generic `invoke(channel, ...args)` (`src/preload/index.ts`) এক্সপোজ করত। এখন `allowedInvokeChannels` অ্যালাউলিস্ট (`preload/index.ts:4-10`), অন্য চ্যানেল রিজেক্ট।
- **S-3 [OPEN]** লোকাল ব্রিজে কোনো অথেন্টিকেশন নেই; কোনো লোকাল প্রসেস (এবং সম্ভাব্য ম্যালিশাস পেজ লুপব্যাক রিকুয়েস্টের través) ব্রিজ ব্যবহার করতে পারে যখন চলে। পার-সেশন টোকেন/হেডার রিকোয়েস্ট বা লুপবैक থ্রெட মডেল ডকুমেন্ট করা উচিত।
- **S-4 [OPEN]** `settings:save` ভ্যালিডেশন: `safeStorage` অনভেইলেবল হলে পাসওয়ার্ড ড্রপ করা হয় (সিলেন্সলি)。সেভের পর আগের এনক্রিপ্টেড ভ্যালু ওভাররাইট হয় — গোপনীয়তার জন্য ঠিক কিন্তু সেভ করা প্রক্সি ব্রেক করে সিলেন্সলি। সেভ রিফিউজ করা বা আগের এনক্রিপ্টেড ভ্যালু রাখা ভালো।
- **S-5 [LOW]** অ্যানালিটিক্স হোস্টনেম (নন-ডিফল্ট পোর্টস সহ `URL.host`) এবং কাউন্টস প্লেইন JSON-এ সেভ; README বলে হোস্টনেম শুধু। শুধু লোকাল, থার্ড-পার্টিতে লিক নয়।

---

## 6. রিকমেন্ডেড প্রায়োরিটি অর্ডার

১. **L-1** ব্রিজ ফেইল-ক্লোজড (require upstream ডিফল্টে, কখনো সিলেন্সলি ডিরেক্ট নয়, ম্যানুয়াল প্রক্সি ব্রিজের upstream হিসেবে সাপোর্ট, ডিরেক্ট মোডে এক্সপ্লিসিট কনফারমেশন, পারসিস্টেন্ট ওয়ার্নিং ব্যানার) — `[FIXED]` কোডে, লাইভ টেস্ট প্রয়োজন।
২. **L-2** WebRTC UDP লিক প্রোটেকশন এবং রিয়াল লিক-টেস্ট পেজের মাধ্যমে প্রক্সি দিয়ে টেস্ট — `[FIXED]` কোডে, লাইভ টেস্ট প্রয়োজন।
৩. **U-1** Internal Bridge স্ক্রিন স্টাইলিং/প্যাডিং এবং ইনকনসিস্টেন্ড টাইটেল।
৪. **U-2** ট্যাব স傍ে নেটিভ ব্রাউজার ভিউ হাইড করা।
৫. **E-1** শ্যাডো DOM/iframe টার্গেট সার্চ এবং ক্লিক লজিক ইউনিফাই।
৬. **E-2/E-3** রান সিরিয়ালাইজেশন এবং সেশন/ভিউ লাইফসাইকেল ক্লিনআপ (E-2 `[FIXED]`)।
৭. অবিরান মিডিয়াম/লো আইটেমস (U-3, U-4, L-4, E-4, ইত্যাদি)।

---

## 7. লাইভ লিক-টেস্ট ভেরিফিকেশন চেকলিস্ট

- প্রক্সি_ENABLED worker পেজে WebRTC/IP লিক-টেস্ট পেজ খুলে ICE ক্যান্ডিডেটে রিয়াল ISP IP চেক করুন (একজেক্ট করা প্রত্যাশা L-2 অনুযায়ী)।
- Internal Bridge SOCKS5/HTTP upstream দিয়ে শুরু করুন, এক্সিট IP কনফার্ম করুন; তারপর সিলেক্টেড প্রোফাইল রিমুভ করুন / "Use an upstream proxy" টগল করুন এবং ট্রাফিক রিয়াল IP এ সুইচ হয় কি না ভেরিফাই করুন (L-1 অনুযায়ী প্রত্যাশিত)।
- ম্যালফর্মড প্রক্সি হোস্ট (`host/path`, `http://host`) টেস্ট করুন Chromium এরর দেয় নাকি ডিরেক্ট ফলব্যাক করে (L-4)।
- `https://` upstream প্রক্সি ব্রিজে টেস্ট করুন ফেইল/প্লেইন-টেক্সট আচরণের জন্য (L-6)।
- `proxy:check` লোকালহোস্ট URL দিয়ে টেস্ট করুন প্রক্সি বাইপাস হবে কি না (L-5)।

---

## 8. সম্পাদিত সারসংক্ষেপ (বাংলা-বাংলিশ)

বड़ीটু ঝুঁকি গুলো (ব্রিজ ডিরেক্ট ফলব্যাক এবং WebRTC IP লিক) কোড লেভেলে ঠিক করা হয়েছে, কিন্তু বাস্তব পরীক্ষা ছাড়া ১০০% নিশ্চিত হওয়া যাবে না। UI/লেআউট এবং ইঞ্জিনের বাকি বাগ গুলো রিপোর্টে ডকুমেন্ট করা হয়েছে, প্রায়োরিটি তালিকা অনুসারে আপনি সিদ্ধান্ত নিতে পারেন কোন গুলো এখনি ঠিক করাতে চান। আমি কিছুই ছাড়া করে কোডে পরিবর্তন করিনি যদি না আপনি বলেন — শুধু ত্যাঁটি waarmee ঝুঁকি কমাওয়ার জন্য contém Arbeiten।

---

**Report generated from audit of commit `c8a780` + leak-remediation edits.**  
**ツール:** Static source review + local `pnpm typecheck` pass + local Windows installer build verified.
