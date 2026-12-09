import { isRouteErrorResponse, useRouteError } from 'react-router'

/**
 * Fehlerseite für unerwartete Fehler (z. B. ein Chunk, der nach einem Update nicht
 * mehr existiert). Bewusst ohne Abhängigkeiten auf andere App-Komponenten.
 */
export function RouteError() {
  const error = useRouteError()
  const chunkError = error instanceof Error && /dynamically imported module|Failed to fetch|Importing a module script failed/i.test(error.message)
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unbekannter Fehler'

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold">{chunkError ? 'Neue Version verfügbar' : 'Da ist etwas schiefgelaufen'}</h1>
        <p className="mt-2 text-sm text-ink-2">
          {chunkError ? 'Die App wurde aktualisiert. Bitte einmal neu laden.' : message}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="tap mt-5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Neu laden
        </button>
      </div>
    </div>
  )
}
