import { classifyRisk } from './policy.js'
export const roles = ['Developer', 'Reviewer', 'QA', 'Security', 'Release']
function guard(ok, msg) {
  if (!ok) throw Error(msg)
}
const clean = (x) =>
  String(x ?? '')
    .trim()
    .replace(/\s+/g, ' ')
export function policy(i) {
  const risk = classifyRisk(i)
  return [risk.mode, risk.reason]
}
export function check(i, c) {
  if (c.field === 'Issue status') {
    const value = clean(i.status)
    return {
      value,
      status: !value ? 'Unknown' : value === c.expected ? 'Supported' : 'Conflicting',
      source: 'Jira status',
    }
  }
  if (c.field === 'Issue priority') {
    const value = clean(i.priority)
    return {
      value,
      status: !value ? 'Missing' : value === c.expected ? 'Supported' : 'Conflicting',
      source: 'Jira priority',
    }
  }
  const linkMatch = /^Linked ([A-Z][A-Z0-9_]*-\d+) status$/.exec(c.field)
  if (linkMatch) {
    const links = (i.links || []).filter((x) => x.key === linkMatch[1])
    const value = links.length === 1 ? clean(links[0].status) : ''
    return {
      value,
      status:
        links.length > 1
          ? 'Unknown'
          : !value
            ? 'Unknown'
            : value === c.expected
              ? 'Supported'
              : 'Conflicting',
      source: 'Linked issue ' + linkMatch[1],
    }
  }
  const rows = i.lines.filter((l) => l.includes(':') && clean(l.split(':')[0]) === c.field)
  const value = rows.length === 1 ? clean(rows[0].slice(rows[0].indexOf(':') + 1)) : ''
  if (value.includes('\uFFFC')) return { value: '', status: 'Unknown', source: 'Jira description' }
  return {
    value,
    status:
      rows.length > 1 ? 'Unknown' : !value ? 'Missing' : value !== c.expected ? 'Conflicting' : 'Supported',
    source: 'Jira description',
  }
}
// A preview uses the same comparison as submission, without saving a revision.
export function previewClaims(issue, draft) {
  const rows = [{ field: clean(draft.field), expected: clean(draft.expected) }]
  for (const line of String(draft.additional || '')
    .split(/\r?\n/)
    .filter((x) => x.trim())) {
    const colon = line.indexOf(':')
    rows.push({ field: colon < 0 ? '' : clean(line.slice(0, colon)), expected: clean(line.slice(colon + 1)) })
  }
  guard(rows.length <= 8, 'At most eight claims per handoff.')
  guard(
    rows.every(
      (x) =>
        x.field && x.field.length <= 80 && !x.field.includes(':') && x.expected && x.expected.length <= 160,
    ),
    'Use Field: expected value for each claim.',
  )
  guard(new Set(rows.map((x) => x.field)).size === rows.length, 'Each claim field must be unique.')
  return rows.map((x) => ({ ...x, ...check(issue, x) }))
}
function claims(c) {
  return [c, ...(c.additional || [])]
}
function checks(i, c) {
  return claims(c).map((x) => {
    const result = check(i, x)
    const reason = {
      Supported: 'The observed value matches the claim.',
      Conflicting: 'The values differ. Correct the claim or update the requirement before review.',
      Missing: 'Add the missing field to the description or remove this claim.',
      Unknown: 'Check access and resolve duplicate or unavailable evidence.',
    }[result.status]
    return {
      ...result,
      field: x.field,
      expected: x.expected,
      reason,
      locator: [i.key, result.source, x.field].join(' / '),
    }
  })
}
function capture(i, x) {
  const result = check(i, x)
  return {
    ...result,
    sourceId: i.id || i.key,
    locator: x.field,
    observedAt: new Date().toISOString(),
    fingerprint: JSON.stringify([result.source, x.field, result.status, result.value]),
  }
}
function snapshots(c) {
  return [c.snapshot, ...(c.additional || []).map((x) => x.snapshot)]
}
export function claimDrift(i, c) {
  return checks(i, c).map((current, n) => {
    const before = snapshots(c)[n]
    const changed = current.value !== before.value || current.status !== before.status
    const reason = !changed
      ? 'Unchanged'
      : current.status === 'Missing'
        ? 'Evidence removed or empty'
        : current.status === 'Unknown'
          ? 'Evidence ambiguous or unavailable'
          : before.status === 'Missing' || before.status === 'Unknown'
            ? 'Evidence became available'
            : 'Evidence value changed'
    return { field: current.field, expected: current.expected, before, current, changed, reason }
  })
}
function view(i, s) {
  const c = s.card,
    e = c ? check(i, c) : null,
    mode = policy(i),
    risk = classifyRisk(i),
    drift = c ? claimDrift(i, c) : []
  const policyChanged = !!c && (c.policy ? c.policy.fingerprint !== risk.fingerprint : c.mode !== mode[0])
  const tips = {
    Developer: 'Reproduce the failure and check dependencies before applying a fix',
    Reviewer: 'Inspect changed behavior, design choices and remaining risks',
    QA: 'Test acceptance criteria, boundary cases and unresolved failures',
    Security: 'Validate trust boundaries, assumptions and open findings',
    Release: 'Confirm validation, blockers and rollback readiness',
  }
  return {
    ...s,
    i,
    mode,
    e,
    risk,
    drift,
    policyChanged,
    checks: c ? checks(i, c) : [],
    brief: c
      ? tips[c.role] +
        ' · ' +
        claims(c)
          .map((x) => x.field + ' = ' + x.expected)
          .join(' | ') +
        '\n' +
        c.notes +
        ['edgeCases', 'decisions', 'blockers']
          .filter((k) => c.handoff?.[k])
          .map(
            (k) =>
              '\n' +
              { edgeCases: 'Edge cases', decisions: 'Decisions', blockers: 'Blockers' }[k] +
              ': ' +
              c.handoff[k],
          )
          .join('')
      : '',
    stale: !!c && (drift.some((x) => x.changed) || policyChanged),
    external: !!c && i.owner !== (c.state === 'Transferred' ? c.to : c.from),
  }
}
export async function execute(io, user, p) {
  let i = await io.read(),
    s = structuredClone((await io.load()) || { version: 0, history: [], card: null })
  s.events ??= []
  s.revisions ??= []
  s.pruned ??= { history: 0, revisions: 0, events: 0 }
  const show = () => ({ ...view(i, s), user })
  if (p.action === 'load') return show()
  guard(user && p.version === s.version, 'Refresh before continuing.')
  let c = s.card,
    mode = policy(i)[0]
  const event = (type, details = {}) =>
    s.events.unshift({
      type,
      actor: user,
      at: new Date().toISOString(),
      cardId: c.id,
      state: c.state,
      ...details,
    })
  const save = async () => {
    s.version++
    for (const [key, limit] of Object.entries({ history: 5, revisions: 3, events: 30 }))
      while (s[key].length > limit) {
        s[key].pop()
        s.pruned[key]++
      }
    // Keep the single record comfortably below Forge's 128 KiB value limit.
    while (new TextEncoder().encode(JSON.stringify(s)).length > 96000) {
      const key = ['revisions', 'history', 'events'].find((k) => s[k].length)
      guard(key, 'Handoff exceeds the storage limit.')
      s[key].pop()
      s.pruned[key]++
    }
    await io.save(structuredClone(s))
  }
  const finish = async () => {
    delete c.failure
    c.state = 'Transferred'
    c.confirmed = new Date().toISOString()
    c.confirmation =
      p.action === 'reconcile' ? 'Recipient observed during reconciliation' : 'Jira assignee observed'
    c.confirmedOwner = i.owner
    c.policyChangedAtConfirmation = show().policyChanged
    c.confirmedEvidence = checks(i, c)
    c.driftAtConfirmation = claimDrift(i, c).some((x) => x.changed)
    event('Transferred')
    s.history.unshift(structuredClone(c))
    await save()
  }
  if (p.action === 'send') {
    guard(user === i.owner, 'Only the owner can send.')
    guard(!['Failed', 'Sending'].includes(c?.state), 'Reconcile first.')
    guard(roles.includes(p.role) && p.to && p.to !== user, 'Choose another recipient and a valid role.')
    const recipient = await io.target(p.to)
    guard(recipient, 'Recipient is not assignable.')
    const [{ field, expected }, ...extra] = previewClaims(i, p)
    const notes = clean(p.notes)
    guard(notes && notes.length <= 1500, 'Describe the change in up to 1500 characters.')
    const previous = c
    c = {
      id: crypto.randomUUID(),
      from: user,
      sender: i.name,
      to: p.to,
      recipient,
      role: p.role,
      field,
      expected,
      notes,
      mode,
      policy: classifyRisk(i),
      state: 'Pending',
      review: 'Pending',
      created: new Date().toISOString(),
    }
    c.handoff = {
      changes: notes,
      edgeCases: clean(p.edgeCases).slice(0, 400),
      decisions: clean(p.decisions).slice(0, 400),
      blockers: clean(p.blockers).slice(0, 400),
    }
    c.snapshot = capture(i, c)
    c.revision = s.version + 1
    c.additional = extra.map(({ field, expected }) => ({
      field,
      expected,
      snapshot: capture(i, { field, expected }),
    }))
    guard(
      snapshots(c).every((x) => x.value.length <= 500),
      'Choose shorter evidence lines.',
    )

    if (previous && previous.state !== 'Transferred') {
      s.revisions.unshift({ ...structuredClone(previous), supersededBy: c.id })
      s.events.unshift({
        type: 'Superseded',
        actor: user,
        at: c.created,
        cardId: previous.id,
        state: previous.state,
        replacementId: c.id,
      })
    }
    s.card = c
    event('Prepared')
    if (mode !== 'Quick') {
      await save()
      return show()
    }
    c.review = 'Not required'
  } else {
    guard(c, 'No handoff.')
    if (p.action === 'reconcile') {
      guard(
        [c.from, c.to, i.owner].includes(user) && ['Sending', 'Failed'].includes(c.state),
        'Cannot reconcile.',
      )
      if (i.owner === c.to && c.assignmentAttempted === true) {
        await finish()
      } else {
        c.state = 'Returned'
        c.reason = 'Assignment unconfirmed. Resubmit.'
        event('Reconciled without transfer', { observedOwner: i.owner })
        await save()
      }
      return show()
    }
    guard(
      c.state === 'Pending' && user === c.to && i.owner === c.from,
      'Only the designated recipient can review.',
    )
    if (p.action === 'return') {
      c.reason = clean(p.reason).slice(0, 400)
      guard(c.reason, 'Enter a reason.')
      c.review = c.state = 'Returned'
      event('Returned', { reason: c.reason })
      await save()
      return show()
    }
    guard(p.action === 'accept' && !show().stale, 'Evidence or policy changed. Resubmit.')
    guard(
      mode !== 'Strict' || snapshots(c).every((x) => x.status === 'Supported'),
      'Strict policy requires matching evidence for every claim.',
    )
    const unresolved = snapshots(c).some((x) => x.status !== 'Supported')
    guard(!unresolved || p.acknowledgeWarnings === true, 'Acknowledge unresolved evidence before accepting.')
    c.review = 'Acknowledged'
    c.reviewedBy = user
    c.reviewedAt = new Date().toISOString()
    c.acknowledgedWarnings = unresolved
    event('Acknowledged', { unresolvedEvidence: unresolved })
  }
  c.operationId = crypto.randomUUID()
  c.state = 'Sending'
  c.assignmentAttempted = false
  event('Assignment requested')
  await save()
  try {
    guard(await io.target(c.to), 'Recipient no longer assignable.')
    // Target resolution may fetch additional Jira context. Read ownership last.
    i = await io.read()
    guard(i.owner === c.from && !show().stale, 'Issue changed.')
    c.assignmentAttempted = true
    await io.assign(c.to)
    // Persist a successful write before readback so an interrupted read can be reconciled.
    await save()
    i = await io.read()
    guard(i.owner === c.to, 'Assignment unconfirmed.')
  } catch {
    c.failure = c.assignmentAttempted
      ? 'Jira did not confirm the assignment. Check the assignee before reconciling.'
      : 'Assignment stopped before writing. Check ownership, permissions and current evidence.'
    c.state = 'Failed'
    event('Assignment unconfirmed', { reason: c.failure })
    await save()
    i = await io.read()
    return show()
  }
  await finish()
  return show()
}
