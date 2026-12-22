import { mount } from './panel.js'
const session = document.querySelector('meta[name=session]').content
let actor = ''
async function request(p) {
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-RelayProof-Session': session },
    body: JSON.stringify({ ...p, actor }),
  })
  const result = await r.json()
  if (!r.ok) throw Error(result.error)
  return result
}
try {
  const users = await request({ action: 'users' })
  actor = users[0][0]
  const bar = document.getElementById('controls')
  const label = document.createElement('label')
  label.textContent = 'Authenticated Jira account'
  const select = document.createElement('select')
  users.forEach(([id, name]) => select.add(new Option(name, id)))
  label.append(select)
  bar.append(label)
  const status = document.createElement('strong')
  status.textContent = 'Live Jira · changes affect the configured issue'
  bar.prepend(status)
  const test = document.createElement('button'),
    result = document.createElement('output')
  test.textContent = 'Compare sample retries with Superlinked'
  test.onclick = async () => {
    test.disabled = true
    result.textContent = 'Comparing synthetic examples…'
    try {
      const { similarity } = await request({ action: 'semantic-demo' })
      result.textContent =
        '3 vs 5 retries · Similarity ' +
        similarity.toFixed(4) +
        ' · The counts still conflict. This score never overrides review.'
    } catch (e) {
      result.textContent = e.message
    } finally {
      test.disabled = false
    }
  }
  bar.append(test, result)
  const reload = mount(request)
  select.onchange = () => {
    actor = select.value
    reload()
  }
} catch (e) {
  document.getElementById('error').textContent = e.message
}
