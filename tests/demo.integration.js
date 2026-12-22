import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { watchIssue } from '../ui/watch.js'

const html = readFileSync(new URL('../RelayProof.html', import.meta.url), 'utf8')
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

test('PAY-142 blocks, returns, previews, accepts, isolates drift, shows impact, reverifies and verifies chain', async (t) => {
  const { get, select, submit, click, edit, doc } = await openDemo(t)
  // Advisory contradiction box should appear on initial load (#c1 says three vs observed 5)
  assert.ok(doc.querySelector('.advisory-box'))
  assert.match(doc.querySelector('.advisory-box').textContent, /#c1/)
  // Pending conflicting claim must not claim "Verified"
  assert.match(doc.querySelector('.verify-strip').textContent, /Evidence Conflict/)
  await select('actor', 'maya')
  assert.equal(get('accept').disabled, true)
  assert.doesNotMatch(get('panel').textContent, /Switch .*Act as/)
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
  assert.match(doc.querySelector('.workspace h2 + #chain-result + details').textContent, /Observed 5/)
  assert.equal(doc.querySelectorAll('.Stale').length, 2) // 1 claim pill + 1 impact changed-field pill
  assert.ok(doc.querySelector('.drift-alert'))
  assert.match(doc.querySelector('.drift-alert').textContent, /QA approval outdated/)
  assert.ok(doc.querySelector('.impact-box'))
  assert.match(doc.querySelector('.impact-box').textContent, /Dependency-Aware Impact Analysis/)
  assert.match(doc.querySelector('.advisory-box').textContent, /current Jira value \(7\)/)
  assert.match(doc.querySelector('.contract-box').textContent, /Conflicting/)
  assert.ok(doc.querySelector('.diff-table'))
  assert.ok(doc.querySelector('.rovo-preview'))
  assert.match(doc.querySelector('.rovo-json').textContent, /"approvalStatus": "Outdated"/)

  get('reverify-note').value = 'Retested 7 retries & idempotency'
  await click('reverify-btn')
  assert.equal(doc.querySelector('.drift-alert'), null)
  assert.equal(doc.querySelector('.impact-box'), null)
  assert.match(doc.body.textContent, /Re-verified/)
  assert.match(doc.body.textContent, /Transfer history · 3/)
  // Developer & Reviewer pipeline pills should be green (done), QA active
  assert.equal(doc.querySelectorAll('.pipeline .stage-done').length, 2)
  assert.equal(doc.querySelectorAll('.pipeline .stage-impact').length, 0)
  // In-place re-verification must not duplicate actors in the ownership timeline
  assert.equal(doc.querySelectorAll('.relay > div').length, 3)
  assert.match(doc.querySelector('.workspace h2 + #chain-result + details').textContent, /Edge cases:/)
  assert.doesNotMatch(doc.querySelector('.workspace h2 + #chain-result + details').textContent, /edgeCases:/)

  // Live Audit Chain Verification button
  await click('verify-chain-btn')
  assert.match(get('chain-result').textContent, /SHA-256 audit chain verified · 3 receipt\(s\) intact/)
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

test('QA can pass the corrected requirement to Security and Release and preserve the QA receipt', async (t) => {
  const { get, select, submit, click, edit, doc } = await openDemo(t)
  edit('5')
  await submit()
  await select('actor', 'maya')
  assert.doesNotMatch(get('panel').textContent, /Switch .*Act as/)
  await click('accept')
  doc.querySelector('.guide button').click()
  await tick()
  edit('7')
  get('role').value = 'Security'
  get('to').value = 'neel'
  get('form').elements.blockers.value = 'No open blockers'
  await submit()
  await select('actor', 'neel')
  assert.match(doc.querySelector('.brief').textContent, /trust boundaries/)
  await click('accept')
  assert.equal(doc.querySelectorAll('.relay > div').length, 4)
  assert.match(doc.querySelector('.active').textContent, /Neel/)
  assert.equal(doc.querySelector('.guide strong').textContent, 'Transfer confirmed')
  assert.match(doc.querySelector('.guide button').textContent, /View receipt/)
  assert.match(doc.querySelector('.workspace h2 + #chain-result + details + details').textContent, /Observed 5/)
  get('role').value = 'Release'
  get('to').value = 'leena'
  get('form').elements.blockers.value = 'All blockers cleared'
  await submit()
  await select('actor', 'leena')
  assert.match(doc.querySelector('.brief').textContent, /rollback readiness/)
  await click('accept')
  assert.equal(doc.querySelectorAll('.relay > div').length, 5)
  assert.match(doc.querySelector('.active').textContent, /Leena/)
})

test('shared Jira panel follows an external owner, escapes contributor names, and exposes chain verify & export', async (t) => {
  const { mount } = await import('../ui/panel.js')
  const { execute } = await import('../src/core.js')
  const dom = new JSDOM('<div id="error"></div><main id="panel"></main>')
  const doc = dom.window.document
  t.after(() => dom.window.close())
  globalThis.document = doc
  t.after(() => {
    delete globalThis.document
  })
  let state
  const issue = {
    key: 'PAY-42',
    owner: 'a',
    name: '<img src=x>',
    priority: 'Highest',
    lines: ['Retries: 5'],
    labels: [],
  }
  const io = {
    read: async () => ({ ...issue }),
    load: () => state,
    save: (s) => {
      state = s
    },
    target: () => 'Reviewer',
    assign: (id) => {
      issue.owner = id
      issue.name = 'Reviewer'
    },
  }
  const offer = await execute(io, 'a', {
    action: 'send',
    version: 0,
    role: 'Reviewer',
    to: 'b',
    field: 'Retries',
    expected: '5',
    notes: 'Review',
    decisions: 'Locked',
  })
  await execute(io, 'b', { action: 'accept', version: offer.version })
  issue.owner = 'other'
  issue.name = 'Current owner'
  mount((payload) => execute(io, 'observer', payload))
  await tick()
  assert.equal(doc.getElementById('error').textContent, '')
  assert.equal(doc.querySelector('.relay img'), null)
  assert.equal(doc.querySelector('.active h3').textContent, 'Current owner')
  assert.equal(doc.querySelectorAll('.past').length, 2)
  assert.ok(doc.getElementById('verify-chain-btn'))
  assert.ok(doc.getElementById('export-receipts-btn'))
  assert.match(doc.getElementById('export-receipts-btn').textContent, /Export receipts/)
})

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
