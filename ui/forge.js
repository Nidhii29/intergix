import {invoke} from '@forge/bridge'
import {mount} from './panel.js'
mount(p=>invoke('relay',p))
