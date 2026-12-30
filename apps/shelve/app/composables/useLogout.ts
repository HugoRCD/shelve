export async function useLogout() {
  await useAuth().clear()
  // A full load, so nothing this account fetched is left in memory for the next one.
  await navigateTo('/login', { external: true })
}
