import { Check, Globe2, HardDrive, LockKeyhole, Moon, ShieldCheck, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHead } from '../ui'
import type { Theme } from '../ui'

function SettingRow({ icon, title, description, tag }: { icon: ReactNode; title: string; description: string; tag: string }) {
  return <div className="setting-row">
    <span className="setting-icon">{icon}</span>
    <div className="setting-copy"><b>{title}</b><p>{description}</p></div>
    <span className="tag on">{tag}</span>
  </div>
}

export function SettingsScreen({ theme, onThemeChange }: { theme: Theme; onThemeChange: (theme: Theme) => void }) {
  return <>
    <PageHead eyebrow="APP PREFERENCES" title="Settings & safety" description="How this local QA workspace stores data and protects automated checks.">
      <span className="soft-badge"><ShieldCheck size={14}/> Local-first</span>
    </PageHead>
    <div className="settings-grid">
      <article className="card settings-card">
        <div className="card-title-row"><div><span className="card-kicker">SAFEGUARDS</span><h3>Interaction safety</h3><p>Default protections for automated checks.</p></div><span className="icon-chip mint"><ShieldCheck size={16}/></span></div>
        <SettingRow icon={<LockKeyhole size={16}/>} title="Conservative target checks" description="Obvious payment and submission-like controls are skipped by default." tag="ON"/>
        <SettingRow icon={<Globe2 size={16}/>} title="Restricted navigation" description="Only HTTP and HTTPS page URLs are accepted. Popups and page permissions are denied." tag="ON"/>
      </article>
      <article className="card settings-card">
        <div className="card-title-row"><div><span className="card-kicker">PRIVACY</span><h3>Data on this device</h3><p>No account or remote analytics service.</p></div><span className="icon-chip blue"><HardDrive size={16}/></span></div>
        <SettingRow icon={<HardDrive size={16}/>} title="Usage analytics" description="Daily page-load and check totals are stored locally. Visited URLs are not stored in analytics." tag="LOCAL"/>
        <SettingRow icon={<ShieldCheck size={16}/>} title="Proxy credentials" description="Saved proxy passwords use the operating system's protected storage." tag="ENCRYPTED"/>
      </article>
      <article className="card settings-card">
        <div className="card-title-row"><div><span className="card-kicker">APPEARANCE</span><h3>Workspace theme</h3><p>Choose the surface that fits your desk.</p></div><span className="icon-chip amber">{theme === 'dark' ? <Moon size={16}/> : <Sun size={16}/>}</span></div>
        <div className="theme-choices">
          <button type="button" className={`theme-choice${theme === 'dark' ? ' selected' : ''}`} aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')}>
            <span className="theme-preview dark-preview"><i/><i/><i/></span>
            <span className="theme-choice-copy"><b>Night console</b><small>Low-glare dark workspace</small></span>
            {theme === 'dark' && <Check size={15}/>}
          </button>
          <button type="button" className={`theme-choice${theme === 'light' ? ' selected' : ''}`} aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')}>
            <span className="theme-preview light-preview"><i/><i/><i/></span>
            <span className="theme-choice-copy"><b>Daylight desk</b><small>Bright, paper-like surfaces</small></span>
            {theme === 'light' && <Check size={15}/>}
          </button>
        </div>
      </article>
      <article className="card settings-card future-workstreams">
        <div className="card-title-row"><div><span className="card-kicker">ROADMAP</span><h3>Future workstreams</h3><p>Kept separate until their requirements are provided.</p></div></div>
        <div className="workstream-tags"><span>UAE websites</span><span>India websites</span><span>Government portals</span></div>
      </article>
    </div>
  </>
}
