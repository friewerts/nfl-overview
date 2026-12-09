import type { NewsArticle } from '../api/types'
import { useNow } from '../hooks/useNow'
import { formatRelative } from '../lib/format'
import { ExternalIcon } from './icons'

export function NewsList({ articles, compact }: { articles: NewsArticle[]; compact?: boolean }) {
  const now = useNow(60_000)
  return (
    <ul className={compact ? 'card divide-y divide-line' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'}>
      {articles.map((a) => {
        const content = (
          <>
            {a.image && !compact && (
              <img
                src={a.image}
                alt={a.imageAlt ?? ''}
                loading="lazy"
                decoding="async"
                crossOrigin="anonymous"
                className="aspect-video w-full bg-surface-3 object-cover"
              />
            )}
            <div className={compact ? 'flex gap-3 px-4 py-3' : 'flex flex-1 flex-col p-4'}>
              {a.image && compact && (
                <img
                  src={a.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  crossOrigin="anonymous"
                  className="h-16 w-24 shrink-0 rounded-lg bg-surface-3 object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-2 text-[11px] font-medium text-ink-3">
                  <span className="uppercase">{a.type === 'Media' ? 'Video' : 'Artikel'}</span>
                  <span>·</span>
                  <time dateTime={a.published}>{formatRelative(a.published, now)}</time>
                  {a.premium && <span className="rounded bg-warning-soft px-1 text-warning">ESPN+</span>}
                </div>
                <h3 className="leading-snug font-semibold">{a.headline}</h3>
                {a.description && a.description !== a.headline && !compact && (
                  <p className="mt-1.5 line-clamp-3 text-sm text-ink-2">{a.description}</p>
                )}
              </div>
              {a.url && !compact && (
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent-ink">
                  Bei ESPN lesen <ExternalIcon size={13} />
                </span>
              )}
            </div>
          </>
        )
        return (
          <li key={a.id} className={compact ? '' : 'card flex flex-col overflow-hidden'}>
            {a.url ? (
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="tap-row flex h-full flex-col hover:bg-surface-2">
                {content}
              </a>
            ) : (
              content
            )}
          </li>
        )
      })}
    </ul>
  )
}
