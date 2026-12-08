import { useNews } from '../api/queries'
import { NewsList } from '../components/NewsList'
import { RefreshButton } from '../components/RefreshButton'
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export default function NewsPage() {
  const { data, error, isPending, isFetching, dataUpdatedAt, refetch } = useNews(undefined, 30)
  useDocumentTitle('News')
  return (
    <div>
      <PageHeader
        title="News"
        subtitle="Aktuelle Meldungen von ESPN (englisch)"
        actions={data && <RefreshButton updatedAt={dataUpdatedAt} fetching={isFetching} onRefresh={() => void refetch()} />}
      />
      {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
      {isPending && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      )}
      {data && data.length === 0 && <EmptyState title="Keine News verfügbar" />}
      {data && data.length > 0 && <NewsList articles={data} />}
    </div>
  )
}
