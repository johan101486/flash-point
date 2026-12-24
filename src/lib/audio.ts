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
        playTone(ctx, 180, 90, 0.14, 'sawtooth', 0.07)
        break
      case 'extinguish':
        playTone(ctx, 520, 300, 0.16, 'sine', 0.07)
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
        playTone(ctx, 140, 45, 0.35, 'sawtooth', 0.11)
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
