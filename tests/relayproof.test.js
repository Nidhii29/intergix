import test from 'node:test'
import assert from 'node:assert/strict'
import {
  execute,
  sha256,
  verifyReceiptChain,
  extractAdvisoryContradictions,
  previewContract,
  buildAgentContext,
} from '../src/core.js'
import { rolePipeline, roleContracts, evaluateRoleContract } from '../src/policy.js'

function makeHarness(priority = 'Highest') {
  let state
  const issue = {
    id: '142',
    key: 'PAY-142',
    status: 'In QA',
    priority,
    labels: [],
    owner: 'ravi',
    name: 'Ravi Jain',
    lines: ['Retry limit: 5', 'Timeout: 30 seconds'],
    comments: [
      { id: 'c1', author: 'Asha Rao', text: 'Original implementation used three retries.' },
      { id: 'c3', author: 'Maya Shah', text: 'Updated requirement allows 5 retries.' },
    ],
  }
  const io = {
    read: async () => ({ ...issue }),
    load: () => state,
    save: (v) => (state = v),
    target: (id) => ({ ravi: 'Ravi Jain', maya: 'Maya Shah', asha: 'Asha Rao' }[id] || null),
    assign: (id) => {
      issue.owner = id
    },
  }
  const run = (user, action, extra = {}) =>
    execute(io, user, { action, version: state?.version || 0, ...extra })
  return { issue, run, getState: () => state }
}

test('role-based evidence contracts cover full pipeline and require acknowledgement when incomplete', async () => {
  assert.deepEqual(rolePipeline, ['Developer', 'Reviewer', 'QA', 'Security', 'Release'])
  for (const role of rolePipeline) {
    assert.ok(roleContracts[role], `Missing contract for ${role}`)
    assert.ok(roleContracts[role].requirements.length >= 2)
  }

  const { issue, run } = makeHarness('Medium')
  const preview = previewContract(issue, {
    role: 'Security',
    field: 'Retry limit',
    expected: '5',
    notes: 'Ready for security check',
    decisions: 'Idempotency key required',
    blockers: '',
  })
  assert.equal(preview.complete, false)
  assert.equal(preview.missing.length, 1)
  assert.equal(preview.missing[0].id, 'blockers')

  await run('ravi', 'send', {
    role: 'Security',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'Ready for security check',
    decisions: 'Idempotency key required',
  })

  await assert.rejects(
    run('maya', 'accept', { enforceContract: true }),
    /Acknowledge missing role contract evidence/,
  )

  const accepted = await run('maya', 'accept', {
    enforceContract: true,
    acknowledgeContract: true,
  })
  assert.equal(accepted.card.state, 'Transferred')
  assert.equal(accepted.card.acknowledgedContractGaps, true)
  assert.equal(accepted.card.contract.complete, false)
})

