import test from 'node:test'
import assert from 'node:assert/strict'
import { execute, check, policy } from '../src/core.js'
function setup(priority = 'Medium') {
  let s
  const i = { owner: 'a', name: 'Asha', lines: ['Retries: 3'], priority, labels: [] }
  const io = {
    read: async () => ({ ...i }),
    load: () => s,
    save: (v) => (s = v),
    target: (id) => (id === 'b' ? 'Maya' : null),
    assign: (id) => (i.owner = id),
  }
  const call = (action, user = 'a', extra = {}) =>
    execute(io, user, {
      action,
      version: s?.version || 0,
      to: 'b',
      field: 'Retries',
      expected: '3',
      notes: 'Check limit',
      role: 'QA',
      ...extra,
    })
  return { i, io, call }
}
test('accept once and retain the original receipt after drift', async () => {
  const { call, i } = setup()
  await call('send')
  const v = await call('accept', 'b')
  assert.equal(i.owner, 'b')
  assert.equal(v.history.length, 1)
  await assert.rejects(call('accept', 'b', { version: 1 }))
  i.lines = ['Retries: 5']
  const r = await call('load')
  assert.equal(r.stale, true)
  assert.equal(r.e.status, 'Conflicting')
  assert.equal(r.history[0].snapshot.value, '3')
})
test('unauthorized actions and external assignment', async () => {
  const { call, i } = setup()
  await assert.rejects(call('send', 'b'))
  await call('send')
  await assert.rejects(call('accept', 'a'))
  i.owner = 'z'
  await assert.rejects(call('accept', 'b'))
})
test('strict blocks conflict and supports return and revision', async () => {
  const { call } = setup('Highest')
  await call('send', 'a', { expected: '2' })
  await assert.rejects(call('accept', 'b'))
  await call('return', 'b', { reason: 'Update' })
  await call('send')
  assert.equal((await call('accept', 'b')).card.state, 'Transferred')
})
test('standard retains missing evidence after review', async () => {
  const { call, i } = setup()
  i.lines = []
  await call('send')
  await assert.rejects(call('accept', 'b'), /Acknowledge unresolved/)
  await assert.rejects(call('accept', 'b', { acknowledgeWarnings: 'true' }), /Acknowledge unresolved/)
  const v = await call('accept', 'b', { acknowledgeWarnings: true })
  assert.equal(v.e.status, 'Missing')
  assert.equal(v.card.review, 'Acknowledged')
})

test('returns and replaced preparations preserve distinct evidence and review', async () => {
  const { call } = setup()
  const first = await call('send', 'a', { expected: '9' })
  await call('return', 'b', { reason: 'The requirement says three.' })
  const next = await call('send')
  assert.equal(next.revisions[0].id, first.card.id)
  assert.equal(next.revisions[0].review, 'Returned')
  assert.equal(next.revisions[0].snapshot.status, 'Conflicting')
  assert.equal(next.revisions[0].reason, 'The requirement says three.')
  assert.equal(next.revisions[0].supersededBy, next.card.id)
  assert.deepEqual(
    next.events.map((x) => x.type),
    ['Prepared', 'Superseded', 'Returned', 'Prepared'],
  )
  assert.equal(next.history.length, 0)
})

test('drift reports value changes, lost and ambiguous evidence per claim', async () => {
  const { call, i } = setup()
  i.lines.push('Timeout: 30')
  await call('send', 'a', { additional: 'Timeout: 30' })
  i.lines = ['Retries: 5', 'Timeout: 30']
  let v = await call('load')
  assert.equal(v.drift[0].reason, 'Evidence value changed')
  assert.equal(v.drift[0].before.value, '3')
  assert.equal(v.drift[0].current.value, '5')
  assert.equal(v.drift[1].changed, false)
  i.lines = ['Retries: 3', 'Retries: 5']
  v = await call('load')
  assert.equal(v.drift[0].reason, 'Evidence ambiguous or unavailable')
  assert.equal(v.drift[1].reason, 'Evidence removed or empty')
})

test('same policy mode with different reasons invalidates a preparation', async () => {
  const { call, i } = setup('Highest')
  await call('send')
  i.labels = ['security']
  const v = await call('load')
  assert.equal(v.card.mode, v.mode[0])
  assert.equal(v.policyChanged, true)
  await assert.rejects(call('accept', 'b'), /policy changed/)
})

