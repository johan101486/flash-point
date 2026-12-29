import type { SoundCue } from '@/shared/types'

let audioCtx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) audioCtx = new Ctor()
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined)
  }
  return audioCtx
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
): void {
  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freqStart, now)
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration)
  }
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

let noiseBuffer: AudioBuffer | null = null

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const length = Math.floor(ctx.sampleRate * 0.6)
  const buf = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1
  }
  noiseBuffer = buf
  return buf
}

function playNoiseBurst(
  ctx: AudioContext,
  duration: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  q = 1,
  delay = 0,
): void {
  const now = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  src.buffer = getNoiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(freqStart, now)
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration)
  }
  filter.Q.value = q
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start(now)
  src.stop(now + duration + 0.03)
}

export function playSound(cue: SoundCue | null | undefined, muted: boolean): void {
  if (!cue || muted) return
  const ctx = getContext()
  if (!ctx) return

  try {
    switch (cue) {
      case 'move':
        playTone(ctx, 280, 340, 0.09, 'triangle', 0.08)
        break
      case 'door':
        playTone(ctx, 220, 160, 0.12, 'square', 0.05)
        break
      case 'chop':
        playTone(ctx, 180, 82, 0.13, 'sawtooth', 0.065)
        playNoiseBurst(ctx, 0.08, 'bandpass', 1400, 480, 0.09, 1.4)
        break
      case 'extinguish':
        playNoiseBurst(ctx, 0.24, 'highpass', 2200, 900, 0.075, 0.9)
        playTone(ctx, 480, 260, 0.14, 'sine', 0.04)
        break
      case 'pickup':
        playTone(ctx, 420, 560, 0.12, 'triangle', 0.08)
        break
      case 'rescue':
        playTone(ctx, 440, 440, 0.1, 'triangle', 0.09, 0)
        playTone(ctx, 554, 554, 0.1, 'triangle', 0.09, 0.09)
        playTone(ctx, 659, 659, 0.18, 'triangle', 0.1, 0.18)
        break
      case 'explosion':
        playTone(ctx, 125, 38, 0.36, 'sawtooth', 0.1)
        playNoiseBurst(ctx, 0.44, 'lowpass', 620, 110, 0.16, 0.8)
        break
      case 'knockdown':
        playTone(ctx, 300, 110, 0.28, 'sawtooth', 0.08)
        break
      case 'turn':
        playTone(ctx, 360, 420, 0.1, 'sine', 0.05)
        break
      case 'undo':
        playTone(ctx, 390, 260, 0.1, 'triangle', 0.06)
        break
      case 'scan':
        playTone(ctx, 640, 880, 0.16, 'sine', 0.06)
        break
      case 'defuse':
        playTone(ctx, 500, 680, 0.14, 'triangle', 0.07)
        break
      case 'deckgun':
        playTone(ctx, 260, 120, 0.24, 'sawtooth', 0.09)
        break
      case 'drive':
        playTone(ctx, 160, 210, 0.22, 'sawtooth', 0.05)
        break
      case 'swap':
        playTone(ctx, 380, 520, 0.12, 'sine', 0.06)
        break
      case 'win':
        playTone(ctx, 523, 523, 0.12, 'triangle', 0.1, 0)
        playTone(ctx, 659, 659, 0.12, 'triangle', 0.1, 0.12)
        playTone(ctx, 784, 784, 0.12, 'triangle', 0.1, 0.24)
        playTone(ctx, 1046, 1046, 0.32, 'triangle', 0.11, 0.36)
        break
      case 'lose':
        playTone(ctx, 330, 260, 0.22, 'sawtooth', 0.07, 0)
        playTone(ctx, 240, 150, 0.38, 'sawtooth', 0.08, 0.22)
        break
      case 'error':
        playTone(ctx, 180, 140, 0.11, 'square', 0.05)
        break
    }
  } catch {
    // Ignore autoplay/device audio restrictions
  }
}
