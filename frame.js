// HT16K33: one little-endian pair per COM line, ROW0 in the least significant bit.
const frameCodec = (() => {
  const hex = (n, width = 2) => n.toString(16).toUpperCase().padStart(width, '0');
  function toggle(words, row, com) {
    words[com] ^= 1 << row;
  }
  function encode(words) {
    return ['00', ...Array.from(words, (w) => `${hex(w & 255)} ${hex(w >> 8)}`)].join(' ');
  }
  function decode(input) {
    const tokens = input.trim().split(/\s*,\s*|\s+/);
    if (tokens.length !== 17)
      throw Error(`Expected 17 bytes, received ${tokens.length}. Omit the I²C address.`);
    const bytes = tokens.map((s, i) => {
      if (!/^(?:0x)?[\da-f]{2}$/i.test(s)) throw Error(`Byte ${i + 1} needs two hex digits.`);
      return parseInt(s, 16);
    });
    if (bytes[0] !== 0) throw Error('A full frame starts at RAM address 00.');
    return Uint16Array.from({ length: 8 }, (_, i) => bytes[1 + 2 * i] | (bytes[2 + 2 * i] << 8));
  }
  const busTime = (khz) => (18 * 9 * 1000) / khz;
  function firmware(words, address, khz, brightness) {
    return `// ESP-IDF 5.2+  |  idf.py add-dependency "akash-pugazh/ht16k33^0.1.0"
// Pass an initialized I2C bus. Call once; retain *out for updates, then ht16k33_del(*out).
#include <stddef.h>
#include "ht16k33.h"

esp_err_t start_display(i2c_master_bus_handle_t bus, ht16k33_handle_t *out)
{
    if (!out) return ESP_ERR_INVALID_ARG;
    *out = NULL;
    ht16k33_config_t cfg = HT16K33_CONFIG_DEFAULT();
    cfg.addr = 0x${hex(address)};
    cfg.scl_speed_hz = ${khz * 1000};
    ht16k33_handle_t disp;
    esp_err_t err = ht16k33_new(bus, &cfg, &disp);
    if (err != ESP_OK) return err;

    static const uint16_t frame[8] = {
        ${Array.from(words, (w) => '0x' + hex(w, 4)).join(', ')}
    };
    for (uint8_t com = 0; com < 8; ++com) {
        for (uint8_t row = 0; row < 16; ++row) {
            ht16k33_set_led(disp, row, com, (frame[com] >> row) & 1u);
        }
    }
    err = ht16k33_set_brightness(disp, ${brightness});
    if (err == ESP_OK) err = ht16k33_flush(disp);
    if (err != ESP_OK) {
        ht16k33_del(disp);
        return err;
    }
    *out = disp;
    return ESP_OK;
}
`;
  }
  return { hex, toggle, encode, decode, busTime, firmware };
})();
if (typeof window !== 'undefined') window.frameCodec = frameCodec;
if (typeof module !== 'undefined') module.exports = frameCodec;
