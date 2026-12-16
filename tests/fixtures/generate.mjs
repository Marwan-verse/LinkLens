import { writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import QRCode from 'qrcode';

const link = 'https://example.org/article?utm_source=qr';
const note = 'Demo text only';
const save = (name, data) => writeFile(new URL(name, import.meta.url), data);
await save(
  'link.png',
  await QRCode.toBuffer(link, {
    scale: 8,
    color: { dark: '#151923ff', light: '#ffffff00' },
  }),
);
await save('note.png', await QRCode.toBuffer(note, { scale: 7 }));

// Use a synthetic 4K screenshot with a small QR off center to exercise tile decoding.
const screen = new PNG({ width: 3840, height: 2160 });
function fill(x, y, w, h, color) {
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      screen.data.writeUInt32BE(color, (row * screen.width + col) * 4);
    }
  }
}
fill(0, 0, screen.width, screen.height, 0xe9eff5ff);
fill(0, 0, screen.width, 120, 0x182230ff);
fill(620, 320, 2600, 1440, 0xffffffff);
fill(810, 490, 1140, 60, 0x263645ff);
for (let i = 0; i < 12; i++) fill(810, 720 + i * 70, 1500 - (i % 3) * 180, 32, 0xd5dfeaff);
await save('blank.png', PNG.sync.write(screen));
const qr = PNG.sync.read(await QRCode.toBuffer(link, { scale: 3 }));
PNG.bitblt(qr, screen, 0, 0, qr.width, qr.height, 2800, 760);
await save('screenshot.png', PNG.sync.write(screen));
