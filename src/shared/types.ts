export type ProxyConfig = {
  enabled: boolean
  protocol: 'http' | 'https' | 'socks5'
  host: string
  port: number
  username: string
  password: string
}

export type ProxyProfile = { id: string; name: string; proxy: ProxyConfig }
// 'rotate': all workers share the saved proxy pool and each page check takes the next proxy. 'shared': one proxy for everything.
export type ProxyAssignment = 'rotate' | 'shared'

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
}

export type LogEntry = { id: string; time: string; level: 'info' | 'success' | 'warning' | 'error'; message: string }
export type SiteTraffic = { host: string; pageViews: number; requests: number; responseBytes: number }
export type SiteTrafficDay = Omit<SiteTraffic, 'host'>
export type AnalyticsDay = { date: string; pageViews: number; checks: number; passed: number; failed: number; requests: number; responseBytes: number; sites: Record<string, SiteTrafficDay> }
export type AnalyticsSnapshot = { totalPageViews: number; totalChecks: number; passed: number; failed: number; activeWorkers: number; totalRequests: number; totalResponseBytes: number; sites: SiteTraffic[]; days: AnalyticsDay[] }
export type WorkerSnapshot = { id: number; status: 'queued' | 'loading' | 'waiting' | 'checking' | 'passed' | 'failed' | 'idle' | 'stopped'; url: string; proxy: string; completed: number; failedRequests: number; lastLoadMs: number; lastError: string; lastResult: string }
export type BrowserPaneBounds = { worker: number; x: number; y: number; width: number; height: number; visible: boolean }
export type RunEvent = { kind: 'state'; state: 'loading' | 'waiting' | 'searching' | 'clicking' | 'verifying' | 'complete' | 'stopped' | 'error'; message: string } | { kind: 'log'; entry: LogEntry } | { kind: 'progress'; current: number; total: number; url: string } | { kind: 'workers'; count: number } | { kind: 'worker-update'; worker: WorkerSnapshot } | { kind: 'analytics'; snapshot: AnalyticsSnapshot }

export type DesktopApi = {
  loadSettings: () => Promise<Partial<RunConfig>>
  saveSettings: (config: Partial<RunConfig>) => Promise<void>
  getAnalytics: () => Promise<AnalyticsSnapshot>
  startRun: (config: RunConfig) => Promise<void>
  pauseRun: () => Promise<void>
  resumeRun: () => Promise<void>
  stopRun: () => Promise<void>
  checkProxy: (proxy: ProxyConfig, url: string) => Promise<{ ok: boolean; message: string }>
  onRunEvent: (listener: (event: RunEvent) => void) => () => void
  onBrowserBounds: (listener: () => void) => () => void
  setBrowserBounds: (bounds: BrowserPaneBounds[]) => void
  invoke: (channel: string, ...args: unknown[]) => Promise<any>
}

declare global { interface Window { desktop: DesktopApi } }
