import assert from 'node:assert/strict';

// Use a fresh mobile Chrome page with touch and motion enabled. Playwright
// has no native software keyboard, so simulate its visual viewport resize
// and pan separately from rotations that change the layout viewport.
export async function verifyMobileLetter(page,url,snapshot=async()=>{}){
  let posts=0;
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await page.route('https://ningye-api.onrender.com/**',r=>{
    if(r.request().method()==='POST')posts++;
    return r.abort('blockedbyclient');
  });
  const base=new URL(url);
  base.searchParams.set('contact','1');
  await page.setViewportSize({width:390,height:844});
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  const write=page.getByRole('button',{name:'Write to me'});
  const message=page.locator('#gb-message');
  await write.tap();
  await page.waitForFunction(()=>window.projectArchive.state.writing?.flight===1);
  const draft='Here is a long paragraph that wraps differently when the phone rotates. '.repeat(5)+'\nLast.';
  await message.fill(draft);
  await page.keyboard.press('Control+End');
  for(const [width,height,keyboard,offset=0] of [
    [390,844,355],[390,844,355,130],[320,568,265],[375,667,306],
    [568,320,190],[844,390,238],[667,165,0],[320,308,0],[390,844,0],
  ]){
    await page.setViewportSize({width,height});
    await page.evaluate(([height,offsetTop])=>{
      Object.defineProperties(visualViewport,{
        height:{value:height,configurable:true},offsetTop:{value:offsetTop,configurable:true},
      });
      visualViewport.dispatchEvent(new Event('resize'));
      visualViewport.dispatchEvent(new Event('scroll'));
    },[height-keyboard,offset]);
    // Let the quill finish the jump after the last line reflows.
    await page.waitForFunction(()=>{
      const box=document.querySelector('#gb-message').getBoundingClientRect();
      const [x,y]=projectArchive.state.writing.tip;
      return x>box.left&&x<box.left+75&&y>box.bottom-27&&y<box.bottom;
    },null,{timeout:5000});
    const state=await message.evaluate(el=>{
      const panel=el.closest('.gb-modal-inner'),box=panel.getBoundingClientRect();
      const top=Math.max(visualViewport.offsetTop,box.top);
      const bottom=Math.min(visualViewport.offsetTop+visualViewport.height,box.bottom);
      const controls=[el,...panel.querySelectorAll('button:not([hidden])')];
      return {
        focused:document.activeElement===el,overflow:panel.scrollWidth-panel.clientWidth,
        clipped:controls.filter(control=>{
          const b=control.getBoundingClientRect();
          return b.left<0||b.right>innerWidth||b.top<top-1||b.bottom>bottom+1;
        }).map(control=>control.id||control.className),
      };
    });
    await snapshot('letter-'+[width,height,keyboard,offset].join('-'));
    assert.deepEqual(state,{focused:true,overflow:0,clipped:[]},'Letter controls at '+[width,height,keyboard,offset]);
    assert.equal(await message.inputValue(),draft);
  }
  await page.getByRole('button',{name:'Close letter'}).tap();
  await write.waitFor();
  await write.tap();
  await page.locator('#guestbook-modal.open[data-ready]').waitFor();
  assert.equal(await message.inputValue(),draft);
  assert.equal(posts,0);
  assert.deepEqual(errors,[]);
}

