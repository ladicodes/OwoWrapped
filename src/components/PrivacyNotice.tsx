import { ShieldCheck } from 'lucide-react'

export const PRIVACY_LINE = 'No BVN. No PIN. No OTP. No signup. Your bank statement never leaves your browser. We do not store your financial data.'

export function PrivacyNotice({ variant = 'bar', className = '' }: { variant?: 'bar' | 'compact' | 'inverse'; className?: string }) {
  if (variant === 'compact') {
    return (
      <p className={`flex items-start gap-2 text-[11px] font-medium leading-snug opacity-95 ${className}`} data-testid="privacy-notice">
        <ShieldCheck className="mt-[1px] h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{PRIVACY_LINE}</span>
      </p>
    )
  }
  const inverse = variant === 'inverse'
  return (
    <div
      className={`flex items-start gap-3 border-l-4 px-4 py-3 text-sm font-semibold leading-snug ${inverse ? 'border-ink bg-ink/5 text-ink' : 'border-lime bg-lime/10 text-paper'} ${className}`}
      data-testid="privacy-notice"
      role="note"
    >
      <ShieldCheck className={`mt-0.5 h-5 w-5 shrink-0 ${inverse ? 'text-ink' : 'text-lime'}`} aria-hidden />
      <span>{PRIVACY_LINE}</span>
    </div>
  )
}
