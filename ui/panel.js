import { roles, previewClaims, previewContract, verifyReceiptChain, buildAgentContext } from '../src/core.js'
export function mount(call, demo = false, decorate = () => {}) {
  const el = (id) => document.getElementById(id),
    root = el('panel')
  const esc = (v) =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const tag = (x) => '<span class="pill ' + esc(x) + '">' + esc(x) + '</span>'
  const shortHash = (h) => (h ? String(h).slice(0, 10) : '—')
  let busy = false
  async function run(payload = { action: 'load' }) {
    if (busy) return
    busy = true
    root.inert = true
    el('error').textContent = ''
    try {
      render(await call(payload))
    } catch (err) {
      el('error').textContent = err.message
      if (!el('refresh')) {
        root.innerHTML = '<button id="refresh">Retry</button>'
        el('refresh').onclick = () => run()
      }
    } finally {
      busy = false
      root.inert = false
    }
  }
  function render(v) {
    const { i, card: c, user, mode, version } = v
    const own = user === i.owner,
      pending = c?.state === 'Pending',
      failed = ['Sending', 'Failed'].includes(c?.state)
    const review = pending && user === c.to && !v.external
    const warnings = v.checks.some((x) => x.status !== 'Supported')
    const contractMissing = !!v.contract && !v.contract.complete
    const needsAck = (warnings && mode[0] === 'Standard') || (contractMissing && !(mode[0] === 'Strict' && warnings))
    const canReverify =
      c?.state === 'Transferred' &&
      v.approvalStatus === 'Outdated' &&
      (user === c.to || user === i.owner) &&
      !v.external
    // After adopting observed values, check if any claim remains Missing/Unknown or if role contract is incomplete.
    const reverifyUnresolved =
      canReverify && v.checks.some((x) => ['Missing', 'Unknown'].includes(x.status))
    const reverifyContractGap =
      canReverify &&
      !!v.contract &&
      v.contract.items.some((item) => item.id !== 'claims' && item.status !== 'Supported')
    const reverifyStrictBlocked = canReverify && mode[0] === 'Strict' && reverifyUnresolved
    const reverifyNeedsAck =
      canReverify && !reverifyStrictBlocked && (reverifyUnresolved || reverifyContractGap)
    const fields = i.lines.filter((l) => l.includes(':'))
    const example = fields[0] || 'Requirement: '
    const field = c?.field || example.split(':')[0].trim()
    const expected =
      c?.expected ?? (demo && i.key === 'PAY-142' ? '3' : example.slice(example.indexOf(':') + 1).trim())
    const impactedRoles = new Set(v.impact?.affectedDownstreamRoles || [])
    const completedRoleIdx = Math.max(
      -1,
      ...v.history.map((h) => roles.indexOf(h.role)),
      c ? roles.indexOf(c.role) - 1 : -1,
    )
    const rovoPayload = buildAgentContext(v)
    root.innerHTML = `<header><strong><b>⇄</b> RelayProof</strong><button id="refresh">↻ Refresh</button></header>
  <div class="meta">${esc(i.key)} · ${esc(i.priority)} priority ${esc(i.status || '')}</div>
  <h1>${esc(i.title)}</h1>
  <div class="row">${tag(mode[0])} ${v.approvalStatus && v.approvalStatus !== 'None' ? tag(v.approvalStatus) : ''} ${v.verification ? '<span class="pill hash-pill" title="Deterministic SHA-256 context digest">SHA-256 · ' + esc(shortHash(v.verification.contextHash)) + '</span>' : ''} ${esc(mode[1])}</div>
  <div class="pipeline" aria-label="Role handoff pipeline">${roles
    .map(
      (r, idx) =>
        '<span class="stage ' +
        (impactedRoles.has(r)
          ? 'stage-impact'
          : c?.role === r
            ? 'stage-active'
            : idx <= completedRoleIdx || v.history.some((h) => h.role === r)
              ? 'stage-done'
              : '') +
        '">' +
        esc(r) +
        '</span>' +
        (idx < roles.length - 1 ? '<span class="stage-sep">→</span>' : ''),
    )
    .join('')}</div>
  <details><summary>Why this review policy?</summary><ul>${v.risk.matches.map((x) => '<li>' + esc(x.reason) + ' <small>(' + esc(x.id) + ')</small></li>').join('')}</ul><small>Policy version ${esc(v.risk.version)} · ${mode[0] === 'Strict' ? 'Every claim must be supported.' : mode[0] === 'Quick' ? 'Recipient review is not required. Evidence is still checked.' : 'Recipient review and explicit acknowledgement of unresolved evidence are required.'}</small></details>
  <section class="relay" aria-label="Ownership history"></section>
  ${
    v.notifications?.length
      ? '<div class="drift-alert" role="alert"><div class="row">' +
        tag('Outdated') +
        '<strong>Context Drift Detected · ' +
        esc(v.notifications[0].title) +
        '</strong></div><p>' +
        esc(v.notifications[0].message) +
        '</p><small>Historical approvals remain immutable in the verified receipt audit trail.</small></div>'
      : ''
  }
  ${
    v.impact?.hasImpact
      ? '<div class="impact-box" role="region" aria-label="Dependency-aware impact analysis"><div class="row">' +
        tag('Outdated') +
        '<strong>Dependency-Aware Impact Analysis</strong>' +
        v.impact.changedFields.map((f) => '<span class="pill Stale">' + esc(f) + '</span>').join('') +
        '</div><p>' +
        esc(v.impact.summary) +
        '</p>' +
        (v.impact.affectedHandoffs.length
          ? '<ul class="impact-list">' +
            v.impact.affectedHandoffs
              .map(
                (h) =>
                  '<li>' +
                  tag(h.impactType === 'Direct' ? 'Conflicting' : 'Stale') +
                  ' <strong>' +
                  esc(h.role) +
                  ' · ' +
                  esc(h.recipient) +
                  '</strong> <small>(' +
                  esc(h.impactType) +
                  ' — ' +
                  esc(
                    h.driftedFields.length
                      ? h.driftedFields.join(', ') + ' drifted'
                      : 'downstream of ' + (h.upstreamRoles || []).join(', '),
                  ) +
                  ' · Action: ' +
                  esc(h.actionRequired) +
                  ')</small>' +
                  (h.receiptHash ? ' <code>' + esc(shortHash(h.receiptHash)) + '</code>' : '') +
                  '</li>',
              )
              .join('') +
            '</ul>'
          : '') +
        (v.impact.upcomingBlockedRoles.length
          ? '<small><strong>Upcoming downstream stages at risk:</strong> ' +
            esc(v.impact.upcomingBlockedRoles.join(' → ')) +
            '</small>'
          : '') +
        (v.impact.linkedDependencies.length
          ? '<div class="impact-links"><small><strong>Linked Jira dependencies:</strong> ' +
            v.impact.linkedDependencies
              .map(
                (l) =>
                  esc(l.key) +
                  ' (' +
                  esc(l.status || 'Unknown') +
                  (l.drifted ? ' · Drifted' : l.referencedByClaim ? ' · Verified claim' : '') +
                  ')',
              )
              .join(' · ') +
            '</small></div>'
          : '') +
        '</div>'
      : ''
  }
  ${
    c
      ? `<section><div class="row"><h2>${esc(c.role)} brief</h2>${tag(c.state)}${v.approvalStatus === 'Outdated' ? tag('Outdated') : v.approvalStatus === 'Re-verified' ? tag('Re-verified') : ''}</div>
  ${
    v.verification
      ? '<div class="verify-strip"><div><small>Deterministic verification</small><strong>' +
        esc(v.verification.verdict) +
        '</strong></div><div><small>Context hash</small><code>' +
        esc(shortHash(v.verification.contextHash)) +
        '</code></div><div><small>Receipt hash</small><code>' +
        esc(shortHash(v.verification.receiptHash)) +
        '</code></div><div><small>Audit chain</small><strong>' +
        (v.verification.chainValid ? 'Valid (' + v.receiptChain.count + ')' : 'Mismatch') +
        '</strong></div><div><small>Jira status</small><strong>' +
        esc(v.verification.jiraStatus) +
        '</strong></div></div>'
      : ''
  }
  <p class="brief">${esc(v.brief)}</p>
  <h2>Evidence checks <small> · ${v.checks.filter((x) => x.status === 'Supported').length} of ${v.checks.length} supported</small></h2>
  ${
    v.contract
      ? '<div class="contract-box"><div class="row"><strong>' +
        esc(v.contract.role) +
        ' evidence contract</strong>' +
        tag(
          v.contract.complete
            ? 'Supported'
            : v.contract.items.some((item) => item.status === 'Conflicting')
              ? 'Conflicting'
              : 'Missing',
        ) +
        '<small>' +
        esc(v.contract.satisfiedCount) +
        ' of ' +
        esc(v.contract.totalCount) +
        ' mandatory requirements met</small></div><ul class="contract-list">' +
        v.contract.items
          .map(
            (item) =>
              '<li>' +
              tag(item.status) +
              ' <strong>' +
              esc(item.label) +
              '</strong> <small>' +
              esc(item.detail) +
              '</small></li>',
          )
          .join('') +
        '</ul></div>'
      : ''
  }
  ${v.checks
    .map((x, n) => {
      const snap = n === 0 ? c.snapshot : c.additional[n - 1].snapshot
      const driftRow = v.drift[n]
      return (
        '<div class="evidence"><div class="row">' +
        tag(x.status) +
        ' <strong>' +
        esc(x.field) +
        '</strong>' +
        (snap.value !== x.value || snap.status !== x.status ? tag('Stale') : '') +
        (driftRow?.current?.hash ? '<code class="claim-hash">' + esc(shortHash(driftRow.current.hash)) + '</code>' : '') +
        '</div>Expected ' +
        esc(x.expected) +
        ' · Current ' +
        esc(x.value || 'Unavailable') +
        '<br><small>Source · ' +
        esc(x.locator) +
        ' · At handoff ' +
        esc(snap.value || 'Unavailable') +
        '</small><div class="why">' +
        esc(x.reason) +
        '</div></div>'
      )
    })
    .join('')}
  ${
    v.advisoryContradictions?.length
      ? '<div class="advisory-box"><div class="row"><span class="pill Advisory">Rovo Advisory · Not Verification</span><strong>Discussion contradictions detected</strong></div>' +
        v.advisoryContradictions
          .map((f) => '<p>' + esc(f.summary) + '</p>')
          .join('') +
        '<small>Comments are untrusted discussion context. Deterministic Jira & hash checks remain authoritative.</small></div>'
      : ''
  }
  <p>Recipient review · ${esc(c.review)} ${c.revision ? ' · Revision ' + esc(c.revision) : ''}</p>
  ${
    v.drift.some((x) => x.changed)
      ? '<div class="evidence comparison-box"><strong>Version comparison · Accepted baseline vs current Jira</strong><table class="diff-table"><thead><tr><th>Claim</th><th>At handoff</th><th>Current Jira</th><th>Hash</th></tr></thead><tbody>' +
        v.drift
          .map(
            (x) =>
              '<tr class="' +
              (x.changed ? 'row-changed' : '') +
              '"><td><strong>' +
              esc(x.field) +
              '</strong></td><td>' +
              esc(x.before.value || 'Unavailable') +
              ' <small>(' +
              esc(x.before.status) +
              ')</small></td><td>' +
              esc(x.current.value || 'Unavailable') +
              ' <small>(' +
              esc(x.current.status) +
              ')</small></td><td><code>' +
              esc(shortHash(x.before.hash)) +
              (x.changed ? ' → ' + esc(shortHash(x.current.hash)) : ' ✓') +
              '</code></td></tr>',
          )
          .join('') +
        '</tbody></table></div>'
      : ''
  }
  ${
    canReverify
      ? '<div class="reverify-box"><div class="row"><strong>Re-verification workflow</strong>' +
        tag('Outdated') +
        '</div><p>Update the verified baseline to match the current Jira context while preserving your original approval receipt in the audit trail.</p>' +
        (reverifyNeedsAck
          ? '<label class="ack"><input type="checkbox" id="ack-reverify">I acknowledge unresolved evidence or missing role contract items for re-verification. My acknowledgement does not verify missing claims.</label>'
          : '') +
        (reverifyStrictBlocked
          ? '<aside>Strict policy requires all claims to have valid current Jira evidence before re-verifying.</aside>'
          : '') +
        '<div class="row"><input id="reverify-note" aria-label="Re-verification note" placeholder="Re-verification note (e.g. Retested 7 retries)"><button id="reverify-btn" class="primary"' +
        (reverifyStrictBlocked || reverifyNeedsAck ? ' disabled' : '') +
        '>Re-verify against current context</button></div></div>'
      : ''
  }
  ${v.policyChanged ? '<aside>The policy rules or their matched reasons changed. Prepare a new revision.</aside>' : ''}
  ${c.reason ? '<aside>' + esc(c.reason) + '</aside>' : ''}
  ${v.stale ? '<aside>Evidence or policy changed. ' + (c.state === 'Transferred' ? 'Re-verify the accepted handoff or prepare a new revision.' : 'The owner must prepare a new revision.') + '</aside>' : ''}
  ${v.external ? '<aside>Jira ownership differs from the last card. Confirm the current owner.</aside>' : ''}
  ${failed ? '<aside>' + esc(c.failure || 'Assignment needs confirmation. Check Jira before resubmitting.') + '</aside><button id="reconcile">Reconcile with Jira</button>' : ''}
  ${review ? `${needsAck ? '<label class="ack"><input type="checkbox" id="ack-warnings">I acknowledge the ' + (warnings && contractMissing ? 'unresolved evidence and missing role contract items' : warnings ? 'unresolved evidence' : 'missing role contract items') + '. My acknowledgement does not verify those claims.</label>' : ''}<div class="row"><button id="accept" class="primary" ${v.stale || (mode[0] === 'Strict' && warnings) || needsAck ? 'disabled' : ''}>Accept & take ownership</button><input id="reason" aria-label="Return reason" placeholder="Reason for returning"><button id="back">Return to sender</button></div>` : ''}
  </section>`
      : ''
  }
  <details ${!c ? 'open' : ''}><summary>Issue description</summary><p>${esc(i.lines.join('\n') || 'No text found')}</p></details>
  ${i.comments?.length ? '<details><summary>Recent visible discussion (' + i.comments.length + ')</summary>' + i.comments.map((x) => '<p><strong>' + esc(x.author) + ' · #' + esc(x.id) + '</strong><br>' + esc(x.text) + '</p>').join('') + '</details>' : ''}
  ${i.links?.length ? '<details><summary>Linked work (' + i.links.length + ')</summary>' + i.links.map((x) => '<p>' + esc(x.key) + ' · ' + esc(x.title) + ' · ' + esc(x.status) + '</p>').join('') + '</details>' : ''}
  <details class="rovo-preview"><summary>Rovo agent context · Read-only preview</summary><div class="row"><span class="pill Advisory">Read-Only · Zero Write Access</span><small>Exact payload returned by <code>handoff-context</code></small></div><pre class="rovo-json">${esc(JSON.stringify(rovoPayload, null, 2))}</pre></details>
  ${
    own && !failed
      ? `<section><h2>${pending ? 'Revise handoff' : 'Prepare handoff'}</h2>
  <form id="form"><div class="grid"><label>Next role<select name="role" id="role">${roles.map((x) => '<option>' + x + '</option>').join('')}</select></label>
  <label>Recipient<select id="to" name="to" required><option value="">Select recipient</option></select></label></div>
  ${demo ? '' : '<div class="row"><input id="query" placeholder="Search assignable users" aria-label="Recipient name"><button type="button" id="find">Search</button></div>'}
  <div class="grid"><label>Evidence field<input name="field" maxlength="80" required value="${esc(field)}"></label>
  <label>Expected value<input required name="expected" maxlength="160" value="${esc(expected)}"></label></div>
  <small>Use a description field, Issue status, Issue priority or Linked KEY-123 status.</small>
  <label>Additional claims (optional)<textarea name="additional" rows="2" placeholder="Timeout: 30 seconds">${esc((c?.additional || []).map((x) => x.field + ': ' + x.expected).join('\n'))}</textarea></label>
  <label>What changed<textarea name="notes" maxlength="1500" required rows="3">${esc(c?.notes || (demo ? i.title : ''))}</textarea></label>
  <div class="grid"><label>Edge cases to test<textarea name="edgeCases" maxlength="400" rows="2">${esc(c?.handoff?.edgeCases || (demo && i.key === 'PAY-142' ? 'Check the final retry and idempotency.' : ''))}</textarea></label><label>Decisions locked<textarea name="decisions" maxlength="400" rows="2">${esc(c?.handoff?.decisions || '')}</textarea></label></div>
  <label>Open blockers<textarea name="blockers" maxlength="400" rows="2">${esc(c?.handoff?.blockers || '')}</textarea></label>
  <div class="preview"><strong>Evidence & role contract preview</strong><div id="preview" aria-live="polite"></div><div id="contract-preview" class="contract-preview"></div><small>Based on the last issue read. Submission checks Jira again.</small></div>
  <button class="primary">${mode[0] === 'Quick' ? 'Transfer immediately' : 'Send for review'} →</button></form></section>`
      : !c
        ? '<aside>The current Jira assignee can prepare a handoff.</aside>'
        : ''
  }
  ${demo && pending && !review ? '<aside>Switch “Act as” to ' + esc(c.recipient) + ' to review this handoff.</aside>' : ''}
  <h2>Transfer history · ${v.history.length}</h2>
  <div id="chain-result" class="chain-result" aria-live="polite"></div>
  ${
    v.history
      .map(
        (h) =>
          `<details><summary>${esc(h.sender)} → ${esc(h.recipient)} · ${esc(h.role)}${h.review === 'Re-verified' ? ' · Re-verified' : ''}</summary><p>${esc(new Date(h.confirmed).toLocaleString())} · ${esc(h.mode)} · ${esc(h.review)}${h.contract ? ' · Contract ' + esc(h.contract.satisfiedCount) + '/' + esc(h.contract.totalCount) : ''}</p><small>${esc(demo ? h.confirmation?.replace('Jira', 'Sample') : h.confirmation)} · Revision ${esc(h.revision || '—')} · Receipt ${esc(h.id)}</small>${h.receiptHash ? '<div class="receipt-hashes"><small>Receipt SHA-256: <code>' + esc(shortHash(h.receiptHash)) + '</code>' + (h.prevReceiptHash ? ' · Prev: <code>' + esc(shortHash(h.prevReceiptHash)) + '</code>' : ' · Genesis') + (h.contextHash ? ' · Context: <code>' + esc(shortHash(h.contextHash)) + '</code>' : '') + '</small></div>' : ''}${h.policyChangedAtConfirmation ? '<aside>Review policy changed during assignment.</aside>' : ''}${[h, ...(h.additional || [])].map((x) => '<div class="evidence">' + tag(x.snapshot.status) + ' ' + esc(x.field) + ' = ' + esc(x.expected) + ' | Observed ' + esc(x.snapshot.value || 'Unavailable') + (x.snapshot.hash ? ' <code>' + esc(shortHash(x.snapshot.hash)) + '</code>' : '') + '</div>').join('')}${h.driftAtConfirmation ? '<aside>Evidence changed during assignment. Review the current claims.</aside>' : ''}${h.verificationHistory?.length ? '<div class="verify-log"><small><strong>Verification history:</strong> ' + h.verificationHistory.map((vh) => esc(vh.type) + ' by ' + esc(vh.actorName || vh.actor) + ' (' + esc(vh.verdict) + ')').join(' · ') + '</small></div>' : ''}<p>${esc(h.notes)}${[
            'edgeCases',
            'decisions',
            'blockers',
          ]
            .filter((k) => h.handoff?.[k])
            .map(
              (k) =>
                '\n' +
                { edgeCases: 'Edge cases', decisions: 'Decisions', blockers: 'Blockers' }[k] +
                ': ' +
                esc(h.handoff[k]),
            )
            .join('')}${h.reverificationNote ? '\nRe-verification: ' + esc(h.reverificationNote) : ''}</p></details>`,
      )
      .join('') || '<small>Confirmed transfers will appear here.</small>'
  }
  <details><summary>Recent activity · ${v.events.length}</summary>${v.events.map((x) => '<p><strong>' + esc(x.type) + '</strong> · ' + esc(x.actor) + '<br><small>' + esc(x.at) + ' · ' + esc(x.state) + '</small>' + (x.reason ? '<br>' + esc(x.reason) : '') + '</p>').join('') || '<p>No activity recorded yet.</p>'}</details>
  ${v.revisions.length ? '<details><summary>Previous preparations · ' + v.revisions.length + '</summary>' + v.revisions.map((x) => '<p><strong>' + esc(x.sender) + ' → ' + esc(x.recipient) + '</strong> · ' + esc(x.state) + '<br>' + esc(x.notes) + '<br>' + esc([x, ...(x.additional || [])].map((q) => q.field + ' = ' + q.expected).join(' | ')) + (x.reason ? '<br>Return reason: ' + esc(x.reason) : '') + '</p>').join('') + '</details>' : ''}
  ${Object.values(v.pruned).some(Boolean) ? '<small>Older records removed by retention limits: ' + esc(JSON.stringify(v.pruned)) + '. This is a recent activity log, not a permanent audit archive.</small>' : ''}`

    // Populate shared ownership timeline (escaped, external-owner safe, deduplicated on in-place re-verify)
    const relay = root.querySelector('.relay')
    const steps = []
    for (const h of [...v.history].reverse()) {
      if (h.review === 'Re-verified' || h.supersedesReceiptId) {
        if (steps.length && steps.at(-1).id === h.to) steps[steps.length - 1].role = h.role
        continue
      }
      if (!steps.length || steps.at(-1).id !== h.from)
        steps.push({
          id: h.from,
          name: h.sender,
          role: demo && !steps.length && h.from === 'asha' ? 'Developer' : 'Contributor',
        })
      if (steps.at(-1).id !== h.to) steps.push({ id: h.to, name: h.recipient, role: h.role })
      else steps[steps.length - 1].role = h.role
    }
    if (!steps.length || steps.at(-1).id !== i.owner)
      steps.push({
        id: i.owner,
        name: i.name || 'Unassigned',
        role: demo && i.owner === 'asha' ? 'Developer' : 'Jira',
      })
    const current = steps.length - 1
    steps[current].name = i.name || 'Unassigned'
    if (pending && !v.external) steps.push({ id: c.to, name: c.recipient, role: c.role })
    steps.forEach(({ name, role }, n) => {
      const part = document.createElement('div')
      part.className = n === current ? 'active' : n > current ? 'future' : 'past'
      const initials = (name || '?')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join('')
      part.innerHTML =
        '<i aria-hidden="true">' +
        esc(initials) +
        '</i><div><small>' +
        esc(role) +
        ' · ' +
        (n === current ? 'Owner' : n > current ? 'Proposed' : 'Done') +
        '</small><h3>' +
        esc(name) +
        '</h3></div>'
      if (n) relay.append('→')
      relay.append(part)
    })

    // Shared Audit Chain Verification & Cryptographic Receipt Export buttons
    const historyTitle = [...root.querySelectorAll('h2')].find((x) =>
      x.textContent.startsWith('Transfer history'),
    )
    if (v.history.length && historyTitle) {
      const verifyBtn = document.createElement('button')
      verifyBtn.id = 'verify-chain-btn'
      verifyBtn.textContent = 'Verify audit chain ✓'
      verifyBtn.onclick = () => {
        const res = verifyReceiptChain(v.history, i, v.pruned?.history || 0)
        const box = el('chain-result')
        if (!box) return
        box.className = 'chain-result ' + (res.valid ? 'chain-ok' : 'chain-fail')
        box.innerHTML =
          (res.valid
            ? tag('Valid') +
              ' <strong>SHA-256 audit chain verified</strong> · ' +
              esc(res.count) +
              ' receipt(s) intact' +
              (res.truncated ? ' (' + esc(res.prunedCount) + ' older pruned by retention)' : ' from genesis') +
              '. Latest hash: <code>' +
              esc(shortHash(res.entries[0]?.receiptHash)) +
              '</code>'
            : tag('Outdated') +
              ' <strong>Audit chain integrity mismatch detected</strong> · One or more receipt hashes failed verification.')
      }
      const download = document.createElement('button')
      download.id = 'export-receipts-btn'
      download.textContent = 'Export receipts ↓'
      download.onclick = () => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                {
                  sample: demo,
                  platform: 'RelayProof',
                  issue: i.key,
                  verification: v.verification,
                  receiptChain: v.receiptChain,
                  impact: v.impact,
                  receipts: v.history,
                },
                null,
                2,
              ),
            ],
            {
              type: 'application/json',
            },
          ),
        )
        a.download = i.key + '-receipts.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
      historyTitle.append(verifyBtn, download)
    }

    decorate(v, root, run)
    el('refresh').onclick = () => run()
    for (const action of ['accept', 'reconcile'])
      if (el(action))
        el(action).onclick = () =>
          run({
            action,
            version,
            enforceContract: action === 'accept',
            acknowledgeWarnings: el('ack-warnings')?.checked === true,
            acknowledgeContract: el('ack-warnings')?.checked === true,
          })
    if (el('ack-reverify'))
      el('ack-reverify').onchange = () => {
        el('reverify-btn').disabled = reverifyStrictBlocked || !el('ack-reverify').checked
      }
    if (el('reverify-btn'))
      el('reverify-btn').onclick = () =>
        run({
          action: 'reverify',
          version,
          adoptObserved: true,
          note: el('reverify-note')?.value || '',
          acknowledgeWarnings: reverifyNeedsAck ? el('ack-reverify')?.checked === true : false,
          acknowledgeContract: reverifyNeedsAck ? el('ack-reverify')?.checked === true : false,
        })
    if (el('ack-warnings'))
      el('ack-warnings').onchange = () => {
        el('accept').disabled = v.stale || (mode[0] === 'Strict' && warnings) || !el('ack-warnings').checked
      }
    if (el('back'))
      el('back').onclick = () => {
        const reason = el('reason').value
        run({ action: 'return', reason, version })
      }
    if (!el('form')) return
    el('role').value = c && c.state !== 'Transferred' ? c.role : 'QA'
    const form = el('form')
    function preview() {
      const draft = Object.fromEntries(new FormData(form))
      try {
        const rows = previewClaims(i, draft)
        el('preview').innerHTML = rows
          .map(
            (x) =>
              '<div class="row">' +
              tag(x.status) +
              ' <strong>' +
              esc(x.field) +
              '</strong> <span>Expected ' +
              esc(x.expected) +
              ' · Observed ' +
              esc(x.value || 'Unavailable') +
              '</span></div>',
          )
          .join('')
      } catch (err) {
        el('preview').textContent = err.message
      }
      if (el('contract-preview')) {
        const ct = previewContract(i, draft)
        el('contract-preview').innerHTML =
          '<div class="row"><small><strong>' +
          esc(ct.role) +
          ' contract:</strong> ' +
          esc(ct.satisfiedCount) +
          '/' +
          esc(ct.totalCount) +
          ' met</small>' +
          ct.items.map((item) => tag(item.status) + '<small>' + esc(item.label) + '</small>').join(' ') +
          '</div>'
      }
    }
    form.addEventListener('input', preview)
    form.addEventListener('change', preview)
    preview()
    const select = el('to')
    async function find() {
      try {
        const list = await call({ action: 'search', query: el('query')?.value || '' })
        select.length = 1
        list.forEach(([id, name]) => select.add(new Option(name, id)))
        if (list.length && demo) {
          select.selectedIndex = 1
          if (list.some(([id]) => id === c?.to)) select.value = c.to
        } else if (!list.length) el('error').textContent = 'No assignable users found.'
      } catch (err) {
        el('error').textContent = err.message
      }
    }
    if (demo) find()
    else el('find').onclick = find
    el('form').onsubmit = (event) => {
      event.preventDefault()
      run({ action: 'send', version, ...Object.fromEntries(new FormData(event.target)) })
    }
  }
  run()
  return () => run()
}
