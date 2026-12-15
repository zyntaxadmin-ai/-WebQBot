import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowUpRight, BarChart3, Check, ChevronDown, CircleHelp, Clock3, Cpu, Download, Globe2, HardDrive, Info, Layers3, LockKeyhole, Network, Pause, Play, RefreshCw, Search, Settings2, ShieldCheck, Square, Trash2, Upload, Users, X } from 'lucide-react'
import type { ChangeEvent } from 'react'
import type { AnalyticsSnapshot, LogEntry, ProxyProfile, RunConfig, WorkerSnapshot } from '../../shared/types'

const defaults: RunConfig = { url: 'https://example.com', urls: [], targetText: 'Download', selector: '', waitSeconds: 2, cycles: 1, retries: 0, workers: 1, expectedText: '', expectedUrl: '', scrollQa: true, fullPageScroll: true, proxyAssignment: 'rotate', proxy: { enabled: false, protocol: 'http', host: '', port: 8080, username: '', password: '' }, proxyProfiles: [], selectedProxyProfileId: 'manual' }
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
    <article className="card about-screen-card"><div className="about-heading"><div className="brand-mark"><BrandMark/></div><div><b>Open Web QA</b><small>Local desktop app · MIT License</small></div></div><p>Pages are opened in isolated Chromium sessions. Proxy connections use an upstream endpoint that you provide; the app does not provide a proxy server.</p><div className="about-actions"><a className="text-button" href="https://opensource.org/license/mit" target="_blank" rel="noreferrer">Read the MIT License <ArrowUpRight size={12}/></a><button className="secondary-button" onClick={onBack}>Back to workspace</button></div></article>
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
  const [engineStatus, setEngineStatus] = useState<{ active?: boolean; host?: string; port?: number; upstreamLabel?: string | null; requireUpstream?: boolean; stats?: { connections: number; activeTunnels: number; bytesIn: number; bytesOut: number; blocked?: number } } | null>(null)
  const [engineLoading, setEngineLoading] = useState(false)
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
      if (event.kind === 'worker-update') setWorkerSnapshots(current => { const next = [...current]; next[event.worker.id] = event.worker; return next })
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

  const checkEngineStatus = useCallback(async () => {
    try {
      const status = await window.desktop.invoke('internal:bridge-status')
      setEngineActive(status.active)
      setEngineStatus(status)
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
              {tab === 'advanced' && <div className="tab-panel"><div className="field"><label className="field-label" htmlFor="extra-urls">Additional URLs <span className="optional">One per line</span></label><textarea id="extra-urls" className="plain-input url-list" value={config.urls.join('\n')} onChange={e => update('urls', e.target.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean))} placeholder="https://example.com/page-a\nhttps://example.com/page-b"/></div><div className="field-row"><div className="field flex-1"><label className="field-label" htmlFor="expect-text">Expected page text</label><input id="expect-text" className="plain-input" value={config.expectedText} onChange={e => update('expectedText', e.target.value)} placeholder="Text to confirm after click"/></div><div className="field flex-1"><label className="field-label" htmlFor="expect-url">Expected URL contains</label><input id="expect-url" className="plain-input" value={config.expectedUrl} onChange={e => update('expectedUrl', e.target.value)} placeholder="/download/"/></div></div><label className="check-row"><input type="checkbox" checked={config.scrollQa} onChange={e => update('scrollQa', e.target.checked)}/><span className="check-custom"><Check size={12}/></span><span><b>Viewport and scroll check</b><small>Record viewport size and page height</small></span></label><label className="check-row"><input type="checkbox" checked={config.fullPageScroll} onChange={e => update('fullPageScroll', e.target.checked)}/><span className="check-custom"><Check size={12}/></span><span><b>Full-page scroll sweep</b><small>Scroll down to the page end, then return to the top</small></span></label></div>}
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
                {config.proxy.enabled && <><div className="field-row"><div className="field protocol"><label className="field-label">Protocol</label><select value={config.proxy.protocol} onChange={e => updateProxy('protocol', e.target.value as RunConfig['proxy']['protocol'])}><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks5">SOCKS5</option></select></div><div className="field flex-1"><label className="field-label">Proxy host</label><input className="plain-input" value={config.proxy.host} onChange={e => updateProxy('host', e.target.value)} placeholder="proxy.example.net"/></div><div className="field port"><label className="field-label">Port</label><input className="plain-input" type="number" value={config.proxy.port} onChange={e => updateProxy('port', Number(e.target.value))}/></div></div><div className="field-row"><div className="field flex-1"><label className="field-label">Username <span className="optional">Optional</span></label><input className="plain-input" value={config.proxy.username} onChange={e => updateProxy('username', e.target.value)}/></div><div className="field flex-1"><label className="field-label">Password <span className="optional">Optional</span></label><input className="plain-input" type="password" value={config.proxy.password} onChange={e => updateProxy('password', e.target.value)}/></div></div><div className="proxy-actions"><button className="secondary-button" onClick={() => void checkProxy()}><Activity size={14}/> Check endpoint</button><span>{proxyMessage || 'The app does not provide a proxy server.'}</span></div></>}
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
