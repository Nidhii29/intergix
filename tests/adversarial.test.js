import test from 'node:test'
import assert from 'node:assert/strict'
import { execute, sha256, receiptDigest, verifyReceiptChain } from '../src/core.js'

function makeHarness(priority = 'Highest') {
  let state
  const issue = {
    id: '142',
    key: 'PAY-142',
    status: 'In QA',
    priority,
    labels: [],
    owner: 'asha',
    name: 'Asha Rao',
    lines: ['Retry limit: 5', 'Timeout: 30 seconds', 'Version: 2.1'],
    links: [{ key: 'PAY-137', title: 'Payment idempotency', status: 'Done' }],
    comments: [
      { id: 'c1', author: 'Asha Rao', text: 'Original implementation used three retries.' },
      { id: 'c3', author: 'Maya Shah', text: 'Updated requirement allows 5 retries.' },
    ],
  }
  const names = {
    asha: 'Asha Rao',
    ravi: 'Ravi Jain',
    maya: 'Maya Shah',
    neel: 'Neel Mehta',
    leena: 'Leena Das',
  }
  const io = {
    read: async () => ({ ...issue, lines: [...issue.lines], links: structuredClone(issue.links) }),
    load: () => state,
    save: (v) => (state = v),
    target: (id) => names[id] || null,
    assign: (id) => {
      issue.owner = id
      issue.name = names[id] || id
    },
  }
  const run = (user, action, extra = {}) =>
    execute(io, user, { action, version: state?.version || 0, ...extra })
  return { issue, io, run, getState: () => state, setState: (s) => (state = s) }
}

// 1. TAMPER TESTING
test('adversarial 1a: mutating receipt expected value, notes, decisions, or stripping receiptHash is detected', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('asha', 'send', {
    role: 'Reviewer',
    to: 'ravi',
    field: 'Retry limit',
    expected: '5',
    notes: 'Added retry handling',
    decisions: 'Reuse idempotency key',
  })
  const accepted = await run('ravi', 'accept', { enforceContract: true })
  assert.equal(verifyReceiptChain(accepted.history, issue).valid, true)

  // Mutate expected value without touching snapshot.hash or receiptHash
  const tamperExpected = structuredClone(accepted.history)
  tamperExpected[0].expected = '999'
  assert.equal(
    verifyReceiptChain(tamperExpected, issue).valid,
    false,
    'Mutating receipt.expected must invalidate the receipt hash',
  )

  // Mutate notes without touching receiptHash
  const tamperNotes = structuredClone(accepted.history)
  tamperNotes[0].notes = 'Approved bypassing security checks'
  assert.equal(
    verifyReceiptChain(tamperNotes, issue).valid,
    false,
    'Mutating receipt.notes must invalidate the receipt hash',
  )

  // Mutate handoff decisions without touching receiptHash
  const tamperDecisions = structuredClone(accepted.history)
  tamperDecisions[0].handoff.decisions = 'Disable idempotency'
  assert.equal(
    verifyReceiptChain(tamperDecisions, issue).valid,
    false,
    'Mutating receipt.handoff.decisions must invalidate the receipt hash',
  )

  // Strip receiptHash completely (fail-closed check)
  const strippedHash = structuredClone(accepted.history)
  delete strippedHash[0].receiptHash
  assert.equal(
    verifyReceiptChain(strippedHash, issue).valid,
    false,
    'Stripping receiptHash must fail closed, not pass as valid',
  )
})

test('adversarial 1b: documents security boundary — attacker with storage write access can recompute unkeyed SHA-256 chain', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('asha', 'send', {
    role: 'Reviewer',
    to: 'ravi',
    field: 'Retry limit',
    expected: '5',
    notes: 'Original notes',
    decisions: 'Reuse key',
  })
  await run('ravi', 'accept', { enforceContract: true })
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'QA brief',
    edgeCases: 'Final retry',
    decisions: 'Reuse key',
  })
  const accepted = await run('maya', 'accept', { enforceContract: true })

  // Simulate an attacker with write access to KVS/local JSON forging history and recomputing hashes
  const forged = structuredClone(accepted.history).reverse() // oldest-first
  forged[0].notes = 'Forged reviewer notes'
  forged[0].receiptHash = receiptDigest(forged[0], '')
  forged[1].prevReceiptHash = forged[0].receiptHash
  forged[1].receiptHash = receiptDigest(forged[1], forged[0].receiptHash)

  // Expected limitation of unkeyed hash chains: recomputed chain verifies as internally consistent
  const result = verifyReceiptChain(forged.reverse(), issue)
  assert.equal(result.valid, true)
})

