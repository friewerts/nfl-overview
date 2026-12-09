/**
 * Titel der aktuellen Seite – die nächste Seite beschriftet damit ihren Zurück-Button,
 * die Navigationsleiste zeigt ihn als kompakten Titel.
 */
let documentTitle: string | undefined

/** Gesetzt von `useDocumentTitle` */
export function setPageTitle(title: string | undefined) {
  documentTitle = title
}

/** Text eines großen Seitentitels: eigener Kurztitel im Attribut, sonst der Textinhalt */
export function largeTitleText(el: HTMLElement): string | undefined {
  const label = el.dataset.largeTitle
  // `data-large-title` ohne Wert schreibt React als "true"
  return (label && label !== 'true' ? label : el.textContent?.trim()) || undefined
}

/** Kurzer Titel der aktuellen Seite: der große Seitentitel, sonst der Dokumenttitel */
export function getPageTitle(): string | undefined {
  const el = document.querySelector<HTMLElement>('main [data-large-title]')
  return (el && largeTitleText(el)) || documentTitle
}
