import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useLocation } from 'react-router'
import { useGoBack, useIsDetailPage } from '../lib/navigation'
import { haptic, needsOwnSwipeBack } from '../lib/platform'
import { RefreshIcon } from './icons'

/*
 * Touch-Gesten wie in nativen Apps. Beide arbeiten direkt am DOM (kein React-Render pro
 * Touch-Event) und sperren sich über `data-gesture` am Ziel-Element gegenseitig.
 */

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

function inViewTransition(): boolean {
  try {
    return document.documentElement.matches(':active-view-transition')
  } catch {
    return false
  }
}

function startsOnControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"], [data-no-gesture]') !== null
}

/* ------------------------------------------------------------------ */
/* Pull-to-Refresh                                                      */
/* ------------------------------------------------------------------ */

/** Gedämpfte Zugstrecke ab der beim Loslassen aktualisiert wird */
const PULL_THRESHOLD = 64
/** Position, an der die Seite während des Ladens stehen bleibt */
const PULL_HOLD = 52
const PULL_MAX = 132
/** Durchmesser des Indikators */
const INDICATOR = 36

/** Gummiband: anfangs 1:2, mit zunehmender Strecke immer zäher */
function damp(distance: number): number {
  return Math.min(PULL_MAX, (distance * 0.55) / (1 + distance / 700))
}

