import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

const portable = await readFile('dist/LinkLens.html');
const downloads = {
  'LinkLens-Chrome.zip': await readFile('dist/LinkLens-Chrome.zip'),
  'LinkLens-Portable.zip': zipSync(
    { 'LinkLens.html': portable },
    { level: 9, mtime: new Date(2000, 0, 1) },
  ),
};

await mkdir('downloads', { recursive: true });
const hashes = [];
for (const [name, bytes] of Object.entries(downloads)) {
  await writeFile('downloads/' + name, bytes);
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}
await writeFile('downloads/SHA256SUMS.txt', hashes.join('\n') + '\n');
console.log(hashes.join('\n'));
