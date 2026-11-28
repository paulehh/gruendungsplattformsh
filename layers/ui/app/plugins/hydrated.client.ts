/**
 * Marks the document once the app is interactive. End-to-end tests wait for
 * `html[data-hydrated]` before they click, so they never race the hydration.
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:suspense:resolve', () => {
    document.documentElement.dataset.hydrated = 'true'
  })
})
