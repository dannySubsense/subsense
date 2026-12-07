import { cp, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { archive } from '../site/content/archive.js';

// Explicit browser files, plus media selected in the public content manifest.
// Never copy site/ wholesale: it also contains internal authoring instructions.
const files = new Set([
  'index.html', 'app.js', 'styles.css', 'home.css', 'entries.css',
  'content/archive.js', 'interactions/apparatus.js', 'interactions/registration.js',
  ...archive.site.indexMedia.map(item => item.publicPath), archive.site.indexPoster.publicPath,
  // Files of the Becoming Agential page, served at becoming-agential/ (built below from field.html).
  ...['signal-data.js', 'field.js', 'signal-clock.js', 'layout.css', 'layout.js', 'narrative.json', 'assets/performance.mp4', ...['signal-midi', 'robot-code', 'robot-websocket', 'midi-sequence'].map(n => `assets/${n}.mp4`), 'assets/rail/method-sketch.svg',
    ...['becoming-agential', 'guqin-poster', 'gesture-start', 'gesture-down', 'gesture-finish', 'photo-wide', 'photo-plant', 'photo-strings', 'photo-screen', 'photo-desk', 'performance', 'midi-sequence', 'signal-midi', 'robot-code', 'robot-websocket'].map(n => `assets/rail/${n}.jpg`),
    'assets/qu-ding-summer-mountains.jpg'].map(file => `studies/becoming-agential/${file}`),
  ...['arm', 'guqin', 'laptop', 'plant', 'router', 'sensor'].map(name => `assets/apparatus-${name}.png`),
  ...['start', 'down', 'finish'].map(name => `assets/gesture-${name}.jpg`),
  'assets/guqin-performance.mp4', 'assets/guqin-poster.jpg',
]);
const usedAssets = new Set();
function selectAsset(id) {
  if (usedAssets.has(id)) return;
  const asset = archive.assets[id];
  if (!asset) throw new Error(`Unknown asset: ${id}`);
  usedAssets.add(id);
  files.add(asset.publicPath);
  if (asset.poster) selectAsset(asset.poster);
}
function visit(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'asset' || key === 'cover') selectAsset(child);
    else if (key === 'assets') child.forEach(selectAsset);
    else visit(child);
  }
}
archive.entries.forEach(visit);

const tracked = new Set(execFileSync('git', ['ls-files', '-z', 'site/'], { encoding: 'utf8' }).split('\0'));
for (const file of files) {
  if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.split('/').some(part => part === '..' || part.startsWith('.')))
    throw new Error(`Unsafe public path: ${file}`);
  if (!tracked.has(`site/${file}`)) throw new Error(`Public file is not tracked: ${file}`);
  let path = 'site';
  for (const part of file.split('/')) {
    path += `/${part}`;
    if ((await lstat(path)).isSymbolicLink()) throw new Error(`Public symlink: ${path}`);
  }
  if (!(await lstat(path)).isFile()) throw new Error(`Not a file: ${path}`);
}
const output = resolve('dist');
await rm(output, { recursive: true, force: true });
await mkdir(output);
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
for (const file of files) {
  await mkdir(resolve(output, file, '..'), { recursive: true });
  if (file === 'index.html' || file === 'app.js') {
    // The front page's scripts and styles carry the revision, so a reload never runs cached code from an earlier publish.
    const text = await readFile(`site/${file}`, 'utf8');
    await writeFile(resolve(output, file), text
      .replace(/((?:src|href)="(?![a-z]+:)[^"#?]+\.(?:js|css))"/g, `$1?v=${revision.slice(0, 8)}"`)
      .replace(/(from "\.\/[^"?]+\.js)"/g, `$1?v=${revision.slice(0, 8)}"`));
  } else await cp(`site/${file}`, resolve(output, file));
}
// subsense.art/becoming-agential/ serves the Becoming Agential page; its files stay in studies/becoming-agential/, found through <base>.
// Local scripts and stylesheets carry the revision so browsers never mix cached code with new files.
{
  const page = (await readFile('site/studies/becoming-agential/field.html', 'utf8'))
    .replace(/((?:src|href)="(?![a-z]+:)[^"#?]+\.(?:js|css))"/g, `$1?v=${revision.slice(0, 8)}"`);
  await mkdir(resolve(output, 'becoming-agential'), { recursive: true });
  await writeFile(resolve(output, 'becoming-agential/index.html'),
    page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../studies/becoming-agential/">').replace(/<title>[^<]*<\/title>/, '<title>Becoming Agential — Reorienting Agency</title>'));
}
await writeFile(resolve(output, '.nojekyll'), '');
await writeFile(resolve(output, 'version.json'), JSON.stringify({ revision }) + '\n');
const bytes = (await Promise.all([...files].map(async file => (await lstat(`site/${file}`)).size))).reduce((a, b) => a + b, 0);
if (bytes > 500 * 1024 * 1024) throw new Error('Public package exceeds the 500 MiB project budget; review media delivery.');
console.log(`Packaged ${files.size} public files (${(bytes / 1024 / 1024).toFixed(1)} MiB), revision ${revision}.`);
