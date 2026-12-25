const initialFrame = [0, 0x1cf0, 0x2288, 0x2288, 0x3ef0, 0x2280, 0x2280, 0];
window.displayFrame = new Uint16Array(initialFrame);
try {
  const saved = localStorage.getItem('ht16k33-frame');
  if (saved) window.displayFrame = frameCodec.decode(saved);
} catch {
  /* Storage is optional. */
}

window.mountBench = function mountBench(node) {
  const { hex, toggle, encode, decode, busTime, firmware } = frameCodec;
  const $ = (s) => node.querySelector(s);
  node.append(document.querySelector('#bench-template').content.cloneNode(true));
  const grid = $('.leds'),
    payload = $('#payload'),
    feedback = $('#feedback');
  const address = $('#address'),
    rate = $('#rate'),
    level = $('#level');
  let words = window.displayFrame.slice();
  for (let i = 112; i <= 119; i++) address.add(new Option('0x' + hex(i), String(i)));
  for (let com = 0; com < 8; com++)
    for (let row = 15; row >= 0; row--) {
      const led = document.createElement('button');
      led.setAttribute('aria-label', `ROW${row} COM${com}`);
      led.title = `ROW${row} × COM${com}`;
      led.onclick = () => {
        toggle(words, row, com);
        render();
        const reg = 2 * com + (row >> 3);
        feedback.textContent = `ROW${row} × COM${com} → RAM 0x${hex(reg)}, bit ${row % 8}.`;
      };
      grid.append(led);
    }
  function updateCode() {
    $('#source').textContent = firmware(words, +address.value, +rate.value, +level.value);
    $('#timing').textContent =
      `Write address 0x${hex(+address.value << 1)} · 162 clocks · ${busTime(+rate.value)} µs at ${rate.value} kHz, excluding start, stop and stalls.`;
    $('#brightness').textContent = level.value;
    grid.style.setProperty('--brightness', 0.28 + (0.72 * Number(level.value)) / 15);
  }
  function render() {
    for (const [i, led] of Array.from(grid.children).entries()) {
      led.ariaPressed = String(!!(words[i >> 4] & (1 << (15 - (i % 16)))));
    }
    window.displayFrame = words.slice();
    payload.value = encode(words);
    feedback.textContent = '';
    updateCode();
    try {
      localStorage.setItem('ht16k33-frame', payload.value);
    } catch {
      /* Private window. */
    }
  }
  $('#clear').onclick = () => {
    words.fill(0);
    render();
  };
  $('#example').onclick = () => {
    words.set(initialFrame);
    render();
  };
  $('#decode').onclick = () => {
    try {
      words = decode(payload.value);
      render();
      feedback.textContent = 'Decoded all 16 RAM bytes.';
    } catch (error) {
      feedback.textContent = error.message;
    }
  };
  for (const input of [address, rate, level]) input.oninput = updateCode;
  $('#export').onclick = () => {
    const url = URL.createObjectURL(new Blob([$('#source').textContent], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'display_frame.c';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  render();
};
