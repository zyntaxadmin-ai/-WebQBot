import type { RefObject } from 'react'
import { Activity, ArrowRight, ArrowUpRight, Clock3, Download, Globe2, Layers3, LockKeyhole, Network, Pause, Play, RefreshCw, Search, ShieldCheck, Square, Upload, Users, WifiOff } from 'lucide-react'
import type { ExitNode, LogEntry, ProxyProfile, RunConfig, WorkerSnapshot } from '../../../shared/types'
import { CheckOption, PageHead, SwitchRow } from '../ui'
import type { BridgeInfo } from '../ui'

type WorkspaceTab = 'workflow' | 'advanced' | 'proxy'
type UpdateConfig = <K extends keyof RunConfig>(key: K, value: RunConfig[K]) => void
type UpdateProxy = <K extends keyof RunConfig['proxy']>(key: K, value: RunConfig['proxy'][K]) => void

type RouteInfo = { kind: 'exit' | 'proxy' | 'direct'; title: string; meta: string; warning?: string }

function getRunRoute(config: RunConfig, engineStatus: BridgeInfo | null): RouteInfo {
  if (config.vpnExitNodeId) {
    if (!engineStatus) return { kind: 'direct', title: 'Loading route…', meta: 'Checking the selected exit node.' }
    const node: ExitNode | undefined = engineStatus.exitNodes?.find(item => item.id === config.vpnExitNodeId)
    if (node) return { kind: 'exit', title: node.name, meta: `${[node.country, node.city].filter(Boolean).join(' · ') || 'Region not set'} · ${node.protocol.toUpperCase()} ${node.host}:${node.port}` }
    return { kind: 'direct', title: 'Exit node unavailable', meta: 'The selected exit node is no longer in the list.', warning: 'A run will stop with an error instead of silently using this computer’s IP. Select another exit node.' }
  }
  if (!config.proxy.enabled) {
    return {
      kind: 'direct', title: 'Direct connection', meta: 'No proxy or exit node is active for new runs.',
      warning: config.proxyProfiles.length ? 'Saved proxy profiles exist, but “Use an upstream proxy” is off. New runs would connect from this computer’s IP.' : undefined
    }
  }
  if (config.proxyAssignment === 'shared') {
    const profile: ProxyProfile | undefined = config.proxyProfiles.find(item => item.id === config.selectedProxyProfileId)
    if (profile) return { kind: 'proxy', title: profile.name, meta: `Shared profile · ${profile.proxy.protocol.toUpperCase()} ${profile.proxy.host}:${profile.proxy.port}` }
    if (config.proxy.host.trim() && config.proxy.port) return { kind: 'proxy', title: 'Manual proxy', meta: `${config.proxy.protocol.toUpperCase()} ${config.proxy.host}:${config.proxy.port}` }
    return { kind: 'direct', title: 'No proxy endpoint', meta: 'Enter a proxy host and port in Proxy settings.' }
  }
  const manual = config.selectedProxyProfileId === 'manual' && Boolean(config.proxy.host.trim()) && Boolean(config.proxy.port)
  const count = config.proxyProfiles.length + (manual ? 1 : 0)
  if (!count) return { kind: 'direct', title: 'No proxy endpoint', meta: 'Import or enter a proxy endpoint in Proxy settings.' }
  if (count === 1) {
    const profile = config.proxyProfiles[0]
    if (profile) return { kind: 'proxy', title: profile.name, meta: `Rotating pool · ${profile.proxy.protocol.toUpperCase()} ${profile.proxy.host}:${profile.proxy.port}` }
    return { kind: 'proxy', title: 'Manual proxy', meta: `Rotating pool · ${config.proxy.protocol.toUpperCase()} ${config.proxy.host}:${config.proxy.port}` }
  }
  return { kind: 'proxy', title: `Rotating pool · ${count} endpoints`, meta: 'Each page check takes the next saved proxy.' }
}

