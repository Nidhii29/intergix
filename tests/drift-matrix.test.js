import assert from 'node:assert/strict'
import test from 'node:test'
import { check, claimDrift } from '../src/core.js'

// Each mask independently changes a subset of four source types.
// The expected changed fields are fixed by the mask, not by the checker.
test('16 change combinations isolate four evidence sources', (t) => {
  const baseline = {
    lines: ['Retry limit: 5', 'Timeout: 30 seconds'],
    status: 'In review',
    links: [{ key: 'PAY-137', status: 'Done' }],
  }
  const claims = [
    ['Retry limit', '5'],
    ['Timeout', '30 seconds'],
    ['Issue status', 'In review'],
    ['Linked PAY-137 status', 'Done'],
  ].map(([field, expected]) => ({ field, expected, snapshot: check(baseline, { field, expected }) }))
  const card = { ...claims[0], additional: claims.slice(1) }
  let changed = 0,
    missed = 0,
    falseAlerts = 0
  for (let mask = 0; mask < 16; mask++) {
    const issue = structuredClone(baseline)
    issue.lines.push('Unrelated: changed')
    issue.lines[0] = mask & 1 ? 'Retry limit: 7' : 'Retry limit:   5'
    issue.lines[1] = mask & 2 ? 'Timeout: 45 seconds' : 'Timeout: 30   seconds'
    if (mask & 4) issue.status = 'Released'
    if (mask & 8) issue.links[0].status = 'Blocked'
    claimDrift(issue, card).forEach((result, n) => {
      const expected = Boolean(mask & (1 << n))
      if (expected) changed++
      if (expected && !result.changed) missed++
      if (!expected && result.changed) falseAlerts++
    })
  }
  t.diagnostic(
    `Synthetic matrix: ${changed - missed}/${changed} changes detected, ${falseAlerts}/${64 - changed} false alerts`,
  )
  assert.deepEqual({ changed, missed, falseAlerts }, { changed: 32, missed: 0, falseAlerts: 0 })
})
