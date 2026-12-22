// Jira Cloud REST client for the local development runner. Tokens stay server-side.
export function jiraSite(raw) {
  const u = new URL(raw)
  if (
    u.protocol !== 'https:' ||
    !u.hostname.endsWith('.atlassian.net') ||
    u.username ||
    u.password ||
    u.port ||
    u.pathname !== '/' ||
    u.search ||
    u.hash
  )
    throw Error('Use the HTTPS atlassian.net site origin.')
  return u.origin
}
export function adfLines(node) {
  if (!node) return []
  if (typeof node === 'string') return node.split('\n')
  if (['paragraph', 'heading', 'codeBlock'].includes(node.type))
    return (node.content || [])
      // Preserve an unsupported inline node so adjacent text cannot become a false match.
      .map((n) => n.text ?? (n.type === 'hardBreak' ? '\n' : '\uFFFC'))
      .join('')
      .split('\n')
  return (node.content || []).flatMap(adfLines)
}
export function issueView(record) {
  const f = record.fields
  return {
    id: record.id,
    key: record.key,
    title: f.summary,
    status: f.status?.name || '',
    owner: f.assignee?.accountId || '',
    name: f.assignee?.displayName || 'Unassigned',
    lines: adfLines(f.description),
    priority: f.priority?.name || '',
    labels: f.labels || [],
    comments: (f.comment?.comments || [])
      .slice(-12)
      .map((c) => ({
        id: c.id,
        author: c.author?.displayName || 'Unknown',
        text: adfLines(c.body).join('\n').slice(0, 2000),
        updated: c.updated,
      })),
    links: (f.issuelinks || [])
      .map((l) => {
        const x = l.outwardIssue || l.inwardIssue
        return { key: x?.key, title: x?.fields?.summary, status: x?.fields?.status?.name }
      })
      .filter((l) => l.key),
  }
}
export function client({ site, email, token }, fetcher = fetch) {
  const origin = jiraSite(site),
    auth = 'Basic ' + Buffer.from(email + ':' + token).toString('base64')
  const request = async (path, opts = {}) => {
    const r = await fetcher(origin + '/rest/api/3/' + path, {
      ...opts,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: auth },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok) throw Error('Jira HTTP ' + r.status + ' (check authentication and permissions)')
    return r.status === 204 ? undefined : r.json()
  }
  const query = (path, params) => path + '?' + new URLSearchParams(params)
  return {
    me: () => request('myself'),
    read: async (key) =>
      issueView(
        await request(
          query('issue/' + encodeURIComponent(key), {
            fields: 'summary,status,description,assignee,priority,labels,comment,issuelinks',
          }),
        ),
      ),
    search: async (key, q) =>
      request(query('user/assignable/search', { issueKey: key, query: q, maxResults: 20 })),
    target: async (key, accountId) =>
      (await request(query('user/assignable/search', { issueKey: key, accountId }))).find(
        (u) => u.accountId === accountId,
      )?.displayName,
    assign: (key, accountId) =>
      request('issue/' + encodeURIComponent(key) + '/assignee', {
        method: 'PUT',
        body: JSON.stringify({ accountId }),
      }),
  }
}