// Browser regression companion to desk-navigation.mjs. Use a fresh browser
// page. Measure the rendered Blender tip against independent canvas metrics.
export async function verifyQuill(page,url,snapshot=async()=>{}){
  const errors=[];
  let requests=0;
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/api/guestbook**',route=>{requests++;return route.abort();});
  const base=new URL(url);
  base.searchParams.set('projects','bookshelf');
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  const contact=page.locator('[data-contact]'),index=page.locator('[data-index]');
  const back=page.locator('.contact-back'),write=page.getByRole('button',{name:'Write to me'});
  const name=page.locator('#gb-name'),email=page.locator('#gb-email'),msg=page.locator('#gb-message');
  const landed=()=>page.waitForFunction(()=>window.projectArchive.state.writing?.flight===1);
  const escape=()=>page.keyboard.press('Escape');
  const frames=n=>page.evaluate(n=>new Promise(r=>{
    function tick(){if(--n===0)r();else requestAnimationFrame(tick);}
    requestAnimationFrame(tick);
  }),n);
  async function below(control){
    const box=await control.boundingBox();
    assert.ok(box&&box.y>page.viewportSize().height*.5&&box.y+box.height<=page.viewportSize().height,
      'Control is on the lower half of the object and fully reachable');
  }
  async function aligned(control,delay=160){
    if(delay)await page.waitForTimeout(delay);
    await frames(3);
    const metric=await control.evaluate(el=>{
      const style=getComputedStyle(el),b=el.getBoundingClientRect();
      const c=document.createElement('canvas').getContext('2d');c.font=style.font;
      const pos=el.selectionDirection==='backward'?el.selectionStart:el.selectionEnd;
      const lines=el.value.slice(0,pos).split('\n');
      const caret=b.left+parseFloat(style.paddingLeft)+c.measureText(lines.at(-1)).width-el.scrollLeft;
      const baseline=b.top+parseFloat(style.paddingTop)+(lines.length-.27)*parseFloat(style.lineHeight)-el.scrollTop;
      const [x,y]=window.projectArchive.state.writing.tip;
      return {dx:x-Math.min(caret,b.right-4),dy:y-baseline};
    });
    assert.ok(Math.abs(metric.dx-3)<3.5&&Math.abs(metric.dy)<6,
      'Nib missed the current selection '+JSON.stringify(metric));
  }
  await contact.waitFor();
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#loader')).opacity==='0');
  await below(page.locator('[data-leave]'));await below(index);
  await snapshot('Shelf');
  await index.click();
  await page.locator('#archive-search').fill('no such project abc123');
  await page.locator('.archive-empty').waitFor();
  await page.locator('[data-hide-index]').click();
  await page.locator('button[data-catalogue]').click();
  await page.locator('#book-index .index-close').click();
  await contact.click();await write.waitFor();
  await below(back);
  await snapshot('Stand');
  // Escape during take-off must put the same quill back. Then use its direct hit area.
  await write.click();
  await page.waitForFunction(()=>window.projectArchive.state.writing.flight>.2);
  await escape();await write.waitFor();
  assert.equal(await page.evaluate(()=>window.projectArchive.state.writing.flight),0);
  await page.getByRole('button',{name:'Pick up the quill'}).click();
  await landed();
  await below(page.locator('.gb-modal-close'));
  await page.keyboard.type('Marielle');
  await aligned(name,0);
  await page.keyboard.press('Tab');await email.fill('test@example.net');
  await aligned(email);
  await page.keyboard.press('ArrowLeft');await aligned(email,0);
  await page.keyboard.press('Tab');await msg.fill('Fjord — 光 ✨');
  await aligned(msg);
  await page.keyboard.press('Enter');await aligned(msg);
  await page.keyboard.type('Quick edits');
  await aligned(msg,0);
  await page.keyboard.press('Backspace');await aligned(msg,0);
  await msg.evaluate(el=>el.setSelectionRange(1,6,'backward'));await aligned(msg);
  await page.keyboard.insertText('eclair');await aligned(msg);
  await msg.fill(Array.from({length:10},(_,i)=>'Short line '+i).join('\n'));
  await aligned(msg,250);
  assert.ok(await msg.evaluate(el=>el.scrollTop>0));
  await snapshot('Scrolled');
  await page.setViewportSize({width:390,height:844});
  await msg.fill('A rapid test of word wrapping and long pasted text. '.repeat(5));
  await page.keyboard.press('Control+End');await page.keyboard.press('Enter');
  await page.keyboard.insertText('Here');await page.waitForTimeout(380);
  await snapshot('PhoneTyping');
  const end=await page.evaluate(()=>window.projectArchive.state.writing.tip);
  const rect=await msg.boundingBox();
  assert.ok(end[0]>rect.x&&end[0]<rect.x+80&&end[1]>rect.y+rect.height*.72&&end[1]<rect.y+rect.height);
  // A browser Back while writing must return the feather before rolling up,
  // keep the draft, and land on the originating shelf.
  const draft=await msg.inputValue();
  await page.goBack();await contact.waitFor();
  await page.goForward();await write.waitFor();
  await snapshot('PhoneStand');
  await write.click();await landed();
  assert.equal(await msg.inputValue(),draft);
  await escape();await escape();
  await contact.waitFor();
  await page.locator('[data-leave]').click();
  await page.locator('[data-desk=projects]').waitFor();
  assert.equal(requests,0);assert.deepEqual(errors,[]);
}
