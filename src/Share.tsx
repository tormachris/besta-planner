import { useEffect, useRef, useState } from 'react'
import { Eye, Link2, Share2, X } from 'lucide-react'
import { planPrefix, readSharedProject, shareLink } from './sharedProject'
import type { Project } from './types'
import './Share.css'

export function useSharedProject() {
  const [hash, setHash] = useState(location.hash)
  const [result, setResult] = useState<{ hash: string; project: Project | null }>()
  useEffect(() => {
    const changed = () => setHash(location.hash)
    window.addEventListener('hashchange', changed)
    changed()
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  const requested = hash.startsWith(planPrefix)
  useEffect(() => {
    if (!requested) return
    let cancelled = false
    readSharedProject(hash).then(project => {
      if (!cancelled) setResult({ hash, project })
    })
    return () => { cancelled = true }
  }, [hash, requested])

  function close() {
    const url = new URL(location.href)
    url.hash = ''
    history.replaceState(history.state, '', url)
    setHash('')
    setResult(undefined)
  }

  const ready = requested && result?.hash === hash
  return {
    project: ready ? result.project : null,
    loading: requested && !ready,
    invalid: ready && !result.project,
    close,
  }
}

function ShareDialog({ project, close }: { project: Project; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const [message, setMessage] = useState('Hivatkozás készítése…')
  useEffect(() => {
    dialog.current!.showModal()
    shareLink(project, location.href).then(link => {
      setUrl(link)
      setMessage('')
    }).catch(() => setMessage('Nem sikerült elkészíteni a hivatkozást.'))
  }, [project])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const field = input.current
      if (!field) return
      field.focus()
      field.select()
      try {
        if (!document.execCommand('copy')) throw new Error()
      } catch {
        setMessage('Másold ki a kijelölt hivatkozást.')
        return
      }
    }
    setMessage('Hivatkozás másolva.')
  }

  async function share() {
    try {
      await navigator.share({ title: 'BESTÅ Tervező', url })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Nem sikerült megosztani a tervet. Másold ki a hivatkozást.')
    }
  }

  const native = !!url && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ url }))
  return <dialog className="share-dialog" ref={dialog} aria-labelledby="share-title" onClose={close}
    onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
    <div className="share-panel">
      <div className="row">
        <h2 id="share-title">Terv megosztása</h2>
        <button className="icon" aria-label="Bezárás" onClick={() => dialog.current!.close()}><X/></button>
      </div>
      <p>A hivatkozással bárki megnézheti a terv jelenlegi változatát. A későbbi módosításokhoz új hivatkozás kell.</p>
      <input ref={input} aria-label="Megosztási hivatkozás" readOnly value={url} onFocus={e => e.currentTarget.select()}/>
      <button className="primary" disabled={!url} onClick={copy}><Link2/>Hivatkozás másolása</button>
      {native && <button className="secondary" disabled={!url} onClick={share}><Share2/>Megosztás az eszközön</button>}
      <div role="status">{message}</div>
    </div>
  </dialog>
}

export function ShareButton({ project }: { project: Project }) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="secondary share-button" aria-label="Megosztás" title="Megosztás"
      aria-haspopup="dialog" onClick={() => setOpen(true)}><Share2/><span>Megosztás</span></button>
    {open && <ShareDialog project={project} close={() => setOpen(false)}/>}
  </>
}

export function PreviewBanner({ adopt, leave }: { adopt: () => void; leave: () => void }) {
  return <section className="preview-banner" aria-label="Megosztott terv">
    <strong><Eye/>Megosztott terv</strong>
    <button className="secondary" onClick={leave}>Vissza a saját tervemhez</button>
    <button className="primary" onClick={adopt}>Terv átvétele</button>
  </section>
}