/** Am oberen Rand nach unten ziehen lädt alle Daten der aktuellen Seite neu. */
export function PullToRefresh({ targetRef }: { targetRef: RefObject<HTMLElement | null> }) {
  const queryClient = useQueryClient()
  const indicatorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = targetRef.current
    const indicator = indicatorRef.current
    if (!target || !indicator) return

    let start: { x: number; y: number } | null = null
    let pulling = false
    let armed = false
    let refreshing = false

    const show = (offset: number, animate: boolean) => {
      const transition = animate ? `transform 0.4s ${EASE}` : 'none'
      target.style.transition = transition
      target.style.transform = offset > 0 ? `translate3d(0, ${offset}px, 0)` : ''
      indicator.style.transition = animate ? `transform 0.4s ${EASE}, opacity 0.25s ease-out` : 'none'
      indicator.style.opacity = String(Math.min(1, offset / PULL_THRESHOLD))
      const scale = 0.6 + 0.4 * Math.min(1, offset / PULL_THRESHOLD)
      indicator.style.transform = `translate3d(0, ${offset / 2 - INDICATOR / 2}px, 0) scale(${scale})`
      indicator.style.setProperty('--ptr-rotate', `${Math.min(1, offset / PULL_THRESHOLD) * 300}deg`)
    }

    const finish = () => {
      refreshing = false
      indicator.classList.remove('is-refreshing')
      show(0, true)
      window.setTimeout(() => {
        if (!pulling && !refreshing) {
          target.style.transition = ''
          delete target.dataset.gesture
        }
      }, 420)
    }

    const refresh = async () => {
      refreshing = true
      indicator.classList.add('is-refreshing')
      show(PULL_HOLD, true)
      const minimum = new Promise((resolve) => window.setTimeout(resolve, 650))
      const timeout = new Promise((resolve) => window.setTimeout(resolve, 12_000))
      await Promise.race([Promise.allSettled([queryClient.refetchQueries({ type: 'active' }), minimum]), timeout])
      finish()
    }

    const onStart = (event: TouchEvent) => {
      start = null
      const touch = event.touches[0]
      if (refreshing || event.touches.length !== 1 || !touch) return
      if (window.scrollY > 0 || target.dataset.gesture || startsOnControl(event.target) || inViewTransition()) return
      start = { x: touch.clientX, y: touch.clientY }
    }

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch) return
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (!pulling) {
        // Richtung bei der ersten Bewegung festlegen: nur klar nach unten gehört uns
        if (dy <= 0 || Math.abs(dx) > dy || target.dataset.gesture || window.scrollY > 0) {
          start = null
          return
        }
        pulling = true
        target.dataset.gesture = 'pull'
      }
      if (event.cancelable) event.preventDefault()
      const offset = damp(Math.max(0, dy))
      if (!armed && offset >= PULL_THRESHOLD) {
        armed = true
        indicator.classList.add('is-armed')
        haptic()
      } else if (armed && offset < PULL_THRESHOLD) {
        armed = false
        indicator.classList.remove('is-armed')
      }
      show(offset, false)
    }

    const onEnd = () => {
      start = null
      if (!pulling) return
      pulling = false
      indicator.classList.remove('is-armed')
      if (armed) {
        armed = false
        void refresh()
      } else {
        finish()
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [targetRef, queryClient])

  return (
    <div
      ref={indicatorRef}
      aria-hidden="true"
      className="ptr-indicator pointer-events-none fixed left-1/2 z-20 -ml-[18px] flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-accent-ink opacity-0 shadow-md"
    >
      <RefreshIcon size={18} strokeWidth={2.2} className="ptr-icon" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Wisch-zurück vom linken Rand                                         */
/* ------------------------------------------------------------------ */

/** Breite der Randzone, in der die Geste beginnen muss */
const EDGE = 24

/**
 * Auf Detailseiten vom linken Rand nach rechts wischen = zurück. Nur dort, wo das System keine
 * eigene Geste hat (installierte App auf iPhone/iPad). Die Seite folgt dem Finger; losgelassen wird
 * je nach Strecke und Tempo zurück navigiert oder die Seite schnappt zurück.
 */
export function SwipeBack({ targetRef }: { targetRef: RefObject<HTMLElement | null> }) {
  const detail = useIsDetailPage()
  const goBack = useGoBack()
  const location = useLocation()
  const backdropRef = useRef<HTMLDivElement>(null)
  const goBackRef = useRef(goBack)
  const completing = useRef(false)
  const enabled = detail && needsOwnSwipeBack()

  useEffect(() => {
    goBackRef.current = goBack
  }, [goBack])

  // Nach dem Zurück-Navigieren: Seite wieder an ihren Platz, neue Seite kurz einblenden
  useLayoutEffect(() => {
    const target = targetRef.current
    if (!completing.current || !target) return
    completing.current = false
    target.style.transition = ''
    target.style.transform = ''
    target.classList.remove('is-swiping')
    delete target.dataset.gesture
    if (backdropRef.current) backdropRef.current.style.opacity = '0'
    target.classList.add('swipe-reveal')
    const done = () => target.classList.remove('swipe-reveal')
    target.addEventListener('animationend', done, { once: true })
    window.setTimeout(done, 400)
  }, [location.key, targetRef])

  useEffect(() => {
    const target = targetRef.current
    const backdrop = backdropRef.current
    if (!enabled || !target || !backdrop) return

    let start: { x: number; y: number } | null = null
    let tracking = false
    let offset = 0
    let samples: { x: number; t: number }[] = []

    const show = (x: number, animate: boolean, duration = 0.32) => {
      const width = window.innerWidth
      target.style.transition = animate ? `transform ${duration}s ${EASE}` : 'none'
      target.style.transform = `translate3d(${x}px, 0, 0)`
      backdrop.style.transition = animate ? `opacity ${duration}s ${EASE}` : 'none'
      backdrop.style.opacity = String(Math.max(0, 1 - x / width))
    }

    const reset = () => {
      target.style.transition = ''
      target.style.transform = ''
      target.classList.remove('is-swiping')
      backdrop.style.opacity = '0'
      delete target.dataset.gesture
    }

    const onStart = (event: TouchEvent) => {
      start = null
      const touch = event.touches[0]
      if (event.touches.length !== 1 || !touch || touch.clientX > EDGE) return
      if (target.dataset.gesture || inViewTransition()) return
      start = { x: touch.clientX, y: touch.clientY }
      samples = [{ x: touch.clientX, t: event.timeStamp }]
    }

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch) return
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (!tracking) {
        // Nur eine klar waagerechte Bewegung nach rechts gehört uns
        if (dx <= 0 || Math.abs(dy) >= dx || target.dataset.gesture) {
          start = null
          return
        }
        tracking = true
        target.dataset.gesture = 'swipe'
        target.classList.add('is-swiping')
      }
      if (event.cancelable) event.preventDefault()
      offset = Math.max(0, dx)
      samples.push({ x: touch.clientX, t: event.timeStamp })
      if (samples.length > 6) samples.shift()
      show(offset, false)
    }

    const onEnd = (event: TouchEvent) => {
      start = null
      if (!tracking) return
      tracking = false
      const width = window.innerWidth
      // Tempo über die letzten ~100 ms
      const last = samples[samples.length - 1]
      const first = samples.find((s) => last && last.t - s.t <= 100) ?? samples[0]
      const velocity = last && first && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0
      const complete = event.type === 'touchend' && (offset > width * 0.4 || (velocity > 0.35 && offset > 24))
      if (complete) {
        const duration = Math.max(0.16, Math.min(0.3, (width - offset) / Math.max(velocity, 1.2) / 1000))
        show(width, true, duration)
        window.setTimeout(() => {
          completing.current = true
          goBackRef.current({ animated: false })
          // Falls die Navigation ausbleibt, die Seite nicht verschoben stehen lassen
          window.setTimeout(() => {
            if (completing.current) {
              completing.current = false
              reset()
            }
          }, 1000)
        }, duration * 1000)
      } else {
        show(0, true)
        window.setTimeout(() => {
          if (!tracking) reset()
        }, 340)
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [enabled, targetRef])

  return <div ref={backdropRef} aria-hidden="true" className="swipe-backdrop pointer-events-none fixed inset-0 opacity-0" />
}
