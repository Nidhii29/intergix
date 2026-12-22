// A delayed Jira notification is a hint to re-read as the user. It is never evidence.
export function watchIssue(panel, events, reload) {
  const doc = panel.ownerDocument
  const banner = doc.createElement('aside')
  banner.setAttribute('role', 'status')
  banner.hidden = true
  panel.before(banner)
  let dirty = false
  panel.addEventListener('input', () => {
    dirty = true
  })
  // Rendering new server state replaces the refresh button. Ignore form-only mutations.
  let button = panel.querySelector('#refresh')
  const observer = new doc.defaultView.MutationObserver(() => {
    const next = panel.querySelector('#refresh')
    if (next !== button) {
      button = next
      dirty = false
      banner.hidden = true
    }
  })
  observer.observe(panel, { childList: true })
  let timer
  function changed() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (panel.inert) {
        changed()
        return
      }
      if (dirty) {
        banner.textContent =
          'Jira changed. Your edits are still here. Refresh to discard them and reload the issue, or submit to recheck against Jira.'
        banner.hidden = false
      } else reload()
    }, 350)
  }
  const subscription = Promise.resolve(events.on('JIRA_ISSUE_CHANGED', changed)).catch(() => {
    banner.textContent = 'Live notifications unavailable. Use Refresh to check Jira.'
    banner.hidden = false
  })
  return async () => {
    observer.disconnect()
    clearTimeout(timer)
    const handle = await subscription
    handle?.unsubscribe()
  }
}
