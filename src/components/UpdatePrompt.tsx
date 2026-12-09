import { useRegisterSW } from 'virtual:pwa-register/react'

const UPDATE_CHECK_MS = 60 * 60 * 1000

/** Hinweis, sobald eine neue App-Version bereitsteht (Service-Worker-Update). */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      // Stündlich nach Updates schauen – PWAs bleiben oft tagelang geöffnet
      setInterval(() => {
        if (navigator.onLine) void registration.update()
      }, UPDATE_CHECK_MS)
    },
  })

  if (!needRefresh) return null

  return (
    <div
      role="status"
      style={{ viewTransitionName: 'update-prompt' }}
      className="animate-toast-in fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-surface p-3 pl-4 shadow-lg md:bottom-6"
    >
      <p className="flex-1 text-sm">Eine neue Version ist verfügbar.</p>
      <button type="button" onClick={() => setNeedRefresh(false)} className="tap-dim rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-surface-3">
        Später
      </button>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="tap rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white hover:opacity-90"
      >
        Aktualisieren
      </button>
    </div>
  )
}
