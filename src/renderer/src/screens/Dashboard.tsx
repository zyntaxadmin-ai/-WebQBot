import { useMemo, useState } from 'react'
import { Activity, ArrowRight, BarChart3, CheckCircle2, Clock3, Globe2, HardDrive, Play, ShieldCheck, Zap } from 'lucide-react'
import type { AnalyticsDay, AnalyticsSnapshot } from '../../../shared/types'
import { formatBytes, PageHead } from '../ui'
import type { ReactNode } from 'react'

type Range = '7d' | '30d'

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function emptyDay(date: string): AnalyticsDay {
  return { date, pageViews: 0, checks: 0, passed: 0, failed: 0, requests: 0, responseBytes: 0, sites: {} }
}

function fillDays(days: AnalyticsDay[], count: number) {
  const known = new Map(days.map(day => [day.date, day]))
  const result: AnalyticsDay[] = []
  const now = new Date()
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12)
    const key = localDateKey(date)
    result.push(known.get(key) ?? emptyDay(key))
  }
  return result
}

function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  return <span className="mini-bars" aria-hidden="true">{values.map((value, index) => <i key={index} style={{ height: `${Math.max(12, value / max * 100)}%` }}/>)}</span>
}

export function Dashboard({ analytics, activeWorkers, engineActive, onOpenChecks, onOpenWorkers }: {
  analytics: AnalyticsSnapshot; activeWorkers: number; engineActive: boolean; onOpenChecks: () => void; onOpenWorkers: () => void
}) {
  const [range, setRange] = useState<Range>('7d')
  const last7 = useMemo(() => fillDays(analytics.days, 7), [analytics.days])
  const last30 = useMemo(() => fillDays(analytics.days, 30), [analytics.days])
  const today = last7[last7.length - 1]
  const sum = (days: AnalyticsDay[], key: 'pageViews' | 'requests' | 'responseBytes') => days.reduce((total, day) => total + day[key], 0)
  const rangeDays = range === '7d' ? last7 : last30
  const maxViews = Math.max(1, ...rangeDays.map(day => day.pageViews))
  const totalChecks = analytics.totalChecks
  const rate = totalChecks ? Math.round(analytics.passed * 100 / totalChecks) : 0
  const hasViews = analytics.totalPageViews > 0

  const stats: Array<{ label: string; value: string; hint: string; note: string; icon: ReactNode; tone: string; spark?: number[] }> = [
    { label: 'App visits', value: analytics.totalPageViews.toLocaleString(), hint: 'All time', note: 'Successfully loaded pages', icon: <Globe2 size={17}/>, tone: 'mint', spark: last7.map(day => day.pageViews) },
    { label: 'Today', value: today.pageViews.toLocaleString(), hint: today.date, note: 'App visits since midnight', icon: <Zap size={17}/>, tone: 'amber' },
    { label: 'Last 7 days', value: sum(last7, 'pageViews').toLocaleString(), hint: 'Rolling week', note: `Daily avg ${Math.round(sum(last7, 'pageViews') / 7).toLocaleString()}`, icon: <BarChart3 size={17}/>, tone: 'blue', spark: last7.map(day => day.pageViews) },
    { label: 'Last 30 days', value: sum(last30, 'pageViews').toLocaleString(), hint: 'Rolling month', note: `Daily avg ${Math.round(sum(last30, 'pageViews') / 30).toLocaleString()}`, icon: <Clock3 size={17}/>, tone: 'slate' }
  ]

  const dateLabel = (date: string) => {
    const parsed = new Date(`${date}T12:00:00`)
    return parsed.toLocaleDateString(undefined, { weekday: 'short' })
  }

  return <>
    <PageHead eyebrow="WORKSPACE ACTIVITY" title="Run overview" description="App-generated page visits, checks, and web requests stored on this computer.">
      <span className="soft-badge"><HardDrive size={14}/> Local analytics</span>
      <button type="button" className="primary-button" onClick={onOpenChecks}><Play size={14} fill="currentColor"/> New browser check</button>
    </PageHead>

    <section className="stats-grid" aria-label="App visit statistics">
      {stats.map(stat => <article className={`card stat-card tone-${stat.tone}`} key={stat.label}>
        <div className="stat-top">
          <span className="stat-icon">{stat.icon}</span>
          <span className="stat-label">{stat.label}</span>
          <span className="stat-hint">{stat.hint}</span>
        </div>
        <div className="stat-value-row">
          <strong>{stat.value}</strong>
          {stat.spark && <MiniBars values={stat.spark}/>}
        </div>
        <small>{stat.note}</small>
      </article>)}
    </section>

    <section className="dash-two-col">
      <article className="card chart-card">
        <div className="card-title-row">
          <div><span className="card-kicker">TRAFFIC</span><h3>Daily page views</h3><p>One app visit is a successfully loaded page in a worker.</p></div>
          <div className="chart-controls">
            <span className="range-total">{sum(rangeDays, 'pageViews').toLocaleString()} <small>in {range === '7d' ? '7 days' : '30 days'}</small></span>
            <div className="range-switch" role="group" aria-label="Chart range">
              <button type="button" className={range === '7d' ? 'selected' : ''} aria-pressed={range === '7d'} onClick={() => setRange('7d')}>7 days</button>
              <button type="button" className={range === '30d' ? 'selected' : ''} aria-pressed={range === '30d'} onClick={() => setRange('30d')}>30 days</button>
            </div>
          </div>
        </div>
        <div className="chart-plot" role="img" aria-label={`Daily page views over the last ${range === '7d' ? 7 : 30} days`}>
          {rangeDays.map((day, index) => {
            const parsed = new Date(`${day.date}T12:00:00`)
            const label = range === '7d' ? dateLabel(day.date) : (index % 5 === 0 || index === rangeDays.length - 1 ? String(parsed.getDate()) : '')
            const height = day.pageViews ? Math.max(5, day.pageViews / maxViews * 100) : 2
            return <div className={`bar-col${day.date === today.date ? ' is-today' : ''}${range === '30d' ? ' month' : ''}`} key={day.date} title={`${day.date}: ${day.pageViews} page views`}>
              <b className="bar-value">{day.pageViews || ''}</b>
              <div className="bar-track"><i className="bar-fill" style={{ height: `${height}%` }}/></div>
              <small>{label || '\u00A0'}</small>
            </div>
          })}
        </div>
        <div className="chart-foot">
          <div className="chart-legend"><span><i className="legend-dot mint"/>Page views</span><span><i className="legend-dot amber"/>Today</span></div>
          <span className="chart-foot-note">Peak day: {Math.max(0, ...rangeDays.map(day => day.pageViews)).toLocaleString()} views</span>
        </div>
        {!hasViews && <p className="chart-empty">Page view activity will appear here after a worker opens a page.</p>}
      </article>

      <div className="dash-side">
        <article className="card checks-card">
          <div className="card-title-row">
            <div><span className="card-kicker">QUALITY</span><h3>Checks overview</h3><p>All recorded runs</p></div>
            <span className="icon-chip mint"><ShieldCheck size={16}/></span>
          </div>
          <div className="check-ring-row">
            <div className="donut" style={{ background: `conic-gradient(var(--accent) ${rate * 3.6}deg, var(--ring-track) 0deg)` }}>
              <div><strong>{rate}%</strong><span>pass rate</span></div>
            </div>
            <div className="check-legend">
              <div><i className="legend-dot mint"/><span>Passed</span><b>{analytics.passed.toLocaleString()}</b></div>
              <div><i className="legend-dot amber"/><span>Needs attention</span><b>{analytics.failed.toLocaleString()}</b></div>
              <div><i className="legend-dot neutral"/><span>Total checks</span><b>{totalChecks.toLocaleString()}</b></div>
            </div>
          </div>
          <small className="card-footnote">{totalChecks ? `${rate}% passed from ${totalChecks.toLocaleString()} completed checks` : 'No completed checks recorded yet.'}</small>
        </article>

        <article className="card workers-now-card">
          <div className="card-title-row">
            <div><span className="card-kicker">LIVE</span><h3>Workers right now</h3><p>Concurrency in the current run</p></div>
            <span className={`live-dot${activeWorkers ? ' on' : ''}`}/>
          </div>
          <div className="workers-now-value">
            <strong>{activeWorkers.toLocaleString()}</strong>
            <p>{activeWorkers === 0 ? 'No run is active. Start a browser check to see live worker activity.' : `${activeWorkers === 1 ? 'Worker is' : 'Workers are'} processing checks now.`}</p>
          </div>
          <div className="workers-now-foot">
            <span className={`status-chip ${engineActive ? 'working' : 'unchecked'}`}><i className="dot"/>{engineActive ? 'Bridge online' : 'Bridge offline'}</span>
            <button type="button" className="ghost-button" onClick={onOpenWorkers}>Worker manager <ArrowRight size={14}/></button>
          </div>
        </article>
      </div>
    </section>

    <section className="card traffic-card">
      <div className="card-title-row">
        <div><span className="card-kicker">NETWORK FOOTPRINT</span><h3>Traffic from this app</h3><p>Host names only; includes page visits and their HTTP resources.</p></div>
        <span className="count-pill">{analytics.sites.length.toLocaleString()} {analytics.sites.length === 1 ? 'host' : 'hosts'}</span>
      </div>
      <div className="network-strip">
        <div><span className="network-icon"><Activity size={15}/></span><div><small>Network requests</small><b>{analytics.totalRequests.toLocaleString()}</b><p>Today {today.requests.toLocaleString()} · 7 days {sum(last7, 'requests').toLocaleString()}</p></div></div>
        <div><span className="network-icon"><HardDrive size={15}/></span><div><small>Approx. received data</small><b>{formatBytes(analytics.totalResponseBytes)}</b><p>Today {formatBytes(today.responseBytes)} · 7 days {formatBytes(sum(last7, 'responseBytes'))}</p></div></div>
        <div><span className="network-icon"><CheckCircle2 size={15}/></span><div><small>Analytics window</small><b>Starts v0.1.11</b><p>Earlier runs cannot be reconstructed.</p></div></div>
      </div>
      {analytics.sites.length ? <div className="table-scroll">
        <table className="data-table traffic-table">
          <thead><tr><th>Website / host</th><th>App visits</th><th>Requests</th><th>Approx. received</th></tr></thead>
          <tbody>{analytics.sites.map(site => <tr key={site.host}>
            <td><span className="host-cell"><Globe2 size={13}/>{site.host}</span></td>
            <td>{site.pageViews.toLocaleString()}</td>
            <td>{site.requests.toLocaleString()}</td>
            <td>{formatBytes(site.responseBytes)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-inline"><Globe2 size={17}/><span>No website traffic recorded yet. Start a browser check to see app visits here.</span></div>}
      <p className="card-note">This counts traffic generated by Open Web QA, not all visitors or unique people on the website. Received data is an estimate based on HTTP Content-Length when reported; cache, compression, streaming, and missing headers can affect it. Metrics start with v0.1.11 and do not include past runs.</p>
    </section>
  </>
}
