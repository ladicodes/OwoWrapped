import { useSyncExternalStore } from 'react'
import { audio } from './engine'

export function useAudioState() {
  return useSyncExternalStore(
    (fn) => audio.subscribe(fn),
    () => `${audio.enabled}|${audio.muted}|${audio.volume}|${audio.looping}`,
  )
}
