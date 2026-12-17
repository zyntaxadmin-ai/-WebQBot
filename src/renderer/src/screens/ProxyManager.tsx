import { useState } from 'react'
import { Activity, Check, Network, RefreshCw, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import type { ProxyProfile } from '../../../shared/types'
import { PageHead } from '../ui'
import type { ProxyCheckStatus } from '../ui'

const STATUS_LABEL: Record<ProxyCheckStatus['state'], string> = { unchecked: 'Not checked', checking: 'Checking', working: 'Working', failed: 'Failed' }

function StatusIcon({ state }: { state: ProxyCheckStatus['state'] }) {
  if (state === 'working') return <Check size={13}/>
  if (state === 'failed') return <X size={13}/>
  if (state === 'checking') return <RefreshCw size={13} className="spin"/>
  return <Activity size={13}/>
}

export function ProxyManager({ profiles, selectedProfileId, statuses, checkingAll, onImport, onCheck, onCheckSelected, onSetSelected, onRemove }: {
  profiles: ProxyProfile[]; selectedProfileId: string; statuses: Record<string, ProxyCheckStatus>; checkingAll: boolean
  onImport: () => void; onCheck: (profile: ProxyProfile) => void; onCheckSelected: (ids: string[]) => void
  onSetSelected: (id: string) => void; onRemove: (id: string) => void
}) {
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const selectedProfiles = profiles.filter(profile => checkedIds.includes(profile.id))
  const allSelected = profiles.length > 0 && selectedProfiles.length === profiles.length
  const toggleAll = () => setCheckedIds(allSelected ? [] : profiles.map(profile => profile.id))
  const toggle = (id: string) => setCheckedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])

  return <>
    <PageHead eyebrow="CONNECTIONS" title="Proxy pool" description="Saved upstream endpoints, run selection, and live endpoint checks.">
      <span className="soft-badge"><ShieldCheck size={14}/> Passwords encrypted locally</span>
    </PageHead>
    <section className="card data-card proxy-manager-card">
      <div className="card-title-row proxy-toolbar">
        <div><span className="card-kicker">SAVED ENDPOINTS</span><h3>Proxy endpoints</h3><p>{profiles.length} saved · {profiles.length === 1 ? 'password is' : 'passwords are'} encrypted in local settings.</p></div>
        <div className="toolbar-actions">
          <button type="button" className="secondary-button" onClick={onImport}><Upload size={14}/> Import list</button>
          <button type="button" className="primary-button" disabled={!selectedProfiles.length || checkingAll} onClick={() => onCheckSelected(selectedProfiles.map(profile => profile.id))}><Activity size={14}/> Check selected ({selectedProfiles.length})</button>
          <button type="button" className="secondary-button" disabled={!profiles.length || checkingAll} onClick={() => onCheckSelected(profiles.map(profile => profile.id))}><RefreshCw size={14} className={checkingAll ? 'spin' : undefined}/> {checkingAll ? 'Checking…' : 'Check all'}</button>
        </div>
      </div>

      {profiles.length ? <div className="table-scroll">
        <table className="data-table proxy-table">
          <thead><tr>
            <th className="check-col"><input aria-label="Select all proxies" type="checkbox" checked={allSelected} onChange={toggleAll}/></th>
            <th>Endpoint</th><th>Login</th><th>Last check</th><th>Run profile</th><th className="actions-col">Actions</th>
          </tr></thead>
          <tbody>{profiles.map(profile => {
            const status = statuses[profile.id] ?? { state: 'unchecked' as const, message: 'Not checked this session' }
            return <tr key={profile.id}>
              <td className="check-col"><input aria-label={`Select ${profile.name}`} type="checkbox" checked={checkedIds.includes(profile.id)} onChange={() => toggle(profile.id)}/></td>
              <td><b className="mono">{profile.proxy.host}:{profile.proxy.port}</b><small>{profile.proxy.protocol.toUpperCase()}</small></td>
              <td><b>{profile.proxy.username || 'No authentication'}</b><small>Password hidden</small></td>
              <td><span className={`status-chip ${status.state}`}><StatusIcon state={status.state}/>{STATUS_LABEL[status.state]}</span><small title={status.message}>{status.checkedAt ? `${status.checkedAt} · ` : ''}{status.message}</small></td>
              <td>{selectedProfileId === profile.id ? <span className="active-tag"><Check size={12}/> Selected</span> : <button type="button" className="text-link" onClick={() => onSetSelected(profile.id)}>Use profile</button>}</td>
              <td><div className="row-actions">
                <button type="button" className="mini-button" disabled={checkingAll || status.state === 'checking'} onClick={() => onCheck(profile)}><Activity size={13}/> Check</button>
                <button type="button" className="icon-button danger" title={`Remove ${profile.name}`} aria-label={`Remove ${profile.name}`} onClick={() => onRemove(profile.id)}><Trash2 size={15}/></button>
              </div></td>
            </tr>
          })}</tbody>
        </table>
      </div> : <div className="empty-state">
        <span className="empty-icon"><Network size={23}/></span>
        <b>No saved proxies yet</b>
        <p>Import a provider list or add an upstream endpoint to manage and check it here.</p>
        <button type="button" className="secondary-button" onClick={onImport}><Upload size={14}/> Import proxy list</button>
      </div>}
      <p className="card-note">Checks try to load the current Website URL through each supplied endpoint, one at a time. “Working” only means that URL loaded during the last check; availability and exit IP behavior are controlled by your proxy provider. For free, live-verified exit nodes use the VPN bridge screen.</p>
    </section>
  </>
}
