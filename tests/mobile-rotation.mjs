import assert from 'node:assert/strict';

// Run in a fresh touch context for each portrait start size. A cold start
// at 375×667 caught a WebKit loader crash that rotating there did not.
export async function verifyPhoneRotation(page, url, snapshot = async () => {}, start = {width:320,height:568}) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://ningye-api.onrender.com/**', route => route.abort());
  const rotate = async (width, height) => {
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h]) => {
      const box = document.querySelector('#canvas-container canvas').getBoundingClientRect();
      return box.width === w && box.height === h;
    }, [width,height]);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const desk = id => page.locator('[data-desk="' + id + '"]');
  const tip = page.getByRole('button',{name:'Dismiss landscape tip'});
  const enter = page.locator('.entrance-prompt');
  await page.setViewportSize(start);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await tip.waitFor();
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('loader')).opacity==='0');
  await snapshot('portrait');
  await rotate(start.height,start.width);
  assert.ok(await tip.isHidden());
  assert.ok(await enter.isVisible());
  await snapshot('landscape');
  await rotate(390,844);
  await tip.tap();
  assert.ok(await tip.isHidden());
  await rotate(844,390);
  await rotate(320,568);
  assert.ok(await tip.isHidden());
  await enter.tap();
  await desk('next').tap();
  await desk('projects').waitFor();
  for (const [width,height] of [[320,568],[568,320],[375,667],[667,375],[390,844],[844,390],[412,915],[915,412],[768,1024]]) {
    await rotate(width,height);
    const buttons = await page.locator('[data-desk]:visible').evaluateAll(elements => elements.map(el => {
      const b = el.getBoundingClientRect();
      return {id:el.dataset.desk, top:b.top, bottom:b.bottom, left:b.left, right:b.right,
        reachable:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2) === el};
    }));
    assert.ok(buttons.some(b=>b.id==='projects'));
    for (const b of buttons) {
      assert.ok(b.reachable && b.top>=0 && b.bottom<=height && b.left>=0 && b.right<=width, b.id);
      assert.ok(b.bottom-b.top>=28, b.id+' at '+width+'×'+height);
      for (const other of buttons) if (b!==other) {
        assert.ok(b.left>=other.right || b.right<=other.left || b.top>=other.bottom || b.bottom<=other.top,
          b.id+' overlaps '+other.id+' at '+width+'×'+height);
      }
    }
  }
  await rotate(844,390);
  await desk('projects').tap();
  await page.locator('[data-index]').tap();
  await page.locator('#archive-search').fill('Guardian');
  await rotate(390,844);
  assert.equal(await page.locator('#archive-search').inputValue(),'Guardian');
  await page.locator('#archive-index [data-project="guardian-angel"]').tap();
  const reader = page.locator('.immersive-reader');
  await reader.waitFor();
  await rotate(568,320);
  await snapshot('reading');
  await reader.locator('[data-return]').tap();
  await page.locator('[data-hide-index]').tap();
  await page.locator('[data-contact]').tap();
  await page.getByRole('button',{name:'Write to me'}).tap();
  await page.locator('#guestbook-modal.open[data-ready]').waitFor();
  const message = page.locator('#gb-message');
  const draft = 'Checking a draft across rotations.';
  await message.fill(draft);
  for (const [width,height] of [[320,568],[740,320],[390,844],[844,390]]) {
    await rotate(width,height);
    assert.equal(await message.inputValue(), draft);
    await page.getByRole('button',{name:'Close letter'}).tap({trial:true});
  }
  await snapshot('writing');
  await page.getByRole('button',{name:'Close letter'}).tap();
  await page.locator('.contact-back').tap();
  await page.locator('[data-index]').waitFor();
  assert.deepEqual(errors,[]);
}