// 2. MULTIPLE REQUIREMENT CHANGES
test('adversarial 2: simultaneous multi-requirement changes isolate only affected claims and handoffs', async () => {
  const { issue, run } = makeHarness('Highest')
  // Reviewer verifies Retry limit + Issue priority
  await run('asha', 'send', {
    role: 'Reviewer',
    to: 'ravi',
    field: 'Retry limit',
    expected: '5',
    additional: 'Issue priority: Highest',
    notes: 'Review retries',
    decisions: 'Reuse key',
  })
  await run('ravi', 'accept', { enforceContract: true })

  // QA verifies Timeout + Linked PAY-137 status + Version
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Timeout',
    expected: '30 seconds',
    additional: 'Linked PAY-137 status: Done\nVersion: 2.1',
    notes: 'QA timeout and linked dep',
    edgeCases: 'Final retry timeout',
    decisions: 'Reuse key',
  })
  await run('maya', 'accept', { enforceContract: true })

  // Change Timeout + Linked PAY-137 simultaneously; leave Retry limit, Issue priority, and Version unchanged
  issue.lines = ['Retry limit: 5', 'Timeout: 60 seconds', 'Version: 2.1']
  issue.links = [{ key: 'PAY-137', title: 'Payment idempotency', status: 'In Progress' }]

  const v = await run('maya', 'load')
  // On QA's card: Timeout & Linked PAY-137 drifted; Version did NOT drift
  const byField = Object.fromEntries(v.drift.map((d) => [d.field, d]))
  assert.equal(byField['Timeout'].changed, true)
  assert.equal(byField['Linked PAY-137 status'].changed, true)
  assert.equal(byField['Version'].changed, false)
  assert.equal(byField['Version'].current.status, 'Supported')

  // Only QA is impacted; upstream Reviewer (Retry limit + Issue priority) is NOT impacted!
  assert.equal(v.impact.hasImpact, true)
  assert.deepEqual(v.impact.changedFields.sort(), ['Linked PAY-137 status', 'Timeout'])
  assert.equal(v.impact.affectedHandoffs.length, 1)
  assert.equal(v.impact.affectedHandoffs[0].role, 'QA')
  assert.equal(v.impact.affectedHandoffs[0].impactType, 'Direct')
})

// 3. REPEATED DRIFT
test('adversarial 3: repeated drift (5 -> 7 -> 9 -> 5 -> 11) and multiple re-verifications stay consistent', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('asha', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    additional: 'Timeout: 30 seconds',
    notes: 'QA check',
    edgeCases: 'Final retry',
    decisions: 'Reuse key',
  })
  const accepted = await run('maya', 'accept', { enforceContract: true })
  const baseRevision = accepted.card.revision
  const originalReceiptId = accepted.history[0].id

  // Drift 1: 5 -> 7
  issue.lines[0] = 'Retry limit: 7'
  const d1 = await run('maya', 'load')
  assert.equal(d1.approvalStatus, 'Outdated')
  assert.equal(d1.notifications.length, 1)
  assert.equal(d1.card.revision, baseRevision)

  // Drift 2: 7 -> 9 (before re-verification)
  issue.lines[0] = 'Retry limit: 9'
  const d2 = await run('maya', 'load')
  assert.equal(d2.approvalStatus, 'Outdated')
  assert.equal(d2.notifications.length, 1) // No duplicate notifications
  assert.equal(d2.history.length, 1)
  assert.equal(d2.history[0].snapshot.value, '5')

  // Revert: 9 -> 5 (back to original accepted baseline)
  issue.lines[0] = 'Retry limit: 5'
  const reverted = await run('maya', 'load')
  assert.equal(reverted.approvalStatus, 'Valid')
  assert.equal(reverted.stale, false)
  assert.equal(reverted.notifications.length, 0)
  assert.equal(reverted.impact.hasImpact, false)

  // Drift 3: 5 -> 11, then re-verify, then drift 11 -> 12, then re-verify again
  issue.lines[0] = 'Retry limit: 11'
  const rev1 = await run('maya', 'reverify', { adoptObserved: true, note: 'Verified 11' })
  assert.equal(rev1.approvalStatus, 'Re-verified')
  assert.equal(rev1.history.length, 2)
  assert.equal(rev1.history[0].supersedesReceiptId, originalReceiptId)

  issue.lines[0] = 'Retry limit: 12'
  const d4 = await run('maya', 'load')
  assert.equal(d4.approvalStatus, 'Outdated')
  assert.equal(d4.drift[0].before.value, '11')
  assert.equal(d4.drift[0].current.value, '12')

  const rev2 = await run('maya', 'reverify', { adoptObserved: true, note: 'Verified 12' })
  assert.equal(rev2.approvalStatus, 'Re-verified')
  assert.equal(rev2.history.length, 3)
  assert.equal(rev2.history[0].supersedesReceiptId, rev1.history[0].id)
  assert.equal(rev2.history[2].snapshot.value, '5')
  assert.equal(rev2.receiptChain.valid, true)
  assert.equal(rev2.receiptChain.count, 3)
})

