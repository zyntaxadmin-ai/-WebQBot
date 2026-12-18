import type { Dispatch, SetStateAction } from 'react'
import { Activity, Check, Cpu, Globe2, Play, Plus, Power, RefreshCw, ShieldCheck, Square, Trash2, Upload, Wifi, WifiOff, X } from 'lucide-react'
import type { ExitNode, RunConfig } from '../../../shared/types'
import { CountryBadge, formatBytes, PageHead, SwitchRow } from '../ui'
import type { BridgeInfo, ExitNodeStatus } from '../ui'

export type ExitNodeInput = { name: string; country: string; city: string; host: string; port: number; protocol: 'http' | 'https' | 'socks5'; username: string; password: string }
export type BridgeTestResult = { state: 'idle' | 'testing' | 'ok' | 'failed'; message: string }

const STATE_LABEL: Record<ExitNodeStatus['state'], string> = { unchecked: 'Not tested', checking: 'Probing', working: 'Live', failed: 'Failed' }
const UNSUPPORTED_HINT = 'WireGuard exit nodes cannot be used by the bridge yet. Use an HTTP, HTTPS, or SOCKS5 node.'

// The bridge can only tunnel through HTTP, HTTPS, and SOCKS5 endpoints that have a host and port.
function isUnsupportedNode(node: ExitNode) {
  return node.protocol === 'wireguard' || !node.host || !node.port
}

function ExitStateIcon({ state }: { state: ExitNodeStatus['state'] }) {
  if (state === 'working') return <Check size={13}/>
  if (state === 'failed') return <X size={13}/>
  if (state === 'checking') return <RefreshCw size={13} className="spin"/>
  return <Activity size={13}/>
}

