import test from 'node:test'
import assert from 'node:assert/strict'
import { client, jiraSite, issueView } from '../src/jira-client.js'
test('only Atlassian HTTPS origins accepted', () => {
  assert.equal(jiraSite('https://example.atlassian.net/'), 'https://example.atlassian.net')
  for (const x of [
    'http://example.atlassian.net',
    'https://example.atlassian.net.evil.test',
    'https://evil.test',
    'https://example.atlassian.net/path',
  ])
    assert.throws(() => jiraSite(x))
})
test('authenticated REST calls and assignment use expected endpoints', async () => {
  const calls = []
  const c = client(
    { site: 'https://example.atlassian.net', email: 'test@example.com', token: 'dummy' },
    async (url, opts) => {
      calls.push([url, opts])
      return url.endsWith('/assignee')
        ? new Response(null, { status: 204 })
        : Response.json({ accountId: 'a' })
    },
  )
  assert.equal((await c.me()).accountId, 'a')
  await c.assign('10004', 'b')
  assert.equal(calls[1][0], 'https://example.atlassian.net/rest/api/3/issue/10004/assignee')
  assert.equal(calls[1][1].method, 'PUT')
  assert.deepEqual(JSON.parse(calls[1][1].body), { accountId: 'b' })
  assert.equal(calls[0][1].redirect, 'error')
})
test('ADF extracts evidence and bounded comments', () => {
  const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
  const v = issueView({
    id: '1',
    key: 'DEMO-1',
    fields: {
      description: { content: [p('Retry limit: 5'), p('Timeout: 30')] },
      comment: { comments: [{ id: '1', body: { content: [p('Test failures')] } }] },
    },
  })
  assert.deepEqual(v.lines, ['Retry limit: 5', 'Timeout: 30'])
  assert.equal(v.comments[0].text, 'Test failures')
})
import { check } from '../src/core.js'
test('inline Jira objects cannot join adjacent text into a supported value', () => {
  const issue = issueView({
    key: 'PAY-142',
    fields: {
      description: {
        type: 'paragraph',
        content: [{ text: 'Timeout: 3' }, { type: 'inlineCard' }, { text: '0' }],
      },
    },
  })
  assert.equal(check(issue, { field: 'Timeout', expected: '30' }).status, 'Unknown')
})
