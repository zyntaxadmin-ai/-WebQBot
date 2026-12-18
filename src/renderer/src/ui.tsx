import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AnalyticsSnapshot, ExitNode } from '../../shared/types'

export type Theme = 'dark' | 'light'
export type ProxyCheckStatus = { state: 'unchecked' | 'checking' | 'working' | 'failed'; message: string; checkedAt?: string }
export type ExitNodeStatus = { state: 'unchecked' | 'checking' | 'working' | 'failed'; message: string; latencyMs?: number; ip?: string; checkedAt?: string }
export type Notice = { tone: 'info' | 'success' | 'error'; text: string }
export type BridgeInfo = {
  active?: boolean
  host?: string
  port?: number
  upstreamLabel?: string | null
  requireUpstream?: boolean
  stats?: { connections: number; activeTunnels: number; bytesIn: number; bytesOut: number; blocked?: number }
  exitNodes?: ExitNode[]
  currentExitNode?: ExitNode | null
}

export const LICENSE_URL = 'https://opensource.org/license/mit'
export const emptyAnalytics: AnalyticsSnapshot = { totalPageViews: 0, totalChecks: 0, passed: 0, failed: 0, activeWorkers: 0, totalRequests: 0, totalResponseBytes: 0, sites: [], days: [] }

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}

const COUNTRY_CODES: Record<string, string> = {
  india: 'IN', netherlands: 'NL', 'united states': 'US', 'united states of america': 'US', usa: 'US',
  cameroon: 'CM', germany: 'DE', france: 'FR', canada: 'CA', 'united kingdom': 'GB', uk: 'GB',
  singapore: 'SG', 'united arab emirates': 'AE', uae: 'AE', japan: 'JP', australia: 'AU',
  brazil: 'BR', indonesia: 'ID', bangladesh: 'BD', pakistan: 'PK', turkey: 'TR', poland: 'PL',
  sweden: 'SE', switzerland: 'CH', spain: 'ES', italy: 'IT', russia: 'RU', mexico: 'MX'
}

export function countryCode(country: string) {
  const key = country.trim().toLowerCase()
  if (!key) return '??'
  if (COUNTRY_CODES[key]) return COUNTRY_CODES[key]
  const letters = country.replace(/[^a-zA-Z]/g, '')
  return (letters.slice(0, 2) || '??').toUpperCase()
}

export function BrandMark() {
  return <svg className="brand-symbol" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M16 3.2 26.4 7v7.7c0 6.5-4 10.6-10.4 12.7C9.6 25.3 5.6 21.2 5.6 14.7V7L16 3.2Z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round"/>
    <path d="m10.8 15.9 3.5 3.5 6.9-7.7" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}

export function CountryBadge({ country }: { country: string }) {
  const code = countryCode(country)
  const tone = (code.charCodeAt(0) + code.charCodeAt(1)) % 4
  return <span className={`country-badge cc-${tone}`} aria-label={country || 'Unknown country'}>{code}</span>
}

export function PageHead({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) {
  return <header className="page-head">
    <div className="page-head-copy">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p className="page-desc">{description}</p>
    </div>
    {children && <div className="page-head-actions">{children}</div>}
  </header>
}

export function SwitchRow({ checked, onChange, label, description, disabled = false }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; description?: string; disabled?: boolean
}) {
  return <label className={`switch-row${disabled ? ' is-disabled' : ''}`}>
    <span className="switch-copy"><b>{label}</b>{description && <small>{description}</small>}</span>
    <span className="switch">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)}/>
      <i aria-hidden="true"/>
    </span>
  </label>
}

// Number field that can be emptied while typing. A plain controlled <input type="number"> bound to a clamped value
// snaps back to the minimum the moment it is cleared (so typing "5" over "1" gives "15"). This keeps the typed text
// locally, commits every valid number (clamped) as it is typed, and restores the last valid value on blur.
export function NumberInput({ id, value, onValueChange, min, max, className, placeholder }: {
  id?: string; value: number; onValueChange: (value: number) => void; min?: number; max?: number; className?: string; placeholder?: string
}) {
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setText(String(value)) }, [value, editing])
  const clamp = (next: number) => Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.max(min ?? Number.MIN_SAFE_INTEGER, Math.round(next)))
  return <input
    id={id}
    className={className}
    type="number"
    inputMode="numeric"
    min={min}
    max={max}
    value={text}
    placeholder={placeholder}
    onFocus={() => setEditing(true)}
    onChange={event => {
      const raw = event.target.value
      setText(raw)
      if (raw.trim() === '') return
      const next = Number(raw)
      if (Number.isFinite(next)) onValueChange(clamp(next))
    }}
    onBlur={() => { setEditing(false); setText(String(value)) }}
  />
}

export function CheckOption({ checked, onChange, label, description }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; description?: string
}) {
  return <label className="check-row">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)}/>
    <span className="check-custom" aria-hidden="true"><Check size={12}/></span>
    <span className="check-copy"><b>{label}</b>{description && <small>{description}</small>}</span>
  </label>
}
