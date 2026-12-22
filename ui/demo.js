import { execute } from '../src/core.js'
import { mount } from './panel.js'
const people = { asha: 'Asha Rao', maya: 'Maya Shah', ravi: 'Ravi Jain' }
const seed = [
  {
    key: 'PAY-142',
    title: 'Retry failed payments',
    priority: 'Highest',
    labels: [],
    lines: ['Retry limit: 5', 'Timeout: 30 seconds'],
    owner: 'asha',
    comments: [
      {
        id: 'c1',
        author: 'Asha Rao',
        text: 'Implemented the original three-retry requirement. Idempotency key retained across attempts.',
      },
      {
        id: 'c2',
        author: 'Ravi Jain',
        text: 'Review complete. Consider the last retry and network timeout.',
      },
      {
        id: 'c3',
        author: 'Maya Shah',
        text: 'Product changed the limit to five. Need tests for duplicates and final attempt.',
      },
    ],
    links: [{ key: 'PAY-137', title: 'Payment idempotency', status: 'Done' }],
  },
  {
    key: 'WEB-28',
    title: 'Restore checkout session',
    priority: 'Medium',
    labels: [],
    lines: ['Session duration: 15 minutes'],
    owner: 'asha',
  },
  {
    key: 'DOC-7',
    title: 'Publish release notes',
    priority: 'Lowest',
    labels: ['routine'],
    lines: ['Version: 2.1'],
    owner: 'asha',
  },
]
const key = 'integrix-judges-v3'
const get = (id) => document.getElementById(id)
let data,
  idx = 0,
  actor = 'ravi',
  saved = true
