const beacon = (() => {
  // Eight COM words in the same orientation as the display workbench.
  const target = Uint16Array.of(0x0180, 0x43c2, 0x25a4, 0x07e0, 0x03c0, 0x03c0, 0x0660, 0x1ff8);
  function initial() {
    const words = target.slice();
    words[2] ^= 0x0091;
    words[4] ^= 0x5400;
    words[5] ^= 0x2100;
    return words;
  }
  function patch(ram, input) {
    const words = ram.slice(),
      seen = new Set();
    const pairs = input.trim().split(/\r?\n/);
    if (pairs.length > 3) throw Error('Only three writes fit before the next refresh.');
    for (const pair of pairs) {
      const match = /^\s*(0[\da-f])\s+([\da-f]{2})\s*$/i.exec(pair);
      if (!match) throw Error('Use two hex bytes per line: address 00–0F, then data 00–FF.');
      const address = parseInt(match[1], 16),
        value = parseInt(match[2], 16);
      if (seen.has(address)) throw Error('That RAM address already has a write.');
      seen.add(address);
      const shift = (address % 2) * 8;
      words[address >> 1] = (words[address >> 1] & ~(255 << shift)) | (value << shift);
    }
    const errors = [];
    words.forEach((word, com) => {
      if (word !== target[com]) errors.push({ com, mask: word ^ target[com] });
    });
    return { words, errors };
  }
  return { target, initial, patch };
})();
if (typeof module !== 'undefined') module.exports = beacon;

if (typeof window !== 'undefined')
  window.mountBeacon = function mountBeacon(node, _, onSolved) {
    node.append(document.querySelector('#beacon-template').content.cloneNode(true));
    const $ = (s) => node.querySelector(s);
    const { hex, encode } = window.frameCodec;
    function draw(canvas, words) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#102f38';
      ctx.fillRect(0, 0, 320, 160);
      const labels = [];
      words.forEach((word, com) => {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = word & (1 << (15 - x)) ? '#ffbd60' : '#375058';
          ctx.beginPath();
          ctx.arc(10 + x * 20, 10 + com * 20, 7, 0, 2 * Math.PI);
          ctx.fill();
        }
        labels.push(`COM${com}: ${word.toString(2).padStart(16, '0')}`);
      });
      canvas.setAttribute('aria-label', labels.join('. '));
    }
    const ram = beacon.initial(),
      feedback = $('output'),
      copy = $('[data-copy]');
    draw($('[data-goal]'), beacon.target);
    draw($('[data-result]'), ram);
    $('[data-dump]').textContent = encode(ram).slice(3);
    $('textarea').oninput = () => {
      copy.hidden = true;
      feedback.textContent = '';
    };
    $('[data-check]').onclick = () => {
      copy.hidden = true;
      try {
        const { words, errors } = beacon.patch(ram, $('textarea').value);
        draw($('[data-result]'), words);
        node.dispatchEvent(new CustomEvent('problem-result', { bubbles: true, detail: !errors.length }));
        if (errors.length) {
          feedback.textContent = `Still different: ${errors.map(({ com, mask }) => `COM${com} XOR ${hex(mask, 4)}`).join(', ')}`;
          return;
        }
        feedback.textContent =
          'All 128 LEDs match. The first write fixes the low byte of COM2, the others fix the high bytes of COM4 and COM5.';
        copy.hidden = false;
        onSolved();
      } catch (error) {
        feedback.textContent = error.message;
      }
    };
    copy.onclick = () => {
      window.displayFrame = beacon.target.slice();
      try {
        localStorage.setItem('ht16k33-frame', encode(window.displayFrame));
      } catch {
        /* session only */
      }
      feedback.textContent = 'Lighthouse frame copied to the cottage and workbench.';
      copy.hidden = true;
    };
  };
