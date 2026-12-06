import { Volume1, Volume2, VolumeX } from 'lucide-react'
import { audio } from '../audio/engine'
import { useAudioState } from '../audio/useAudio'

export function AudioControls({ tone }: { tone?: 'paper' | 'ink' }) {
  useAudioState()
  const off = audio.muted || !audio.enabled
  const Icon = off ? VolumeX : audio.volume < 0.5 ? Volume1 : Volume2
  const color = tone === 'ink' ? 'text-ink' : tone === 'paper' ? 'text-paper' : ''
  return (
    <div className={`flex items-center gap-2 ${color}`} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        data-testid="mute-toggle"
        aria-pressed={!off}
        aria-label={off ? 'Turn sound on' : 'Mute sound'}
        className="grid h-10 w-10 place-items-center rounded-full border border-current/30 bg-black/10 backdrop-blur-sm"
        onClick={() => {
          if (!audio.enabled) {
            audio.enable()
            audio.startLoop()
          } else audio.setMuted(!audio.muted)
        }}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </button>
      <label className="hidden items-center gap-2 sm:flex">
        <span className="sr-only">Volume</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(audio.volume * 100)}
          onChange={(e) => audio.setVolume(Number(e.target.value) / 100)}
          className="h-1 w-20 accent-current"
          data-testid="volume"
          aria-label="Volume"
        />
      </label>
    </div>
  )
}