try {
  data = JSON.parse(localStorage.getItem(key))
} catch {}
data ??= structuredClone(seed)
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    saved = false
  }
}
function adapter(d) {
  return {
    read: async () => {
      const { state, ...i } = d
      return { ...i, name: people[i.owner] }
    },
    load: () => d.state,
    save: (s) => {
      d.state = s
    },
    target: (id) => people[id],
    assign: (id) => {
      d.owner = id
    },
  }
}
async function startPayment() {
  const d = (data[0] = structuredClone(seed[0])),
    io = adapter(d)
  d.status = 'In review'
  const send = (user, version, to, role, expected, notes) =>
    execute(io, user, {
      action: 'send',
      version,
      to,
      role,
      field: 'Retry limit',
      expected,
      additional: 'Timeout: 30 seconds',
      notes,
      edgeCases: 'Simulate a timeout on the final attempt. Confirm only one charge is created.',
      decisions: 'Reuse the idempotency key across attempts.',
    })
  let v = await send('asha', 0, 'ravi', 'Reviewer', '5', 'Added retry handling for failed payments.')
  v = await execute(io, 'ravi', { action: 'accept', version: v.version })
  await send(
    'ravi',
    v.version,
    'maya',
    'QA',
    '3',
    'Reviewed payment retries and duplicate-charge protection. Check the implementation against the revised requirement.',
  )
  persist()
}
async function demoCall(p) {
  const d = data[idx]
  if (p.action === 'search') return Object.entries(people).filter(([id]) => id !== actor)
  const v = await execute(adapter(d), actor, p)
  if (p.action !== 'load') persist()
  return v
}
function switchTo(id) {
  actor = id
  get('actor').value = id
  reload()
}
function decorate(v, root, run) {
  const c = v.card,
    d = data[idx],
    pending = c?.state === 'Pending',
    done = c?.state === 'Transferred'
  const own = actor === d.owner,
    warning = v.checks.find((x) => x.status !== 'Supported')
  const form = get('form')
  const section = form?.closest('section')
  if (section && (pending || done)) {
    const fold = document.createElement('details')
    fold.innerHTML = '<summary>' + (pending ? 'Edit proposed handoff' : 'Prepare next handoff') + '</summary>'
    section.before(fold)
    fold.append(section)
  }
  const relay = root.querySelector('.relay')
  const chain = v.history.slice().reverse()
  const steps = chain.length
    ? [[chain[0].from, 'Developer'], ...chain.map((h) => [h.to, h.role])]
    : [[d.owner, 'Developer']]
  if (pending) steps.push([c.to, c.role])
  relay.replaceChildren()
  steps.forEach(([id, role], n) => {
    const current = n === steps.length - 1 - Number(pending),
      future = pending && n === steps.length - 1
    const part = document.createElement('div')
    part.className = current ? 'active' : future ? 'future' : 'past'
    const name = people[id]
    part.innerHTML =
      '<i>' +
      name
        .split(' ')
        .map((x) => x[0])
        .join('') +
      '</i><div><small></small><h3>' +
      name +
      '</h3></div>'
    part.querySelector('small').textContent =
      role + ' · ' + (current ? 'Owner' : future ? 'Proposed' : 'Done')
    if (n) relay.append('→')
    relay.append(part)
  })
  root.querySelector('.trail')?.remove()
  const guide = document.createElement('div')
  guide.className = 'guide'
  relay.after(guide)
  const help = (title, desc, label, fn) => {
    guide.innerHTML = '<div><strong></strong><div></div></div>'
    guide.querySelector('strong').textContent = title
    guide.querySelector('div div').textContent = desc
    if (label) {
      const button = document.createElement('button')
      button.className = 'primary'
      button.textContent = label
      button.onclick = fn
      guide.append(button)
    }
  }
  const edit = () => {
    section.parentElement.open = true
    form.elements.expected.focus()
    form.elements.expected.select()
    section.scrollIntoView({ block: 'center' })
  }
  if (pending && actor !== c.to) {
    help(
      warning ? 'Check the mismatch' : 'Ready for review',
      warning
        ? warning.field + ' needs attention. Review the evidence as ' + c.recipient + '.'
        : 'The recipient can now review this revision.',
      'Review as ' + c.recipient.split(' ')[0] + ' →',
      () => switchTo(c.to),
    )
  } else if (pending) {
    if (v.stale || (warning && v.mode[0] === 'Strict')) {
      help(
        'Acceptance blocked',
        'Return this revision with a reason so the owner can correct it.',
        'Return with reason ↓',
        () => {
          get('reason').value = v.stale
            ? 'Please re-check the changed evidence.'
            : 'Please correct ' + warning.field + ' against the current source.'
          get('reason').focus()
        },
      )
    } else
      help('Review the brief', 'Accept to take ownership or return with a reason.', 'Review decision ↓', () =>
        get('back').scrollIntoView({ block: 'center' }),
      )
  } else if (c?.state === 'Returned') {
    if (own)
      help(
        'Revision requested',
        warning?.value
          ? 'Compare the expected value with ' + warning.value + ' and resend.'
          : 'Check the return reason and resend.',
        'Edit handoff ↓',
        edit,
      )
    else
      help('Returned to ' + c.sender, c.reason, 'Switch to ' + c.sender.split(' ')[0] + ' →', () =>
        switchTo(c.from),
      )
  } else if (done && v.stale) {
    help(
      'Evidence changed',
      v.drift.filter((x) => x.changed).length +
        ' of ' +
        v.checks.length +
        ' claims changed. Ownership stays with ' +
        dName() +
        '.',
      'View receipt ↓',
      receipt,
    )
  } else if (done) {
    help(
      'Transfer confirmed',
      dName() + ' owns this issue. Change the requirement to test drift.',
      idx === 0 ? 'Set retry limit to 7 →' : 'Edit requirement',
      () => {
        if (idx === 0) {
          d.lines[0] = 'Retry limit: 7'
          persist()
          reload()
        } else get('edit').click()
      },
    )
  } else if (own) help('Prepare a handoff', 'Review the proposed fields below and choose the next role.')
  else
    help('Waiting for the owner', 'Only the current owner can prepare this handoff.', 'Switch to owner', () =>
      switchTo(d.owner),
    )
  function dName() {
    return people[d.owner]
  }
  function receipt() {
    const r = root.querySelector('h2 + details')
    if (r) {
      r.open = true
      r.scrollIntoView({ block: 'center' })
    }
  }
  const historyTitle = [...root.querySelectorAll('h2')].find((x) =>
    x.textContent.startsWith('Transfer history'),
  )
  if (chain.length) {
    const download = document.createElement('button')
    download.textContent = 'Export receipts ↓'
    download.onclick = () => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                sample: true,
                platform: 'RelayProof',
                issue: d.key,
                verification: v.verification,
                receiptChain: v.receiptChain,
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
      a.download = d.key + '-receipts.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }
    historyTitle.append(download)
  }
  const card = relay.parentElement.querySelector('section:not(.relay)')
  if (c && card) {
    const brief = card.querySelector('p')
    brief.className = 'brief'
    brief.insertAdjacentHTML(
      'afterend',
      '<h2>Evidence checks <small> · ' +
        v.checks.filter((x) => x.status === 'Supported').length +
        ' of ' +
        v.checks.length +
        ' supported</small></h2>',
    )
  }
  const left = document.createElement('div'),
    right = document.createElement('div')
  left.className = 'workspace'
  right.className = 'context'
  const head = root.querySelector('header')
  head.querySelector('strong').insertAdjacentHTML('beforeend', '<small> / Continuously verifiable handoffs</small>')
  const policy = root.querySelector('details')
  const heading = root.querySelector('h1')
  heading.after(root.querySelector('.row'))
  for (const item of [...root.children]) {
    if ([head, heading, relay, guide].includes(item) || item.matches('.meta,.row,.pipeline,.drift-alert')) continue
    if (
      item === policy ||
      (item.matches('details') && /^(Issue description|Recent visible|Linked work)/.test(item.textContent))
    )
      right.append(item)
    else left.append(item)
  }
  right.insertAdjacentHTML('afterbegin', '<h2>Issue context</h2>')
  right.querySelectorAll('details')[1].open = true
  if (d.comments) right.querySelectorAll('details')[2].open = true
  const columns = document.createElement('div')
  columns.className = 'columns'
  columns.append(left, right)
  root.append(columns)
  window.scrollTo(0, 0)
}
let reload
async function init() {
  if (!data[0].state) await startPayment()
  actor = data[0].owner
  document.body.classList.add('demo')
  get('controls').innerHTML =
    '<strong>Sample Jira workspace</strong><label>Issue<select id="issue"></select></label><label>Act as<select id="actor"></select></label><button id="edit">Edit requirement</button><button id="reset">↻ Reset issue</button>'
  for (const [id, name] of Object.entries(people)) get('actor').add(new Option(name, id))
  seed.forEach((d, n) => get('issue').add(new Option(d.key, n)))
  get('actor').value = actor
  get('actor').onchange = () => switchTo(get('actor').value)
  get('issue').onchange = () => {
    idx = Number(get('issue').value)
    switchTo(data[idx].owner)
  }
  get('edit').onclick = () => {
    const d = data[idx],
      v = prompt('Description line • Field: value', d.lines[0])
    if (v !== null) {
      d.lines[0] = v.slice(0, 300)
      persist()
      reload()
    }
  }
  get('reset').onclick = async () => {
    if (!confirm('Reset this sample and its history?')) return
    if (idx === 0) await startPayment()
    else data[idx] = structuredClone(seed[idx])
    persist()
    switchTo(data[idx].owner)
  }
  reload = mount(demoCall, true, decorate)
  document
    .querySelector('main')
    .insertAdjacentHTML(
      'beforeend',
      '<footer>Simulated identities and assignment · ' +
        (saved ? 'Stored in this browser' : 'Temporary session') +
        ' · No live Jira connection</footer>',
    )
}
init().catch((e) => (get('error').textContent = e.message))
