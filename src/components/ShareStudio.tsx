import { toPng } from 'html-to-image'
import { Download, Loader2, Share2, ShieldCheck, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { audio } from '../audio/engine'
import { shareContent } from '../lib/share'
import type { Wrapped } from '../lib/wrapped'
import { CARD_SIZE, ShareCard, type CardFormat } from './ShareCard'

export function ShareStudio({ data, onClose }: { data: Wrapped; onClose: () => void }) {
  const [format, setFormat] = useState<CardFormat>('story')
  // Privacy mode is the default: no money amounts unless the user turns them on.
  const [showAmounts, setShowAmounts] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.3)
  const content = useMemo(() => shareContent(data, { showAmounts }), [data, showAmounts])
  const size = CARD_SIZE[format]
  const canShareFiles = typeof navigator !== 'undefined' && 'canShare' in navigator

  useEffect(() => {
    const fit = () => {
      const box = boxRef.current
      if (!box) return
      setScale(Math.min(box.clientWidth / size.w, box.clientHeight / size.h))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [size.w, size.h])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const render = async () => {
    const node = cardRef.current
    if (!node) throw new Error('no card')
    await document.fonts.ready
    return toPng(node, { width: size.w, height: size.h, pixelRatio: 1, cacheBust: false, style: { transform: 'none' } })
  }

  const fileName = `owowrapped-${content.personality.id}-${format}.png`

  const download = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const url = await render()
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      audio.celebrate()
      setMsg('Saved. Go and show them.')
    } catch {
      setMsg('Could not create the image on this browser. Try a screenshot instead.')
    } finally {
      setBusy(false)
    }
  }

  const share = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const url = await render()
      const blob = dataUrlToBlob(url)
      const file = new File([blob], fileName, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My OwoWrapped', text: `I'm a ${content.personality.name}. Your money. Your story. Naija style.` })
        audio.celebrate()
      } else {
        await download()
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setMsg('Sharing was not available, so try Download instead.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Share your card" className="fixed inset-0 z-50 flex flex-col bg-ink/95 text-paper backdrop-blur" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="share-studio">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-lg font-extrabold">Share your card</p>
        <button aria-label="Close" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full border border-paper/30"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <div ref={boxRef} className="relative mx-4 flex-1 overflow-hidden">
        <div className="absolute left-1/2 top-1/2" style={{ width: size.w * scale, height: size.h * scale, transform: 'translate(-50%, -50%)' }}>
          <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: size.w, height: size.h }}>
            <ShareCard ref={cardRef} content={content} format={format} demo={data.isDemo} />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-xl space-y-3 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
        <div className="flex gap-2" role="radiogroup" aria-label="Card format">
          {(['story', 'square'] as CardFormat[]).map((f) => (
            <button key={f} role="radio" aria-checked={format === f} onClick={() => setFormat(f)} className={`flex-1 border-2 px-3 py-2 text-sm font-bold ${format === f ? 'border-lime bg-lime text-ink' : 'border-paper/30'}`}>
              {f === 'story' ? 'Story 9:16' : 'Square 1:1'}
            </button>
          ))}
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={showAmounts} onChange={(e) => setShowAmounts(e.target.checked)} className="mt-0.5 h-5 w-5 accent-lime" data-testid="show-amounts" />
          <span><strong>Show rounded money totals</strong> (money in / money out). Off by default. Cards never show names, account numbers, references or balances.</span>
        </label>
        <p className="flex items-center gap-2 text-xs text-paper/60"><ShieldCheck className="h-4 w-4" aria-hidden />The image is created on your device. Nothing is uploaded.</p>
        <div className="flex gap-2">
          {canShareFiles && (
            <button disabled={busy} onClick={share} className="flex flex-1 items-center justify-center gap-2 bg-lime px-4 py-3 font-extrabold text-ink disabled:opacity-50"><Share2 className="h-5 w-5" aria-hidden />Share</button>
          )}
          <button disabled={busy} onClick={download} data-testid="download-card" className="flex flex-1 items-center justify-center gap-2 border-2 border-paper px-4 py-3 font-bold disabled:opacity-50">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Download className="h-5 w-5" aria-hidden />}Download PNG
          </button>
        </div>
        {msg && <p role="status" className="text-sm text-lime">{msg}</p>}
      </div>
    </div>
  )
}

/** Decode a PNG data URL locally (no fetch, so it works under a strict CSP). */
function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(',')
  const mime = head.match(/data:([^;]+)/)?.[1] ?? 'image/png'
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
