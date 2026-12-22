import test from 'node:test'
import assert from 'node:assert/strict'
import { compareSemantics, cosine } from '../src/semantic.js'
test('semantic comparison is advisory and uses a fixed endpoint', async () => {
  const v = await compareSemantics({
    token: 'dummy',
    before: 'a',
    after: 'b',
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.superlinked.com/v1/encode/BAAI/bge-m3')
      assert.equal(options.redirect, 'error')
      assert.deepEqual(JSON.parse(options.body).items, [{ text: 'a' }, { text: 'b' }])
      return Response.json({ items: [{ dense: { values: [1, 0] } }, { dense: { values: [1, 0] } }] })
    },
  })
  assert.equal(v.similarity, 1)
  assert.equal(v.advisory, true)
})
test('invalid vectors fail closed', () => assert.throws(() => cosine([0], [0])))
