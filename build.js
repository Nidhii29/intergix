import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
const file = (p) => read(p, 'utf8').replace(/\r\n/g, '\n')
mkdirSync('static', { recursive: true })
const html = file('ui/index.html')
write('static/index.html', html)
write('static/style.css', file('ui/style.css'))
const code = ['src/policy.js', 'src/core.js', 'ui/panel.js', 'ui/demo.js']
  .map(file)
  .join('\n')
  .replace(/^export /gm, '')
  .replace(/^import .*$/gm, '')
write(
  'RelayProof.html',
  html
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + file('ui/style.css') + '</style>')
    .replace('<script src="app.js"></script>', () => '<script>' + code + '</script>'),
)
