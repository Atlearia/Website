import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Run with a local, installed three@0.183.2 package directory.
// Copy only the module graph used by the site, retaining its upstream license.
const source = path.resolve(process.argv[2] || 'Website/node_modules/three');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../Website');
const destination = path.join(root, 'vendor/three');
const version = JSON.parse(fs.readFileSync(path.join(source, 'package.json'))).version;
if (version !== '0.183.2') throw new Error(`Expected three@0.183.2; found ${version}`);
const pending = ['build/three.module.js'];
const names = [...fs.readdirSync(root), ...fs.readdirSync(path.join(root, 'library')).map(file => 'library/' + file)];
for (const name of names.filter(name => /\.(?:m?js|html)$/.test(name))) {
  const text = fs.readFileSync(path.join(root, name), 'utf8');
  for (const match of text.matchAll(/['"]three\/addons\/([^'"]+\.js)['"]/g)) pending.push('examples/jsm/' + match[1]);
}
const copied = new Set();
while (pending.length) {
  const relative = pending.pop();
  if (copied.has(relative)) continue;
  const input = path.resolve(source, relative);
  if (path.relative(source, input).startsWith('..')) throw Error('Module escapes source directory');
  const text = fs.readFileSync(input, 'utf8');
  for (const match of text.matchAll(/\b(?:from\s*|import\s*\(\s*|import\s*)(['"])([^'"]+)\1/g)) {
    if (match[2].startsWith('.')) pending.push(path.normalize(path.join(path.dirname(relative), match[2])));
  }
  const output = path.join(destination, relative);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.copyFileSync(input, output);
  copied.add(relative);
}
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(destination, 'LICENSE'));
fs.writeFileSync(path.join(destination, 'package.json'), JSON.stringify({name:'three',version,type:'module',exports:{'.':'./build/three.module.js','./addons/*':'./examples/jsm/*'}},null,2)+'\n');
console.log(`Vendored three@${version}: ${copied.size} modules and license.`);