test('evidence changed during assignment is recorded without rewriting the original snapshot', async () => {
  const { call, i, io } = setup()
  await call('send')
  io.assign = async (id) => {
    i.owner = id
    i.lines = ['Retries: 7']
  }
  const v = await call('accept', 'b')
  assert.equal(v.history[0].snapshot.value, '3')
  assert.equal(v.history[0].confirmedEvidence[0].value, '7')
  assert.equal(v.history[0].driftAtConfirmation, true)
  assert.equal(v.card.review, 'Acknowledged')
})

test('rejected revision leaves stored handoff unchanged', async () => {
  const { call } = setup()
  const v = await call('send')
  await assert.rejects(call('send', 'a', { additional: 'Retries: 8' }), /unique/)
  const after = await call('load')
  assert.equal(after.card.id, v.card.id)
  assert.equal(after.version, v.version)
  assert.deepEqual(after.events, v.events)
})

test('retention is bounded and reports removed preparations and activity', async () => {
  const { call } = setup()
  for (let n = 0; n < 40; n++) await call('send', 'a', { expected: String(n) })
  const v = await call('load')
  assert.equal(v.revisions.length, 3)
  assert.equal(v.pruned.revisions, 36)
  assert.equal(v.events.length, 30)
  assert.ok(v.pruned.events > 0)
})

test('ownership change before assignment never calls Jira assignment', async () => {
  const { call, io, i } = setup()
  await call('send')
  let reads = 0,
    assignments = 0
  io.read = async () => {
    if (++reads === 2) i.owner = 'external'
    return { ...i }
  }
  io.assign = async () => assignments++
  const v = await call('accept', 'b')
  assert.equal(v.card.state, 'Failed')
  assert.equal(assignments, 0)
  assert.equal(v.history.length, 0)
})
test('quick and strict precedence', async () => {
  const { call, i } = setup('Lowest')
  i.labels = ['routine']
  assert.equal((await call('send')).card.review, 'Not required')
  i.labels.push('security')
  assert.equal(policy(i)[0], 'Strict')
})
test('reject stale, ignore formatting and unrelated lines', async () => {
  const { i, call } = setup()
  await call('send')
  i.lines = ['Retries:   3', 'Timeout: 5']
  assert.equal((await call('load')).stale, false)
  i.lines.push('Retries: 4')
  assert.equal(check(i, { field: 'Retries' }).status, 'Unknown')
  await assert.rejects(call('accept', 'b'))
})
test('lost response reconciles once', async () => {
  const { io, i, call } = setup()
  await call('send')
  io.assign = () => {
    i.owner = 'b'
    throw Error('timeout')
  }
  assert.equal((await call('accept', 'b')).history.length, 0)
  assert.equal((await call('reconcile', 'b')).history.length, 1)
  await assert.rejects(call('reconcile', 'b'))
})
test('permission failure preserves original assignee', async () => {
  const { io, i, call } = setup()
  await call('send')
  io.assign = () => {
    throw Error()
  }
  assert.equal((await call('accept', 'b')).card.state, 'Failed')
  assert.equal(i.owner, 'a')
  assert.equal((await call('reconcile')).card.state, 'Returned')
})
test('multiple claims block strict transfers and isolate changed evidence', async () => {
  const { call, i } = setup('Highest')
  i.lines.push('Timeout: 30')
  await call('send', 'a', { additional: 'Timeout: 10' })
  await assert.rejects(call('accept', 'b'))
  await call('send', 'a', { additional: 'Timeout: 30' })
  await call('accept', 'b')
  i.lines[1] = 'Timeout: 60'
  const v = await call('load')
  assert.equal(v.checks[0].status, 'Supported')
  assert.equal(v.checks[1].status, 'Conflicting')
  assert.equal(v.history[0].additional[0].snapshot.value, '30')
})
test('linked evidence and priority are checked separately', () => {
  const { i } = setup('Highest')
  i.links = [{ key: 'PAY-137', status: 'Done' }]
  assert.equal(check(i, { field: 'Linked PAY-137 status', expected: 'Done' }).status, 'Supported')
  assert.equal(check(i, { field: 'Linked PAY-138 status', expected: 'Done' }).status, 'Unknown')
  assert.equal(check(i, { field: 'Issue priority', expected: 'Medium' }).status, 'Conflicting')
})
