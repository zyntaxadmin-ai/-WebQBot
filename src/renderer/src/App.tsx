import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowUpRight, BarChart3, Check, ChevronDown, CircleHelp, Clock3, Cpu, Download, Globe2, HardDrive, Info, Layers3, LockKeyhole, Network, Pause, Play, Plus, RefreshCw, Search, Settings2, ShieldCheck, Square, Trash2, Upload, Users, X } from 'lucide-react'
import type { ChangeEvent } from 'react'
import type { AnalyticsSnapshot, ExitNode, LogEntry, ProxyProfile, RunConfig, WorkerSnapshot } from '../../shared/types'

const defaults: RunConfig = { url: 'https://example.com', urls: [], targetText: 'Download', selector: '', waitSeconds: 2, cycles: 1, retries: 0, workers: 1, expectedText: '', expectedUrl: '', scrollQa: true, fullPageScroll: true, proxyAssignment: 'rotate', proxy: { enabled: false, protocol: 'http', host: '', port: 8080, username: '', password: '' }, proxyProfiles: [], selectedProxyProfileId: 'manual', rateLimitMs: 0, maxQueueDepth: 1000, sessionReuse: false, stickyProxy: false, captureScreenshot: false, exploreMode: false, exploreSeconds: 10, scrollChance: 70, clickChance: 70, vpnExitNodeId: null }
const initialLogs: LogEntry[] = [{ id: 'a', time: new Date().toLocaleTimeString(), level: 'info', message: 'Workspace ready. Configure a page to begin.' }]
type Tab = 'dashboard' | 'workflow' | 'advanced' | 'proxy' | 'proxies' | 'internal-proxy' | 'workers' | 'settings' | 'about'
type DashboardRange = '7d' | '30d'
type ProxyCheckStatus = { state: 'unchecked' | 'checking' | 'working' | 'failed'; message: string; checkedAt?: string }
const emptyAnalytics: AnalyticsSnapshot = { totalPageViews: 0, totalChecks: 0, passed: 0, failed: 0, activeWorkers: 0, totalRequests: 0, totalResponseBytes: 0, sites: [], days: [] }
function BrandMark() {
  return <svg className="brand-symbol" viewBox="0 0 40 40" role="img" aria-label="Open Web QA mark"><path d="M20 4.5a15.5 15.5 0 1 0 15.5 15.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"/><path d="M10.5 25V14.8h4.4l5.1 7.1 5.1-7.1h4.4V25" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><circle cx="34" cy="7" r="3.4" fill="currentColor"/></svg>
}
function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}

