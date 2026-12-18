import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronRight, Cpu, Globe2, Info, LayoutDashboard, Moon, Network, Settings2,
  Sun, Users
} from 'lucide-react'
import type { ChangeEvent, Dispatch, SetStateAction } from 'react'
import type { AnalyticsSnapshot, ExitNode, LogEntry, ProxyProfile, RunConfig, WorkerSnapshot } from '../../shared/types'
import { BrandMark, emptyAnalytics } from './ui'
import type { BridgeInfo, ExitNodeStatus, ProxyCheckStatus, Theme } from './ui'
import { AboutScreen } from './screens/AboutScreen'
import { BridgeScreen } from './screens/BridgeScreen'
import type { BridgeTestResult, ExitNodeInput } from './screens/BridgeScreen'
import { Dashboard } from './screens/Dashboard'
import { ProxyManager } from './screens/ProxyManager'
import { SettingsScreen } from './screens/SettingsScreen'
import { WorkerManager } from './screens/WorkerManager'
import { Workspace } from './screens/Workspace'
import { LicenseDialog } from './LicenseDialog'

const defaults: RunConfig = { url: 'https://example.com', urls: [], targetText: 'Download', selector: '', waitSeconds: 2, cycles: 1, retries: 0, workers: 1, expectedText: '', expectedUrl: '', scrollQa: true, fullPageScroll: true, proxyAssignment: 'rotate', proxy: { enabled: false, protocol: 'http', host: '', port: 8080, username: '', password: '' }, proxyProfiles: [], selectedProxyProfileId: 'manual', rateLimitMs: 0, maxQueueDepth: 1000, sessionReuse: false, stickyProxy: false, captureScreenshot: false, exploreMode: false, exploreSeconds: 10, scrollChance: 70, clickChance: 70, vpnExitNodeId: null }
const initialLogs: LogEntry[] = [{ id: 'a', time: new Date().toLocaleTimeString(), level: 'info', message: 'Workspace ready. Configure a page to begin.' }]
const THEME_KEY = 'openwebqa.theme'

type Tab = 'dashboard' | 'workflow' | 'advanced' | 'proxy' | 'proxies' | 'internal-proxy' | 'workers' | 'settings' | 'about'
type WorkspaceTab = 'workflow' | 'advanced' | 'proxy'
type UrlNotice = { ok: boolean; text: string }

const PAGE_META: Record<Tab, { group: string; title: string }> = {
  dashboard: { group: 'Workspace', title: 'Usage dashboard' },
  workflow: { group: 'Automation', title: 'Browser checks' },
  advanced: { group: 'Automation', title: 'Browser checks' },
  proxy: { group: 'Automation', title: 'Browser checks' },
  workers: { group: 'Automation', title: 'Worker manager' },
  proxies: { group: 'Network', title: 'Proxy pool' },
  'internal-proxy': { group: 'Network', title: 'VPN bridge' },
  settings: { group: 'App', title: 'Settings & safety' },
  about: { group: 'App', title: 'About Open Web QA' }
}

function readTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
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
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [tab, setTab] = useState<Tab>('dashboard')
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
  const [engineStatus, setEngineStatus] = useState<BridgeInfo | null>(null)
  const [engineLoading, setEngineLoading] = useState(false)
  const [exitNodeStatuses, setExitNodeStatuses] = useState<Record<string, ExitNodeStatus>>({})
  const [checkingAllExitNodes, setCheckingAllExitNodes] = useState(false)
  const [exitNodeInput, setExitNodeInput] = useState<ExitNodeInput>({ name: '', country: '', city: '', host: '', port: 8080, protocol: 'http', username: '', password: '' })
  const [exitNodeFormError, setExitNodeFormError] = useState('')
  const [exitNodeImportMessage, setExitNodeImportMessage] = useState('')
  const [bridgeTestResult, setBridgeTestResult] = useState<BridgeTestResult>({ state: 'idle', message: '' })
  const [urlNotice, setUrlNotice] = useState<UrlNotice | null>(null)
  const [licenseOpen, setLicenseOpen] = useState(false)
  const exitNodeFileRef = useRef<HTMLInputElement>(null)
  const proxyFileRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLElement>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { window.localStorage.setItem(THEME_KEY, theme) } catch { /* storage unavailable */ }
  }, [theme])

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

  const update = <K extends keyof RunConfig>(key: K, value: RunConfig[K]) => {
    if (key === 'url') setUrlNotice(null)
    setConfig(old => ({ ...old, [key]: value }))
  }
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
      setProxyImportMessage(`${incoming.length} ${incoming.length === 1 ? 'entry' : 'entries'} read; ${addedCount} added.`)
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

  const validateUrl = () => {
    try {
      const parsed = new URL(config.url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only http:// and https:// URLs are supported.')
      const notice = { ok: true, text: `URL looks valid — host ${parsed.host}.` }
      setUrlNotice(notice); setStatus(notice.text)
    } catch (error) {
      const text = error instanceof Error && error.message.startsWith('Only ') ? error.message : 'Enter a valid URL beginning with http:// or https://.'
      setUrlNotice({ ok: false, text }); setStatus(text)
    }
  }

  const run = async () => {
    let parsed: URL
    try {
      parsed = new URL(config.url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only http:// and https:// URLs are supported.')
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith('Only ') ? error.message : 'Enter a valid URL beginning with http:// or https://.'
      setStatus(message); setPhase('error'); setUrlNotice({ ok: false, text: message })
      return
    }
    // Mark the run active before invoking main: run:start resolves only when the run finishes, while progress arrives as events.
    setRunning(true); setPaused(false); setPhase('starting'); setStatus('Starting run…')
    setWorkerSnapshots([])
    setProgress({ current: 0, total: Math.max(1, config.workers) * Math.max(1, config.cycles), url: parsed.href })
    try {
      const result = await window.desktop.startRun(config)
      if (result && result.success === false) {
        setRunning(false); setPaused(false); setActiveWorkers(0)
        const message = result.error || 'Could not start the run.'
        setStatus(message); setPhase('error')
        if (/url/i.test(message)) setUrlNotice({ ok: false, text: message })
      }
    } catch (error) {
      setRunning(false); setPaused(false); setActiveWorkers(0)
      const message = error instanceof Error ? error.message : 'Enter a valid page URL.'
      setStatus(message); setPhase('error')
      setUrlNotice({ ok: false, text: error instanceof TypeError ? 'Enter a valid URL beginning with http:// or https://.' : message })
    }
  }
  const pauseRun = () => { void window.desktop.pauseRun(); setPaused(true); setStatus('Pausing run…') }
  const resumeRun = () => { void window.desktop.resumeRun(); setPaused(false); setStatus('Resuming run…') }
  const stopRun = () => { void window.desktop.stopRun(); setRunning(false); setPaused(false); setActiveWorkers(0); setStatus('Stopping run…') }

  const checkProxy = async () => {
    setProxyMessage('Checking the supplied endpoint…')
    try {
      const result = await window.desktop.checkProxy(config.proxy, config.url)
      setProxyMessage(result.message)
    } catch (error) {
      setProxyMessage(error instanceof Error ? error.message : 'Endpoint check failed.')
    }
  }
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
          const next: Record<string, ExitNodeStatus> = { ...current }
          for (const node of nodes) {
            if (!next[node.id]) next[node.id] = { state: 'unchecked', message: 'Not checked this session' }
            else {
              next[node.id] = {
                ...next[node.id],
                ip: next[node.id].ip ?? node.ip,
                latencyMs: next[node.id].latencyMs ?? node.latencyMs
              }
            }
          }
          return next
        })
      }
    } catch { /* silent */ }
  }

  const addExitNode = async () => {
    const name = exitNodeInput.name.trim()
    const country = exitNodeInput.country.trim()
    const city = exitNodeInput.city.trim()
    const host = exitNodeInput.host.trim()
    const { port, protocol, username, password } = exitNodeInput
    if (!name || !country || !host || !port) { setExitNodeFormError('Node name, country, host, and port are required.'); return }
    if (/\s/.test(host)) { setExitNodeFormError('Host cannot contain spaces.'); return }
    if (!Number.isInteger(port) || port < 1 || port > 65535) { setExitNodeFormError('Port must be between 1 and 65535.'); return }
    setExitNodeFormError('')
    setExitNodeImportMessage('')
    try {
      const res = await window.desktop.invoke('vpn:add-exit-node', {
        id: crypto.randomUUID(), name, country, city, host, port, protocol,
        username: username || '', password: password || '', isHealthy: true
      } as ExitNode)
      if (res.success) {
        setExitNodeInput({ name: '', country: '', city: '', host: '', port: 8080, protocol: 'http', username: '', password: '' })
        setStatus(`Exit node added: ${name}`)
        void loadExitNodes()
        void checkEngineStatus()
      } else {
        setExitNodeFormError(res.error || 'Could not add this exit node.')
      }
    } catch (error) {
      setExitNodeFormError(error instanceof Error ? error.message : 'Could not add this exit node.')
    }
  }

  const removeExitNode = async (id: string) => {
    try {
      const res = await window.desktop.invoke('vpn:remove-exit-node', id)
      if (res.success) {
        if (config.vpnExitNodeId === id) update('vpnExitNodeId', null)
        setExitNodeStatuses(current => { const next = { ...current }; delete next[id]; return next })
        setStatus('Exit node removed.')
        void loadExitNodes()
        void checkEngineStatus()
      } else {
        setStatus(res.error || 'Could not remove this exit node.')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not remove this exit node.')
    }
  }

  const selectExitNode = async (id: string | null) => {
    try {
      const res = await window.desktop.invoke('vpn:select-exit-node', id)
      if (res.success) {
        if (config.vpnExitNodeId !== id) update('vpnExitNodeId', id)
        setExitNodeStatuses(current => {
          const next: Record<string, ExitNodeStatus> = {}
          for (const [key, value] of Object.entries(current)) {
            next[key] = { ...value, message: value.message === 'Active exit node' ? 'Not checked this session' : value.message }
          }
          return next
        })
        const node = id ? (engineStatus?.exitNodes ?? []).find(n => n.id === id) : null
        setStatus(node ? `Active exit node: ${node.name}${node.country ? ` (${node.country})` : ''}.` : 'Switched to the saved profile / direct route.')
        void checkEngineStatus()
      } else {
        setStatus(res.error || 'Could not select this exit node.')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not select this exit node.')
    }
  }

  const testExitNode = async (id: string) => {
    setExitNodeStatuses(current => ({ ...current, [id]: { state: 'checking', message: 'Probing exit IP…' } }))
    try {
      const res = await window.desktop.invoke('vpn:test-exit-node', id)
      setExitNodeStatuses(current => ({
        ...current,
        [id]: {
          state: res.ok ? 'working' : 'failed',
          message: res.message || (res.ip ? `Exit IP: ${res.ip}` : 'Could not reach this proxy.'),
          latencyMs: res.latencyMs ?? undefined,
          ip: res.ip ?? undefined,
          checkedAt: new Date().toLocaleTimeString()
        }
      }))
      setStatus(res.ok ? `Exit node live — exit IP ${res.ip}${res.latencyMs != null ? ` · ${res.latencyMs} ms` : ''}.` : `Exit node test failed: ${res.message || 'unreachable'}`)
      void loadExitNodes()
    } catch (error) {
      setExitNodeStatuses(current => ({ ...current, [id]: { state: 'failed', message: error instanceof Error ? error.message : 'Test failed.', checkedAt: new Date().toLocaleTimeString() } }))
      setStatus('Exit node test failed.')
    }
  }

  const checkAllExitNodes = async () => {
    if (checkingAllExitNodes) return
    setCheckingAllExitNodes(true)
    try {
      const nodes = engineStatus?.exitNodes ?? []
      if (nodes.length === 0) { setStatus('There are no exit nodes to test.'); return }
      for (const node of nodes) setExitNodeStatuses(current => ({ ...current, [node.id]: { state: 'checking', message: 'Probing exit IP…' } }))
      const res = await window.desktop.invoke('vpn:health-check-all-exit-nodes')
      if (res.ok) {
        for (const result of res.results) {
          setExitNodeStatuses(current => ({
            ...current,
            [result.id]: {
              state: result.ok ? 'working' : 'failed',
              message: result.message || (result.ip ? `Exit IP: ${result.ip}` : 'Could not reach this proxy.'),
              latencyMs: result.latencyMs ?? undefined,
              ip: result.ip ?? undefined,
              checkedAt: new Date().toLocaleTimeString()
            }
          }))
        }
        setStatus(`${nodes.length} exit node${nodes.length === 1 ? '' : 's'} tested.`)
      } else {
        setStatus(res.message || 'Could not test exit nodes.')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not test exit nodes.')
    } finally {
      setCheckingAllExitNodes(false)
    }
  }

  const importExitNodeList = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setExitNodeFormError('')
    try {
      const text = await file.text()
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#') && !line.startsWith('//'))
      let added = 0
      let skipped = 0
      for (const line of lines) {
        const fields = line.split(':')
        const host = fields[0]?.trim()
        const port = Number(fields[1])
        const hasCredentials = fields.length >= 4
        const username = hasCredentials ? fields[2] ?? '' : ''
        const password = hasCredentials ? fields.slice(3).join(':') : ''
        if (!host || (fields.length !== 2 && fields.length < 4) || !Number.isInteger(port) || port < 1 || port > 65535) { skipped++; continue }
        try {
          const res = await window.desktop.invoke('vpn:add-exit-node', {
            id: crypto.randomUUID(), name: `${host}:${port}`, country: '', city: '', host, port, protocol: 'http', username, password, isHealthy: true
          } as ExitNode)
          if (res.success) added++
          else skipped++
        } catch { skipped++ }
      }
      setExitNodeImportMessage(lines.length
        ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'} read; ${added} ${added === 1 ? 'node' : 'nodes'} added${skipped ? `, ${skipped} skipped` : ''}.`
        : 'The file did not contain any host:port entries.')
      if (added > 0) {
        setStatus(`${added} exit node${added === 1 ? '' : 's'} imported.`)
        void loadExitNodes()
        void checkEngineStatus()
      }
    } catch (error) {
      setExitNodeImportMessage(error instanceof Error ? error.message : 'Could not read the exit node list.')
    } finally {
      event.target.value = ''
    }
  }

  const checkEngineStatus = useCallback(async () => {
    try {
      const status = await window.desktop.invoke('internal:bridge-status')
      setEngineActive(Boolean(status.active))
      setEngineStatus(status as BridgeInfo)
      void loadExitNodes()
      return status as BridgeInfo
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

  // The main process starts every launch with no exit node selected, while the saved setting still names one. Re-apply
  // it once settings are loaded so the VPN bridge and the Run route card agree after a restart.
  useEffect(() => {
    if (!settingsLoaded || !config.vpnExitNodeId) return
    void window.desktop.invoke('vpn:select-exit-node', config.vpnExitNodeId).then(() => checkEngineStatus()).catch(() => undefined)
    // Only on first load; later selections go through selectExitNode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoaded])

  useEffect(() => {
    void checkEngineStatus()
    const interval = setInterval(() => {
      if (tab === 'internal-proxy' || engineActive) void checkEngineStatus()
    }, 2000)
    return () => clearInterval(interval)
  }, [checkEngineStatus, tab, engineActive])

  const toggleEngine = useCallback(async () => {
    setEngineLoading(true)
    try {
      const result = await window.desktop.invoke('internal:toggle-bridge', !engineActive)
      const nextStatus = await checkEngineStatus()
      if (!result.success) {
        setBridgeTestResult({ state: 'failed', message: result.error || 'Bridge could not start.' })
        setStatus(`Bridge error: ${result.error || 'Unknown'}`)
      } else {
        setBridgeTestResult({ state: 'idle', message: '' })
        setStatus(!engineActive
          ? `Internal bridge started on ${nextStatus?.host || '127.0.0.1'}:${nextStatus?.port || 8899}`
          : 'Internal bridge stopped.')
      }
    } catch (error) {
      setBridgeTestResult({ state: 'failed', message: error instanceof Error ? error.message : 'Bridge error.' })
      setStatus(`Bridge error: ${String(error)}`)
    } finally {
      setEngineLoading(false)
    }
  }, [engineActive, checkEngineStatus])

  const testBridge = useCallback(async () => {
    setBridgeTestResult({ state: 'testing', message: 'Testing the bridge exit IP and latency…' })
    try {
      const res = await window.desktop.invoke('internal:bridge-test')
      const ok = Boolean(res?.ok)
      const detail = res?.message || (ok ? 'Bridge is reachable.' : 'Bridge test failed. Is the bridge running?')
      const timing = ok && res?.latencyMs != null ? `${detail} · ${res.latencyMs} ms` : detail
      setBridgeTestResult({ state: ok ? 'ok' : 'failed', message: timing })
      setStatus(timing)
    } catch {
      const message = 'Bridge test failed. Is the bridge running?'
      setBridgeTestResult({ state: 'failed', message })
      setStatus(message)
    }
  }, [])

  const toggleRequireUpstream = useCallback(async (checked: boolean) => {
    try {
      const res = await window.desktop.invoke('internal:bridge-set-require-upstream', checked)
      if (!res?.success) setStatus('Could not update the fail-closed setting.')
      await checkEngineStatus()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not update the fail-closed setting.')
    }
  }, [checkEngineStatus])

  const updateExitNodeInput: Dispatch<SetStateAction<ExitNodeInput>> = (value) => {
    setExitNodeFormError('')
    setExitNodeInput(value)
  }

  const exportLogs = () => {
    const blob = new Blob([logs.map(log => `[${log.time}] ${log.level.toUpperCase()}  ${log.message}`).join('\n')], { type: 'text/plain' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `open-web-qa-${new Date().toISOString().slice(0, 10)}.log`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const workspaceTab: WorkspaceTab = tab === 'advanced' ? 'advanced' : tab === 'proxy' ? 'proxy' : 'workflow'
  const page = PAGE_META[tab]
  const enginePort = engineStatus?.port || 8899
  const routeLabel = engineStatus?.currentExitNode?.name || engineStatus?.upstreamLabel || 'Direct'

  const openTab = (next: Tab) => {
    setTab(next)
    contentRef.current?.scrollTo({ top: 0 })
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <button type="button" className="brand" onClick={() => openTab('dashboard')} aria-label="Open Web QA dashboard">
        <span className="brand-mark"><BrandMark/></span>
        <span className="brand-text"><b>Open Web QA</b><small>LOCAL QA WORKSPACE</small></span>
      </button>

      <div className="nav-label">Workspace</div>
      <nav className="side-nav" aria-label="Primary navigation">
        <button type="button" className={`nav-item${tab === 'dashboard' ? ' active' : ''}`} aria-current={tab === 'dashboard' ? 'page' : undefined} onClick={() => openTab('dashboard')}>
          <LayoutDashboard size={17}/><span className="nav-text">Dashboard</span>
        </button>
        <button type="button" className={`nav-item${['workflow', 'advanced', 'proxy'].includes(tab) ? ' active' : ''}`} aria-current={['workflow', 'advanced', 'proxy'].includes(tab) ? 'page' : undefined} onClick={() => openTab('workflow')}>
          <Globe2 size={17}/><span className="nav-text">Browser checks</span>
        </button>
        <button type="button" className={`nav-item${tab === 'workers' ? ' active' : ''}`} aria-current={tab === 'workers' ? 'page' : undefined} onClick={() => openTab('workers')}>
          <Users size={17}/><span className="nav-text">Workers</span><i className="nav-badge">{activeWorkers || workerSnapshots.length || 0}</i>
        </button>
      </nav>

      <div className="nav-label">Network</div>
      <nav className="side-nav" aria-label="Network navigation">
        <button type="button" className={`nav-item${tab === 'proxies' ? ' active' : ''}`} aria-current={tab === 'proxies' ? 'page' : undefined} onClick={() => openTab('proxies')}>
          <Network size={17}/><span className="nav-text">Proxy pool</span><i className="nav-badge">{config.proxyProfiles.length}</i>
        </button>
        <button type="button" className={`nav-item${tab === 'internal-proxy' ? ' active' : ''}`} aria-current={tab === 'internal-proxy' ? 'page' : undefined} onClick={() => openTab('internal-proxy')}>
          <Cpu size={17}/><span className="nav-text">VPN bridge</span><i className={`nav-badge ${engineActive ? 'on' : 'off'}`}>{engineActive ? 'ON' : 'OFF'}</i>
        </button>
      </nav>

      <div className="side-spacer"/>

      <button type="button" className={`side-bridge${engineActive ? ' is-on' : ''}`} onClick={() => openTab('internal-proxy')} title="Open VPN bridge">
        <span className="side-bridge-top"><i className="mini-dot"/><b>{engineActive ? 'Bridge online' : 'Bridge offline'}</b><span className="mini-port">{enginePort}</span></span>
        <span className="side-bridge-route"><span>Active route</span><b title={engineActive ? routeLabel : 'Bridge stopped'}>{engineActive ? routeLabel : 'Stopped'}</b></span>
      </button>

      <div className="side-foot">
        <div className="side-label">Preferences</div>
        <button type="button" className={`nav-item${tab === 'settings' ? ' active' : ''}`} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => openTab('settings')}>
          <Settings2 size={17}/><span className="nav-text">Settings &amp; safety</span>
        </button>
        <button type="button" className={`nav-item${tab === 'about' ? ' active' : ''}`} aria-current={tab === 'about' ? 'page' : undefined} onClick={() => openTab('about')}>
          <Info size={17}/><span className="nav-text">About</span>
        </button>
        <div className="side-license"><i/><span>Free &amp; open source</span><span className="side-version">v0.1.19</span></div>
      </div>
    </aside>

    <div className="main">
      <header className="topbar">
        <div className="topbar-crumb" aria-label={`${page.group}: ${page.title}`}>
          <span className="crumb-root">Open Web QA</span><ChevronRight size={13}/><span>{page.group}</span><ChevronRight size={13}/><b>{page.title}</b>
        </div>
        <div className="topbar-actions">
          <button type="button" className={`bridge-chip${engineActive ? ' is-on' : ''}`} onClick={() => openTab('internal-proxy')} title={engineActive ? `Open VPN bridge — active route: ${routeLabel}` : 'Open VPN bridge'}>
            <i className="dot"/><span>{engineActive ? `Bridge online · ${routeLabel}` : 'Bridge offline'}</span>
          </button>
          <span className="top-sep"/>
          <button type="button" className="icon-button" title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} aria-label="Toggle color theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
          </button>
          <button type="button" className={`icon-button${tab === 'about' ? ' is-active' : ''}`} title="About Open Web QA" aria-label="About Open Web QA" onClick={() => openTab('about')}>
            <Info size={17}/>
          </button>
        </div>
      </header>

      <main className="content" ref={contentRef} onScroll={updateBounds}>
        <div className="content-inner">
          {tab === 'dashboard' && <Dashboard analytics={analytics} activeWorkers={activeWorkers} engineActive={engineActive} onOpenChecks={() => openTab('workflow')} onOpenWorkers={() => openTab('workers')}/>}
          {tab === 'workers' && <WorkerManager workers={workerSnapshots} activeCount={activeWorkers} onOpenChecks={() => openTab('workflow')}/>}
          {tab === 'proxies' && <ProxyManager profiles={config.proxyProfiles} selectedProfileId={config.selectedProxyProfileId} statuses={proxyStatuses} checkingAll={checkingProxyList} onImport={() => proxyFileRef.current?.click()} onCheck={profile => void checkProxyProfile(profile)} onCheckSelected={ids => void checkSelectedProxies(ids)} onSetSelected={selectProxyProfile} onRemove={removeProxyProfile}/>}
          {tab === 'internal-proxy' && <BridgeScreen
            engineActive={engineActive}
            engineStatus={engineStatus}
            engineLoading={engineLoading}
            config={config}
            exitNodeStatuses={exitNodeStatuses}
            checkingAllExitNodes={checkingAllExitNodes}
            exitNodeInput={exitNodeInput}
            setExitNodeInput={updateExitNodeInput}
            exitNodeFormError={exitNodeFormError}
            exitNodeImportMessage={exitNodeImportMessage}
            bridgeTestResult={bridgeTestResult}
            onToggleEngine={() => void toggleEngine()}
            onSelectProfile={selectProxyProfile}
            onToggleRequireUpstream={checked => void toggleRequireUpstream(checked)}
            onTestBridge={() => void testBridge()}
            onCheckAllExitNodes={() => void checkAllExitNodes()}
            onAddExitNode={() => void addExitNode()}
            onImportExitNodes={() => exitNodeFileRef.current?.click()}
            onSelectExitNode={id => void selectExitNode(id)}
            onTestExitNode={id => void testExitNode(id)}
            onRemoveExitNode={id => void removeExitNode(id)}
          />}
          {tab === 'settings' && <SettingsScreen theme={theme} onThemeChange={setTheme}/>}
          {tab === 'about' && <AboutScreen onBack={() => openTab('workflow')} onOpenLicense={() => setLicenseOpen(true)}/>}
          {['workflow', 'advanced', 'proxy'].includes(tab) && <Workspace
            config={config}
            tab={workspaceTab}
            running={running}
            paused={paused}
            phase={phase}
            status={status}
            progress={progress}
            activeWorkers={activeWorkers}
            workerSnapshots={workerSnapshots}
            logs={logs}
            engineStatus={engineStatus}
            stageRef={stageRef}
            proxyMessage={proxyMessage}
            proxyImportMessage={proxyImportMessage}
            urlNotice={urlNotice}
            update={update}
            updateProxy={updateProxy}
            onTabChange={next => setTab(next)}
            onSelectProfile={selectProxyProfile}
            onValidateUrl={validateUrl}
            onRun={() => void run()}
            onPause={pauseRun}
            onResume={resumeRun}
            onStop={stopRun}
            onCheckProxy={() => void checkProxy()}
            onImportProxyClick={() => proxyFileRef.current?.click()}
            onExportLogs={exportLogs}
            onClearLogs={() => setLogs([])}
            onOpenProxies={() => openTab('proxies')}
            onOpenBridge={() => openTab('internal-proxy')}
            onOpenSettings={() => openTab('settings')}
            onOpenWorkers={() => openTab('workers')}
            onOpenLicense={() => setLicenseOpen(true)}
          />}
        </div>
      </main>
    </div>

    <input ref={proxyFileRef} className="hidden-file-input" type="file" accept=".txt,text/plain" onChange={event => void importProxyFile(event)} aria-hidden="true" tabIndex={-1}/>
    <input ref={exitNodeFileRef} className="hidden-file-input" type="file" accept=".txt,text/plain" onChange={event => void importExitNodeList(event)} aria-hidden="true" tabIndex={-1}/>
    {licenseOpen && <LicenseDialog onClose={() => setLicenseOpen(false)}/>}
  </div>
}

export default App
