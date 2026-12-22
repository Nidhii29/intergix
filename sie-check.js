import { compareSemantics } from './src/semantic.js'
// Synthetic strings only. Never send live Jira data by default.
try {
  const v = await compareSemantics({
    token: process.env.SIE_API_KEY || process.env.INTEGRATION_TOKEN,
    before: 'Retry a payment three times.',
    after: 'Retry a payment five times.',
  })
  console.log('SIE connectivity succeeded. Advisory similarity:', v.similarity.toFixed(4))
} catch (e) {
  console.error(e.message === 'fetch failed' ? 'Cannot reach SIE. Check network.' : e.message)
  process.exitCode = 1
}
