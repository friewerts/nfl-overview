/**
 * Plattform-Erkennung für Verhalten, das sich zwischen Browser-Tab und installierter App
 * bzw. zwischen iOS und anderen Systemen unterscheidet.
 */

/** Läuft die App installiert (Home-Bildschirm / eigenes Fenster) statt im Browser-Tab? */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** Safari auf dem Mac: animiert das Wischen zurück (Trackpad) selbst */
function isDesktopSafari(): boolean {
  const ua = navigator.userAgent
  return /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)
}

const reducedMotionQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined

export function prefersReducedMotion(): boolean {
  return reducedMotionQuery?.matches ?? false
}

/** Seitenübergänge per View Transitions API (Chrome/Edge, Safari ab 18, Firefox ab 144) */
export function canAnimatePageTransitions(): boolean {
  return typeof document !== 'undefined' && typeof document.startViewTransition === 'function' && !prefersReducedMotion()
}

/**
 * Animiert der Browser Zurück/Vor selbst (Wischgeste mit Vorschau)? Dann darf die App bei
 * History-Navigation nicht zusätzlich animieren. Browser mit `hasUAVisualTransition` melden das pro
 * Navigation; für Safari ohne diese Angabe gilt: im Browser-Tab ja, als installierte App nein
 * (dort gibt es keine Zurück-Geste – die liefert die App selbst).
 */
export function browserAnimatesHistoryNavigation(): boolean {
  if ('hasUAVisualTransition' in PopStateEvent.prototype) return false
  return (isIOS() || isDesktopSafari()) && !isStandalone()
}

/** Braucht die App eine eigene Wisch-zurück-Geste? Nur als installierte App auf iPhone/iPad. */
export function needsOwnSwipeBack(): boolean {
  return isIOS() && isStandalone()
}

/** Kurzes haptisches Feedback (Android; iOS bietet dafür keine Web-API) */
export function haptic(pattern: number | number[] = 8): void {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  if (activation && !activation.hasBeenActive) return
  navigator.vibrate?.(pattern)
}