export function BridgeScreen({
  engineActive, engineStatus, engineLoading, config, exitNodeStatuses, checkingAllExitNodes,
  exitNodeInput, setExitNodeInput, exitNodeFormError, exitNodeImportMessage, bridgeTestResult,
  onToggleEngine, onSelectProfile, onToggleRequireUpstream, onTestBridge, onCheckAllExitNodes,
  onAddExitNode, onImportExitNodes, onSelectExitNode, onTestExitNode, onRemoveExitNode
}: {
  engineActive: boolean; engineStatus: BridgeInfo | null; engineLoading: boolean; config: RunConfig
  exitNodeStatuses: Record<string, ExitNodeStatus>; checkingAllExitNodes: boolean
  exitNodeInput: ExitNodeInput; setExitNodeInput: Dispatch<SetStateAction<ExitNodeInput>>
  exitNodeFormError: string; exitNodeImportMessage: string; bridgeTestResult: BridgeTestResult
  onToggleEngine: () => void; onSelectProfile: (id: string) => void; onToggleRequireUpstream: (checked: boolean) => void
  onTestBridge: () => void; onCheckAllExitNodes: () => void; onAddExitNode: () => void; onImportExitNodes: () => void
  onSelectExitNode: (id: string | null) => void; onTestExitNode: (id: string) => void; onRemoveExitNode: (id: string) => void
}) {
  const nodes = engineStatus?.exitNodes ?? []
  const current = engineStatus?.currentExitNode ?? null
  const currentId = current?.id ?? null
  const bridgePort = engineStatus?.port || 8899
  const routeLabel = engineStatus?.upstreamLabel || 'Direct'
  const routeIsDirect = !current && routeLabel === 'Direct'
  const activeRouteName = current?.name || routeLabel
  const stats = engineStatus?.stats
  const dataMoved = (stats?.bytesIn || 0) + (stats?.bytesOut || 0)
  const blockedCount = stats?.blocked || 0
  const testing = bridgeTestResult.state === 'testing'

  return <>
    <PageHead eyebrow="VPN & EXIT ROUTING" title="VPN bridge" description="Route local bridge traffic and new browser-check runs through a free exit node or saved proxy profile.">
      <span className={`soft-badge${engineActive ? ' live' : ''}`}><i className="soft-dot"/>{engineActive ? 'Bridge online' : 'Bridge offline'}</span>
      <span className="soft-badge"><Cpu size={14}/> 127.0.0.1:{bridgePort}</span>
    </PageHead>

    <section className="bridge-hero">
      <article className={`card orb-card${engineActive ? ' is-on' : ''}`}>
        <div className="orb-stage">
          <span className="orb-ring ring-one" aria-hidden="true"/>
          <span className="orb-ring ring-two" aria-hidden="true"/>
          <span className="orb-ring ring-three" aria-hidden="true"/>
          <button type="button" className="vpn-orb" onClick={onToggleEngine} disabled={engineLoading} aria-label={engineActive ? 'Stop VPN bridge' : 'Start VPN bridge'} title={engineActive ? 'Stop VPN bridge' : 'Start VPN bridge'}>
            {engineLoading ? <RefreshCw size={38} className="spin"/> : <Power size={40} strokeWidth={1.8}/>}
          </button>
        </div>
        <div className="orb-copy">
          <span className="eyebrow">{engineActive ? 'TUNNEL ACTIVE' : 'TUNNEL STOPPED'}</span>
          <h3>{engineActive ? 'Connected' : 'Not connected'}</h3>
          <p>{engineActive ? `Listening on 127.0.0.1:${bridgePort}` : `Start the bridge on 127.0.0.1:${bridgePort} to forward local traffic.`}</p>
        </div>
        <div className="orb-route">
          <span className={`route-state-dot${routeIsDirect ? ' warn' : ' mint'}`}/>
          <span>Active route</span>
          <b title={engineActive ? activeRouteName : 'Bridge stopped'}>{engineActive ? activeRouteName : 'Bridge stopped'}</b>
        </div>
      </article>

      <article className="card bridge-control-card">
        <div className="card-title-row">
          <div><span className="card-kicker">ROUTE CONTROL</span><h3>Upstream &amp; safety</h3><p>Choose how traffic leaves this machine.</p></div>
          <span className="icon-chip mint"><Globe2 size={16}/></span>
        </div>

        {current ? <div className="active-exit-banner">
          <CountryBadge country={current.country}/>
          <div className="active-exit-copy"><span>Selected exit node</span><b>{current.name}</b><small>{[current.country, current.city].filter(Boolean).join(' · ') || 'Region not set'} · {current.host}:{current.port}</small></div>
          <button type="button" className="text-link" onClick={() => onSelectExitNode(null)}>Clear</button>
        </div> : <div className={`route-warning${routeIsDirect ? ' is-warn' : ''}`}>
          <span className="route-warning-icon">{routeIsDirect ? <WifiOff size={16}/> : <Wifi size={16}/>}</span>
          <div><b>{routeIsDirect ? 'Direct route — no upstream set' : 'Saved profile route ready'}</b><p>{routeIsDirect ? 'Without an exit node or saved proxy, traffic leaves from this computer’s own IP.' : `Traffic will fall back to ${routeLabel} when the bridge starts.`}</p></div>
        </div>}

        <div className="field">
          <label className="field-label" htmlFor="bridge-upstream">Fallback proxy profile</label>
          <select id="bridge-upstream" className="select-input" value={config.selectedProxyProfileId} onChange={event => onSelectProfile(event.target.value)}>
            <option value="manual">Direct connection (no upstream)</option>
            {config.proxyProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name} ({profile.proxy.protocol.toUpperCase()} {profile.proxy.host}:{profile.proxy.port})</option>)}
          </select>
          <small className="field-help">Used when no exit node is selected. An active exit node overrides this route.</small>
        </div>

        <div className="bridge-switch-box">
          <SwitchRow checked={Boolean(engineStatus?.requireUpstream)} onChange={onToggleRequireUpstream} label="Block connections with no upstream" description="Fail closed instead of falling back to this computer’s own IP."/>
          {blockedCount > 0 && <span className="blocked-count">{blockedCount.toLocaleString()} blocked so far</span>}
        </div>

        <div className="bridge-stats">
          <div><span>Connections</span><b>{(stats?.connections || 0).toLocaleString()}</b></div>
          <div><span>Active tunnels</span><b className="mint-text">{(stats?.activeTunnels || 0).toLocaleString()}</b></div>
          <div><span>Data moved</span><b>{formatBytes(dataMoved)}</b></div>
        </div>

        <div className="bridge-actions">
          <button type="button" className={`primary-button${engineActive ? ' stop' : ''}`} onClick={onToggleEngine} disabled={engineLoading}>
            {engineLoading ? <RefreshCw size={15} className="spin"/> : engineActive ? <Square size={14} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}
            {engineLoading ? 'Working…' : engineActive ? 'Stop bridge' : 'Start bridge'}
          </button>
          <button type="button" className="secondary-button" onClick={onTestBridge} disabled={!engineActive || testing} title={engineActive ? 'Check the exit IP through the running bridge' : 'Start the bridge first'}>
            {testing ? <RefreshCw size={14} className="spin"/> : <Activity size={14}/>} {testing ? 'Testing…' : 'Test exit IP & latency'}
          </button>
        </div>

        {bridgeTestResult.state !== 'idle' && <div className={`test-result ${bridgeTestResult.state}`}>
          {bridgeTestResult.state === 'testing' ? <RefreshCw size={14} className="spin"/> : bridgeTestResult.state === 'ok' ? <Check size={14}/> : <X size={14}/>}
          <span>{bridgeTestResult.message}</span>
        </div>}
      </article>
    </section>

    <section className="exit-layout">
      <article className="card exit-list-card">
        <div className="card-title-row">
          <div><span className="card-kicker">SERVER LIST</span><h3>Free exit nodes</h3><p>{nodes.length} {nodes.length === 1 ? 'node' : 'nodes'} · a selected node routes both the bridge and new browser-check runs.</p></div>
          <button type="button" className="secondary-button" onClick={onCheckAllExitNodes} disabled={checkingAllExitNodes || !nodes.length}>
            <RefreshCw size={14} className={checkingAllExitNodes ? 'spin' : undefined}/> {checkingAllExitNodes ? 'Testing all…' : 'Test all'}
          </button>
        </div>

        {nodes.length ? <div className="exit-list">{nodes.map((node: ExitNode) => {
          const status = exitNodeStatuses[node.id] ?? { state: 'unchecked' as const, message: 'Not checked this session' }
          const isCurrent = currentId === node.id
          const unsupported = isUnsupportedNode(node)
          const busy = checkingAllExitNodes || status.state === 'checking'
          return <article className={`exit-row${isCurrent ? ' is-current' : ''}`} key={node.id}>
            <div className="exit-row-main">
              <div className="exit-identity">
                <CountryBadge country={node.country}/>
                <div className="exit-name"><b>{node.name}</b><small>{[node.country, node.city].filter(Boolean).join(' · ') || 'Region not set'}</small></div>
              </div>
              <div className="exit-actions">
                <button type="button" className={`mini-button${isCurrent ? ' is-active' : ''}`} onClick={() => onSelectExitNode(isCurrent ? null : node.id)} disabled={checkingAllExitNodes || (unsupported && !isCurrent)} title={unsupported && !isCurrent ? UNSUPPORTED_HINT : isCurrent ? 'Clear this exit node' : `Route the bridge and new runs through ${node.name}`}>
                  {isCurrent ? <Check size={13}/> : <Play size={13}/>} {isCurrent ? 'Active' : 'Select'}
                </button>
                <button type="button" className="mini-button" onClick={() => onTestExitNode(node.id)} disabled={busy || unsupported} title={unsupported ? UNSUPPORTED_HINT : `Test ${node.name} and read its exit IP`}>
                  <Activity size={13}/> Test
                </button>
                <button type="button" className="icon-button danger" onClick={() => onRemoveExitNode(node.id)} disabled={checkingAllExitNodes} title={`Remove ${node.name}`} aria-label={`Remove ${node.name}`}><Trash2 size={15}/></button>
              </div>
            </div>
            <div className="exit-row-meta">
              <div><span>Endpoint</span><code>{node.protocol.toUpperCase()} · {node.host}:{node.port}</code></div>
              <div><span>Health</span>{unsupported
                ? <span className="status-chip unchecked" title={UNSUPPORTED_HINT}><X size={13}/>Unsupported</span>
                : <span className={`status-chip ${status.state}`} title={status.state === 'failed' ? status.message : undefined}><ExitStateIcon state={status.state}/>{STATE_LABEL[status.state]}{status.state === 'working' && status.latencyMs != null ? ` · ${status.latencyMs} ms` : ''}</span>}</div>
              <div><span>Exit IP</span><code>{status.ip || node.ip || '—'}</code></div>
            </div>
          </article>
        })}</div> : <div className="empty-state">
          <span className="empty-icon"><Globe2 size={23}/></span>
          <b>No exit nodes yet</b>
          <p>Add a public proxy with the form or import a text list to start routing through an exit node.</p>
        </div>}
        <p className="card-note"><ShieldCheck size={12}/> Free exit nodes are third-party proxies. They can see destination hosts and unencrypted HTTP traffic, while HTTPS stays protected by TLS. Availability, location labels, and exit IPs can change; test a node before relying on it.</p>
      </article>

      <article className="card exit-add-card">
        <div className="card-title-row">
          <div><span className="card-kicker">CUSTOM NODE</span><h3>Add exit node</h3><p>Add a public HTTP, HTTPS, or SOCKS5 proxy.</p></div>
          <span className="icon-chip"><Plus size={16}/></span>
        </div>
        <form className="exit-form" noValidate onSubmit={event => { event.preventDefault(); onAddExitNode() }}>
          <div className="form-grid two">
            <div className="field"><label className="field-label" htmlFor="node-name">Node name</label><input id="node-name" className="plain-input" value={exitNodeInput.name} onChange={event => setExitNodeInput(old => ({ ...old, name: event.target.value }))} placeholder="e.g. US Free 1"/></div>
            <div className="field"><label className="field-label" htmlFor="node-country">Country</label><input id="node-country" className="plain-input" value={exitNodeInput.country} onChange={event => setExitNodeInput(old => ({ ...old, country: event.target.value }))} placeholder="e.g. United States"/></div>
          </div>
          <div className="form-grid two">
            <div className="field"><label className="field-label" htmlFor="node-city">City <span className="optional">Optional</span></label><input id="node-city" className="plain-input" value={exitNodeInput.city} onChange={event => setExitNodeInput(old => ({ ...old, city: event.target.value }))} placeholder="e.g. New York"/></div>
            <div className="field"><label className="field-label" htmlFor="node-protocol">Protocol</label><select id="node-protocol" className="select-input" value={exitNodeInput.protocol} onChange={event => setExitNodeInput(old => ({ ...old, protocol: event.target.value as ExitNodeInput['protocol'] }))}><option value="http">HTTP</option><option value="https">HTTPS</option><option value="socks5">SOCKS5</option></select></div>
          </div>
          <div className="form-grid host-row">
            <div className="field"><label className="field-label" htmlFor="node-host">Proxy host</label><input id="node-host" className="plain-input" value={exitNodeInput.host} onChange={event => setExitNodeInput(old => ({ ...old, host: event.target.value }))} placeholder="proxy.example.net"/></div>
            <div className="field"><label className="field-label" htmlFor="node-port">Port</label><input id="node-port" className="plain-input" type="number" min="1" max="65535" value={exitNodeInput.port || ''} onChange={event => setExitNodeInput(old => ({ ...old, port: event.target.value === '' ? 0 : Number(event.target.value) }))} placeholder="8080"/></div>
          </div>
          <div className="form-grid two">
            <div className="field"><label className="field-label" htmlFor="node-user">Username <span className="optional">Optional</span></label><input id="node-user" className="plain-input" value={exitNodeInput.username} onChange={event => setExitNodeInput(old => ({ ...old, username: event.target.value }))} placeholder="optional"/></div>
            <div className="field"><label className="field-label" htmlFor="node-pass">Password <span className="optional">Optional</span></label><input id="node-pass" className="plain-input" type="password" value={exitNodeInput.password} onChange={event => setExitNodeInput(old => ({ ...old, password: event.target.value }))} placeholder="optional"/></div>
          </div>
          {exitNodeFormError && <p className="form-error" role="alert">{exitNodeFormError}</p>}
          <div className="exit-form-actions">
            <button type="submit" className="primary-button" disabled={engineLoading}><Plus size={15}/> Add exit node</button>
            <button type="button" className="secondary-button" onClick={onImportExitNodes} disabled={engineLoading}><Upload size={14}/> Import list</button>
          </div>
          {exitNodeImportMessage && <p className="form-info" role="status">{exitNodeImportMessage}</p>}
          <p className="field-help">Import format: <code>host:port</code> or <code>host:port:username:password</code>, one per line. Custom nodes are available for this session only.</p>
        </form>
      </article>
    </section>
  </>
}
