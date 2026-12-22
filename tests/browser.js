// Run after the standalone demo in a disposable browser profile.
const pause = () => new Promise((resolve) => setTimeout(resolve, 40))
const byId = (id) => document.getElementById(id)
async function smoke() {
  await pause()
  if (!document.querySelector('.Conflicting')) throw Error('Reset PAY-142 before smoke test')
  byId('actor').value = 'maya'
  byId('actor').onchange()
  await pause()
  if (!byId('accept').disabled) throw Error('Strict check')
  byId('actor').value = 'ravi'
  byId('actor').onchange()
  await pause()
  byId('form').elements.expected.value = '5'
  byId('form').requestSubmit()
  await pause()
  byId('actor').value = 'maya'
  byId('actor').onchange()
  await pause()
  byId('accept').click()
  await pause()
  if (!document.querySelector('.Transferred')) throw Error('Transfer')
  window.prompt = () => 'Retry limit: 7'
  byId('edit').click()
  await pause()
  if (!document.querySelector('.Conflicting') || !document.querySelector('aside')) throw Error('Drift')
}
smoke()
  .then(() => (document.title = 'PASS'))
  .catch((e) => (document.title = 'FAIL ' + e.message))
