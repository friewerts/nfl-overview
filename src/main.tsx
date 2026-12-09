import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'
import { RouterProvider } from 'react-router/dom'
import { router } from './router'
import './index.css'

const DAY = 24 * 60 * 60 * 1000

// iOS Safari zeigt :active-Zustände (Touch-Feedback) nur, wenn ein Touch-Listener registriert ist
document.addEventListener('touchstart', () => {}, { passive: true })

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Persistierte Daten bleiben 2 Tage nutzbar (Offline-Modus)
      gcTime: 2 * DAY,
      retry: (failureCount, error) => {
        // Offline nicht endlos warten – lieber sofort die Offline-Meldung zeigen
        if (!navigator.onLine) return false
        const status = (error as { status?: number } | null)?.status
        if (status && status >= 400 && status < 500 && status !== 429) return false
        return failureCount < 2
      },
      refetchOnWindowFocus: true,
      networkMode: 'offlineFirst',
    },
  },
})

const persister = createAsyncStoragePersister({
  storage: {
    getItem: (key) => get<string>(key).then((v) => v ?? null),
    setItem: (key, value) => set(key, value),
    removeItem: (key) => del(key),
  },
  key: 'nfl-overview-query-cache',
  throttleTime: 2000,
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 2 * DAY,
        buster: __APP_VERSION__,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => query.state.status === 'success',
        },
      }}
    >
      <RouterProvider router={router} />
    </PersistQueryClientProvider>
  </StrictMode>,
)
