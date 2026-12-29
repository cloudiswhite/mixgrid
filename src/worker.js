// Berjalan di thread terpisah: membuat suara tanpa mengganggu pad, dan berdetak stabil walau tab di belakang.
import { render } from './sounds.js';
let timer = 0;
onmessage = (e) => {
  if (e.data === 'start') { clearInterval(timer); timer = setInterval(() => postMessage('tick'), 25); }
  else if (e.data === 'stop') { clearInterval(timer); timer = 0; }
  else { const ch = render(e.data); postMessage({ id: e.data, ch }, ch.map((c) => c.buffer)); }
};
