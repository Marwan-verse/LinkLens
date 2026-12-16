import jsQR from 'jsqr';

const invalidImage = 'Choose a readable PNG, JPEG, GIF or WebP screenshot.';
const tooLarge = 'Crop the image to the QR code. The limits are 16 MB and 32 megapixels.';
const notFound = 'No QR code found. Try a closer crop with a clear border.';

// Check raster dimensions before asking the browser to allocate the decoded pixels.
// Ignore file extensions and MIME hints, including those from clipboard items.
function dimensions(data: DataView): [number, number] {
  const size = data.byteLength;
  const tag = (offset: number) => data.getUint32(offset);
  const le = (offset: number) => data.getUint16(offset, true);
  const le24 = (offset: number) => le(offset) + 65536 * data.getUint8(offset + 2);
  if (size >= 24 && tag(0) === 0x89504e47 && tag(12) === 0x49484452) {
    return [tag(16), tag(20)]; // PNG IHDR
  }
  if (size >= 10 && tag(0) === 0x47494638) return [le(6), le(8)]; // GIF8
  if (size >= 30 && tag(0) === 0x52494646 && tag(8) === 0x57454250) {
    switch (tag(12)) {
      case 0x56503858:
        return [le24(24) + 1, le24(27) + 1]; // VP8X
      case 0x5650384c:
        return [(le(21) & 16383) + 1, ((le24(22) >> 6) & 16383) + 1]; // VP8L
      case 0x56503820:
        return [le(26) & 16383, le(28) & 16383]; // VP8
    }
  }
  if (size >= 2 && data.getUint16(0) === 0xffd8) {
    // JPEG dimensions live in a start-of-frame segment after optional metadata.
    let i = 2;
    while (i + 9 <= size && data.getUint8(i++) === 0xff) {
      const marker = data.getUint8(i++);
      if (marker === 0xff) {
        i--;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return [data.getUint16(i + 5), data.getUint16(i + 3)];
      }
      const length = data.getUint16(i);
      if (length < 2 || marker === 0xda || marker === 0xd9) break;
      i += length;
    }
  }
  throw new Error(invalidImage);
}

function checkSize(width: number, height: number) {
  if (!width || !height) throw new Error(invalidImage);
  if (width * height > 32_000_000 || Math.max(width, height) > 16_384) throw new Error(tooLarge);
}

export async function readQr(file: Blob): Promise<string> {
  if (file.size > 16 * 1024 * 1024) throw new Error(tooLarge);
  checkSize(...dimensions(new DataView(await file.slice(0, 512 * 1024).arrayBuffer())));
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(invalidImage);
  });
  const canvas = document.createElement('canvas');
  try {
    const { width, height } = bitmap;
    checkSize(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    if (!ctx) throw new Error('Image processing unavailable. Reopen LinkLens and try again.');
    const scan = (x: number, y: number, w: number, h: number) => {
      const edge = Math.max(w, h);
      const scale = edge < 200 ? Math.min(4, Math.ceil(200 / edge)) : Math.min(1, 1152 / edge);
      const dw = Math.max(1, Math.round(w * scale));
      const dh = Math.max(1, Math.round(h * scale));
      canvas.width = dw + 32;
      canvas.height = dh + 32;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(bitmap, x, y, w, h, 16, 16, dw, dh);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(pixels.data, pixels.width, pixels.height)?.data;
    };
    const deadline = performance.now() + 2500;
    const result = scan(0, 0, width, height);
    if (result) return result;
    // Small codes may vanish in a thumbnail. Try overlapping crops, yielding
    // between bounded scans so that even a large, blank screenshot stays responsive.
    const tile = 1408;
    if (Math.max(width, height) > tile) {
      const across = Math.max(1, Math.ceil((width - tile) / 1088) + 1);
      const down = Math.max(1, Math.ceil((height - tile) / 1088) + 1);
      for (let i = 0; i < Math.min(across * down, 24); i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (performance.now() > deadline) break;
        const x = Math.min((i % across) * 1088, Math.max(0, width - tile));
        const y = Math.min(Math.floor(i / across) * 1088, Math.max(0, height - tile));
        const text = scan(x, y, Math.min(tile, width), Math.min(tile, height));
        if (text) return text;
      }
    }
    throw new Error(notFound);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}
