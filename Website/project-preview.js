// Local-only walkthrough recorder. Captures the browser tab the owner selects,
// including the real WebGL scene and HTML controls; no reconstructed frames.
export function installPreviewRecorder(gallery, sceneCanvas){
  const panel=document.createElement('div');
  Object.assign(panel.style,{position:'fixed',left:'24px',bottom:'24px',zIndex:'100',padding:'12px',background:'#172017',color:'#f2e4c6',border:'1px solid #b99b60',font:'14px Georgia'});
  const button=document.createElement('button');button.textContent='Record walkthrough';
  Object.assign(button.style,{background:'#34452c',border:'1px solid #b99b60',color:'#f2e4c6',padding:'12px',cursor:'pointer'});
  panel.append(button);document.body.append(panel);
  const sceneButton=button.cloneNode();sceneButton.textContent='Record scene preview';sceneButton.style.marginLeft='8px';panel.append(sceneButton);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const readerButton=button.cloneNode();readerButton.textContent='Record project overview · 8s';panel.append(readerButton);
  readerButton.onclick=async()=>{
    const chunks=[];let stream,recorder;
    try{
      if(gallery.state().phase!=='open')throw Error('Open a book first.');
      gallery.read();panel.hidden=true;await pause(1200);
      stream=sceneCanvas.captureStream(30);const mime='video/webm;codecs=vp9';recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:10000000});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};const stopped=new Promise(resolve=>recorder.onstop=resolve);recorder.start(100);
      await pause(8000);
      recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
      const response=await fetch('/__studio/preview',{method:'POST',headers:{'Content-Type':'video/webm'},body:new Blob(chunks,{type:mime})});if(!response.ok)throw Error('The local studio could not save the clip.');readerButton.textContent='Reader clip saved';panel.hidden=false;
    }catch(e){stream?.getTracks().forEach(t=>t.stop());panel.hidden=false;readerButton.textContent=e.message;}
  };
  const exportButton=button.cloneNode();exportButton.textContent='Export printed pages';panel.append(exportButton);
  exportButton.onclick=()=>{for(const page of gallery.ink()){const a=document.createElement('a');a.href=page.canvas.toDataURL('image/png');a.download=`reading-page-${page.index+1}.png`;a.textContent=`Download printed page ${page.index+1}`;panel.append(a);}};
  const until=async predicate=>{const end=performance.now()+15000;while(!predicate()){if(performance.now()>end)throw Error('The scene did not finish its transition.');await pause(50);}};
  const awardButton=button.cloneNode();awardButton.textContent='Record laurel · 5s';awardButton.style.marginLeft='8px';panel.append(awardButton);
  awardButton.onclick=async()=>{
    let stream,recorder;const chunks=[];
    try{
      if(gallery.state().phase!=='idle')throw Error('Return the book before recording.');
      if(gallery.state().filter!=='all'){gallery.filter('all');await until(()=>gallery.state().phase==='idle');}
      gallery.hover(null);panel.hidden=true;await pause(350);
      stream=sceneCanvas.captureStream(30);
      const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      const stopped=new Promise(resolve=>recorder.onstop=resolve);recorder.start(100);
      await pause(1000);gallery.hover('guardian-angel');await pause(1000);
      gallery.open('guardian-angel');await pause(3000);
      recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
      const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(chunks,{type:mime}));link.download='magical-laurel-in-library.webm';link.textContent='Download magical laurel · 5s';link.style.color='#f2e4c6';
      panel.append(link);panel.hidden=false;gallery.close();await until(()=>gallery.state().phase==='idle');gallery.hover(null);
    }catch(error){if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());panel.hidden=false;awardButton.textContent=error.message;}
  };
  // Capture only this application's WebGL canvas. No screen or microphone access.
  sceneButton.onclick=async()=>{
    let stream,recorder;const chunks=[];
    try{
      if(gallery.state().phase!=='idle')throw Error('Return the book to the shelf before recording.');
      if(gallery.state().filter!=='all'){gallery.filter('all');await until(()=>gallery.state().phase==='idle');}
      gallery.hover(null);await pause(500);panel.hidden=true;
      stream=sceneCanvas.captureStream(30);
      const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(v=>MediaRecorder.isTypeSupported(v));
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      const stopped=new Promise(resolve=>{recorder.onstop=resolve;});recorder.start(500);
      await pause(1300);gallery.hover('bartr');await pause(1400);gallery.hover(null);
      gallery.open('guardian-angel');await until(()=>gallery.state().phase==='open');await pause(2500);
      gallery.close();await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(500);
      gallery.filter('ml');await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(1800);
      gallery.open('gta-vi');await until(()=>gallery.state().phase==='open');await pause(1900);
      gallery.close();await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(500);
      gallery.filter('all');await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(1300);
      recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
      const response=await fetch('/__studio/preview',{method:'POST',headers:{'Content-Type':'video/webm'},body:new Blob(chunks,{type:mime})});
      if(!response.ok)throw Error('Start the preview with --studio to save the recording.');
      panel.textContent='Saved the actual scene recording to output/project-library-v2/library-walkthrough.webm';panel.hidden=false;
    }catch(error){if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());panel.hidden=false;sceneButton.textContent=error.message;}
  };
  button.onclick=async()=>{
    let stream,recorder;
    try{
      if(gallery.state().phase!=='idle')throw Error('Return the book to the shelf before recording.');
      stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:30},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'});
      if(stream.getVideoTracks()[0].getSettings().displaySurface!=='browser'){stream.getTracks().forEach(t=>t.stop());throw Error('Choose this browser tab to capture only the portfolio.');}
      panel.hidden=true;
      if(gallery.state().filter!=='all'){gallery.filter('all');await until(()=>gallery.state().phase==='idle');}
      gallery.hover(null);await pause(700);
      const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(v=>MediaRecorder.isTypeSupported(v));
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});const chunks=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      const stopped=new Promise(resolve=>{recorder.onstop=resolve;});
      recorder.start(1000);
      await pause(1500);gallery.hover('guardian-angel');await pause(1500);
      gallery.open('guardian-angel');await until(()=>gallery.state().phase==='open');await pause(2200);
      gallery.read();await pause(3500);gallery.closeReader();await pause(500);
      gallery.close();await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(650);
      gallery.catalogue();await pause(1500);gallery.filter('ml');await until(()=>gallery.state().phase==='idle');await pause(1800);
      gallery.hover('gta-vi');await pause(1300);gallery.open('gta-vi');await until(()=>gallery.state().phase==='open');await pause(2400);
      gallery.close();await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(500);
      gallery.catalogue();await pause(900);gallery.filter('all');await until(()=>gallery.state().phase==='idle');gallery.hover(null);await pause(1800);
      recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
      const blob=new Blob(chunks,{type:mime});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='project-library-walkthrough.webm';link.textContent='Download recorded walkthrough';link.style.color='#f2e4c6';
      panel.replaceChildren(link);panel.hidden=false;
    }catch(error){if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());panel.hidden=false;button.textContent=error.message;}
  };
}
