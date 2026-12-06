/**
 * Original, synthesised sound for OwoWrapped. Everything is generated with the
 * Web Audio API at runtime — no samples, no network. The groove is a warm,
 * mid-tempo pattern built on a 3-3-2 clave feel with a pitched "log drum"
 * bass and a marimba-like pluck in A minor pentatonic. It is written from
 * scratch and does not reproduce any existing song.
 *
 * The AudioContext is only created from an explicit user gesture.
 */

const BPM = 104
const STEP = 60 / BPM / 4 // 16th note
const PENTA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33] // A minor pentatonic
const BASS = [55, 65.41, 73.42, 82.41, 98]

// 32-step (2 bar) patterns
const KICK = new Set([0, 6, 8, 16, 22, 24, 27])
const CLAVE = new Set([0, 3, 6, 10, 12, 16, 19, 22, 26, 28])
const CLAP = new Set([4, 12, 20, 28])
const BASS_STEPS: Record<number, number> = { 3: 0, 7: 2, 11: 1, 14: 0, 19: 0, 23: 3, 27: 4, 30: 2 }
const PLUCK_STEPS: Record<number, number> = { 2: 4, 5: 5, 9: 6, 13: 4, 18: 3, 21: 4, 25: 5, 29: 2 }

type Listener = () => void

class AudioEngine {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private music!: GainNode
  private sfx!: GainNode
  private noise!: AudioBuffer
  private timer: number | null = null
  private nextTime = 0
  private step = 0
  private listeners = new Set<Listener>()
  private lastTick = 0

  volume = 0.7
  muted = false
  enabled = false
  looping = false

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  private emit() {
    for (const fn of this.listeners) fn()
  }

