import { useEffect, useRef } from 'react'
import { ShieldCheck, X } from 'lucide-react'

const MIT_LICENSE = `MIT License

Copyright (c) 2026 Open Web QA contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`

export function LicenseDialog({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // The parent re-renders often (bridge polling), so keep the latest onClose in a ref and register the listener and
  // initial focus only once. Otherwise every render re-ran the effect and pulled focus back to the close button.
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current() }
    window.addEventListener('keydown', onKeyDown)
    closeRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [])

  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="license-title">
      <header className="modal-head">
        <span className="icon-chip mint"><ShieldCheck size={16}/></span>
        <div>
          <span className="card-kicker">LICENSE</span>
          <h3 id="license-title">MIT License</h3>
        </div>
        <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close license dialog" title="Close"><X size={17}/></button>
      </header>
      <pre className="license-text">{MIT_LICENSE}</pre>
      <footer className="modal-foot">
        <span className="soft-badge"><ShieldCheck size={14}/> Free &amp; open source · v0.1.19</span>
        <button type="button" className="primary-button" onClick={onClose}>Close</button>
      </footer>
    </section>
  </div>
}