test('context drift flags accepted QA approval as outdated, notifies QA, and reverify preserves historical receipt', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    additional: 'Timeout: 30 seconds',
    notes: 'Verify retries and timeout',
    edgeCases: 'Final retry timeout',
    decisions: 'Reuse idempotency key',
  })
  const accepted = await run('maya', 'accept', { enforceContract: true })
  assert.equal(accepted.approvalStatus, 'Valid')
  assert.equal(accepted.verification.verdict, 'Verified')
  assert.equal(accepted.history.length, 1)
  const originalReceiptId = accepted.history[0].id
  const originalReceiptHash = accepted.history[0].receiptHash
  assert.equal(originalReceiptHash.length, 64)

  // Requirement changes after QA acceptance
  issue.lines = ['Retry limit: 7', 'Timeout: 30 seconds']
  const drifted = await run('maya', 'load')
  assert.equal(drifted.approvalStatus, 'Outdated')
  assert.equal(drifted.verification.verdict, 'Context Drifted')
  assert.equal(drifted.verification.contextMatches, false)
  assert.equal(drifted.notifications.length, 1)
  assert.equal(drifted.notifications[0].to, 'maya')
  assert.equal(drifted.notifications[0].role, 'QA')
  assert.match(drifted.notifications[0].message, /Retry limit/)

  // Strict policy blocks re-verification if expected still disagrees with observed
  await assert.rejects(
    run('maya', 'reverify', { adoptObserved: false, note: 'Unchanged' }),
    /Strict policy requires all claims to match/,
  )

  // Re-verify against the new requirement while preserving the original approval receipt
  const reverified = await run('maya', 'reverify', {
    adoptObserved: true,
    note: 'Retested 7 retries and verified idempotency',
  })
  assert.equal(reverified.approvalStatus, 'Re-verified')
  assert.equal(reverified.verification.verdict, 'Verified')
  assert.equal(reverified.notifications.length, 0)
  assert.equal(reverified.history.length, 2)
  assert.equal(reverified.history[0].review, 'Re-verified')
  assert.equal(reverified.history[0].supersedesReceiptId, originalReceiptId)
  assert.equal(reverified.history[0].prevReceiptHash, originalReceiptHash)
  assert.equal(reverified.history[1].id, originalReceiptId)
  assert.equal(reverified.history[1].snapshot.value, '5')
  assert.equal(reverified.receiptChain.valid, true)
  assert.equal(reverified.receiptChain.count, 2)
})

test('deterministic sha256 verification detects tampered receipt hash', async () => {
  assert.equal(
    sha256('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  const { issue, run } = makeHarness('Highest')
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'Verify retries',
    edgeCases: 'Final retry',
    decisions: 'Keep key',
  })
  const accepted = await run('maya', 'accept', { enforceContract: true })
  assert.equal(verifyReceiptChain(accepted.history, issue).valid, true)

  // Tamper with a receipt value without updating receiptHash
  const tampered = structuredClone(accepted.history)
  tampered[0].expected = '999'
  tampered[0].snapshot.hash = sha256('tampered')
  assert.equal(verifyReceiptChain(tampered, issue).valid, false)
})

test('advisory contradiction detection flags comment discrepancies without overriding deterministic checks', async () => {
  const { issue, run } = makeHarness('Highest')
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'Verify retries',
    edgeCases: 'Final retry',
    decisions: 'Keep key',
  })
  const v = await run('maya', 'load')
  const findings = extractAdvisoryContradictions(issue, v.checks)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].commentId, 'c1')
  assert.equal(findings[0].mentionedValue, '3')
  assert.equal(findings[0].advisoryOnly, true)
  assert.equal(findings[0].authoritative, false)
  // Deterministic check still says Supported because description says Retry limit: 5
  assert.equal(v.checks[0].status, 'Supported')
})

test('evaluateRoleContract handles Release role blockers and decisions', () => {
  const result = evaluateRoleContract(
    'Release',
    { notes: 'Ship v2.1', decisions: 'Rollback via feature flag', blockers: 'None open' },
    [{ field: 'Version', status: 'Supported' }],
  )
  assert.equal(result.complete, true)
  assert.equal(result.stage, 5)
  assert.equal(result.nextRole, null)
})

test('pruned receipt history remains valid when anchored and still detects tampering', async () => {
  const { issue, run } = makeHarness('Lowest')
  issue.labels = ['routine']
  // Perform 14 quick transfers (exceeding the 12-receipt retention limit)
  for (let i = 0; i < 14; i++) {
    const from = issue.owner
    const to = from === 'ravi' ? 'maya' : 'ravi'
    await run(from, 'send', {
      role: 'QA',
      to,
      field: 'Retry limit',
      expected: '5',
      notes: `Transfer #${i + 1}`,
    })
  }
  const latest = await run(issue.owner, 'load')
  assert.equal(latest.history.length, 12)
  assert.equal(latest.pruned.history, 2)
  assert.equal(latest.receiptChain.valid, true)
  assert.equal(latest.receiptChain.truncated, true)
  assert.equal(latest.receiptChain.prunedCount, 2)
  assert.equal(latest.verification.verdict, 'Verified')

  // Tampering a middle retained receipt still fails verification
  const tampered = structuredClone(latest.history)
  tampered[3].snapshot.hash = sha256('corrupted')
  assert.equal(verifyReceiptChain(tampered, issue, latest.pruned.history).valid, false)
})

