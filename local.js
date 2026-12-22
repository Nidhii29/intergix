import http from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { client, jiraSite } from './src/jira-client.js'
import { execute } from './src/core.js'
const env = process.env
const site = jiraSite(env.JIRA_SITE)
if (site.includes('your-site') || !env.JIRA_EMAIL || !env.JIRA_API_TOKEN || !env.JIRA_ISSUE_KEY)
  throw Error('Fill .env.local with Jira credentials and a development issue key.')
const users = []
for (const suffix of ['', '_2']) {
  const email = env['JIRA_EMAIL' + suffix],
    token = env['JIRA_API_TOKEN' + suffix]
  if (!email && !token) continue
  if (!email || !token) throw Error('A test user needs an email and token.')
  const api = client({ site, email, token })
  const me = await api.me()
  if (!users.some((u) => u.id === me.accountId)) users.push({ id: me.accountId, name: me.displayName, api })
}
const issueKey = env.JIRA_ISSUE_KEY.trim()
if (!/^[A-Z][A-Z0-9_]*-\d+$/i.test(issueKey)) throw Error('Enter a Jira issue key.')
const first = await users[0].api.read(issueKey)
console.log('Connected to Jira; authenticated ' + users.length + ' account(s); issue ' + first.key)
if (process.argv.includes('--check')) process.exit(0)
const dir = '.relayproof-data'
await mkdir(dir, { recursive: true })
const path =
  dir +
  '/' +
  createHash('sha256')
    .update(site + ':' + first.id)
    .digest('hex') +
  '.json'
const load = async () => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return undefined
    throw e
  }
}
const save = async (v) => {
  const tmp = path + '.tmp'
  await writeFile(tmp, JSON.stringify(v))
  await rename(tmp, path)
}
const nonce = randomBytes(32).toString('hex')
const origin = 'http://127.0.0.1:8765'
let queue = Promise.resolve()
const serialize = (fn) => {
  const p = queue.then(fn)
  queue = p.catch(() => {})
  return p
}
const html = (await readFile('ui/index.html', 'utf8'))
  .replace('<script src="app.js"></script>', '<script type="module" src="/ui/live.js"></script>')
  .replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="/ui/style.css">')
  .replace('<div id="controls">', '<meta name="session" content="' + nonce + '"><div id="controls">')
const routes = {
  '/ui/live.js': 'ui/live.js',
  '/ui/panel.js': 'ui/panel.js',
  '/src/core.js': 'src/core.js',
  '/src/policy.js': 'src/policy.js',
  '/ui/style.css': 'ui/style.css',
}
http
  .createServer(async (req, res) => {
    const json = (code, v) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(v))
    }
    try {
      if (req.headers.host !== '127.0.0.1:8765') return json(403, { error: 'Local access only' })
      if (req.method === 'GET' && (req.url === '/' || routes[req.url])) {
        res.writeHead(200, {
          'Content-Type':
            req.url === '/'
              ? 'text/html; charset=utf-8'
              : req.url.endsWith('.css')
                ? 'text/css'
                : 'text/javascript',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        })
        return res.end(req.url === '/' ? html : await readFile(routes[req.url]))
      }
      if (
        req.url !== '/api' ||
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['x-relayproof-session'] !== nonce
      )
        return json(403, { error: 'Invalid session' })
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 16000) return json(413, { error: 'Request too large' })
      }
      const p = JSON.parse(body)
      if (p.action === 'users')
        return json(
          200,
          users.map(({ id, name }) => [id, name]),
        )
      if (p.action === 'semantic-demo') {
        // Fixed synthetic input only. No issue, user or browser text is transmitted.
        const token = env.SIE_API_KEY
        if (!token) return json(400, { error: 'Add SIE_API_KEY to .env.local and restart.' })
        const result = await compareSemantics({
          token,
          before: 'Retry a payment three times.',
          after: 'Retry a payment five times.',
        })
        return json(200, result)
      }
      const user = users.find((u) => u.id === p.actor)
      if (!user) return json(403, { error: 'Unknown authenticated test user' })
      const api = user.api
      const result = await serialize(async () => {
        const i = await api.read(first.id)
        if (p.action === 'search') {
          if (i.owner !== user.id) throw Error('Only the owner can search.')
          return (await api.search(i.key, String(p.query || '').slice(0, 100)))
            .filter((x) => x.accountId !== user.id)
            .map((x) => [x.accountId, x.displayName])
        }
        return execute(
          {
            read: () => api.read(first.id),
            load,
            save,
            target: (id) => api.target(i.key, id),
            assign: (id) => api.assign(first.id, id),
          },
          user.id,
          p,
        )
      })
      json(200, result)
    } catch (e) {
      json(400, {
        error: e.message?.startsWith('fetch failed')
          ? 'Cannot connect to Jira. Check network.'
          : String(e.message || 'Request failed').slice(0, 220),
      })
    }
  })
  .listen(8765, '127.0.0.1', () =>
    console.log('Open ' + origin + ' in your browser. Local developer mode only.'),
  )
import { compareSemantics } from './src/semantic.js'
