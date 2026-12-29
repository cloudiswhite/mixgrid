// Sumber MIDI. Semua backend digabung menjadi satu daftar port dan satu fungsi send.
export class Midi {
  constructor() { this.ports = []; this.senders = new Map(); this.groups = new Map(); this.status = 'none'; }
  setPorts(group, ports) {
    this.groups.set(group, ports);
    this.ports = [...this.groups.values()].flat();
    this.senders = new Map(this.ports.filter((p) => p.send).map((p) => [p.id, p.send]));
    this.onchange?.();
  }
  send(id, bytes) { try { this.senders.get(id)?.(bytes); } catch (e) { console.warn('MIDI', id, e.message); } }
  got(id, bytes, t) { this.onmessage?.(id, bytes, t); }
}

// Web MIDI: Chrome, Edge, Opera, Firefox, dan aplikasi desktop.
export async function webMidi(midi) {
  if (!navigator.requestMIDIAccess) return 'unsupported';
  let acc, sysex = true;
  try { acc = await navigator.requestMIDIAccess({ sysex: true }); } catch {
    try { sysex = false; acc = await navigator.requestMIDIAccess(); } catch { return 'denied'; }
  }
  // Port virtual milik MixGrid sendiri tidak boleh dibaca lagi sebagai controller.
  const own = (n) => midi.ownName && (n || '').includes(midi.ownName);
  const scan = () => {
    const list = [];
    for (const p of acc.inputs.values()) {
      if (p.state === 'disconnected' || own(p.name)) continue;
      p.onmidimessage = (e) => { if (e.data) midi.got('i:' + p.id, e.data, e.timeStamp); };
      list.push({ id: 'i:' + p.id, name: p.name || 'MIDI', dir: 'in' });
    }
    for (const p of acc.outputs.values()) {
      if (p.state === 'disconnected' || own(p.name)) continue;
      list.push({ id: 'o:' + p.id, name: p.name || 'MIDI', dir: 'out', send: (b) => { if (sysex || b[0] !== 0xf0) p.send(b); } });
    }
    midi.setPorts('web', list);
  };
  let last = '';
  acc.onstatechange = () => {
    const sig = [...acc.inputs.values(), ...acc.outputs.values()].map((p) => p.id + p.type + p.state).join();
    if (sig !== last) { last = sig; scan(); }
  };
  scan();
  return 'ok';
}

// Aplikasi desktop: port virtual "MixGrid" di macOS dan Linux.
export function desktopMidi(midi, native) {
  if (!native?.virtual) return;
  midi.ownName = 'MixGrid';
  midi.setPorts('virtual', [
    { id: 'v:in', name: 'MixGrid (port virtual)', dir: 'in', role: 'feedback' },
    { id: 'v:out', name: 'MixGrid (port virtual)', dir: 'out', role: 'app', send: (b) => native.send(Array.from(b)) },
  ]);
  native.onMessage((b) => midi.got('v:in', b));
}

// Aplikasi Android: MidiManager lewat jembatan Java.
export function androidMidi(midi, bridge) {
  window.__mixgridMidi = (id, bytes, age) => midi.got(id, bytes, performance.now() - (age || 0));
  window.__mixgridPorts = (json) => midi.setPorts('android', JSON.parse(json).map((p) =>
    p.dir === 'out' ? { ...p, send: (b) => bridge.send(p.id, Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('')) } : p));
  bridge.ready();
}
