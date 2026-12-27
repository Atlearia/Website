import assert from 'node:assert/strict';

// Pass a fresh Playwright page and the local dev server URL. Never submit the form.
export async function verifyDeskNavigation(page, url, snapshot = async () => {}) {
  const desk = id => page.locator('[data-desk=' + id + ']');
  const contact = page.locator('.contact-scroll');
  const write = contact.getByRole('button', {name:'Write to me'});
  const escape = () => page.keyboard.press('Escape');
  const returned = async id => {
    await desk(id).waitFor();
    await page.waitForURL(u => !u.searchParams.has('contact') && !u.searchParams.has('projects'));
    assert.equal(await desk(id).evaluate(el => document.activeElement === el), true);
  };
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, {waitUntil:'domcontentloaded'});
  await page.locator('.portfolio-entrance.ready button').click();
  await desk('next').click();
  await desk('projects').click();
  await page.waitForFunction(() => window.projectArchive.active && window.projectArchive.state.phase === 'idle');
  await escape();
  await returned('projects');
  await desk('contact').click();
  await write.waitFor();
  await snapshot('open');
  const post=page.locator('[data-contact]');
  const back=contact.locator('.contact-back');
  const modal=page.locator('#guestbook-modal');
  const form=page.locator('#guestbook-modal.open[data-ready]');
  const shelf=async () => {
    await post.waitFor();
    await page.waitForURL(u=>u.searchParams.get('projects')==='bookshelf'&&!u.searchParams.has('contact'));
  };
  assert.match(await back.innerText(),/Back to book$/);
  for(const label of ['GitHub','LinkedIn']){
    const link=contact.getByRole('link',{name:label});
    assert.match(await link.getAttribute('href'),/^https:\/\//);
    await link.click({trial:true});
  }
  await write.click();
  await form.waitFor();
  await page.getByLabel('Message',{exact:true}).fill('Draft for a local navigation test');
  await snapshot('deskMessage');
  await escape();
  await modal.waitFor({state:'hidden'});
  await write.waitFor();
  await back.click();
  await returned('contact');

  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await snapshot('phoneBook');
  await desk('back').click();
  await desk('next').waitFor();
  await page.keyboard.press('ArrowRight');
  await desk('projects').click();
  await shelf();
  for(const control of [page.locator('button[data-catalogue]'),post]){
    const rect=await control.boundingBox();
    assert.ok(rect.x>=0 && rect.x+rect.width<=390 && rect.width>=44 && rect.height>=44,
      'The whole fitting is reachable on the shelf');
  }
  await page.locator('button[data-catalogue]').click();
  await page.locator('#book-index [data-section=mobile]').click();
  await page.waitForURL(u=>u.searchParams.get('category')==='mobile');
  await shelf();
  const before=await page.evaluate(()=>window.projectArchive.state.visible);
  await snapshot('phoneShelf');
  await post.click();
  await write.waitFor();
  assert.match(await back.innerText(),/Back to bookshelf$/);
  await snapshot('phoneContact');
  await write.click();
  await form.waitFor();
  assert.equal(await page.locator('#gb-message').inputValue(),'Draft for a local navigation test');
  await page.locator('#gb-message').fill('');
  await snapshot('phoneMessage');
  await page.getByRole('button',{name:'Close letter'}).click();
  await write.waitFor();
  await escape();
  await shelf();
  assert.deepEqual(await page.evaluate(()=>window.projectArchive.state.visible),before);
  assert.equal(await post.evaluate(el=>document.activeElement===el),true);
  await post.press('Enter');
  await write.waitFor();
  await page.goBack();
  await shelf();
  await page.goForward();
  await write.waitFor();
  await back.click();
  await shelf();
  assert.equal(new URL(page.url()).searchParams.get('category'),'mobile');
  await page.getByRole('button',{name:/Back to book/}).click();
  await returned('projects');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await desk('contact').click();
  await back.waitFor();
  await escape();
  await returned('contact');
  assert.deepEqual(errors,[]);
}
