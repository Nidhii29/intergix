import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const html = readFileSync(new URL('../Integrix.html', import.meta.url), 'utf8')
const tick = () => new Promise((resolve) => setImmediate(resolve))
async function openDemo(t) {
  const dom = new JSDOM(html, {
    url: 'https://sample.invalid/',
    runScripts: 'dangerously',
    beforeParse(window) {
      Object.assign(window, { structuredClone, TextEncoder, scrollTo() {} })
      window.HTMLElement.prototype.scrollIntoView = () => {}
    },
  })
  t.after(() => dom.window.close())
  const doc = dom.window.document
  const get = (id) => doc.getElementById(id)
  const select = async (id, value) => {
    get(id).value = value
    get(id).dispatchEvent(new dom.window.Event('change'))
    await tick()
  }
  const submit = async () => {
    get('form').requestSubmit()
    await tick()
    assert.equal(get('error').textContent, '')
  }
  const click = async (id) => {
    get(id).click()
    await tick()
    assert.equal(get('error').textContent, '')
  }
  const edit = (value) => {
    const input = get('form').elements.expected
    input.value = value
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  }
  await tick()
  assert.equal(get('error').textContent, '')
  return { get, select, submit, click, edit, doc }
}
test('PAY-142 blocks, returns, previews, accepts and isolates drift', async (t) => {
  const { get, select, submit, click, edit, doc } = await openDemo(t)
  await select('actor', 'maya')
  assert.equal(get('accept').disabled, true)
  get('reason').value = 'Recheck the limit'
  await click('back')
  await select('actor', 'ravi')
  assert.match(get('preview').textContent, /Conflicting/)
  edit('5')
  assert.equal(get('preview').querySelectorAll('.Supported').length, 2)
  await submit()
  await select('actor', 'maya')
  await click('accept')
  assert.match(doc.querySelector('.active').textContent, /Maya/)
  doc.querySelector('.guide button').click()
  await tick()
  assert.match(doc.querySelector('.guide').textContent, /1 of 2 claims changed/)
  assert.match(doc.querySelector('.workspace h2 + details').textContent, /Observed 5/)
  assert.equal(doc.querySelectorAll('.Stale').length, 1)
  assert.ok(doc.querySelector('.drift-alert'))
  assert.match(doc.querySelector('.drift-alert').textContent, /QA approval outdated/)
  assert.ok(doc.querySelector('.diff-table'))
  get('reverify-note').value = 'Retested 7 retries & idempotency'
  await click('reverify-btn')
  assert.equal(doc.querySelector('.drift-alert'), null)
  assert.match(doc.body.textContent, /Re-verified/)
  assert.match(doc.body.textContent, /Transfer history · 3/)
})
test('WEB-28 requires explicit acknowledgement without erasing the mismatch', async (t) => {
  const { select, edit, get, submit, click, doc } = await openDemo(t)
  await select('issue', '1')
  edit('20 minutes')
  await submit()
  await select('actor', 'maya')
  assert.equal(get('accept').disabled, true)
  await click('ack-warnings')
  await click('accept')
  assert.match(doc.body.textContent, /Recipient review · Acknowledged/)
  assert.ok(doc.querySelector('.Conflicting'))
})
test('DOC-7 transfers directly and records the review exemption', async (t) => {
  const { select, submit, doc } = await openDemo(t)
  await select('issue', '2')
  await submit()
  assert.match(doc.querySelector('.active').textContent, /Maya/)
  assert.match(doc.body.textContent, /Recipient review · Not required/)
})
import { watchIssue } from '../ui/watch.js'
test('issue notifications batch reads and preserve a draft', async (t) => {
  const dom = new JSDOM('<main><button id="refresh"></button><input></main>')
  const { document, Event } = dom.window
  const panel = document.querySelector('main')
  let notify,
    reads = 0
  const stop = watchIssue(
    panel,
    {
      on: (event, fn) => {
        assert.equal(event, 'JIRA_ISSUE_CHANGED')
        notify = fn
      },
    },
    () => {
      reads++
    },
  )
  t.after(async () => {
    await stop()
    dom.window.close()
  })
  const flush = () => new Promise((resolve) => setTimeout(resolve, 410))
  notify()
  notify()
  await flush()
  assert.equal(reads, 1)
  panel.querySelector('input').dispatchEvent(new Event('input', { bubbles: true }))
  notify()
  await flush()
  assert.equal(reads, 1)
  assert.equal(document.querySelector('aside').hidden, false)
  panel.innerHTML = '<button id="refresh"></button>'
  await tick()
  assert.equal(document.querySelector('aside').hidden, true)
})
