export interface InkScrollBridge {
  /** Cumulative scroll distance in pixels (unbounded, allows continuous ink flow) */
  targetDistance: number
  /** Normalized scroll progress [0..1] within the active scrollable container */
  targetProgress: number
  /** Instantaneous scroll velocity impulse (decays smoothly via fluid viscosity) */
  velocityImpulse: number
  /** Notify the background when any scrollable container scrolls */
  notifyScroll: (scrollTop: number, scrollHeight: number, clientHeight: number) => void
  /** Trigger a gentle fluid swirl (e.g. on day switch or tab change) */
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
      // Clamp sudden jumps (e.g. switching days/tabs) so ink stays fluid rather than snapping
      const clampedDelta = Math.max(-140, Math.min(140, delta))
      bridge.targetDistance += clampedDelta * 0.0022
      bridge.targetProgress = Math.max(0, Math.min(1, scrollTop / maxScroll))
      bridge.velocityImpulse = Math.max(
        -2.6,
        Math.min(2.6, bridge.velocityImpulse + clampedDelta * 0.011),
      )
    },
    nudgeSwirl(strength = 0.85) {
      bridge.velocityImpulse = Math.max(
        -2.4,
        Math.min(2.4, bridge.velocityImpulse + strength),
      )
      bridge.targetDistance += strength * 0.18
    },
  }
  return bridge
}
