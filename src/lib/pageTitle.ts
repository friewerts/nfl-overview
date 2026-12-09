/**
 * Titel der aktuellen Seite – die nächste Seite beschriftet damit ihren Zurück-Button.
 * Gesetzt von `useDocumentTitle`.
 */
let current: string | undefined

export function setPageTitle(title: string | undefined) {
  current = title
}

export function getPageTitle(): string | undefined {
  return current
}
