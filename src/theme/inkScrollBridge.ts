export interface InkScrollBridge {
  /** Cumulative scroll distance (unbounded, drives continuous fluid ink travel) */
  targetDistance: number
  /** Normalized scroll progress [0..1] within the active scrollable container */
  targetProgress: number
  /** Instantaneous scroll velocity impulse (decays smoothly via fluid viscosity) */
  velocityImpulse: number
  /** Notify the background when any scrollable container scrolls */
  notifyScroll: (scrollTop: number, scrollHeight: number, clientHeight: number) => void
  /** Trigger a fluid swirl (e.g. on day switch or tab change) */
  nudgeSwirl: (strength?: number) => void
}

export function createInkScrollBridge(): InkScrollBridge {
  let lastScrollTop = 0
  const bridge: InkScrollBridge = {
    targetDistance: 0,
    targetProgress: 0,
    velocityImpulse: 0,
    notifyScroll(scrollTop: number, scrollHeight: number, clientHeight: number) {
      const maxScroll = Math.max(1, scrollHeight - clientHeight)
      const delta = scrollTop - lastScrollTop
      lastScrollTop = scrollTop
      // Clamp sudden jumps (e.g. switching days/tabs) while keeping normal scrolling super responsive
      const clampedDelta = Math.max(-180, Math.min(180, delta))
      bridge.targetDistance += clampedDelta * 0.0046
      bridge.targetProgress = Math.max(0, Math.min(1, scrollTop / maxScroll))
      bridge.velocityImpulse = Math.max(
        -3.6,
        Math.min(3.6, bridge.velocityImpulse + clampedDelta * 0.022),
      )
    },
    nudgeSwirl(strength = 1.15) {
      bridge.velocityImpulse = Math.max(
        -3.2,
        Math.min(3.2, bridge.velocityImpulse + strength),
      )
      bridge.targetDistance += strength * 0.28
    },
  }
  return bridge
}
