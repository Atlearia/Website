import { projects } from '../Website/project-data.mjs';
import { bookMedia } from '../Website/library/reading-content.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { galleryStyles, models, textures } from '../Website/scene-assets.mjs';
import { optimizeModel, optimizeTexture } from './optimize-models.mjs';
import { contactPage } from './contact-page.mjs';
import { projectsPage } from './projects-page.mjs';

const require = createRequire(new URL('../Website/package.json', import.meta.url));
const { build } = require('esbuild');
const root = fileURLToPath(new URL('../', import.meta.url));
const site = realpathSync(join(root, 'Website'));
const output = resolve(root, process.argv[2] || '_site');
if (existsSync(output)) throw Error('Use a fresh destination for the Pages build: ' + output);

// Only public entry points, their module graph and the scene's external data.
const files = new Set([
  'CNAME', 'favicon.svg', 'Resume.pdf', 'vendor/three/LICENSE',
  'vendor/meshoptimizer-LICENSE', ...Object.values(models), ...Object.values(textures),
  'assets/tree-complete-e.webp', 'assets/tree-sparks-start.webp',
  'assets/tree-sparks.mp4', 'draco/draco_decoder.wasm', 'draco/draco_decoder.js',
  'draco/draco_wasm_wrapper.js',
  ...['ash.webp','bearing.webp','left-vellum.webp','right-vellum.webp','surface.json'].map(file => 'assets/desk-book/' + file),
  ...['loom.json', 'collection-pull-motion.json', 'handcrafted-folio.json',
    'magic-laurel-leaf.json'].map(file => 'project-assets/' + file),
]);

// Stage only referenced project media, leaving raw footage and unused edits out.
for (const project of projects) {
  const media = bookMedia(project);
  if (project.video && !media) throw Error('Invalid video for ' + project.id);
  if (media?.type !== 'file') continue;
  files.add(media.src.slice(2));
  if (media.poster) files.add(media.poster.slice(2));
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

function readAsset(file) {
  if (file.includes(':') || file.split('/').some(part => !part || part.startsWith('.')) || file.includes('\\')) throw Error(file);
  const input = join(site, file);
  if (realpathSync(input) !== input) throw Error('Unexpected path or symlink: ' + file);
  const bytes = readFileSync(input);
  if (!bytes.length) throw Error('Empty asset: ' + file);
  if (file.endsWith('.glb') && (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length)) {
    throw Error('Missing or truncated Blender asset. Run git lfs pull for ' + file);
  }
  if (file.startsWith('vendor/')) {
    const sourceFile = file === 'vendor/meshoptimizer-LICENSE' ? 'meshoptimizer/LICENSE.md' : file.slice(7);
    const source = readFileSync(join(site, 'node_modules', sourceFile), 'utf8');
    if (source.replaceAll('\r\n', '\n') !== bytes.toString().replaceAll('\r\n', '\n')) {
      throw Error('Vendored module differs from locked package: ' + file);
    }
  }
  return bytes;
}

let size = 0, count = 0;
function emit(file, bytes) {
  const dest = join(output, file);
  mkdirSync(dirname(dest), {recursive:true});
  writeFileSync(dest, bytes, {flag:'wx'});
  size += bytes.length;
  count++;
}

// Different asset versions must never share a URL. An older room can contain
// different geometry from the one the matching JS expects to install.
const manifest = {};
for (const file of files) {
  let name = file, bytes = readAsset(file);
  if (file.endsWith('.glb') || file.endsWith('.png')) {
    if (file.endsWith('.glb')) bytes = await optimizeModel(file, bytes);
    else {
      const result = await optimizeTexture(bytes);
      if (result !== bytes) name = file.replace(/\.png$/, '.webp');
      bytes = result;
    }
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16);
    name = name.replace(/(\.[^.]+)$/, '.' + hash + '$1');
    manifest[file] = {file:name, size:bytes.length};
  }
  emit(name, bytes);
}

