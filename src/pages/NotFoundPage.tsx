import { Link } from 'react-router'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export default function NotFoundPage() {
  useDocumentTitle('Nicht gefunden')
  return (
    <div className="card mx-auto mt-8 max-w-md p-8 text-center">
      <p className="text-5xl font-bold text-ink-3">404</p>
      <h1 className="mt-2 text-lg font-semibold">Seite nicht gefunden</h1>
      <p className="mt-1 text-sm text-ink-2">Diese Seite gibt es nicht (mehr).</p>
      <Link to="/" className="tap mt-5 inline-block rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90">
        Zu den Spielen
      </Link>
    </div>
  )
}
