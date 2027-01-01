import test from 'node:test';
import assert from 'node:assert/strict';
import { projectsPage } from '../scripts/projects-page.mjs';
import { projects } from '../Website/project-data.mjs';
import { bookMedia, bookLinks } from '../Website/library/reading-content.mjs';

const page = projectsPage();
const cards = [...page.matchAll(/<article id="([^"]+)" data-tags="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
const decode = html => html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')
  .replaceAll('&#39;', "'").replaceAll('&amp;', '&');

test('all projects, awards and approved links are readable directly in the HTML', () => {
  assert.deepEqual(cards.map(match => match[1]), projects.map(project => project.id));
  for (const [i, [, , tags, markup]] of cards.entries()) {
    const project = projects[i];
    const html = decode(markup);
    assert.ok(html.includes(project.title));
    assert.ok(html.includes(project.summary));
    assert.equal(tags.split(' ').includes('awarded'), !!project.honor);
    if (project.honor) assert.ok(html.includes(project.honor.label));
    for (const { href } of bookLinks(project)) assert.ok(html.includes('href="' + href + '"'));
    const media = bookMedia(project);
    if (media?.type === 'file') assert.ok(html.includes('href="' + media.src.slice(1) + '"'));
  }
});

test('the lightweight page has no external script, eager video, 3D assets or inline handlers', () => {
  assert.match(page, /<meta charset="UTF-8">/);
  assert.match(page, /<div class="controls" hidden>/);
  assert.match(page, /<video [^>]+preload="none"/);
  assert.doesNotMatch(page, /<(?:script|video|source|img|iframe)\b[^>]*\bsrc=|\.glb|WebGLRenderer|<\w+[^>]*\son\w+\s*=/i);
  assert.doesNotMatch(page, /Local author/);
});

test('filters follow catalogue metadata even when an event name does not indicate its type', () => {
  const tagged = key => cards.filter(([, , tags]) => tags.split(' ').includes(key)).map(match => match[1]);
  assert.ok(tagged('hackathon').includes('atelier'));
  assert.ok(tagged('hackathon').includes('hope-harvest'));
  assert.ok(!tagged('hackathon').includes('motionbound'));
  assert.deepEqual(tagged('python'), projects.filter(p => p.stack.includes('Python')).map(p => p.id));
  const extra = { ...projects[0], event: 'A new event', eventType: 'hackathon', video: undefined, stack: ['TypeScript'] };
  const html = projectsPage([extra]);
  assert.match(html, /data-tags="[^"]*js-ts[^"]*hackathon/);
  assert.doesNotMatch(html, /class="demo"/);
});

test('untrusted text is escaped and only public, valid links and media reach the page', () => {
  const extra = {
    ...projects[0], title: 'R&D <test>', summary: '</p><script>unexpected()</script>',
    source: 'Private project notes', links: [{ url: 'javascript:unexpected()' }],
    video: { src: './project-assets/../private.mp4' },
  };
  const html = projectsPage([extra]);
  assert.match(html, /R&amp;D &lt;test&gt;/);
  assert.match(html, /&lt;script&gt;unexpected/);
  assert.doesNotMatch(html, /<script>unexpected|javascript:|private\.mp4|Private project notes/);
});
