const paths={
  Play:'M6 3l15 9-15 9z',Pause:'M5 4h5v16H5zm9 0h5v16h-5z',
  Replay:'M4 3v8h8L8.7 7.7A6.5 6.5 0 1 1 5.6 14H3a9 9 0 1 0 3.9-8.1Z'
};

// Books and search results share one player. A closed player owns no media.
export function createDemoPlayer(){
  const dialog=document.createElement('dialog');
  dialog.className='project-cinema';
  dialog.setAttribute('aria-labelledby','demo-title');
  dialog.innerHTML=`
    <header>
      <div><h2 id="demo-title"></h2><small></small></div>
      <button type="button" aria-label="Close demo" autofocus>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 5l14 14m0-14L5 19"/></svg>
      </button>
    </header>
    <div class="demo-frame"></div>
    <div class="demo-controls" hidden>
      <button type="button" class="demo-toggle" aria-label="Play">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path/></svg>
      </button>
      <input type="range" min="0" max="100" step="0.5" value="0" aria-label="Video position">
      <button type="button" class="demo-fullscreen" aria-label="Fullscreen">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg>
      </button>
    </div>
    <div class="demo-error" role="status" hidden>
      <p>This demo couldn’t load.</p><button type="button">Try again</button>
    </div>
    <p class="archive-sr-only" id="demo-description"></p>`;
  document.body.append(dialog);
  const frame=dialog.querySelector('.demo-frame');
  const error=dialog.querySelector('.demo-error');
  const controls=dialog.querySelector('.demo-controls');
  const toggle=controls.querySelector('.demo-toggle');
  const seek=controls.querySelector('input');
  const expand=controls.querySelector('.demo-fullscreen');
  const video=()=>frame.querySelector('video');
  let trigger=null;

  // Keep the entire recording visible, including the bottom of short clips.
  function atEnd(node){
    // A paused seek can reach the last frame without firing "ended".
    return node.ended||(node.paused&&!seek.disabled&&seek.valueAsNumber===Number(seek.max));
  }
  function sync(){
    const node=video();
    if(!node)return;
    seek.disabled=!(Number.isFinite(node.duration)&&node.duration>0);
    seek.value=seek.disabled?0:100*node.currentTime/node.duration;
    seek.setAttribute('aria-valuetext',seek.disabled?'Loading':Math.round(node.currentTime)+' of '+Math.round(node.duration)+' seconds');
    const action=atEnd(node)?'Replay':node.paused?'Play':'Pause';
    if(toggle.getAttribute('aria-label')!==action||!toggle.querySelector('path').hasAttribute('d')){
      toggle.setAttribute('aria-label',action);
      toggle.querySelector('path').setAttribute('d',paths[action]);
    }
  }
  function togglePlayback(){
    const node=video();
    if(!node)return;
    if(!node.paused){node.pause();return;}
    if(atEnd(node))node.currentTime=0;
    node.play().catch(sync);
  }
  toggle.onclick=togglePlayback;
  seek.oninput=()=>{
    const node=video();
    node.currentTime=seek.valueAsNumber/100*node.duration;
    sync();
  };
  expand.onclick=async()=>{
    const node=video();
    try{
      if(node.requestFullscreen&&document.fullscreenEnabled)await node.requestFullscreen();
      else node.webkitEnterFullscreen();
    }catch{expand.hidden=true;}
  };
  document.addEventListener('fullscreenchange',()=>{
    const node=video();
    if(node)node.controls=document.fullscreenElement===node;
  });

  function release(){
    const node=video();
    if(node){
      node.onerror=null;
      node.pause();
      node.removeAttribute('src');
      node.load();
    }
    frame.replaceChildren();
    error.querySelector('button').onclick=null;
  }
  function close(){
    if(!dialog.open)return;
    release();
    dialog.close();
    if(trigger?.isConnected)trigger.focus({preventScroll:true});
    trigger=null;
  }
  function open(project,media,button){
    if(dialog.open||!media)return;
    trigger=button;
    dialog.querySelector('h2').textContent=project.title;
    const context=dialog.querySelector('small');
    context.textContent=media.context||'';
    context.hidden=!media.context;
    dialog.querySelector('#demo-description').textContent=media.description||project.summary;
    const ratio=media.width/media.height||16/9;
    dialog.style.setProperty('--demo-ratio',ratio);
    const isFile=media.type==='file';
    const node=document.createElement(isFile?'video':'iframe');
    node.title=media.title;
    node.setAttribute('aria-label',media.title);
    node.setAttribute('aria-describedby','demo-description');
    if(isFile){
      node.muted=true;
      node.playsInline=true;
      expand.hidden=!(document.fullscreenEnabled&&node.requestFullscreen||node.webkitEnterFullscreen);
      node.onclick=()=>{if(!node.controls)togglePlayback();};
      for(const event of ['play','pause','ended','loadedmetadata','timeupdate','seeked']){
        node.addEventListener(event,sync);
      }
      node.onerror=()=>{
        controls.hidden=frame.hidden=true;
        error.hidden=false;
      };
    }else{
      node.allow='autoplay; fullscreen; picture-in-picture';
      node.allowFullscreen=true;
      node.referrerPolicy='strict-origin-when-cross-origin';
    }
    function play(){
      error.hidden=true;
      frame.hidden=false;
      controls.hidden=!isFile;
      node.src=media.src;
      if(isFile){sync();node.play().catch(sync);}
    }
    error.querySelector('button').onclick=play;
    frame.append(node);
    play();
    dialog.showModal();
  }
  dialog.querySelector('header button').onclick=close;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)frame.querySelector('video')?.pause();
  });
  window.addEventListener('pagehide',close);
  return {open,close,get active(){return dialog.open;}};
}
