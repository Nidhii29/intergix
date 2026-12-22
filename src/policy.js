// Deployment-controlled policy configuration. Browser payloads cannot set rules.
export const policyConfig = {
  version: 1,
  strictPriorities: ['Highest', 'Critical'],
  strictLabels: ['security'],
  quickPriority: 'Lowest',
  quickLabel: 'routine',
  // Example: { project: 'PAY', label: 'production', mode: 'Strict', reason: 'Production payment changes need verified evidence.' }
  projectRules: [],
}

export const rolePipeline = ['Developer', 'Reviewer', 'QA', 'Security', 'Release']

export const roleContracts = {
  Developer: {
    stage: 1,
    next: 'Reviewer',
    purpose: 'Reproduce the issue, document the fix, and anchor baseline evidence claims.',
    requirements: [
      { id: 'notes', label: 'Implementation / repro summary', kind: 'handoff', field: 'changes' },
      { id: 'claims', label: 'Verifiable evidence claims', kind: 'claims' },
    ],
  },
  Reviewer: {
    stage: 2,
    next: 'QA',
    purpose: 'Inspect changed behavior, lock design decisions, and highlight edge cases.',
    requirements: [
      { id: 'notes', label: 'Change summary', kind: 'handoff', field: 'changes' },
      { id: 'claims', label: 'Verifiable evidence claims', kind: 'claims' },
      { id: 'decisions', label: 'Decisions locked', kind: 'handoff', field: 'decisions' },
    ],
  },
  QA: {
    stage: 3,
    next: 'Security',
    purpose: 'Validate acceptance criteria, boundary cases, and locked decisions.',
    requirements: [
      { id: 'claims', label: 'All evidence claims supported', kind: 'claims' },
      { id: 'edgeCases', label: 'Edge cases to test', kind: 'handoff', field: 'edgeCases' },
      { id: 'decisions', label: 'Decisions locked', kind: 'handoff', field: 'decisions' },
    ],
  },
  Security: {
    stage: 4,
    next: 'Release',
    purpose: 'Verify trust boundaries, security decisions, and open risk blockers.',
    requirements: [
      { id: 'claims', label: 'All evidence claims supported', kind: 'claims' },
      { id: 'decisions', label: 'Trust boundary / decisions', kind: 'handoff', field: 'decisions' },
      { id: 'blockers', label: 'Open blockers / risk notes', kind: 'handoff', field: 'blockers' },
    ],
  },
  Release: {
    stage: 5,
    next: null,
    purpose: 'Confirm validation evidence, rollback plan, and blocker clearance.',
    requirements: [
      { id: 'claims', label: 'All evidence claims supported', kind: 'claims' },
      { id: 'decisions', label: 'Rollback / release decisions', kind: 'handoff', field: 'decisions' },
      { id: 'blockers', label: 'Blocker clearance status', kind: 'handoff', field: 'blockers' },
    ],
  },
}

export function evaluateRoleContract(role, cardOrDraft, claimChecks = []) {
  const spec = roleContracts[role] || roleContracts.QA
  const handoff = cardOrDraft?.handoff || {
    changes: cardOrDraft?.notes || '',
    edgeCases: cardOrDraft?.edgeCases || '',
    decisions: cardOrDraft?.decisions || '',
    blockers: cardOrDraft?.blockers || '',
  }
  const items = spec.requirements.map((req) => {
    if (req.kind === 'claims') {
      const total = claimChecks.length
      const supported = claimChecks.filter((x) => x.status === 'Supported').length
      const hasConflict = claimChecks.some((x) => x.status === 'Conflicting')
      const status =
        total > 0 && supported === total ? 'Supported' : hasConflict ? 'Conflicting' : 'Missing'
      return {
        id: req.id,
        label: req.label,
        mandatory: true,
        status,
        detail: total
          ? `${supported} of ${total} claim(s) supported.`
          : 'No evidence claims provided.',
      }
    }
    const raw = String(handoff[req.field] || '').trim()
    const satisfied = raw.length > 0
    return {
      id: req.id,
      label: req.label,
      mandatory: true,
      status: satisfied ? 'Supported' : 'Missing',
      detail: satisfied ? 'Provided in handoff brief.' : `Missing mandatory ${role} contract field.`,
    }
  })
  const missing = items.filter((x) => x.status !== 'Supported')
  return {
    role: roleContracts[role] ? role : 'QA',
    stage: spec.stage,
    nextRole: spec.next,
    purpose: spec.purpose,
    pipeline: rolePipeline,
    items,
    missing,
    satisfiedCount: items.length - missing.length,
    totalCount: items.length,
    complete: missing.length === 0,
  }
}

export function classifyRisk(issue, config = policyConfig) {
  const labels = issue.labels || []
  const matches = []
  if (config.strictPriorities.includes(issue.priority))
    matches.push({ id: 'critical-priority', reason: `Priority is ${issue.priority}.`, mode: 'Strict' })
  for (const label of config.strictLabels)
    if (labels.includes(label))
      matches.push({ id: `label:${label}`, reason: `Issue has the ${label} label.`, mode: 'Strict' })
  config.projectRules.forEach((rule, index) => {
    if (!['Standard', 'Strict'].includes(rule.mode) || !rule.reason || !rule.project)
      throw Error('Invalid project policy rule.')
    if (
      rule.project === issue.key?.split('-')[0] &&
      (!rule.label || labels.includes(rule.label)) &&
      (!rule.priority || rule.priority === issue.priority)
    ) {
      matches.push({ id: `project:${index}`, reason: rule.reason, mode: rule.mode })
    }
  })
  const mode = matches.some((x) => x.mode === 'Strict')
    ? 'Strict'
    : matches.length
      ? 'Standard'
      : issue.priority === config.quickPriority && labels.includes(config.quickLabel)
        ? 'Quick'
        : 'Standard'
  if (!matches.length)
    matches.push(
      mode === 'Quick'
        ? { id: 'routine-lowest', reason: `Routine work at ${config.quickPriority} priority.`, mode }
        : { id: 'default-review', reason: 'Recipient review required by the default policy.', mode },
    )
  return {
    mode,
    version: config.version,
    matches,
    reason: matches.map((x) => x.reason).join(' '),
    fingerprint: JSON.stringify([config.version, mode, matches]),
  }
}
