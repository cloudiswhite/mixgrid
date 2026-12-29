// Membuat mapping Mixxx (.midi.xml) dari set yang sedang dipakai.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const h = (n) => '0x' + n.toString(16).toUpperCase().padStart(2, '0');

export function mixxxMapping(project) {
  const inp = [], out = [], seen = new Set();
  for (const bank of project.banks) for (const p of bank.pads) {
    if (!p.mx || (p.type !== 'note' && p.type !== 'cc')) continue;
    const ch = (p.ch ?? bank.ch) - 1;
    const base = p.type === 'note' ? 0x90 : 0xb0;
    const row = (status, [group, key], tail) =>
      `<group>${esc(group)}</group><key>${esc(key)}</key><status>${h(status | ch)}</status><midino>${h(p.num)}</midino>${tail}`;
    const id = `${base | ch}:${p.num}`;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const st of p.type === 'note' ? [0x90, 0x80] : [0xb0])
      inp.push(`      <control><description>${esc(`${bank.name}: ${p.name}`)}</description>${row(st, p.mx, '<options><normal/></options>')}</control>`);
    if (p.fb) out.push(`      <output>${row(base, p.fb, '<on>0x7F</on><off>0x00</off><minimum>0.5</minimum>')}</output>`);
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<MixxxControllerPreset schemaVersion="1" mixxxVersion="2.3+">
  <info>
    <name>MixGrid</name>
    <author>MixGrid</author>
    <description>Hot cue, loop, roll, kontrol deck, sampler, dan beatjump dari MixGrid.</description>
  </info>
  <controller id="MixGrid">
    <scriptfiles/>
    <controls>
${inp.join('\n')}
    </controls>
    <outputs>
${out.join('\n')}
    </outputs>
  </controller>
</MixxxControllerPreset>
`;
}
