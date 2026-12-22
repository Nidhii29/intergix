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
