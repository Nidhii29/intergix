import test from 'node:test'
import assert from 'node:assert/strict'
import { execute, check } from '../src/core.js'

function scenario() {
  const issue = {
    id: '142',
    key: 'PAY-142',
    priority: 'Highest',
    labels: [],
    owner: 'ravi',
    name: 'Ravi',
    lines: ['Retry limit: 5', 'Timeout: 30 seconds'],
  }
  let state,
    eligible = true
  const io = {
    read: () => ({ ...issue }),
    load: () => state,
    save: (s) => {
      state = s
    },
    target: () => (eligible ? 'Maya' : null),
    assign: (id) => {
      issue.owner = id
    },
  }
  const run = (user, action, extra = {}) =>
    execute(io, user, { action, version: state?.version || 0, ...extra })
  const send = (expected) =>
    run('ravi', 'send', {
      role: 'QA',
      to: 'maya',
      field: 'Retry limit',
      expected,
      additional: 'Timeout: 30 seconds',
      notes: 'Test final attempt',
    })
  return {
    issue,
    run,
    send,
    revoke: () => {
      eligible = false
    },
  }
}
test('full QA cycle preserves accepted evidence after targeted drift', async () => {
  const { issue, run, send } = scenario()
  await send('3')
  await assert.rejects(run('maya', 'accept'), /Strict/)
  await run('maya', 'return', { reason: 'Check the limit' })
  const revised = await send('5')
  assert.equal(revised.revisions[0].reason, 'Check the limit')
  const done = await run('maya', 'accept')
  assert.ok(done.history[0].operationId)
  assert.equal(done.history[0].snapshot.sourceId, '142')
  assert.ok(done.history[0].snapshot.observedAt)
  issue.lines = ['Retry limit: 7', 'Timeout: 30   seconds']
  const current = await run('maya', 'load')
  assert.deepEqual(
    current.drift.map((x) => x.changed),
    [true, false],
  )
  assert.deepEqual(current.history, done.history)
  assert.equal(current.i.owner, 'maya')
  assert.equal(current.checks[0].locator, 'PAY-142 / Jira description / Retry limit')
})
test('assignability revoked between review and transfer prevents success', async () => {
  const { run, send, revoke } = scenario()
  await send('5')
  revoke()
  const result = await run('maya', 'accept')
  assert.equal(result.card.state, 'Failed')
  assert.equal(result.history.length, 0)
  assert.equal(result.i.owner, 'ravi')
})
test('issue status without visible metadata stays unknown', () => {
  const c = { field: 'Issue status', expected: 'Done' }
  assert.equal(check({}, c).status, 'Unknown')
  assert.equal(check({ status: 'Done' }, c).status, 'Supported')
  assert.equal(check({ status: 'Open' }, c).status, 'Conflicting')
})
test('a native reassignment after a stopped preflight cannot create a receipt', async () => {
  const { issue, run, send, revoke } = scenario()
  await send('5')
  revoke()
  const failed = await run('maya', 'accept')
  assert.equal(failed.card.assignmentAttempted, false)
  issue.owner = 'maya'
  const result = await run('maya', 'reconcile')
  assert.equal(result.history.length, 0)
  assert.equal(result.card.state, 'Returned')
  assert.equal(result.external, true)
})
test('a changed owner during recipient lookup prevents the write', async () => {
  let state,
    assignments = 0,
    lookups = 0
  const issue = {
    owner: 'a',
    name: 'Asha',
    key: 'PAY-1',
    lines: ['Limit: 5'],
    labels: [],
    priority: 'Highest',
  }
  const io = {
    read: () => ({ ...issue }),
    load: () => state,
    save: (v) => {
      state = v
    },
    target: () => {
      if (++lookups === 2) issue.owner = 'external'
      return 'Maya'
    },
    assign: () => {
      assignments++
    },
  }
  const v = await execute(io, 'a', {
    action: 'send',
    version: 0,
    to: 'm',
    role: 'QA',
    field: 'Limit',
    expected: '5',
    notes: 'Check',
  })
  const result = await execute(io, 'm', { action: 'accept', version: v.version })
  assert.equal(result.card.state, 'Failed')
  assert.equal(assignments, 0)
})
