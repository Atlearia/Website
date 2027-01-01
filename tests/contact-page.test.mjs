import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contactPage } from '../scripts/contact-page.mjs';
import { projectsPage } from '../scripts/projects-page.mjs';

const home = readFileSync(new URL('../Website/index.html', import.meta.url), 'utf8');
const page = contactPage(home);

test('the lightweight form shares the letter controls and posts through the same controller', () => {
  const script = home.match(/<script id="letter-controller">([\s\S]*?)<\/script>/)[1];
  assert.ok(page.includes(script));
  for (const id of ['gb-name','gb-email','gb-message','gb-send','gb-draft','gb-status']) {
    assert.equal(page.split('id="'+id+'"').length,2);
  }
  assert.doesNotMatch(page, /<script [^>]*src=|\.glb|WebGLRenderer|__adminToken|fonts\.googleapis|visitor-log|<button[^>]+gb-modal-close/);
  assert.match(page, /<noscript><a href="mailto:[^"]+">[^<]+<\/a><\/noscript>/);
});

test('loading and projects offer a direct contact link with no dependency on the room', () => {
  for (const html of [home,projectsPage()]) assert.match(html, /href="\/contact\/"/);
});