test('dependency-aware impact analysis identifies direct and downstream affected handoffs and linked issues', async () => {
  const { issue, run } = makeHarness('Highest')
  issue.links = [{ key: 'PAY-137', title: 'Payment idempotency', status: 'Done' }]

  // Reviewer verifies Retry limit + Linked PAY-137 status
  await run('ravi', 'send', {
    role: 'Reviewer',
    to: 'asha',
    field: 'Retry limit',
    expected: '5',
    additional: 'Linked PAY-137 status: Done',
    notes: 'Review retry logic',
    decisions: 'Idempotency key reused',
  })
  await run('asha', 'accept', { enforceContract: true })

  // QA verifies Timeout only (does not directly re-assert Retry limit)
  await run('asha', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Timeout',
    expected: '30 seconds',
    notes: 'QA timeout verification',
    edgeCases: 'Final retry timeout',
    decisions: 'Idempotency key reused',
  })
  await run('maya', 'accept', { enforceContract: true })

  // Requirement changes: Retry limit 5 -> 7 and linked issue changes Done -> In Progress
  issue.lines = ['Retry limit: 7', 'Timeout: 30 seconds']
  issue.links = [{ key: 'PAY-137', title: 'Payment idempotency', status: 'In Progress' }]

  const impacted = await run('maya', 'load')
  assert.equal(impacted.impact.hasImpact, true)
  assert.deepEqual(impacted.impact.changedFields.sort(), ['Linked PAY-137 status', 'Retry limit'])
  assert.equal(impacted.impact.affectedHandoffs.length, 2)
  const reviewerImpact = impacted.impact.affectedHandoffs.find((x) => x.role === 'Reviewer')
  const qaImpact = impacted.impact.affectedHandoffs.find((x) => x.role === 'QA')
  assert.equal(reviewerImpact.impactType, 'Direct')
  assert.equal(qaImpact.impactType, 'Downstream')
  assert.deepEqual(qaImpact.upstreamRoles, ['Reviewer'])
  assert.deepEqual(impacted.impact.upcomingBlockedRoles, ['Security', 'Release'])
  assert.equal(impacted.impact.linkedDependencies[0].key, 'PAY-137')
  assert.equal(impacted.impact.linkedDependencies[0].drifted, true)

  // Rovo read-only context exposes impact analysis deterministically
  const agentCtx = buildAgentContext(impacted)
  assert.equal(agentCtx.impact.hasImpact, true)
  assert.equal(agentCtx.impact.affectedHandoffs.length, 2)
  assert.match(agentCtx.advisoryNotice, /advisory only/i)
})

test('standard-mode reverify requires explicit acknowledgement when evidence or contract is incomplete', async () => {
  const { issue, run } = makeHarness('Medium')
  await run('ravi', 'send', {
    role: 'QA',
    to: 'maya',
    field: 'Retry limit',
    expected: '5',
    notes: 'Check retries',
    edgeCases: 'Boundary test',
    // decisions intentionally omitted so QA contract is incomplete
  })
  await run('maya', 'accept', { enforceContract: true, acknowledgeContract: true })

  // Remove the Retry limit line so observed becomes Missing
  issue.lines = ['Timeout: 30 seconds']
  await assert.rejects(
    run('maya', 'reverify', { adoptObserved: true, note: 'Checked' }),
    /Acknowledge unresolved evidence or contract gaps/,
  )
  const ok = await run('maya', 'reverify', {
    adoptObserved: true,
    note: 'Acknowledged missing line',
    acknowledgeWarnings: true,
    acknowledgeContract: true,
  })
  assert.equal(ok.approvalStatus, 'Re-verified')
})