  /** Must be called from a click / tap / key handler. */
  enable() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      this.ctx = new Ctor()
      this.master = this.ctx.createGain()
      this.music = this.ctx.createGain()
      this.sfx = this.ctx.createGain()
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.ratio.value = 3
      this.music.gain.value = 0.38
      this.sfx.gain.value = 0.6
      this.music.connect(this.master)
      this.sfx.connect(this.master)
      this.master.connect(comp)
      comp.connect(this.ctx.destination)
      const len = this.ctx.sampleRate
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    }
    void this.ctx.resume()
    this.enabled = true
    this.muted = false
    this.applyGain()
    this.emit()
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v))
    this.applyGain()
    this.emit()
  }

  setMuted(m: boolean) {
    if (!m && !this.ctx) this.enable()
    this.muted = m
    this.applyGain()
    this.emit()
  }

  private applyGain() {
    if (!this.ctx) return
    const target = this.muted ? 0 : this.volume * 0.9
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05)
  }

  startLoop() {
    if (!this.ctx || this.timer !== null) return
    this.looping = true
    this.step = 0
    this.nextTime = this.ctx.currentTime + 0.08
    this.music.gain.cancelScheduledValues(this.ctx.currentTime)
    this.music.gain.setValueAtTime(0.0001, this.ctx.currentTime)
    this.music.gain.exponentialRampToValueAtTime(0.38, this.ctx.currentTime + 1.5)
    this.timer = window.setInterval(() => this.schedule(), 25)
    this.emit()
  }

  stopLoop() {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    this.looping = false
    this.emit()
  }

  /** Duck the music under a big moment. */
  duck(seconds = 1.2) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.music.gain.cancelScheduledValues(t)
    this.music.gain.setTargetAtTime(0.12, t, 0.05)
    this.music.gain.setTargetAtTime(0.38, t + seconds, 0.4)
  }

  /** Pause/resume all sound when the tab is hidden/shown (does not change the user's mute choice). */
  setHidden(hidden: boolean) {
    if (!this.ctx) return
    void (hidden ? this.ctx.suspend() : this.ctx.resume())
  }

  /** Number of loop schedulers running (0 or 1). Exposed for tests. */
  get schedulers() {
    return this.timer === null ? 0 : 1
  }

  async dispose() {
    this.stopLoop()
    const ctx = this.ctx
    this.ctx = null
    this.enabled = false
    if (ctx) await ctx.close().catch(() => undefined)
    this.emit()
  }

  private schedule() {
    const ctx = this.ctx
    if (!ctx) return
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step % 32, this.nextTime)
      this.nextTime += STEP
      this.step++
    }
  }

  private playStep(s: number, t: number) {
    const swing = s % 2 === 1 ? STEP * 0.12 : 0
    const at = t + swing
    if (KICK.has(s)) this.kick(at, this.music, 0.9)
    if (CLAVE.has(s)) this.click(at, 0.22)
    if (CLAP.has(s)) this.clap(at, 0.25)
    this.shaker(at, s % 4 === 2 ? 0.16 : 0.07)
    if (s in BASS_STEPS) this.logDrum(at, BASS[BASS_STEPS[s]], 0.55)
    // The pluck enters every other phrase so the loop breathes.
    if (s in PLUCK_STEPS && Math.floor(this.step / 64) % 2 === 1) this.pluck(at, PENTA[PLUCK_STEPS[s]], 0.16, this.music)
  }

  // ----- voices -----
  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }

  private kick(t: number, out: AudioNode, level: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(130, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18)
    this.env(g, t, level, 0.004, 0.32)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + 0.4)
  }

  private logDrum(t: number, freq: number, level: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const o2 = ctx.createOscillator()
    const g = ctx.createGain()
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 600
    o.type = 'sine'
    o2.type = 'triangle'
    o.frequency.setValueAtTime(freq * 2.2, t)
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.06)
    o2.frequency.setValueAtTime(freq * 2, t)
    this.env(g, t, level, 0.006, 0.42)
    o.connect(g)
    o2.connect(f).connect(g)
    g.connect(this.music)
    o.start(t)
    o2.start(t)
    o.stop(t + 0.5)
    o2.stop(t + 0.5)
  }

  private noiseHit(t: number, level: number, type: BiquadFilterType, freq: number, decay: number, out: AudioNode) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    this.env(g, t, level, 0.002, decay)
    src.connect(f).connect(g).connect(out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + decay + 0.05)
  }

  private shaker(t: number, level: number) {
    this.noiseHit(t, level, 'highpass', 7000, 0.05, this.music)
  }
  private clap(t: number, level: number) {
    this.noiseHit(t, level, 'bandpass', 1500, 0.12, this.music)
    this.noiseHit(t + 0.012, level * 0.7, 'bandpass', 1800, 0.1, this.music)
  }
  private click(t: number, level: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'square'
    o.frequency.value = 1750
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 2200
    this.env(g, t, level * 0.5, 0.001, 0.03)
    o.connect(f).connect(g).connect(this.music)
    o.start(t)
    o.stop(t + 0.05)
  }

  private pluck(t: number, freq: number, level: number, out: AudioNode) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    this.env(g, t, level, 0.003, 0.55)
    for (const [mult, amp] of [[1, 1], [4, 0.18], [10, 0.05]] as const) {
      const o = ctx.createOscillator()
      const og = ctx.createGain()
      o.type = mult === 1 ? 'triangle' : 'sine'
      o.frequency.value = freq * mult
      og.gain.value = amp
      o.connect(og).connect(g)
      o.start(t)
      o.stop(t + 0.7)
    }
    g.connect(out)
  }

  private now() {
    return this.ctx ? this.ctx.currentTime + 0.01 : 0
  }
  private ready() {
    return !!this.ctx && this.enabled && !this.muted
  }

  // ----- public sound effects -----
  transition() {
    if (!this.ready()) return
    const t = this.now()
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 2
    f.frequency.setValueAtTime(500, t)
    f.frequency.exponentialRampToValueAtTime(3500, t + 0.22)
    const g = ctx.createGain()
    this.env(g, t, 0.18, 0.03, 0.22)
    src.connect(f).connect(g).connect(this.sfx)
    src.start(t)
    src.stop(t + 0.3)
    this.kick(t + 0.02, this.sfx, 0.35)
  }

  hit() {
    if (!this.ready()) return
    this.kick(this.now(), this.sfx, 0.5)
  }

  tick() {
    if (!this.ready()) return
    const nowMs = performance.now()
    if (nowMs - this.lastTick < 70) return
    this.lastTick = nowMs
    this.pluck(this.now(), 1318.5, 0.05, this.sfx)
  }

  reveal() {
    if (!this.ready()) return
    const t = this.now()
    this.pluck(t, 523.25, 0.22, this.sfx)
    this.pluck(t + 0.1, 783.99, 0.22, this.sfx)
  }

  celebrate() {
    if (!this.ready()) return
    const t = this.now()
    ;[440, 523.25, 659.25, 880, 1046.5].forEach((f, i) => this.pluck(t + i * 0.07, f, 0.2, this.sfx))
    for (let i = 0; i < 8; i++) this.noiseHit(t + i * 0.045, 0.12, 'highpass', 8000, 0.05, this.sfx)
  }

  personality() {
    if (!this.ready()) return
    const t = this.now()
    this.duck(2.4)
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(200, t)
    f.frequency.exponentialRampToValueAtTime(6000, t + 0.9)
    const g = ctx.createGain()
    this.env(g, t, 0.14, 0.85, 0.15)
    src.connect(f).connect(g).connect(this.sfx)
    src.start(t)
    src.stop(t + 1.1)
    const at = t + 0.95
    this.kick(at, this.sfx, 0.8)
    ;[220, 261.63, 329.63, 440, 659.25].forEach((fr) => this.pluck(at, fr, 0.14, this.sfx))
    ;[880, 1046.5, 1318.5].forEach((fr, i) => this.pluck(at + 0.18 + i * 0.09, fr, 0.12, this.sfx))
  }
}

export const audio = new AudioEngine()
