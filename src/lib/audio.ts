import type { SoundCue } from '@/shared/types'

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) audioCtx = new Ctor()
  }
  return audioCtx
}

function playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08) {
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {})
  }
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, ctx.currentTime)
  gain.gain.setValueAtTime(0.001, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + duration + 0.02)
}

export function playSoundCue(cue: SoundCue | null | undefined, enabled = true): void {
  if (!enabled || !cue) return
  try {
    switch (cue) {
      case 'move':
        playTone(320, 0.07, 'sine', 0.04)
        break
      case 'extinguish':
        playTone(520, 0.14, 'triangle', 0.05)
        break
      case 'chop':
        playTone(160, 0.11, 'square', 0.05)
        break
      case 'door':
        playTone(240, 0.08, 'triangle', 0.04)
        break
      case 'pickup':
        playTone(580, 0.12, 'sine', 0.06)
        break
      case 'rescue':
        playTone(523, 0.12, 'sine', 0.07)
        window.setTimeout(() => playTone(659, 0.18, 'sine', 0.07), 90)
        break
      case 'explosion':
        playTone(92, 0.34, 'sawtooth', 0.11)
        break
      case 'smoke':
        playTone(210, 0.14, 'sine', 0.04)
        break
      case 'fire':
      case 'flashover':
        playTone(280, 0.18, 'sawtooth', 0.06)
        break
      case 'win':
        playTone(523, 0.14, 'triangle', 0.08)
        window.setTimeout(() => playTone(659, 0.14, 'triangle', 0.08), 110)
        window.setTimeout(() => playTone(784, 0.28, 'triangle', 0.09), 220)
        break
      case 'lose':
        playTone(220, 0.2, 'sawtooth', 0.08)
        window.setTimeout(() => playTone(165, 0.32, 'sawtooth', 0.08), 170)
        break
      case 'swap':
      case 'drive':
      case 'turn':
        playTone(400, 0.09, 'triangle', 0.05)
        break
      case 'error':
        playTone(150, 0.14, 'square', 0.05)
        break
      case 'alert':
        playTone(620, 0.12, 'sine', 0.06)
        break
    }
  } catch {
    // Ignore autoplay errors
  }
}
