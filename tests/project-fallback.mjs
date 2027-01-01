import assert from 'node:assert/strict';
import { projects } from '../Website/project-data.mjs';

// Use a fresh context and a Pages build. Create the no-script context with
// javaScriptEnabled: false to cover the browser's preload behavior.
export async function verifyProjectFallback(page, url, failure = 'bundle') {
  const requested = [];
  page.on('request', request => requested.push(request.url()));
  await page.route('https://ningye-api.onrender.com/**', route => route.abort());
  if (failure === 'webgl') {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
      };
    });
  } else if (failure === 'bundle') {
    await page.route(/\/scene-[\w-]+\.js$/, route => route.abort());
  } else if (failure === 'model') {
    await page.route(/enchanted-room-wall\.[a-f\d]+\.glb$/, route => route.abort());
  } else assert.equal(failure, 'noscript');
  await page.goto(url, {waitUntil:'domcontentloaded'});
  const link = page.getByRole('link', {name:'View my projects'});
  if (failure === 'noscript') {
    assert.ok(!requested.some(path => /\.(glb|wasm)($|\?)/.test(path)));
  } else {
    await page.locator('#loader.failed #loader-retry').waitFor();
  }
  await link.waitFor();
  const start = requested.length;
  await link.click();
  await page.waitForURL(new URL('/projects/', url).href);
  for (const project of projects) {
    await page.getByRole('heading', {name:project.title, exact:true}).waitFor();
  }
  assert.ok(!requested.slice(start).some(path => /\.(glb|wasm|mp4)($|\?)|\/scene-[\w-]+\.js/.test(path)));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

export async function verifyContextLoss(page, url) {
  await page.route('https://ningye-api.onrender.com/**', route => route.abort());
  await page.goto(url, {waitUntil:'domcontentloaded'});
  await page.locator('.portfolio-entrance.ready button').waitFor();
  await page.evaluate(() => {
    const canvas = document.querySelector('#canvas-container canvas');
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await page.locator('#loader.failed #loader-projects').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'loader-projects');
  await page.keyboard.press('Enter');
  await page.waitForURL(new URL('/projects/', url).href);
  assert.equal(await page.locator('article').count(), projects.length);
}