export function Workspace({
  config, tab, running, paused, phase, status, progress, activeWorkers, workerSnapshots, logs, engineStatus, stageRef,
  proxyMessage, proxyImportMessage, urlNotice, update, updateProxy, onTabChange, onSelectProfile, onValidateUrl, onRun, onPause, onResume, onStop,
  onCheckProxy, onImportProxyClick, onExportLogs, onClearLogs, onOpenProxies, onOpenBridge, onOpenSettings, onOpenWorkers, onOpenLicense
}: {
  config: RunConfig; tab: WorkspaceTab; running: boolean; paused: boolean; phase: string; status: string
  progress: { current: number; total: number; url: string }; activeWorkers: number; workerSnapshots: WorkerSnapshot[]; logs: LogEntry[]
  engineStatus: BridgeInfo | null; stageRef: RefObject<HTMLDivElement>
  proxyMessage: string; proxyImportMessage: string; urlNotice: { ok: boolean; text: string } | null
  update: UpdateConfig; updateProxy: UpdateProxy; onTabChange: (tab: WorkspaceTab) => void; onSelectProfile: (id: string) => void; onValidateUrl: () => void
  onRun: () => void; onPause: () => void; onResume: () => void; onStop: () => void; onCheckProxy: () => void
  onImportProxyClick: () => void; onExportLogs: () => void; onClearLogs: () => void
  onOpenProxies: () => void; onOpenBridge: () => void; onOpenSettings: () => void; onOpenWorkers: () => void; onOpenLicense: () => void
}) {
  const pct = Math.min(100, Math.round((progress.current / Math.max(1, progress.total)) * 100))
  const route = getRunRoute(config, engineStatus)
  const stateClass = running ? (paused ? 'paused' : 'active') : phase === 'complete' ? 'done' : phase === 'error' ? 'error' : ''
  const runTitle = running ? (paused ? 'Paused' : 'In progress') : phase === 'complete' ? 'Completed' : phase === 'error' ? 'Needs attention' : phase === 'stopped' ? 'Stopped' : 'Ready to run'

  return <>
    <PageHead eyebrow="AUTOMATION STUDIO" title="Run a browser check" description="Point workers at a page, verify what it does, and watch each run unfold.">
      <span className="soft-badge"><ShieldCheck size={14}/> Isolated session</span>
    </PageHead>

    <div className="workspace-grid">
      <div className="workspace-main">
        <section className="card setup-card">
          <div className="card-title-row">
            <div className="title-with-icon"><span className="icon-chip blue"><Globe2 size={16}/></span><div><span className="card-kicker">SETUP</span><h3>Page setup</h3><p>Choose the page and a target to inspect.</p></div></div>
            <span className="step-badge">01</span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="url">Website URL</label>
            <div className="url-field">
              <span className="url-prefix"><LockKeyhole size={14}/></span>
              <input id="url" value={config.url} onChange={event => update('url', event.target.value)} placeholder="https://example.com" spellCheck={false}/>
              <button type="button" className="icon-button" title="Validate URL" aria-label="Validate URL" onClick={onValidateUrl}><ArrowRight size={15}/></button>
            </div>
            {urlNotice && <p className={`url-notice ${urlNotice.ok ? 'ok' : 'bad'}`} role="status">{urlNotice.text}</p>}
          </div>

          <div className="form-grid fields-target">
            <div className="field"><label className="field-label" htmlFor="target">Target button text</label><div className="input-wrap"><Search size={15}/><input id="target" value={config.targetText} onChange={event => update('targetText', event.target.value)} placeholder="e.g. Download"/></div></div>
            <div className="field"><label className="field-label" htmlFor="wait">Wait before check</label><div className="input-wrap"><Clock3 size={15}/><input id="wait" type="number" min="0" value={config.waitSeconds} onChange={event => update('waitSeconds', Math.max(0, Number(event.target.value)))}/><span className="unit">sec</span></div></div>
          </div>

          <div className="form-grid fields-four">
            <div className="field"><label className="field-label" htmlFor="selector">CSS selector <span className="optional">Optional</span></label><input id="selector" className="plain-input" value={config.selector} onChange={event => update('selector', event.target.value)} placeholder="button[data-testid]"/></div>
            <div className="field"><label className="field-label" htmlFor="cycles">Cycles</label><div className="input-wrap"><RefreshCw size={14}/><input id="cycles" type="number" min="1" value={config.cycles} onChange={event => update('cycles', Math.max(1, Number(event.target.value)))}/></div></div>
            <div className="field"><label className="field-label" htmlFor="retries">Retries</label><div className="input-wrap"><RefreshCw size={14}/><input id="retries" type="number" min="0" value={config.retries} onChange={event => update('retries', Math.max(0, Number(event.target.value)))}/></div></div>
            <div className="field"><label className="field-label" htmlFor="workers">Workers</label><div className="input-wrap"><Layers3 size={14}/><input id="workers" type="number" min="1" value={config.workers} onChange={event => update('workers', Math.max(1, Number(event.target.value)))}/></div></div>
          </div>

          <div className="tabs-row">
            <div className="seg-tabs" role="tablist" aria-label="Check configuration sections">
              <button type="button" role="tab" aria-selected={tab === 'workflow'} className={tab === 'workflow' ? 'tab active' : 'tab'} onClick={() => onTabChange('workflow')}>Workflow</button>
              <button type="button" role="tab" aria-selected={tab === 'advanced'} className={tab === 'advanced' ? 'tab active' : 'tab'} onClick={() => onTabChange('advanced')}>Advanced checks</button>
              <button type="button" role="tab" aria-selected={tab === 'proxy'} className={tab === 'proxy' ? 'tab active' : 'tab'} onClick={() => onTabChange('proxy')}>Proxy</button>
            </div>
            <span className="autosave-note">Changes save automatically</span>
          </div>

          {tab === 'workflow' && <div className="tab-panel" role="tabpanel">
            <p className="panel-hint">A worker opens the page, waits, scrolls through it, and looks for the target text or CSS selector. Use <b>Advanced checks</b> for assertions, exploration, and queue limits.</p>
          </div>}

          {tab === 'advanced' && <div className="tab-panel panel-stack" role="tabpanel">
            <div className="panel-group">
              <div className="panel-group-title">Scope &amp; assertions</div>
              <div className="field"><label className="field-label" htmlFor="extra-urls">Additional URLs <span className="optional">One per line</span></label><textarea id="extra-urls" className="plain-input url-list" value={config.urls.join('\n')} onChange={event => update('urls', event.target.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean))} placeholder={'https://example.com/page-a\nhttps://example.com/page-b'}/></div>
              <div className="form-grid two">
                <div className="field"><label className="field-label" htmlFor="expect-text">Expected page text</label><input id="expect-text" className="plain-input" value={config.expectedText} onChange={event => update('expectedText', event.target.value)} placeholder="Text to confirm after click"/></div>
                <div className="field"><label className="field-label" htmlFor="expect-url">Expected URL contains</label><input id="expect-url" className="plain-input" value={config.expectedUrl} onChange={event => update('expectedUrl', event.target.value)} placeholder="/download/"/></div>
              </div>
              <div className="option-pair">
                <CheckOption checked={config.scrollQa} onChange={checked => update('scrollQa', checked)} label="Viewport and scroll check" description="Record viewport size and page height."/>
                <CheckOption checked={config.fullPageScroll} onChange={checked => update('fullPageScroll', checked)} label="Full-page scroll sweep" description="Scroll to the page end, then return to the top."/>
              </div>
            </div>

            <div className="panel-group">
              <div className="panel-group-title">Random exploration</div>
              <SwitchRow checked={config.exploreMode} onChange={checked => update('exploreMode', checked)} label="Random exploration mode" description="Worker randomly scrolls and clicks for the exploration time."/>
              <div className="form-grid fields-three">
                <div className="field"><label className="field-label" htmlFor="explore-seconds">Explore seconds</label><div className="input-wrap"><input id="explore-seconds" type="number" min="0" value={config.exploreSeconds} onChange={event => update('exploreSeconds', Math.max(0, Number(event.target.value)))}/><span className="unit">sec</span></div></div>
                <div className="field"><label className="field-label" htmlFor="scroll-chance">Scroll chance</label><div className="input-wrap"><input id="scroll-chance" type="number" min="0" max="100" value={config.scrollChance} onChange={event => update('scrollChance', Math.max(0, Math.min(100, Number(event.target.value))))}/><span className="unit">%</span></div></div>
                <div className="field"><label className="field-label" htmlFor="click-chance">Click chance</label><div className="input-wrap"><input id="click-chance" type="number" min="0" max="100" value={config.clickChance} onChange={event => update('clickChance', Math.max(0, Math.min(100, Number(event.target.value))))}/><span className="unit">%</span></div></div>
              </div>
            </div>

            <div className="panel-group">
              <div className="panel-group-title">Queue &amp; sessions</div>
              <div className="form-grid fields-two-even">
                <div className="field"><label className="field-label" htmlFor="rate-limit">Per-domain rate limit <span className="optional">Optional</span></label><div className="input-wrap"><input id="rate-limit" type="number" min="0" value={config.rateLimitMs} onChange={event => update('rateLimitMs', Math.max(0, Number(event.target.value)))}/><span className="unit">ms</span></div><small className="field-help">Minimum gap between page loads to the same domain. 0 = no delay.</small></div>
                <div className="field"><label className="field-label" htmlFor="max-queue-depth">Max queue depth</label><div className="input-wrap"><input id="max-queue-depth" type="number" min="1" value={config.maxQueueDepth} onChange={event => update('maxQueueDepth', Math.max(1, Number(event.target.value)))}/></div><small className="field-help">Backpressure limit before new jobs are rejected.</small></div>
              </div>
              <div className="option-stack">
                <SwitchRow checked={config.sessionReuse} onChange={checked => update('sessionReuse', checked)} label="Reuse worker sessions across runs" description="Reduces memory churn; each session is wiped before every job."/>
                <SwitchRow checked={config.stickyProxy} onChange={checked => update('stickyProxy', checked)} label="Sticky proxy per worker" description="Assign one proxy to each worker for stateful flows instead of rotating per page."/>
                <SwitchRow checked={config.captureScreenshot} onChange={checked => update('captureScreenshot', checked)} label="Capture screenshot on failure" description="Saves a page screenshot when a check fails (saved locally)."/>
              </div>
            </div>
          </div>}

          {tab === 'proxy' && <div className="tab-panel panel-stack" role="tabpanel">
            <div className="proxy-topline">
              <div className="field"><label className="field-label" htmlFor="proxy-profile">Proxy profile</label><select id="proxy-profile" className="select-input" value={config.selectedProxyProfileId} onChange={event => onSelectProfile(event.target.value)}><option value="manual">Manual settings</option>{config.proxyProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></div>
              <button type="button" className="secondary-button" onClick={onImportProxyClick}><Upload size={14}/> Import list</button>
              <button type="button" className="text-link inline-link" onClick={onOpenProxies}>Manage pool <ArrowRight size={13}/></button>
            </div>
            {proxyImportMessage && <p className="form-info">{proxyImportMessage}</p>}
            {config.proxyProfiles.length > 0 && <p className="form-info subtle">{config.proxyProfiles.length} saved proxy profiles. Passwords are encrypted in local settings.</p>}

            <div className="field"><label className="field-label" htmlFor="proxy-assignment">Worker proxy assignment</label><select id="proxy-assignment" className="select-input" value={config.proxyAssignment} onChange={event => update('proxyAssignment', event.target.value as RunConfig['proxyAssignment'])}><option value="rotate">Rotate through all saved proxies (shared pool)</option><option value="shared">Use the selected profile for all workers</option></select><small className="field-help">{config.proxyAssignment === 'rotate' ? 'All workers share the saved proxy pool. Each page check takes the next proxy, so every saved proxy is used even with fewer workers (20 proxies, 10 workers: all 20 are used). A retry moves on to a different proxy.' : 'All workers will share the currently selected proxy endpoint.'} Your provider controls whether endpoints have distinct exit IPs.</small></div>

            <div className="switch-box"><SwitchRow checked={config.proxy.enabled} onChange={checked => updateProxy('enabled', checked)} label="Use an upstream proxy" description="Requires an endpoint from your proxy provider or a saved exit node."/></div>

            {config.proxy.enabled && <>
              <div className="form-grid fields-proxy">
                <div className="field"><label className="field-label" htmlFor="proxy-protocol">Protocol</label><select id="proxy-protocol" className="select-input" value={config.proxy.protocol} onChange={event => updateProxy('protocol', event.target.value as RunConfig['proxy']['protocol'])}><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks5">SOCKS5</option></select></div>
                <div className="field"><label className="field-label" htmlFor="proxy-host">Proxy host</label><input id="proxy-host" className="plain-input" value={config.proxy.host} onChange={event => updateProxy('host', event.target.value)} placeholder="proxy.example.net"/></div>
                <div className="field"><label className="field-label" htmlFor="proxy-port">Port</label><input id="proxy-port" className="plain-input" type="number" value={config.proxy.port} onChange={event => updateProxy('port', Number(event.target.value))}/></div>
              </div>
              <div className="form-grid two">
                <div className="field"><label className="field-label" htmlFor="proxy-user">Username <span className="optional">Optional</span></label><input id="proxy-user" className="plain-input" value={config.proxy.username} onChange={event => updateProxy('username', event.target.value)}/></div>
                <div className="field"><label className="field-label" htmlFor="proxy-pass">Password <span className="optional">Optional</span></label><input id="proxy-pass" className="plain-input" type="password" value={config.proxy.password} onChange={event => updateProxy('password', event.target.value)}/></div>
              </div>
              <div className="check-endpoint-row">
                <button type="button" className="secondary-button" onClick={onCheckProxy}><Activity size={14}/> Check endpoint</button>
                <span className="inline-message">{proxyMessage || 'Checks load the Website URL through this supplied endpoint once.'}</span>
              </div>
            </>}

            <div className="bridge-callout">
              <span className="callout-icon"><ShieldCheck size={17}/></span>
              <div><b>Free multi-exit routing</b><p>Select a free public exit node in the VPN bridge to route the bridge and new runs through a different country.</p></div>
              <button type="button" className="secondary-button" onClick={onOpenBridge}>Open VPN bridge <ArrowRight size={13}/></button>
            </div>
          </div>}

          <div className="card-footer">
            <span><ShieldCheck size={14}/> Restricted targets are skipped</span>
            <button type="button" className="text-link" onClick={onOpenSettings}>Safety details <ArrowUpRight size={13}/></button>
          </div>
        </section>

        <section className="card browser-card">
          <div className="card-title-row browser-head">
            <div><span className="card-kicker">LIVE PREVIEW</span><h3>Live browser</h3><p>{progress.url || 'Page preview appears here when a run starts.'}</p></div>
            <span className={`status-chip ${running ? 'working' : 'unchecked'}`}><i className="dot"/>{running ? `${activeWorkers || 1} WORKER${activeWorkers === 1 || !activeWorkers ? '' : 'S'} ACTIVE` : 'SESSION IDLE'}</span>
          </div>
          <div className="browser-stage" ref={stageRef}>
            {running && workerSnapshots.length ? <div className="worker-lanes">
              {workerSnapshots.map(snapshot => <section className="worker-tile" key={snapshot.id}>
                <header className="worker-label"><b>Worker {snapshot.id + 1}</b><span title={snapshot.url || undefined}>{snapshot.url || (progress.url ? (() => { try { return new URL(progress.url).host } catch { return progress.url } })() : 'Waiting for a page')}</span></header>
                <div className="worker-viewport" data-worker-view={snapshot.id}>
                  <div className="worker-placeholder"><Globe2 size={20}/><small>{snapshot.lastResult || snapshot.status}</small></div>
                </div>
              </section>)}
            </div> : <div className="stage-placeholder">
              <span className="stage-illustration"><Globe2 size={27}/></span>
              <b>Browser viewport</b>
              <span className="stage-status">{status}</span>
              <small>Configure a page and start a run to watch worker sessions here.</small>
            </div>}
          </div>
        </section>
      </div>

      <aside className="workspace-side">
        <section className="card run-card">
          <div className="run-top">
            <div><span className="card-kicker">CURRENT RUN</span><div className="run-status"><span className={`status-dot ${stateClass}`}/><h3>{runTitle}</h3></div></div>
            <button type="button" className="icon-button" title="Open worker manager" aria-label="Open worker manager" onClick={onOpenWorkers}><Users size={16}/></button>
          </div>
          <div className="progress-copy"><span>Check progress</span><b>{progress.current || 0} <small>/ {progress.total || 1}</small></b></div>
          <div className="progress-track"><i style={{ width: `${running || phase === 'complete' ? pct : 0}%` }}/></div>
          <div className="run-meta">
            <span><Layers3 size={14}/> {config.cycles} {config.cycles === 1 ? 'cycle' : 'cycles'}</span>
            <span><Clock3 size={14}/> {config.waitSeconds}s wait</span>
            <span><RefreshCw size={14}/> {config.retries} {config.retries === 1 ? 'retry' : 'retries'}</span>
          </div>
          <div className="run-actions">
            {running ? <>
              {!paused && <button type="button" className="primary-button" onClick={onPause}><Pause size={15} fill="currentColor"/> Pause</button>}
              {paused && <button type="button" className="primary-button" onClick={onResume}><Play size={15} fill="currentColor"/> Resume</button>}
              <button type="button" className="icon-button danger square" title="Stop run" aria-label="Stop run" onClick={onStop}><Square size={13} fill="currentColor"/></button>
            </> : <button type="button" className="primary-button" onClick={onRun}><Play size={15} fill="currentColor"/> Start run</button>}
          </div>
        </section>

        <section className={`card route-card route-${route.kind}`}>
          <div className="route-head"><span className="card-kicker">RUN ROUTE</span><button type="button" className="text-link" onClick={onOpenBridge}>Change <ArrowUpRight size={12}/></button></div>
          <div className="route-body">
            <span className={`route-icon ${route.kind}`}>{route.kind === 'exit' ? <Globe2 size={17}/> : route.kind === 'proxy' ? <Network size={17}/> : <WifiOff size={17}/>}</span>
            <div className="route-copy"><b title={route.title}>{route.title}</b><small title={route.meta}>{route.meta}</small></div>
          </div>
          {route.warning && <p className="route-warning-text">{route.warning}</p>}
        </section>

        <section className="card log-card">
          <div className="card-title-row log-head">
            <div><span className="card-kicker">ACTIVITY</span><h3>Run activity</h3><p>Recent events from this workspace.</p></div>
            <button type="button" className="text-link" onClick={onExportLogs}><Download size={13}/> Export</button>
          </div>
          <div className="log-list">
            {logs.length ? logs.slice(-25).reverse().map(entry => <div className="log-item" key={entry.id}>
              <span className={`log-icon ${entry.level}`}>{entry.level === 'success' ? <ShieldCheck size={12}/> : entry.level === 'error' ? <WifiOff size={12}/> : <Activity size={12}/>}</span>
              <div className="log-body"><p>{entry.message}</p><time>{entry.time}</time></div>
            </div>) : <p className="log-empty">No activity yet. Events from your next run will appear here.</p>}
          </div>
          {logs.length > 0 && <button type="button" className="clear-log" onClick={onClearLogs}>Clear activity</button>}
        </section>

        <div className="local-note"><span className="local-note-icon"><ShieldCheck size={17}/></span><div><b>Local-first by design</b><p>No account, activation, session timer, or usage quotas.</p></div></div>
        <div className="footer-note">OPEN WEB QA <span>v0.1.19</span><button type="button" className="text-link" onClick={onOpenLicense}>MIT license <ArrowUpRight size={11}/></button></div>
      </aside>
    </div>
  </>
}
