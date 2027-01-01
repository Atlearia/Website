const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=__dirname;
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.svg':'image/svg+xml','.wasm':'application/wasm','.pdf':'application/pdf'};
const server=http.createServer(async (req,res)=>{
  if(req.method==='POST'&&req.url==='/__studio/preview'&&process.argv.includes('--studio')){
    const expected=`http://127.0.0.1:${server.address().port}`;
    if(req.headers.origin!==expected||req.headers.host!==`127.0.0.1:${server.address().port}`){res.writeHead(403).end();return;}
    let size=0;const chunks=[];
    req.on('data',chunk=>{size+=chunk.length;if(size>50000000){res.writeHead(413).end();req.destroy();}else chunks.push(chunk);});
    req.on('end',()=>{const bytes=Buffer.concat(chunks);if(bytes.length<4||bytes.readUInt32BE(0)!==0x1a45dfa3){res.writeHead(400).end('Expected WebM');return;}const out=path.resolve(root,'../output/project-library-v2');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'library-walkthrough.webm'),bytes);res.writeHead(200).end('Saved');});return;
  }
  // Explicit studio mode saves only this project's generated Blender payload.
  // Ordinary preview mode remains read-only. Cross-origin writes are rejected.
  if(req.method==='POST'&&req.url==='/__studio/export'&&process.argv.includes('--studio')){
    const expected=`http://127.0.0.1:${server.address().port}`;
    if(req.headers.origin!==expected||req.headers.host!==`127.0.0.1:${server.address().port}`){res.writeHead(403).end();return;}
    let size=0;const chunks=[];
    req.on('data',chunk=>{size+=chunk.length;if(size>50000000){res.writeHead(413).end();req.destroy();}else chunks.push(chunk);});
    req.on('end',()=>{try{const bytes=Buffer.concat(chunks),data=JSON.parse(bytes);if(data.version!==2||!Array.isArray(data.books)||data.books.length>24||!data.materials||!data.textures)throw Error('Invalid studio export');const out=path.resolve(root,'../Blender/project-library-v2');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'bindings.json'),bytes);res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({saved:true,books:data.books.length}));}catch(error){res.writeHead(400).end(error.message);}});return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  try{
    const route=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(/^\/contact(?:\/(?:index\.html)?)?$/.test(route)){
      const {contactPage}=await import('../scripts/contact-page.mjs');
      const page=Buffer.from(contactPage(fs.readFileSync(path.join(root,'index.html'),'utf8')));
      res.writeHead(200,{'Content-Type':types['.html'],'Cache-Control':'no-cache','Content-Length':page.length});
      res.end(req.method==='HEAD'?undefined:page);return;
    }
    if(route==='/projects'||route==='/projects/'||route==='/projects/index.html'){
      const {projectsPage}=await import('../scripts/projects-page.mjs');
      const page=Buffer.from(projectsPage());
      res.writeHead(200,{'Content-Type':types['.html'],'Cache-Control':'no-cache','Content-Length':page.length});
      res.end(req.method==='HEAD'?undefined:page);return;
    }
    const file=path.resolve(root,route==='/'?'index.html':'.'+route);
    const relative=path.relative(root,file);
    if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))){res.writeHead(403).end();return;}
    const stat=fs.statSync(file);if(!stat.isFile()){res.writeHead(404).end();return;}
    const match=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),stat.size-1):stat.size-1;
    if(start>end||start>=stat.size){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`}).end();return;}
    const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes','Content-Length':end-start+1};
    if(match)headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;
    res.writeHead(match?206:200,headers);
    if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
  }catch{res.writeHead(404).end('Not found');}
});
let port=Number(process.env.PORT||5173),attempts=0;
server.on('error',error=>{
  if(error.code==='EADDRINUSE'&&!process.env.PORT&&attempts++<10){port++;server.listen(port,'127.0.0.1');return;}
  if(error.code==='EADDRINUSE')console.error(`Port ${port} is already in use. Open the existing preview, or run with a different PORT.`);
  else console.error(`Could not start the preview: ${error.message}`);
  process.exitCode=1;
});
server.on('listening',()=>{
  const url=`http://127.0.0.1:${port}/?projects=bookshelf`;
  console.log(`Project library: ${url}`);
  if(process.argv.includes('--open')&&process.platform==='win32'){
    require('node:child_process').spawn('powershell.exe',['-NoProfile','-Command',`Start-Process '${url}'`],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log(`Open ${url} in your browser.`));
  }
});
server.listen(port,'127.0.0.1');
