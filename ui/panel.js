import { roles, previewClaims } from '../src/core.js'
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
    const fields = i.lines.filter((l) => l.includes(':'))
    const example = fields[0] || 'Requirement: '
    const field = c?.field || example.split(':')[0].trim()
    const expected =
      c?.expected ?? (demo && i.key === 'PAY-142' ? '3' : example.slice(example.indexOf(':') + 1).trim())
    root.innerHTML = `<header><strong><b>⇄</b> Integrix</strong><button id="refresh">↻ Refresh</button></header>
  <div class="meta">${esc(i.key)} · ${esc(i.priority)} priority ${esc(i.status || '')}</div>
  <h1>${esc(i.title)}</h1>
  <div class="row">${tag(mode[0])} ${esc(mode[1])}</div>
  <details><summary>Why this review policy?</summary><ul>${v.risk.matches.map((x) => '<li>' + esc(x.reason) + ' <small>(' + esc(x.id) + ')</small></li>').join('')}</ul><small>Policy version ${esc(v.risk.version)} · ${mode[0] === 'Strict' ? 'Every claim must be supported.' : mode[0] === 'Quick' ? 'Recipient review is not required. Evidence is still checked.' : 'Recipient review and explicit acknowledgement of unresolved evidence are required.'}</small></details>
  <section class="relay"><div><small>Current owner</small><h3>${esc(i.name)}</h3></div><span>→</span><div><small>${pending ? 'Incoming · ' + esc(c.role) : 'Handoff'}</small><h3>${pending ? esc(c.recipient) : esc(c?.state || 'Ready to prepare')}</h3></div></section>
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
      ? `<section><div class="row"><h2>${esc(c.role)} brief</h2>${tag(c.state)}</div>
  <p>${esc(v.brief)}</p>${v.checks
    .map((x, n) => {
      const snap = n === 0 ? c.snapshot : c.additional[n - 1].snapshot
      return (
        '<div class="evidence"><div class="row">' +
        tag(x.status) +
        ' <strong>' +
        esc(x.field) +
        '</strong>' +
        (snap.value !== x.value || snap.status !== x.status ? tag('Stale') : '') +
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
  <p>Recipient review · ${esc(c.review)} ${c.revision ? ' · Revision ' + esc(c.revision) : ''}</p>
  ${
    v.drift.some((x) => x.changed)
      ? '<div class="evidence"><strong>Claim changes since preparation</strong>' +
        v.drift
          .filter((x) => x.changed)
          .map(
            (x) =>
              '<p>' +
              esc(x.field) +
              ': ' +
              esc(x.reason) +
              '<br>' +
              esc(x.before.value || 'Unavailable') +
              ' (' +
              esc(x.before.status) +
              ') → ' +
              esc(x.current.value || 'Unavailable') +
              ' (' +
              esc(x.current.status) +
              ')</p>',
          )
          .join('') +
        '</div>'
      : ''
  }
  ${v.policyChanged ? '<aside>The policy rules or their matched reasons changed. Prepare a new revision.</aside>' : ''}
  ${c.reason ? '<aside>' + esc(c.reason) + '</aside>' : ''}
  ${v.stale ? '<aside>Evidence or policy changed. The owner must prepare a new revision.</aside>' : ''}
  ${v.external ? '<aside>Jira ownership differs from the last card. Confirm the current owner.</aside>' : ''}
  ${failed ? '<aside>' + esc(c.failure || 'Assignment needs confirmation. Check Jira before resubmitting.') + '</aside><button id="reconcile">Reconcile with Jira</button>' : ''}
  ${review ? `${warnings && mode[0] === 'Standard' ? '<label class="ack"><input type="checkbox" id="ack-warnings">I understand that some evidence is unresolved. My acknowledgement does not verify those claims.</label>' : ''}<div class="row"><button id="accept" class="primary" ${v.stale || (mode[0] === 'Strict' && warnings) || (mode[0] === 'Standard' && warnings) ? 'disabled' : ''}>Accept & take ownership</button><input id="reason" aria-label="Return reason" placeholder="Reason for returning"><button id="back">Return to sender</button></div>` : ''}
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
  <div class="preview"><strong>Evidence preview</strong><div id="preview" aria-live="polite"></div><small>Based on the last issue read. Submission checks Jira again.</small></div>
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
          `<details><summary>${esc(h.sender)} → ${esc(h.recipient)} · ${esc(h.role)}</summary><p>${esc(new Date(h.confirmed).toLocaleString())} · ${esc(h.mode)} · ${esc(h.review)}</p><small>${esc(h.confirmation)} · Revision ${esc(h.revision || '—')} · ${esc(h.operationId || h.id)}</small>${h.policyChangedAtConfirmation ? '<aside>Review policy changed during assignment.</aside>' : ''}${[h, ...(h.additional || [])].map((x) => '<div class="evidence">' + tag(x.snapshot.status) + ' ' + esc(x.field) + ' = ' + esc(x.expected) + ' | Observed ' + esc(x.snapshot.value || 'Unavailable') + '</div>').join('')}${h.driftAtConfirmation ? '<aside>Evidence changed during assignment. Review the current claims.</aside>' : ''}<p>${esc(h.notes)}${[
            'edgeCases',
            'decisions',
            'blockers',
          ]
            .filter((k) => h.handoff?.[k])
            .map((k) => '\n' + esc(k) + ': ' + esc(h.handoff[k]))
            .join('')}</p></details>`,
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
          run({ action, version, acknowledgeWarnings: el('ack-warnings')?.checked === true })
    if (el('ack-warnings'))
      el('ack-warnings').onchange = () => {
        el('accept').disabled = v.stale || !el('ack-warnings').checked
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
      try {
        const rows = previewClaims(i, Object.fromEntries(new FormData(form)))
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
    }
    form.addEventListener('input', preview)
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
