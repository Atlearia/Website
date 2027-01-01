import assert from 'node:assert/strict';

// Run with a fresh touch page for each case. The API stays blocked and the
// optional missing asset can be either a source or a hashed Pages export.
export async function verifyContactInterruptions(page,url,missing=''){
  const errors=[];
  let blocked=0,posts=0;
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://ningye-api.onrender.com/**',route=>{
    if(route.request().method()==='POST')posts++;
    return route.abort('blockedbyclient');
  });
  if(missing)await page.route(u=>u.pathname.includes('/'+missing+'.'),route=>{
    blocked++;return route.abort();
  });
  const target=new URL(url);
  target.search=missing?'?projects=bookshelf':'?contact=1';
  const reduced=flag=>page.emulateMedia({reducedMotion:flag?'reduce':'no-preference'});
  const write=page.getByRole('button',{name:'Write to me'});
  const contact=page.locator('[data-contact]'),shelf=page.locator('[data-desk=projects]');
  const close=page.getByRole('button',{name:'Close letter'}),message=page.locator('#gb-message');
  const draft='Short draft saved through an interrupted pan.';
  await reduced(true);
  await page.goto(target.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loader').classList.contains('hidden'));
  if(missing){
    assert.ok(blocked>0,'Expected to intercept '+missing);
    await contact.tap();
  }
  if(missing==='correspondence'){
    await message.fill(draft);
    await page.keyboard.press('Escape');
    await contact.tap();
    await message.waitFor();
    assert.equal(await message.inputValue(),draft);
    await close.tap();
    await contact.waitFor();
  }else{
    await write.waitFor();
    const box=await write.boundingBox();
    assert.ok(box.height>=43.9,'Writing target must remain easy to tap');
    await write.tap();await message.fill(draft);await close.tap();
    await page.getByRole('button',{name:'Pick up the quill'}).tap();
    await message.waitFor();
    assert.equal(await message.inputValue(),draft);
    await close.tap();
    if(!missing){
      await page.locator('.contact-back').tap();
      await shelf.tap();await contact.tap();await write.tap();
      await message.waitFor();
      await page.goBack();await contact.waitFor();
      await page.goBack();await shelf.waitFor();
      // Move forward to the writing stand before the shelf journey settles.
      await reduced(false);
      await page.goForward();
      await page.waitForFunction(()=>window.projectArchive.state.journey>0);
      await page.goForward();
      await reduced(true);
      await write.tap();
      await message.waitFor();
      assert.equal(new URL(page.url()).searchParams.get('contact'),'1');
      assert.equal(await message.inputValue(),draft);
    }
  }
  assert.equal(posts,0);
  assert.deepEqual(errors,[]);
}
