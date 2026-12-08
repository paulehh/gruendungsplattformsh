/**
 * Table frames (`.ui-table-wrap`) scroll sideways when the table is wider
 * than the screen. A scrolling region must be reachable by keyboard (WCAG
 * 2.1.1, axe `scrollable-region-focusable`): while a frame actually scrolls
 * it gets `tabindex="0"`, `role="region"` and the table caption as its name.
 * Frames that fit stay out of the tab order. Frames that set `tabindex`
 * themselves (finance) are left alone.
 */
let captionCount = 0

function update(frame: HTMLElement) {
  if (frame.hasAttribute('tabindex') && !frame.dataset.gpScrollRegion) return
  const scrolls = frame.scrollWidth > frame.clientWidth + 1
  if (!scrolls) {
    if (frame.dataset.gpScrollRegion) {
      frame.removeAttribute('tabindex')
      frame.removeAttribute('role')
      frame.removeAttribute('aria-labelledby')
      delete frame.dataset.gpScrollRegion
    }
    return
  }
  if (frame.dataset.gpScrollRegion) return
  frame.dataset.gpScrollRegion = 'true'
  frame.setAttribute('tabindex', '0')
  const caption = frame.querySelector('caption')
  if (caption) {
    frame.setAttribute('role', 'region')
    caption.id ||= `gp-table-caption-${++captionCount}`
    frame.setAttribute('aria-labelledby', caption.id)
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const frame = entry.target.closest<HTMLElement>('.ui-table-wrap')
      if (frame) update(frame)
    }
  })
  const observed = new WeakSet<Element>()

  function scan() {
    for (const frame of document.querySelectorAll<HTMLElement>('.ui-table-wrap')) {
      if (observed.has(frame)) {
        update(frame)
        continue
      }
      observed.add(frame)
      resize.observe(frame)
      // The table inside can grow (more rows, longer texts) without the frame changing size.
      const table = frame.querySelector('table')
      if (table) resize.observe(table)
      update(frame)
    }
  }

  nuxtApp.hook('app:suspense:resolve', () => {
    scan()
    // Tables appear later too: tabs, dialogs, data loaded after navigation.
    let queued = false
    new MutationObserver(() => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        scan()
      })
    }).observe(document.body, { childList: true, subtree: true })
  })
})
