import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyRisk, policyConfig } from '../src/policy.js'

test('project rules escalate routine work with a visible reason', () => {
  const i = { key: 'PAY-42', priority: 'Lowest', labels: ['routine', 'production'] }
  const config = {
    ...policyConfig,
    projectRules: [
      { project: 'PAY', label: 'production', mode: 'Strict', reason: 'Payment production policy.' },
    ],
  }
  const v = classifyRisk(i, config)
  assert.equal(v.mode, 'Strict')
  assert.equal(v.matches[0].reason, 'Payment production policy.')
  assert.equal(classifyRisk({ ...i, key: 'DOC-42' }, config).mode, 'Quick')
})

test('project standard rule cannot downgrade mandatory strict rules', () => {
  const config = {
    ...policyConfig,
    projectRules: [{ project: 'PAY', mode: 'Standard', reason: 'Review required.' }],
  }
  assert.equal(classifyRisk({ key: 'PAY-1', priority: 'Highest', labels: [] }, config).mode, 'Strict')
  assert.throws(
    () =>
      classifyRisk(
        { key: 'PAY-1' },
        { ...config, projectRules: [{ project: 'PAY', mode: 'Quick', reason: 'Skip' }] },
      ),
    /Invalid project policy/,
  )
})
