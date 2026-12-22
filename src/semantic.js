// Optional Superlinked SIE embedding support. A similarity score is advisory,
// never proof of agreement or a condition that overrides deterministic checks.
const endpoint = 'https://api.superlinked.com/v1/encode/BAAI/bge-m3'
export function cosine(a, b) {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length !== b.length ||
    !a.length ||
    ![...a, ...b].every(Number.isFinite)
  )
    throw Error('Invalid vectors')
  let dot = 0,
    an = 0,
    bn = 0
  for (let n = 0; n < a.length; n++) {
    dot += a[n] * b[n]
    an += a[n] * a[n]
    bn += b[n] * b[n]
  }
  if (!an || !bn) throw Error('Empty vector norm')
  return Math.min(1, Math.max(-1, dot / Math.sqrt(an * bn)))
}
export async function compareSemantics({ token, before, after, fetcher = fetch }) {
  if (!token) throw Error('SIE_API_KEY is required.')
  const items = [before, after].map((text) => ({ text: String(text).slice(0, 2000) }))
  const r = await fetcher(endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok) throw Error('SIE request failed: HTTP ' + r.status)
  const data = await r.json()
  return {
    similarity: cosine(data.items?.[0]?.dense?.values, data.items?.[1]?.dense?.values),
    advisory: true,
    model: 'BAAI/bge-m3',
  }
}
