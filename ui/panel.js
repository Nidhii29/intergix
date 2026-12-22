import { roles, previewClaims, previewContract } from '../src/core.js'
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
    const { i, card: c, user, mode, e, version } = v
    const own = user === i.owner,
      pending = c?.state === 'Pending',
      failed = ['Sending', 'Failed'].includes(c?.state)
    const review = pending && user === c.to && !v.external
    const warnings = v.checks.some((x) => x.status !== 'Supported')
    const contractMissing = !!v.contract && !v.contract.complete
    const needsAck = (warnings && mode[0] === 'Standard') || (contractMissing && !(mode[0] === 'Strict' && warnings))
    const canReverify = c?.state === 'Transferred' && v.approvalStatus === 'Outdated' && (user === c.to || user === i.owner) && !v.external
    const fields = i.lines.filter((l) => l.includes(':'))
    const example = fields[0] || 'Requirement: '
    const field = c?.field || example.split(':')[0].trim()
    const expected =
      c?.expected ?? (demo && i.key === 'PAY-142' ? '3' : example.slice(example.indexOf(':') + 1).trim())
    root.innerHTML = `<header><strong><b>⇄</b> RelayProof</strong><button id="refresh">↻ Refresh</button></header>
  <div class="meta">${esc(i.key)} · ${esc(i.priority)} priority ${esc(i.status || '')}</div>
  <h1>${esc(i.title)}</h1>
  <div class="row">${tag(mode[0])} ${v.approvalStatus && v.approvalStatus !== 'None' ? tag(v.approvalStatus) : ''} ${v.verification ? '<span class="pill hash-pill" title="Deterministic SHA-256 context digest">SHA-256 · ' + esc(shortHash(v.verification.contextHash)) + '</span>' : ''} ${esc(mode[1])}</div>
  <div class="pipeline" aria-label="Role handoff pipeline">${roles
    .map(
      (r, idx) =>
        '<span class="stage ' +
        (c?.role === r ? 'stage-active' : v.history.some((h) => h.role === r) ? 'stage-done' : '') +
        '">' +
        esc(r) +
        '</span>' +
        (idx < roles.length - 1 ? '<span class="stage-sep">→</span>' : ''),
    )
    .join('')}</div>
  <details><summary>Why this review policy?</summary><ul>${v.risk.matches.map((x) => '<li>' + esc(x.reason) + ' <small>(' + esc(x.id) + ')</small></li>').join('')}</ul><small>Policy version ${esc(v.risk.version)} · ${mode[0] === 'Strict' ? 'Every claim must be supported.' : mode[0] === 'Quick' ? 'Recipient review is not required. Evidence is still checked.' : 'Recipient review and explicit acknowledgement of unresolved evidence are required.'}</small></details>
  <section class="relay"><div><small>Current owner</small><h3>${esc(i.name)}</h3></div><span>→</span><div><small>${pending ? 'Incoming · ' + esc(c.role) : 'Handoff'}</small><h3>${pending ? esc(c.recipient) : esc(c?.state || 'Ready to prepare')}</h3></div></section>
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
    v.history.length
      ? '<div class="row trail">' +
        v.history
          .slice()
          .reverse()
          .map(
            (h) =>
              '<span class="pill Supported">' +
              esc(h.sender) +
              ' → ' +
              esc(h.recipient) +
              ' (' +
              esc(h.role) +
              ')</span>',
          )
          .join('') +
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
  <p>${esc(v.brief)}</p>
  ${
    v.contract
      ? '<div class="contract-box"><div class="row"><strong>' +
        esc(v.contract.role) +
        ' evidence contract</strong>' +
        tag(v.contract.complete ? 'Supported' : 'Missing') +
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
        '</div><p>Update the verified baseline to match the current Jira context while preserving your original approval receipt in the audit trail.</p><div class="row"><input id="reverify-note" aria-label="Re-verification note" placeholder="Re-verification note (e.g. Retested 7 retries & idempotency)"><button id="reverify-btn" class="primary">Re-verify against current context</button></div></div>'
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
  ${demo && pending ? '<aside>Switch “Act as” to ' + esc(c.recipient) + ' to review this handoff.</aside>' : ''}
  <h2>Transfer history · ${v.history.length}</h2>
  ${
    v.history
      .map(
        (h) =>
          `<details><summary>${esc(h.sender)} → ${esc(h.recipient)} · ${esc(h.role)}${h.review === 'Re-verified' ? ' · Re-verified' : ''}</summary><p>${esc(new Date(h.confirmed).toLocaleString())} · ${esc(h.mode)} · ${esc(h.review)}${h.contract ? ' · Contract ' + esc(h.contract.satisfiedCount) + '/' + esc(h.contract.totalCount) : ''}</p><small>${esc(h.confirmation)} · Revision ${esc(h.revision || '—')} · ${esc(h.operationId || h.id)}</small>${h.receiptHash ? '<div class="receipt-hashes"><small>Receipt SHA-256: <code>' + esc(shortHash(h.receiptHash)) + '</code>' + (h.prevReceiptHash ? ' · Prev: <code>' + esc(shortHash(h.prevReceiptHash)) + '</code>' : ' · Genesis') + (h.contextHash ? ' · Context: <code>' + esc(shortHash(h.contextHash)) + '</code>' : '') + '</small></div>' : ''}${h.policyChangedAtConfirmation ? '<aside>Review policy changed during assignment.</aside>' : ''}${[h, ...(h.additional || [])].map((x) => '<div class="evidence">' + tag(x.snapshot.status) + ' ' + esc(x.field) + ' = ' + esc(x.expected) + ' | Observed ' + esc(x.snapshot.value || 'Unavailable') + (x.snapshot.hash ? ' <code>' + esc(shortHash(x.snapshot.hash)) + '</code>' : '') + '</div>').join('')}${h.driftAtConfirmation ? '<aside>Evidence changed during assignment. Review the current claims.</aside>' : ''}${h.verificationHistory?.length ? '<div class="verify-log"><small><strong>Verification history:</strong> ' + h.verificationHistory.map((vh) => esc(vh.type) + ' by ' + esc(vh.actor) + ' (' + esc(vh.verdict) + ')').join(' · ') + '</small></div>' : ''}<p>${esc(h.notes)}${[
            'edgeCases',
            'decisions',
            'blockers',
          ]
            .filter((k) => h.handoff?.[k])
            .map((k) => '\n' + esc(k) + ': ' + esc(h.handoff[k]))
            .join('')}${h.reverificationNote ? '\nRe-verification: ' + esc(h.reverificationNote) : ''}</p></details>`,
      )
      .join('') || '<small>Confirmed transfers will appear here.</small>'
  }
  <details><summary>Recent activity · ${v.events.length}</summary>${v.events.map((x) => '<p><strong>' + esc(x.type) + '</strong> · ' + esc(x.actor) + '<br><small>' + esc(x.at) + ' · ' + esc(x.state) + '</small>' + (x.reason ? '<br>' + esc(x.reason) : '') + '</p>').join('') || '<p>No activity recorded yet.</p>'}</details>
  ${v.revisions.length ? '<details><summary>Previous preparations · ' + v.revisions.length + '</summary>' + v.revisions.map((x) => '<p><strong>' + esc(x.sender) + ' → ' + esc(x.recipient) + '</strong> · ' + esc(x.state) + '<br>' + esc(x.notes) + '<br>' + esc([x, ...(x.additional || [])].map((q) => q.field + ' = ' + q.expected).join(' | ')) + (x.reason ? '<br>Return reason: ' + esc(x.reason) : '') + '</p>').join('') + '</details>' : ''}
  ${Object.values(v.pruned).some(Boolean) ? '<small>Older records removed by retention limits: ' + esc(JSON.stringify(v.pruned)) + '. This is a recent activity log, not a permanent audit archive.</small>' : ''}`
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
    if (el('reverify-btn'))
      el('reverify-btn').onclick = () =>
        run({
          action: 'reverify',
          version,
          adoptObserved: true,
          note: el('reverify-note')?.value || '',
          acknowledgeWarnings: true,
          acknowledgeContract: true,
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
