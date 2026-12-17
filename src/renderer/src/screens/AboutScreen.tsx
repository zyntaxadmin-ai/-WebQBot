import { ArrowLeft, ArrowUpRight, Globe2, HardDrive, ShieldCheck } from 'lucide-react'
import { BrandMark, PageHead } from '../ui'

export function AboutScreen({ onBack, onOpenLicense }: { onBack: () => void; onOpenLicense: () => void }) {
  return <>
    <PageHead eyebrow="ABOUT" title="Open Web QA" description="Free, open source desktop browser QA.">
      <span className="soft-badge">Version 0.1.19</span>
    </PageHead>
    <article className="card about-card">
      <div className="about-hero">
        <span className="brand-mark large"><BrandMark/></span>
        <div className="about-hero-copy"><h3>Open Web QA</h3><p>Local desktop app · MIT License</p></div>
        <span className="count-pill">v0.1.19</span>
      </div>
      <p className="about-lead">Pages are opened in isolated Chromium sessions. Proxy connections use an upstream endpoint that you provide or a free public exit node. Free exit nodes are untrusted third-party machines and can be unreliable; test an exit node before relying on it, and keep sensitive traffic on HTTPS.</p>
      <div className="about-features">
        <div><span className="stat-icon tone-mint"><ShieldCheck size={17}/></span><b>Isolated sessions</b><p>Separate browser session per worker, wiped before every check.</p></div>
        <div><span className="stat-icon tone-blue"><Globe2 size={17}/></span><b>Flexible routing</b><p>Saved proxy profiles, rotating pools, and free VPN-style exit nodes.</p></div>
        <div><span className="stat-icon tone-amber"><HardDrive size={17}/></span><b>Local by default</b><p>No account, activation, telemetry, or remote analytics service.</p></div>
      </div>
      <div className="about-actions">
        <button type="button" className="secondary-button" onClick={onOpenLicense}>Read the MIT License <ArrowUpRight size={14}/></button>
        <button type="button" className="primary-button" onClick={onBack}><ArrowLeft size={14}/> Back to workspace</button>
      </div>
    </article>
  </>
}
