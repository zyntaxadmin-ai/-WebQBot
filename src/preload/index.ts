import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi, RunEvent } from '../shared/types'

const allowedInvokeChannels = new Set([
  'internal:bridge-status',
  'internal:toggle-bridge',
  'internal:bridge-set-upstream',
  'internal:bridge-set-require-upstream',
  'internal:bridge-test',
  'vpn:add-exit-node',
  'vpn:remove-exit-node',
  'vpn:list-exit-nodes',
  'vpn:select-exit-node',
  'vpn:test-exit-node',
  'vpn:health-check-all-exit-nodes'
])

const api: DesktopApi = {
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (config) => ipcRenderer.invoke('settings:save', config),
  getAnalytics: () => ipcRenderer.invoke('analytics:get'),
  startRun: (config) => ipcRenderer.invoke('run:start', config),
  pauseRun: () => ipcRenderer.invoke('run:pause'),
  resumeRun: () => ipcRenderer.invoke('run:resume'),
  stopRun: () => ipcRenderer.invoke('run:stop'),
  checkProxy: (proxy, url) => ipcRenderer.invoke('proxy:check', proxy, url),
  vpnAddExitNode: (node) => ipcRenderer.invoke('vpn:add-exit-node', node),
  vpnRemoveExitNode: (id) => ipcRenderer.invoke('vpn:remove-exit-node', id),
  vpnListExitNodes: () => ipcRenderer.invoke('vpn:list-exit-nodes'),
  vpnSelectExitNode: (id) => ipcRenderer.invoke('vpn:select-exit-node', id),
  vpnTestExitNode: (id) => ipcRenderer.invoke('vpn:test-exit-node', id),
  onRunEvent: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: RunEvent) => listener(payload)
    ipcRenderer.on('run:event', handler)
    return () => ipcRenderer.removeListener('run:event', handler)
  },
  onBrowserBounds: (listener) => {
    const handler = () => listener()
    ipcRenderer.on('browser:bounds', handler)
    return () => ipcRenderer.removeListener('browser:bounds', handler)
  },
  setBrowserBounds: (bounds) => ipcRenderer.send('browser:set-bounds', bounds),
  invoke: (channel, ...args) => {
    if (!allowedInvokeChannels.has(channel)) return Promise.reject(new Error(`Unsupported channel: ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  }
}

contextBridge.exposeInMainWorld('desktop', api)
