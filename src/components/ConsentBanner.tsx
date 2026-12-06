import { useState } from 'react'
import { getConsent, setConsent } from '../analytics'

export function ConsentBanner({ onPrivacy }: { onPrivacy: () => void }) {
  const [open, setOpen] = useState(() => getConsent() === null)
  if (!open) return null
  return (
    <div role="dialog" aria-label="Analytics choice" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl border-2 border-paper bg-ink p-4 text-sm text-paper shadow-[6px_6px_0_#C6FF3D] sm:inset-x-auto sm:right-4">
      <p className="font-semibold">Can we count visits?</p>
      <p className="mt-1 opacity-80">
        Optional, anonymous page-view counts via Vercel Web Analytics — homepage and info pages only. Never your statement, amounts or results. Saying no changes nothing.{' '}
        <button className="underline" onClick={onPrivacy}>Details</button>
      </p>
      <div className="mt-3 flex gap-2">
        <button data-testid="consent-accept" className="bg-lime px-4 py-2 font-bold text-ink" onClick={() => { setConsent('granted'); setOpen(false) }}>Allow</button>
        <button data-testid="consent-decline" className="border border-paper/50 px-4 py-2 font-bold" onClick={() => { setConsent('denied'); setOpen(false) }}>No thanks</button>
      </div>
    </div>
  )
}
