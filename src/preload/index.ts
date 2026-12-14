import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi, RunEvent } from '../shared/types'

const api: DesktopApi = {
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (config) => ipcRenderer.invoke('settings:save', config),
  getAnalytics: () => ipcRenderer.invoke('analytics:get'),
  startRun: (config) => ipcRenderer.invoke('run:start', config),
  pauseRun: () => ipcRenderer.invoke('run:pause'),
  resumeRun: () => ipcRenderer.invoke('run:resume'),
  stopRun: () => ipcRenderer.invoke('run:stop'),
  checkProxy: (proxy, url) => ipcRenderer.invoke('proxy:check', proxy, url),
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
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args)
}

contextBridge.exposeInMainWorld('desktop', api)
