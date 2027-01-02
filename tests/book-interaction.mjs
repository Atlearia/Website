import assert from 'node:assert/strict';
import { projects } from '../Website/project-data.mjs';
import { bookLinks } from '../Website/library/reading-content.mjs';

// The 3D leaves are detached canvases. Observe actual draws without retaining
// the canvases, changing the rendering or adding a hook to the public site.
function observeInk(delayedPoster) {
  const slots = new WeakMap();
  const trace = window.bookPrints = { pages: [], posters: [] };
  const proto = CanvasRenderingContext2D.prototype;
  const { drawImage, fillText } = proto;
  proto.drawImage = function (source, ...args) {
    drawImage.call(this, source, ...args);
    if (this.canvas.width !== 1536 || this.canvas.height !== 2048) return;
    if (!slots.has(this.canvas)) {
      const page = { prints: 0 };
      slots.set(this.canvas, page);
      trace.pages.push(page);
    }
    const page = slots.get(this.canvas);
    if (source.src?.includes('/project-assets/demos/')) {
      page.poster = source.src;
      trace.posters.push(source.src);
    } else {
      // The paper stock starts a fresh print of a leaf.
      page.prints++;
      page.lines = [];
      page.poster = null;
    }
  };
  proto.fillText = function (text, ...args) {
    fillText.call(this, text, ...args);
    slots.get(this.canvas)?.lines.push(text);
  };
  // The reader can cancel an obsolete image by removing its src. Otherwise
  // wait for decode. The HTTP response alone doesn't imply the image is ready.
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src, set(value) {
      if (new URL(value, location.href).href === delayedPoster) {
        window.posterSettled = () => this.complete || !this.hasAttribute('src');
      }
      src.set.call(this, value);
    },
  });
}

// Use a fresh Playwright page served from a local preview or Pages build.
export async function verifyBookInteraction(page, url, snapshot = async () => {}) {
  const base = new URL('?projects=bookshelf', url);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
  const [first, second] = projects;
  const poster = project => new URL(project.video.poster, base).href;
  const reader = page.locator('.immersive-reader');
  const index = page.locator('#archive-index');
  const row = project => index.locator(`[data-project="${project.id}"]`);
  const demo = reader.locator('[data-demo]');
  const edition = reader.locator('[data-edition]');
  const press = key => page.keyboard.press(key);
  const trace = () => page.evaluate(() => window.bookPrints);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(observeInk, poster(first));
  await page.route('https://ningye-api.onrender.com/**', route => route.abort());
  const { promise: held, resolve: release } = Promise.withResolvers();
  await page.route(poster(first), async route => {
    await held;
    await route.continue();
  }, { times: 1 });
  const idle = async () => {
    await page.waitForFunction(() => window.projectArchive?.state.phase === 'idle' &&
      getComputedStyle(document.getElementById('loader')).visibility === 'hidden',
      null, { timeout: 150000 });
    assert.equal(new URL(page.url()).searchParams.has('project'), false);
    assert.equal(await reader.locator('.folio-paper-action').count(), 0);
  };
  async function opened(project) {
    await reader.waitFor();
    await reader.locator('article').nth(1).waitFor({ state: 'attached' });
    assert.equal(new URL(page.url()).searchParams.get('project'), project.id);
    assert.equal(await reader.locator('article h2').first().textContent(), project.title);
    assert.equal(await demo.getAttribute('data-demo'), project.id);
    assert.deepEqual(await reader.locator('a').evaluateAll(links => links.map(a => a.href)),
      bookLinks(project).map(link => link.href));
  }
  async function printed(project) {
    await page.waitForFunction(src => window.bookPrints.pages.some(p => p.poster === src), poster(project));
    const { pages } = await trace();
    assert.equal(pages.length, 2, 'Only one full-resolution pair of leaves is needed');
    const overview = pages.find(p => p.poster === poster(project));
    const details = pages.find(p => p !== overview);
    assert.ok(overview.lines.join(' ').includes(project.title));
    assert.ok(details.lines.join(' ').includes(project.summary));
    return { overview: overview.prints, details: details.prints };
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1000, height: 680 });
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await idle();
  try {
    await Promise.all([page.waitForRequest(poster(first)), press('Home').then(() => press('Enter'))]);
    await opened(first);
    // Close and immediately switch bindings before the first image arrives.
    for (const key of ['Escape', 'ArrowRight', 'Enter']) await press(key);
    await opened(second);
    await page.waitForFunction(src => window.bookPrints.posters.includes(src), poster(second));
  } finally {
    release();
  }
  await page.waitForFunction(() => window.posterSettled());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(!(await trace()).posters.includes(poster(first)), 'Late poster overwrote the new book');
  const film = await printed(second);
  await snapshot('after-switch');
  await edition.click();
  assert.equal(await demo.count(), 0);
  assert.ok((await trace()).pages.every(p => !p.poster), 'Text edition retained a demo poster');
  await edition.click();
  const reprint = await printed(second);
  assert.deepEqual(reprint, { overview: film.overview + 2, details: film.details });

  await page.setViewportSize({ width: 390, height: 844 });
  await reader.locator('[data-next]').waitFor();
  await press('ArrowRight');
  await reader.locator('[data-prev]').waitFor();
  assert.equal(await demo.count(), 0);
  assert.ok((await reader.locator('article').textContent()).includes(second.stack.join(', ')));
  await snapshot('details');
  await press('ArrowLeft');
  await demo.click();
  const player = page.locator('.project-cinema[open]');
  assert.equal(await player.locator('h2').textContent(), second.title);
  assert.equal(await player.locator('video').getAttribute('src'), second.video.src);
  await press('Escape');
  await player.waitFor({ state: 'hidden' });
  assert.equal(await demo.evaluate(el => el === document.activeElement), true);
  await page.setViewportSize({ width: 844, height: 390 });
  await reader.locator('[data-focus]').waitFor();
  await opened(second);
  await page.mouse.move(1, 1);
  await press('Escape');
  await idle();

  await page.locator('.archive-ui [data-index]').click();
  await row(second).click();
  await opened(second);
  assert.deepEqual(await printed(second), reprint, 'An unchanged edition should need no repaint');
  await reader.locator('[data-return]').click();
  await index.waitFor();
  assert.equal(await row(second).evaluate(el => el === document.activeElement), true);

  // Interrupt a normal extraction, then take the same volume all the way
  // to the reader. Both exits must restore the originating index row.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await row(first).click();
  await page.waitForFunction(() => window.projectArchive.state.phase === 'opening');
  await press('Escape');
  await index.waitFor();
  await idle();
  assert.equal(await row(first).evaluate(el => el === document.activeElement), true);
  await press('Enter');
  await opened(first);
  await printed(first);
  await snapshot('reopened');
  await reader.locator('[data-return]').click();
  await index.waitFor();
  await idle();
  assert.equal(await row(first).evaluate(el => el === document.activeElement), true);
  assert.deepEqual(errors, []);
}
