import { classifyRisk, evaluateRoleContract, roleContracts, rolePipeline } from './policy.js'
export const roles = rolePipeline
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]
export function sha256(input) {
  const bytes = new TextEncoder().encode(String(input))
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(bytes)
  buf[bytes.length] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)
  let h0 = 0x6a09e667,
    h1 = 0xbb67ae85,
    h2 = 0x3c6ef372,
    h3 = 0xa54ff53a,
    h4 = 0x510e527f,
    h5 = 0x9b05688c,
    h6 = 0x1f83d9ab,
    h7 = 0x5be0cd19
  const w = new Uint32Array(64)
  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false)
    for (let j = 16; j < 64; j++) {
      const s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3)
      const s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10)
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7
    for (let j = 0; j < 64; j++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + SHA256_K[j] + w[j]) >>> 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('')
}
export function contextDigest(i) {
  return sha256(
    JSON.stringify({
      key: i.key || '',
      status: clean(i.status),
      priority: clean(i.priority),
      labels: [...(i.labels || [])].sort(),
      lines: (i.lines || []).map(clean),
      links: (i.links || []).map((x) => [x.key, clean(x.status)]),
    }),
  )
}
export function receiptDigest(c, prevHash = '') {
  const snaps = snapshots(c)
  return sha256(
    JSON.stringify({
      id: c.id,
      revision: c.revision || 0,
      from: c.from,
      sender: c.sender || '',
      to: c.to,
      recipient: c.recipient || '',
      role: c.role,
      created: c.created,
      confirmed: c.confirmed || '',
      confirmedOwner: c.confirmedOwner || '',
      review: c.review || '',
      reviewedBy: c.reviewedBy || '',
      reverifiedAt: c.reverifiedAt || '',
      reverifiedBy: c.reverifiedBy || '',
      reverificationNote: c.reverificationNote || '',
      supersedesReceiptId: c.supersedesReceiptId || '',
      notes: c.notes || '',
      handoff: c.handoff || null,
      acknowledgedWarnings: !!c.acknowledgedWarnings,
      acknowledgedContractGaps: !!c.acknowledgedContractGaps,
      policy: c.policy?.fingerprint || c.mode,
      contextHash: c.contextHash || '',
      claims: claims(c).map((x, idx) => ({
        field: x.field,
        expected: x.expected,
        hash: snaps[idx]?.hash || snaps[idx]?.fingerprint || '',
      })),
      prevReceiptHash: prevHash,
    }),
  )
}
const NUM_WORDS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' }
export function extractAdvisoryContradictions(i, claimChecks) {
  const comments = i.comments || []
  const findings = []
  for (const comment of comments) {
    const lower = String(comment.text || '').toLowerCase()
    for (const item of claimChecks) {
      const tokens = item.field
        .toLowerCase()
        .split(/\W+/)
        .filter((t) => t.length >= 4)
        .map((t) => (t.endsWith('y') ? t.slice(0, -1) : t))
      if (!tokens.length || !tokens.some((t) => lower.includes(t))) continue
      const observedNum = item.value ? /\d+/.exec(item.value)?.[0] : null
      const expectedNum = /\d+/.exec(item.expected)?.[0]
      const targetNum = observedNum || expectedNum
      if (!targetNum) continue
      const mentioned = new Set()
      for (const m of lower.matchAll(/\b(\d+)\b/g)) mentioned.add(m[1])
      for (const [word, digit] of Object.entries(NUM_WORDS))
        if (new RegExp('\\b' + word + '\\b').test(lower)) mentioned.add(digit)
      for (const num of mentioned) {
        if (num !== targetNum) {
          findings.push({
            commentId: comment.id,
            author: comment.author,
            field: item.field,
            mentionedValue: num,
            claimExpected: item.expected,
            observedValue: item.value || 'Unavailable',
            advisoryOnly: true,
            authoritative: false,
            summary: `Comment #${comment.id} (${comment.author}) mentions "${num}" for ${item.field}, which differs from ${
              item.status === 'Supported' ? 'verified evidence' : 'current Jira value'
            } (${item.value || item.expected}).`,
          })
        }
      }
    }
  }
  return findings
}
export function verifyReceiptChain(history = [], currentIssue = null, prunedHistory = 0) {
  // history is newest-first; validate oldest-to-newest chain links.
  const ordered = history.slice().reverse()
  let prevHash = ''
  const entries = ordered.map((h, idx) => {
    const hasHash = typeof h.receiptHash === 'string' && h.receiptHash.length === 64
    const expectedHash = hasHash ? receiptDigest(h, h.prevReceiptHash || '') : ''
    const hashMatch = hasHash && expectedHash === h.receiptHash
    const isTruncatedAnchor = idx === 0 && prunedHistory > 0
    const chainValid = !hasHash
      ? false
      : isTruncatedAnchor
        ? true
        : idx === 0
          ? !h.prevReceiptHash || h.prevReceiptHash === prevHash
          : h.prevReceiptHash === prevHash
    if (hasHash) prevHash = h.receiptHash
    const currentCtx = currentIssue ? contextDigest(currentIssue) : null
    const contextMatch = !currentCtx || !h.contextHash || h.contextHash === currentCtx
    const permissionValid = !currentIssue || !h.confirmedOwner || currentIssue.owner === h.confirmedOwner
    return {
      id: h.id,
      revision: h.revision,
      role: h.role,
      receiptHash: h.receiptHash || '',
      prevReceiptHash: h.prevReceiptHash || '',
      hashMatch,
      chainValid,
      contextMatch,
      permissionValid,
    }
  })
  return {
    valid: entries.every((x) => x.hashMatch && x.chainValid),
    count: entries.length,
    truncated: prunedHistory > 0,
    prunedCount: prunedHistory,
    entries: entries.reverse(),
  }
}
export function analyzeImpact(i, s) {
  const history = s.history || []
  const c = s.card
  const supersededIds = new Set(history.map((h) => h.supersedesReceiptId).filter(Boolean))
  const activeReceipts = history.filter((h) => !supersededIds.has(h.id)).slice().reverse()
  const changedFieldsSet = new Set()
  const directByReceipt = new Map()
  let minImpactedStage = Infinity
  const directRoles = []

  for (const h of activeReceipts) {
    const hDrift = claimDrift(i, h)
    const driftedFields = hDrift.filter((x) => x.changed).map((x) => x.field)
    if (driftedFields.length) {
      driftedFields.forEach((f) => changedFieldsSet.add(f))
      directByReceipt.set(h.id, driftedFields)
      const stage = roleContracts[h.role]?.stage || 0
      if (stage && stage < minImpactedStage) minImpactedStage = stage
      if (!directRoles.includes(h.role)) directRoles.push(h.role)
    }
  }
  if (c && c.state !== 'Transferred') {
    const cDrift = claimDrift(i, c).filter((x) => x.changed)
    if (cDrift.length) {
      cDrift.forEach((x) => changedFieldsSet.add(x.field))
      const stage = roleContracts[c.role]?.stage || 0
      if (stage && stage < minImpactedStage) minImpactedStage = stage
    }
  }

  const currentCtx = contextDigest(i)
  const rawAffected = []
  const historicalUpstreamBaselines = []
  let maxCompletedStage = 0
  let latestVerifiedCurrentCtx = false
  for (const h of activeReceipts) {
    const stage = roleContracts[h.role]?.stage || 0
    if (stage > maxCompletedStage) maxCompletedStage = stage
    const verifiedCurrent = !!h.contextHash && h.contextHash === currentCtx
    if (stage === maxCompletedStage) latestVerifiedCurrentCtx = verifiedCurrent
    const driftedFields = directByReceipt.get(h.id) || []
    if (driftedFields.length) {
      rawAffected.push({
        receiptId: h.id,
        role: h.role,
        recipient: h.recipient,
        to: h.to,
        sender: h.sender,
        stage,
        impactType: 'Direct',
        driftedFields,
        receiptHash: h.receiptHash || '',
        actionRequired: h.to === i.owner ? 'Re-verify' : 'Notify upstream owner',
      })
    } else if (stage > minImpactedStage && !verifiedCurrent) {
      rawAffected.push({
        receiptId: h.id,
        role: h.role,
        recipient: h.recipient,
        to: h.to,
        sender: h.sender,
        stage,
        impactType: 'Downstream',
        driftedFields: [],
        upstreamRoles: directRoles.filter((r) => (roleContracts[r]?.stage || 0) < stage),
        receiptHash: h.receiptHash || '',
        actionRequired: h.to === i.owner ? 'Re-verify' : 'Review downstream impact',
      })
    }
  }

  // Once the latest active stage has verified the current Jira context, earlier upstream receipts
  // become historical baselines rather than active blocking drift.
  const affectedHandoffs = []
  for (const item of rawAffected) {
    if (latestVerifiedCurrentCtx && item.stage < maxCompletedStage) {
      historicalUpstreamBaselines.push({
        ...item,
        actionRequired: 'Historical baseline (downstream stage verified current context)',
      })
    } else {
      affectedHandoffs.push(item)
    }
  }

  const hasImpact = affectedHandoffs.length > 0 || (changedFieldsSet.size > 0 && !latestVerifiedCurrentCtx)
  const upcomingBlockedRoles =
    hasImpact && !latestVerifiedCurrentCtx
      ? rolePipeline.filter(
          (r) =>
            (roleContracts[r]?.stage || 0) >
              Math.max(maxCompletedStage, minImpactedStage === Infinity ? 0 : minImpactedStage - 1) &&
            !affectedHandoffs.some((h) => h.role === r),
        )
      : []
  const affectedDownstreamRoles = hasImpact
    ? rolePipeline.filter(
        (r) =>
          affectedHandoffs.some((h) => h.role === r) || upcomingBlockedRoles.includes(r),
      )
    : []

  const allClaimFields = new Set([
    ...(c ? claims(c).map((x) => x.field) : []),
    ...activeReceipts.flatMap((h) => claims(h).map((x) => x.field)),
  ])
  const linkedDependencies = (i.links || []).map((link) => {
    const expectedClaim = `Linked ${link.key} status`
    const referenced = allClaimFields.has(expectedClaim)
    return {
      key: link.key,
      title: link.title || '',
      status: link.status || '',
      referencedByClaim: referenced,
      drifted: changedFieldsSet.has(expectedClaim),
    }
  })

  const changedFields = hasImpact ? [...changedFieldsSet] : []
  const summary = !hasImpact
    ? historicalUpstreamBaselines.length
      ? `Current context verified by active stage; ${historicalUpstreamBaselines.length} earlier upstream receipt(s) remain preserved as historical baselines.`
      : 'No downstream handoffs impacted.'
    : `${changedFields.join(', ')} changed: ${affectedHandoffs.length} confirmed handoff(s) affected (${
        affectedHandoffs.map((x) => `${x.role} · ${x.recipient} [${x.impactType}]`).join(', ') || 'pending review'
      })${upcomingBlockedRoles.length ? `; upcoming downstream stages at risk: ${upcomingBlockedRoles.join(', ')}` : ''}.`

  return {
    hasImpact,
    changedFields,
    affectedHandoffs,
    historicalUpstreamBaselines,
    affectedDownstreamRoles,
    upcomingBlockedRoles,
    linkedDependencies,
    summary,
  }
}
export function buildAgentContext(v) {
  return {
    issue: v.i.key,
    policy: v.risk,
    approvalStatus: v.approvalStatus,
    verification: v.verification,
    contract: v.contract,
    drift: v.drift,
    impact: v.impact,
    notifications: v.notifications,
    advisoryContradictions: v.advisoryContradictions,
    advisoryNotice: 'Rovo context extraction is advisory only. Deterministic hash and Jira checks are authoritative.',
    external: v.external,
    state: v.card?.state,
    recipient: v.card?.recipient,
    owner: v.i.name,
    brief: v.brief,
    evidence: v.checks,
    changed: v.stale,
    review: v.card?.review,
    visibleDiscussion: v.i.comments,
    linkedIssues: v.i.links,
    history: v.history.map((h) => ({
      sender: h.sender,
      recipient: h.recipient,
      role: h.role,
      confirmed: h.confirmed,
      review: h.review,
      receiptHash: h.receiptHash || '',
      prevReceiptHash: h.prevReceiptHash || '',
    })),
  }
}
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
export function previewContract(issue, draft) {
  let rows = []
  try {
    rows = previewClaims(issue, draft)
  } catch {
    rows = []
  }
  return evaluateRoleContract(draft.role || 'QA', draft, rows)
}
function claims(c) {
  return [c, ...(c.additional || [])]
}
function checks(i, c) {
  return claims(c).map((x) => {
    const result = check(i, x)
    const reason = {
      Supported: 'The observed value matches the claim.',
      Conflicting:
        c.state === 'Transferred'
          ? 'The current Jira value differs from the accepted baseline. Re-verify or prepare a new revision.'
          : 'The values differ. Correct the claim or update the requirement before review.',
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
  const fingerprint = JSON.stringify([result.source, x.field, result.status, result.value])
  return {
    ...result,
    sourceId: i.id || i.key,
    locator: x.field,
    observedAt: new Date().toISOString(),
    fingerprint,
    hash: sha256(fingerprint),
  }
}
function snapshots(c) {
  return [c.snapshot, ...(c.additional || []).map((x) => x.snapshot)]
}
export function claimDrift(i, c) {
  return checks(i, c).map((current, n) => {
    const before = snapshots(c)[n]
    const currentHash = sha256(JSON.stringify([current.source, current.field, current.status, current.value]))
    const beforeHash = before.hash || sha256(before.fingerprint || JSON.stringify([before.source, current.field, before.status, before.value]))
    const changed = current.value !== before.value || current.status !== before.status || currentHash !== beforeHash
    const reason = !changed
      ? 'Unchanged'
      : current.status === 'Missing'
        ? 'Evidence removed or empty'
        : current.status === 'Unknown'
          ? 'Evidence ambiguous or unavailable'
          : before.status === 'Missing' || before.status === 'Unknown'
            ? 'Evidence became available'
            : 'Evidence value changed'
    return {
      field: current.field,
      expected: current.expected,
      before: { ...before, hash: beforeHash },
      current: { ...current, hash: currentHash },
      changed,
      reason,
    }
  })
}
function view(i, s) {
  const c = s.card,
    e = c ? check(i, c) : null,
    mode = policy(i),
    risk = classifyRisk(i),
    drift = c ? claimDrift(i, c) : [],
    currentChecks = c ? checks(i, c) : []
  const policyChanged = !!c && (c.policy ? c.policy.fingerprint !== risk.fingerprint : c.mode !== mode[0])
  const stale = !!c && (drift.some((x) => x.changed) || policyChanged)
  const external = !!c && i.owner !== (c.state === 'Transferred' ? c.to : c.from)
  const contract = c ? evaluateRoleContract(c.role, c, currentChecks) : null
  const currentContextHash = contextDigest(i)
  const chain = verifyReceiptChain(s.history || [], i, s.pruned?.history || 0)
  const impact = analyzeImpact(i, s)
  const downstreamImpacted =
    !!c && c.state === 'Transferred' && impact.affectedHandoffs.some((h) => h.receiptId === c.id)
  const needsReverify = stale || downstreamImpacted
  const approvalStatus = !c
    ? 'None'
    : c.state === 'Transferred'
      ? external
        ? 'Ownership Changed'
        : needsReverify
          ? 'Outdated'
          : c.reverifiedAt
            ? 'Re-verified'
            : 'Valid'
      : c.state
  const changedFieldList = drift.filter((x) => x.changed).map((x) => x.field)
  const notifyFields = changedFieldList.length ? changedFieldList : impact.changedFields
  const notifications =
    c && c.state === 'Transferred' && !external && needsReverify
      ? [
          {
            to: c.to,
            recipient: c.recipient,
            role: c.role,
            severity: 'high',
            title: `${c.role} approval outdated`,
            message: `${notifyFields.join(', ') || 'Policy'} changed after ${c.recipient} accepted. Notify ${c.role} (${c.recipient}) for re-verification.`,
            changedFields: notifyFields,
            at: new Date().toISOString(),
          },
        ]
      : []
  const verification = c
    ? {
        engine: 'deterministic-sha256-v1',
        authoritative: true,
        approvalStatus,
        contextHash: currentContextHash,
        acceptedContextHash: c.contextHash || '',
        contextMatches: !c.contextHash || c.contextHash === currentContextHash,
        receiptHash: c.receiptHash || '',
        chainValid: chain.valid,
        jiraStatus: clean(i.status) || 'Unknown',
        jiraPriority: clean(i.priority) || 'Unknown',
        ownerMatches: !external,
        verifiedAt: new Date().toISOString(),
        verdict: !chain.valid
          ? 'Integrity Mismatch'
          : external
            ? 'Ownership Changed'
            : needsReverify
              ? 'Context Drifted'
              : c.state !== 'Transferred' && currentChecks.some((x) => x.status === 'Conflicting')
                ? 'Evidence Conflict'
                : c.state !== 'Transferred' &&
                    mode[0] === 'Strict' &&
                    currentChecks.some((x) => x.status !== 'Supported')
                  ? 'Evidence Incomplete'
                  : 'Verified',
      }
    : null
  const advisoryContradictions = c ? extractAdvisoryContradictions(i, currentChecks) : []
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
    impact,
    policyChanged,
    contract,
    approvalStatus,
    notifications,
    verification,
    receiptChain: chain,
    advisoryContradictions,
    checks: currentChecks,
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
    stale,
    external,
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
    for (const [key, limit] of Object.entries({ history: 12, revisions: 3, events: 30 }))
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
    c.contextHash = c.contextHash || contextDigest(i)
    c.contract = evaluateRoleContract(c.role, c, c.confirmedEvidence)
    c.prevReceiptHash = s.history[0]?.receiptHash || ''
    c.receiptHash = receiptDigest(c, c.prevReceiptHash)
    c.verificationHistory = [
      {
        type: 'Initial verification',
        actor: c.reviewedBy || c.from,
        actorName: c.reviewedBy ? c.recipient : c.sender,
        at: c.confirmed,
        contextHash: c.contextHash,
        receiptHash: c.receiptHash,
        jiraStatus: clean(i.status) || 'Unknown',
        verdict: c.driftAtConfirmation ? 'Context Drifted' : 'Verified',
      },
    ]
    event('Transferred', { receiptHash: c.receiptHash.slice(0, 12) })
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
    c.contextHash = contextDigest(i)
    c.revision = s.version + 1
    c.additional = extra.map(({ field, expected }) => ({
      field,
      expected,
      snapshot: capture(i, { field, expected }),
    }))
    c.contract = evaluateRoleContract(c.role, c, checks(i, c))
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
    if (p.action === 'reverify') {
      guard(c.state === 'Transferred', 'Only a transferred handoff can be re-verified.')
      guard(user === c.to || user === i.owner, 'Only the current approver or owner can re-verify.')
      guard(i.owner === c.to, 'Jira ownership changed externally. Reconcile ownership before re-verifying.')
      const previousReceiptId = c.id
      const previousReceiptHash = s.history[0]?.receiptHash || c.receiptHash || ''
      const updatedExpected = p.expectedValues || {}
      const nextPrimaryExpected =
        updatedExpected[c.field] !== undefined
          ? clean(updatedExpected[c.field])
          : p.adoptObserved === true
            ? check(i, c).value || c.expected
            : c.expected
      guard(nextPrimaryExpected && nextPrimaryExpected.length <= 160, 'Provide a valid expected value.')
      const nextAdditional = (c.additional || []).map((item) => {
        const exp =
          updatedExpected[item.field] !== undefined
            ? clean(updatedExpected[item.field])
            : p.adoptObserved === true
              ? check(i, item).value || item.expected
              : item.expected
        return { field: item.field, expected: exp, snapshot: capture(i, { field: item.field, expected: exp }) }
      })
      const candidate = {
        ...structuredClone(c),
        id: crypto.randomUUID(),
        operationId: crypto.randomUUID(),
        expected: nextPrimaryExpected,
        snapshot: capture(i, { field: c.field, expected: nextPrimaryExpected }),
        additional: nextAdditional,
        policy: classifyRisk(i),
        mode,
        contextHash: contextDigest(i),
        revision: s.version + 1,
      }
      const nextChecks = checks(i, candidate)
      const nextContract = evaluateRoleContract(candidate.role, candidate, nextChecks)
      guard(
        mode !== 'Strict' || nextChecks.every((x) => x.status === 'Supported'),
        'Strict policy requires all claims to match current Jira evidence before re-verifying.',
      )
      const hasUnresolved = nextChecks.some((x) => x.status !== 'Supported') || !nextContract.complete
      guard(
        !hasUnresolved || p.acknowledgeWarnings === true || p.acknowledgeContract === true,
        'Acknowledge unresolved evidence or contract gaps before re-verifying.',
      )
      const now = new Date().toISOString()
      const note = clean(p.note).slice(0, 400) || 'Re-verified against updated Jira context.'
      candidate.review = 'Re-verified'
      candidate.reverifiedBy = user
      candidate.reverifiedAt = now
      candidate.reverificationNote = note
      candidate.supersedesReceiptId = previousReceiptId
      candidate.confirmed = now
      candidate.confirmation = 'Re-verified against updated Jira context'
      candidate.confirmedOwner = i.owner
      candidate.confirmedEvidence = nextChecks
      candidate.driftAtConfirmation = false
      candidate.policyChangedAtConfirmation = false
      candidate.contract = nextContract
      candidate.prevReceiptHash = previousReceiptHash
      candidate.receiptHash = receiptDigest(candidate, previousReceiptHash)
      candidate.verificationHistory = [
        {
          type: 'Re-verified',
          actor: user,
          actorName: i.name || candidate.recipient,
          at: now,
          note,
          contextHash: candidate.contextHash,
          receiptHash: candidate.receiptHash,
          jiraStatus: clean(i.status) || 'Unknown',
          verdict: 'Verified',
        },
        ...(c.verificationHistory || []),
      ]
      c = candidate
      s.card = c
      s.history.unshift(structuredClone(c))
      event('Re-verified', {
        note,
        supersedesReceiptId: previousReceiptId,
        receiptHash: c.receiptHash.slice(0, 12),
      })
      await save()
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
    const liveContract = evaluateRoleContract(c.role, c, checks(i, c))
    const unresolved = snapshots(c).some((x) => x.status !== 'Supported')
    const contractMissing = p.enforceContract === true && !liveContract.complete
    guard(
      !unresolved || p.acknowledgeWarnings === true,
      'Acknowledge unresolved evidence before accepting.',
    )
    guard(
      !contractMissing || p.acknowledgeContract === true || p.acknowledgeWarnings === true,
      'Acknowledge missing role contract evidence before accepting.',
    )
    c.review = 'Acknowledged'
    c.reviewedBy = user
    c.reviewedAt = new Date().toISOString()
    c.acknowledgedWarnings = unresolved
    c.acknowledgedContractGaps = contractMissing
    c.contract = liveContract
    event('Acknowledged', { unresolvedEvidence: unresolved, contractGaps: contractMissing })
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