function Dashboard({ analytics, activeWorkers }: { analytics: AnalyticsSnapshot; activeWorkers: number }) {
  const [range, setRange] = useState<DashboardRange>('7d')
  const today = analytics.days.at(-1) ?? { date: '', pageViews: 0, checks: 0, passed: 0, failed: 0, requests: 0, responseBytes: 0, sites: {} }
  const last7 = analytics.days.slice(-7)
  const last30 = analytics.days
  const sumViews = (days: AnalyticsSnapshot['days']) => days.reduce((sum, day) => sum + day.pageViews, 0)
  const visibleDays = range === '7d' ? last7 : last30
  const maxViews = Math.max(1, ...visibleDays.map(day => day.pageViews))
  const rate = analytics.totalChecks ? Math.round(analytics.passed * 100 / analytics.totalChecks) : 0
  const sum = (days: AnalyticsSnapshot['days'], key: 'requests' | 'responseBytes') => days.reduce((total, day) => total + day[key], 0)
  const statCards = [
    { label: 'App visits', value: analytics.totalPageViews.toLocaleString(), note: 'All time · successfully loaded pages' },
    { label: 'Today', value: today.pageViews.toLocaleString(), note: 'App visits today' },
    { label: 'Last 7 days', value: sumViews(last7).toLocaleString(), note: 'App visits · rolling week' },
    { label: 'Last 30 days', value: sumViews(last30).toLocaleString(), note: 'App visits · rolling month' },
    { label: 'Network requests', value: analytics.totalRequests.toLocaleString(), note: `Today ${today.requests.toLocaleString()} · 7 days ${sum(last7, 'requests').toLocaleString()}` },
    { label: 'Approx. received data', value: formatBytes(analytics.totalResponseBytes), note: `Today ${formatBytes(today.responseBytes)} · 7 days ${formatBytes(sum(last7, 'responseBytes'))}` }
  ]
  const dateLabel = (date: string) => {
    const parsed = new Date(`${date}T12:00:00`)
    return range === '7d' ? parsed.toLocaleDateString(undefined, { weekday: 'short' }) : String(parsed.getDate())
  }
  return <>
    <section className="dashboard-intro"><div><p className="eyebrow">LOCAL ACTIVITY</p><h2>Usage dashboard</h2><p className="muted">App-generated page visits and web requests, stored on this computer.</p></div><span className="secure-note"><HardDrive size={15}/> Local analytics</span></section>
    <section className="dashboard-stats">{statCards.map(card => <article className="card stat-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.note}</small></article>)}</section>
    <section className="card dashboard-chart"><div className="dashboard-card-head"><div><h3>Daily page views</h3><p>One app visit is a successfully loaded page in a worker</p></div><div className="range-switch"><button className={range === '7d' ? 'selected' : ''} onClick={() => setRange('7d')}>7 days</button><button className={range === '30d' ? 'selected' : ''} onClick={() => setRange('30d')}>30 days</button></div></div><div className={`bar-chart ${range === '30d' ? 'month' : ''}`}>{visibleDays.map(day => <div className="bar-column" key={day.date} title={`${day.date}: ${day.pageViews} page views`}><strong>{day.pageViews || ''}</strong><div className="bar-track"><i style={{ height: `${day.pageViews ? Math.max(6, day.pageViews / maxViews * 100) : 2}%` }}/></div><small>{dateLabel(day.date)}</small></div>)}</div>{analytics.totalPageViews === 0 && <p className="chart-empty">Page view activity will appear here after a worker opens a page.</p>}</section>
    <section className="card traffic-card"><div className="dashboard-card-head"><div><h3>Website traffic from this app</h3><p>Host names only; includes page visits and their HTTP resources</p></div><span className="traffic-total">{analytics.sites.length.toLocaleString()} hosts</span></div>{analytics.sites.length ? <div className="traffic-table-wrap"><table className="traffic-table"><thead><tr><th>Website / host</th><th>App visits</th><th>Requests</th><th>Approx. received</th></tr></thead><tbody>{analytics.sites.map(site => <tr key={site.host}><td>{site.host}</td><td>{site.pageViews.toLocaleString()}</td><td>{site.requests.toLocaleString()}</td><td>{formatBytes(site.responseBytes)}</td></tr>)}</tbody></table></div> : <p className="traffic-empty">No website traffic recorded yet. Start a browser check to see app visits here.</p>}<p className="traffic-disclaimer">This counts traffic generated by Open Web QA, not all visitors or unique people on the website. Received data is an estimate based on HTTP Content-Length when reported; cache, compression, streaming, and missing headers can affect it. Metrics start with this version and do not include past runs.</p></section>
    <section className="dashboard-detail-grid"><article className="card detail-card"><div className="dashboard-card-head"><div><h3>Checks overview</h3><p>All recorded runs</p></div><span className="detail-icon"><Check size={16}/></span></div><div className="outcome-row"><span>Passed</span><b>{analytics.passed.toLocaleString()}</b></div><div className="outcome-row"><span>Needs attention</span><b>{analytics.failed.toLocaleString()}</b></div><div className="rate-track"><i style={{ width: `${rate}%` }}/></div><small className="rate-note">{rate}% passed from {analytics.totalChecks.toLocaleString()} completed checks</small></article><article className="card detail-card worker-summary"><div className="dashboard-card-head"><div><h3>Workers right now</h3><p>Live concurrency in the current run</p></div><span className="worker-live-dot"/></div><strong>{activeWorkers.toLocaleString()}</strong><small>{activeWorkers === 1 ? 'worker is' : 'workers are'} processing checks{activeWorkers === 0 ? ' — start a run to see live activity' : ''}.</small></article></section>
  </>
}

function ProxyManager({ profiles, selectedProfileId, statuses, checkingAll, onImport, onCheck, onCheckSelected, onSetSelected, onRemove }: {
  profiles: ProxyProfile[]; selectedProfileId: string; statuses: Record<string, ProxyCheckStatus>; checkingAll: boolean
  onImport: () => void; onCheck: (profile: ProxyProfile) => void; onCheckSelected: (ids: string[]) => void
  onSetSelected: (id: string) => void; onRemove: (id: string) => void
}) {
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const allSelected = profiles.length > 0 && profiles.every(profile => checkedIds.includes(profile.id))
  const toggleAll = () => setCheckedIds(allSelected ? [] : profiles.map(profile => profile.id))
  const toggle = (id: string) => setCheckedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  const statusIcon = (status: ProxyCheckStatus) => status.state === 'working' ? <Check size={13}/> : status.state === 'failed' ? <X size={13}/> : status.state === 'checking' ? <RefreshCw size={13}/> : <Activity size={13}/>
  return <>
    <section className="dashboard-intro"><div><p className="eyebrow">CONNECTIONS</p><h2>Proxy manager</h2><p className="muted">Saved upstream endpoints, selection, and endpoint checks.</p></div><span className="secure-note"><ShieldCheck size={15}/> Credentials stored locally</span></section>
    <section className="card proxy-manager-card">
      <div className="proxy-manager-toolbar"><div><h3>Saved proxy endpoints</h3><p>{profiles.length} saved · passwords are encrypted in local settings</p></div><div className="proxy-manager-actions"><button className="secondary-button" onClick={onImport}><Upload size={14}/> Import list</button><button className="primary-button" disabled={!checkedIds.length || checkingAll} onClick={() => onCheckSelected(checkedIds)}><Activity size={14}/> Check selected ({checkedIds.length})</button><button className="secondary-button" disabled={!profiles.length || checkingAll} onClick={() => onCheckSelected(profiles.map(profile => profile.id))}><RefreshCw size={14}/> {checkingAll ? 'Checking…' : 'Check all'}</button></div></div>
      {profiles.length ? <div className="proxy-table-wrap"><table className="proxy-table"><thead><tr><th><input aria-label="Select all proxies" type="checkbox" checked={allSelected} onChange={toggleAll}/></th><th>Endpoint</th><th>Login</th><th>Last check</th><th>Run profile</th><th>Actions</th></tr></thead><tbody>{profiles.map(profile => {
        const status = statuses[profile.id] ?? { state: 'unchecked' as const, message: 'Not checked this session' }
        return <tr key={profile.id}><td><input aria-label={`Select ${profile.name}`} type="checkbox" checked={checkedIds.includes(profile.id)} onChange={() => toggle(profile.id)}/></td><td><b>{profile.proxy.host}:{profile.proxy.port}</b><small>{profile.proxy.protocol.toUpperCase()}</small></td><td>{profile.proxy.username || 'No authentication'}<small>Password hidden</small></td><td><span className={`proxy-status ${status.state}`}>{statusIcon(status)}{status.state === 'unchecked' ? 'Not checked' : status.state === 'checking' ? 'Checking' : status.state === 'working' ? 'Working' : 'Failed'}</span><small title={status.message}>{status.checkedAt ? `${status.checkedAt} · ` : ''}{status.message}</small></td><td>{selectedProfileId === profile.id ? <span className="selected-proxy-tag">Selected</span> : <button className="text-button" onClick={() => onSetSelected(profile.id)}>Select</button>}</td><td><div className="proxy-row-actions"><button className="secondary-button" disabled={checkingAll || status.state === 'checking'} onClick={() => onCheck(profile)}><Activity size={13}/> Check</button><button className="icon-button" title={`Remove ${profile.name}`} onClick={() => onRemove(profile.id)}><Trash2 size={14}/></button></div></td></tr>
      })}</tbody></table></div> : <div className="proxy-manager-empty"><Network size={23}/><b>No saved proxies yet</b><span>Import a provider list to manage and check endpoints here.</span><button className="secondary-button" onClick={onImport}><Upload size={14}/> Import proxy list</button></div>}
      <p className="proxy-manager-note">Checks try to load the current Website URL through each supplied endpoint, one at a time. “Working” only means that URL loaded during the last check; availability and exit IP behavior are controlled by your proxy provider. This app does not include a proxy server.</p>
    </section>
  </>
}

function WorkerManager({ workers, activeCount }: { workers: WorkerSnapshot[]; activeCount: number }) {
  const statusLabel: Record<WorkerSnapshot['status'], string> = { queued: 'Queued', loading: 'Loading', waiting: 'Waiting', checking: 'Checking', passed: 'Passed', failed: 'Failed', idle: 'Idle', stopped: 'Stopped' }
  return <>
    <section className="dashboard-intro"><div><p className="eyebrow">RUN CONTROL</p><h2>Worker manager</h2><p className="muted">Current and most recent worker assignments and results.</p></div><span className="secure-note"><Users size={15}/> {activeCount} active</span></section>
    <section className="worker-manager-grid"><article className="card worker-manager-summary"><span>Active now</span><strong>{activeCount.toLocaleString()}</strong><small>Worker sessions currently processing checks.</small></article><article className="card worker-manager-summary"><span>Visible records</span><strong>{workers.length.toLocaleString()}</strong><small>Workers from the current or most recent run.</small></article><article className="card worker-manager-summary"><span>Isolation</span><strong>Per worker</strong><small>Separate Electron session per worker, wiped before every check; the proxy comes from the shared pool.</small></article></section>
    <section className="card worker-manager-card"><div className="dashboard-card-head"><div><h3>Worker assignments</h3><p>Proxy credentials are never displayed here.</p></div></div>{workers.length ? <div className="worker-manager-list">{workers.map(worker => <article className="worker-manager-row" key={worker.id}><div className="worker-number"><Users size={16}/><b>Worker {worker.id + 1}</b></div><div><span className="worker-meta-label">Status</span><span className={`worker-status ${worker.status}`}>{statusLabel[worker.status]}</span></div><div><span className="worker-meta-label">Current/last host</span><b className="worker-host">{worker.url || 'Waiting for assignment'}</b></div><div><span className="worker-meta-label">Proxy route</span><b className="worker-host">{worker.proxy}</b></div><div><span className="worker-meta-label">Checks completed</span><b>{worker.completed.toLocaleString()}</b></div><div className="worker-result"><span className="worker-meta-label">Last result · load {worker.lastLoadMs ? `${worker.lastLoadMs} ms` : '—'} · resource warnings {worker.failedRequests}</span><span>{worker.lastResult}</span>{worker.lastError && <small title={worker.lastError}>{worker.lastError}</small>}</div></article>)}</div> : <div className="proxy-manager-empty"><Users size={23}/><b>No worker run yet</b><span>Start a QA run to see its active worker assignments and results.</span></div>}<p className="proxy-manager-note">A different proxy profile only means a different supplied endpoint. Whether endpoints use different public IPs depends on your proxy provider. Resource warnings can refer to optional fonts, images, or other subresources; the Failed worker status is reserved for a page check that does not pass.</p></section>
  </>
}

function SettingsScreen() {
  return <>
    <section className="dashboard-intro"><div><p className="eyebrow">APP PREFERENCES</p><h2>Settings &amp; safety</h2><p className="muted">How this local browser QA workspace handles your data and checks.</p></div><span className="secure-note"><ShieldCheck size={15}/> Local-first</span></section>
    <section className="settings-screen-grid">
      <article className="card settings-screen-card"><div className="dashboard-card-head"><div><h3>Interaction safety</h3><p>Default safeguards for automated checks</p></div><span className="detail-icon"><ShieldCheck size={16}/></span></div><div className="screen-setting-row"><b>Conservative target checks</b><span className="enabled-tag">ON</span><small>Obvious payment and submission-like controls are skipped by default.</small></div><div className="screen-setting-row"><b>Restricted navigation</b><span className="enabled-tag">ON</span><small>Only HTTP and HTTPS page URLs are accepted. Popups and page permissions are denied.</small></div></article>
      <article className="card settings-screen-card"><div className="dashboard-card-head"><div><h3>Data on this device</h3><p>No account or remote analytics service</p></div><span className="detail-icon"><HardDrive size={16}/></span></div><div className="screen-setting-row"><b>Usage analytics</b><span className="enabled-tag">LOCAL</span><small>Daily page-load and check totals are stored locally. Visited URLs are not stored in analytics.</small></div><div className="screen-setting-row"><b>Proxy credentials</b><span className="enabled-tag">ENCRYPTED</span><small>Saved proxy passwords use the operating system's protected storage.</small></div></article>
      <article className="card settings-screen-card future-workstreams"><div className="dashboard-card-head"><div><h3>Future workstreams</h3><p>Kept separate until their requirements are provided</p></div></div><div className="workstream-tags"><span>UAE websites</span><span>India websites</span><span>Government portals</span></div></article>
    </section>
  </>
}

function AboutScreen({ onBack }: { onBack: () => void }) {
  return <>
    <section className="dashboard-intro"><div><p className="eyebrow">ABOUT</p><h2>Open Web QA</h2><p className="muted">Free and open source desktop browser QA.</p></div><span className="secure-note">Version 0.1.19</span></section>
    <article className="card about-screen-card"><div className="about-heading"><div className="brand-mark"><BrandMark/></div><div><b>Open Web QA</b><small>Local desktop app · MIT License</small></div></div><p>Pages are opened in isolated Chromium sessions. Proxy connections use an upstream endpoint that you provide or a free public exit node; free exit nodes are untrusted third-party machines and can be unreliable.</p><div className="about-actions"><a className="text-button" href="https://opensource.org/license/mit" target="_blank" rel="noreferrer">Read the MIT License <ArrowUpRight size={12}/></a><button className="secondary-button" onClick={onBack}>Back to workspace</button></div></article>
  </>
}

function parseProxyList(text: string): ProxyProfile[] {
  const profiles: ProxyProfile[] = []
  const errors: string[] = []
  for (const [index, rawLine] of text.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    const fields = line.split(':')
    const host = fields[0]?.trim() ?? ''
    const port = Number(fields[1])
    let username = ''
    let password = ''
    if (fields.length >= 4) {
      username = fields[2] ?? ''
      password = fields.slice(3).join(':')
    } else if (fields.length === 2) {
      username = ''
      password = ''
    } else {
      errors.push(`Line ${index + 1}: expected host:port or host:port:username:password`)
      continue
    }
    if (!host || /\s/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push(`Line ${index + 1}: invalid host or port (${host}:${port})`)
      continue
    }
    profiles.push({ id: crypto.randomUUID(), name: `${host}:${port}`, proxy: { enabled: true, protocol: 'http', host, port, username, password } })
  }
  if (!profiles.length) throw new Error(errors[0] || 'No valid proxy entries were found in the file.')
  return profiles
}

function App() {
  const [config, setConfig] = useState<RunConfig>(defaults)
  const [tab, setTab] = useState<Tab>('workflow')
  const [logs, setLogs] = useState<LogEntry[]>(initialLogs)
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot>(emptyAnalytics)
  const [status, setStatus] = useState('Ready')
  const [phase, setPhase] = useState<string>('Ready')
  const [progress, setProgress] = useState({ current: 0, total: 1, url: '' })
  const [activeWorkers, setActiveWorkers] = useState(0)
  const [workerSnapshots, setWorkerSnapshots] = useState<WorkerSnapshot[]>([])
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [proxyMessage, setProxyMessage] = useState('')
  const [proxyImportMessage, setProxyImportMessage] = useState('')
  const [proxyStatuses, setProxyStatuses] = useState<Record<string, ProxyCheckStatus>>({})
  const [checkingProxyList, setCheckingProxyList] = useState(false)
  const [engineActive, setEngineActive] = useState(false)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [engineStatus, setEngineStatus] = useState<{ active?: boolean; host?: string; port?: number; upstreamLabel?: string | null; requireUpstream?: boolean; stats?: { connections: number; activeTunnels: number; bytesIn: number; bytesOut: number; blocked?: number }; exitNodes?: ExitNode[]; currentExitNode?: ExitNode | null } | null>(null)
  const [engineLoading, setEngineLoading] = useState(false)
  const [exitNodeStatuses, setExitNodeStatuses] = useState<Record<string, { state: 'unchecked' | 'checking' | 'working' | 'failed'; message: string; latencyMs?: number; ip?: string; checkedAt?: string }>>({})
  const [checkingAllExitNodes, setCheckingAllExitNodes] = useState(false)
  const [exitNodeInput, setExitNodeInput] = useState<{ name: string; country: string; city: string; host: string; port: number; protocol: 'http' | 'https' | 'socks5'; username: string; password: string }>({ name: '', country: '', city: '', host: '', port: 8080, protocol: 'http', username: '', password: '' })
  const [exitNodeImportMessage, setExitNodeImportMessage] = useState('')
  const exitNodeFileRef = useRef<HTMLInputElement>(null)
  const proxyFileRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const updateBounds = useCallback(() => {
    const stage = stageRef.current
    if (!stage) { window.desktop.setBrowserBounds([]); return }
    const stageBox = stage.getBoundingClientRect()
    const stickyHeaderBottom = document.querySelector<HTMLElement>('.topbar')?.getBoundingClientRect().bottom ?? 0
    const clip = { left: Math.max(0, stageBox.left), top: Math.max(0, stickyHeaderBottom, stageBox.top), right: Math.min(window.innerWidth, stageBox.right), bottom: Math.min(window.innerHeight, stageBox.bottom) }
    const panes = Array.from(stage.querySelectorAll<HTMLElement>('[data-worker-view]')).map(element => {
      const box = element.getBoundingClientRect()
      const left = Math.max(box.left, clip.left)
      const top = Math.max(box.top, clip.top)
      const right = Math.min(box.right, clip.right)
      const bottom = Math.min(box.bottom, clip.bottom)
      const width = Math.max(0, right - left)
      const height = Math.max(0, bottom - top)
      return { worker: Number(element.dataset.workerView), x: left, y: top, width, height, visible: width > 10 && height > 10 }
    })
    window.desktop.setBrowserBounds(panes)
  }, [])
  useEffect(() => {
    // Older versions saved the assignment mode as 'per-worker'; it is now the shared rotating pool ('rotate').
    void window.desktop.loadSettings().then(saved => setConfig(current => ({ ...current, ...saved, proxyAssignment: (saved.proxyAssignment as string | undefined) === 'shared' ? 'shared' : 'rotate', proxy: { ...current.proxy, ...(saved.proxy ?? {}) } }))).finally(() => setSettingsLoaded(true))
    let receivedAnalyticsEvent = false
    void window.desktop.getAnalytics().then(snapshot => { if (!receivedAnalyticsEvent) setAnalytics(snapshot) })
    const unsubscribe = window.desktop.onRunEvent(event => {
      if (event.kind === 'log') setLogs(prev => [...prev.slice(-399), event.entry])
      if (event.kind === 'state') {
        setStatus(event.message); setPhase(event.state)
        if (['complete', 'stopped', 'error'].includes(event.state)) { setRunning(false); setPaused(false); setActiveWorkers(0) }
      }
      if (event.kind === 'progress') setProgress(event)
      if (event.kind === 'workers') setActiveWorkers(event.count)
      if (event.kind === 'worker-update') setWorkerSnapshots(current => { const next = current.slice(); next[event.worker.id] = event.worker; return next.filter(Boolean) })
      if (event.kind === 'worker-result') setLogs(prev => [...prev.slice(-399), { id: crypto.randomUUID(), time: new Date().toLocaleTimeString(), level: event.outcome === 'success' ? 'success' : 'error', message: `Worker ${event.workerId + 1} job ${event.jobId.slice(0, 6)}: ${event.outcome}${event.error ? ` — ${event.error}` : ''} (${event.durationMs}ms)` }])
      if (event.kind === 'analytics') { receivedAnalyticsEvent = true; setAnalytics(event.snapshot) }
    })
    window.addEventListener('resize', updateBounds)
    window.addEventListener('scroll', updateBounds, true)
    const offBounds = window.desktop.onBrowserBounds(updateBounds)
    return () => { unsubscribe(); offBounds(); window.removeEventListener('resize', updateBounds); window.removeEventListener('scroll', updateBounds, true) }
  }, [updateBounds])
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(updateBounds)
    observer.observe(stage)
    const frame = requestAnimationFrame(updateBounds)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [tab, activeWorkers, updateBounds])
  useEffect(() => { const timer = window.setTimeout(() => void window.desktop.saveSettings(config), 500); return () => clearTimeout(timer) }, [config])
  const update = <K extends keyof RunConfig>(key: K, value: RunConfig[K]) => setConfig(old => ({ ...old, [key]: value }))
  const updateProxy = <K extends keyof RunConfig['proxy']>(key: K, value: RunConfig['proxy'][K]) => setConfig(old => ({ ...old, selectedProxyProfileId: 'manual', proxy: { ...old.proxy, [key]: value } }))
  const importProxyFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const incoming = parseProxyList(await file.text())
      let addedCount = 0
      setConfig(old => {
        const keys = new Set(old.proxyProfiles.map(profile => `${profile.proxy.host}:${profile.proxy.port}:${profile.proxy.username}:${profile.proxy.password}`))
        const added = incoming.filter(profile => {
          const key = `${profile.proxy.host}:${profile.proxy.port}:${profile.proxy.username}:${profile.proxy.password}`
          if (keys.has(key)) return false
          keys.add(key)
          return true
        })
        addedCount = added.length
        const proxyProfiles = [...old.proxyProfiles, ...added]
        const first = added[0]
        return first ? { ...old, proxyProfiles, selectedProxyProfileId: first.id, proxy: first.proxy } : { ...old, proxyProfiles }
      })
      setProxyImportMessage(`${incoming.length} entries read; ${addedCount} added.`)
    } catch (error) {
      setProxyImportMessage(error instanceof Error ? error.message : 'Could not read this proxy list.')
    } finally {
      event.target.value = ''
    }
  }
  const selectProxyProfile = (id: string) => {
    if (id === 'manual') { setConfig(old => ({ ...old, selectedProxyProfileId: id })); return }
    const profile = config.proxyProfiles.find(item => item.id === id)
    if (profile) setConfig(old => ({ ...old, selectedProxyProfileId: id, proxy: profile.proxy }))
  }
  const run = async () => {
    try { new URL(config.url); await window.desktop.startRun(config); setRunning(true); setPaused(false) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Enter a valid page URL.'); setPhase('error') }
  }
  const checkProxy = async () => { setProxyMessage('Checking the supplied endpoint…'); const result = await window.desktop.checkProxy(config.proxy, config.url); setProxyMessage(result.message) }
  const checkProxyProfile = async (profile: ProxyProfile) => {
    setProxyStatuses(current => ({ ...current, [profile.id]: { state: 'checking', message: 'Loading the configured test URL…' } }))
    try {
      const result = await window.desktop.checkProxy(profile.proxy, config.url)
      setProxyStatuses(current => ({ ...current, [profile.id]: { state: result.ok ? 'working' : 'failed', message: result.message, checkedAt: new Date().toLocaleTimeString() } }))
    } catch (error) {
      setProxyStatuses(current => ({ ...current, [profile.id]: { state: 'failed', message: error instanceof Error ? error.message : 'Endpoint check failed.', checkedAt: new Date().toLocaleTimeString() } }))
    }
  }
  const checkSelectedProxies = async (ids: string[]) => {
    if (checkingProxyList) return
    setCheckingProxyList(true)
    try {
      const selected = config.proxyProfiles.filter(profile => ids.includes(profile.id))
      const concurrency = 4
      for (let i = 0; i < selected.length; i += concurrency) {
        const batch = selected.slice(i, i + concurrency)
        await Promise.all(batch.map(profile => checkProxyProfile(profile)))
      }
    } finally { setCheckingProxyList(false) }
  }
  const removeProxyProfile = (id: string) => {
    update('proxyProfiles', config.proxyProfiles.filter(profile => profile.id !== id))
    setProxyStatuses(current => { const next = { ...current }; delete next[id]; return next })
    if (config.selectedProxyProfileId === id) update('selectedProxyProfileId', 'manual')
  }

  const loadExitNodes = async () => {
    try {
      const res = await window.desktop.invoke('vpn:list-exit-nodes')
      if (res.success) {
        const nodes: ExitNode[] = res.nodes
        setExitNodeStatuses(current => {
          const next: Record<string, { state: 'unchecked' | 'checking' | 'working' | 'failed'; message: string; latencyMs?: number; ip?: string; checkedAt?: string }> = { ...current }
          for (const node of nodes) {
            if (!next[node.id]) next[node.id] = { state: 'unchecked', message: 'Not checked this session' }
            else { next[node.id].ip = node.ip ?? next[node.id].ip; next[node.id].latencyMs = node.latencyMs ?? next[node.id].latencyMs }
          }
          return next
        })
      }
    } catch { /* silent */ }
  }

  const addExitNode = async () => {
    const { name, country, city, host, port, protocol, username, password } = exitNodeInput
    if (!name || !country || !host || !port) { setStatus('নোডের নাম, দেশ এবং হডস্ট required।'); return }
    try {
      const res = await window.desktop.invoke('vpn:add-exit-node', {
        id: crypto.randomUUID(), name, country, city, host, port, protocol,
        username: username || '', password: password || '', isHealthy: true
      } as ExitNode)
      if (res.success) {
        setExitNodeInput({ name: '', country: '', city: '', host: '', port: 8080, protocol: 'http', username: '', password: '' })
        setStatus(`এক্সিট নোড যোগ করা হয়েছে: ${name}`)
        void loadExitNodes()
        void checkEngineStatus()
      } else {
        setStatus(res.error || 'নোড যোগ করতে ব্যর্থ।')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'নোড যোগ করতে ব্যর্থ।')
    }
  }

  const removeExitNode = async (id: string) => {
    try {
      const res = await window.desktop.invoke('vpn:remove-exit-node', id)
      if (res.success) {
        if (config.vpnExitNodeId === id) update('vpnExitNodeId', null)
        setExitNodeStatuses(current => { const next = { ...current }; delete next[id]; return next })
        setStatus('এক্সিট নোড অপসারিত হয়েছে।')
        void loadExitNodes()
        void checkEngineStatus()
      } else {
        setStatus(res.error || 'অপসারণে ব্যর্থ।')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'অপসারণে ব্যর্থ।')
    }
  }

  const selectExitNode = async (id: string | null) => {
    try {
      const res = await window.desktop.invoke('vpn:select-exit-node', id)
      if (res.success) {
        if (config.vpnExitNodeId !== id) update('vpnExitNodeId', id)
        const node = id ? (engineStatus?.exitNodes ?? []).find(n => n.id === id) : null
        setStatus(node ? `এক্সিট নোড সিলেক্ট করা হয়েছে: ${node.name} (${node.country})` : 'ডিরেক্ট মোডে সwitch করা হয়েছে।')
        void checkEngineStatus()
      } else {
        setStatus(res.error || 'সিলেক্ট করতে ব্যর্থ।')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'সিলেক্ট করতে ব্যর্থ।')
    }
  }

  const testExitNode = async (id: string) => {
    setExitNodeStatuses(current => ({ ...current, [id]: { state: 'checking', message: 'এক্সিট আইপি যাচাই করছে…' } }))
    try {
      const res = await window.desktop.invoke('vpn:test-exit-node', id)
      setExitNodeStatuses(current => ({
        ...current,
        [id]: {
          state: res.ok ? 'working' : 'failed',
          message: res.ip ? `এক্সিট IP: ${res.ip}` : (res.message || 'যোগাযোগে ব্যর্থ।'),
          latencyMs: res.latencyMs,
          ip: res.ip,
          checkedAt: new Date().toLocaleTimeString()
        }
      }))
      setStatus(res.ok ? `এক্সিট নোড সক্রিয় — এক্সিট IP: ${res.ip}` : `এক্সিট নোড ব্যর্থ: ${res.message || 'অজানা'}`)
      void loadExitNodes()
    } catch (error) {
      setExitNodeStatuses(current => ({ ...current, [id]: { state: 'failed', message: error instanceof Error ? error.message : 'টেস্ট ব্যর্থ।', checkedAt: new Date().toLocaleTimeString() } }))
      setStatus('এক্সিট নোড টেস্টে ব্যর্থ।')
    }
  }

  const checkAllExitNodes = async () => {
    if (checkingAllExitNodes) return
    setCheckingAllExitNodes(true)
    try {
      const nodes = engineStatus?.exitNodes ?? []
      if (nodes.length === 0) { setStatus('কোন এক্সিট নোড নেই।'); return }
      for (const node of nodes) {
        setExitNodeStatuses(current => ({ ...current, [node.id]: { state: 'checking', message: 'চেক করছে…' } }))
      }
      const res = await window.desktop.invoke('vpn:health-check-all-exit-nodes')
      if (res.ok) {
        for (const r of res.results) {
          setExitNodeStatuses(current => ({
            ...current,
            [r.id]: {
              state: r.ok ? 'working' : 'failed',
              message: r.ip ? `এক্সিট IP: ${r.ip}` : 'যোগাযোগে ব্যর্থ।',
              latencyMs: r.latencyMs,
              ip: r.ip,
              checkedAt: new Date().toLocaleTimeString()
            }
          }))
        }
        setStatus(`${nodes.length} টি এক্সিট নোড চেক করা শেষ।`)
      } else {
        setStatus(res.message || 'সকল নোড চেক করতে ব্যর্থ।')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'সকল নোড চেক করতে ব্যর্থ।')
    } finally {
      setCheckingAllExitNodes(false)
    }
  }

  const importExitNodeList = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith('//'))
      let added = 0
      for (const line of lines) {
        const fields = line.split(':')
        const host = fields[0]?.trim()
        const port = Number(fields[1])
        const username = fields[2] ?? ''
        const password = fields.slice(3).join(':')
        if (!host || !Number.isInteger(port) || port < 1 || port > 65535) continue
        try {
          await window.desktop.invoke('vpn:add-exit-node', {
            id: crypto.randomUUID(), name: `${host}:${port}`, country: '', city: '', host, port, protocol: 'http', username, password, isHealthy: true
          } as ExitNode)
          added++
        } catch (_err) { /* skip */ }
      }
      setExitNodeImportMessage(`${lines.length} লাইন পড়া হয়েছে; ${added} টি নোড যোগ করা হয়েছে।`)
      void loadExitNodes()
      void checkEngineStatus()
    } catch (error) {
      setExitNodeImportMessage(error instanceof Error ? error.message : 'নোড লিস্ট পড়তে ব্যর্থ।')
    } finally {
      event.target.value = ''
    }
  }

  const checkEngineStatus = useCallback(async () => {
    try {
      const status = await window.desktop.invoke('internal:bridge-status')
      setEngineActive(status.active)
      setEngineStatus(status as { active?: boolean; host?: string; port?: number; upstreamLabel?: string | null; requireUpstream?: boolean; stats?: { connections: number; activeTunnels: number; bytesIn: number; bytesOut: number; blocked?: number }; exitNodes?: ExitNode[]; currentExitNode?: ExitNode | null })
      void loadExitNodes()
      return status
    } catch {
      setEngineStatus(null)
      return null
    }
  }, [])

  // The bridge must always use the profile the UI shows as selected. Importing a list, picking a profile on the Proxy
  // tab or in the Proxy manager, and restarting the app all change the selection, so the bridge is told every time.
  useEffect(() => {
    if (!settingsLoaded) return
    const selected = config.selectedProxyProfileId === 'manual' ? undefined : config.proxyProfiles.find(item => item.id === config.selectedProxyProfileId)
    void window.desktop.invoke('internal:bridge-set-upstream', selected ? selected.proxy : null).then(() => checkEngineStatus()).catch(() => undefined)
  }, [settingsLoaded, config.selectedProxyProfileId, config.proxyProfiles, checkEngineStatus])

  useEffect(() => {
    void checkEngineStatus()
    const interval = setInterval(() => {
      if (tab === 'internal-proxy' || engineActive) {
        void checkEngineStatus()
      }
    }, 2000)
    return () => clearInterval(interval)
  }, [checkEngineStatus, tab, engineActive])

  const toggleEngine = useCallback(async () => {
    setEngineLoading(true)
    try {
      const result = await window.desktop.invoke('internal:toggle-bridge', !engineActive)
      const status = await checkEngineStatus()
      if (!result.success) {
        setStatus(`Bridge error: ${result.error || 'Unknown'}`)
      } else {
        setStatus(!engineActive
          ? `Internal bridge started on ${status?.host || '127.0.0.1'}:${status?.port || 8899}`
          : 'Internal bridge stopped')
      }
    } catch (error) {
      setStatus(`Bridge error: ${String(error)}`)
    } finally {
      setEngineLoading(false)
    }
  }, [engineActive, checkEngineStatus])
  const exportLogs = () => {
    const blob = new Blob([logs.map(log => `[${log.time}] ${log.level.toUpperCase()}  ${log.message}`).join('\n')], { type: 'text/plain' })
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `open-web-qa-${new Date().toISOString().slice(0, 10)}.log`; link.click(); URL.revokeObjectURL(link.href)
  }
  const pct = useMemo(() => Math.min(100, Math.round((progress.current / Math.max(1, progress.total)) * 100)), [progress])

  return <div className="app-shell">
    <aside className="rail">
      <button className="brand-lockup" onClick={() => setTab('workflow')} aria-label="Open Web QA home"><span className="brand-mark"><BrandMark/></span><span className="brand-copy"><b>Open Web QA</b><small>LOCAL WORKSPACE</small></span></button>
      <div className="rail-caption">WORKSPACE</div>
      <nav className="rail-nav" aria-label="Main navigation">
        <button className={`rail-button ${tab === 'dashboard' ? 'active' : ''}`} aria-current={tab === 'dashboard' ? 'page' : undefined} onClick={() => setTab('dashboard')}><BarChart3/><span>Dashboard</span></button>
        <button className={`rail-button ${['workflow', 'advanced', 'proxy'].includes(tab) ? 'active' : ''}`} aria-current={['workflow', 'advanced', 'proxy'].includes(tab) ? 'page' : undefined} onClick={() => setTab('workflow')}><Activity/><span>Browser checks</span></button>
        <button className={`rail-button ${tab === 'workers' ? 'active' : ''}`} aria-current={tab === 'workers' ? 'page' : undefined} onClick={() => setTab('workers')}><Users/><span>Workers</span><i>{activeWorkers || workerSnapshots.length || 0}</i></button>
        <button className={`rail-button ${tab === 'proxies' ? 'active' : ''}`} aria-current={tab === 'proxies' ? 'page' : undefined} onClick={() => setTab('proxies')}><Network/><span>Proxy manager</span></button>
        <button className={`rail-button ${tab === 'internal-proxy' ? 'active' : ''}`} aria-current={tab === 'internal-proxy' ? 'page' : undefined} onClick={() => setTab('internal-proxy')}><Cpu/><span>Internal Bridge</span><i>{engineActive ? 'ON' : 'OFF'}</i></button>
      </nav>
      <div className="rail-bottom"><div className="rail-caption">PREFERENCES</div><button className={`rail-button ${tab === 'settings' ? 'active' : ''}`} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => setTab('settings')}><Settings2/><span>Settings &amp; safety</span></button><button className={`rail-button ${tab === 'about' ? 'active' : ''}`} aria-current={tab === 'about' ? 'page' : undefined} onClick={() => setTab('about')}><CircleHelp/><span>About</span></button><div className="rail-license"><span className="rail-license-dot"/><span>Free &amp; open source</span></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="crumb">OPEN WEB QA <span>/</span> {tab === 'dashboard' ? 'OVERVIEW' : tab === 'about' ? 'INFORMATION' : tab === 'settings' ? 'PREFERENCES' : tab === 'proxies' ? 'CONNECTIONS' : tab === 'internal-proxy' ? 'INTERNAL VPN' : tab === 'workers' ? 'RUN CONTROL' : tab === 'advanced' ? 'CHECK CONFIGURATION' : tab === 'proxy' ? 'PROXY SETTINGS' : 'QA WORKSPACE'}</div><h1>{tab === 'dashboard' ? 'Usage dashboard' : tab === 'about' ? 'About Open Web QA' : tab === 'settings' ? 'Settings & safety' : tab === 'proxies' ? 'Proxy manager' : tab === 'internal-proxy' ? 'Internal Proxy Bridge' : tab === 'workers' ? 'Worker manager' : tab === 'advanced' ? 'Advanced checks' : tab === 'proxy' ? 'Proxy settings' : 'Browser checks'}</h1></div><div className="top-actions"><span className="license-pill"><span/> FREE &amp; OPEN SOURCE</span><div className="top-divider"/><button className="icon-button" title="About Open Web QA" aria-label="About Open Web QA" onClick={() => setTab('about')}><Info size={17}/></button></div></header>
      <div className="content">
        {tab === 'dashboard' ? <Dashboard analytics={analytics} activeWorkers={activeWorkers}/> : tab === 'settings' ? <SettingsScreen/> : tab === 'about' ? <AboutScreen onBack={() => setTab('workflow')}/> : tab === 'workers' ? <WorkerManager workers={workerSnapshots} activeCount={activeWorkers}/> : tab === 'proxies' ? <ProxyManager profiles={config.proxyProfiles} selectedProfileId={config.selectedProxyProfileId} statuses={proxyStatuses} checkingAll={checkingProxyList} onImport={() => proxyFileRef.current?.click()} onCheck={profile => void checkProxyProfile(profile)} onCheckSelected={ids => void checkSelectedProxies(ids)} onSetSelected={selectProxyProfile} onRemove={removeProxyProfile}/> : tab === 'internal-proxy' ? (
          <section className="card" style={{maxWidth: '850px'}}>
            <div className="card-head">
              <div className="card-icon blue"><Cpu size={17}/></div>
              <div>
                <h3>Advanced Internal Proxy Bridge / VPN</h3>
                <p>A local gateway running on <code style={{color: 'white'}}>{`127.0.0.1:${engineStatus?.port || 8899}`}</code> that tunnels through your selected proxy profile.</p>
              </div>
              <span className={`browser-state ${engineActive ? 'live' : ''}`}><i/>{engineActive ? 'ACTIVE' : 'OFFLINE'}</span>
            </div>
            <div style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>
              <div style={{background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '20px'}}>
                <h4 style={{margin: '0 0 12px', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px'}}><Globe2 size={15}/> Upstream Proxy Routing</h4>
                <div className="field">
                  <label className="field-label">Select Upstream Proxy Profile</label>
                  <select 
                    className="plain-input" 
                    value={config.selectedProxyProfileId} 
                    onChange={e => {
                      const id = e.target.value
                      selectProxyProfile(id)
                      const prof = config.proxyProfiles.find(p => p.id === id)
                      setStatus(prof ? `Bridge upstream updated to: ${prof.name}` : 'Bridge set to direct mode')
                    }}
                  >
                    <option value="manual">Direct Connection (No Upstream)</option>
                    {config.proxyProfiles.map(p => <option key={p.id} value={p.id}>{p.name} ({p.proxy.protocol.toUpperCase()} {p.proxy.host}:{p.proxy.port})</option>)}
                  </select>
                  <small style={{display: 'block', marginTop: '6px', color: engineStatus?.upstreamLabel === 'Direct' ? '#f59e0b' : 'var(--muted, #94a3b8)'}}>
                    {engineStatus?.upstreamLabel === 'Direct'
                      ? 'Active route: DIRECT. Traffic through the bridge leaves from this computer’s own IP address.'
                      : `Active route (reported by the bridge itself): ${engineStatus?.upstreamLabel ?? 'unknown'}. All traffic through 127.0.0.1:${engineStatus?.port || 8899} is forwarded via this upstream.`}
                  </small>
                  <label style={{display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', fontSize: '13px'}}>
                    <input type="checkbox" checked={Boolean(engineStatus?.requireUpstream)} onChange={e => { void window.desktop.invoke('internal:bridge-set-require-upstream', e.target.checked).then(() => checkEngineStatus()) }}/>
                    <span>Block connections while no upstream proxy is set (never fall back to this computer&apos;s own IP){engineStatus?.stats?.blocked ? ` · ${engineStatus.stats.blocked} blocked so far` : ''}</span>
                  </label>
                </div>
              </div>

              <div style={{background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '20px'}}>
                <h4 style={{margin: '0 0 12px', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px'}}><Globe2 size={15}/> Free Exit Nodes (VPN-style multi-exit bridge)</h4>
                <p style={{fontSize: '12px', color: 'var(--muted, #94a3b8)', margin: '0 0 12px', lineHeight: '1.4'}}>এক্সিট নোড হলো ফ্রি পাবলিক প্রোক্সি — ইউজার একটি দেশ বেছে নিলে ট্রাফিক ওই দেশের নোডে গিয়ে বের হবে। কোনো পেইড সার্ভার লাগবে না। নোড Lanka থেকে ইমপোর্ট করুন অথবা ম্যানুয়ালি যোগ করুন।</p>

                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px', marginBottom: '12px'}}>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>নোডের নাম</label><input className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.name} onChange={e => setExitNodeInput(old => ({ ...old, name: e.target.value }))} placeholder="e.g. US Free 1"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>দেশ</label><input className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.country} onChange={e => setExitNodeInput(old => ({ ...old, country: e.target.value }))} placeholder="e.g. United States"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>শহর</label><input className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.city} onChange={e => setExitNodeInput(old => ({ ...old, city: e.target.value }))} placeholder="e.g. New York"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>হোস্ট</label><input className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.host} onChange={e => setExitNodeInput(old => ({ ...old, host: e.target.value }))} placeholder="proxy.example.net"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>পোর্ট</label><input className="plain-input" type="number" style={{fontSize: '13px'}} value={exitNodeInput.port} onChange={e => setExitNodeInput(old => ({ ...old, port: Number(e.target.value) || 8080 }))} placeholder="8080"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>প্রোটোকল</label><select className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.protocol} onChange={e => setExitNodeInput(old => ({ ...old, protocol: e.target.value as 'http' | 'https' | 'socks5' }))}><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks5">SOCKS5</option></select></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>ইউজারনেম</label><input className="plain-input" style={{fontSize: '13px'}} value={exitNodeInput.username} onChange={e => setExitNodeInput(old => ({ ...old, username: e.target.value }))} placeholder="optional"/></div>
                  <div className="field"><label className="field-label" style={{fontSize: '12px'}}>পাসওয়ার্ড</label><input className="plain-input" type="password" style={{fontSize: '13px'}} value={exitNodeInput.password} onChange={e => setExitNodeInput(old => ({ ...old, password: e.target.value }))} placeholder="optional"/></div>
                </div>
                <div style={{display: 'flex', gap: '8px', marginBottom: '12px'}}>
                  <button className="secondary-button" onClick={addExitNode} disabled={engineLoading}><Plus size={14}/> এক্সিট নোড যোগ করুন</button>
                  <input ref={exitNodeFileRef} className="hidden-file-input" type="file" accept=".txt,text/plain" onChange={event => void importExitNodeList(event)}/>
                  <button className="secondary-button" onClick={() => exitNodeFileRef.current?.click()} disabled={engineLoading}><Upload size={14}/> টেক্স্ট ফাইল ইমপোর্ট</button>
                  {exitNodeImportMessage && <span style={{fontSize: '12px', color: '#10b981', marginLeft: '8px'}}>{exitNodeImportMessage}</span>}
                </div>

                <div style={{display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px'}}>
                  <button className="secondary-button" onClick={checkAllExitNodes} disabled={checkingAllExitNodes || !engineStatus?.exitNodes?.length}><RefreshCw size={13}/> {checkingAllExitNodes ? 'সকল চেক করছে…' : `সকল এক্সিট নোড চেক করুন (${engineStatus?.exitNodes?.length ?? 0})`}</button>
                  <span style={{fontSize: '12px', color: 'var(--muted, #94a3b8)'}}>প্রতিটি নোডে icanhazip.com-এ রিকুয়েস্ট পাঠিয়ে এক্সিট IP ও ল্যাটেন্সি যাচাই করা হবে।</span>
                </div>

                {engineStatus?.exitNodes?.length ? (
                  <div style={{overflowX: 'auto'}}>
                    <table style={{width: '100%', borderCollapse: 'collapse', fontSize: '13px'}}>
                      <thead>
                        <tr style={{textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.06)'}}>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)'}}>নোড</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>দেশ</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>হোস্ট : পোর্ট</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>স্থিতি</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>ল্যাটেন্সি</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>এক্সিট IP</th>
                          <th style={{padding: '8px', color: 'var(--muted, #94a3b8)', textAlign: 'center'}}>কন্ট্রোল</th>
                        </tr>
                      </thead>
                      <tbody>
                        {engineStatus.exitNodes.map(node => {
                          const status = exitNodeStatuses[node.id] ?? { state: 'unchecked' as const, message: 'Not checked this session' }
                          const isCurrent = engineStatus.currentExitNode?.id === node.id
                          return (
                            <tr key={node.id} style={{borderBottom: '1px solid rgba(255,255,255,0.04)'}}>
                              <td style={{padding: '8px'}}><b>{node.name}</b><br/><small style={{color: 'var(--muted, #94a3b8)'}}>{node.country} · {node.city}</small></td>
                              <td style={{padding: '8px', textAlign: 'center'}}><span style={{fontSize: '11px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)'}}>{node.country}</span></td>
                              <td style={{padding: '8px', textAlign: 'center', fontFamily: 'monospace'}}>{node.host}:{node.port}</td>
                              <td style={{padding: '8px', textAlign: 'center'}}>
                                <span style={{display: 'inline-flex', alignItems: 'center', gap: '6px'}}>
                                  {status.state === 'checking' ? <RefreshCw size={11}/> : status.state === 'working' ? <Check size={11} style={{color: '#10b981'}}/> : status.state === 'failed' ? <X size={11} style={{color: '#ef4444'}}/> : <Activity size={11}/>}
                                  <span style={{fontSize: '11px', color: status.state === 'working' ? '#10b981' : status.state === 'failed' ? '#ef4444' : 'var(--muted, #94a3b8)'}}>{status.state === 'checking' ? 'চেক করছে…' : status.state === 'working' ? 'সক্রিয়' : status.state === 'failed' ? 'ব্যর্থ' : 'অযাচাইকৃত'}</span>
                                </span>
                              </td>
                              <td style={{padding: '8px', textAlign: 'center'}}>{status.latencyMs != null ? `${status.latencyMs} ms` : '—'}</td>
                              <td style={{padding: '8px', textAlign: 'center', fontFamily: 'monospace', fontSize: '11px'}}>{status.ip || '—'}</td>
                              <td style={{padding: '8px', textAlign: 'center'}}>
                                <div style={{display: 'flex', gap: '4px', justifyContent: 'center'}}>
                                  <button className="icon-button" title={isCurrent ? 'এটিই বর্তমান এক্সিট নোড' : `এটিকে বর্তমান এক্সিট নোড হিসেবে সেট করুন: ${node.name}`} onClick={() => void selectExitNode(isCurrent ? null : node.id)} disabled={checkingAllExitNodes} style={{padding: '4px'}}>
                                    {isCurrent ? <Check size={12} style={{color: '#10b981'}}/> : <Play size={12}/>}
                                  </button>
                                  <button className="icon-button" title={`নোডটি টেস্ট করুন: ${node.name}`} onClick={() => void testExitNode(node.id)} disabled={checkingAllExitNodes} style={{padding: '4px'}}><Activity size={12}/></button>
                                  <button className="icon-button" title={`নোডটি অপসারিত করুন: ${node.name}`} onClick={() => void removeExitNode(node.id)} style={{padding: '4px', color: '#ef4444'}}><Trash2 size={12}/></button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p style={{fontSize: '12px', color: 'var(--muted, #94a3b8)', textAlign: 'center', padding: '20px 0'}}>কোন এক্সিট নোড যোগ করা নেই। উপরে একটি নোড যোগ করুন অথবা টেক্সট ফাইল ইমপোর্ট করুন।</p>
                )}

                <p style={{fontSize: '11px', color: 'var(--muted, #94a3b8)', marginTop: '10px', fontStyle: 'italic'}}>ব্রিজ স্টার্ট হলে সিলেক্ট করা এক্সিট নোডই আপস্ট্রিম হিসেবে ব্যবহার হবে। সিলেক্ট করা নোড নতুন রানের সব worker-ও এই exit node দিয়ে যাবে। ব্রিজ স্টপ করলে ডিরেক্ট কানেকশনে ফিরে যাবে।</p>
              </div>

              <div style={{background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px'}}>
                <div>
                  <span style={{fontSize: '12px', color: 'var(--muted, #94a3b8)'}}>Total Connections</span>
                  <div style={{fontSize: '20px', fontWeight: 600, marginTop: '4px'}}>{engineStatus?.stats?.connections || 0}</div>
                </div>
                <div>
                  <span style={{fontSize: '12px', color: 'var(--muted, #94a3b8)'}}>Active Tunnels</span>
                  <div style={{fontSize: '20px', fontWeight: 600, marginTop: '4px', color: '#10b981'}}>{engineStatus?.stats?.activeTunnels || 0}</div>
                </div>
                <div>
                  <span style={{fontSize: '12px', color: 'var(--muted, #94a3b8)'}}>Data Transferred</span>
                  <div style={{fontSize: '16px', fontWeight: 600, marginTop: '6px'}}>{Math.round(((engineStatus?.stats?.bytesIn || 0) + (engineStatus?.stats?.bytesOut || 0)) / 1024)} KB</div>
                </div>
              </div>

              <div style={{display: 'flex', gap: '12px'}}>
                <button 
                  className={`primary-button ${engineActive ? 'stop-button' : ''}`} 
                  style={{flex: 1, justifyContent: 'center'}}
                  onClick={() => void toggleEngine()}
                  disabled={engineLoading}
                >
                  {engineLoading ? 'Processing...' : engineActive ? <><Square size={15} fill="currentColor"/> Stop Bridge</> : <><Play size={15} fill="currentColor"/> Start Bridge</>}
                </button>
                <button
                  className="secondary-button"
                  title={engineActive ? 'Check the current exit IP through the bridge' : 'Start the Internal Bridge first, then test'}
                  onClick={async () => {
                    setStatus('Testing bridge & checking exit IP...')
                    try {
                      const res = await window.desktop.invoke('internal:bridge-test')
                      setStatus(res?.message ?? 'Bridge test failed.')
                    } catch {
                      setStatus('Bridge test failed. Is the bridge running?')
                    }
                  }}
                  disabled={!engineActive}
                >
                  <Activity size={14}/> Test Exit IP & Latency
                </button>
              </div>
            </div>
          </section>
        ) : <>
        <section className="intro-row"><div><p className="eyebrow">AUTOMATION STUDIO</p><h2>Run a browser check</h2><p className="muted">Configure a page, inspect its behavior, and keep a clear run history.</p></div><div className="secure-note"><ShieldCheck size={16}/> Isolated browser session</div></section>
        <div className="layout-grid">
          <section className="left-column">
            <div className="card config-card">
              <div className="card-head"><div className="card-icon blue"><Globe2 size={17}/></div><div><h3>Page setup</h3><p>Choose the page and a target to inspect</p></div><span className="step-tag">01</span></div>
              <label className="field-label" htmlFor="url">Website URL</label><div className="url-field"><span className="url-prefix"><LockKeyhole size={13}/></span><input id="url" value={config.url} onChange={e => update('url', e.target.value)} placeholder="https://example.com"/><button className="icon-button small" title="Validate URL" onClick={() => { try { setStatus(`Ready to load ${new URL(config.url).host}`) } catch { setStatus('Enter a valid URL beginning with https://') } }}><ArrowUpRight size={15}/></button></div>
              <div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="target">Target button text</label><div className="input-wrap"><Search size={15}/><input id="target" value={config.targetText} onChange={e => update('targetText', e.target.value)} placeholder="e.g. Download"/></div></div><div className="field wait-field"><label className="field-label" htmlFor="wait">Wait before check</label><div className="input-wrap"><Clock3 size={15}/><input id="wait" type="number" min="0" value={config.waitSeconds} onChange={e => update('waitSeconds', Math.max(0, Number(e.target.value)))}/><span className="unit">sec</span></div></div></div>
              <div className="field-row target-advanced"><div className="field flex-1"><label className="field-label" htmlFor="selector">CSS selector <span className="optional">Optional</span></label><input id="selector" className="plain-input" value={config.selector} onChange={e => update('selector', e.target.value)} placeholder="button[data-testid='download']"/></div><div className="field mini-field"><label className="field-label" htmlFor="cycles">Cycles</label><div className="input-wrap"><RefreshCw size={15}/><input id="cycles" type="number" min="1" value={config.cycles} onChange={e => update('cycles', Math.max(1, Number(e.target.value)))}/></div></div><div className="field mini-field"><label className="field-label" htmlFor="retries">Retries</label><div className="input-wrap"><RefreshCw size={15}/><input id="retries" type="number" min="0" value={config.retries} onChange={e => update('retries', Math.max(0, Number(e.target.value)))}/></div></div><div className="field mini-field"><label className="field-label" htmlFor="workers">Workers</label><div className="input-wrap"><Layers3 size={15}/><input id="workers" type="number" min="1" value={config.workers} onChange={e => update('workers', Math.max(1, Number(e.target.value)))}/></div></div></div>
              <div className="tabs"><button className={tab === 'workflow' ? 'tab active' : 'tab'} onClick={() => setTab('workflow')}>Workflow</button><button className={tab === 'advanced' ? 'tab active' : 'tab'} onClick={() => setTab('advanced')}>Advanced checks</button><button className={tab === 'proxy' ? 'tab active' : 'tab'} onClick={() => setTab('proxy')}>Proxy</button></div>
              {tab === 'advanced' && <div className="tab-panel"><div className="field"><label className="field-label" htmlFor="extra-urls">Additional URLs <span className="optional">One per line</span></label><textarea id="extra-urls" className="plain-input url-list" value={config.urls.join('\n')} onChange={e => update('urls', e.target.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean))} placeholder="https://example.com/page-a\nhttps://example.com/page-b"/></div><div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="expect-text">Expected page text</label><input id="expect-text" className="plain-input" value={config.expectedText} onChange={e => update('expectedText', e.target.value)} placeholder="Text to confirm after click"/></div><div className="field flex-1"><label className="field-label" htmlFor="expect-url">Expected URL contains</label><input id="expect-url" className="plain-input" value={config.expectedUrl} onChange={e => update('expectedUrl', e.target.value)} placeholder="/download/"/></div></div><label className="check-row"><input type="checkbox" checked={config.scrollQa} onChange={e => update('scrollQa', e.target.checked)}/><span className="check-custom"><Check size={12}/></span><span><b>Viewport and scroll check</b><small>Record viewport size and page height</small></span></label><label className="check-row"><input type="checkbox" checked={config.fullPageScroll} onChange={e => update('fullPageScroll', e.target.checked)}/><span className="check-custom"><Check size={12}/></span><span><b>Full-page scroll sweep</b><small>Scroll down to the page end, then return to the top</small></span></label><label className="toggle-row"><span><b>Random exploration mode</b><small>Worker randomly scrolls and clicks for exploration seconds.</small></span><input type="checkbox" checked={config.exploreMode} onChange={e => update('exploreMode', e.target.checked)}/></label><div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="explore-seconds">Explore seconds</label><div className="input-wrap"><input id="explore-seconds" type="number" min="0" value={config.exploreSeconds} onChange={e => update('exploreSeconds', Math.max(0, Number(e.target.value)))}/><span className="unit">sec</span></div></div><div className="field flex-1"><label className="field-label" htmlFor="scroll-chance">Scroll chance %</label><div className="input-wrap"><input id="scroll-chance" type="number" min="0" max="100" value={config.scrollChance} onChange={e => update('scrollChance', Math.max(0, Math.min(100, Number(e.target.value))))}/><span className="unit">%</span></div></div></div><div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="click-chance">Click chance %</label><div className="input-wrap"><input id="click-chance" type="number" min="0" max="100" value={config.clickChance} onChange={e => update('clickChance', Math.max(0, Math.min(100, Number(e.target.value))))}/><span className="unit">%</span></div></div></div><div className="field"><label className="field-label" htmlFor="rate-limit">Per-domain rate limit <span className="optional">Optional</span></label><div className="input-wrap"><input id="rate-limit" type="number" min="0" value={config.rateLimitMs} onChange={e => update('rateLimitMs', Math.max(0, Number(e.target.value)))}/><span className="unit">ms</span></div><small>Minimum gap between two page loads to the same domain. 0 = no delay.</small></div><div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="max-queue-depth">Max queue depth</label><div className="input-wrap"><input id="max-queue-depth" type="number" min="1" value={config.maxQueueDepth} onChange={e => update('maxQueueDepth', Math.max(1, Number(e.target.value)))}/></div></div><div className="field flex-1"><label className="field-label" htmlFor="session-reuse-label">Session reuse</label><label className="toggle-row" style={{margin:0}}><span><b>Reuse worker sessions across runs</b><small>Reduces memory churn; session is wiped before every job.</small></span><input type="checkbox" checked={config.sessionReuse} onChange={e => update('sessionReuse', e.target.checked)}/></label></div></div><label className="toggle-row"><span><b>Sticky proxy per worker</b><small>Assigns one proxy to each worker for stateful flows instead of rotating per page.</small></span><input type="checkbox" checked={config.stickyProxy} onChange={e => update('stickyProxy', e.target.checked)}/></label><label className="toggle-row"><span><b>Capture screenshot on failure</b><small>Saves a page screenshot when a check fails (saved locally).</small></span><input type="checkbox" checked={config.captureScreenshot} onChange={e => update('captureScreenshot', e.target.checked)}/></label></div>}
              {tab === 'proxy' && <div className="tab-panel proxy-panel">
                <div className="proxy-import-row">
                  <div className="field flex-1"><label className="field-label" htmlFor="proxy-profile">Proxy profile</label><select id="proxy-profile" value={config.selectedProxyProfileId} onChange={e => selectProxyProfile(e.target.value)}><option value="manual">Manual settings</option>{config.proxyProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></div>
                  <input ref={proxyFileRef} className="hidden-file-input" type="file" accept=".txt,text/plain" onChange={event => void importProxyFile(event)}/>
                  <button className="secondary-button import-button" onClick={() => proxyFileRef.current?.click()}><Upload size={14}/> Import list</button>
                </div>
                {proxyImportMessage && <p className="import-message">{proxyImportMessage}</p>}
                {config.proxyProfiles.length > 0 && <p className="profile-note">{config.proxyProfiles.length} saved proxy profiles. Passwords are encrypted in local settings.</p>}
                <div className="field worker-proxy-assignment"><label className="field-label" htmlFor="proxy-assignment">Worker proxy assignment</label><select id="proxy-assignment" value={config.proxyAssignment} onChange={e => update('proxyAssignment', e.target.value as RunConfig['proxyAssignment'])}><option value="rotate">Rotate through all saved proxies (shared pool)</option><option value="shared">Use the selected profile for all workers</option></select><small>{config.proxyAssignment === 'rotate' ? 'All workers share the saved proxy pool. Each page check takes the next proxy, so every saved proxy is used even with fewer workers (20 proxies, 10 workers: all 20 are used). A retry moves on to a different proxy.' : 'All workers will share the currently selected proxy endpoint.'} Your provider controls whether endpoints have distinct exit IPs.</small></div>
                <label className="toggle-row"><span><b>Use an upstream proxy</b><small>Requires an endpoint from your proxy provider</small></span><input type="checkbox" checked={config.proxy.enabled} onChange={e => updateProxy('enabled', e.target.checked)}/></label>
                {config.proxy.enabled && <><div className="field-row"><div className="field protocol"><label className="field-label">Protocol</label><select value={config.proxy.protocol} onChange={e => updateProxy('protocol', e.target.value as RunConfig['proxy']['protocol'])}><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks5">SOCKS5</option></select></div><div className="field flex-1"><label className="field-label">Proxy host</label><input className="plain-input" value={config.proxy.host} onChange={e => updateProxy('host', e.target.value)} placeholder="proxy.example.net"/></div><div className="field port"><label className="field-label">Port</label><input className="plain-input" type="number" value={config.proxy.port} onChange={e => updateProxy('port', Number(e.target.value))}/></div></div><div className="field-row"><div className="field flex-1"><label className="field-label">Username <span className="optional">Optional</span></label><input className="plain-input" value={config.proxy.username} onChange={e => updateProxy('username', e.target.value)}/></div><div className="field flex-1"><label className="field-label">Password <span className="optional">Optional</span></label><input className="plain-input" type="password" value={config.proxy.password} onChange={e => updateProxy('password', e.target.value)}/></div></div><div className="proxy-actions"><button className="secondary-button" onClick={() => void checkProxy()}><Activity size={14}/> Check endpoint</button><span>{proxyMessage || 'Free exit nodes are third-party proxies; use the Internal Bridge tab to select one.'}</span></div></>}
              </div>}
              <div className="card-footer"><span><ShieldCheck size={14}/> Restricted targets are skipped</span><button className="text-button" onClick={() => setTab('settings')}>Safety details <ArrowUpRight size={13}/></button></div>
            </div>
            <div className="card browser-card"><div className="browser-head"><div><h3>Live browser</h3><p>{progress.url || 'Page preview appears here when a run starts'}</p></div><span className={`browser-state ${running ? 'live' : ''}`}><i/>{running ? `${activeWorkers || 1} WORKER${activeWorkers === 1 ? '' : 'S'} ACTIVE` : 'SESSION IDLE'}</span></div><div className="browser-stage" ref={stageRef}>{running && workerSnapshots.length ? <div className="worker-lanes">{workerSnapshots.map(snapshot => <section className="worker-tile" key={snapshot.id}><header className="worker-label"><b>Worker {snapshot.id + 1}</b><span>{snapshot.url || (progress.url ? new URL(progress.url).host : 'Waiting for a page')}</span></header><div className="worker-viewport" data-worker-view={snapshot.id}><div className="worker-placeholder"><Globe2 size={19}/><small>{snapshot.lastResult || snapshot.status}</small></div></div></section>)}</div> : <div className="stage-placeholder"><Globe2 size={24}/><span>Browser viewport</span><small>{status}</small></div>}</div></div>
          </section>
          <aside className="right-column">
            <div className="card run-card"><div className="run-card-top"><div><span className="eyebrow">CURRENT RUN</span><div className="run-status"><span className={running ? 'status-dot active' : 'status-dot'}/>{phase === 'complete' ? 'Completed' : running ? (paused ? 'Paused' : 'In progress') : status}</div></div><button className="more-button" title="View worker details" aria-label="View worker details" onClick={() => setTab('workers')}><ChevronDown size={17}/></button></div><div className="progress-head"><span>Check progress</span><b>{progress.current || 0}<span> / {progress.total}</span></b></div><div className="progress-track"><div style={{ width: `${running || phase === 'complete' ? pct : 0}%` }}/></div><div className="run-meta"><span><Layers3 size={14}/> {config.cycles} {config.cycles === 1 ? 'cycle' : 'cycles'}</span><span><Clock3 size={14}/> {config.waitSeconds}s wait</span><span><RefreshCw size={14}/> {config.retries} {config.retries === 1 ? 'retry' : 'retries'}</span></div><div className="run-actions"><button className="primary-button" onClick={() => void run()} disabled={running}><Play size={15} fill="currentColor"/> Start run</button>{running && !paused && <button className="secondary-button" onClick={() => { void window.desktop.pauseRun(); setPaused(true) }}><Pause size={15}/> Pause</button>}{running && paused && <button className="secondary-button" onClick={() => { void window.desktop.resumeRun(); setPaused(false) }}><Play size={15}/> Resume</button>}{running && <button className="stop-button" onClick={() => { void window.desktop.stopRun(); setRunning(false) }}><Square size={14} fill="currentColor"/></button>}</div></div>
            <div className="card log-card"><div className="log-head"><div><h3>Run activity</h3><p>Recent events from this workspace</p></div><button className="text-button export" onClick={exportLogs}><Download size={14}/> Export</button></div><div className="log-list">{logs.slice(-25).reverse().map(entry => <div className="log-item" key={entry.id}><span className={`log-icon ${entry.level}`}>{entry.level === 'success' ? <Check size={12}/> : entry.level === 'error' ? <X size={12}/> : <Activity size={12}/>}</span><div className="log-body"><p>{entry.message}</p><time>{entry.time}</time></div></div>)}</div><button className="clear-log" onClick={() => setLogs([])}>Clear activity</button></div>
            <div className="resource-card"><div className="resource-icon"><ShieldCheck size={18}/></div><div><b>Local-first by design</b><p>No account, activation, session timer, or usage quotas.</p></div></div>
            <div className="footer-note">OPEN WEB QA <span>v0.1.19</span><a href="https://opensource.org/license/mit" target="_blank" rel="noreferrer">MIT license <ArrowUpRight size={11}/></a></div>
          </aside>
        </div></>}
      </div>
    </main>
  </div>
}
export default App
