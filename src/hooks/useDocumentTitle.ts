import { useLayoutEffect } from 'react'
import { setPageTitle } from '../lib/pageTitle'

const APP = 'NFL Overview'

/** Setzt den Dokumenttitel und den Titel für die Navigationsleiste. */
export function useDocumentTitle(title?: string) {
  // Layout-Effekt: Die Navigationsleiste soll schon im ersten Frame der neuen Seite stimmen
  useLayoutEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP
    setPageTitle(title)
  }, [title])
}
