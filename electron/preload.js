const { contextBridge, ipcRenderer } = require('electron');
let out, inp, listener = () => {}, virtual = false, reason = '';
// Windows (WinMM) tidak bisa membuat port virtual dari aplikasi, jadi memakai loopMIDI di sana.
if (process.platform !== 'win32') {
  try {
    const midi = require('@julusian/midi');
    out = new midi.Output(); out.openVirtualPort('MixGrid');
    inp = new midi.Input(); inp.ignoreTypes(true, true, true);
    inp.on('message', (_d, m) => listener(m)); inp.openVirtualPort('MixGrid');
    virtual = true;
  } catch (e) { reason = e.message; }
}
contextBridge.exposeInMainWorld('mixgridNative', {
  platform: process.platform, virtual, reason,
  send: (b) => out.sendMessage(b),
  onMessage: (f) => { listener = f; },
  remoteStart: () => ipcRenderer.invoke('remote-start'),
  remoteStop: () => ipcRenderer.invoke('remote-stop'),
  remoteSend: (id, text) => ipcRenderer.send('remote-send', id, text),
  onRemote: (f) => ipcRenderer.on('remote', (_e, ...a) => f(...a)),
  save: (name, text) => ipcRenderer.invoke('save', name, text),
  installMixxx: (xml) => ipcRenderer.invoke('install-mixxx', xml),
});
