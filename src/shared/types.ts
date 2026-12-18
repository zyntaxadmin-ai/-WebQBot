export type ProxyConfig = {
  enabled: boolean
  protocol: 'http' | 'https' | 'socks5' | 'wireguard'
  host: string
  port: number
  username: string
  password: string
}

export type ProxyProfile = { id: string; name: string; proxy: ProxyConfig }
// 'rotate': all workers share the saved proxy pool and each page check takes the next proxy. 'shared': one proxy for everything.
export type ProxyAssignment = 'rotate' | 'shared'

// Free multi-exit bridge: each exit node is a public proxy the bridge can route through.
// No paid servers needed; user adds free public proxies and picks a country/city to exit from.
// Integrates with YOUR VPN source: VPN Gate, VPNBook, Cloudflare WARP, and user configs.
export type ExitNode = {
  id: string
  name: string
  country: string
  city: string
  host: string
  port: number
  protocol: 'http' | 'https' | 'socks5' | 'wireguard'
  // VPN source origin
  source: 'vpngate' | 'vpnbook' | 'warp' | 'manual'
  // Server metadata (from VPN source)
  config?: string      // OpenVPN config or WireGuard config text
  configType?: 'openvpn' | 'wireguard'
  // Performance stats
  latencyMs?: number
  lastChecked?: number
  ip?: string         // detected exit IP when tested
  isHealthy: boolean
  // Signal/quality indicators
  signalBars?: number   // 0-5 strength indicator
  speedBps?: number     // measured speed in bits per second
  pingMs?: number       // measured ping to the server
  // User preferences
  isFavorite?: boolean
  // Associated credentials (encrypted)
  username?: string
  password?: string
}

// Advanced worker / job types
export type WorkerJobOutcome = 'success' | 'timeout' | 'launch_error' | 'browser_crash' | 'verification_failed' | 'stopped' | 'dead_letter'

export type WorkerJob = {
  id: string
  url: string
  domain: string
  cycle: number
  attempt: number
  maxAttempts: number
  priority: number
  createdAt: number
  deadlineAt?: number
  stickySession?: boolean
}

export type WorkerResult = {
  jobId: string
  workerId: number
  outcome: WorkerJobOutcome
  durationMs: number
  proxyUsed?: string
  url: string
  error?: string
  completedAt: number
}

export type WorkerHealth = {
  workerId: number
  jobsProcessed: number
  jobsFailed: number
  lastError?: string
  avgDurationMs: number
  isHealthy: boolean
  lastHeartbeat: number
}

export type RunConfig = {
  url: string
  urls: string[]
  targetText: string
  selector: string
  waitSeconds: number
  cycles: number
  retries: number
  workers: number
  expectedText: string
  expectedUrl: string
  scrollQa: boolean
  fullPageScroll: boolean
  proxyAssignment: ProxyAssignment
  proxy: ProxyConfig
  proxyProfiles: ProxyProfile[]
  selectedProxyProfileId: string
  // Advanced worker controls
  rateLimitMs: number          // per-domain politeness delay (ms); 0 = disabled
  maxQueueDepth: number        // backpressure: max queued jobs before rejecting new runs
  sessionReuse: boolean        // reuse worker sessions across runs (reduces memory churn)
  stickyProxy: boolean         // assign one proxy per worker for stateful flows
  captureScreenshot: boolean   // capture screenshot on failure
  // Random exploration controls
  exploreMode: boolean         // enable random scroll/click exploration
  exploreSeconds: number       // how many seconds to explore
  scrollChance: number         // percent chance to scroll each cycle
  clickChance: number          // percent chance to click random element each cycle
  // VPN / exit node controls
  vpnExitNodeId: string | null // selected exit node id for the Internal Bridge
}

export type LogEntry = { id: string; time: string; level: 'info' | 'success' | 'warning' | 'error'; message: string }
export type SiteTraffic = { host: string; pageViews: number; requests: number; responseBytes: number }
export type SiteTrafficDay = Omit<SiteTraffic, 'host'>
export type AnalyticsDay = { date: string; pageViews: number; checks: number; passed: number; failed: number; requests: number; responseBytes: number; sites: Record<string, SiteTrafficDay> }
export type AnalyticsSnapshot = { totalPageViews: number; totalChecks: number; passed: number; failed: number; activeWorkers: number; totalRequests: number; totalResponseBytes: number; sites: SiteTraffic[]; days: AnalyticsDay[] }
export type WorkerSnapshot = { id: number; status: 'queued' | 'loading' | 'waiting' | 'checking' | 'passed' | 'failed' | 'idle' | 'stopped'; url: string; proxy: string; completed: number; failedRequests: number; lastLoadMs: number; lastError: string; lastResult: string }
export type BrowserPaneBounds = { worker: number; x: number; y: number; width: number; height: number; visible: boolean }
export type RunEvent = { kind: 'state'; state: 'loading' | 'waiting' | 'searching' | 'clicking' | 'verifying' | 'complete' | 'stopped' | 'error'; message: string } | { kind: 'log'; entry: LogEntry } | { kind: 'progress'; current: number; total: number; url: string } | { kind: 'workers'; count: number; total?: number } | { kind: 'worker-update'; worker: WorkerSnapshot } | { kind: 'worker-result'; workerId: number; jobId: string; outcome: WorkerJobOutcome; durationMs: number; proxyUsed?: string; url: string; error?: string; completedAt: number } | { kind: 'analytics'; snapshot: AnalyticsSnapshot }

export type DesktopApi = {
  loadSettings: () => Promise<Partial<RunConfig>>
  saveSettings: (config: Partial<RunConfig>) => Promise<void>
  getAnalytics: () => Promise<AnalyticsSnapshot>
  startRun: (config: RunConfig) => Promise<{ success?: boolean; error?: string } | void>
  pauseRun: () => Promise<void>
  resumeRun: () => Promise<void>
  stopRun: () => Promise<void>
  checkProxy: (proxy: ProxyConfig, url: string) => Promise<{ ok: boolean; message: string }>
  // VPN / exit node bridge
  vpnAddExitNode: (node: ExitNode) => Promise<{ success: boolean; error?: string }>
  vpnRemoveExitNode: (id: string) => Promise<{ success: boolean; error?: string }>
  vpnListExitNodes: () => Promise<{ success: boolean; nodes: ExitNode[]; error?: string }>
  vpnSelectExitNode: (id: string | null) => Promise<{ success: boolean; error?: string }>
  vpnTestExitNode: (id: string) => Promise<{ ok: boolean; latencyMs: number | null; ip: string | null; message?: string }>
  onRunEvent: (listener: (event: RunEvent) => void) => () => void
  onBrowserBounds: (listener: () => void) => () => void
  setBrowserBounds: (bounds: BrowserPaneBounds[]) => void
  invoke: (channel: string, ...args: unknown[]) => Promise<any>
}

declare global { interface Window { desktop: DesktopApi } }
