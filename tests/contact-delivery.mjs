import assert from 'node:assert/strict';

// Serve the build under a non-loopback test origin via Playwright routing,
// so the site exercises direct delivery. Never open a mail app or send a letter.
async function mockDelivery(page, url, service) {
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
    const path = new URL(req.url()).pathname;
    if (req.method() === 'GET' && path === '/health') {
      const reply = await service.health();
      return reply ? route.fulfill({ headers, ...reply }) : route.abort('blockedbyclient');
    }
    service.requests.push(path);
    if (path !== '/api/guestbook' || req.method() !== 'POST') return route.abort();
    const reply = await service.post(req.postDataJSON());
    return reply ? route.fulfill({ headers, ...reply }) : route.abort();
  });
  await page.goto(url, {waitUntil:'domcontentloaded'});
  const open = async () => {
    await page.getByRole('button',{name:'Write to me'}).click();
    await page.locator('#guestbook-modal.open[data-ready]').waitFor();
  };
  await open();
  const msg = page.locator('#gb-message');
  const button = page.locator('#gb-send');
  const draft = page.locator('#gb-draft');
  const close = () => page.getByRole('button',{name:'Close letter'}).click();
  return {open,close,msg,button,draft};
}

const healthy = {json:{ status:'ok', guestbook:true }};
const saved = {status:201, json:{ok:true}};
export async function verifyBlockedDelivery(page, url) {
  const service = { requests: [], health: () => null, post: () => saved };
  const {msg,button,draft} = await mockDelivery(page,url,service);
  await draft.waitFor({timeout:5000});
  await msg.fill('Keep this draft when the browser blocks requests.');
  await button.click();
  await page.locator('#gb-status.error').waitFor({timeout:5000});
  assert.ok(await button.isEnabled());
  assert.deepEqual(service.requests, []);
  await draft.click();
  assert.equal(new URL(await page.evaluate(()=>window.testDraft)).searchParams.get('body'), await msg.inputValue());
  service.health = () => healthy;
  await button.click();
  await page.locator('#gb-status.success').waitFor();
  assert.deepEqual(service.requests, ['/api/guestbook']);
}

export async function verifyLetterDelivery(page, url, ready) {
  const requests = [];
  let online = ready;
  const {msg,button,draft} = await mockDelivery(page,url,{
    requests, health:()=>({json:{status:'ok',guestbook:ready}}), post:()=>online && saved,
  });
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
  await button.click();
  await page.locator('.gb-status.error').waitFor();
  assert.equal(await page.evaluate(()=>window.testDraft),undefined);
  await draft.click();
  const link = new URL(await page.evaluate(()=>window.testDraft));
  assert.equal(link.protocol,'mailto:');
  assert.match(link.pathname,/^[^@]+@[^@]+$/);
  assert.deepEqual([...link.searchParams.keys()],['subject','body']);
  assert.equal(link.searchParams.get('body').replaceAll('\r',''),text+'\n\nNadia\nnadia@example.org');
  assert.equal(await msg.inputValue(), text);
  assert.deepEqual(requests,ready?['/api/guestbook','/api/guestbook']:[]);
}

// Hold the first wake-up past the old 8s limit. Exercise real controls and
// intercept the service, including a delayed reply while a new draft is typed.
export async function verifyColdLetterDelivery(page,url) {
  const requests=[],payloads=[];
  let checks=0, releaseHealth, releasePost;
  const waking = new Promise(resolve=>{ releaseHealth=resolve; });
  const pending = new Promise(resolve=>{ releasePost=resolve; });
  const service={
    requests,
    health:()=>++checks===1 ? waking : healthy,
    post:body=>{payloads.push(body);return pending;},
  };
  const {open,close,msg,button,draft}=await mockDelivery(page,url,service);
  const status=page.locator('#gb-status');
  await msg.fill('Please save this one.');
  await button.click();
  await draft.waitFor();
  assert.ok(await button.isDisabled());
  await close();
  await open();
  await page.waitForFunction(()=>performance.now()>9000);
  assert.equal(checks,1);
  assert.deepEqual(requests,[]);
  await button.click();
  await msg.fill('Keep this edit.');
  assert.ok(await button.isEnabled());
  await button.click();
  const firstPost=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/guestbook'));
  releaseHealth({status:503,json:{status:'error'}});
  await firstPost;
  assert.equal(checks,2);
  assert.ok(await button.isDisabled());
  assert.ok(await draft.isHidden());
  await close();
  await open();
  assert.ok(await button.isDisabled());
  await msg.fill('A new draft.');
  releasePost(saved);
  await page.locator('#gb-status.success').waitFor();
  assert.equal(await msg.inputValue(),'A new draft.');
  assert.deepEqual(payloads,[{message:'Keep this edit.'}]);

  for (const reply of [
    {status:429,json:{error:'Try later.'}},
    {status:503,json:{error:'Service unavailable'}},
    {status:200,body:'Waking up…',contentType:'text/html'},
  ]) {
    service.post=()=>reply;
    await button.click();
    await page.locator('#gb-status.error').waitFor();
    assert.ok(await status.textContent());
    assert.equal(await msg.inputValue(),'A new draft.');
    assert.equal(await page.evaluate(()=>window.testDraft),undefined);
    await draft.waitFor();
  }
  assert.equal(requests.length,4);
  service.post=()=>saved;
  await button.click();
  await page.locator('#gb-status.success').waitFor();
  assert.equal(await msg.inputValue(),'');
  assert.equal(requests.length,5);

  // An explicit switch to email revokes a pending Send even if the service
  // recovers right after the email app would have opened.
  await close();
  const waiting = new Promise(resolve=>{ releaseHealth=resolve; });
  service.health=()=>waiting;
  await open();
  await msg.fill('Send from my mail app instead.');
  await button.click();
  await draft.click();
  assert.ok(await button.isEnabled());
  assert.equal(new URL(await page.evaluate(()=>window.testDraft)).searchParams.get('body'),await msg.inputValue());
  const healthReply=page.waitForResponse(r=>r.url().endsWith('/health'));
  releaseHealth(healthy);
  await healthReply;
  await close();
  await open();
  assert.equal(await msg.inputValue(),'Send from my mail app instead.');
  assert.equal(requests.length,5);
}
