import assert from 'node:assert/strict';

// Use a new Playwright context and the built site. Never open a real mail app
// or forward any test letters to a production inbox.
export async function verifyLetterDelivery(page, url, ready) {
  const requests = [];
  let online = ready;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.protocol === 'mailto:') window.testDraft = this.href;
      else click.call(this);
    };
  });
  await page.route('https://ningye-api.onrender.com/**', async route => {
    const req = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status:204, headers });
    if (req.method() === 'GET' && new URL(req.url()).pathname === '/health')
      return route.fulfill({ headers, json:{ status:'ok', guestbook:ready } });
    requests.push(new URL(req.url()).pathname);
    if (!online) return route.abort();
    return route.fulfill({ status:201, headers, json:{ok:true} });
  });
  await page.goto(url, {waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Write to me'}).click();
  await page.locator('#guestbook-modal.open[data-ready]').waitFor();
  const msg = page.locator('#gb-message');
  const button = page.locator('#gb-send');
  await button.click();
  assert.equal(requests.length,0);
  assert.equal(await page.evaluate(() => window.testDraft),undefined);
  if (ready) {
    await msg.fill('A simulated letter.');
    await page.getByRole('button',{name:/^Send/}).click();
    await page.waitForFunction(()=>document.getElementById('gb-message').value==='');
    online = false;
  }
  const text = 'A café & a question?\n#3 + 2 = 5 🌿';
  await page.locator('#gb-name').fill('Nadia');
  await page.locator('#gb-email').fill('nadia@example.org');
  await msg.fill(text);
  if (ready) {
    await button.click();
    await page.locator('.gb-status.error').waitFor();
  }
  await page.getByRole('button',{name:/Open email/}).click();
  const link = new URL(await page.evaluate(()=>window.testDraft));
  assert.equal(link.protocol,'mailto:');
  assert.match(link.pathname,/^[^@]+@[^@]+$/);
  assert.deepEqual([...link.searchParams.keys()],['subject','body']);
  assert.equal(link.searchParams.get('body').replaceAll('\r',''),text+'\n\nNadia\nnadia@example.org');
  assert.equal(await msg.inputValue(), text);
  assert.deepEqual(requests,ready?['/api/guestbook','/api/guestbook']:[]);
}
