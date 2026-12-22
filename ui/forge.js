import { events, invoke } from '@forge/bridge'
import { mount } from './panel.js'
import { watchIssue } from './watch.js'

const reload = mount((p) => invoke('relay', p))
watchIssue(document.getElementById('panel'), events, reload)
