import { useEffect } from 'react'
import { setPageTitle } from '../lib/pageTitle'

const APP = 'NFL Overview'

/** Setzt den Dokumenttitel – er dient auch als Beschriftung des Zurück-Buttons auf der nächsten Seite. */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP
    setPageTitle(title)
  }, [title])
}
