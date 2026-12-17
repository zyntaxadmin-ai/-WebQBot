import { ArrowRight, Layers3, ShieldCheck, Users } from 'lucide-react'
import type { WorkerSnapshot } from '../../../shared/types'
import { PageHead } from '../ui'

const STATUS_LABEL: Record<WorkerSnapshot['status'], string> = { queued: 'Queued', loading: 'Loading', waiting: 'Waiting', checking: 'Checking', passed: 'Passed', failed: 'Failed', idle: 'Idle', stopped: 'Stopped' }

export function WorkerManager({ workers, activeCount, onOpenChecks }: { workers: WorkerSnapshot[]; activeCount: number; onOpenChecks: () => void }) {
  return <>
    <PageHead eyebrow="RUN CONTROL" title="Worker manager" description="Current and most recent worker assignments, routes, and results.">
      <span className="soft-badge"><Users size={14}/> {activeCount} active now</span>
    </PageHead>

    <section className="summary-grid">
      <article className="card summary-card">
        <div className="summary-head"><span className="stat-icon tone-mint"><Users size={17}/></span><span>Active now</span></div>
        <strong>{activeCount.toLocaleString()}</strong>
        <small>Worker sessions currently processing checks.</small>
      </article>
      <article className="card summary-card">
        <div className="summary-head"><span className="stat-icon tone-blue"><Layers3 size={17}/></span><span>Visible records</span></div>
        <strong>{workers.length.toLocaleString()}</strong>
        <small>Workers from the current or most recent run.</small>
      </article>
      <article className="card summary-card">
        <div className="summary-head"><span className="stat-icon tone-amber"><ShieldCheck size={17}/></span><span>Isolation</span></div>
        <strong className="summary-word">Per worker</strong>
        <small>Separate Electron session per worker, wiped before every check; proxy routes come from the shared pool.</small>
      </article>
    </section>

    <section className="card data-card worker-manager-card">
      <div className="card-title-row">
        <div><span className="card-kicker">ASSIGNMENTS</span><h3>Worker assignments</h3><p>Proxy credentials are never displayed here.</p></div>
        <button type="button" className="secondary-button" onClick={onOpenChecks}>Open browser checks <ArrowRight size={14}/></button>
      </div>
      {workers.length ? <div className="worker-list">{workers.map(worker => <article className="worker-row" key={worker.id}>
        <div className="worker-id">
          <span className="worker-avatar"><Users size={15}/></span>
          <div><b>Worker {worker.id + 1}</b><small>Slot #{worker.id + 1}</small></div>
        </div>
        <div className="worker-cell"><span className="worker-meta-label">Status</span><span className={`status-chip worker-status ${worker.status}`}>{STATUS_LABEL[worker.status]}</span></div>
        <div className="worker-cell"><span className="worker-meta-label">Current / last host</span><b title={worker.url || undefined}>{worker.url || 'Waiting for assignment'}</b></div>
        <div className="worker-cell"><span className="worker-meta-label">Proxy route</span><b title={worker.proxy || undefined}>{worker.proxy || '—'}</b></div>
        <div className="worker-cell"><span className="worker-meta-label">Checks completed</span><b className="worker-count">{worker.completed.toLocaleString()}</b></div>
        <div className="worker-result">
          <span className="worker-meta-label">Last result · load {worker.lastLoadMs ? `${worker.lastLoadMs} ms` : '—'} · resource warnings {worker.failedRequests}</span>
          <b>{worker.lastResult}</b>
          {worker.lastError && <small title={worker.lastError}>{worker.lastError}</small>}
        </div>
      </article>)}</div> : <div className="empty-state">
        <span className="empty-icon"><Users size={23}/></span>
        <b>No worker run yet</b>
        <p>Start a QA run to see active worker assignments, routes, and results here.</p>
        <button type="button" className="primary-button" onClick={onOpenChecks}>Open browser checks <ArrowRight size={14}/></button>
      </div>}
      <p className="card-note">A different proxy profile only means a different supplied endpoint. Whether endpoints use different public IPs depends on your proxy provider. Resource warnings can refer to optional fonts, images, or other subresources; the Failed worker status is reserved for a page check that does not pass.</p>
    </section>
  </>
}
