import Resolver from '@forge/resolver'
import api, { route } from '@forge/api'
import { kvs } from '@forge/kvs'
import { execute } from './core.js'
import { issueView } from './jira-client.js'
async function jira(url, options) {
  const r = await api.asUser().requestJira(url, options)
  if (!r.ok) throw Error('Jira request failed (' + r.status + '). Check permissions.')
  if (r.status !== 204) return r.json()
}
function adapter(id) {
  const key = 'relay:' + id
  return {
    async read() {
      return issueView(
        await jira(
          route`/rest/api/3/issue/${id}?fields=summary,status,description,assignee,priority,labels,comment,issuelinks`,
        ),
      )
    },
    load: () => kvs.get(key),
    save: (s) => kvs.set(key, s),
    async target(account) {
      const i = await this.read()
      const list = await jira(
        route`/rest/api/3/user/assignable/search?issueKey=${i.key}&accountId=${account}`,
      )
      return list.find((x) => x.accountId === account)?.displayName
    },
    assign: (accountId) =>
      jira(route`/rest/api/3/issue/${id}/assignee`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      }),
  }
}
const resolver = new Resolver()
resolver.define('relay', async ({ context, payload: p }) => {
  const id = context.extension.issue.id,
    user = context.accountId
  if (!user || !id) throw Error('Open a Jira issue first.')
  const io = adapter(id)
  if (p.action === 'search') {
    const i = await io.read()
    if (i.owner !== user) throw Error('Only the owner can search.')
    const users = await jira(
      route`/rest/api/3/user/assignable/search?issueKey=${i.key}&query=${p.query}&maxResults=20`,
    )
    return users.filter((x) => x.accountId !== user).map((x) => [x.accountId, x.displayName])
  }
  if (p.action === 'load') return execute(io, user, p)
  const lock = 'lock:' + id
  await kvs.set(lock, true, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 60, unit: 'SECONDS' } })
  try {
    return await execute(io, user, p)
  } finally {
    await kvs.delete(lock)
  }
})
export const handler = resolver.getDefinitions()
export async function contextForAgent(payload) {
  const key = String(payload.issueKey || '').trim()
  const { id } = await jira(route`/rest/api/3/issue/${key}?fields=summary`)
  const v = await execute(adapter(id), null, { action: 'load' })
  return {
    issue: v.i.key,
    policy: v.risk,
    approvalStatus: v.approvalStatus,
    verification: v.verification,
    contract: v.contract,
    drift: v.drift,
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
    })),
  }
}
