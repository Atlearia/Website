import assert from 'node:assert/strict';

// Use a non-loopback origin (or route a build under one). No letter is sent.
export async function verifyContactRecovery(page, url, snapshot = async () => {}) {
  const posts = [], errors = [], resources = [];
  let online = false;
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => resources.push(req.url()));
  await page.route(/\/scene-[\w-]+\.js$/, route => route.abort());
  await page.route('https://ningye-api.onrender.com/**', route => {
    const req = route.request();
    if (req.method() === 'POST') posts.push(req.postDataJSON());
    if (!online) return route.abort('internetdisconnected');
    const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'content-type'};
    if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    if (req.url().endsWith('/health')) return route.fulfill({headers,json:{status:'ok',guestbook:true}});
    return route.fulfill({status:201,headers,json:{ok:true}});
  });
  await page.goto(url, {waitUntil:'domcontentloaded'});
  const write = page.locator('#loader.failed a[href="/contact/"]');
  await write.waitFor();
  await snapshot('failed');
  resources.length = 0;
  await write.tap();
  await page.waitForURL(new URL('/contact/',url).href);
  await page.locator('#gb-status.offline').waitFor();
  await snapshot('offline');
  assert.ok(!resources.some(s => /\.glb|\.wasm|\.mp4|\/scene-/.test(s)));
  const message = page.locator('#gb-message');
  const draft = 'Checking after a dropped connection 🌱';
  await message.fill(draft);
  await page.locator('#gb-send').tap();
  await page.locator('#gb-status.error').waitFor();
  assert.equal(await message.inputValue(), draft);
  assert.deepEqual(posts, []);
  online = true;
  const healthy = page.waitForResponse(r => r.url().endsWith('/health') && r.ok());
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await healthy;
  assert.deepEqual(posts, []);
  await page.locator('#gb-send').tap();
  await page.locator('#gb-status.success').waitFor();
  assert.deepEqual(posts, [{message:draft}]);
  assert.equal(await message.inputValue(), '');
  await snapshot('success');
  await page.getByRole('link',{name:/Projects/}).tap();
  await page.getByRole('link',{name:'Contact',exact:true}).tap();
  await message.waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors, []);
}
