import { projects } from '../Website/project-data.mjs';
import { bookMedia } from '../Website/library/reading-content.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const site = realpathSync(join(root, 'Website'));
const output = resolve(root, process.argv[2] || '_site');
if (existsSync(output)) throw Error('Use a fresh destination for the Pages build: ' + output);

// Only public entry points, their module graph and the scene's external data.
const files = new Set([
  'CNAME', 'favicon.svg', 'Resume.pdf', 'index.html', 'entrance.js', 'entrance.css',
  'project-library.css', 'library/contact.css', 'library/collection-index.css',
  'library/room-library.css', 'library/immersive-reader.css', 'vendor/three/LICENSE',
  'assets/Room_optimized.glb', 'assets/tree-complete-e.webp', 'assets/tree-sparks-start.webp',
  'assets/tree-sparks.mp4', 'draco/draco_decoder.wasm', 'draco/draco_decoder.js',
  'draco/draco_wasm_wrapper.js',
  ...['ash.webp','bearing.webp','left-vellum.webp','right-vellum.webp','route.webp',
    'surface.json','wayfarer.webp'].map(file => 'assets/desk-book/' + file),
  ...['correspondence.glb', 'enchanted-cabinet.glb', 'enchanted-room-wall.glb', 'loom.glb',
    'bookshelf.json', 'loom.json', 'collection-pull-motion.json', 'handcrafted-folio.json',
    'magic-laurel-leaf.json', 'cotton-paper.png', 'weathering/brass-color.png',
    'weathering/brass-normal.png'].map(file => 'project-assets/' + file),
]);

// Stage only referenced project media, leaving raw footage and unused edits out.
for (const project of projects) {
  const media = bookMedia(project);
  if (project.video && !media) throw Error('Invalid video for ' + project.id);
  if (media?.type !== 'file') continue;
  files.add(media.src.slice(2));
  if (media.poster) files.add(media.poster.slice(2));
}

function addImports(file, code) {
  for (const [,specifier] of code.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)['"]([^'"]+)['"]/g)) {
    if (specifier === 'three') files.add('vendor/three/build/three.module.js');
    else if (specifier.startsWith('three/addons/')) files.add('vendor/three/examples/jsm/' + specifier.slice(13));
    else if (/^\.{1,2}\/.*\.m?js$/.test(specifier)) {
      const target = posix.join(posix.dirname(file), specifier);
      if (target !== 'project-preview.js') files.add(target);
    }
  }
}

function secureHtml(html) {
  // Browsers normalize CRLF before calculating inline script integrity hashes.
  html = html.replace(/\r\n?/g, '\n');
  if (/<\w+[^>]*\son\w+\s*=/i.test(html)) throw Error('Use script event listeners instead of inline handlers');
  const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter(([,body]) => body.trim())
    .map(([,body]) => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  const policy = [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'none'",
    "script-src 'self' 'wasm-unsafe-eval' " + hashes.join(' '), "script-src-attr 'none'",
    "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' blob: data:",
    "connect-src 'self' https://ningye-api.onrender.com blob: data:",
    "media-src 'self' blob:", "frame-src https://www.youtube-nocookie.com",
  ].join('; ');
  const charset = '<meta charset="UTF-8">';
  if (!html.includes(charset)) throw Error('Missing document charset');
  return html.replace(charset, charset + '\n  <meta http-equiv="Content-Security-Policy" content="' + policy + '">');
}

let size = 0;
for (const file of files) {
  if (file.split('/').some(part => !part || part.startsWith('.')) || file.includes('\\')) throw Error(file);
  const input = join(site, file);
  if (realpathSync(input) !== input) throw Error('Unexpected path or symlink: ' + file);
  let bytes = readFileSync(input);
  if (!bytes.length) throw Error('Empty asset: ' + file);
  if (file.endsWith('.glb') && (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length)) {
    throw Error('Missing or truncated Blender asset. Run git lfs pull for ' + file);
  }
  if (file === 'index.html') bytes = Buffer.from(secureHtml(bytes.toString()));
  if (file === 'index.html' || /\.m?js$/.test(file)) addImports(file, bytes.toString());
  if (file.startsWith('vendor/three/')) {
    const source = readFileSync(join(site, 'node_modules/three', file.slice('vendor/three/'.length)), 'utf8');
    if (source.replaceAll('\r\n', '\n') !== bytes.toString().replaceAll('\r\n', '\n')) {
      throw Error('Vendored module differs from locked package: ' + file);
    }
  }
  const dest = join(output, file);
  mkdirSync(dirname(dest), {recursive:true});
  writeFileSync(dest, bytes);
  size += bytes.length;
}
console.log('Pages build:', files.size, 'files,', (size / 1048576).toFixed(1), 'MiB');
