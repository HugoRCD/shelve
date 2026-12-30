/**
 * Fetches a list each time its page opens, showing the last rows until the new ones arrive.
 * Relies on `purgeCachedData: false`.
 */
export function useListFetch<T>(url: string) {
  const { payload } = useNuxtApp()
  return useFetch<T[]>(url, { key: url, default: () => (payload.data[url] ?? []) as T[] })
}