// Bundle the scene as one ES module. Keep diagnostics and the no-Wasm decoder
// lazy, and validate every input before esbuild can include it in the artifact.
const html = readAsset('index.html').toString();
const entry = html.match(/<script type="module" id="scene-module">([\s\S]*?)<\/script>/);
if (!entry) throw Error('Missing scene entry');
const result = await build({
  absWorkingDir:site, outdir:output, write:false, bundle:true, splitting:true,
  format:'esm', target:'es2022', minify:true, legalComments:'inline',
  stdin:{contents:entry[1], resolveDir:site, sourcefile:'scene.js'},
  entryNames:'scene-[hash]', chunkNames:'module-[hash]',
  alias:{
    three:join(site,'vendor/three/build/three.module.js'),
    'three/addons':join(site,'vendor/three/examples/jsm'),
  },
  // A string literal keeps the small manifest in the entry module instead
  // of forcing a second request before any of the scene code can execute.
  define:{__SCENE_MANIFEST_JSON__:JSON.stringify(JSON.stringify(manifest)), __PAGES_BUILD__:'true'},
  plugins:[{name:'verified-modules', setup(builder) {
    builder.onLoad({filter:/.*/, namespace:'file'}, ({path}) => {
      const file = relative(site, path).split(sep).join('/');
      if (!/\.m?js$/.test(file) || file === 'project-preview.js' || file.includes('node_modules/')) {
        throw Error('Unexpected public module: ' + file);
      }
      return {contents:readAsset(file), loader:'js', resolveDir:dirname(path)};
    });
  }}],
});
let script;
for (const chunk of result.outputFiles) {
  const name = basename(chunk.path);
  if (name.startsWith('scene-')) script = name;
  emit(name, chunk.contents);
}
if (!script) throw Error('Missing scene bundle');
const preload = [
  '<link rel="modulepreload" href="./' + script + '">',
  ...[models.room,models.cabinet,models.wall].map(file =>
    '<link rel="preload" as="fetch" crossorigin href="./' + manifest[file].file + '">'),
  '<link rel="preload" as="fetch" crossorigin href="./draco/draco_decoder.wasm">',
  '<link rel="preload" as="fetch" crossorigin href="./draco/draco_wasm_wrapper.js">',
].map(link => link.replace('<link ', '<link media="(scripting: enabled)" ')).join('\n  ');
// Resolve CSS resources against the same manifest as the 3D materials, even
// for images used only when a model fails. Keep the existing cascade order.
async function inlineStyles(file) {
  const css = await build({
    absWorkingDir:site, bundle:true, write:false, minifyWhitespace:true,
    stdin:{contents:readAsset(file).toString(), loader:'css', resolveDir:dirname(join(site,file))},
    plugins:[{name:'public-css-assets', setup(builder) {
      builder.onResolve({filter:/.*/}, args => {
        const key = relative(site, resolve(args.resolveDir,args.path)).split(sep).join('/');
        if (args.kind !== 'url-token' || !manifest[key]) throw Error('Unregistered CSS asset: ' + args.path);
        return {path:'./' + manifest[key].file, external:true};
      });
    }}],
  });
  return '<style>' + css.outputFiles[0].text + '</style>';
}
const links = [...html.matchAll(/<link rel="stylesheet" href="\.\/([^"]+\.css)">/g)];
let page = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace(entry[0], '<script type="module" id="scene-module">import("./' + script + '").catch(window.sceneLoader.fail)</script>')
  .replace('<title>', preload + '\n  <title>')
  .replace('<script src="./entrance.js"></script>', () => '<script>' + readAsset('entrance.js') + '</script>');
for (const [link, file] of links) {
  const css = await inlineStyles(file);
  page = page.replace(link, () => css);
}
const gallery = await Promise.all(galleryStyles.map(inlineStyles));
page = page.replace('</head>', () => gallery.join('\n') + '\n</head>');
emit('index.html', Buffer.from(secureHtml(page)));
emit('contact/index.html', Buffer.from(secureHtml(contactPage(html))));
emit('projects/index.html', Buffer.from(secureHtml(projectsPage())));
console.log('Pages build:', count, 'files,', (size / 1048576).toFixed(1), 'MiB');