// 4. DOWNSTREAM APPROVALS (QA -> Security -> Release)
test('adversarial 4: upstream requirement drift invalidates downstream Release approval even when Release verified a different claim', async () => {
  const { issue, run } = makeHarness('Highest')
  // QA verifies Retry limit: 5
  await run('asha', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'QA retries',
    edgeCases: 'Final retry',
    decisions: 'Reuse key',
  })
  await run('maya', 'accept', { enforceContract: true })

  // Security verifies Timeout: 30 seconds
  await run('maya', 'send', {
    role: 'Security',
    to: 'neel',
    field: 'Timeout',
    expected: '30 seconds',
    notes: 'Security check',
    decisions: 'Reuse key',
    blockers: 'None',
  })
  await run('neel', 'accept', { enforceContract: true })

  // Release verifies Version: 2.1
  await run('neel', 'send', {
    role: 'Release',
    to: 'leena',
    field: 'Version',
    expected: '2.1',
    notes: 'Release check',
    decisions: 'Feature flag rollback',
    blockers: 'Cleared',
  })
  await run('leena', 'accept', { enforceContract: true })

  // Now Retry limit changes 5 -> 7 after QA, Security, and Release all approved!
  issue.lines = ['Retry limit: 7', 'Timeout: 30 seconds', 'Version: 2.1']
  const drifted = await run('leena', 'load')

  // All 3 approvals (QA direct, Security & Release downstream) must be flagged
  assert.equal(drifted.impact.hasImpact, true)
  assert.deepEqual(
    drifted.impact.affectedHandoffs.map((h) => [h.role, h.impactType]),
    [
      ['QA', 'Direct'],
      ['Security', 'Downstream'],
      ['Release', 'Downstream'],
    ],
  )
  // Release's active approvalStatus, verdict, and notifications MUST reflect Outdated (no contradiction!)
  assert.equal(drifted.approvalStatus, 'Outdated')
  assert.equal(drifted.verification.verdict, 'Context Drifted')
  assert.equal(drifted.notifications.length, 1)
  assert.equal(drifted.notifications[0].to, 'leena')
  assert.equal(drifted.notifications[0].role, 'Release')

  // Release re-verifies on the new context
  const reverified = await run('leena', 'reverify', {
    adoptObserved: true,
    note: 'Confirmed downstream release safety after retry change to 7',
  })
  assert.equal(reverified.approvalStatus, 'Re-verified')
  assert.equal(reverified.verification.verdict, 'Verified')
  assert.equal(reverified.impact.hasImpact, false)
  assert.equal(reverified.receiptChain.valid, true)
})

// 5. CONCURRENCY
test('adversarial 5: concurrent accept and re-verify attempts with stale versions or unauthorized actors are rejected', async () => {
  const { issue, io, run } = makeHarness('Highest')
  const sent = await run('asha', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'QA check',
    edgeCases: 'Final retry',
    decisions: 'Reuse key',
  })
  const staleVersion = sent.version

  // Unauthorized actor trying to accept simultaneously
  await assert.rejects(
    execute(io, 'ravi', { action: 'accept', version: staleVersion }),
    /Only the designated recipient can review/,
  )

  // Two serialized accept calls with the same staleVersion (simulating Forge KVS lock / local.js queue)
  let locked = false
  const withLock = async (fn) => {
    if (locked) throw Error('Concurrent lock held')
    locked = true
    try {
      return await fn()
    } finally {
      locked = false
    }
  }
  const first = await withLock(() =>
    execute(io, 'maya', { action: 'accept', version: staleVersion, enforceContract: true }),
  )
  assert.equal(first.card.state, 'Transferred')
  await assert.rejects(
    withLock(() => execute(io, 'maya', { action: 'accept', version: staleVersion, enforceContract: true })),
    /Refresh before continuing/,
  )

  // Concurrent re-verify race: drift then two attempts with same version
  issue.lines[0] = 'Retry limit: 7'
  const drifted = await run('maya', 'load')
  const driftVer = drifted.version
  const revOk = await withLock(() =>
    execute(io, 'maya', { action: 'reverify', version: driftVer, adoptObserved: true, note: 'First' }),
  )
  assert.equal(revOk.approvalStatus, 'Re-verified')
  await assert.rejects(
    withLock(() =>
      execute(io, 'maya', { action: 'reverify', version: driftVer, adoptObserved: true, note: 'Second' }),
    ),
    /Refresh before continuing/,
  )
  assert.equal(revOk.history.length, 2)
})

// 6. STATE CONSISTENCY (External Ownership Change)
test('adversarial 6: external Jira ownership change never leaves approvalStatus as Valid', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('asha', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'QA check',
    edgeCases: 'Final retry',
    decisions: 'Reuse key',
  })
  await run('maya', 'accept', { enforceContract: true })

  // Native Jira reassignment outside RelayProof
  issue.owner = 'neel'
  issue.name = 'Neel Mehta'
  const v = await run('maya', 'load')
  assert.equal(v.external, true)
  assert.equal(v.verification.verdict, 'Ownership Changed')
  assert.equal(v.verification.ownerMatches, false)
  assert.notEqual(
    v.approvalStatus,
    'Valid',
    'approvalStatus must not report Valid when Jira ownership changed externally',
  )
  assert.equal(v.approvalStatus, 'Ownership Changed')

  // Maya cannot re-verify after losing Jira ownership
  await assert.rejects(
    run('maya', 'reverify', { adoptObserved: true, note: 'Should fail' }),
    /Jira ownership changed externally/,
  )
})
