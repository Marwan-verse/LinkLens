import { build } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';
import { zipSync } from 'fflate';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const folder = 'dist/LinkLens';
await mkdir(folder + '/icons', { recursive: true });
await cp('public', folder, { recursive: true });
const svg = await readFile('logo.svg');
for (const size of [16, 32, 48, 128]) {
  const icon = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
  await writeFile(folder + '/icons/' + size + '.png', icon.render().asPng());
}
await build({
  entryPoints: ['src/popup.tsx', 'src/worker.ts', 'src/content.ts'],
  outdir: folder,
  bundle: true,
  minify: true,
  charset: 'utf8',
  platform: 'browser',
  target: 'chrome127',
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl' },
  legalComments: 'inline',
  logLevel: 'info',
});

const licenseList = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'tldts',
  'tldts-core',
  'punycode',
  'jsqr',
  '@fontsource-variable/inter',
  '@fontsource/ibm-plex-mono',
];
const notices = [];
for (const name of licenseList) {
  const dir = 'node_modules/' + name + '/';
  const file = (await readdir(dir)).find((s) => /^license/i.test(s));
  if (!file) throw new Error('Missing license for ' + name);
  notices.push(name + '\n' + (await readFile(dir + file, 'utf8')));
}
notices.push(
  'Public Suffix List data via tldts, available under MPL 2.0 at https://publicsuffix.org/list/public_suffix_list.dat',
);
const licenses = notices.join('\n\n');
await writeFile(folder + '/THIRD-PARTY-NOTICES.txt', licenses);

// Also make a portable HTML inspector using the same JS, CSS and bundled fonts.
// Hash the exact inline resources so this file can have a strict offline CSP.
const read = (file) => readFile(folder + '/' + file, 'utf8');
const js = (await read('popup.js')).replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n');
const css = (await read('popup.css')).replace(/\r\n?/g, '\n');
const hash = (data) => "'sha256-" + createHash('sha256').update(data).digest('base64') + "'";
const policy =
  "default-src 'none'; script-src " +
  hash(js) +
  '; style-src ' +
  hash(css) +
  "; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
const html =
  (await read('popup.html'))
    .replace('<title>', '<meta http-equiv="Content-Security-Policy" content="' + policy + '"><title>')
    .replace(
      'icons/32.png',
      'data:image/png;base64,' + (await readFile(folder + '/icons/32.png')).toString('base64'),
    )
    .replace('<link rel="stylesheet" href="popup.css">', () => '<style>' + css + '</style>')
    .replace('<script defer src="popup.js"></script>', '')
    .replace('</body>', () => '<script>' + js + '</script></body>') +
  '\n<!-- Third-party notices\n' +
  licenses.replace(/--/g, '- -') +
  '\n-->\n';
await writeFile('dist/LinkLens.html', html);
const files = {};
const manifest = JSON.parse(await read('manifest.json'));
for (const name of [
  'manifest.json',
  'popup.html',
  'popup.css',
  'popup.js',
  'worker.js',
  'content.js',
  'THIRD-PARTY-NOTICES.txt',
  ...Object.values(manifest.icons),
]) {
  files[name] = await readFile(folder + '/' + name);
}
await writeFile('dist/LinkLens-Chrome.zip', zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) }));
console.log('Created dist/LinkLens, dist/LinkLens-Chrome.zip and dist/LinkLens.html');
